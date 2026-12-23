-- Email confirmation on sign up (6 digit code, 15 minutes, max 5 wrong tries).

-- 1. Flag on the profile. Everyone who already has an account counts as verified.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;
UPDATE public.profiles SET email_verified = true WHERE email_verified = false;

-- 2. Only the server (service role) or an admin may set the flag. A user can
--    never mark their own email as verified, not even when creating the row.
CREATE OR REPLACE FUNCTION public.protect_email_verified() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.role(), '') = 'service_role' OR public.is_admin_user_tesla()
     OR current_setting('app.email_verifier', true) = '1' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.email_verified := false;
  ELSE
    NEW.email_verified := OLD.email_verified;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_protect_email_verified ON public.profiles;
CREATE TRIGGER trg_protect_email_verified BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_email_verified();
REVOKE EXECUTE ON FUNCTION public.protect_email_verified() FROM PUBLIC, anon, authenticated;

-- 3. Codes are stored hashed and are never readable by the app (RLS on, no policies).
CREATE TABLE IF NOT EXISTS public.email_verification_codes (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  send_count int NOT NULL DEFAULT 1
);
ALTER TABLE public.email_verification_codes ENABLE ROW LEVEL SECURITY;

-- 4. Atomic check: counts wrong tries under a row lock so parallel guessing cannot bypass the limit.
CREATE OR REPLACE FUNCTION public.check_email_code(_user uuid, _hash text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.email_verification_codes%rowtype;
BEGIN
  SELECT * INTO r FROM public.email_verification_codes WHERE user_id = _user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'none'); END IF;
  IF r.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'code', 'expired'); END IF;
  IF r.attempts >= 5 THEN RETURN jsonb_build_object('ok', false, 'code', 'locked'); END IF;
  IF r.code_hash = _hash THEN
    PERFORM set_config('app.email_verifier', '1', true);
    UPDATE public.profiles SET email_verified = true WHERE user_id = _user;
    PERFORM set_config('app.email_verifier', '', true);
    DELETE FROM public.email_verification_codes WHERE user_id = _user;
    RETURN jsonb_build_object('ok', true);
  END IF;
  UPDATE public.email_verification_codes SET attempts = attempts + 1 WHERE user_id = _user;
  RETURN jsonb_build_object('ok', false, 'code', 'wrong', 'attempts_left', greatest(0, 4 - r.attempts));
END $$;
REVOKE EXECUTE ON FUNCTION public.check_email_code(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_email_code(uuid, text) TO service_role;
