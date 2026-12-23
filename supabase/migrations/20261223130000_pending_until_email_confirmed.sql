-- Unconfirmed sign ups show as 'pending' until the email code is entered
-- or an admin approves them.

CREATE OR REPLACE FUNCTION public.sync_pending_status() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT NEW.email_verified AND coalesce(NEW.status, 'active') = 'active' THEN
      NEW.status := 'pending';
    END IF;
  ELSIF NOT OLD.email_verified THEN
    IF NEW.email_verified AND NEW.status = 'pending' THEN
      NEW.status := 'active';          -- code confirmed
    ELSIF OLD.status = 'pending' AND NEW.status = 'active' THEN
      NEW.email_verified := true;      -- admin approved
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.sync_pending_status() FROM PUBLIC, anon, authenticated;

-- "zz": BEFORE triggers run in name order. This one must run after the guards
-- that stop users changing status / email_verified themselves.
DROP TRIGGER IF EXISTS trg_zz_sync_pending_status ON public.profiles;
CREATE TRIGGER trg_zz_sync_pending_status BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_pending_status();

-- Anyone who signed up but has not confirmed yet.
UPDATE public.profiles SET status = 'pending' WHERE NOT email_verified AND status = 'active';
