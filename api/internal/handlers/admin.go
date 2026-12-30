package handlers

import (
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
	db  *pgxpool.Pool
	cfg *config.Config
}

func NewAdminHandler(db *pgxpool.Pool, cfg *config.Config) *AdminHandler {
	return &AdminHandler{
		db:  db,
		cfg: cfg,
	}
}

type adminUnitSummary struct {
	models.Unit
	LessonCount   int `json:"lesson_count"`
	ReadyLessons  int `json:"ready_lessons"`
	EnrolledCount int `json:"enrolled_count"`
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

type adminLessonSummary struct {
	models.Lesson
	UnitCode  string `json:"unit_code"`
	UnitTitle string `json:"unit_title"`
}

// ListLessons returns all lessons across units ordered by week_number, unit sort_order, and lesson sort_order.
func (h *AdminHandler) ListLessons(c *gin.Context) {
	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			l.id, l.unit_id, l.title, l.topic, l.description,
			l.week_number, l.price_kes,
			l.video_provider, l.video_url, l.embed_url,
			l.status, l.notes_pdf_url, l.duration_seconds, l.sort_order,
			l.created_at, l.updated_at,
			u.code, u.title
		FROM lessons l
		JOIN units u ON u.id = l.unit_id
		ORDER BY l.week_number ASC, u.sort_order ASC, l.sort_order ASC, l.created_at DESC
		LIMIT 500
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load lessons"})
		return
	}
	defer rows.Close()

	lessons := make([]adminLessonSummary, 0)
	for rows.Next() {
		var l adminLessonSummary
		if err := rows.Scan(
			&l.ID, &l.UnitID, &l.Title, &l.Topic, &l.Description,
			&l.WeekNumber, &l.PriceKES,
			&l.VideoProvider, &l.VideoURL, &l.EmbedURL,
			&l.Status, &l.NotesPDFURL, &l.DurationSeconds, &l.SortOrder,
			&l.CreatedAt, &l.UpdatedAt,
			&l.UnitCode, &l.UnitTitle,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse lessons"})
			return
		}
		lessons = append(lessons, l)
	}

	c.JSON(http.StatusOK, gin.H{"lessons": lessons})
}

type createLessonRequest struct {
	UnitID          uuid.UUID `json:"unit_id" binding:"required"`
	Title           string    `json:"title" binding:"required,min=2,max=255"`
	Topic           string    `json:"topic"`
	Description     string    `json:"description"`
	WeekNumber      int       `json:"week_number"`
	PriceKES        *int      `json:"price_kes"`
	VideoProvider   string    `json:"video_provider"`
	VideoURL        string    `json:"video_url"`
	EmbedURL        string    `json:"embed_url"`
	NotesPDFURL     string    `json:"notes_pdf_url"`
	DurationSeconds int       `json:"duration_seconds"`
	DurationMinutes int       `json:"duration_minutes"`
	SortOrder       int       `json:"sort_order"`
}

// CreateLesson publishes a new lesson (defaulting to YouTube Unlisted embed, Week 1, KES 100) into a unit's syllabus.
func (h *AdminHandler) CreateLesson(c *gin.Context) {
	var req createLessonRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Unit ID and lecture title are required"})
		return
	}

	weekNumber := req.WeekNumber
	if weekNumber <= 0 {
		weekNumber = 1
	}

	priceKES := 100
	if req.PriceKES != nil {
		if *req.PriceKES < 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Price must be zero or positive"})
			return
		}
		priceKES = *req.PriceKES
	}

	topic := strings.TrimSpace(req.Topic)
	if len(topic) > 255 {
		topic = topic[:255]
	}

	var unitCode, unitTitle string
	if err := h.db.QueryRow(c.Request.Context(), `SELECT code, title FROM units WHERE id = $1`, req.UnitID).Scan(&unitCode, &unitTitle); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Selected unit not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify unit"})
		return
	}

	provider := strings.ToLower(strings.TrimSpace(req.VideoProvider))
	if provider == "" {
		provider = "youtube"
	}

	videoURL := strings.TrimSpace(req.VideoURL)
	embedURL := strings.TrimSpace(req.EmbedURL)

	if provider == "youtube" {
		source := videoURL
		if source == "" {
			source = embedURL
		}
		videoID, resolvedEmbed, ok := BuildYouTubeEmbedURL(source)
		if !ok {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Please provide a valid YouTube Unlisted URL or 11-character video ID"})
			return
		}
		if videoURL == "" {
			videoURL = "https://youtu.be/" + videoID
		}
		embedURL = resolvedEmbed
	} else if videoURL == "" && embedURL == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "A video URL is required"})
		return
	}

	sortOrder := req.SortOrder
	if sortOrder <= 0 {
		_ = h.db.QueryRow(c.Request.Context(), `
			SELECT COALESCE(MAX(sort_order), 0) + 1 FROM lessons WHERE unit_id = $1 AND week_number = $2
		`, req.UnitID, weekNumber).Scan(&sortOrder)
	}

	durationSeconds := req.DurationSeconds
	if durationSeconds <= 0 && req.DurationMinutes > 0 {
		durationSeconds = req.DurationMinutes * 60
	}

	var lesson models.Lesson
	err := h.db.QueryRow(c.Request.Context(), `
		INSERT INTO lessons (unit_id, title, topic, description, week_number, price_kes, video_provider, video_url, embed_url, status, notes_pdf_url, duration_seconds, sort_order)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ready', $10, $11, $12)
		RETURNING id, unit_id, title, topic, description, week_number, price_kes, video_provider, video_url, embed_url, status, notes_pdf_url, duration_seconds, sort_order, created_at, updated_at
	`, req.UnitID, strings.TrimSpace(req.Title), topic, strings.TrimSpace(req.Description), weekNumber, priceKES, provider, videoURL, embedURL, strings.TrimSpace(req.NotesPDFURL), durationSeconds, sortOrder).Scan(
		&lesson.ID, &lesson.UnitID, &lesson.Title, &lesson.Topic, &lesson.Description,
		&lesson.WeekNumber, &lesson.PriceKES,
		&lesson.VideoProvider, &lesson.VideoURL, &lesson.EmbedURL,
		&lesson.Status, &lesson.NotesPDFURL, &lesson.DurationSeconds, &lesson.SortOrder,
		&lesson.CreatedAt, &lesson.UpdatedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save lesson"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"lesson":     lesson,
		"unit_code":  unitCode,
		"unit_title": unitTitle,
	})
}

