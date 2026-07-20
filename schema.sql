-- Arslan AI Personal Assistant — database schema (Supabase / Postgres)
-- Run this in Supabase SQL editor after creating your project.

create extension if not exists pgcrypto;

-- ---------- accounts & settings ----------
create table company_settings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  company_name text,
  legal_name text,
  address text,
  phone text,
  email text,
  tax_number text,
  bank_details jsonb, -- encrypted at the app layer before insert
  logo_url text,
  default_currency text default 'USD',
  reply_style text default 'polite_professional',
  languages text[] default array['en'],
  pin_hash text, -- "salt:hash" from scrypt, see app/api/settings/pin/route.ts
  unique (owner_id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table integrations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google','whatsapp')),
  status text not null default 'disconnected' check (status in ('disconnected','connected','error')),
  encrypted_tokens text, -- refresh/access tokens, encrypted app-side
  meta jsonb,            -- e.g. WhatsApp phone_number_id, waba_id
  connected_at timestamptz,
  created_at timestamptz default now(),
  unique (owner_id, provider)
);

-- ---------- CRM ----------
create table customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  company_name text,
  whatsapp_number text,
  email text,
  country text,
  address text,
  currency text default 'USD',
  preferred_language text default 'en',
  customer_type text,
  tags text[],
  notes text,
  outstanding_balance numeric default 0,
  follow_up_date date,
  assigned_staff text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index on customers (owner_id);
create index on customers (whatsapp_number);
create index on customers (email);

create table products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  sku text,
  name text not null,
  description text,
  unit text,
  default_price numeric,
  created_at timestamptz default now()
);

-- ---------- invoices ----------
create table invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references customers(id),
  invoice_number text not null,
  status text not null default 'draft'
    check (status in ('draft','awaiting_approval','sent','viewed','partially_paid','paid','overdue','cancelled')),
  currency text default 'USD',
  billing_address text,
  shipping_address text,
  subtotal numeric default 0,
  discount numeric default 0,
  tax numeric default 0,
  shipping numeric default 0,
  other_charges numeric default 0,
  total numeric default 0,
  amount_paid numeric default 0,
  payment_terms text,
  notes text,
  pdf_url text,
  invoice_date date default current_date,
  due_date date,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (owner_id, invoice_number)
);
create index on invoices (owner_id);
create index on invoices (customer_id);

create table invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  description text not null,
  sku text,
  quantity numeric not null,
  unit text,
  unit_price numeric not null,
  discount numeric default 0,
  line_total numeric not null
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  amount numeric not null,
  method text,
  paid_at timestamptz default now(),
  notes text
);

-- ---------- WhatsApp ----------
create table whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references customers(id),
  phone_number text not null,
  status text default 'open' check (status in ('open','waiting_reply','ai_draft_ready','follow_up_due','closed')),
  last_message_at timestamptz,
  created_at timestamptz default now()
);

create table whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references whatsapp_conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound','outbound')),
  wa_message_id text,
  body text,
  media_url text,
  status text default 'received' check (status in ('received','draft','pending_approval','sent','delivered','read','failed')),
  ai_generated boolean default false,
  approved_by uuid references auth.users(id),
  created_at timestamptz default now()
);
create index on whatsapp_messages (conversation_id);

-- ---------- email ----------
create table emails (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references customers(id),
  gmail_thread_id text,
  gmail_message_id text,
  direction text check (direction in ('inbound','outbound')),
  subject text,
  snippet text,
  body text,
  status text default 'received' check (status in ('received','draft','pending_approval','sent')),
  created_at timestamptz default now()
);

-- ---------- sheets ----------
create table sheet_sync_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  spreadsheet_id text not null,
  sheet_name text,
  range text,
  old_value jsonb,
  new_value jsonb,
  action text check (action in ('append','update')),
  created_at timestamptz default now()
);

-- ---------- tasks & reminders ----------
create table tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  related_customer_id uuid references customers(id),
  related_invoice_id uuid references invoices(id),
  due_date timestamptz,
  priority text default 'normal' check (priority in ('low','normal','high')),
  recurrence text, -- rrule string, null = one-time
  completed boolean default false,
  created_at timestamptz default now()
);

-- ---------- business rules & memory ----------
create table business_rules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  rule_text text not null,
  active boolean default true,
  created_at timestamptz default now()
);

create table memory_facts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  category text,
  fact text not null,
  permanence text default 'permanent' check (permanence in ('permanent','temporary')),
  approved boolean default false,
  created_at timestamptz default now()
);

-- ---------- approvals & audit ----------
create table approval_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null,
  permission_level int not null check (permission_level in (2,3)),
  payload jsonb not null,
  status text default 'pending' check (status in ('pending','approved','edited','rejected')),
  resolved_at timestamptz,
  created_at timestamptz default now()
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  actor text not null, -- 'ai' | 'user'
  tool_name text,
  action_summary text not null,
  success boolean not null,
  details jsonb,
  created_at timestamptz default now()
);

-- ---------- row level security ----------
alter table company_settings enable row level security;
alter table integrations enable row level security;
alter table customers enable row level security;
alter table products enable row level security;
alter table invoices enable row level security;
alter table invoice_items enable row level security;
alter table payments enable row level security;
alter table whatsapp_conversations enable row level security;
alter table whatsapp_messages enable row level security;
alter table emails enable row level security;
alter table sheet_sync_log enable row level security;
alter table tasks enable row level security;
alter table business_rules enable row level security;
alter table memory_facts enable row level security;
alter table approval_requests enable row level security;
alter table audit_log enable row level security;

-- owner-scoped policies for directly-owned tables
create policy "owner_all" on company_settings for all using (owner_id = auth.uid());
create policy "owner_all" on integrations for all using (owner_id = auth.uid());
create policy "owner_all" on customers for all using (owner_id = auth.uid());
create policy "owner_all" on products for all using (owner_id = auth.uid());
create policy "owner_all" on invoices for all using (owner_id = auth.uid());
create policy "owner_all" on whatsapp_conversations for all using (owner_id = auth.uid());
create policy "owner_all" on emails for all using (owner_id = auth.uid());
create policy "owner_all" on sheet_sync_log for all using (owner_id = auth.uid());
create policy "owner_all" on tasks for all using (owner_id = auth.uid());
create policy "owner_all" on business_rules for all using (owner_id = auth.uid());
create policy "owner_all" on memory_facts for all using (owner_id = auth.uid());
create policy "owner_all" on approval_requests for all using (owner_id = auth.uid());
create policy "owner_all" on audit_log for all using (owner_id = auth.uid());

-- child-table policies via join to parent owner
create policy "owner_via_invoice" on invoice_items for all using (
  exists (select 1 from invoices i where i.id = invoice_items.invoice_id and i.owner_id = auth.uid())
);
create policy "owner_via_invoice" on payments for all using (
  exists (select 1 from invoices i where i.id = payments.invoice_id and i.owner_id = auth.uid())
);
create policy "owner_via_conversation" on whatsapp_messages for all using (
  exists (select 1 from whatsapp_conversations c where c.id = whatsapp_messages.conversation_id and c.owner_id = auth.uid())
);
