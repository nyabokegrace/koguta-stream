-- Koguta Stream (Koguta Academy KSL ATP Platform)
-- Initial PostgreSQL Schema & Seed Data (Neon PostgreSQL compatible)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
    active_session_id VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));

-- 2. KSL ATP Units
CREATE TABLE IF NOT EXISTS units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(20) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price_kes INTEGER NOT NULL DEFAULT 3500 CHECK (price_kes >= 0),
    access_duration_days INTEGER NOT NULL DEFAULT 180 CHECK (access_duration_days > 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_units_sort_order ON units (sort_order, code);

-- 3. Lessons
CREATE TABLE IF NOT EXISTS lessons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    video_provider VARCHAR(30) NOT NULL DEFAULT 'youtube',
    video_url TEXT NOT NULL DEFAULT '',
    embed_url TEXT NOT NULL DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'ready' CHECK (status IN ('uploading', 'processing', 'ready', 'failed')),
    notes_pdf_url TEXT NOT NULL DEFAULT '',
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lessons_unit_order ON lessons (unit_id, sort_order, created_at);

-- 4. Enrollments (Unit access unlocks)
CREATE TABLE IF NOT EXISTS enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    access_source VARCHAR(30) NOT NULL DEFAULT 'paystack' CHECK (access_source IN ('paystack', 'manual_admin')),
    granted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_enrollments_user_unit UNIQUE (user_id, unit_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_user_expires ON enrollments (user_id, expires_at);

-- 5. Lesson Progress
CREATE TABLE IF NOT EXISTS lesson_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    last_watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_lesson_progress_user_lesson UNIQUE (user_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_lesson_progress_user_watched ON lesson_progress (user_id, last_watched_at DESC);

-- 6. Payment Transactions (Paystack KES / M-PESA)
CREATE TABLE IF NOT EXISTS payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    reference VARCHAR(128) NOT NULL UNIQUE,
    amount_kes INTEGER NOT NULL CHECK (amount_kes > 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'KES',
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
    paystack_response JSONB,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payment_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_reference ON payment_transactions (reference);

-- Seed KSL Advocates Training Programme (ATP 100 - ATP 108)
INSERT INTO units (code, title, description, price_kes, access_duration_days, sort_order)
VALUES
    (
        'ATP 100',
        'Civil Litigation',
        'Comprehensive walkthrough of civil procedure in Kenyan courts: jurisdiction, pleadings, interlocutory applications, trial practice, judgments, execution, and appeals.',
        3500,
        180,
        1
    ),
    (
        'ATP 101',
        'Criminal Litigation',
        'Structured preparation covering arrest, bail and bond, framing of charges, plea taking, criminal trial procedure, sentencing, revision, and appellate practice.',
        3500,
        180,
        2
    ),
    (
        'ATP 102',
        'Probate and Administration',
        'Testate and intestate succession under the Law of Succession Act, grants of representation, confirmation, revocation, dependants'' provisions, and estate distribution.',
        3500,
        180,
        3
    ),
    (
        'ATP 103',
        'Legal Writing and Drafting',
        'Precision drafting of legal opinions, statutory instruments, contracts, court documents, demand letters, and clear persuasive legal memoranda for the Bar exam.',
        3500,
        180,
        4
    ),
    (
        'ATP 104',
        'Trial Advocacy',
        'Practical courtroom advocacy skills including case theory development, opening statements, examination-in-chief, cross-examination, objections, and closing arguments.',
        3500,
        180,
        5
    ),
    (
        'ATP 105',
        'Professional Ethics',
        'Advocates Act, LSK Code of Standards of Professional Practice and Ethical Conduct, fiduciary duties, conflict of interest, client confidentiality, and disciplinary procedures.',
        3500,
        180,
        6
    ),
    (
        'ATP 106',
        'Legal Practice Management',
        'Law firm setup, client accounts and bookkeeping, office administration, human resource management, billing under the Advocates Remuneration Order, and risk compliance.',
        3500,
        180,
        7
    ),
    (
        'ATP 107',
        'Conveyancing',
        'Land registration regimes in Kenya, sale agreements, due diligence, transfers, charges, leases, land control consent, stamp duty, and Ardhisasa workflows.',
        3500,
        180,
        8
    ),
    (
        'ATP 108',
        'Commercial Transactions',
        'Company incorporation, corporate governance, mergers and acquisitions, insolvency, secured lending, commercial contracts, and capital markets regulation.',
        3500,
        180,
        9
    )
ON CONFLICT (code) DO NOTHING;
