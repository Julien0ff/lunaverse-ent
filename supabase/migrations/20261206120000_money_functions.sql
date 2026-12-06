-- ═══════════════════════════════════════════════════════════════════════
-- Money functions — single, atomic path for every balance change.
--
-- À exécuter UNE FOIS dans l'éditeur SQL Supabase, AVANT de déployer le
-- site qui utilise src/lib/money.ts. Idempotent (peut être relancé) et
-- purement additif : l'ancien site / l'ancien bot continuent de marcher.
--
-- Error codes (exception message): INVALID_AMOUNT, INVALID_KIND,
-- INVALID_WALLET, INSUFFICIENT_FUNDS, PROFILE_NOT_FOUND, SELF_TRANSFER,
-- ALREADY_CLAIMED.
-- ═══════════════════════════════════════════════════════════════════════

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS wallet text;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS meta jsonb;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS balance_after numeric;

-- Validates kind / wallet and returns the amount rounded to the cent.
CREATE OR REPLACE FUNCTION _money_validate(p_amount numeric, p_kind text, p_wallet text)
RETURNS numeric
LANGUAGE plpgsql IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_amount numeric := round(p_amount, 2);
BEGIN
  IF p_amount IS NULL OR v_amount <= 0 OR v_amount > 1000000000 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('daily','salary','transfer','shop','casino','house','rent','tax','canteen','admin','declaration') THEN
    RAISE EXCEPTION 'INVALID_KIND';
  END IF;
  IF p_wallet IS NULL OR p_wallet NOT IN ('main','dirty') THEN
    RAISE EXCEPTION 'INVALID_WALLET';
  END IF;
  RETURN v_amount;
END $$;

CREATE OR REPLACE FUNCTION money_credit(
  p_user uuid, p_amount numeric, p_kind text, p_description text,
  p_wallet text DEFAULT 'main', p_meta jsonb DEFAULT '{}'::jsonb)
RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric := _money_validate(p_amount, p_kind, p_wallet);
  v_new numeric;
BEGIN
  IF p_wallet = 'main' THEN
    UPDATE profiles SET balance = COALESCE(balance, 0) + v_amount
      WHERE id = p_user RETURNING balance INTO v_new;
  ELSE
    UPDATE profiles SET dirty_balance = COALESCE(dirty_balance, 0) + v_amount
      WHERE id = p_user RETURNING dirty_balance INTO v_new;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_NOT_FOUND'; END IF;

  INSERT INTO transactions (to_user_id, amount, type, description, wallet, meta, balance_after)
  VALUES (p_user, v_amount, p_kind, p_description, p_wallet, COALESCE(p_meta, '{}'::jsonb), v_new);
  RETURN v_new;
END $$;

CREATE OR REPLACE FUNCTION money_debit(
  p_user uuid, p_amount numeric, p_kind text, p_description text,
  p_wallet text DEFAULT 'main', p_meta jsonb DEFAULT '{}'::jsonb,
  p_allow_negative boolean DEFAULT false)
RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric := _money_validate(p_amount, p_kind, p_wallet);
  v_new numeric;
BEGIN
  -- The row lock taken by UPDATE makes the funds check and the write atomic:
  -- concurrent debits re-check the condition against the committed balance.
  IF p_wallet = 'main' THEN
    UPDATE profiles SET balance = COALESCE(balance, 0) - v_amount
      WHERE id = p_user AND (p_allow_negative OR COALESCE(balance, 0) >= v_amount)
      RETURNING balance INTO v_new;
  ELSE
    UPDATE profiles SET dirty_balance = COALESCE(dirty_balance, 0) - v_amount
      WHERE id = p_user AND (p_allow_negative OR COALESCE(dirty_balance, 0) >= v_amount)
      RETURNING dirty_balance INTO v_new;
  END IF;
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM profiles WHERE id = p_user) THEN
      RAISE EXCEPTION 'INSUFFICIENT_FUNDS';
    END IF;
    RAISE EXCEPTION 'PROFILE_NOT_FOUND';
  END IF;

  INSERT INTO transactions (from_user_id, amount, type, description, wallet, meta, balance_after)
  VALUES (p_user, v_amount, p_kind, p_description, p_wallet, COALESCE(p_meta, '{}'::jsonb), v_new);
  RETURN v_new;
END $$;

CREATE OR REPLACE FUNCTION money_transfer(
  p_from uuid, p_to uuid, p_amount numeric, p_description text,
  p_meta jsonb DEFAULT '{}'::jsonb)
RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric := _money_validate(p_amount, 'transfer', 'main');
  v_locked int;
  v_new numeric;
BEGIN
  IF p_from = p_to THEN RAISE EXCEPTION 'SELF_TRANSFER'; END IF;

  -- Lock both rows in a stable order so opposite transfers cannot deadlock.
  SELECT count(*) INTO v_locked FROM (
    SELECT id FROM profiles WHERE id IN (p_from, p_to) ORDER BY id FOR UPDATE
  ) l;
  IF v_locked <> 2 THEN RAISE EXCEPTION 'PROFILE_NOT_FOUND'; END IF;

  UPDATE profiles SET balance = COALESCE(balance, 0) - v_amount
    WHERE id = p_from AND COALESCE(balance, 0) >= v_amount
    RETURNING balance INTO v_new;
  IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_FUNDS'; END IF;

  UPDATE profiles SET balance = COALESCE(balance, 0) + v_amount WHERE id = p_to;

  INSERT INTO transactions (from_user_id, to_user_id, amount, type, description, wallet, meta, balance_after)
  VALUES (p_from, p_to, v_amount, 'transfer', p_description, 'main', COALESCE(p_meta, '{}'::jsonb), v_new);
  RETURN v_new;
END $$;

CREATE OR REPLACE FUNCTION money_claim_daily(
  p_user uuid, p_amount numeric, p_cooldown interval DEFAULT '24 hours')
RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric := _money_validate(p_amount, 'daily', 'main');
  v_new numeric;
BEGIN
  UPDATE profiles SET balance = COALESCE(balance, 0) + v_amount, last_daily = now()
    WHERE id = p_user AND (last_daily IS NULL OR last_daily <= now() - p_cooldown)
    RETURNING balance INTO v_new;
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM profiles WHERE id = p_user) THEN RAISE EXCEPTION 'ALREADY_CLAIMED'; END IF;
    RAISE EXCEPTION 'PROFILE_NOT_FOUND';
  END IF;

  INSERT INTO transactions (to_user_id, amount, type, description, wallet, meta, balance_after)
  VALUES (p_user, v_amount, 'daily', 'Récompense quotidienne', 'main', '{}'::jsonb, v_new);
  RETURN v_new;
END $$;

CREATE OR REPLACE FUNCTION money_pay_salary(
  p_user uuid, p_amount numeric, p_period_start timestamptz)
RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric := _money_validate(p_amount, 'salary', 'main');
  v_new numeric;
BEGIN
  UPDATE profiles SET balance = COALESCE(balance, 0) + v_amount, last_salary = now()
    WHERE id = p_user AND (last_salary IS NULL OR last_salary < p_period_start)
    RETURNING balance INTO v_new;
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM profiles WHERE id = p_user) THEN RAISE EXCEPTION 'ALREADY_CLAIMED'; END IF;
    RAISE EXCEPTION 'PROFILE_NOT_FOUND';
  END IF;

  INSERT INTO transactions (to_user_id, amount, type, description, wallet, meta, balance_after)
  VALUES (p_user, v_amount, 'salary', 'Salaire hebdomadaire', 'main', '{}'::jsonb, v_new);
  RETURN v_new;
END $$;

-- Credits recipients of legacy delayed transfers ("PENDING: …" rows written by
-- the old site, whose sender was already debited). Idempotent.
CREATE OR REPLACE FUNCTION money_settle_pending_transfers()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT id, to_user_id, amount, description FROM transactions
    WHERE type = 'transfer' AND description LIKE 'PENDING: %'
    FOR UPDATE SKIP LOCKED
  LOOP
    IF r.to_user_id IS NOT NULL AND r.amount > 0 THEN
      UPDATE profiles SET balance = COALESCE(balance, 0) + r.amount WHERE id = r.to_user_id;
    END IF;
    UPDATE transactions SET description = substr(r.description, length('PENDING: ') + 1) WHERE id = r.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

-- Only the server (service_role) may move money.
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    '_money_validate(numeric, text, text)',
    'money_credit(uuid, numeric, text, text, text, jsonb)',
    'money_debit(uuid, numeric, text, text, text, jsonb, boolean)',
    'money_transfer(uuid, uuid, numeric, text, jsonb)',
    'money_claim_daily(uuid, numeric, interval)',
    'money_pay_salary(uuid, numeric, timestamptz)',
    'money_settle_pending_transfers()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;
