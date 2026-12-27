-- (Already applied to the live database.)
-- 1) Saved withdrawal accounts (never cards): the user's own address book
CREATE TABLE IF NOT EXISTS public.saved_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 40),
  method text NOT NULL CHECK (method IN ('crypto','bank','flexiq','cashapp','paypal','venmo')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_accounts_user_idx ON public.saved_accounts (user_id, created_at DESC);
ALTER TABLE public.saved_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own saved accounts" ON public.saved_accounts;
CREATE POLICY "Users manage own saved accounts" ON public.saved_accounts FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
REVOKE ALL ON public.saved_accounts FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.saved_accounts TO authenticated;

CREATE OR REPLACE FUNCTION public.limit_saved_accounts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF (SELECT count(*) FROM public.saved_accounts WHERE user_id = NEW.user_id) >= 20 THEN
    RAISE EXCEPTION 'You can save up to 20 accounts.';
  END IF;
  IF pg_column_size(NEW.details) > 2000 THEN
    RAISE EXCEPTION 'Saved account details are too long.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_limit_saved_accounts ON public.saved_accounts;
CREATE TRIGGER trg_limit_saved_accounts BEFORE INSERT ON public.saved_accounts
  FOR EACH ROW EXECUTE FUNCTION public.limit_saved_accounts();

-- 2) Announcements shown to every signed-in user
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 300),
  tone text NOT NULL DEFAULT 'info' CHECK (tone IN ('info','success','warning')),
  link text,
  active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read live announcements" ON public.announcements;
CREATE POLICY "Users read live announcements" ON public.announcements FOR SELECT TO authenticated
  USING ((active AND (expires_at IS NULL OR expires_at > now())) OR public.is_admin_user_tesla());
DROP POLICY IF EXISTS "Admins manage announcements" ON public.announcements;
CREATE POLICY "Admins manage announcements" ON public.announcements FOR ALL TO authenticated
  USING (public.is_admin_user_tesla()) WITH CHECK (public.is_admin_user_tesla());
REVOKE ALL ON public.announcements FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;

-- 3) Car order status timeline + notifications
CREATE TABLE IF NOT EXISTS public.car_order_events (
  id bigserial PRIMARY KEY,
  order_id uuid NOT NULL,
  user_id uuid NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS car_order_events_order_idx ON public.car_order_events (order_id, created_at);
ALTER TABLE public.car_order_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own car events" ON public.car_order_events;
CREATE POLICY "Users read own car events" ON public.car_order_events FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_user_tesla());
REVOKE ALL ON public.car_order_events FROM anon, authenticated;
GRANT SELECT ON public.car_order_events TO authenticated;

CREATE OR REPLACE FUNCTION public.on_car_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t text; b text; k text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.car_order_events (order_id, user_id, status) VALUES (NEW.id, NEW.user_id, NEW.status);
    RETURN NULL;
  END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NULL; END IF;
  INSERT INTO public.car_order_events (order_id, user_id, status) VALUES (NEW.id, NEW.user_id, NEW.status);
  IF NEW.status = 'processing' THEN
    k := 'car_processing'; t := 'Car order processing'; b := 'Your ' || NEW.model || ' order is now being processed.';
  ELSIF NEW.status = 'approved' THEN
    k := 'car_approved'; t := 'Car order approved'; b := 'Your ' || NEW.model || ' order has been approved.';
  ELSIF NEW.status = 'rejected' THEN
    k := 'car_failed'; t := 'Car order not approved'; b := 'Your ' || NEW.model || ' order could not be approved. Contact support for help.';
  END IF;
  IF k IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, kind, title, body, link) VALUES (NEW.user_id, k, t, b, '/dashboard/cars');
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_on_car_order_status ON public.car_orders;
CREATE TRIGGER trg_on_car_order_status AFTER INSERT OR UPDATE OF status ON public.car_orders
  FOR EACH ROW EXECUTE FUNCTION public.on_car_order_status();

DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.car_order_events; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
