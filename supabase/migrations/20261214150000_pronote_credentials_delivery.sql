-- ═══════════════════════════════════════════════════════════════════════
-- Remise des identifiants Pronote aux élèves inscrits.
--
-- À exécuter UNE FOIS dans l'éditeur SQL Supabase, AVANT de déployer le
-- site et de redémarrer le bot. Idempotent : relançable sans risque.
--
-- Le mot de passe y est chiffré par le site. Seuls le site et le bot
-- (service role) lisent cette table : aucune policy n'est créée exprès.
-- ═══════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS pronote_credentials_delivery (
  inscription_id     uuid PRIMARY KEY REFERENCES inscriptions(id) ON DELETE CASCADE,
  login              text NOT NULL,
  password_encrypted text NOT NULL,
  expires_at         timestamptz NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pronote_credentials_delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pronote_credentials_delivery FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON pronote_credentials_delivery TO service_role;
