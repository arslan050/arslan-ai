import { google } from "googleapis";
import { supabaseAdmin } from "../supabase";
import { decryptToken } from "../crypto";

async function getGmailClient(ownerId: string) {
  const db = supabaseAdmin();
  const { data } = await db.from("integrations").select("*").eq("owner_id", ownerId).eq("provider", "google").eq("status", "connected").single();
  if (!data?.encrypted_tokens) {
    throw new Error("Gmail isn't connected yet. Go to Settings → Integrations → Google and sign in.");
  }
  const oauth2 = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);
  oauth2.setCredentials({ refresh_token: decryptToken(data.encrypted_tokens) });
  return google.gmail({ version: "v1", auth: oauth2 });
}

export async function search_gmail(ownerId: string, input: { query: string }) {
  try {
    const gmail = await getGmailClient(ownerId);
    const res = await gmail.users.messages.list({ userId: "me", q: input.query, maxResults: 15 });
    return { success: true, messages: res.data.messages ?? [] };
  } catch (e: any) { return { success: false, error: e.message }; }
}

export async function read_email_thread(ownerId: string, input: { thread_id: string }) {
  try {
    const gmail = await getGmailClient(ownerId);
    const res = await gmail.users.threads.get({ userId: "me", id: input.thread_id, format: "full" });
    return { success: true, thread: res.data };
  } catch (e: any) { return { success: false, error: e.message }; }
}

export async function draft_email(ownerId: string, input: { to: string; subject: string; body: string }) {
  // Drafting is pure text composition by Claude — nothing to call externally.
  return { success: true, draft: { to: input.to, subject: input.subject, body: input.body } };
}

function buildRaw(to: string, subject: string, body: string) {
  const headers = [`To: ${to}`, `Subject: ${subject}`, "Content-Type: text/plain; charset=utf-8"].join("\r\n");
  return Buffer.from(`${headers}\r\n\r\n${body}`).toString("base64url");
}

export async function send_email(ownerId: string, input: { to: string; subject: string; body: string; attachment_url?: string }) {
  try {
    const gmail = await getGmailClient(ownerId);
    const res = await gmail.users.messages.send({ userId: "me", requestBody: { raw: buildRaw(input.to, input.subject, input.body) } });
    return { success: true, message_id: res.data.id };
  } catch (e: any) { return { success: false, error: e.message }; }
}

export async function reply_to_email(ownerId: string, input: { thread_id: string; body: string }) {
  try {
    const gmail = await getGmailClient(ownerId);
    const thread = await gmail.users.threads.get({ userId: "me", id: input.thread_id, format: "metadata" });
    const lastMsg = thread.data.messages?.[thread.data.messages.length - 1];
    const subjectHeader = lastMsg?.payload?.headers?.find((h) => h.name === "Subject")?.value ?? "";
    const fromHeader = lastMsg?.payload?.headers?.find((h) => h.name === "From")?.value ?? "";
    const res = await gmail.users.messages.send({
      userId: "me",
      requestBody: { raw: buildRaw(fromHeader, subjectHeader.startsWith("Re:") ? subjectHeader : `Re: ${subjectHeader}`, input.body), threadId: input.thread_id },
    });
    return { success: true, message_id: res.data.id };
  } catch (e: any) { return { success: false, error: e.message }; }
}

export async function send_invoice_email(ownerId: string, input: { invoice_id: string }) {
  const db = supabaseAdmin();
  const { data: invoice } = await db.from("invoices").select("*, customers(email, name)").eq("id", input.invoice_id).eq("owner_id", ownerId).single();
  if (!invoice) return { success: false, error: "Invoice not found" };
  if (!invoice.pdf_url) return { success: false, error: "Generate the invoice PDF first (generate_invoice_pdf)." };
  if (!invoice.customers?.email) return { success: false, error: "This customer has no email on file." };
  return send_email(ownerId, {
    to: invoice.customers.email,
    subject: `Invoice ${invoice.invoice_number}`,
    body: `Dear ${invoice.customers.name},\n\nPlease find your invoice here: ${invoice.pdf_url}\n\nTotal: ${invoice.currency} ${invoice.total}\n\nThank you.`,
  });
}
