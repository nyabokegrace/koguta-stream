package handlers

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nyabokegrace/koguta-stream/api/internal/config"
)

type HallOfFameHandler struct {
	db  *pgxpool.Pool
	cfg *config.Config
}

func NewHallOfFameHandler(db *pgxpool.Pool, cfg *config.Config) *HallOfFameHandler {
	return &HallOfFameHandler{db: db, cfg: cfg}
}

type HallOfFameEntry struct {
	ID            uuid.UUID `json:"id"`
	EntryType     string    `json:"entry_type"`
	CohortLabel   string    `json:"cohort_label"`
	Name          string    `json:"name"`
	Title         string    `json:"title"`
	Achievement   string    `json:"achievement"`
	UnitHighlight string    `json:"unit_highlight"`
	Quote         string    `json:"quote"`
	ImageURL      string    `json:"image_url"`
	Location      string    `json:"location"`
	CapturedDate  string    `json:"captured_date"`
	IsFeatured    bool      `json:"is_featured"`
	IsPublished   bool      `json:"is_published"`
	SortOrder     int       `json:"sort_order"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func isUndefinedTableErr(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "42P01"
}

// ListPublicEntries returns all published Hall of Fame entries (alumni, moments, testimonials).
// If migration 004 has not been applied yet, returns an empty list cleanly so the frontend showcase still works.
func (h *HallOfFameHandler) ListPublicEntries(c *gin.Context) {
	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			id, entry_type, cohort_label, name, title, achievement,
			unit_highlight, quote, image_url, location, captured_date,
			is_featured, is_published, sort_order, created_at, updated_at
		FROM hall_of_fame_entries
		WHERE is_published = TRUE
		ORDER BY is_featured DESC, sort_order ASC, created_at DESC
		LIMIT 200
	`)
	if err != nil {
		if isUndefinedTableErr(err) {
			c.JSON(http.StatusOK, gin.H{"entries": []HallOfFameEntry{}})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load Hall of Fame"})
		return
	}
	defer rows.Close()

	entries := make([]HallOfFameEntry, 0)
	for rows.Next() {
		var e HallOfFameEntry
		if err := rows.Scan(
			&e.ID, &e.EntryType, &e.CohortLabel, &e.Name, &e.Title, &e.Achievement,
			&e.UnitHighlight, &e.Quote, &e.ImageURL, &e.Location, &e.CapturedDate,
			&e.IsFeatured, &e.IsPublished, &e.SortOrder, &e.CreatedAt, &e.UpdatedAt,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse Hall of Fame entries"})
			return
		}
		entries = append(entries, e)
	}

	c.JSON(http.StatusOK, gin.H{"entries": entries})
}

// ListAdminEntries returns all Hall of Fame entries (published & hidden) for the Admin Portal.
func (h *HallOfFameHandler) ListAdminEntries(c *gin.Context) {
	rows, err := h.db.Query(c.Request.Context(), `
		SELECT
			id, entry_type, cohort_label, name, title, achievement,
			unit_highlight, quote, image_url, location, captured_date,
			is_featured, is_published, sort_order, created_at, updated_at
		FROM hall_of_fame_entries
		ORDER BY sort_order ASC, created_at DESC
		LIMIT 300
	`)
	if err != nil {
		if isUndefinedTableErr(err) {
			c.JSON(http.StatusOK, gin.H{"entries": []HallOfFameEntry{}, "migration_required": true})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load Hall of Fame entries"})
		return
	}
	defer rows.Close()

	entries := make([]HallOfFameEntry, 0)
	for rows.Next() {
		var e HallOfFameEntry
		if err := rows.Scan(
			&e.ID, &e.EntryType, &e.CohortLabel, &e.Name, &e.Title, &e.Achievement,
			&e.UnitHighlight, &e.Quote, &e.ImageURL, &e.Location, &e.CapturedDate,
			&e.IsFeatured, &e.IsPublished, &e.SortOrder, &e.CreatedAt, &e.UpdatedAt,
		); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse Hall of Fame entries"})
			return
		}
		entries = append(entries, e)
	}

	c.JSON(http.StatusOK, gin.H{"entries": entries})
}

