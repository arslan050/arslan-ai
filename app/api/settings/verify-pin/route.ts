import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireUserId } from "../../../../lib/supabase-session";
import { supabaseAdmin } from "../../../../lib/supabase";

export async function POST(req: NextRequest) {
  const ownerId = await requireUserId();
  if (!ownerId) return NextResponse.json({ ok: false }, { status: 401 });

  const { pin } = await req.json();
  const db = supabaseAdmin();
  const { data } = await db.from("company_settings").select("pin_hash").eq("owner_id", ownerId).single();

  if (!data?.pin_hash) return NextResponse.json({ ok: true }); // no PIN set — nothing to check
  const [salt, hash] = data.pin_hash.split(":");
  const attempt = crypto.scryptSync(pin || "", salt, 64).toString("hex");

  const ok = attempt.length === hash.length && crypto.timingSafeEqual(Buffer.from(attempt), Buffer.from(hash));
  return NextResponse.json({ ok });
}
