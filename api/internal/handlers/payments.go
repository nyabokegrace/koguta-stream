package handlers

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha512"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nyabokegrace/koguta-stream/api/internal/config"
	"github.com/nyabokegrace/koguta-stream/api/internal/middleware"
	"github.com/nyabokegrace/koguta-stream/api/internal/models"
)

type PaymentsHandler struct {
	db         *pgxpool.Pool
	cfg        *config.Config
	httpClient *http.Client
}

func NewPaymentsHandler(db *pgxpool.Pool, cfg *config.Config) *PaymentsHandler {
	return &PaymentsHandler{
		db:         db,
		cfg:        cfg,
		httpClient: &http.Client{Timeout: 20 * time.Second},
	}
}

// NormalizeKenyanMpesaPhone converts Kenyan mobile numbers (07..., 01..., 254..., +254...,
// or 9-digit 7.../1...) into the E.164 +254XXXXXXXXX format required by Paystack M-PESA Charge API.
func NormalizeKenyanMpesaPhone(raw string) (string, error) {
	cleaned := strings.NewReplacer(
		" ", "",
		"\t", "",
		"\n", "",
		"\r", "",
		"-", "",
		"(", "",
		")", "",
		".", "",
	).Replace(strings.TrimSpace(raw))

	if cleaned == "" {
		return "", errors.New("M-PESA phone number is required")
	}

	var local string
	switch {
	case strings.HasPrefix(cleaned, "+254"):
		local = cleaned[4:]
	case strings.HasPrefix(cleaned, "254"):
		local = cleaned[3:]
	case strings.HasPrefix(cleaned, "0"):
		local = cleaned[1:]
	default:
		local = cleaned
	}

	if len(local) != 9 || (local[0] != '7' && local[0] != '1') {
		return "", errors.New("Enter a valid Kenyan M-PESA phone number (e.g. 0712345678, 0112345678, or +254712345678)")
	}
	for i := 0; i < len(local); i++ {
		if local[i] < '0' || local[i] > '9' {
			return "", errors.New("Enter a valid Kenyan M-PESA phone number containing digits only")
		}
	}

	return "+254" + local, nil
}

// NormalizeMpesaReference trims whitespace and uppercases an M-PESA confirmation code.
// Returns nil when the input is blank so optional references store SQL NULL.
func NormalizeMpesaReference(raw string) (*string, error) {
	trimmed := strings.ToUpper(strings.TrimSpace(raw))
	if trimmed == "" {
		return nil, nil
	}
	if len(trimmed) < 4 || len(trimmed) > 64 {
		return nil, errors.New("M-PESA reference must be between 4 and 64 characters")
	}
	return &trimmed, nil
}

func isDuplicateMpesaReferenceErr(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23505" {
		return false
	}
	return pgErr.ConstraintName == "uq_payment_transactions_mpesa_reference" ||
		strings.Contains(strings.ToLower(pgErr.ConstraintName), "mpesa_reference") ||
		strings.Contains(strings.ToLower(pgErr.Detail), "mpesa_reference")
}

type initPaymentRequest struct {
	UnitID         *uuid.UUID `json:"unit_id"`
	LessonID       *uuid.UUID `json:"lesson_id"`
	MpesaReference string     `json:"mpesa_reference"`
}

type claimMpesaRequest struct {
	UnitID         *uuid.UUID `json:"unit_id"`
	LessonID       *uuid.UUID `json:"lesson_id"`
	MpesaReference string     `json:"mpesa_reference" binding:"required"`
}

type stkPushRequest struct {
	Phone    string     `json:"phone" binding:"required"`
	UnitID   *uuid.UUID `json:"unit_id"`
	LessonID *uuid.UUID `json:"lesson_id"`
}

type paystackChargeResponse struct {
	Status  bool   `json:"status"`
	Message string `json:"message"`
	Data    struct {
		Reference       string `json:"reference"`
		Status          string `json:"status"`
		DisplayText     string `json:"display_text"`
		Message         string `json:"message"`
		GatewayResponse string `json:"gateway_response"`
		ReceiptNumber   string `json:"receipt_number"`
	} `json:"data"`
}

