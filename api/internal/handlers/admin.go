package handlers

import (
	"bytes"
	"crypto/sha256"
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

type AdminHandler struct {
	db         *pgxpool.Pool
	cfg        *config.Config
	httpClient *http.Client
}

func NewAdminHandler(db *pgxpool.Pool, cfg *config.Config) *AdminHandler {
	return &AdminHandler{
		db:         db,
		cfg:        cfg,
		httpClient: &http.Client{Timeout: 20 * time.Second},
	}
}

type adminUnitSummary struct {
	models.Unit
	LessonCount     int `json:"lesson_count"`
	ReadyLessons    int `json:"ready_lessons"`
	EnrolledCount   int `json:"enrolled_count"`
}

// ListUnits returns all units with lesson and active enrollment metrics for the Admin Portal.
func (h *AdminHandler) ListUnits(c *gin.Context) {
	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			u.id, u.code, u.title, u.description, u.price_kes,
			u.access_duration_days, u.is_active, u.sort_order,
			u.created_at, u.updated_at,
			COUNT(DISTINCT l.id) AS lesson_count,
			COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'ready') AS ready_lessons,
			COUNT(DISTINCT e.id) FILTER (WHERE e.expires_at > NOW()) AS enrolled_count
		FROM units u
		LEFT JOIN lessons l ON l.unit_id = u.id
		LEFT JOIN enrollments e ON e.unit_id = u.id
		GROUP BY u.id
		ORDER BY u.sort_order ASC, u.code ASC
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load units"})
		return
	}
	defer rows.Close()

	units := make([]adminUnitSummary, 0)
	for rows.Next() {
		var u adminUnitSummary
		if err := rows.Scan(
			&u.ID, &u.Code, &u.Title, &u.Description, &u.PriceKES,
			&u.AccessDurationDays, &u.IsActive, &u.SortOrder,
			&u.CreatedAt, &u.UpdatedAt,
			&u.LessonCount, &u.ReadyLessons, &u.EnrolledCount,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse units"})
			return
		}
		units = append(units, u)
	}

	c.JSON(http.StatusOK, gin.H{"units": units})
}

type createUnitRequest struct {
	Code               string `json:"code" binding:"required,min=2,max=20"`
	Title              string `json:"title" binding:"required,min=2,max=200"`
	Description        string `json:"description"`
	PriceKES           int    `json:"price_kes" binding:"gte=0"`
	AccessDurationDays int    `json:"access_duration_days"`
	SortOrder          int    `json:"sort_order"`
}

func (h *AdminHandler) CreateUnit(c *gin.Context) {
	var req createUnitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid unit details"})
		return
	}
	if req.AccessDurationDays <= 0 {
		req.AccessDurationDays = 180
	}

	var u models.Unit
	err := h.db.QueryRow(c.Request.Context(), `
		INSERT INTO units (code, title, description, price_kes, access_duration_days, sort_order)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, code, title, description, price_kes, access_duration_days, is_active, sort_order, created_at, updated_at
	`, strings.TrimSpace(req.Code), strings.TrimSpace(req.Title), strings.TrimSpace(req.Description), req.PriceKES, req.AccessDurationDays, req.SortOrder).Scan(
		&u.ID, &u.Code, &u.Title, &u.Description, &u.PriceKES,
		&u.AccessDurationDays, &u.IsActive, &u.SortOrder, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			c.JSON(http.StatusConflict, gin.H{"error": "A unit with that code already exists"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create unit"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"unit": u})
}

type updateUnitRequest struct {
	Title              *string `json:"title"`
	Description        *string `json:"description"`
	PriceKES           *int    `json:"price_kes"`
	AccessDurationDays *int    `json:"access_duration_days"`
	IsActive           *bool   `json:"is_active"`
	SortOrder          *int    `json:"sort_order"`
}

func (h *AdminHandler) UpdateUnit(c *gin.Context) {
	unitID, err := uuid.Parse(c.Param("unitId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid unit ID"})
		return
	}

	var req updateUnitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid update payload"})
		return
	}

	if req.PriceKES != nil && *req.PriceKES < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Price must be zero or positive"})
		return
	}
	if req.AccessDurationDays != nil && *req.AccessDurationDays <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Access duration must be at least 1 day"})
		return
	}

	var u models.Unit
	err = h.db.QueryRow(c.Request.Context(), `
		UPDATE units
		SET
			title = COALESCE($2, title),
			description = COALESCE($3, description),
			price_kes = COALESCE($4, price_kes),
			access_duration_days = COALESCE($5, access_duration_days),
			is_active = COALESCE($6, is_active),
			sort_order = COALESCE($7, sort_order),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, code, title, description, price_kes, access_duration_days, is_active, sort_order, created_at, updated_at
	`, unitID, req.Title, req.Description, req.PriceKES, req.AccessDurationDays, req.IsActive, req.SortOrder).Scan(
		&u.ID, &u.Code, &u.Title, &u.Description, &u.PriceKES,
		&u.AccessDurationDays, &u.IsActive, &u.SortOrder, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update unit"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Unit updated successfully",
		"unit":    u,
	})
}

