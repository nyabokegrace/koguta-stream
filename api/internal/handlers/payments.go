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
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nyabokegrace/koguta-stream/api/internal/config"
	"github.com/nyabokegrace/koguta-stream/api/internal/middleware"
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

type initPaymentRequest struct {
	UnitID uuid.UUID `json:"unit_id" binding:"required"`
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
// a Paystack KES checkout session (supporting M-PESA mobile money and cards).
func (h *PaymentsHandler) InitializePayment(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	var req initPaymentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A valid unit_id is required"})
		return
	}

	if h.cfg.PaystackSecretKey == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Paystack payment gateway is not configured"})
		return
	}

	var unitCode, unitTitle string
	var priceKES int
	err := h.db.QueryRow(c.Request.Context(), `
		SELECT code, title, price_kes FROM units WHERE id = $1 AND is_active = TRUE
	`, req.UnitID).Scan(&unitCode, &unitTitle, &priceKES)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load unit pricing"})
		return
	}

	// Check if student already has active enrollment
	var existingID uuid.UUID
	err = h.db.QueryRow(c.Request.Context(), `
		SELECT id FROM enrollments WHERE user_id = $1 AND unit_id = $2 AND expires_at > NOW()
	`, user.ID, req.UnitID).Scan(&existingID)
	if err == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "You already have active access to this unit."})
		return
	}

	reference := fmt.Sprintf("KGT-%d-%s", time.Now().Unix(), strings.ToUpper(uuid.NewString()[:8]))

	_, err = h.db.Exec(c.Request.Context(), `
		INSERT INTO payment_transactions (user_id, unit_id, reference, amount_kes, currency, status)
		VALUES ($1, $2, $3, $4, 'KES', 'pending')
	`, user.ID, req.UnitID, reference, priceKES)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to record transaction"})
		return
	}

	payload := map[string]interface{}{
		"email":        user.Email,
		"amount":       priceKES * 100, // Paystack expects lowest currency subunit (cents)
		"currency":     "KES",
		"reference":    reference,
		"callback_url": h.cfg.PaystackCallbackURL,
		"channels":     []string{"mobile_money", "card"},
		"metadata": map[string]interface{}{
			"user_id":      user.ID.String(),
			"unit_id":      req.UnitID.String(),
			"unit_code":    unitCode,
			"unit_title":   unitTitle,
			"student_name": user.FullName,
		},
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

	c.JSON(http.StatusOK, gin.H{
		"authorization_url": psResp.Data.AuthorizationURL,
		"access_code":       psResp.Data.AccessCode,
		"reference":         psResp.Data.Reference,
		"amount_kes":        priceKES,
		"unit_code":         unitCode,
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
	var txUserID uuid.UUID
	var status string
	err := h.db.QueryRow(c.Request.Context(), `
		SELECT user_id, status FROM payment_transactions WHERE reference = $1
	`, reference).Scan(&txUserID, &status)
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
		c.JSON(http.StatusOK, gin.H{"status": "success", "message": "Unit is already unlocked!"})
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
			Status    string `json:"status"`
			Reference string `json:"reference"`
		} `json:"data"`
	}
	if err := json.Unmarshal(rawBody, &verifyResp); err != nil || !verifyResp.Status {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Could not confirm payment status"})
		return
	}

	if verifyResp.Data.Status != "success" {
		c.JSON(http.StatusOK, gin.H{"status": verifyResp.Data.Status, "message": "Payment has not completed yet"})
		return
	}

	if err := h.fulfillSuccessfulPayment(c.Request.Context(), reference, rawBody); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Payment confirmed but failed to unlock unit"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":  "success",
		"message": "Payment verified and unit unlocked!",
	})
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
		Reference string `json:"reference"`
		Status    string `json:"status"`
		Amount    int    `json:"amount"`
		Currency  string `json:"currency"`
	} `json:"data"`
}

// PaystackWebhook verifies X-Paystack-Signature using HMAC-SHA512 and auto-unlocks units on charge.success.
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
		if err := h.fulfillSuccessfulPayment(c.Request.Context(), event.Data.Reference, rawBody); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fulfill enrollment"})
			return
		}
	}

	c.JSON(http.StatusOK, gin.H{"received": true})
}

// fulfillSuccessfulPayment marks the transaction as succeeded and upserts the enrollment idempotently.
func (h *PaymentsHandler) fulfillSuccessfulPayment(ctx context.Context, reference string, rawPayload []byte) error {
	tx, err := h.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var userID, unitID uuid.UUID
	var currentStatus string
	err = tx.QueryRow(ctx, `
		SELECT user_id, unit_id, status
		FROM payment_transactions
		WHERE reference = $1
		FOR UPDATE
	`, reference).Scan(&userID, &unitID, &currentStatus)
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

	_, err = tx.Exec(ctx, `
		UPDATE payment_transactions
		SET status = 'success', paid_at = NOW(), paystack_response = $2::jsonb, updated_at = NOW()
		WHERE reference = $1
	`, reference, string(rawPayload))
	if err != nil {
		return err
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO enrollments (user_id, unit_id, expires_at, access_source)
		VALUES ($1, $2, NOW() + make_interval(days => $3), 'paystack')
		ON CONFLICT (user_id, unit_id)
		DO UPDATE SET
			expires_at = GREATEST(enrollments.expires_at, NOW()) + make_interval(days => $3),
			access_source = 'paystack',
			updated_at = NOW()
	`, userID, unitID, durationDays)
	if err != nil {
		return err
	}

	return tx.Commit(ctx)
}

type bunnyWebhookPayload struct {
	VideoLibraryID int64  `json:"VideoLibraryId"`
	VideoGuid      string `json:"VideoGuid"`
	Status         int    `json:"Status"`
}

// BunnyWebhook receives Bunny Stream encoding lifecycle events and marks lessons 'ready'.
// Bunny Status codes: 0=Queued, 1=Processing, 2=Encoding, 3=Finished, 4=ResolutionFinished, 5=Failed, 6=PresignedUploadStarted, 7=PresignedUploadFinished, 8=PresignedUploadFailed.
func (h *PaymentsHandler) BunnyWebhook(c *gin.Context) {
	if h.cfg.BunnyWebhookSecret != "" {
		provided := c.Query("secret")
		if provided == "" {
			provided = c.GetHeader("X-Bunny-Webhook-Secret")
		}
		if provided != h.cfg.BunnyWebhookSecret {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid webhook secret"})
			return
		}
	}

	var payload bunnyWebhookPayload
	if err := c.ShouldBindJSON(&payload); err != nil || payload.VideoGuid == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid Bunny webhook payload"})
		return
	}

	var nextStatus string
	switch payload.Status {
	case 3, 4:
		nextStatus = "ready"
	case 5, 8:
		nextStatus = "failed"
	case 0, 1, 2, 7:
		nextStatus = "processing"
	default:
		nextStatus = "uploading"
	}

	_, err := h.db.Exec(c.Request.Context(), `
		UPDATE lessons
		SET status = $2, updated_at = NOW()
		WHERE bunny_video_id = $1
	`, payload.VideoGuid, nextStatus)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update lesson status"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"received": true,
		"video_id": payload.VideoGuid,
		"status":   nextStatus,
	})
}
