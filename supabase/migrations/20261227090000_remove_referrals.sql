-- Removes the referral feature (apply AFTER the app code that uses it is gone).
DROP TRIGGER IF EXISTS trg_set_referral_code ON public.profiles;
DROP TRIGGER IF EXISTS trg_protect_referral_columns ON public.profiles;
DROP FUNCTION IF EXISTS public.set_referral_code();
DROP FUNCTION IF EXISTS public.protect_referral_columns();
DROP FUNCTION IF EXISTS public.apply_referral(text);
DROP FUNCTION IF EXISTS public.my_referrals();
DROP INDEX IF EXISTS public.profiles_referral_code_key;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS referral_code;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS referred_by;
