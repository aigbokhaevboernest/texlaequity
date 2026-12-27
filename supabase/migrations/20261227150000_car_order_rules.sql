-- Users may only place an order, and move it to Processing by attaching their
-- own pending deposit that covers the price. Approval follows the deposit.
DROP POLICY IF EXISTS "Users can insert own car orders" ON public.car_orders;
CREATE POLICY "Users can insert own car orders" ON public.car_orders FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'awaiting_deposit' AND transaction_id IS NULL);

DROP POLICY IF EXISTS "Users can update own car orders" ON public.car_orders;
CREATE POLICY "Users can update own car orders" ON public.car_orders FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND status = 'awaiting_deposit')
  WITH CHECK (
    auth.uid() = user_id AND status = 'processing' AND EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = car_orders.transaction_id AND t.user_id = auth.uid()
        AND t.type = 'deposit' AND t.status = 'pending' AND t.amount_usd >= car_orders.price_usd
    )
  );
REVOKE UPDATE ON public.car_orders FROM anon, authenticated;
GRANT UPDATE (transaction_id, status) ON public.car_orders TO authenticated;

-- One deposit pays for one order.
CREATE UNIQUE INDEX IF NOT EXISTS car_orders_transaction_key ON public.car_orders (transaction_id)
  WHERE transaction_id IS NOT NULL;

-- Lets the admin see which car a deposit is for.
DROP POLICY IF EXISTS "Admins read car orders" ON public.car_orders;
CREATE POLICY "Admins read car orders" ON public.car_orders FOR SELECT TO authenticated
  USING (public.is_admin_user_tesla());

-- Same as before, minus the email call to a placeholder address.
CREATE OR REPLACE FUNCTION public.sync_car_order_on_transaction_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status IN ('approved', 'rejected', 'failed') THEN
    UPDATE public.car_orders
       SET status = CASE WHEN NEW.status = 'approved' THEN 'approved' ELSE 'rejected' END
     WHERE transaction_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;

-- Lets the Cars page update while it is open.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.car_orders;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;
