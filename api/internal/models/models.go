package models

import (
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID              uuid.UUID `json:"id"`
	FullName        string    `json:"full_name"`
	Email           string    `json:"email"`
	PasswordHash    string    `json:"-"`
	Role            string    `json:"role"`
	ActiveSessionID string    `json:"-"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

type Unit struct {
	ID                 uuid.UUID `json:"id"`
	Code               string    `json:"code"`
	Title              string    `json:"title"`
	Description        string    `json:"description"`
	PriceKES           int       `json:"price_kes"`
	AccessDurationDays int       `json:"access_duration_days"`
	IsActive           bool      `json:"is_active"`
	SortOrder          int       `json:"sort_order"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

type UnitWithEnrollment struct {
	Unit
	LessonCount          int        `json:"lesson_count"`
	UnlockedLessons      int        `json:"unlocked_lessons"`
	TotalDurationSeconds int        `json:"total_duration_seconds"`
	CompletedLessons     int        `json:"completed_lessons"`
	IsEnrolled           bool       `json:"is_enrolled"`
	Source               string     `json:"source,omitempty"`
	IncludesRecordings   bool       `json:"includes_recordings"`
	ExpiresAt            *time.Time `json:"expires_at,omitempty"`
	AccessSource         string     `json:"access_source,omitempty"`
	Lessons              []Lesson   `json:"lessons,omitempty"`
}

type ContinueWatching struct {
	LessonID             uuid.UUID `json:"lesson_id"`
	LessonTitle          string    `json:"lesson_title"`
	DurationSeconds      int       `json:"duration_seconds"`
	UnitID               uuid.UUID `json:"unit_id"`
	UnitCode             string    `json:"unit_code"`
	UnitTitle            string    `json:"unit_title"`
	Completed            bool      `json:"completed"`
	UnitCompletedLessons int       `json:"unit_completed_lessons"`
	UnitLessonCount      int       `json:"unit_lesson_count"`
	LastWatchedAt        time.Time `json:"last_watched_at"`
}

type Lesson struct {
	ID              uuid.UUID  `json:"id"`
	UnitID          uuid.UUID  `json:"unit_id"`
	Title           string     `json:"title"`
	Topic           string     `json:"topic"`
	Description     string     `json:"description"`
	WeekNumber      int        `json:"week_number"`
	PriceKES        int        `json:"price_kes"`
	VideoProvider   string     `json:"video_provider"`
	VideoURL        string     `json:"video_url"`
	EmbedURL        string     `json:"embed_url"`
	Status          string     `json:"status"`
	NotesPDFURL     string     `json:"notes_pdf_url"`
	DurationSeconds int        `json:"duration_seconds"`
	SortOrder       int        `json:"sort_order"`
	Completed       bool       `json:"completed"`
	IsUnlocked      bool       `json:"is_unlocked"`
	LastWatchedAt   *time.Time `json:"last_watched_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

type LessonEnrollment struct {
	ID           uuid.UUID  `json:"id"`
	UserID       uuid.UUID  `json:"user_id"`
	LessonID     uuid.UUID  `json:"lesson_id"`
	Source       string     `json:"source"`
	ExpiresAt    *time.Time `json:"expires_at,omitempty"`
	AccessSource string     `json:"access_source"`
	GrantedBy    *uuid.UUID `json:"granted_by,omitempty"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

type Enrollment struct {
	ID                 uuid.UUID  `json:"id"`
	UserID             uuid.UUID  `json:"user_id"`
	UnitID             uuid.UUID  `json:"unit_id"`
	Source             string     `json:"source"`
	IncludesRecordings bool       `json:"includes_recordings"`
	ExpiresAt          time.Time  `json:"expires_at"`
	AccessSource       string     `json:"access_source"`
	GrantedBy          *uuid.UUID `json:"granted_by,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}

type LessonProgress struct {
	ID            uuid.UUID `json:"id"`
	UserID        uuid.UUID `json:"user_id"`
	LessonID      uuid.UUID `json:"lesson_id"`
	Completed     bool      `json:"completed"`
	LastWatchedAt time.Time `json:"last_watched_at"`
}

type PaymentTransaction struct {
	ID             uuid.UUID  `json:"id"`
	UserID         uuid.UUID  `json:"user_id"`
	UnitID         uuid.UUID  `json:"unit_id"`
	LessonID       *uuid.UUID `json:"lesson_id,omitempty"`
	Reference      string     `json:"reference"`
	MpesaReference string     `json:"mpesa_reference,omitempty"`
	AmountKES      int        `json:"amount_kes"`
	Currency       string     `json:"currency"`
	Status         string     `json:"status"`
	PaidAt         *time.Time `json:"paid_at,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

type FreeAccessRequest struct {
	ID         uuid.UUID  `json:"id"`
	UserID     uuid.UUID  `json:"user_id"`
	UnitID     *uuid.UUID `json:"unit_id,omitempty"`
	LessonID   *uuid.UUID `json:"lesson_id,omitempty"`
	Reason     string     `json:"reason"`
	Status     string     `json:"status"`
	ReviewedBy *uuid.UUID `json:"reviewed_by,omitempty"`
	ReviewedAt *time.Time `json:"reviewed_at,omitempty"`
	CreatedAt  time.Time  `json:"created_at"`
}
