-- ═══════════════════════════════════════════════════════════════════════
-- Nouvelle synchro Pronote : cours datés, groupes, compte élève par classe.
--
-- À exécuter UNE FOIS dans l'éditeur SQL Supabase, AVANT de déployer le
-- site et de mettre à jour le bot. Idempotent : relançable sans risque.
-- ═══════════════════════════════════════════════════════════════════════

-- Un cours sans date est un cours saisi à la main, valable chaque semaine.
ALTER TABLE timetable_courses ADD COLUMN IF NOT EXISTS course_date date;
ALTER TABLE timetable_courses ADD COLUMN IF NOT EXISTS group_names text[] NOT NULL DEFAULT '{}';
ALTER TABLE timetable_courses ADD COLUMN IF NOT EXISTS sync_key text;
CREATE UNIQUE INDEX IF NOT EXISTS timetable_courses_sync_key ON timetable_courses (sync_key);
CREATE INDEX IF NOT EXISTS timetable_courses_date ON timetable_courses (course_date);

ALTER TABLE homeworks ADD COLUMN IF NOT EXISTS group_names text[] NOT NULL DEFAULT '{}';
ALTER TABLE homeworks ADD COLUMN IF NOT EXISTS sync_key text;
CREATE UNIQUE INDEX IF NOT EXISTS homeworks_sync_key ON homeworks (sync_key);

-- Compte Pronote lu par le bot, un par classe. Mot de passe chiffré par le site.
CREATE TABLE IF NOT EXISTS pronote_accounts (
  class_name         text PRIMARY KEY,
  login              text NOT NULL,
  password_encrypted text NOT NULL,
  paused             boolean NOT NULL DEFAULT false,
  failures           integer NOT NULL DEFAULT 0,
  last_error         text,
  warning            text,
  account_name       text,
  course_count       integer NOT NULL DEFAULT 0,
  homework_count     integer NOT NULL DEFAULT 0,
  sync_requested_at  timestamptz,
  last_attempt_at    timestamptz,
  last_synced_at     timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);
-- Lue par le site et le bot seulement (service role) : aucune policy exprès.
ALTER TABLE pronote_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pronote_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON pronote_accounts TO service_role;

-- L'EDT et les devoirs étaient lisibles sans connexion. Le site les sert
-- maintenant triés par élève ; plus aucune lecture directe n'est nécessaire.
DROP POLICY IF EXISTS "timetable_read_all" ON timetable_courses;
DROP POLICY IF EXISTS "homeworks_read_all" ON homeworks;

-- Restes de l'ancienne synchro (jeton QR et copies), plus utilisés par personne.
DELETE FROM server_settings WHERE key IN ('pronote_credentials', 'pronote_synced_courses', 'pronote_synced_homeworks', 'pronote_announced_news');
