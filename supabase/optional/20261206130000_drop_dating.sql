-- OPTIONNEL — Suppression définitive des données LunaMatch (dating).
-- Ce script n'est PAS exécuté automatiquement. LunaMatch a été retiré du site
-- et du bot ; ces tables/colonnes ne sont plus lues. Exécute-le dans l'éditeur
-- SQL Supabase seulement si tu veux effacer ces données pour de bon.
-- Les photos du bucket Storage « dating » sont à vider depuis le dashboard
-- (Storage > dating) avant de supprimer le bucket.

DROP TABLE IF EXISTS dating_swipes CASCADE;

ALTER TABLE profiles
  DROP COLUMN IF EXISTS dating_bio,
  DROP COLUMN IF EXISTS dating_photo_url,
  DROP COLUMN IF EXISTS dating_photos;

DROP POLICY IF EXISTS "dating_upload" ON storage.objects;
DROP POLICY IF EXISTS "dating_public_read" ON storage.objects;
