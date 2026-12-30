-- Migration 003: Organize recordings by Unit -> Week, per-recording KES 100 unlocks,
-- manual M-PESA reference tracking, and free-access requests.
-- Safe & idempotent for Neon PostgreSQL (matches UUID PK/FK types in 001_init.sql).

-- 1. Lessons: add week_number, topic, and per-recording price_kes
ALTER TABLE lessons
    ADD COLUMN IF NOT EXISTS week_number INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS topic VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS price_kes INT NOT NULL DEFAULT 100;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_lessons_week_number_positive'
    ) THEN
        ALTER TABLE lessons
            ADD CONSTRAINT chk_lessons_week_number_positive CHECK (week_number >= 1);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_lessons_price_kes_non_negative'
    ) THEN
        ALTER TABLE lessons
            ADD CONSTRAINT chk_lessons_price_kes_non_negative CHECK (price_kes >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_lessons_unit_week_order
    ON lessons (unit_id, week_number, sort_order, created_at);

-- 2. Individual recording unlocks (keeps full-unit `enrollments` table intact)
CREATE TABLE IF NOT EXISTS lesson_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    source VARCHAR(32) NOT NULL DEFAULT 'recording',
    expires_at TIMESTAMPTZ,
    access_source VARCHAR(30) NOT NULL DEFAULT 'paystack' CHECK (access_source IN ('paystack', 'manual_admin')),
    granted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_lesson_enrollments_user_lesson UNIQUE (user_id, lesson_id)
);

-- Ensure columns exist if lesson_enrollments was created by an earlier draft of migration 003
ALTER TABLE lesson_enrollments
    ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'recording',
    ADD COLUMN IF NOT EXISTS access_source VARCHAR(30) NOT NULL DEFAULT 'paystack',
    ADD COLUMN IF NOT EXISTS granted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE lesson_enrollments
    ALTER COLUMN expires_at DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_lesson_enrollments_user_expires
    ON lesson_enrollments (user_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_lesson_enrollments_lesson_id
    ON lesson_enrollments (lesson_id);

-- 3. Enrollments: add source and includes_recordings flag
ALTER TABLE enrollments
    ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'unit',
    ADD COLUMN IF NOT EXISTS includes_recordings BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Payment transactions: optional lesson_id and unique non-empty mpesa_reference
ALTER TABLE payment_transactions
    ADD COLUMN IF NOT EXISTS lesson_id UUID REFERENCES lessons(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS mpesa_reference VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_payments_lesson_id
    ON payment_transactions (lesson_id)
    WHERE lesson_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_transactions_mpesa_reference
    ON payment_transactions (UPPER(BTRIM(mpesa_reference)))
    WHERE mpesa_reference IS NOT NULL AND BTRIM(mpesa_reference) <> '';

-- 5. Free access requests (student fee-waiver / scholarship / manual review workflow)
CREATE TABLE IF NOT EXISTS free_access_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE CASCADE,
    lesson_id UUID REFERENCES lessons(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_free_access_requests_user_id
    ON free_access_requests (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_free_access_requests_status
    ON free_access_requests (status, created_at DESC);