type createHallOfFameRequest struct {
	EntryType     string `json:"entry_type" binding:"required"`
	CohortLabel   string `json:"cohort_label"`
	Name          string `json:"name"`
	Title         string `json:"title"`
	Achievement   string `json:"achievement"`
	UnitHighlight string `json:"unit_highlight"`
	Quote         string `json:"quote"`
	ImageURL      string `json:"image_url"`
	Location      string `json:"location"`
	CapturedDate  string `json:"captured_date"`
	IsFeatured    bool   `json:"is_featured"`
	SortOrder     int    `json:"sort_order"`
}

// CreateEntry publishes a new alumni portrait, cohort moment, or student testimonial.
func (h *HallOfFameHandler) CreateEntry(c *gin.Context) {
	var req createHallOfFameRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid Hall of Fame entry details"})
		return
	}

	entryType := strings.ToLower(strings.TrimSpace(req.EntryType))
	if entryType != "alumni" && entryType != "moment" && entryType != "testimonial" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "entry_type must be alumni, moment, or testimonial"})
		return
	}

	cohort := strings.TrimSpace(req.CohortLabel)
	if cohort == "" {
		cohort = "Nov 2025 Cohort"
	}

	name := strings.TrimSpace(req.Name)
	title := strings.TrimSpace(req.Title)
	quote := strings.TrimSpace(req.Quote)
	if entryType == "alumni" && name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Student name is required for cohort alumni entries"})
		return
	}
	if entryType == "moment" && title == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Title is required for cohort moment entries"})
		return
	}
	if entryType == "testimonial" && (name == "" || quote == "") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Student name and testimonial quote are required"})
		return
	}

	var e HallOfFameEntry
	err := h.db.QueryRow(c.Request.Context(), `
		INSERT INTO hall_of_fame_entries (
			entry_type, cohort_label, name, title, achievement,
			unit_highlight, quote, image_url, location, captured_date,
			is_featured, is_published, sort_order
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, TRUE, $12)
		RETURNING
			id, entry_type, cohort_label, name, title, achievement,
			unit_highlight, quote, image_url, location, captured_date,
			is_featured, is_published, sort_order, created_at, updated_at
	`,
		entryType, cohort, name, title, strings.TrimSpace(req.Achievement),
		strings.TrimSpace(req.UnitHighlight), quote, strings.TrimSpace(req.ImageURL),
		strings.TrimSpace(req.Location), strings.TrimSpace(req.CapturedDate),
		req.IsFeatured, req.SortOrder,
	).Scan(
		&e.ID, &e.EntryType, &e.CohortLabel, &e.Name, &e.Title, &e.Achievement,
		&e.UnitHighlight, &e.Quote, &e.ImageURL, &e.Location, &e.CapturedDate,
		&e.IsFeatured, &e.IsPublished, &e.SortOrder, &e.CreatedAt, &e.UpdatedAt,
	)
	if err != nil {
		if isUndefinedTableErr(err) {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Please run migration 004_hall_of_fame.sql in Neon first."})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create Hall of Fame entry"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Hall of Fame entry published",
		"entry":   e,
	})
}

// DeleteEntry removes a Hall of Fame entry by ID.
func (h *HallOfFameHandler) DeleteEntry(c *gin.Context) {
	entryID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid entry ID"})
		return
	}

	var name, title string
	err = h.db.QueryRow(c.Request.Context(), `
		DELETE FROM hall_of_fame_entries WHERE id = $1 RETURNING name, title
	`, entryID).Scan(&name, &title)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Entry not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete entry"})
		return
	}

	label := name
	if label == "" {
		label = title
	}
	c.JSON(http.StatusOK, gin.H{
		"message": fmt.Sprintf("Removed \"%s\" from Hall of Fame", label),
	})
}
