// Every tool the agent can call. `level` is enforced server-side in
// app/api/agent/route.ts — Claude's own judgement is never the source of
// truth for whether an action needs approval.
//
// level 1 = executes immediately (read-only / draft-only)
// level 2 = executes only after the user confirms in the UI
// level 3 = executes only after the user types a confirmation phrase

export type ToolLevel = 1 | 2 | 3;

export interface ToolDef {
  name: string;
  level: ToolLevel;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
}

export const TOOLS: ToolDef[] = [
  // ---------- customers (level 1 reads/drafts, level 2/3 writes) ----------
  {
    name: "search_customer",
    level: 1,
    description: "Search customers by name, company, phone, or email.",
    input_schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  },
  {
    name: "get_customer_history",
    level: 1,
    description: "Get a customer's full timeline: orders, invoices, payments, messages.",
    input_schema: { type: "object", properties: { customer_id: { type: "string" } }, required: ["customer_id"] },
  },
  {
    name: "create_customer",
    level: 1,
    description: "Create a new customer record.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" }, company_name: { type: "string" }, whatsapp_number: { type: "string" },
        email: { type: "string" }, country: { type: "string" }, currency: { type: "string" },
        preferred_language: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "update_customer",
    level: 2,
    description: "Update an existing customer's details.",
    input_schema: { type: "object", properties: { customer_id: { type: "string" }, patch: { type: "object" } }, required: ["customer_id", "patch"] },
  },

  // ---------- WhatsApp ----------
  {
    name: "search_whatsapp_messages",
    level: 1,
    description: "Search stored WhatsApp conversations/messages.",
    input_schema: { type: "object", properties: { query: { type: "string" }, customer_id: { type: "string" } } },
  },
  {
    name: "draft_whatsapp_reply",
    level: 1,
    description: "Draft (but do not send) a WhatsApp reply for a conversation.",
    input_schema: { type: "object", properties: { conversation_id: { type: "string" }, style: { type: "string" } }, required: ["conversation_id"] },
  },
  {
    name: "send_whatsapp_message",
    level: 2,
    description: "Send a WhatsApp text message to a customer. Requires user confirmation.",
    input_schema: { type: "object", properties: { conversation_id: { type: "string" }, body: { type: "string" } }, required: ["conversation_id", "body"] },
  },
  {
    name: "send_whatsapp_document",
    level: 2,
    description: "Send a document (e.g. invoice PDF) via WhatsApp. Requires user confirmation.",
    input_schema: { type: "object", properties: { conversation_id: { type: "string" }, document_url: { type: "string" }, caption: { type: "string" } }, required: ["conversation_id", "document_url"] },
  },

  // ---------- invoices ----------
  {
    name: "create_invoice",
    level: 1,
    description: "Create a DRAFT invoice (not sent). Resolves customer, calculates totals.",
    input_schema: {
      type: "object",
      properties: {
        customer_id: { type: "string" },
        currency: { type: "string" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              description: { type: "string" }, quantity: { type: "number" },
              unit_price: { type: "number" }, unit: { type: "string" },
            },
            required: ["description", "quantity", "unit_price"],
          },
        },
        shipping: { type: "number" }, tax: { type: "number" }, discount: { type: "number" },
        payment_terms: { type: "string" }, notes: { type: "string" },
      },
      required: ["customer_id", "items"],
    },
  },
  {
    name: "generate_invoice_pdf",
    level: 1,
    description: "Generate a PDF for an existing invoice and store it.",
    input_schema: { type: "object", properties: { invoice_id: { type: "string" } }, required: ["invoice_id"] },
  },
  {
    name: "send_invoice_email",
    level: 2,
    description: "Email an invoice PDF to its customer. Requires user confirmation.",
    input_schema: { type: "object", properties: { invoice_id: { type: "string" }, message: { type: "string" } }, required: ["invoice_id"] },
  },
  {
    name: "send_invoice_whatsapp",
    level: 2,
    description: "Send an invoice PDF to a customer via WhatsApp. Requires user confirmation.",
    input_schema: { type: "object", properties: { invoice_id: { type: "string" } }, required: ["invoice_id"] },
  },
  {
    name: "list_invoices",
    level: 1,
    description: "List invoices, optionally filtered by status.",
    input_schema: { type: "object", properties: { status: { type: "string" } } },
  },
  {
    name: "record_payment",
    level: 2,
    description: "Record a payment against an invoice. Requires user confirmation.",
    input_schema: { type: "object", properties: { invoice_id: { type: "string" }, amount: { type: "number" }, method: { type: "string" } }, required: ["invoice_id", "amount"] },
  },

  // ---------- email ----------
  {
    name: "search_gmail",
    level: 1,
    description: "Search the connected Gmail account.",
    input_schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  },
  {
    name: "read_email_thread",
    level: 1,
    description: "Read a Gmail thread by id.",
    input_schema: { type: "object", properties: { thread_id: { type: "string" } }, required: ["thread_id"] },
  },
  {
    name: "draft_email",
    level: 1,
    description: "Draft (but do not send) an email.",
    input_schema: { type: "object", properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } }, required: ["to", "subject", "body"] },
  },
  {
    name: "send_email",
    level: 2,
    description: "Send a new email. Requires user confirmation.",
    input_schema: { type: "object", properties: { to: { type: "string" }, cc: { type: "string" }, subject: { type: "string" }, body: { type: "string" }, attachment_url: { type: "string" } }, required: ["to", "subject", "body"] },
  },
  {
    name: "reply_to_email",
    level: 2,
    description: "Reply within an existing Gmail thread. Requires user confirmation.",
    input_schema: { type: "object", properties: { thread_id: { type: "string" }, body: { type: "string" } }, required: ["thread_id", "body"] },
  },

  // ---------- sheets ----------
  {
    name: "read_sheet",
    level: 1,
    description: "Read a range from a connected Google Sheet.",
    input_schema: { type: "object", properties: { spreadsheet_id: { type: "string" }, range: { type: "string" } }, required: ["spreadsheet_id", "range"] },
  },
  {
    name: "append_sheet_row",
    level: 2,
    description: "Append a row to a Google Sheet. Requires user confirmation.",
    input_schema: { type: "object", properties: { spreadsheet_id: { type: "string" }, sheet_name: { type: "string" }, values: { type: "array", items: { type: "string" } } }, required: ["spreadsheet_id", "sheet_name", "values"] },
  },
  {
    name: "update_sheet_cells",
    level: 2,
    description: "Update specific cells in a Google Sheet. Requires user confirmation, shows old vs new value.",
    input_schema: { type: "object", properties: { spreadsheet_id: { type: "string" }, range: { type: "string" }, values: { type: "array" } }, required: ["spreadsheet_id", "range", "values"] },
  },

  // ---------- tasks ----------
  {
    name: "create_task",
    level: 1,
    description: "Create a task, reminder, or follow-up.",
    input_schema: { type: "object", properties: { title: { type: "string" }, due_date: { type: "string" }, priority: { type: "string" }, related_customer_id: { type: "string" }, recurrence: { type: "string" } }, required: ["title"] },
  },
  {
    name: "complete_task",
    level: 1,
    description: "Mark a task as complete.",
    input_schema: { type: "object", properties: { task_id: { type: "string" } }, required: ["task_id"] },
  },
  {
    name: "schedule_follow_up",
    level: 2,
    description: "Schedule an automatic follow-up for a customer. Requires user confirmation.",
    input_schema: { type: "object", properties: { customer_id: { type: "string" }, due_date: { type: "string" }, note: { type: "string" } }, required: ["customer_id", "due_date"] },
  },

  // ---------- reports ----------
  {
    name: "get_daily_summary",
    level: 1,
    description: "Get today's briefing: unread messages, invoices due, follow-ups, tasks.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_sales_report",
    level: 1,
    description: "Get sales/outstanding-balance totals for a date range.",
    input_schema: { type: "object", properties: { start_date: { type: "string" }, end_date: { type: "string" } } },
  },
];

export function toolLevel(name: string): ToolLevel {
  return TOOLS.find((t) => t.name === name)?.level ?? 3; // unknown tools default to strictest
}

// Claude API wants tools without the `level` field.
export function toolsForClaude() {
  return TOOLS.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
}
