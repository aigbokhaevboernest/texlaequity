-- Per-user notifications (announcements + car order updates) and car order history.
-- Run this once in the Supabase SQL editor. Safe to run again.

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'announcement' CHECK (kind IN ('announcement','car_order')),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 2000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.car_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.car_orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS car_order_events_order_idx ON public.car_order_events (order_id, created_at);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_order_events ENABLE ROW LEVEL SECURITY;

-- Users can read their own messages and mark them read. Only admins can write them.
REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
REVOKE ALL ON public.car_order_events FROM anon, authenticated;
GRANT SELECT ON public.car_order_events TO authenticated;

DROP POLICY IF EXISTS "own notifications select" ON public.notifications;
CREATE POLICY "own notifications select" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
DROP POLICY IF EXISTS "own notifications update" ON public.notifications;
CREATE POLICY "own notifications update" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "admin notifications" ON public.notifications;
CREATE POLICY "admin notifications" ON public.notifications FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'));

DROP POLICY IF EXISTS "car order events select" ON public.car_order_events;
CREATE POLICY "car order events select" ON public.car_order_events FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.car_orders o WHERE o.id = order_id AND o.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin')
  );

-- Lets the admin panel list and update orders.
DROP POLICY IF EXISTS "admin car orders select" ON public.car_orders;
CREATE POLICY "admin car orders select" ON public.car_orders FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'));
DROP POLICY IF EXISTS "admin car orders update" ON public.car_orders;
CREATE POLICY "admin car orders update" ON public.car_orders FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'));

-- Records every status change with its time, and notifies the owner.
CREATE OR REPLACE FUNCTION public.log_car_order_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.car_order_events (order_id, status) VALUES (NEW.id, NEW.status);
  IF TG_OP = 'UPDATE' THEN
    INSERT INTO public.notifications (user_id, kind, title, body) VALUES (
      NEW.user_id, 'car_order', 'Car order update',
      'Your ' || NEW.model || ' order is now: ' || CASE NEW.status
        WHEN 'awaiting_deposit' THEN 'Awaiting deposit'
        WHEN 'processing' THEN 'Processing'
        WHEN 'approved' THEN 'Approved'
        WHEN 'rejected' THEN 'Not approved'
        ELSE NEW.status END || '.'
    );
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_car_order_status() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_log_car_order_status ON public.car_orders;
CREATE TRIGGER trg_log_car_order_status AFTER INSERT OR UPDATE OF status ON public.car_orders
  FOR EACH ROW EXECUTE FUNCTION public.log_car_order_status();

-- Existing orders: the time they were placed is known; later change times are not.
INSERT INTO public.car_order_events (order_id, status, created_at)
SELECT o.id, 'awaiting_deposit', o.created_at FROM public.car_orders o
WHERE NOT EXISTS (SELECT 1 FROM public.car_order_events e WHERE e.order_id = o.id);

-- Live updates for the notification bell.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;
