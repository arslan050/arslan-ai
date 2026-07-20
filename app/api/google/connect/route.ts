import { NextResponse } from "next/server";
import { google } from "googleapis";
import { requireUserId } from "../../../../lib/supabase-session";

const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.readonly",
];

export async function GET() {
  const ownerId = await requireUserId();
  if (!ownerId) return NextResponse.redirect(new URL("/login", process.env.APP_URL));

  const oauth2 = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);
  const url = oauth2.generateAuthUrl({
    access_type: "offline",   // required to get a refresh_token
    prompt: "consent",        // forces refresh_token on every connect, not just the first time
    scope: SCOPES,
    state: ownerId,           // read back in the callback to know who this is for
  });
  return NextResponse.redirect(url);
}