type initVideoRequest struct {
	UnitID      uuid.UUID `json:"unit_id" binding:"required"`
	Title       string    `json:"title" binding:"required,min=2,max=255"`
	Description string    `json:"description"`
	NotesPDFURL string    `json:"notes_pdf_url"`
	SortOrder   int       `json:"sort_order"`
}

type bunnyCreateVideoResponse struct {
	GUID  string `json:"guid"`
	Title string `json:"title"`
}

// InitVideo creates a video object in Bunny Stream (library 633941), inserts a lesson row,
// and returns pre-signed TUS upload credentials for direct browser-to-Bunny upload.
func (h *AdminHandler) InitVideo(c *gin.Context) {
	var req initVideoRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Unit ID and lecture title are required"})
		return
	}

	if h.cfg.BunnyAPIKey == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Bunny Stream API key is not configured on the server"})
		return
	}

	// Ensure unit exists and compute default sort_order if omitted
	var unitCode string
	if err := h.db.QueryRow(c.Request.Context(), `SELECT code FROM units WHERE id = $1`, req.UnitID).Scan(&unitCode); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Selected unit not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify unit"})
		return
	}

	sortOrder := req.SortOrder
	if sortOrder <= 0 {
		_ = h.db.QueryRow(c.Request.Context(), `
			SELECT COALESCE(MAX(sort_order), 0) + 1 FROM lessons WHERE unit_id = $1
		`, req.UnitID).Scan(&sortOrder)
	}

	// Step 1: Create video object in Bunny Stream
	bunnyTitle := fmt.Sprintf("[%s] %s", unitCode, strings.TrimSpace(req.Title))
	payloadBytes, _ := json.Marshal(map[string]string{"title": bunnyTitle})

	bunnyURL := fmt.Sprintf("https://video.bunnycdn.com/library/%s/videos", h.cfg.BunnyLibraryID)
	httpReq, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, bunnyURL, bytes.NewReader(payloadBytes))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build Bunny Stream request"})
		return
	}
	httpReq.Header.Set("AccessKey", h.cfg.BunnyAPIKey)
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")

	resp, err := h.httpClient.Do(httpReq)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Failed to reach Bunny Stream API"})
		return
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		c.JSON(http.StatusBadGateway, gin.H{
			"error":   "Bunny Stream rejected video creation",
			"details": string(respBody),
		})
		return
	}

	var bunnyResp bunnyCreateVideoResponse
	if err := json.Unmarshal(respBody, &bunnyResp); err != nil || bunnyResp.GUID == "" {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Invalid response from Bunny Stream"})
		return
	}

	// Step 2: Persist lesson in PostgreSQL
	var lesson models.Lesson
	err = h.db.QueryRow(c.Request.Context(), `
		INSERT INTO lessons (unit_id, title, description, bunny_video_id, status, notes_pdf_url, sort_order)
		VALUES ($1, $2, $3, $4, 'uploading', $5, $6)
		RETURNING id, unit_id, title, description, bunny_video_id, status, notes_pdf_url, duration_seconds, sort_order, created_at, updated_at
	`, req.UnitID, strings.TrimSpace(req.Title), strings.TrimSpace(req.Description), bunnyResp.GUID, strings.TrimSpace(req.NotesPDFURL), sortOrder).Scan(
		&lesson.ID, &lesson.UnitID, &lesson.Title, &lesson.Description, &lesson.BunnyVideoID,
		&lesson.Status, &lesson.NotesPDFURL, &lesson.DurationSeconds, &lesson.SortOrder,
		&lesson.CreatedAt, &lesson.UpdatedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Video created on Bunny Stream but failed to save lesson"})
		return
	}

	// Step 3: Compute TUS upload SHA256 signature:
	// SHA256(library_id + api_key + expiration_time + video_id)
	expirationTime := time.Now().Add(24 * time.Hour).Unix()
	signature := GenerateBunnyTUSSignature(h.cfg.BunnyLibraryID, h.cfg.BunnyAPIKey, expirationTime, bunnyResp.GUID)

	c.JSON(http.StatusCreated, gin.H{
		"lesson": lesson,
		"tus": gin.H{
			"endpoint":                "https://video.bunnycdn.com/tusupload",
			"library_id":              h.cfg.BunnyLibraryID,
			"video_id":                bunnyResp.GUID,
			"expiration_time":         expirationTime,
			"authorization_signature": signature,
		},
	})
}

