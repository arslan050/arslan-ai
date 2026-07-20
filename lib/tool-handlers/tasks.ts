import { supabaseAdmin } from "../supabase";

export async function create_task(ownerId: string, input: Record<string, any>) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("tasks").insert({ owner_id: ownerId, ...input }).select().single();
  if (error) return { success: false, error: error.message };
  return { success: true, task: data };
}

export async function complete_task(ownerId: string, input: { task_id: string }) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("tasks").update({ completed: true }).eq("owner_id", ownerId).eq("id", input.task_id).select().single();
  if (error) return { success: false, error: error.message };
  return { success: true, task: data };
}

export async function schedule_follow_up(ownerId: string, input: { customer_id: string; due_date: string; note?: string }) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("tasks").insert({
    owner_id: ownerId, title: input.note || "Follow up", due_date: input.due_date,
    related_customer_id: input.customer_id, priority: "normal",
  }).select().single();
  if (error) return { success: false, error: error.message };
  return { success: true, task: data };
}

export async function get_daily_summary(ownerId: string) {
  const db = supabaseAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: invoicesDue }, { data: overdue }, { data: tasksDue }, { data: followUps }] = await Promise.all([
    db.from("invoices").select("id, invoice_number, total, due_date").eq("owner_id", ownerId).eq("due_date", today),
    db.from("invoices").select("id, invoice_number, total, due_date").eq("owner_id", ownerId).lt("due_date", today).neq("status", "paid"),
    db.from("tasks").select("id, title, due_date").eq("owner_id", ownerId).eq("completed", false).lte("due_date", new Date(Date.now() + 86400000).toISOString()),
    db.from("customers").select("id, name, follow_up_date").eq("owner_id", ownerId).eq("follow_up_date", today),
  ]);
  return {
    success: true,
    summary: { invoices_due_today: invoicesDue, overdue_invoices: overdue, tasks_due: tasksDue, follow_ups_today: followUps },
    note: "WhatsApp/email counts will appear here once those integrations are connected.",
  };
}

export async function get_sales_report(ownerId: string, input: { start_date?: string; end_date?: string }) {
  const db = supabaseAdmin();
  let q = db.from("invoices").select("total, amount_paid, status, created_at").eq("owner_id", ownerId);
  if (input.start_date) q = q.gte("created_at", input.start_date);
  if (input.end_date) q = q.lte("created_at", input.end_date);
  const { data, error } = await q;
  if (error) return { success: false, error: error.message };
  const total_sales = (data || []).reduce((s, i) => s + (i.total || 0), 0);
  const total_outstanding = (data || []).reduce((s, i) => s + ((i.total || 0) - (i.amount_paid || 0)), 0);
  return { success: true, report: { total_sales, total_outstanding, invoice_count: data?.length || 0 } };
}
