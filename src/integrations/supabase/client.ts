import { createClient } from '@supabase/supabase-js'
import type { Database } from './types'
import { installPreviewGuard } from '@/lib/previewMode'

// ✅ Correct env variables for Vite
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
// Publishable key (safe in the browser). Older legacy values set on the host are ignored.
const SUPABASE_KEY =
  [import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY].find((k) => k?.startsWith("sb_publishable_")) ??
  "sb_publishable_FeyX-Kmtn_RfZY2KS0j7xw_nfGAdd2W"

// ✅ Create client
export const supabase = installPreviewGuard(createClient<Database>(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
    }
  }
))
