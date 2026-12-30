-- Migration 004: Hall of Fame (previous cohorts, portraits, moments gallery, and student testimonials)
-- Safe & idempotent for Neon PostgreSQL.

CREATE TABLE IF NOT EXISTS hall_of_fame_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_type VARCHAR(20) NOT NULL DEFAULT 'alumni' CHECK (entry_type IN ('alumni', 'moment', 'testimonial')),
    cohort_label VARCHAR(80) NOT NULL DEFAULT 'Nov 2025 Cohort',
    name VARCHAR(160) NOT NULL DEFAULT '',
    title VARCHAR(220) NOT NULL DEFAULT '',
    achievement VARCHAR(220) NOT NULL DEFAULT '',
    unit_highlight VARCHAR(120) NOT NULL DEFAULT '',
    quote TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    location VARCHAR(120) NOT NULL DEFAULT '',
    captured_date VARCHAR(60) NOT NULL DEFAULT '',
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hall_of_fame_published_type
    ON hall_of_fame_entries (is_published, entry_type, sort_order, created_at DESC);
