import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Session-aware server client — use this (not supabaseAdmin) anywhere you need
// to know WHO is asking. It reads the signed Supabase auth cookie, so a user
// can only ever act as themselves; there is no way to pass a different
// ownerId in a request body and have it accepted.
export async function supabaseSession() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(list) {
          try { list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
          catch { /* ignore when called somewhere without cookie write access */ }
        },
      },
    }
  );
}

// Returns the signed-in user's id, or null. Use this at the top of every
// API route and server page that touches user data.
export async function requireUserId(): Promise<string | null> {
  const db = await supabaseSession();
  const { data } = await db.auth.getUser();
  return data.user?.id ?? null;
}
