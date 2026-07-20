import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "../../../../lib/supabase-session";
import { supabaseAdmin } from "../../../../lib/supabase";
import { encryptToken } from "../../../../lib/crypto";

export async function POST(req: NextRequest) {
  const ownerId = await requireUserId();
  if (!ownerId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { phone_number_id, access_token } = await req.json();
  if (!phone_number_id || !access_token) {
    return NextResponse.json({ error: "phone_number_id and access_token are both required" }, { status: 400 });
  }

  const db = supabaseAdmin();
  const { error } = await db.from("integrations").upsert(
    {
      owner_id: ownerId,
      provider: "whatsapp",
      status: "connected",
      encrypted_tokens: encryptToken(access_token),
      meta: { phone_number_id },
      connected_at: new Date().toISOString(),
    },
    { onConflict: "owner_id,provider" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
