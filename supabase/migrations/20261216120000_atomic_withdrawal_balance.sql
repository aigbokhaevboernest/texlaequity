-- Atomic, idempotent withdrawal accounting.
--
-- Fixes:
--  * double debit when an admin flips a debited (pending) withdrawal back to
--    awaiting_code and the user then resumes it
--  * repeated refunds when an admin moves a withdrawal rejected -> failed -> canceled
--  * lost updates from read-then-write balance changes in the browser
--  * deposits approved against a stale balance loaded when the admin page opened
--  * users being able to edit their own balance through the API
--
-- Safe to run more than once.

-- 1. Track whether a withdrawal currently holds a debit ---------------------

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS auth_code_verified boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'transactions'
       AND column_name = 'balance_debited'
  ) THEN
    ALTER TABLE public.transactions
      ADD COLUMN balance_debited boolean NOT NULL DEFAULT false;

    -- One-time backfill. pending/approved rows were debited at verification.
    -- awaiting_code rows that were already verified were debited and then
    -- flipped back by an admin WITHOUT a refund, so they still hold a debit.
    UPDATE public.transactions
       SET balance_debited = true
     WHERE type = 'withdrawal'
       AND (
         status IN ('pending', 'approved')
         OR (status = 'awaiting_code' AND auth_code_verified = true)
       );
  END IF;
END $$;

-- One spelling for withdrawals ("cancelled", as the user app expects).
UPDATE public.transactions
   SET status = 'cancelled'
 WHERE type = 'withdrawal' AND status = 'canceled';

-- 2. User: finish verification and debit exactly once ------------------------

