-- Migration 002: Switch video delivery to YouTube Unlisted embeds
-- Safe & idempotent for existing Neon PostgreSQL databases.

ALTER TABLE lessons
    ADD COLUMN IF NOT EXISTS video_provider VARCHAR(30) NOT NULL DEFAULT 'youtube',
    ADD COLUMN IF NOT EXISTS video_url TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS embed_url TEXT NOT NULL DEFAULT '';

ALTER TABLE lessons
    ALTER COLUMN status SET DEFAULT 'ready';

DROP INDEX IF EXISTS idx_lessons_bunny_video_id;

ALTER TABLE lessons
    DROP COLUMN IF EXISTS bunny_video_id;