// DeleteLesson removes a lesson from a unit syllabus.
func (h *AdminHandler) DeleteLesson(c *gin.Context) {
	lessonID, err := uuid.Parse(c.Param("lessonId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid lesson ID"})
		return
	}

	var deletedTitle string
	err = h.db.QueryRow(c.Request.Context(), `
		DELETE FROM lessons WHERE id = $1 RETURNING title
	`, lessonID).Scan(&deletedTitle)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Lesson not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete lesson"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": fmt.Sprintf("Deleted \"%s\"", deletedTitle),
	})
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
	ID                 uuid.UUID  `json:"id"`
	Scope              string     `json:"scope"`
	Source             string     `json:"source"`
	IncludesRecordings bool       `json:"includes_recordings"`
	UserID             uuid.UUID  `json:"user_id"`
	UserEmail          string     `json:"user_email"`
	UserFullName       string     `json:"user_full_name"`
	UnitID             uuid.UUID  `json:"unit_id"`
	UnitCode           string     `json:"unit_code"`
	UnitTitle          string     `json:"unit_title"`
	LessonID           *uuid.UUID `json:"lesson_id,omitempty"`
	LessonTitle        string     `json:"lesson_title,omitempty"`
	WeekNumber         int        `json:"week_number,omitempty"`
	PriceKES           int        `json:"price_kes,omitempty"`
	ExpiresAt          *time.Time `json:"expires_at,omitempty"`
	AccessSource       string     `json:"access_source"`
	CreatedAt          time.Time  `json:"created_at"`
}

func (h *AdminHandler) ListEnrollments(c *gin.Context) {
	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			id, scope, source, includes_recordings, user_id, user_email, user_full_name,
			unit_id, unit_code, unit_title,
			lesson_id, lesson_title, week_number, price_kes,
			expires_at, access_source, created_at
		FROM (
			SELECT
				e.id,
				'unit' AS scope,
				e.source,
				e.includes_recordings,
				e.user_id,
				u.email AS user_email,
				u.full_name AS user_full_name,
				e.unit_id,
				un.code AS unit_code,
				un.title AS unit_title,
				NULL::uuid AS lesson_id,
				'' AS lesson_title,
				0 AS week_number,
				un.price_kes AS price_kes,
				e.expires_at,
				e.access_source,
				e.created_at,
				e.updated_at
			FROM enrollments e
			JOIN users u ON u.id = e.user_id
			JOIN units un ON un.id = e.unit_id

			UNION ALL

			SELECT
				le.id,
				'lesson' AS scope,
				le.source,
				TRUE AS includes_recordings,
				le.user_id,
				u.email AS user_email,
				u.full_name AS user_full_name,
				l.unit_id,
				un.code AS unit_code,
				un.title AS unit_title,
				le.lesson_id,
				l.title AS lesson_title,
				l.week_number,
				l.price_kes,
				le.expires_at,
				le.access_source,
				le.created_at,
				le.updated_at
			FROM lesson_enrollments le
			JOIN users u ON u.id = le.user_id
			JOIN lessons l ON l.id = le.lesson_id
			JOIN units un ON un.id = l.unit_id
		) combined
		ORDER BY updated_at DESC
		LIMIT 200
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load enrollments"})
		return
	}
	defer rows.Close()

	list := make([]recentEnrollment, 0)
	for rows.Next() {
		var r recentEnrollment
		if err := rows.Scan(
			&r.ID, &r.Scope, &r.Source, &r.IncludesRecordings, &r.UserID, &r.UserEmail, &r.UserFullName,
			&r.UnitID, &r.UnitCode, &r.UnitTitle,
			&r.LessonID, &r.LessonTitle, &r.WeekNumber, &r.PriceKES,
			&r.ExpiresAt, &r.AccessSource, &r.CreatedAt,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse enrollments"})
			return
		}
		list = append(list, r)
	}

	c.JSON(http.StatusOK, gin.H{"enrollments": list})
}

