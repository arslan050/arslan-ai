# Arslan AI Personal Assistant — Phase 1 Plan

## 1. Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Android phone (Chrome) — installed PWA                  │
│  Next.js frontend (React) — Assistant / WhatsApp /        │
│  Customers / Invoices / Email / Sheets / Tasks / Reports   │
└───────────────────────────┬───────────────────────────────┘
                             │ HTTPS
┌───────────────────────────▼───────────────────────────────┐
│  Next.js server (API routes / server actions)              │
│  ├─ /api/agent         → Claude tool-use loop               │
│  ├─ /api/whatsapp/webhook → Meta WhatsApp Cloud API webhook │
│  ├─ /api/gmail/*       → Gmail API (OAuth token per user)   │
│  ├─ /api/sheets/*      → Google Sheets API                  │
│  ├─ /api/invoices/*    → invoice CRUD + PDF generation      │
│  └─ /api/jobs/*        → cron-triggered reminders/briefing  │
└───────────────────────────┬───────────────────────────────┘
                             │
        ┌────────────────────┼─────────────────────┐
        ▼                    ▼                      ▼
   Supabase Postgres    Anthropic API          Google APIs +
   (data + auth +       (Claude, tool use)     Meta WhatsApp
    file storage)                              Cloud API
```

Frontend: Next.js 14 (App Router), Tailwind, installable PWA (manifest + service worker).
Backend: Next.js API routes (Node/TypeScript) — no separate server needed; Supabase handles Postgres, auth, storage, and can run scheduled jobs via `pg_cron` or an external scheduler (e.g. a hosted cron hitting `/api/jobs/daily-briefing`).
AI: Claude API called server-side only (key never reaches the browser). Tool-use loop: Claude requests a tool → server executes it against Supabase/Gmail/Sheets/WhatsApp → result returned to Claude → Claude continues until it has a final answer or needs approval.

## 2. Database schema (see `schema.sql`)

Tables: `users`, `company_settings`, `customers`, `products`, `invoices`, `invoice_items`, `payments`, `whatsapp_messages`, `whatsapp_conversations`, `emails`, `tasks`, `reminders`, `business_rules`, `memory_facts`, `audit_log`, `approval_requests`, `sheet_sync_log`.

Every row that matters for compliance/trust carries `created_by`, `created_at`, and — for anything Level 2/3 — an `approval_requests` row linking back to it.

## 3. Claude tool list (see `tools.ts` for full JSON schemas)

Grouped by permission level:

**Level 1 — no approval (read/draft only)**
`search_customer`, `get_customer_history`, `search_whatsapp_messages`, `draft_whatsapp_reply`, `search_gmail`, `read_email_thread`, `draft_email`, `read_sheet`, `create_task`, `create_invoice` (draft status only), `get_sales_report`, `get_daily_summary`

**Level 2 — confirm before executing**
`send_whatsapp_message`, `send_whatsapp_document`, `send_email`, `reply_to_email`, `send_invoice_email`, `send_invoice_whatsapp`, `update_customer`, `append_sheet_row`, `update_sheet_cells`, `record_payment`, `schedule_follow_up`

**Level 3 — strong confirmation (typed acknowledgement)**
`delete_customer`/`delete_invoice`, bulk WhatsApp send, `issue_refund`, changing bank details, changing an invoice total post-approval

The agent route enforces this server-side — Claude cannot bypass it by "deciding" an action is safe; the tool handler itself checks the action's declared level and returns a `pending_approval` result instead of executing for Level 2/3 until the frontend posts back a signed approval.

## 4. Screen map

1. **Assistant** — chat + big mic button, this is the primary interface
2. **WhatsApp** — inbox (unread / awaiting reply / AI draft ready / follow-up due), conversation view
3. **Customers** — CRM list, customer detail/timeline
4. **Invoices** — list by status, invoice editor/preview, PDF
5. **Email** — Gmail-connected inbox view, thread view, compose
6. **Sheets** — connected spreadsheets, table view
7. **Tasks** — list/board, reminders
8. **Reports** — daily briefing, sales report
9. **Settings** — company info, integrations (connect/disconnect), business rules, approval rules, memory screen, PIN/biometric

## 5. Integration flows

**WhatsApp:** Meta webhook → verify signature → store message → match customer by phone → Claude drafts reply (Level 1) → shown in WhatsApp tab → user approves/edits → `send_whatsapp_message` (Level 2) → delivery-status webhook updates message state.

**Gmail:** Google OAuth (per-user refresh token encrypted at rest in Supabase) → `search_gmail`/`read_email_thread` read-only by default → `send_email`/`reply_to_email` require confirmation screen showing recipient/subject/body/attachments.

**Sheets:** Same OAuth grant (can request Gmail + Sheets + Drive scopes together in one consent screen) → reads are Level 1 → writes show old/new value diff and require confirmation, logged to `sheet_sync_log` for undo.

**Invoices:** voice/text → Claude resolves customer + line items → draft invoice (Level 1, no approval needed to create a draft) → user reviews/edits in Invoice editor → PDF generated server-side → sending it (email/WhatsApp) is Level 2.

## 6. Security plan

- Anthropic key, Meta token, Google client secret, Supabase service key: server-side environment variables only, never sent to the client.
- Meta webhook requests verified via `X-Hub-Signature-256` against the app secret.
- Google tokens encrypted at rest (Supabase column-level encryption or `pgcrypto`).
- Supabase Row Level Security: every table scoped to `auth.uid()`, so even a leaked anon key can't read another user's data.
- PIN lock stored as a salted hash, checked client-side only for UX gating; real authorization is still the Supabase session.
- Every Level 2/3 tool call writes to `audit_log` before and after execution, including who approved it.

## 7. Build plan (phases, matching your original brief)

1. **Phase 1 (this document)** — architecture, schema, tools, approval matrix, screens, integration flows, security plan.
2. **Phase 2** — auth, app shell, PWA install, Customer CRM, Invoice system (create/edit/PDF, no sending yet).
3. **Phase 3** — Google OAuth, Gmail read/search/send, Sheets read/write, Drive storage for PDFs.
4. **Phase 4** — Meta WhatsApp Cloud API webhook, inbox, send/receive, delivery status.
5. **Phase 5** — Claude agent route wired to all tools, approval workflow, business rules, memory screen.
6. **Phase 6** — voice commands (Web Speech API + Claude parsing), text-to-speech, reminders, daily briefing.
7. **Phase 7** — testing, security review, deployment, docs, Android install walkthrough.

I'm starting Phase 2 now. Phases 3–4 need your own Google/Meta developer accounts before they can be tested end-to-end (I'll tell you exactly what to create and where each credential goes) — the code for them can still be written ahead of that.
