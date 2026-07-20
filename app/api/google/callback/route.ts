import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import { supabaseAdmin } from "../../../../lib/supabase";
import { encryptToken } from "../../../../lib/crypto";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const ownerId = searchParams.get("state"); // set in /api/google/connect
  const appUrl = process.env.APP_URL || req.nextUrl.origin;

  if (!code || !ownerId) {
    return NextResponse.redirect(new URL("/settings?google=error", appUrl));
  }

  const oauth2 = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);
  const { tokens } = await oauth2.getToken(code);

  if (!tokens.refresh_token) {
    // Happens if the user has connected before and Google didn't re-issue a refresh
    // token — revoke access in their Google account security settings and retry.
    return NextResponse.redirect(new URL("/settings?google=no_refresh_token", appUrl));
  }

  const db = supabaseAdmin();
  await db.from("integrations").upsert(
    {
      owner_id: ownerId,
      provider: "google",
      status: "connected",
      encrypted_tokens: encryptToken(tokens.refresh_token),
      connected_at: new Date().toISOString(),
    },
    { onConflict: "owner_id,provider" }
  );

  return NextResponse.redirect(new URL("/settings?google=connected", appUrl));
}
