import { supabaseAdmin } from "../supabase";
import { decryptToken } from "../crypto";

const GRAPH_VERSION = "v20.0";

async function getWhatsAppCreds(ownerId: string) {
  const db = supabaseAdmin();
  const { data } = await db.from("integrations").select("*").eq("owner_id", ownerId).eq("provider", "whatsapp").eq("status", "connected").single();
  if (!data?.encrypted_tokens) {
    throw new Error("WhatsApp isn't connected yet. Go to Settings → Integrations → WhatsApp and follow the setup steps.");
  }
  return { token: decryptToken(data.encrypted_tokens), phoneNumberId: data.meta?.phone_number_id as string };
}

async function findOrCreateConversation(db: ReturnType<typeof supabaseAdmin>, ownerId: string, customerId: string) {
  const { data: customer } = await db.from("customers").select("whatsapp_number").eq("id", customerId).eq("owner_id", ownerId).single();
  if (!customer?.whatsapp_number) throw new Error("This customer has no WhatsApp number on file.");
  let { data: convo } = await db.from("whatsapp_conversations").select("id").eq("owner_id", ownerId).eq("phone_number", customer.whatsapp_number).maybeSingle();
  if (!convo) {
    const { data: created } = await db.from("whatsapp_conversations").insert({
      owner_id: ownerId, phone_number: customer.whatsapp_number, customer_id: customerId, status: "open",
    }).select("id").single();
    convo = created;
  }
  return { conversationId: convo!.id, phone: customer.whatsapp_number };
}

export async function search_whatsapp_messages(ownerId: string, input: { query?: string; customer_id?: string }) {
  const db = supabaseAdmin();
  let q = db.from("whatsapp_messages").select("*, whatsapp_conversations!inner(owner_id, customer_id)").eq("whatsapp_conversations.owner_id", ownerId).order("created_at", { ascending: false }).limit(20);
  if (input.customer_id) q = q.eq("whatsapp_conversations.customer_id", input.customer_id);
  if (input.query) q = q.ilike("body", `%${input.query}%`);
  const { data, error } = await q;
  if (error) return { success: false, error: error.message };
  return { success: true, messages: data };
}

export async function draft_whatsapp_reply(ownerId: string, input: { customer_id: string; context?: string; style?: string }) {
  // The agent (Claude) composes the actual wording using its own reasoning and the
  // business_rules/company_settings context passed in the system prompt — this tool
  // just marks that a draft was requested so the assistant knows it must produce
  // text in its own response rather than call a sub-model. See SYSTEM_PROMPT in
  // app/api/agent/route.ts.
  return { success: true, note: "Compose the reply directly in your response; this tool call is a no-op placeholder for the draft step." };
}

export async function send_whatsapp_message(ownerId: string, input: { customer_id: string; body: string }) {
  const db = supabaseAdmin();
  const { token, phoneNumberId } = await getWhatsAppCreds(ownerId);
  const { conversationId, phone } = await findOrCreateConversation(db, ownerId, input.customer_id);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: phone.replace(/[^\d]/g, ""), type: "text", text: { body: input.body } }),
  });
  const result = await res.json();
  if (!res.ok) return { success: false, error: result?.error?.message || "WhatsApp send failed" };

  await db.from("whatsapp_messages").insert({
    conversation_id: conversationId, direction: "outbound", wa_message_id: result.messages?.[0]?.id, body: input.body, status: "sent", ai_generated: true,
  });
  return { success: true, wa_message_id: result.messages?.[0]?.id };
}

export async function send_whatsapp_document(ownerId: string, input: { customer_id: string; document_url: string; caption?: string }) {
  const db = supabaseAdmin();
  const { token, phoneNumberId } = await getWhatsAppCreds(ownerId);
  const { conversationId, phone } = await findOrCreateConversation(db, ownerId, input.customer_id);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: phone.replace(/[^\d]/g, ""), type: "document", document: { link: input.document_url, caption: input.caption } }),
  });
  const result = await res.json();
  if (!res.ok) return { success: false, error: result?.error?.message || "WhatsApp document send failed" };

  await db.from("whatsapp_messages").insert({
    conversation_id: conversationId, direction: "outbound", wa_message_id: result.messages?.[0]?.id, body: input.caption ?? "[document]", status: "sent", ai_generated: true,
  });
  return { success: true, wa_message_id: result.messages?.[0]?.id };
}

export async function send_invoice_whatsapp(ownerId: string, input: { invoice_id: string }) {
  const db = supabaseAdmin();
  const { data: invoice } = await db.from("invoices").select("customer_id, pdf_url, invoice_number").eq("id", input.invoice_id).eq("owner_id", ownerId).single();
  if (!invoice) return { success: false, error: "Invoice not found" };
  if (!invoice.pdf_url) return { success: false, error: "Generate the invoice PDF first (generate_invoice_pdf)." };
  return send_whatsapp_document(ownerId, { customer_id: invoice.customer_id, document_url: invoice.pdf_url, caption: `Invoice ${invoice.invoice_number}` });
}
