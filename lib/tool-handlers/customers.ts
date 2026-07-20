import { supabaseAdmin } from "../supabase";

export async function search_customer(ownerId: string, input: { query: string }) {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("customers")
    .select("*")
    .eq("owner_id", ownerId)
    .or(`name.ilike.%${input.query}%,company_name.ilike.%${input.query}%,whatsapp_number.ilike.%${input.query}%,email.ilike.%${input.query}%`)
    .limit(10);
  if (error) return { success: false, error: error.message };
  return { success: true, customers: data };
}

export async function get_customer_history(ownerId: string, input: { customer_id: string }) {
  const db = supabaseAdmin();
  const [{ data: customer }, { data: invoices }, { data: messages }] = await Promise.all([
    db.from("customers").select("*").eq("owner_id", ownerId).eq("id", input.customer_id).single(),
    db.from("invoices").select("*").eq("owner_id", ownerId).eq("customer_id", input.customer_id).order("created_at", { ascending: false }),
    db.from("whatsapp_conversations").select("*, whatsapp_messages(*)").eq("owner_id", ownerId).eq("customer_id", input.customer_id),
  ]);
  if (!customer) return { success: false, error: "Customer not found" };
  return { success: true, customer, invoices, conversations: messages };
}

export async function create_customer(ownerId: string, input: Record<string, any>) {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("customers")
    .insert({ owner_id: ownerId, ...input })
    .select()
    .single();
  if (error) return { success: false, error: error.message };
  return { success: true, customer: data };
}

export async function update_customer(ownerId: string, input: { customer_id: string; patch: Record<string, any> }) {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("customers")
    .update(input.patch)
    .eq("owner_id", ownerId)
    .eq("id", input.customer_id)
    .select()
    .single();
  if (error) return { success: false, error: error.message };
  return { success: true, customer: data };
}
