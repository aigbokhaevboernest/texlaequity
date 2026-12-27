-- (Already applied to the live database.)
-- 1) Transaction status timeline (feeds the withdrawal tracker)
CREATE TABLE IF NOT EXISTS public.transaction_events (
  id bigserial PRIMARY KEY,
  tx_id uuid NOT NULL,
  user_id uuid NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transaction_events_tx_idx ON public.transaction_events (tx_id, created_at);
CREATE INDEX IF NOT EXISTS transaction_events_user_idx ON public.transaction_events (user_id, created_at DESC);
ALTER TABLE public.transaction_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own tx events" ON public.transaction_events;
CREATE POLICY "Users read own tx events" ON public.transaction_events FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_user_tesla());
REVOKE ALL ON public.transaction_events FROM anon, authenticated;
GRANT SELECT ON public.transaction_events TO authenticated;

-- 2) In-app notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  amount numeric,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, created_at DESC);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Users mark own notifications read" ON public.notifications;
CREATE POLICY "Users mark own notifications read" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

-- 3) Status-change trigger: timeline + notifications
CREATE OR REPLACE FUNCTION public.on_transaction_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t text; b text; k text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.transaction_events (tx_id, user_id, status) VALUES (NEW.id, NEW.user_id, NEW.status);
    RETURN NULL;
  END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NULL; END IF;
  INSERT INTO public.transaction_events (tx_id, user_id, status) VALUES (NEW.id, NEW.user_id, NEW.status);

  IF NEW.type = 'deposit' THEN
    IF NEW.status = 'approved' THEN
      k := 'deposit_approved'; t := 'Deposit approved'; b := 'Your deposit was approved and added to your balance.';
    ELSIF NEW.status IN ('failed','rejected') THEN
      k := 'deposit_failed'; t := 'Deposit declined'; b := 'Your deposit could not be confirmed. Contact support if you think this is a mistake.';
    END IF;
  ELSIF NEW.type = 'withdrawal' THEN
    IF NEW.status = 'pending' AND OLD.status = 'awaiting_code' THEN
      k := 'withdrawal_verified'; t := 'Withdrawal verified'; b := 'Your withdrawal is verified and now being processed.';
    ELSIF NEW.status = 'approved' THEN
      k := 'withdrawal_sent'; t := 'Withdrawal sent'; b := 'Your withdrawal has been sent.';
    ELSIF NEW.status IN ('failed','rejected') THEN
      k := 'withdrawal_failed'; t := 'Withdrawal failed'; b := 'Your withdrawal could not be completed. Contact support for help.';
    END IF;
  END IF;

  IF k IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, kind, title, body, amount, link)
    VALUES (NEW.user_id, k, t, b, NEW.amount_usd,
            CASE WHEN NEW.type = 'withdrawal' THEN '/dashboard/withdraw' ELSE '/dashboard/transactions' END);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_on_transaction_status ON public.transactions;
CREATE TRIGGER trg_on_transaction_status AFTER INSERT OR UPDATE OF status ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.on_transaction_status();

CREATE OR REPLACE FUNCTION public.notify_profit_credit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.profit_delta > 0 THEN
    INSERT INTO public.notifications (user_id, kind, title, body, amount, link)
    VALUES (NEW.user_id, 'profit_credited', 'Profit credited', 'Profit was added to your account.', NEW.profit_delta, '/dashboard');
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_notify_profit_credit ON public.balance_history;
CREATE TRIGGER trg_notify_profit_credit AFTER INSERT ON public.balance_history
  FOR EACH ROW EXECUTE FUNCTION public.notify_profit_credit();

DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.transaction_events; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.balance_history; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

-- 4) Referral tracking
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referred_by uuid;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_referral_code_key ON public.profiles (referral_code);
UPDATE public.profiles SET referral_code = upper(substr(md5(gen_random_uuid()::text), 1, 8)) WHERE referral_code IS NULL;

CREATE OR REPLACE FUNCTION public.set_referral_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c text;
BEGIN
  IF NEW.referral_code IS NULL THEN
    LOOP
      c := upper(substr(md5(gen_random_uuid()::text), 1, 8));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE referral_code = c);
    END LOOP;
    NEW.referral_code := c;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_set_referral_code ON public.profiles;
CREATE TRIGGER trg_set_referral_code BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_referral_code();

CREATE OR REPLACE FUNCTION public.protect_referral_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.role(), '') = 'service_role' OR public.is_admin_user_tesla()
     OR current_setting('app.referral_writer', true) = '1' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.referred_by := NULL;
  ELSE
    NEW.referral_code := OLD.referral_code;
    NEW.referred_by := OLD.referred_by;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_protect_referral_columns ON public.profiles;
CREATE TRIGGER trg_protect_referral_columns BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_referral_columns();

CREATE OR REPLACE FUNCTION public.apply_referral(_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid(); ref uuid; n int;
BEGIN
  IF me IS NULL OR _code IS NULL OR length(trim(_code)) = 0 THEN RETURN false; END IF;
  SELECT user_id INTO ref FROM public.profiles WHERE referral_code = upper(trim(_code));
  IF ref IS NULL OR ref = me THEN RETURN false; END IF;
  PERFORM set_config('app.referral_writer', '1', true);
  UPDATE public.profiles SET referred_by = ref
   WHERE user_id = me AND referred_by IS NULL AND created_at > now() - interval '1 day';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('app.referral_writer', '', true);
  RETURN n > 0;
END $$;
REVOKE ALL ON FUNCTION public.apply_referral(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_referral(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_referrals()
RETURNS TABLE (display_name text, joined_at timestamptz, has_deposit boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(nullif(trim(split_part(p.full_name, ' ', 1) || ' ' || left(split_part(p.full_name, ' ', 2), 1) ||
           CASE WHEN split_part(p.full_name, ' ', 2) <> '' THEN '.' ELSE '' END), ''), 'New user'),
         p.created_at,
         EXISTS (SELECT 1 FROM public.transactions t WHERE t.user_id = p.user_id AND t.type = 'deposit' AND t.status = 'approved')
    FROM public.profiles p
   WHERE p.referred_by = auth.uid()
   ORDER BY p.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.my_referrals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_referrals() TO authenticated;