// GenerateBunnyTUSSignature computes SHA256(libraryId + apiKey + expirationTime + videoId).
func GenerateBunnyTUSSignature(libraryID, apiKey string, expirationTime int64, videoID string) string {
	raw := fmt.Sprintf("%s%s%d%s", libraryID, apiKey, expirationTime, videoID)
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

// SearchStudents lets the admin search registered students by email or name.
func (h *AdminHandler) SearchStudents(c *gin.Context) {
	q := strings.TrimSpace(c.Query("q"))
	pattern := "%" + strings.ToLower(q) + "%"

	rows, err := h.db.Query(c.Request.Context(), `
		SELECT id, full_name, email, role, created_at, updated_at
		FROM users
		WHERE role = 'student'
		  AND ($1 = '' OR LOWER(email) LIKE $2 OR LOWER(full_name) LIKE $2)
		ORDER BY created_at DESC
		LIMIT 25
	`, q, pattern)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to search students"})
		return
	}
	defer rows.Close()

	students := make([]models.User, 0)
	for rows.Next() {
		var s models.User
		if err := rows.Scan(&s.ID, &s.FullName, &s.Email, &s.Role, &s.CreatedAt, &s.UpdatedAt); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read students"})
			return
		}
		students = append(students, s)
	}

	c.JSON(http.StatusOK, gin.H{"students": students})
}

type recentEnrollment struct {
	ID           uuid.UUID `json:"id"`
	UserEmail    string    `json:"user_email"`
	UserFullName string    `json:"user_full_name"`
	UnitCode     string    `json:"unit_code"`
	UnitTitle    string    `json:"unit_title"`
	ExpiresAt    time.Time `json:"expires_at"`
	AccessSource string    `json:"access_source"`
	CreatedAt    time.Time `json:"created_at"`
}

func (h *AdminHandler) ListEnrollments(c *gin.Context) {
	rows, err := h.db.Query(c.Request.Context(), `
		SELECT e.id, u.email, u.full_name, un.code, un.title, e.expires_at, e.access_source, e.created_at
		FROM enrollments e
		JOIN users u ON u.id = e.user_id
		JOIN units un ON un.id = e.unit_id
		ORDER BY e.updated_at DESC
		LIMIT 50
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load enrollments"})
		return
	}
	defer rows.Close()

	list := make([]recentEnrollment, 0)
	for rows.Next() {
		var r recentEnrollment
		if err := rows.Scan(&r.ID, &r.UserEmail, &r.UserFullName, &r.UnitCode, &r.UnitTitle, &r.ExpiresAt, &r.AccessSource, &r.CreatedAt); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse enrollments"})
			return
		}
		list = append(list, r)
	}

	c.JSON(http.StatusOK, gin.H{"enrollments": list})
}

type grantEnrollmentRequest struct {
	Email        string    `json:"email" binding:"required,email"`
	UnitID       uuid.UUID `json:"unit_id" binding:"required"`
	DurationDays int       `json:"duration_days"`
}

// GrantEnrollment manually unlocks a unit for a student by email address.
func (h *AdminHandler) GrantEnrollment(c *gin.Context) {
	admin := middleware.GetCurrentUser(c)

	var req grantEnrollmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Valid student email and unit selection are required"})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))

	var studentID uuid.UUID
	var studentName string
	err := h.db.QueryRow(c.Request.Context(), `
		SELECT id, full_name FROM users WHERE LOWER(email) = $1
	`, email).Scan(&studentID, &studentName)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "No registered student found with that email address"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to look up student"})
		return
	}

	var unitCode, unitTitle string
	var defaultDays int
	err = h.db.QueryRow(c.Request.Context(), `
		SELECT code, title, access_duration_days FROM units WHERE id = $1
	`, req.UnitID).Scan(&unitCode, &unitTitle, &defaultDays)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to look up unit"})
		return
	}

	days := req.DurationDays
	if days <= 0 {
		days = defaultDays
		if days <= 0 {
			days = 180
		}
	}

	var enrollment models.Enrollment
	err = h.db.QueryRow(c.Request.Context(), `
		INSERT INTO enrollments (user_id, unit_id, expires_at, access_source, granted_by)
		VALUES ($1, $2, NOW() + make_interval(days => $3), 'manual_admin', $4)
		ON CONFLICT (user_id, unit_id)
		DO UPDATE SET
			expires_at = GREATEST(enrollments.expires_at, NOW()) + make_interval(days => $3),
			access_source = 'manual_admin',
			granted_by = $4,
			updated_at = NOW()
		RETURNING id, user_id, unit_id, expires_at, access_source, granted_by, created_at, updated_at
	`, studentID, req.UnitID, days, admin.ID).Scan(
		&enrollment.ID, &enrollment.UserID, &enrollment.UnitID,
		&enrollment.ExpiresAt, &enrollment.AccessSource, &enrollment.GrantedBy,
		&enrollment.CreatedAt, &enrollment.UpdatedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to grant enrollment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      fmt.Sprintf("Access granted to %s for %s (%s)", studentName, unitCode, unitTitle),
		"enrollment":   enrollment,
		"student_name": studentName,
		"unit_code":    unitCode,
	})
}
