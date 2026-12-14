-- ═══════════════════════════════════════════════════════════════════════
-- Suppression des données 14 jours après un départ du serveur Discord
-- (promesse de l'article « Données personnelles » des CGU).
--
-- À exécuter UNE FOIS dans l'éditeur SQL Supabase, AVANT de redémarrer le
-- bot. Idempotent, et ne supprime rien par lui-même : il ajoute la date de
-- départ et la fonction que le bot appelle.
-- ═══════════════════════════════════════════════════════════════════════

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS left_at timestamptz;
CREATE INDEX IF NOT EXISTS profiles_left_at ON profiles (left_at) WHERE left_at IS NOT NULL;

-- Deletes one departed member. Returns false, changing nothing, when the
-- profile came back or left less than 14 days ago.
CREATE OR REPLACE FUNCTION delete_departed_member(p_user uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_discord text;
  r record;
BEGIN
  SELECT discord_id INTO v_discord FROM profiles
    WHERE id = p_user AND left_at <= now() - interval '14 days'
    FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  -- Tables that know the member by Discord id only (no foreign key).
  FOR r IN SELECT * FROM (VALUES
      ('inscriptions', 'discord_id'),
      ('interviews', 'candidate_discord_id'),
      ('satisfaction_forms', 'target_discord_id')) AS t(tab, col)
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = r.tab AND column_name = r.col) THEN
      EXECUTE format('DELETE FROM %I WHERE %I = $1', r.tab, r.col) USING v_discord;
    END IF;
  END LOOP;

  -- Taxes were created by hand: the link to the profile may have no foreign key.
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'taxes' AND column_name = 'user_id') THEN
    DELETE FROM taxes WHERE user_id::text = p_user::text;
  END IF;

  -- Links that would block the deletion: someone else's row that only mentions
  -- the member ("processed_by", "buyer_id"…) is kept, without the mention.
  FOR r IN
    SELECT c.conrelid::regclass AS tab, a.attname AS col, a.attnotnull AS required
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
     WHERE c.contype = 'f' AND c.confrelid = 'public.profiles'::regclass
       AND c.confdeltype IN ('a', 'r') AND cardinality(c.conkey) = 1
  LOOP
    IF r.required THEN
      EXECUTE format('DELETE FROM %s WHERE %I = $1', r.tab, r.col) USING p_user;
    ELSE
      EXECUTE format('UPDATE %s SET %I = NULL WHERE %I = $1', r.tab, r.col, r.col) USING p_user;
    END IF;
  END LOOP;

  -- Everything else follows the profile (ON DELETE CASCADE).
  DELETE FROM profiles WHERE id = p_user;
  RETURN true;
END $$;

-- Only the bot (service role) may call it.
REVOKE ALL ON FUNCTION delete_departed_member(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_departed_member(uuid) TO service_role;