CREATE OR REPLACE FUNCTION public.complete_withdrawal_verification(_tx_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _tx  public.transactions%ROWTYPE;
  _bal numeric;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO _tx FROM public.transactions WHERE id = _tx_id FOR UPDATE;
  IF NOT FOUND OR _tx.user_id <> _uid OR _tx.type <> 'withdrawal' THEN
    RAISE EXCEPTION 'Withdrawal not found';
  END IF;
  IF _tx.status NOT IN ('awaiting_code', 'cancelled') THEN
    RAISE EXCEPTION 'This withdrawal is no longer awaiting verification';
  END IF;
  IF _tx.amount_usd IS NULL OR _tx.amount_usd <= 0 THEN
    RAISE EXCEPTION 'Invalid withdrawal amount';
  END IF;

  SELECT total_balance INTO _bal
    FROM public.profiles WHERE user_id = _uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  -- Only debit if this withdrawal is not already holding a debit.
  IF NOT _tx.balance_debited THEN
    IF _tx.amount_usd > _bal THEN
      RAISE EXCEPTION 'Insufficient balance';
    END IF;
    PERFORM set_config('app.balance_writer', '1', true);
    UPDATE public.profiles
       SET total_balance = total_balance - _tx.amount_usd
     WHERE user_id = _uid
    RETURNING total_balance INTO _bal;
  END IF;

  UPDATE public.transactions
     SET status = 'pending', auth_code_verified = true, balance_debited = true
   WHERE id = _tx_id;

  RETURN _bal;
END $$;

-- 3. Admin: change a withdrawal's status; debit/refund happens at most once --

CREATE OR REPLACE FUNCTION public.admin_set_withdrawal_status(
  _tx_id uuid,
  _new_status text,
  _expected_status text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tx      public.transactions%ROWTYPE;
  _status  text := lower(trim(_new_status));
  _expected text := lower(trim(_expected_status));
  _bal     numeric;
  _debited boolean;
  _action  text := 'none';
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF _status = 'canceled' THEN _status := 'cancelled'; END IF;
  IF _status NOT IN ('pending', 'awaiting_code', 'approved', 'rejected', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status: %', _new_status;
  END IF;

  SELECT * INTO _tx FROM public.transactions WHERE id = _tx_id FOR UPDATE;
  IF NOT FOUND OR _tx.type <> 'withdrawal' THEN
    RAISE EXCEPTION 'Withdrawal not found';
  END IF;

  IF _expected = 'canceled' THEN _expected := 'cancelled'; END IF;
  IF _expected IS NOT NULL AND _tx.status <> _expected THEN
    RAISE EXCEPTION 'STALE_STATUS: this withdrawal is now %', _tx.status;
  END IF;

  _debited := _tx.balance_debited;

  IF _tx.status = _status THEN
    RETURN jsonb_build_object('changed', false, 'status', _status,
                              'balance_debited', _debited, 'balance_action', 'none');
  END IF;

  IF _status IN ('pending', 'approved') AND NOT _debited THEN
    -- Moving back into a state that holds the money: take it again.
    SELECT total_balance INTO _bal
      FROM public.profiles WHERE user_id = _tx.user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
    IF _tx.amount_usd > _bal THEN
      RAISE EXCEPTION 'Insufficient user balance to hold this withdrawal';
    END IF;
    PERFORM set_config('app.balance_writer', '1', true);
    UPDATE public.profiles
       SET total_balance = total_balance - _tx.amount_usd
     WHERE user_id = _tx.user_id;
    _debited := true;
    _action  := 'debited';

  ELSIF _status NOT IN ('pending', 'approved') AND _debited THEN
    -- Moving out of a state that holds the money: give it back, once.
    PERFORM set_config('app.balance_writer', '1', true);
    UPDATE public.profiles
       SET total_balance = total_balance + _tx.amount_usd
     WHERE user_id = _tx.user_id;
    _debited := false;
    _action  := 'refunded';
  END IF;

  UPDATE public.transactions
     SET status = _status, balance_debited = _debited
   WHERE id = _tx_id;

  RETURN jsonb_build_object('changed', true, 'status', _status,
                            'balance_debited', _debited, 'balance_action', _action);
END $$;

-- 4. Admin: credit an approved deposit atomically ----------------------------

CREATE OR REPLACE FUNCTION public.admin_credit_deposit(_user_id uuid, _amount numeric)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _bal numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  IF _amount IS NULL OR _amount <= 0 THEN
    RAISE EXCEPTION 'Invalid amount';
  END IF;

  PERFORM set_config('app.balance_writer', '1', true);
  UPDATE public.profiles
     SET total_balance = COALESCE(total_balance, 0) + _amount,
         deposit       = COALESCE(deposit, 0) + _amount
   WHERE user_id = _user_id
  RETURNING total_balance INTO _bal;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  RETURN _bal;
END $$;

REVOKE ALL ON FUNCTION public.complete_withdrawal_verification(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_withdrawal_status(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_credit_deposit(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_withdrawal_verification(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_withdrawal_status(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_credit_deposit(uuid, numeric) TO authenticated;

-- 5. Stop users editing their own balance / limits through the API -----------
-- The "Users update own profile" policy allows any column. Money columns may
-- now only change via the functions above, an admin, or the service role.

CREATE OR REPLACE FUNCTION public.protect_profile_balance_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _col text;
  _old jsonb := to_jsonb(OLD);
  _new jsonb := to_jsonb(NEW);
BEGIN
  IF auth.uid() IS NULL
     OR coalesce(current_setting('app.balance_writer', true), '') = '1'
     OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  FOREACH _col IN ARRAY ARRAY[
    'total_balance', 'profit', 'deposit',
    'withdraw_min_amount', 'withdraw_max_amount', 'withdraw_daily_limit'
  ] LOOP
    IF _new -> _col IS DISTINCT FROM _old -> _col THEN
      RAISE EXCEPTION 'Column "%" can only be changed by an administrator', _col
        USING ERRCODE = '42501';
    END IF;
  END LOOP;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS protect_profile_balance_columns ON public.profiles;
CREATE TRIGGER protect_profile_balance_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_balance_columns();

-- 6. Diagnostic (read-only, run by hand) -------------------------------------
-- Withdrawals that still hold a debit while sitting in awaiting_code. These
-- are the rows that would previously have been debited twice on resume:
--
--   SELECT id, user_id, amount_usd, status, created_at
--     FROM public.transactions
--    WHERE type = 'withdrawal' AND status = 'awaiting_code' AND balance_debited;
