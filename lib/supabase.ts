import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Server-side client using the service role key.
// NEVER import this file into anything that ships to the browser —
// it bypasses Row Level Security, which is why it must stay server-only.
let _admin: SupabaseClient | null = null;
export function supabaseAdmin(): SupabaseClient {
  if (!_admin) {
    _admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );
  }
  return _admin;
}

// Browser client — safe to import in client components.
// Relies on RLS policies (see schema.sql) to scope every query to the signed-in user.
export function supabaseBrowser(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
