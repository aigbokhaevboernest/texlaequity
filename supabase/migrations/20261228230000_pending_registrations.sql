-- Admin approval workflow for new registrations.
-- Part 1 (additive, safe to run before the app update): nothing here removes what the current signup needs.

-- 1) Submitted registrations wait here. Nothing goes into profiles until an admin approves.
CREATE TABLE IF NOT EXISTS public.pending_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL,
  full_name text NOT NULL,
  username text,
  phone text,
  gender text,
  country text,
  currency text NOT NULL DEFAULT 'USD',
  account_type text NOT NULL DEFAULT 'Standard',
  email_verified boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS pending_registrations_one_pending_email
  ON public.pending_registrations (lower(email)) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS pending_registrations_status_idx ON public.pending_registrations (status, created_at DESC);

ALTER TABLE public.pending_registrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own registration readable" ON public.pending_registrations;
CREATE POLICY "Own registration readable" ON public.pending_registrations FOR SELECT TO authenticated
  USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Admins read registrations" ON public.pending_registrations;
CREATE POLICY "Admins read registrations" ON public.pending_registrations FOR SELECT TO authenticated
  USING (public.is_admin_user_tesla());
DROP POLICY IF EXISTS "Submit own registration" ON public.pending_registrations;
CREATE POLICY "Submit own registration" ON public.pending_registrations FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid())
  );

-- Users can only submit the details; status, review fields and email_verified can never be set by them.
-- There is no UPDATE or DELETE grant at all: changes go through the functions below.
REVOKE ALL ON public.pending_registrations FROM anon, authenticated;
GRANT SELECT ON public.pending_registrations TO authenticated;
GRANT INSERT (user_id, email, full_name, username, phone, gender, country, currency, account_type)
  ON public.pending_registrations TO authenticated;

-- 2) Who counts as an approved member (has a real profile, or is an admin).
CREATE OR REPLACE FUNCTION public.is_approved_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.is_admin_user_tesla()
      OR EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND status <> 'pending');
$$;
REVOKE ALL ON FUNCTION public.is_approved_member() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_member() TO authenticated;

-- 3) Approve: one transaction. Creates the profile and marks the registration approved, or does neither.
CREATE OR REPLACE FUNCTION public.approve_registration(_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.pending_registrations%rowtype;
BEGIN
  IF NOT public.is_admin_user_tesla() THEN
    RAISE EXCEPTION 'Not authorised' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO r FROM public.pending_registrations WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Registration not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Registration already %', r.status; END IF;
  IF r.user_id IS NULL THEN RAISE EXCEPTION 'This registration has no login to activate'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = r.user_id OR lower(email) = lower(r.email)) THEN
    RAISE EXCEPTION 'A profile already exists for this person';
  END IF;

  PERFORM set_config('app.email_verifier', '1', true);
  INSERT INTO public.profiles
    (user_id, email, full_name, username, phone, gender, country, currency, account_type,
     account_level, status, email_verified, deposit, profit, total_balance)
  VALUES
    (r.user_id, lower(r.email), r.full_name, r.username, r.phone, r.gender, r.country, r.currency, r.account_type,
     'Basic', 'active', true, 0, 0, 0);
  PERFORM set_config('app.email_verifier', '', true);

  UPDATE public.pending_registrations
     SET status = 'approved', reviewed_at = now(), reviewed_by = auth.uid()
   WHERE id = _id;
  DELETE FROM public.email_verification_codes WHERE user_id = r.user_id;

  RETURN jsonb_build_object('ok', true, 'user_id', r.user_id, 'email', r.email, 'full_name', r.full_name);
END $$;
REVOKE ALL ON FUNCTION public.approve_registration(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_registration(uuid) TO authenticated;

-- 4) Delete: marks the registration rejected, creates no profile and removes the login so it cannot be used.
CREATE OR REPLACE FUNCTION public.reject_registration(_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.pending_registrations%rowtype;
BEGIN
  IF NOT public.is_admin_user_tesla() THEN
    RAISE EXCEPTION 'Not authorised' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO r FROM public.pending_registrations WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Registration not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Registration already %', r.status; END IF;
  IF r.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.profiles WHERE user_id = r.user_id) THEN
    RAISE EXCEPTION 'This person already has a profile; manage them from All Users';
  END IF;

  UPDATE public.pending_registrations
     SET status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid()
   WHERE id = _id;
  IF r.user_id IS NOT NULL THEN
    DELETE FROM public.email_verification_codes WHERE user_id = r.user_id;
    DELETE FROM auth.users WHERE id = r.user_id;   -- user_id on the registration becomes NULL (ON DELETE SET NULL)
  END IF;

  RETURN jsonb_build_object('ok', true, 'email', r.email);
END $$;
REVOKE ALL ON FUNCTION public.reject_registration(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_registration(uuid) TO authenticated;

-- 5) Pending (no profile) people cannot create anything in the app, even by calling the API directly.
--    Restrictive policies are ANDed with the existing ones, so nothing existing is loosened.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','car_orders','stock_orders','cybercab_investments','copy_subscriptions',
                           'kyc_submissions','plan_subscriptions','saved_accounts','tesla_orders','user_experts','wallet_phrases']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Approved members only (insert)" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Approved members only (insert)" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.is_approved_member())', t);
  END LOOP;
END $$;

-- 6) The emailed code now only confirms the email. For people still waiting for approval it marks the registration;
--    it never activates anyone. (Existing profile-based accounts behave exactly as before.)
CREATE OR REPLACE FUNCTION public.check_email_code(_user uuid, _hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.email_verification_codes%rowtype;
BEGIN
  SELECT * INTO r FROM public.email_verification_codes WHERE user_id = _user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'none'); END IF;
  IF r.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'code', 'expired'); END IF;
  IF r.attempts >= 5 THEN RETURN jsonb_build_object('ok', false, 'code', 'locked'); END IF;
  IF r.code_hash = _hash THEN
    IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user) THEN
      PERFORM set_config('app.email_verifier', '1', true);
      UPDATE public.profiles
         SET email_verified = true,
             status = CASE WHEN status = 'pending' THEN 'active' ELSE status END
       WHERE user_id = _user;
      PERFORM set_config('app.email_verifier', '', true);
    ELSE
      UPDATE public.pending_registrations SET email_verified = true WHERE user_id = _user AND status = 'pending';
    END IF;
    DELETE FROM public.email_verification_codes WHERE user_id = _user;
    RETURN jsonb_build_object('ok', true);
  END IF;
  UPDATE public.email_verification_codes SET attempts = attempts + 1 WHERE user_id = _user;
  RETURN jsonb_build_object('ok', false, 'code', 'wrong', 'attempts_left', greatest(0, 4 - r.attempts));
END $$;

-- 7) Live updates for the waiting screen and the admin list.
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.pending_registrations; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
