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
	LessonCount      int        `json:"lesson_count"`
	CompletedLessons int        `json:"completed_lessons"`
	IsEnrolled       bool       `json:"is_enrolled"`
	ExpiresAt        *time.Time `json:"expires_at,omitempty"`
	AccessSource     string     `json:"access_source,omitempty"`
}

type ContinueWatching struct {
	LessonID      uuid.UUID `json:"lesson_id"`
	LessonTitle   string    `json:"lesson_title"`
	UnitID        uuid.UUID `json:"unit_id"`
	UnitCode      string    `json:"unit_code"`
	UnitTitle     string    `json:"unit_title"`
	Completed     bool      `json:"completed"`
	LastWatchedAt time.Time `json:"last_watched_at"`
}

type Lesson struct {
	ID              uuid.UUID `json:"id"`
	UnitID          uuid.UUID `json:"unit_id"`
	Title           string    `json:"title"`
	Description     string    `json:"description"`
	BunnyVideoID    string    `json:"bunny_video_id"`
	Status          string    `json:"status"`
	NotesPDFURL     string    `json:"notes_pdf_url"`
	DurationSeconds int       `json:"duration_seconds"`
	SortOrder       int       `json:"sort_order"`
	Completed       bool      `json:"completed"`
	LastWatchedAt   *time.Time `json:"last_watched_at,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

type Enrollment struct {
	ID           uuid.UUID  `json:"id"`
	UserID       uuid.UUID  `json:"user_id"`
	UnitID       uuid.UUID  `json:"unit_id"`
	ExpiresAt    time.Time  `json:"expires_at"`
	AccessSource string     `json:"access_source"`
	GrantedBy    *uuid.UUID `json:"granted_by,omitempty"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

type LessonProgress struct {
	ID            uuid.UUID `json:"id"`
	UserID        uuid.UUID `json:"user_id"`
	LessonID      uuid.UUID `json:"lesson_id"`
	Completed     bool      `json:"completed"`
	LastWatchedAt time.Time `json:"last_watched_at"`
}

type PaymentTransaction struct {
	ID         uuid.UUID  `json:"id"`
	UserID     uuid.UUID  `json:"user_id"`
	UnitID     uuid.UUID  `json:"unit_id"`
	Reference  string     `json:"reference"`
	AmountKES  int        `json:"amount_kes"`
	Currency   string     `json:"currency"`
	Status     string     `json:"status"`
	PaidAt     *time.Time `json:"paid_at,omitempty"`
	CreatedAt  time.Time  `json:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
}
