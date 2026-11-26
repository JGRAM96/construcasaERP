import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente Supabase en el navegador vía @supabase/ssr.
 * Persiste la sesión en cookies (compatible con middleware / getUser en edge).
 * No uses @supabase/supabase-js createClient + localStorage aquí.
 */
export function createClient(): SupabaseClient {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ) as SupabaseClient;
}
