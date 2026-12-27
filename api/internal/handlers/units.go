package handlers

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nyabokegrace/koguta-stream/api/internal/config"
	"github.com/nyabokegrace/koguta-stream/api/internal/middleware"
	"github.com/nyabokegrace/koguta-stream/api/internal/models"
)

type UnitsHandler struct {
	db  *pgxpool.Pool
	cfg *config.Config
}

func NewUnitsHandler(db *pgxpool.Pool, cfg *config.Config) *UnitsHandler {
	return &UnitsHandler{db: db, cfg: cfg}
}

// ListPublicUnits returns active KSL ATP units for the landing page catalog.
func (h *UnitsHandler) ListPublicUnits(c *gin.Context) {
	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			u.id, u.code, u.title, u.description, u.price_kes,
			u.access_duration_days, u.is_active, u.sort_order,
			u.created_at, u.updated_at,
			COUNT(l.id) FILTER (WHERE l.status = 'ready') AS lesson_count,
			COALESCE(SUM(l.duration_seconds) FILTER (WHERE l.status = 'ready'), 0) AS total_duration_seconds
		FROM units u
		LEFT JOIN lessons l ON l.unit_id = u.id
		WHERE u.is_active = TRUE
		GROUP BY u.id
		ORDER BY u.sort_order ASC, u.code ASC
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load units"})
		return
	}
	defer rows.Close()

	units := make([]models.UnitWithEnrollment, 0)
	for rows.Next() {
		var u models.UnitWithEnrollment
		if err := rows.Scan(
			&u.ID, &u.Code, &u.Title, &u.Description, &u.PriceKES,
			&u.AccessDurationDays, &u.IsActive, &u.SortOrder,
			&u.CreatedAt, &u.UpdatedAt, &u.LessonCount, &u.TotalDurationSeconds,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse units"})
			return
		}
		units = append(units, u)
	}

	c.JSON(http.StatusOK, gin.H{"units": units})
}

// ListUnits returns all active KSL ATP units enriched with the student's enrollment,
// lesson completion counts, and their most recently watched lecture for "Continue Watching".
func (h *UnitsHandler) ListUnits(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			u.id, u.code, u.title, u.description, u.price_kes,
			u.access_duration_days, u.is_active, u.sort_order,
			u.created_at, u.updated_at,
			COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'ready') AS lesson_count,
			COALESCE(SUM(l.duration_seconds) FILTER (WHERE l.status = 'ready'), 0) AS total_duration_seconds,
			COUNT(DISTINCT lp.lesson_id) FILTER (WHERE lp.completed = TRUE AND l.status = 'ready') AS completed_lessons,
			CASE WHEN e.id IS NOT NULL AND e.expires_at > NOW() THEN TRUE ELSE FALSE END AS is_enrolled,
			e.expires_at,
			COALESCE(e.access_source, '')
		FROM units u
		LEFT JOIN lessons l ON l.unit_id = u.id
		LEFT JOIN enrollments e ON e.unit_id = u.id AND e.user_id = $1 AND e.expires_at > NOW()
		LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = $1
		WHERE u.is_active = TRUE
		GROUP BY u.id, e.id, e.expires_at, e.access_source
		ORDER BY u.sort_order ASC, u.code ASC
	`, user.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load units"})
		return
	}
	defer rows.Close()

	units := make([]models.UnitWithEnrollment, 0)
	for rows.Next() {
		var u models.UnitWithEnrollment
		if err := rows.Scan(
			&u.ID, &u.Code, &u.Title, &u.Description, &u.PriceKES,
			&u.AccessDurationDays, &u.IsActive, &u.SortOrder,
			&u.CreatedAt, &u.UpdatedAt,
			&u.LessonCount, &u.TotalDurationSeconds, &u.CompletedLessons,
			&u.IsEnrolled, &u.ExpiresAt, &u.AccessSource,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read units"})
			return
		}
		if user.Role == "admin" {
			u.IsEnrolled = true
		}
		units = append(units, u)
	}

	// Fetch the student's most recently watched lesson from an enrolled unit
	var continueWatching *models.ContinueWatching
	var cw models.ContinueWatching
	err = h.db.QueryRow(c.Request.Context(), `
		SELECT
			l.id, l.title, l.duration_seconds, u.id, u.code, u.title, lp.completed, lp.last_watched_at
		FROM lesson_progress lp
		JOIN lessons l ON l.id = lp.lesson_id
		JOIN units u ON u.id = l.unit_id
		LEFT JOIN enrollments e ON e.unit_id = u.id AND e.user_id = $1 AND e.expires_at > NOW()
		WHERE lp.user_id = $1
		  AND l.status = 'ready'
		  AND ($2 = 'admin' OR e.id IS NOT NULL)
		ORDER BY lp.last_watched_at DESC
		LIMIT 1
	`, user.ID, user.Role).Scan(
		&cw.LessonID, &cw.LessonTitle, &cw.DurationSeconds, &cw.UnitID, &cw.UnitCode, &cw.UnitTitle, &cw.Completed, &cw.LastWatchedAt,
	)
	if err == nil {
		for _, u := range units {
			if u.ID == cw.UnitID {
				cw.UnitCompletedLessons = u.CompletedLessons
				cw.UnitLessonCount = u.LessonCount
				break
			}
		}
		continueWatching = &cw
	}

	c.JSON(http.StatusOK, gin.H{
		"units":             units,
		"continue_watching": continueWatching,
	})
}

// ListUnitLessons returns the unit details and ordered lesson playlist with student progress.
func (h *UnitsHandler) ListUnitLessons(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	unitID, err := uuid.Parse(c.Param("unitId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid unit ID"})
		return
	}

	var unit models.UnitWithEnrollment
	err = h.db.QueryRow(c.Request.Context(), `
		SELECT
			u.id, u.code, u.title, u.description, u.price_kes,
			u.access_duration_days, u.is_active, u.sort_order,
			u.created_at, u.updated_at,
			e.expires_at, COALESCE(e.access_source, '')
		FROM units u
		LEFT JOIN enrollments e ON e.unit_id = u.id AND e.user_id = $1 AND e.expires_at > NOW()
		WHERE u.id = $2
	`, user.ID, unitID).Scan(
		&unit.ID, &unit.Code, &unit.Title, &unit.Description, &unit.PriceKES,
		&unit.AccessDurationDays, &unit.IsActive, &unit.SortOrder,
		&unit.CreatedAt, &unit.UpdatedAt, &unit.ExpiresAt, &unit.AccessSource,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Unit not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load unit"})
		return
	}
	unit.IsEnrolled = true

	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			l.id, l.unit_id, l.title, l.description,
			l.video_provider,
			l.status, l.notes_pdf_url, l.duration_seconds, l.sort_order,
			COALESCE(lp.completed, FALSE), lp.last_watched_at,
			l.created_at, l.updated_at
		FROM lessons l
		LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = $1
		WHERE l.unit_id = $2
		  AND ($3 = 'admin' OR l.status = 'ready')
		ORDER BY l.sort_order ASC, l.created_at ASC
	`, user.ID, unitID, user.Role)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load lessons"})
		return
	}
	defer rows.Close()

	lessons := make([]models.Lesson, 0)
	completedCount := 0
	for rows.Next() {
		var l models.Lesson
		if err := rows.Scan(
			&l.ID, &l.UnitID, &l.Title, &l.Description,
			&l.VideoProvider,
			&l.Status, &l.NotesPDFURL, &l.DurationSeconds, &l.SortOrder,
			&l.Completed, &l.LastWatchedAt, &l.CreatedAt, &l.UpdatedAt,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse lessons"})
			return
		}
		if l.Completed {
			completedCount++
		}
		lessons = append(lessons, l)
	}

	unit.LessonCount = len(lessons)
	unit.CompletedLessons = completedCount

	c.JSON(http.StatusOK, gin.H{
		"unit":    unit,
		"lessons": lessons,
	})
}

