import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireUserId } from "../../../../lib/supabase-session";
import { supabaseAdmin } from "../../../../lib/supabase";

function hashPin(pin: string, salt: string) {
  return crypto.scryptSync(pin, salt, 64).toString("hex");
}

export async function POST(req: NextRequest) {
  const ownerId = await requireUserId();
  if (!ownerId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { pin } = await req.json();
  if (!pin || pin.length < 4) return NextResponse.json({ error: "PIN must be at least 4 digits" }, { status: 400 });

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPin(pin, salt);

  const db = supabaseAdmin();
  await db.from("company_settings").upsert({ owner_id: ownerId, pin_hash: `${salt}:${hash}` }, { onConflict: "owner_id" });
  return NextResponse.json({ success: true });
}