type paystackInitResponse struct {
	Status  bool   `json:"status"`
	Message string `json:"message"`
	Data    struct {
		AuthorizationURL string `json:"authorization_url"`
		AccessCode       string `json:"access_code"`
		Reference        string `json:"reference"`
	} `json:"data"`
}

// InitializePayment creates a pending payment_transactions record and initializes
// a Paystack KES checkout session (supporting M-PESA mobile money and cards)
// for either a single recording (lesson_id, e.g. KES 100) or a full unit bundle (unit_id).
func (h *PaymentsHandler) InitializePayment(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	var req initPaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A valid lesson_id or unit_id is required"})
		return
	}

	hasLesson := req.LessonID != nil && *req.LessonID != uuid.Nil
	hasUnit := req.UnitID != nil && *req.UnitID != uuid.Nil
	if !hasLesson && !hasUnit {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A valid lesson_id or unit_id is required"})
		return
	}

	mpesaRef, err := NormalizeMpesaReference(req.MpesaReference)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if h.cfg.PaystackSecretKey == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Paystack payment gateway is not configured"})
		return
	}

	var unitID uuid.UUID
	var lessonID *uuid.UUID
	var unitCode, unitTitle, lessonTitle string
	var weekNumber, priceKES int

	if hasLesson {
		id := *req.LessonID
		lessonID = &id
		err := h.db.QueryRow(c.Request.Context(), `
			SELECT l.unit_id, l.title, l.week_number, l.price_kes, u.code, u.title
			FROM lessons l
			JOIN units u ON u.id = l.unit_id
			WHERE l.id = $1 AND u.is_active = TRUE
		`, id).Scan(&unitID, &lessonTitle, &weekNumber, &priceKES, &unitCode, &unitTitle)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Recording not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load recording pricing"})
			return
		}
		if priceKES <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "This recording is not priced for checkout"})
			return
		}

		var alreadyUnlocked bool
		_ = h.db.QueryRow(c.Request.Context(), `
			SELECT (
				EXISTS (
					SELECT 1 FROM lesson_enrollments
					WHERE user_id = $1 AND lesson_id = $2
					  AND (expires_at IS NULL OR expires_at > NOW())
				)
				OR EXISTS (
					SELECT 1 FROM enrollments
					WHERE user_id = $1 AND unit_id = $3
					  AND expires_at > NOW()
					  AND (source = 'unit' OR includes_recordings = TRUE)
				)
			)
		`, user.ID, id, unitID).Scan(&alreadyUnlocked)
		if alreadyUnlocked {
			c.JSON(http.StatusConflict, gin.H{"error": "You already have active access to this recording."})
			return
		}
	} else {
		unitID = *req.UnitID
		err := h.db.QueryRow(c.Request.Context(), `
			SELECT code, title, price_kes FROM units WHERE id = $1 AND is_active = TRUE
		`, unitID).Scan(&unitCode, &unitTitle, &priceKES)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load unit pricing"})
			return
		}
		if priceKES <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "This unit is not priced for checkout"})
			return
		}

		// Check if student already has active full-unit enrollment covering recordings
		var existingID uuid.UUID
		err = h.db.QueryRow(c.Request.Context(), `
			SELECT id FROM enrollments
			WHERE user_id = $1 AND unit_id = $2 AND expires_at > NOW()
			  AND (source = 'unit' OR includes_recordings = TRUE)
		`, user.ID, unitID).Scan(&existingID)
		if err == nil {
			c.JSON(http.StatusConflict, gin.H{"error": "You already have active access to this unit."})
			return
		}
	}

	reference := fmt.Sprintf("KGT-%d-%s", time.Now().Unix(), strings.ToUpper(uuid.NewString()[:8]))

	_, err = h.db.Exec(c.Request.Context(), `
		INSERT INTO payment_transactions (user_id, unit_id, lesson_id, reference, mpesa_reference, amount_kes, currency, status)
		VALUES ($1, $2, $3, $4, $5, $6, 'KES', 'pending')
	`, user.ID, unitID, lessonID, reference, mpesaRef, priceKES)
	if err != nil {
		if isDuplicateMpesaReferenceErr(err) {
			c.JSON(http.StatusConflict, gin.H{
				"error": "This M-PESA reference has already been claimed and cannot be reused.",
				"code":  "DUPLICATE_MPESA_REFERENCE",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to record transaction"})
		return
	}

	metadata := map[string]interface{}{
		"user_id":       user.ID.String(),
		"unit_id":       unitID.String(),
		"unit_code":     unitCode,
		"unit_title":    unitTitle,
		"student_name":  user.FullName,
		"purchase_type": "unit",
	}
	if lessonID != nil {
		metadata["purchase_type"] = "lesson"
		metadata["lesson_id"] = lessonID.String()
		metadata["lesson_title"] = lessonTitle
		metadata["week_number"] = weekNumber
	}
	if mpesaRef != nil {
		metadata["mpesa_reference"] = *mpesaRef
	}

	payload := map[string]interface{}{
		"email":        user.Email,
		"amount":       priceKES * 100, // Paystack expects lowest currency subunit (cents)
		"currency":     "KES",
		"reference":    reference,
		"callback_url": h.cfg.PaystackCallbackURL,
		"channels":     []string{"mobile_money", "card"},
		"metadata":     metadata,
	}
	payloadBytes, _ := json.Marshal(payload)

	httpReq, err := http.NewRequestWithContext(
		c.Request.Context(),
		http.MethodPost,
		"https://api.paystack.co/transaction/initialize",
		bytes.NewReader(payloadBytes),
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build Paystack request"})
		return
	}
	httpReq.Header.Set("Authorization", "Bearer "+h.cfg.PaystackSecretKey)
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := h.httpClient.Do(httpReq)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Unable to reach Paystack checkout"})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var psResp paystackInitResponse
	if err := json.Unmarshal(body, &psResp); err != nil || !psResp.Status {
		msg := "Paystack could not initialize checkout"
		if psResp.Message != "" {
			msg = psResp.Message
		}
		c.JSON(http.StatusBadGateway, gin.H{"error": msg})
		return
	}

	out := gin.H{
		"authorization_url": psResp.Data.AuthorizationURL,
		"access_code":       psResp.Data.AccessCode,
		"reference":         psResp.Data.Reference,
		"amount_kes":        priceKES,
		"unit_id":           unitID,
		"unit_code":         unitCode,
	}
	if lessonID != nil {
		out["lesson_id"] = *lessonID
		out["lesson_title"] = lessonTitle
		out["week_number"] = weekNumber
	}
	if mpesaRef != nil {
		out["mpesa_reference"] = *mpesaRef
	}

	c.JSON(http.StatusOK, out)
}

// InitiateSTKPush triggers a Paystack M-PESA STK push via Paystack's Charge API
// (POST https://api.paystack.co/charge with currency: "KES" and mobile_money: { phone, provider: "mpesa" })
// for either a single recording (lesson_id) or a full unit bundle (unit_id).
func (h *PaymentsHandler) InitiateSTKPush(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	var req stkPushRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A valid Kenyan M-PESA phone number and lesson_id or unit_id are required"})
		return
	}

	normalizedPhone, err := NormalizeKenyanMpesaPhone(req.Phone)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	hasLesson := req.LessonID != nil && *req.LessonID != uuid.Nil
	hasUnit := req.UnitID != nil && *req.UnitID != uuid.Nil
	if !hasLesson && !hasUnit {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A valid lesson_id or unit_id is required"})
		return
	}

	if h.cfg.PaystackSecretKey == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Paystack payment gateway is not configured"})
		return
	}

	var unitID uuid.UUID
	var lessonID *uuid.UUID
	var unitCode, unitTitle, lessonTitle string
	var weekNumber, priceKES int

	if hasLesson {
		id := *req.LessonID
		lessonID = &id
		err := h.db.QueryRow(c.Request.Context(), `
			SELECT l.unit_id, l.title, l.week_number, l.price_kes, u.code, u.title
			FROM lessons l
			JOIN units u ON u.id = l.unit_id
			WHERE l.id = $1 AND u.is_active = TRUE
		`, id).Scan(&unitID, &lessonTitle, &weekNumber, &priceKES, &unitCode, &unitTitle)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Recording not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load recording pricing"})
			return
		}
		if priceKES <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "This recording is not priced for checkout"})
			return
		}

		var alreadyUnlocked bool
		_ = h.db.QueryRow(c.Request.Context(), `
			SELECT (
				EXISTS (
					SELECT 1 FROM lesson_enrollments
					WHERE user_id = $1 AND lesson_id = $2
					  AND (expires_at IS NULL OR expires_at > NOW())
				)
				OR EXISTS (
					SELECT 1 FROM enrollments
					WHERE user_id = $1 AND unit_id = $3
					  AND expires_at > NOW()
					  AND (source = 'unit' OR includes_recordings = TRUE)
				)
			)
		`, user.ID, id, unitID).Scan(&alreadyUnlocked)
		if alreadyUnlocked {
			c.JSON(http.StatusConflict, gin.H{
				"error": "You already have active access to this recording.",
				"code":  "ALREADY_UNLOCKED",
			})
			return
		}
	} else {
		unitID = *req.UnitID
		err := h.db.QueryRow(c.Request.Context(), `
			SELECT code, title, price_kes FROM units WHERE id = $1 AND is_active = TRUE
		`, unitID).Scan(&unitCode, &unitTitle, &priceKES)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load unit pricing"})
			return
		}
		if priceKES <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "This unit is not priced for checkout"})
			return
		}

		var existingID uuid.UUID
		err = h.db.QueryRow(c.Request.Context(), `
			SELECT id FROM enrollments
			WHERE user_id = $1 AND unit_id = $2 AND expires_at > NOW()
			  AND (source = 'unit' OR includes_recordings = TRUE)
		`, user.ID, unitID).Scan(&existingID)
		if err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": "You already have active access to this unit.",
				"code":  "ALREADY_UNLOCKED",
			})
			return
		}
	}

	reference := fmt.Sprintf("KGT-STK-%d-%s", time.Now().Unix(), strings.ToUpper(uuid.NewString()[:8]))

	_, err = h.db.Exec(c.Request.Context(), `
		INSERT INTO payment_transactions (user_id, unit_id, lesson_id, reference, amount_kes, currency, status)
		VALUES ($1, $2, $3, $4, $5, 'KES', 'pending')
	`, user.ID, unitID, lessonID, reference, priceKES)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to record transaction"})
		return
	}

	metadata := map[string]interface{}{
		"user_id":       user.ID.String(),
		"unit_id":       unitID.String(),
		"unit_code":     unitCode,
		"unit_title":    unitTitle,
		"student_name":  user.FullName,
		"phone":         normalizedPhone,
		"purchase_type": "unit",
	}
	if lessonID != nil {
		metadata["purchase_type"] = "lesson"
		metadata["lesson_id"] = lessonID.String()
		metadata["lesson_title"] = lessonTitle
		metadata["week_number"] = weekNumber
	}

	payload := map[string]interface{}{
		"email":     user.Email,
		"amount":    priceKES * 100, // Paystack expects amount in lowest currency subunit (cents)
		"currency":  "KES",
		"reference": reference,
		"mobile_money": map[string]string{
			"phone":    normalizedPhone,
			"provider": "mpesa",
		},
		"metadata": metadata,
	}
	payloadBytes, _ := json.Marshal(payload)

	httpReq, err := http.NewRequestWithContext(
		c.Request.Context(),
		http.MethodPost,
		"https://api.paystack.co/charge",
		bytes.NewReader(payloadBytes),
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build Paystack charge request"})
		return
	}
	httpReq.Header.Set("Authorization", "Bearer "+h.cfg.PaystackSecretKey)
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := h.httpClient.Do(httpReq)
	if err != nil {
		_, _ = h.db.Exec(c.Request.Context(), `
			UPDATE payment_transactions SET status = 'failed', updated_at = NOW() WHERE reference = $1
		`, reference)
		c.JSON(http.StatusBadGateway, gin.H{"error": "Unable to reach Paystack M-PESA gateway"})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var psResp paystackChargeResponse
	if err := json.Unmarshal(body, &psResp); err != nil || !psResp.Status {
		_, _ = h.db.Exec(c.Request.Context(), `
			UPDATE payment_transactions SET status = 'failed', paystack_response = $2::jsonb, updated_at = NOW() WHERE reference = $1
		`, reference, string(body))

		msg := "Paystack could not initiate M-PESA STK push"
		if psResp.Data.Message != "" {
			msg = psResp.Data.Message
		} else if psResp.Message != "" {
			msg = psResp.Message
		}
		httpStatus := http.StatusBadGateway
		if resp.StatusCode >= 400 && resp.StatusCode < 500 {
			httpStatus = http.StatusBadRequest
		}
		c.JSON(httpStatus, gin.H{"error": msg})
		return
	}

	chargeStatus := strings.ToLower(strings.TrimSpace(psResp.Data.Status))
	if chargeStatus == "" {
		chargeStatus = "pay_offline"
	}

	displayText := strings.TrimSpace(psResp.Data.DisplayText)
	if displayText == "" {
		displayText = strings.TrimSpace(psResp.Data.Message)
	}
	if displayText == "" {
		displayText = fmt.Sprintf("Check %s for the M-PESA prompt and enter your PIN to pay KES %d.", normalizedPhone, priceKES)
	}

	// If Paystack returned immediate success (e.g. test-mode instant charge), fulfill idempotently right away
	if chargeStatus == "success" {
		if err := h.fulfillSuccessfulPayment(c.Request.Context(), reference, psResp.Data.ReceiptNumber, body); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Payment confirmed but failed to unlock access"})
			return
		}
	}

	out := gin.H{
		"reference":    reference,
		"status":       chargeStatus,
		"display_text": displayText,
		"amount_kes":   priceKES,
		"phone":        normalizedPhone,
		"unit_id":      unitID,
		"unit_code":    unitCode,
	}
	if lessonID != nil {
		out["lesson_id"] = *lessonID
		out["lesson_title"] = lessonTitle
		out["week_number"] = weekNumber
	}

	c.JSON(http.StatusOK, out)
}

