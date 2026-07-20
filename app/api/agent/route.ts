import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { toolsForClaude, toolLevel } from "../../../lib/tools";
import { supabaseAdmin } from "../../../lib/supabase";
import { requireUserId } from "../../../lib/supabase-session";
import * as customerTools from "../../../lib/tool-handlers/customers";
import * as invoiceTools from "../../../lib/tool-handlers/invoices";
import * as taskTools from "../../../lib/tool-handlers/tasks";
import * as whatsappTools from "../../../lib/tool-handlers/whatsapp";
import * as gmailTools from "../../../lib/tool-handlers/gmail";
import * as sheetsTools from "../../../lib/tool-handlers/sheets";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

const HANDLERS: Record<string, (ownerId: string, input: any) => Promise<any>> = {
  search_customer: customerTools.search_customer,
  get_customer_history: customerTools.get_customer_history,
  create_customer: customerTools.create_customer,
  update_customer: customerTools.update_customer,
  create_invoice: invoiceTools.create_invoice,
  list_invoices: invoiceTools.list_invoices,
  record_payment: invoiceTools.record_payment,
  generate_invoice_pdf: invoiceTools.generate_invoice_pdf,
  create_task: taskTools.create_task,
  complete_task: taskTools.complete_task,
  schedule_follow_up: taskTools.schedule_follow_up,
  get_daily_summary: taskTools.get_daily_summary,
  get_sales_report: taskTools.get_sales_report,
  // Each of these calls the real WhatsApp Cloud API / Gmail API / Sheets API —
  // they fail with a clear "isn't connected yet" message (not a false success)
  // until you complete Settings → Integrations for that provider.
  search_whatsapp_messages: whatsappTools.search_whatsapp_messages,
  draft_whatsapp_reply: whatsappTools.draft_whatsapp_reply,
  send_whatsapp_message: whatsappTools.send_whatsapp_message,
  send_whatsapp_document: whatsappTools.send_whatsapp_document,
  send_invoice_whatsapp: whatsappTools.send_invoice_whatsapp,
  search_gmail: gmailTools.search_gmail,
  read_email_thread: gmailTools.read_email_thread,
  draft_email: gmailTools.draft_email,
  send_email: gmailTools.send_email,
  reply_to_email: gmailTools.reply_to_email,
  send_invoice_email: gmailTools.send_invoice_email,
  read_sheet: sheetsTools.read_sheet,
  append_sheet_row: sheetsTools.append_sheet_row,
  update_sheet_cells: sheetsTools.update_sheet_cells,
};

const SYSTEM_PROMPT = `You are Arslan, a personal business assistant. You help with WhatsApp customer replies, invoices, email, Google Sheets, and tasks.
Rules:
- Never claim an action succeeded unless the tool result says success: true.
- For any tool that requires confirmation, the system will pause and ask the user — just call the tool normally, do not ask permission yourself first.
- If required information is missing (e.g. which customer, what items, what price), ask ONE short clarifying question instead of guessing.
- Keep replies concise. Match the user's language (English, Urdu, or Roman Urdu).
- Never invent customer data, prices, or shipment dates that aren't in the records.`;

export async function POST(req: NextRequest) {
  const ownerId = await requireUserId();
  if (!ownerId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { messages, approvedToolUseId } = await req.json();

  const db = supabaseAdmin();
  let convo = [...messages];

  for (let turn = 0; turn < 8; turn++) {
    const res = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1500,
      system: SYSTEM_PROMPT,
      tools: toolsForClaude(),
      messages: convo,
    });

    const toolUses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) {
      const text = res.content.filter((b) => b.type === "text").map((b: any) => b.text).join("\n");
      return NextResponse.json({ done: true, reply: text, messages: [...convo, { role: "assistant", content: res.content }] });
    }

    convo.push({ role: "assistant", content: res.content });
    const toolResults = [];

    for (const use of toolUses) {
      const level = toolLevel(use.name);

      if (level >= 2 && use.id !== approvedToolUseId) {
        // Pause here — the frontend must show a confirmation card and re-call
        // this route with approvedToolUseId set once the user confirms.
        await db.from("approval_requests").insert({
          owner_id: ownerId, tool_name: use.name, permission_level: level, payload: use.input, status: "pending",
        });
        return NextResponse.json({
          done: false, needs_approval: true, tool_use_id: use.id, tool_name: use.name, level, input: use.input,
          messages: convo,
        });
      }

      const handler = HANDLERS[use.name];
      const result = handler ? await handler(ownerId, use.input as any) : { success: false, error: `Unknown tool: ${use.name}` };

      await db.from("audit_log").insert({
        owner_id: ownerId, actor: "ai", tool_name: use.name,
        action_summary: `${use.name}(${JSON.stringify(use.input).slice(0, 200)})`,
        success: !!result.success, details: result,
      });

      toolResults.push({ type: "tool_result" as const, tool_use_id: use.id, content: JSON.stringify(result) });
    }

    convo.push({ role: "user", content: toolResults });
  }

  return NextResponse.json({ done: true, reply: "I wasn't able to finish that in one go — could you rephrase or break it into smaller steps?", messages: convo });
}
