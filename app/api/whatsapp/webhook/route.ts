import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "../../../../lib/supabase";

// Meta calls this once when you register the webhook URL, to prove you control it.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

function verifySignature(rawBody: string, signatureHeader: string | null) {
  if (!signatureHeader || !process.env.WHATSAPP_APP_SECRET) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", process.env.WHATSAPP_APP_SECRET).update(rawBody).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader));
  } catch {
    return false;
  }
}

// This is a single-tenant scaffold: it assumes one connected WhatsApp number
// belongs to one owner. Look that owner up from `integrations` by phone_number_id
// instead of hardcoding, once you have more than one account using this app.
async function resolveOwnerId(phoneNumberId: string): Promise<string | null> {
  const db = supabaseAdmin();
  const { data } = await db.from("integrations").select("owner_id").eq("provider", "whatsapp").contains("meta", { phone_number_id: phoneNumberId }).single();
  return data?.owner_id ?? null;
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");
  if (!verifySignature(rawBody, signature)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const body = JSON.parse(rawBody);
  const db = supabaseAdmin();

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      const ownerId = phoneNumberId ? await resolveOwnerId(phoneNumberId) : null;
      if (!ownerId) continue;

      // incoming messages
      for (const msg of value?.messages || []) {
        const from = msg.from;
        let { data: convo } = await db.from("whatsapp_conversations").select("id").eq("owner_id", ownerId).eq("phone_number", from).single();
        if (!convo) {
          const { data: customer } = await db.from("customers").select("id").eq("owner_id", ownerId).eq("whatsapp_number", from).single();
          const { data: created } = await db.from("whatsapp_conversations").insert({
            owner_id: ownerId, phone_number: from, customer_id: customer?.id ?? null, status: "waiting_reply",
          }).select("id").single();
          convo = created;
        }
        await db.from("whatsapp_messages").insert({
          conversation_id: convo!.id, direction: "inbound", wa_message_id: msg.id,
          body: msg.text?.body ?? "[non-text message]", status: "received",
        });
        await db.from("whatsapp_conversations").update({ status: "waiting_reply", last_message_at: new Date().toISOString() }).eq("id", convo!.id);
      }

      // delivery/read status updates for messages we sent
      for (const status of value?.statuses || []) {
        await db.from("whatsapp_messages").update({ status: status.status }).eq("wa_message_id", status.id);
      }
    }
  }

  return NextResponse.json({ received: true });
}