// ClaimMpesaReference records a student's manual M-PESA confirmation code (e.g. Till/Paybill fallback)
// against either a single recording (lesson_id) or a unit (unit_id). Duplicate non-empty trimmed
// references are rejected with 409 Conflict via uq_payment_transactions_mpesa_reference.
func (h *PaymentsHandler) ClaimMpesaReference(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	var req claimMpesaRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A valid mpesa_reference and either lesson_id or unit_id are required"})
		return
	}

	mpesaRef, err := NormalizeMpesaReference(req.MpesaReference)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if mpesaRef == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "M-PESA reference cannot be empty"})
		return
	}

	hasLesson := req.LessonID != nil && *req.LessonID != uuid.Nil
	hasUnit := req.UnitID != nil && *req.UnitID != uuid.Nil
	if !hasLesson && !hasUnit {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Either lesson_id or unit_id is required"})
		return
	}

	var unitID uuid.UUID
	var lessonID *uuid.UUID
	var amountKES int

	if hasLesson {
		id := *req.LessonID
		lessonID = &id
		err = h.db.QueryRow(c.Request.Context(), `
			SELECT l.unit_id, l.price_kes
			FROM lessons l
			JOIN units u ON u.id = l.unit_id
			WHERE l.id = $1 AND u.is_active = TRUE
		`, id).Scan(&unitID, &amountKES)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Recording not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load recording"})
			return
		}
		if amountKES <= 0 {
			amountKES = 100
		}

		var alreadyUnlocked bool
		_ = h.db.QueryRow(c.Request.Context(), `
			SELECT (
				EXISTS (
					SELECT 1 FROM lesson_enrollments
					WHERE user_id = $1 AND lesson_id = $2
					  AND (expires_at IS NULL OR expires_at > NOW())
				)
				OR EXISTS (
					SELECT 1 FROM enrollments
					WHERE user_id = $1 AND unit_id = $3
					  AND expires_at > NOW()
					  AND (source = 'unit' OR includes_recordings = TRUE)
				)
			)
		`, user.ID, id, unitID).Scan(&alreadyUnlocked)
		if alreadyUnlocked {
			c.JSON(http.StatusConflict, gin.H{
				"error": "You already have active access to this recording.",
				"code":  "ALREADY_UNLOCKED",
			})
			return
		}
	} else {
		unitID = *req.UnitID
		err = h.db.QueryRow(c.Request.Context(), `
			SELECT price_kes FROM units WHERE id = $1 AND is_active = TRUE
		`, unitID).Scan(&amountKES)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load unit"})
			return
		}
		if amountKES <= 0 {
			amountKES = 100
		}
	}

	internalRef := fmt.Sprintf("MPESA-%d-%s", time.Now().Unix(), strings.ToUpper(uuid.NewString()[:8]))

	var txRec models.PaymentTransaction
	var savedMpesaRef *string
	err = h.db.QueryRow(c.Request.Context(), `
		INSERT INTO payment_transactions (user_id, unit_id, lesson_id, reference, mpesa_reference, amount_kes, currency, status)
		VALUES ($1, $2, $3, $4, $5, $6, 'KES', 'pending')
		RETURNING id, user_id, unit_id, lesson_id, reference, mpesa_reference, amount_kes, currency, status, paid_at, created_at, updated_at
	`, user.ID, unitID, lessonID, internalRef, *mpesaRef, amountKES).Scan(
		&txRec.ID, &txRec.UserID, &txRec.UnitID, &txRec.LessonID,
		&txRec.Reference, &savedMpesaRef, &txRec.AmountKES, &txRec.Currency,
		&txRec.Status, &txRec.PaidAt, &txRec.CreatedAt, &txRec.UpdatedAt,
	)
	if err != nil {
		if isDuplicateMpesaReferenceErr(err) {
			c.JSON(http.StatusConflict, gin.H{
				"error": "This M-PESA reference has already been claimed and cannot be reused.",
				"code":  "DUPLICATE_MPESA_REFERENCE",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to submit M-PESA reference"})
		return
	}
	if savedMpesaRef != nil {
		txRec.MpesaReference = *savedMpesaRef
	}

	c.JSON(http.StatusCreated, gin.H{
		"message":     "M-PESA reference submitted for verification.",
		"transaction": txRec,
	})
}

// VerifyPayment lets the frontend verify a transaction reference right after Paystack redirect.
func (h *PaymentsHandler) VerifyPayment(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	reference := strings.TrimSpace(c.Param("reference"))
	if reference == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Missing payment reference"})
		return
	}

	// Ensure reference belongs to this user
	var txUserID, txUnitID uuid.UUID
	var txLessonID *uuid.UUID
	var status string
	err := h.db.QueryRow(c.Request.Context(), `
		SELECT user_id, unit_id, lesson_id, status FROM payment_transactions WHERE reference = $1
	`, reference).Scan(&txUserID, &txUnitID, &txLessonID, &status)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Transaction not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load transaction"})
		return
	}
	if txUserID != user.ID && user.Role != "admin" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Unauthorized transaction reference"})
		return
	}
	if status == "success" {
		msg := "Unit is already unlocked!"
		if txLessonID != nil {
			msg = "Recording is already unlocked!"
		}
		resp := gin.H{
			"status":  "success",
			"unit_id": txUnitID,
			"message": msg,
		}
		if txLessonID != nil {
			resp["lesson_id"] = *txLessonID
		}
		c.JSON(http.StatusOK, resp)
		return
	}

	if h.cfg.PaystackSecretKey == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Paystack not configured"})
		return
	}

	httpReq, _ := http.NewRequestWithContext(
		c.Request.Context(),
		http.MethodGet,
		"https://api.paystack.co/transaction/verify/"+reference,
		nil,
	)
	httpReq.Header.Set("Authorization", "Bearer "+h.cfg.PaystackSecretKey)

	resp, err := h.httpClient.Do(httpReq)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Failed to verify payment with Paystack"})
		return
	}
	defer resp.Body.Close()

	rawBody, _ := io.ReadAll(resp.Body)
	var verifyResp struct {
		Status bool `json:"status"`
		Data   struct {
			Status          string `json:"status"`
			Reference       string `json:"reference"`
			GatewayResponse string `json:"gateway_response"`
			ReceiptNumber   string `json:"receipt_number"`
		} `json:"data"`
	}
	if err := json.Unmarshal(rawBody, &verifyResp); err != nil || !verifyResp.Status {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Could not confirm payment status"})
		return
	}

	verifyStatus := strings.ToLower(strings.TrimSpace(verifyResp.Data.Status))
	if verifyStatus != "success" {
		msg := "Waiting for M-PESA payment confirmation…"
		if verifyStatus == "failed" || verifyStatus == "abandoned" || verifyStatus == "reversed" {
			_, _ = h.db.Exec(c.Request.Context(), `
				UPDATE payment_transactions
				SET status = 'failed', paystack_response = $2::jsonb, updated_at = NOW()
				WHERE reference = $1 AND status = 'pending'
			`, reference, string(rawBody))
			if strings.TrimSpace(verifyResp.Data.GatewayResponse) != "" {
				msg = verifyResp.Data.GatewayResponse
			} else {
				msg = "M-PESA payment was cancelled or failed. Please try again."
			}
		}
		c.JSON(http.StatusOK, gin.H{
			"status":           verifyStatus,
			"gateway_response": verifyResp.Data.GatewayResponse,
			"message":          msg,
		})
		return
	}

	if err := h.fulfillSuccessfulPayment(c.Request.Context(), reference, verifyResp.Data.ReceiptNumber, rawBody); err != nil {
		if isDuplicateMpesaReferenceErr(err) {
			c.JSON(http.StatusConflict, gin.H{
				"error": "This M-PESA reference has already been used.",
				"code":  "DUPLICATE_MPESA_REFERENCE",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Payment confirmed but failed to unlock access"})
		return
	}

	msg := "Payment verified and unit unlocked!"
	out := gin.H{
		"status":  "success",
		"unit_id": txUnitID,
		"message": msg,
	}
	if txLessonID != nil {
		out["lesson_id"] = *txLessonID
		out["message"] = "Payment verified and recording unlocked!"
	}

	c.JSON(http.StatusOK, out)
}

// VerifyPaystackSignature checks HMAC-SHA512(body, secretKey) against X-Paystack-Signature.
func VerifyPaystackSignature(body []byte, signatureHeader, secretKey string) bool {
	if secretKey == "" || signatureHeader == "" {
		return false
	}
	mac := hmac.New(sha512.New, []byte(secretKey))
	mac.Write(body)
	expected := hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(strings.ToLower(expected)), []byte(strings.ToLower(strings.TrimSpace(signatureHeader))))
}

type paystackWebhookEvent struct {
	Event string `json:"event"`
	Data  struct {
		Reference     string `json:"reference"`
		Status        string `json:"status"`
		Amount        int    `json:"amount"`
		Currency      string `json:"currency"`
		ReceiptNumber string `json:"receipt_number"`
	} `json:"data"`
}

// PaystackWebhook verifies X-Paystack-Signature using HMAC-SHA512 and auto-unlocks
// either the single recording (lesson_enrollments) or full unit (enrollments) on charge.success.
func (h *PaymentsHandler) PaystackWebhook(c *gin.Context) {
	rawBody, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Unable to read request body"})
		return
	}

	signature := c.GetHeader("X-Paystack-Signature")
	if !VerifyPaystackSignature(rawBody, signature, h.cfg.PaystackSecretKey) {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid Paystack webhook signature"})
		return
	}

	var event paystackWebhookEvent
	if err := json.Unmarshal(rawBody, &event); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid webhook payload"})
		return
	}

	if event.Event == "charge.success" && event.Data.Status == "success" && event.Data.Reference != "" {
		if err := h.fulfillSuccessfulPayment(c.Request.Context(), event.Data.Reference, event.Data.ReceiptNumber, rawBody); err != nil {
			if isDuplicateMpesaReferenceErr(err) {
				c.JSON(http.StatusConflict, gin.H{
					"error": "Duplicate M-PESA reference detected",
					"code":  "DUPLICATE_MPESA_REFERENCE",
				})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fulfill enrollment"})
			return
		}
	}

	c.JSON(http.StatusOK, gin.H{"received": true})
}

