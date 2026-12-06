import { createClient } from "@supabase/supabase-js";

// Publishable key is intentionally public. All access is enforced by Postgres RLS.
const url = import.meta.env.VITE_SUPABASE_URL || "https://rdoclazepilepnobspgx.supabase.co";
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_FjzFT3RQF-SPVMe59Y1mvA_XBNo7pzH";
export const supabase = createClient(url, publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