type grantEnrollmentRequest struct {
	Email              string     `json:"email" binding:"required,email"`
	UnitID             *uuid.UUID `json:"unit_id"`
	LessonID           *uuid.UUID `json:"lesson_id"`
	DurationDays       int        `json:"duration_days"`
	Source             string     `json:"source"`
	IncludesRecordings *bool      `json:"includes_recordings"`
	MpesaReference     string     `json:"mpesa_reference"`
}

// GrantEnrollment manually unlocks either a single recording (lesson_id) or a unit (unit_id,
// with optional source & includes_recordings) for a student by email. If mpesa_reference is
// provided, it is atomically recorded in payment_transactions and rejects duplicates with 409.
func (h *AdminHandler) GrantEnrollment(c *gin.Context) {
	admin := middleware.GetCurrentUser(c)

	var req grantEnrollmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Valid student email is required"})
		return
	}

	hasLesson := req.LessonID != nil && *req.LessonID != uuid.Nil
	hasUnit := req.UnitID != nil && *req.UnitID != uuid.Nil
	if !hasLesson && !hasUnit {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please select either a recording (lesson_id) or an ATP unit (unit_id)"})
		return
	}

	mpesaRef, err := NormalizeMpesaReference(req.MpesaReference)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))

	var studentID uuid.UUID
	var studentName string
	err = h.db.QueryRow(c.Request.Context(), `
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

	tx, err := h.db.Begin(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start transaction"})
		return
	}
	defer func() { _ = tx.Rollback(c.Request.Context()) }()

	if hasLesson {
		var parentUnitID uuid.UUID
		var lessonTitle, unitCode, unitTitle string
		var weekNumber, priceKES, defaultDays int
		err = tx.QueryRow(c.Request.Context(), `
			SELECT l.unit_id, l.title, l.week_number, l.price_kes, u.code, u.title, u.access_duration_days
			FROM lessons l
			JOIN units u ON u.id = l.unit_id
			WHERE l.id = $1
		`, *req.LessonID).Scan(&parentUnitID, &lessonTitle, &weekNumber, &priceKES, &unitCode, &unitTitle, &defaultDays)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Recording not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to look up recording"})
			return
		}

		days := req.DurationDays
		if days <= 0 {
			days = defaultDays
			if days <= 0 {
				days = 180
			}
		}

		source := strings.TrimSpace(req.Source)
		if source == "" {
			source = "recording"
		}

		if mpesaRef != nil {
			amount := priceKES
			if amount <= 0 {
				amount = 100
			}
			internalRef := fmt.Sprintf("ADMIN-MPESA-%d-%s", time.Now().Unix(), strings.ToUpper(uuid.NewString()[:8]))
			_, err = tx.Exec(c.Request.Context(), `
				INSERT INTO payment_transactions (user_id, unit_id, lesson_id, reference, mpesa_reference, amount_kes, currency, status, paid_at)
				VALUES ($1, $2, $3, $4, $5, $6, 'KES', 'success', NOW())
			`, studentID, parentUnitID, *req.LessonID, internalRef, *mpesaRef, amount)
			if err != nil {
				if isDuplicateMpesaReferenceErr(err) {
					c.JSON(http.StatusConflict, gin.H{
						"error": "This M-PESA reference has already been used and cannot be reused.",
						"code":  "DUPLICATE_MPESA_REFERENCE",
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to record M-PESA reference"})
				return
			}
		}

		var lessonEnrollment models.LessonEnrollment
		err = tx.QueryRow(c.Request.Context(), `
			INSERT INTO lesson_enrollments (user_id, lesson_id, source, expires_at, access_source, granted_by)
			VALUES ($1, $2, $3, NOW() + make_interval(days => $4), 'manual_admin', $5)
			ON CONFLICT (user_id, lesson_id)
			DO UPDATE SET
				source = EXCLUDED.source,
				expires_at = GREATEST(COALESCE(lesson_enrollments.expires_at, NOW()), NOW() + make_interval(days => $4)),
				access_source = 'manual_admin',
				granted_by = $5,
				updated_at = NOW()
			RETURNING id, user_id, lesson_id, source, expires_at, access_source, granted_by, created_at, updated_at
		`, studentID, *req.LessonID, source, days, admin.ID).Scan(
			&lessonEnrollment.ID, &lessonEnrollment.UserID, &lessonEnrollment.LessonID,
			&lessonEnrollment.Source, &lessonEnrollment.ExpiresAt, &lessonEnrollment.AccessSource,
			&lessonEnrollment.GrantedBy, &lessonEnrollment.CreatedAt, &lessonEnrollment.UpdatedAt,
		)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to grant recording access"})
			return
		}

		if err := tx.Commit(c.Request.Context()); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save recording enrollment"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"message":           fmt.Sprintf("Unlocked %s Week %d — \"%s\" (KES %d) for %s", unitCode, weekNumber, lessonTitle, priceKES, studentName),
			"scope":             "lesson",
			"lesson_enrollment": lessonEnrollment,
			"student_name":      studentName,
			"unit_code":         unitCode,
			"unit_title":        unitTitle,
			"lesson_title":      lessonTitle,
		})
		return
	}

	var unitCode, unitTitle string
	var unitPriceKES, defaultDays int
	err = tx.QueryRow(c.Request.Context(), `
		SELECT code, title, price_kes, access_duration_days FROM units WHERE id = $1
	`, *req.UnitID).Scan(&unitCode, &unitTitle, &unitPriceKES, &defaultDays)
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

	source := strings.TrimSpace(req.Source)
	if source == "" {
		source = "unit"
	}
	includesRecordings := source == "unit"
	if req.IncludesRecordings != nil {
		includesRecordings = *req.IncludesRecordings
	}

	if mpesaRef != nil {
		amount := unitPriceKES
		if amount <= 0 {
			amount = 100
		}
		internalRef := fmt.Sprintf("ADMIN-MPESA-%d-%s", time.Now().Unix(), strings.ToUpper(uuid.NewString()[:8]))
		_, err = tx.Exec(c.Request.Context(), `
			INSERT INTO payment_transactions (user_id, unit_id, lesson_id, reference, mpesa_reference, amount_kes, currency, status, paid_at)
			VALUES ($1, $2, NULL, $3, $4, $5, 'KES', 'success', NOW())
		`, studentID, *req.UnitID, internalRef, *mpesaRef, amount)
		if err != nil {
			if isDuplicateMpesaReferenceErr(err) {
				c.JSON(http.StatusConflict, gin.H{
					"error": "This M-PESA reference has already been used and cannot be reused.",
					"code":  "DUPLICATE_MPESA_REFERENCE",
				})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to record M-PESA reference"})
			return
		}
	}

	var enrollment models.Enrollment
	err = tx.QueryRow(c.Request.Context(), `
		INSERT INTO enrollments (user_id, unit_id, source, includes_recordings, expires_at, access_source, granted_by)
		VALUES ($1, $2, $3, $4, NOW() + make_interval(days => $5), 'manual_admin', $6)
		ON CONFLICT (user_id, unit_id)
		DO UPDATE SET
			source = EXCLUDED.source,
			includes_recordings = EXCLUDED.includes_recordings,
			expires_at = GREATEST(enrollments.expires_at, NOW() + make_interval(days => $5)),
			access_source = 'manual_admin',
			granted_by = $6,
			updated_at = NOW()
		RETURNING id, user_id, unit_id, source, includes_recordings, expires_at, access_source, granted_by, created_at, updated_at
	`, studentID, *req.UnitID, source, includesRecordings, days, admin.ID).Scan(
		&enrollment.ID, &enrollment.UserID, &enrollment.UnitID,
		&enrollment.Source, &enrollment.IncludesRecordings,
		&enrollment.ExpiresAt, &enrollment.AccessSource, &enrollment.GrantedBy,
		&enrollment.CreatedAt, &enrollment.UpdatedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to grant enrollment"})
		return
	}

	if err := tx.Commit(c.Request.Context()); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save enrollment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      fmt.Sprintf("Access granted to %s for %s (%s)", studentName, unitCode, unitTitle),
		"scope":        "unit",
		"enrollment":   enrollment,
		"student_name": studentName,
		"unit_code":    unitCode,
	})
}

type revokeEnrollmentRequest struct {
	Email    string     `json:"email" binding:"required,email"`
	UnitID   *uuid.UUID `json:"unit_id"`
	LessonID *uuid.UUID `json:"lesson_id"`
}

// RevokeEnrollment removes either a single-recording or full-unit enrollment by student email.
func (h *AdminHandler) RevokeEnrollment(c *gin.Context) {
	var req revokeEnrollmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Valid student email is required"})
		return
	}

	hasLesson := req.LessonID != nil && *req.LessonID != uuid.Nil
	hasUnit := req.UnitID != nil && *req.UnitID != uuid.Nil
	if !hasLesson && !hasUnit {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Either lesson_id or unit_id is required"})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))

	if hasLesson {
		var studentName, unitCode, lessonTitle string
		err := h.db.QueryRow(c.Request.Context(), `
			DELETE FROM lesson_enrollments le
			USING users u, lessons l, units un
			WHERE le.user_id = u.id
			  AND le.lesson_id = l.id
			  AND l.unit_id = un.id
			  AND LOWER(u.email) = $1
			  AND le.lesson_id = $2
			RETURNING u.full_name, un.code, l.title
		`, email, *req.LessonID).Scan(&studentName, &unitCode, &lessonTitle)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "No active recording enrollment found for this student"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to revoke recording enrollment"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"message":      fmt.Sprintf("Revoked %s — \"%s\" access for %s", unitCode, lessonTitle, studentName),
			"student_name": studentName,
			"unit_code":    unitCode,
		})
		return
	}

	var studentName, unitCode string
	err := h.db.QueryRow(c.Request.Context(), `
		DELETE FROM enrollments e
		USING users u, units un
		WHERE e.user_id = u.id
		  AND e.unit_id = un.id
		  AND LOWER(u.email) = $1
		  AND e.unit_id = $2
		RETURNING u.full_name, un.code
	`, email, *req.UnitID).Scan(&studentName, &unitCode)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "No active enrollment found for this student and unit"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to revoke enrollment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      fmt.Sprintf("Revoked %s access for %s", unitCode, studentName),
		"student_name": studentName,
		"unit_code":    unitCode,
	})
}

// DeleteEnrollment removes either a full-unit or single-recording enrollment record by its UUID.
func (h *AdminHandler) DeleteEnrollment(c *gin.Context) {
	enrollmentID, err := uuid.Parse(c.Param("enrollmentId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid enrollment ID"})
		return
	}

	var studentName, unitCode string
	err = h.db.QueryRow(c.Request.Context(), `
		DELETE FROM enrollments e
		USING users u, units un
		WHERE e.user_id = u.id
		  AND e.unit_id = un.id
		  AND e.id = $1
		RETURNING u.full_name, un.code
	`, enrollmentID).Scan(&studentName, &unitCode)
	if err == nil {
		c.JSON(http.StatusOK, gin.H{
			"message":      fmt.Sprintf("Revoked %s access for %s", unitCode, studentName),
			"student_name": studentName,
			"unit_code":    unitCode,
		})
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to revoke enrollment"})
		return
	}

	var lessonTitle string
	err = h.db.QueryRow(c.Request.Context(), `
		DELETE FROM lesson_enrollments le
		USING users u, lessons l, units un
		WHERE le.user_id = u.id
		  AND le.lesson_id = l.id
		  AND l.unit_id = un.id
		  AND le.id = $1
		RETURNING u.full_name, un.code, l.title
	`, enrollmentID).Scan(&studentName, &unitCode, &lessonTitle)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Enrollment not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to revoke enrollment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      fmt.Sprintf("Revoked %s — \"%s\" access for %s", unitCode, lessonTitle, studentName),
		"student_name": studentName,
		"unit_code":    unitCode,
	})
}

/* -------------------------------------------------------------------------- */
/* FREE ACCESS REQUESTS (STUDENT SUBMISSION + ADMIN REVIEW QUEUE)             */
/* -------------------------------------------------------------------------- */

type createFreeAccessRequestBody struct {
	UnitID   *uuid.UUID `json:"unit_id"`
	LessonID *uuid.UUID `json:"lesson_id"`
	Reason   string     `json:"reason" binding:"required"`
}

type freeAccessRequestSummary struct {
	models.FreeAccessRequest
	UserFullName   string `json:"user_full_name,omitempty"`
	UserEmail      string `json:"user_email,omitempty"`
	UnitCode       string `json:"unit_code,omitempty"`
	UnitTitle      string `json:"unit_title,omitempty"`
	LessonTitle    string `json:"lesson_title,omitempty"`
	WeekNumber     int    `json:"week_number,omitempty"`
	PriceKES       int    `json:"price_kes,omitempty"`
	ReviewedByName string `json:"reviewed_by_name,omitempty"`
}

// CreateFreeAccessRequest lets an authenticated student submit a free-access request
// for either a specific recording (lesson_id) or an ATP unit (unit_id).
func (h *AdminHandler) CreateFreeAccessRequest(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	var req createFreeAccessRequestBody
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please provide a reason and select a unit or recording"})
		return
	}

	reason := strings.TrimSpace(req.Reason)
	if len(reason) < 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Please explain your request in at least 5 characters"})
		return
	}
	if len(reason) > 2000 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Reason cannot exceed 2000 characters"})
		return
	}

	hasLesson := req.LessonID != nil && *req.LessonID != uuid.Nil
	hasUnit := req.UnitID != nil && *req.UnitID != uuid.Nil
	if !hasLesson && !hasUnit {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Either unit_id or lesson_id is required"})
		return
	}

	var unitID *uuid.UUID
	var lessonID *uuid.UUID
	var unitCode, unitTitle, lessonTitle string
	var weekNumber, priceKES int

	if hasLesson {
		id := *req.LessonID
		lessonID = &id
		var resolvedUnitID uuid.UUID
		err := h.db.QueryRow(c.Request.Context(), `
			SELECT l.unit_id, l.title, l.week_number, l.price_kes, u.code, u.title
			FROM lessons l
			JOIN units u ON u.id = l.unit_id
			WHERE l.id = $1
		`, id).Scan(&resolvedUnitID, &lessonTitle, &weekNumber, &priceKES, &unitCode, &unitTitle)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Recording not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify recording"})
			return
		}
		unitID = &resolvedUnitID

		var existingID uuid.UUID
		err = h.db.QueryRow(c.Request.Context(), `
			SELECT id FROM free_access_requests
			WHERE user_id = $1 AND lesson_id = $2 AND status = 'pending'
			LIMIT 1
		`, user.ID, id).Scan(&existingID)
		if err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": "You already have a pending free-access request for this recording.",
				"code":  "DUPLICATE_PENDING_REQUEST",
			})
			return
		}
	} else {
		id := *req.UnitID
		unitID = &id
		err := h.db.QueryRow(c.Request.Context(), `
			SELECT code, title, price_kes FROM units WHERE id = $1
		`, id).Scan(&unitCode, &unitTitle, &priceKES)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify unit"})
			return
		}

		var existingID uuid.UUID
		err = h.db.QueryRow(c.Request.Context(), `
			SELECT id FROM free_access_requests
			WHERE user_id = $1 AND unit_id = $2 AND lesson_id IS NULL AND status = 'pending'
			LIMIT 1
		`, user.ID, id).Scan(&existingID)
		if err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": "You already have a pending free-access request for this unit.",
				"code":  "DUPLICATE_PENDING_REQUEST",
			})
			return
		}
	}

	var out freeAccessRequestSummary
	err := h.db.QueryRow(c.Request.Context(), `
		INSERT INTO free_access_requests (user_id, unit_id, lesson_id, reason, status)
		VALUES ($1, $2, $3, $4, 'pending')
		RETURNING id, user_id, unit_id, lesson_id, reason, status, reviewed_by, reviewed_at, created_at
	`, user.ID, unitID, lessonID, reason).Scan(
		&out.ID, &out.UserID, &out.UnitID, &out.LessonID,
		&out.Reason, &out.Status, &out.ReviewedBy, &out.ReviewedAt, &out.CreatedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to submit access request"})
		return
	}

	out.UserFullName = user.FullName
	out.UserEmail = user.Email
	out.UnitCode = unitCode
	out.UnitTitle = unitTitle
	out.LessonTitle = lessonTitle
	out.WeekNumber = weekNumber
	out.PriceKES = priceKES

	c.JSON(http.StatusCreated, gin.H{
		"message": "Free access request submitted for review.",
		"request": out,
	})
}

// ListMyFreeAccessRequests returns all free-access requests submitted by the logged-in user.
func (h *AdminHandler) ListMyFreeAccessRequests(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			r.id, r.user_id, r.unit_id, r.lesson_id, r.reason, r.status,
			r.reviewed_by, r.reviewed_at, r.created_at,
			COALESCE(u.code, ''), COALESCE(u.title, ''),
			COALESCE(l.title, ''), COALESCE(l.week_number, 0),
			COALESCE(l.price_kes, u.price_kes, 0)
		FROM free_access_requests r
		LEFT JOIN lessons l ON l.id = r.lesson_id
		LEFT JOIN units u ON u.id = COALESCE(r.unit_id, l.unit_id)
		WHERE r.user_id = $1
		ORDER BY r.created_at DESC
		LIMIT 100
	`, user.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load your access requests"})
		return
	}
	defer rows.Close()

	list := make([]freeAccessRequestSummary, 0)
	for rows.Next() {
		var r freeAccessRequestSummary
		if err := rows.Scan(
			&r.ID, &r.UserID, &r.UnitID, &r.LessonID, &r.Reason, &r.Status,
			&r.ReviewedBy, &r.ReviewedAt, &r.CreatedAt,
			&r.UnitCode, &r.UnitTitle,
			&r.LessonTitle, &r.WeekNumber, &r.PriceKES,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse access requests"})
			return
		}
		list = append(list, r)
	}

	c.JSON(http.StatusOK, gin.H{"requests": list})
}

