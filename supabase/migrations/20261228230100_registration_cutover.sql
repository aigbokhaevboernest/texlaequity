-- Admin approval workflow, part 2 (cutover). Run this AFTER the new signup and the new admin Pending page are live.
-- 1) People can no longer create their own profile row. Only approve_registration() creates profiles.
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "users_insert_own" ON public.profiles;

-- 2) Accounts that were sitting in profiles as 'pending' (never verified, no money, no activity)
--    move to the pending list, where an admin approves or deletes them.
WITH moved AS (
  INSERT INTO public.pending_registrations
    (user_id, email, full_name, username, phone, gender, country, currency, account_type, email_verified, created_at)
  SELECT p.user_id, lower(p.email), coalesce(p.full_name, ''), p.username, p.phone, p.gender, p.country,
         coalesce(p.currency, 'USD'), coalesce(p.account_type, 'Standard'), false, coalesce(p.created_at::timestamptz, now())
    FROM public.profiles p
   WHERE p.status = 'pending' AND p.email_verified = false
     AND coalesce(p.total_balance, 0) = 0 AND coalesce(p.deposit, 0) = 0 AND coalesce(p.profit, 0) = 0
     AND NOT EXISTS (SELECT 1 FROM public.transactions t WHERE t.user_id = p.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.kyc_submissions k WHERE k.user_id = p.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id)
  ON CONFLICT DO NOTHING
  RETURNING user_id
), gone_history AS (
  DELETE FROM public.balance_history h USING moved m WHERE h.user_id = m.user_id RETURNING 1
)
DELETE FROM public.profiles p USING moved m WHERE p.user_id = m.user_id;