// PlayLesson returns the lesson playback metadata (including the YouTube Unlisted
// privacy-enhanced embed URL) and updates the student's last_watched_at timestamp.
func (h *UnitsHandler) PlayLesson(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	lessonID, err := uuid.Parse(c.Param("lessonId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid lesson ID"})
		return
	}

	var lesson models.Lesson
	err = h.db.QueryRow(c.Request.Context(), `
		SELECT
			l.id, l.unit_id, l.title, l.description,
			l.video_provider, l.video_url, l.embed_url,
			l.status, l.notes_pdf_url, l.duration_seconds, l.sort_order,
			COALESCE(lp.completed, FALSE), lp.last_watched_at,
			l.created_at, l.updated_at
		FROM lessons l
		LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = $1
		WHERE l.id = $2
	`, user.ID, lessonID).Scan(
		&lesson.ID, &lesson.UnitID, &lesson.Title, &lesson.Description,
		&lesson.VideoProvider, &lesson.VideoURL, &lesson.EmbedURL,
		&lesson.Status, &lesson.NotesPDFURL, &lesson.DurationSeconds, &lesson.SortOrder,
		&lesson.Completed, &lesson.LastWatchedAt, &lesson.CreatedAt, &lesson.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Lesson not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load lesson"})
		return
	}

	if lesson.Status != "ready" && user.Role != "admin" {
		c.JSON(http.StatusConflict, gin.H{"error": "This lecture is still being processed. Please check back shortly."})
		return
	}

	// Record last_watched_at so "Continue Watching" stays accurate
	_, _ = h.db.Exec(c.Request.Context(), `
		INSERT INTO lesson_progress (user_id, lesson_id, completed, last_watched_at)
		VALUES ($1, $2, FALSE, NOW())
		ON CONFLICT (user_id, lesson_id)
		DO UPDATE SET last_watched_at = NOW(), updated_at = NOW()
	`, user.ID, lesson.ID)

	embedURL := lesson.EmbedURL
	if embedURL == "" && lesson.VideoProvider == "youtube" {
		if _, resolved, ok := BuildYouTubeEmbedURL(lesson.VideoURL); ok {
			embedURL = resolved
			lesson.EmbedURL = resolved
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"lesson":         lesson,
		"video_provider": lesson.VideoProvider,
		"video_url":      lesson.VideoURL,
		"embed_url":      embedURL,
		"watermark": gin.H{
			"full_name": user.FullName,
			"email":     user.Email,
		},
	})
}

type progressRequest struct {
	Completed bool `json:"completed"`
}

// UpdateLessonProgress toggles or sets completion status for a lesson.
func (h *UnitsHandler) UpdateLessonProgress(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	lessonID, err := uuid.Parse(c.Param("lessonId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid lesson ID"})
		return
	}

	var req progressRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	var progress models.LessonProgress
	err = h.db.QueryRow(c.Request.Context(), `
		INSERT INTO lesson_progress (user_id, lesson_id, completed, last_watched_at)
		VALUES ($1, $2, $3, NOW())
		ON CONFLICT (user_id, lesson_id)
		DO UPDATE SET completed = EXCLUDED.completed, last_watched_at = NOW(), updated_at = NOW()
		RETURNING id, user_id, lesson_id, completed, last_watched_at
	`, user.ID, lessonID, req.Completed).Scan(
		&progress.ID,
		&progress.UserID,
		&progress.LessonID,
		&progress.Completed,
		&progress.LastWatchedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update progress"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":  "Progress updated",
		"progress": progress,
	})
}
