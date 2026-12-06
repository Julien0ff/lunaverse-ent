-- One house per owner. Without it, a double click on "Acheter" debits twice
-- and creates two houses (the buy route's existence check is a plain read).
-- Idempotent. Stops, changing nothing, if some owners already have several
-- houses: resolve those first (the query in the error message lists them).
DO $$
DECLARE
  v_dupes text;
BEGIN
  SELECT string_agg(owner_id::text || ' (' || n || ')', ', ')
    INTO v_dupes
    FROM (SELECT owner_id, count(*) AS n FROM houses
          WHERE owner_id IS NOT NULL GROUP BY owner_id HAVING count(*) > 1) d;
  IF v_dupes IS NOT NULL THEN
    RAISE EXCEPTION 'Des propriétaires ont plusieurs logements : %. Supprime les doublons (SELECT * FROM houses WHERE owner_id IN (...)) puis relance ce script.', v_dupes;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS houses_one_per_owner ON houses (owner_id);
