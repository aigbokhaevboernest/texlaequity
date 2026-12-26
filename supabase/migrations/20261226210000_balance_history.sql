-- (Already applied to the live database.)
-- Per-user log of balance / profit / deposit changes. Feeds the dashboard portfolio
-- chart and earnings history. Written only by the trigger; users read only their own rows.
CREATE TABLE IF NOT EXISTS public.balance_history (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  total_balance numeric NOT NULL DEFAULT 0,
  profit numeric NOT NULL DEFAULT 0,
  deposit numeric NOT NULL DEFAULT 0,
  balance_delta numeric NOT NULL DEFAULT 0,
  profit_delta numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS balance_history_user_time_idx ON public.balance_history (user_id, created_at DESC);

ALTER TABLE public.balance_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own balance history" ON public.balance_history;
CREATE POLICY "Users read own balance history" ON public.balance_history
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Admins read balance history" ON public.balance_history;
CREATE POLICY "Admins read balance history" ON public.balance_history
  FOR SELECT TO authenticated USING (public.is_admin_user_tesla());
REVOKE ALL ON public.balance_history FROM anon, authenticated;
GRANT SELECT ON public.balance_history TO authenticated;

CREATE OR REPLACE FUNCTION public.log_balance_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.balance_history (user_id, total_balance, profit, deposit, balance_delta, profit_delta)
    VALUES (NEW.user_id, coalesce(NEW.total_balance,0), coalesce(NEW.profit,0), coalesce(NEW.deposit,0),
            coalesce(NEW.total_balance,0), coalesce(NEW.profit,0));
  ELSIF NEW.total_balance IS DISTINCT FROM OLD.total_balance
     OR NEW.profit IS DISTINCT FROM OLD.profit
     OR NEW.deposit IS DISTINCT FROM OLD.deposit THEN
    INSERT INTO public.balance_history (user_id, total_balance, profit, deposit, balance_delta, profit_delta)
    VALUES (NEW.user_id, coalesce(NEW.total_balance,0), coalesce(NEW.profit,0), coalesce(NEW.deposit,0),
            coalesce(NEW.total_balance,0) - coalesce(OLD.total_balance,0),
            coalesce(NEW.profit,0) - coalesce(OLD.profit,0));
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_log_balance_history ON public.profiles;
CREATE TRIGGER trg_log_balance_history
  AFTER INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.log_balance_history();

INSERT INTO public.balance_history (user_id, total_balance, profit, deposit, balance_delta, profit_delta)
SELECT p.user_id, coalesce(p.total_balance,0), coalesce(p.profit,0), coalesce(p.deposit,0), 0, 0
FROM public.profiles p
WHERE NOT EXISTS (SELECT 1 FROM public.balance_history h WHERE h.user_id = p.user_id);