// fulfillSuccessfulPayment marks the transaction as succeeded and upserts either
// a single-recording enrollment (lesson_enrollments) or a full-unit enrollment (enrollments) idempotently.
func (h *PaymentsHandler) fulfillSuccessfulPayment(ctx context.Context, reference string, receiptNumber string, rawPayload []byte) error {
	tx, err := h.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var userID, unitID uuid.UUID
	var lessonID *uuid.UUID
	var currentStatus string
	err = tx.QueryRow(ctx, `
		SELECT user_id, unit_id, lesson_id, status
		FROM payment_transactions
		WHERE reference = $1
		FOR UPDATE
	`, reference).Scan(&userID, &unitID, &lessonID, &currentStatus)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // Ignore unknown reference
		}
		return err
	}

	// Idempotent guard: already fulfilled
	if currentStatus == "success" {
		return tx.Commit(ctx)
	}

	var durationDays int
	if err := tx.QueryRow(ctx, `SELECT access_duration_days FROM units WHERE id = $1`, unitID).Scan(&durationDays); err != nil {
		durationDays = 180
	}
	if durationDays <= 0 {
		durationDays = 180
	}

	normalizedReceipt, _ := NormalizeMpesaReference(receiptNumber)

	_, err = tx.Exec(ctx, `
		UPDATE payment_transactions
		SET
			status = 'success',
			paid_at = NOW(),
			mpesa_reference = COALESCE(NULLIF(BTRIM(mpesa_reference), ''), $3),
			paystack_response = $2::jsonb,
			updated_at = NOW()
		WHERE reference = $1
	`, reference, string(rawPayload), normalizedReceipt)
	if err != nil {
		return err
	}

	if lessonID != nil && *lessonID != uuid.Nil {
		_, err = tx.Exec(ctx, `
			INSERT INTO lesson_enrollments (user_id, lesson_id, source, expires_at, access_source)
			VALUES ($1, $2, 'recording', NOW() + make_interval(days => $3), 'paystack')
			ON CONFLICT (user_id, lesson_id)
			DO UPDATE SET
				source = 'recording',
				expires_at = GREATEST(COALESCE(lesson_enrollments.expires_at, NOW()), NOW()) + make_interval(days => $3),
				access_source = 'paystack',
				updated_at = NOW()
		`, userID, *lessonID, durationDays)
		if err != nil {
			return err
		}
	} else {
		_, err = tx.Exec(ctx, `
			INSERT INTO enrollments (user_id, unit_id, source, includes_recordings, expires_at, access_source)
			VALUES ($1, $2, 'unit', TRUE, NOW() + make_interval(days => $3), 'paystack')
			ON CONFLICT (user_id, unit_id)
			DO UPDATE SET
				source = 'unit',
				includes_recordings = TRUE,
				expires_at = GREATEST(enrollments.expires_at, NOW()) + make_interval(days => $3),
				access_source = 'paystack',
				updated_at = NOW()
		`, userID, unitID, durationDays)
		if err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}
