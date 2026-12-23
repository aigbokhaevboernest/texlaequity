-- (Already applied to the live database.) New accounts start as 'pending' until
-- the email code is confirmed or an admin approves them.
ALTER TABLE public.profiles ALTER COLUMN status SET DEFAULT 'pending';

CREATE OR REPLACE FUNCTION public.guard_profile_privileged()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_admin_user_tesla()
     or current_setting('app.email_verifier', true) = '1' then
    return new;
  end if;
  new.role := old.role;
  new.status := old.status;
  new.account_level := old.account_level;
  new.account_type := old.account_type;
  new.withdraw_min_amount := old.withdraw_min_amount;
  new.withdraw_max_amount := old.withdraw_max_amount;
  new.withdraw_daily_limit := old.withdraw_daily_limit;
  new.assigned_trader_id := old.assigned_trader_id;
  new.assigned_expert_id := old.assigned_expert_id;
  new.default_verification_code := old.default_verification_code;
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.check_email_code(_user uuid, _hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.email_verification_codes%rowtype;
BEGIN
  SELECT * INTO r FROM public.email_verification_codes WHERE user_id = _user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'none'); END IF;
  IF r.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'code', 'expired'); END IF;
  IF r.attempts >= 5 THEN RETURN jsonb_build_object('ok', false, 'code', 'locked'); END IF;
  IF r.code_hash = _hash THEN
    PERFORM set_config('app.email_verifier', '1', true);
    UPDATE public.profiles
       SET email_verified = true,
           status = CASE WHEN status = 'pending' THEN 'active' ELSE status END
     WHERE user_id = _user;
    PERFORM set_config('app.email_verifier', '', true);
    DELETE FROM public.email_verification_codes WHERE user_id = _user;
    RETURN jsonb_build_object('ok', true);
  END IF;
  UPDATE public.email_verification_codes SET attempts = attempts + 1 WHERE user_id = _user;
  RETURN jsonb_build_object('ok', false, 'code', 'wrong', 'attempts_left', greatest(0, 4 - r.attempts));
END $$;
REVOKE ALL ON FUNCTION public.check_email_code(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_email_code(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.profile_pending_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE privileged boolean :=
  auth.uid() IS NULL OR coalesce(auth.role(), '') = 'service_role' OR public.is_admin_user_tesla();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT privileged THEN
      NEW.status := 'pending';
    ELSIF NEW.status = 'active' THEN
      NEW.email_verified := true;
    END IF;
  ELSIF OLD.status = 'pending' AND NEW.status = 'active' THEN
    NEW.email_verified := true;
    DELETE FROM public.email_verification_codes WHERE user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_zz_profile_pending_rules ON public.profiles;
CREATE TRIGGER trg_zz_profile_pending_rules
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profile_pending_rules();