// ListFreeAccessRequests returns the admin review queue (optionally filtered by ?status=pending|approved|rejected).
func (h *AdminHandler) ListFreeAccessRequests(c *gin.Context) {
	statusFilter := strings.ToLower(strings.TrimSpace(c.Query("status")))
	if statusFilter == "all" {
		statusFilter = ""
	}
	if statusFilter != "" && statusFilter != "pending" && statusFilter != "approved" && statusFilter != "rejected" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid status filter; use pending, approved, or rejected"})
		return
	}

	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			r.id, r.user_id, r.unit_id, r.lesson_id, r.reason, r.status,
			r.reviewed_by, r.reviewed_at, r.created_at,
			s.full_name, s.email,
			COALESCE(u.code, ''), COALESCE(u.title, ''),
			COALESCE(l.title, ''), COALESCE(l.week_number, 0),
			COALESCE(l.price_kes, u.price_kes, 0),
			COALESCE(rev.full_name, '')
		FROM free_access_requests r
		JOIN users s ON s.id = r.user_id
		LEFT JOIN lessons l ON l.id = r.lesson_id
		LEFT JOIN units u ON u.id = COALESCE(r.unit_id, l.unit_id)
		LEFT JOIN users rev ON rev.id = r.reviewed_by
		WHERE ($1 = '' OR r.status = $1)
		ORDER BY
			CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END ASC,
			r.created_at DESC
		LIMIT 200
	`, statusFilter)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load free access requests"})
		return
	}
	defer rows.Close()

	list := make([]freeAccessRequestSummary, 0)
	for rows.Next() {
		var r freeAccessRequestSummary
		if err := rows.Scan(
			&r.ID, &r.UserID, &r.UnitID, &r.LessonID, &r.Reason, &r.Status,
			&r.ReviewedBy, &r.ReviewedAt, &r.CreatedAt,
			&r.UserFullName, &r.UserEmail,
			&r.UnitCode, &r.UnitTitle,
			&r.LessonTitle, &r.WeekNumber, &r.PriceKES,
			&r.ReviewedByName,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse free access requests"})
			return
		}
		list = append(list, r)
	}

	c.JSON(http.StatusOK, gin.H{"requests": list})
}

type approveFreeAccessRequestBody struct {
	DurationDays       int   `json:"duration_days"`
	IncludesRecordings *bool `json:"includes_recordings"`
}

// ApproveFreeAccessRequest transactionally marks a pending free-access request as approved
// and grants the corresponding lesson_enrollments or enrollments access.
func (h *AdminHandler) ApproveFreeAccessRequest(c *gin.Context) {
	admin := middleware.GetCurrentUser(c)

	reqID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request ID"})
		return
	}

	var body approveFreeAccessRequestBody
	if err := c.ShouldBindJSON(&body); err != nil && !errors.Is(err, io.EOF) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid approval options"})
		return
	}

	tx, err := h.db.Begin(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start transaction"})
		return
	}
	defer func() { _ = tx.Rollback(c.Request.Context()) }()

	var accessReq models.FreeAccessRequest
	err = tx.QueryRow(c.Request.Context(), `
		SELECT id, user_id, unit_id, lesson_id, reason, status, reviewed_by, reviewed_at, created_at
		FROM free_access_requests
		WHERE id = $1
		FOR UPDATE
	`, reqID).Scan(
		&accessReq.ID, &accessReq.UserID, &accessReq.UnitID, &accessReq.LessonID,
		&accessReq.Reason, &accessReq.Status, &accessReq.ReviewedBy, &accessReq.ReviewedAt, &accessReq.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Free access request not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load free access request"})
		return
	}

	if accessReq.Status != "pending" {
		c.JSON(http.StatusConflict, gin.H{
			"error": fmt.Sprintf("This request has already been %s", accessReq.Status),
			"code":  "ALREADY_REVIEWED",
		})
		return
	}

	days := body.DurationDays
	if days <= 0 {
		var lookupUnitID *uuid.UUID
		if accessReq.UnitID != nil {
			lookupUnitID = accessReq.UnitID
		} else if accessReq.LessonID != nil {
			var resolved uuid.UUID
			if scanErr := tx.QueryRow(c.Request.Context(), `SELECT unit_id FROM lessons WHERE id = $1`, *accessReq.LessonID).Scan(&resolved); scanErr == nil {
				lookupUnitID = &resolved
			}
		}
		if lookupUnitID != nil {
			_ = tx.QueryRow(c.Request.Context(), `SELECT access_duration_days FROM units WHERE id = $1`, *lookupUnitID).Scan(&days)
		}
		if days <= 0 {
			days = 180
		}
	}

	var scope string
	var grantedUnitEnrollment *models.Enrollment
	var grantedLessonEnrollment *models.LessonEnrollment

	if accessReq.LessonID != nil && *accessReq.LessonID != uuid.Nil {
		scope = "lesson"
		var le models.LessonEnrollment
		err = tx.QueryRow(c.Request.Context(), `
			INSERT INTO lesson_enrollments (user_id, lesson_id, source, expires_at, access_source, granted_by)
			VALUES ($1, $2, 'free_access', NOW() + make_interval(days => $3), 'manual_admin', $4)
			ON CONFLICT (user_id, lesson_id)
			DO UPDATE SET
				source = 'free_access',
				expires_at = GREATEST(COALESCE(lesson_enrollments.expires_at, NOW()), NOW() + make_interval(days => $3)),
				access_source = 'manual_admin',
				granted_by = $4,
				updated_at = NOW()
			RETURNING id, user_id, lesson_id, source, expires_at, access_source, granted_by, created_at, updated_at
		`, accessReq.UserID, *accessReq.LessonID, days, admin.ID).Scan(
			&le.ID, &le.UserID, &le.LessonID, &le.Source,
			&le.ExpiresAt, &le.AccessSource, &le.GrantedBy, &le.CreatedAt, &le.UpdatedAt,
		)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to grant recording enrollment"})
			return
		}
		grantedLessonEnrollment = &le
	} else if accessReq.UnitID != nil && *accessReq.UnitID != uuid.Nil {
		scope = "unit"
		includesRecordings := true
		if body.IncludesRecordings != nil {
			includesRecordings = *body.IncludesRecordings
		}
		var e models.Enrollment
		err = tx.QueryRow(c.Request.Context(), `
			INSERT INTO enrollments (user_id, unit_id, source, includes_recordings, expires_at, access_source, granted_by)
			VALUES ($1, $2, 'free_access', $3, NOW() + make_interval(days => $4), 'manual_admin', $5)
			ON CONFLICT (user_id, unit_id)
			DO UPDATE SET
				source = 'free_access',
				includes_recordings = EXCLUDED.includes_recordings,
				expires_at = GREATEST(enrollments.expires_at, NOW() + make_interval(days => $4)),
				access_source = 'manual_admin',
				granted_by = $5,
				updated_at = NOW()
			RETURNING id, user_id, unit_id, source, includes_recordings, expires_at, access_source, granted_by, created_at, updated_at
		`, accessReq.UserID, *accessReq.UnitID, includesRecordings, days, admin.ID).Scan(
			&e.ID, &e.UserID, &e.UnitID, &e.Source, &e.IncludesRecordings,
			&e.ExpiresAt, &e.AccessSource, &e.GrantedBy, &e.CreatedAt, &e.UpdatedAt,
		)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to grant unit enrollment"})
			return
		}
		grantedUnitEnrollment = &e
	} else {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Request is missing both unit_id and lesson_id"})
		return
	}

	err = tx.QueryRow(c.Request.Context(), `
		UPDATE free_access_requests
		SET status = 'approved', reviewed_by = $2, reviewed_at = NOW()
		WHERE id = $1
		RETURNING status, reviewed_by, reviewed_at
	`, accessReq.ID, admin.ID).Scan(&accessReq.Status, &accessReq.ReviewedBy, &accessReq.ReviewedAt)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update request status"})
		return
	}

	if err := tx.Commit(c.Request.Context()); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit approval"})
		return
	}

	resp := gin.H{
		"message": "Free access request approved and enrollment granted.",
		"scope":   scope,
		"request": accessReq,
	}
	if grantedUnitEnrollment != nil {
		resp["enrollment"] = grantedUnitEnrollment
	}
	if grantedLessonEnrollment != nil {
		resp["lesson_enrollment"] = grantedLessonEnrollment
	}

	c.JSON(http.StatusOK, resp)
}

// RejectFreeAccessRequest marks a pending free-access request as rejected.
func (h *AdminHandler) RejectFreeAccessRequest(c *gin.Context) {
	admin := middleware.GetCurrentUser(c)

	reqID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request ID"})
		return
	}

	tx, err := h.db.Begin(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start transaction"})
		return
	}
	defer func() { _ = tx.Rollback(c.Request.Context()) }()

	var accessReq models.FreeAccessRequest
	err = tx.QueryRow(c.Request.Context(), `
		SELECT id, user_id, unit_id, lesson_id, reason, status, reviewed_by, reviewed_at, created_at
		FROM free_access_requests
		WHERE id = $1
		FOR UPDATE
	`, reqID).Scan(
		&accessReq.ID, &accessReq.UserID, &accessReq.UnitID, &accessReq.LessonID,
		&accessReq.Reason, &accessReq.Status, &accessReq.ReviewedBy, &accessReq.ReviewedAt, &accessReq.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Free access request not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load free access request"})
		return
	}

	if accessReq.Status != "pending" {
		c.JSON(http.StatusConflict, gin.H{
			"error": fmt.Sprintf("This request has already been %s", accessReq.Status),
			"code":  "ALREADY_REVIEWED",
		})
		return
	}

	err = tx.QueryRow(c.Request.Context(), `
		UPDATE free_access_requests
		SET status = 'rejected', reviewed_by = $2, reviewed_at = NOW()
		WHERE id = $1
		RETURNING status, reviewed_by, reviewed_at
	`, accessReq.ID, admin.ID).Scan(&accessReq.Status, &accessReq.ReviewedBy, &accessReq.ReviewedAt)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to reject request"})
		return
	}

	if err := tx.Commit(c.Request.Context()); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit rejection"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Free access request rejected.",
		"request": accessReq,
	})
}
