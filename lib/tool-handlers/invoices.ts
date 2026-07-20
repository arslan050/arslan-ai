import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { supabaseAdmin } from "../supabase";

async function nextInvoiceNumber(db: ReturnType<typeof supabaseAdmin>, ownerId: string) {
  const year = new Date().getFullYear();
  const { count } = await db
    .from("invoices")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .gte("created_at", `${year}-01-01`);
  return `INV-${year}-${String((count ?? 0) + 1).padStart(4, "0")}`;
}

export async function create_invoice(ownerId: string, input: {
  customer_id: string; currency?: string;
  items: { description: string; quantity: number; unit_price: number; unit?: string }[];
  shipping?: number; tax?: number; discount?: number; payment_terms?: string; notes?: string;
}) {
  const db = supabaseAdmin();
  const { data: customer } = await db.from("customers").select("*").eq("owner_id", ownerId).eq("id", input.customer_id).single();
  if (!customer) return { success: false, error: "Customer not found — ask which customer this invoice is for." };

  const subtotal = input.items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
  const discount = input.discount ?? 0;
  const tax = input.tax ?? 0;
  const shipping = input.shipping ?? 0;
  const total = subtotal - discount + tax + shipping;

  const invoice_number = await nextInvoiceNumber(db, ownerId);
  const { data: invoice, error } = await db
    .from("invoices")
    .insert({
      owner_id: ownerId, customer_id: input.customer_id, invoice_number,
      currency: input.currency || customer.currency || "USD",
      subtotal, discount, tax, shipping, total,
      payment_terms: input.payment_terms, notes: input.notes, status: "draft",
    })
    .select()
    .single();
  if (error) return { success: false, error: error.message };

  const items = input.items.map((it) => ({
    invoice_id: invoice.id, description: it.description, quantity: it.quantity,
    unit_price: it.unit_price, unit: it.unit, line_total: it.quantity * it.unit_price,
  }));
  await db.from("invoice_items").insert(items);

  return { success: true, invoice: { ...invoice, items }, note: "Draft created — nothing has been sent. Review it in the Invoices tab before sending." };
}

export async function list_invoices(ownerId: string, input: { status?: string }) {
  const db = supabaseAdmin();
  let q = db.from("invoices").select("*, customers(name, company_name)").eq("owner_id", ownerId).order("created_at", { ascending: false });
  if (input.status) q = q.eq("status", input.status);
  const { data, error } = await q;
  if (error) return { success: false, error: error.message };
  return { success: true, invoices: data };
}

export async function record_payment(ownerId: string, input: { invoice_id: string; amount: number; method?: string }) {
  const db = supabaseAdmin();
  const { data: invoice } = await db.from("invoices").select("*").eq("owner_id", ownerId).eq("id", input.invoice_id).single();
  if (!invoice) return { success: false, error: "Invoice not found" };

  await db.from("payments").insert({ invoice_id: input.invoice_id, amount: input.amount, method: input.method });
  const amount_paid = (invoice.amount_paid || 0) + input.amount;
  const status = amount_paid >= invoice.total ? "paid" : "partially_paid";
  const { data: updated } = await db.from("invoices").update({ amount_paid, status }).eq("id", input.invoice_id).select().single();
  return { success: true, invoice: updated };
}

export async function generate_invoice_pdf(ownerId: string, input: { invoice_id: string }) {
  const db = supabaseAdmin();
  const { data: invoice } = await db.from("invoices").select("*, customers(*)").eq("owner_id", ownerId).eq("id", input.invoice_id).single();
  if (!invoice) return { success: false, error: "Invoice not found" };
  const { data: items } = await db.from("invoice_items").select("*").eq("invoice_id", input.invoice_id);
  const { data: company } = await db.from("company_settings").select("*").eq("owner_id", ownerId).single();

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let y = 800;
  const draw = (text: string, x: number, size = 11, f = font, color = rgb(0.1, 0.1, 0.1)) => {
    page.drawText(text, { x, y, size, font: f, color });
  };

  draw(company?.company_name || "Your Company", 40, 18, bold); y -= 22;
  if (company?.address) { draw(company.address, 40, 10); y -= 14; }
  if (company?.email || company?.phone) { draw(`${company?.email || ""}  ${company?.phone || ""}`, 40, 10); y -= 14; }
  y -= 20;
  draw(`INVOICE ${invoice.invoice_number}`, 40, 16, bold); y -= 20;
  draw(`Date: ${invoice.invoice_date}   Status: ${invoice.status}`, 40, 10); y -= 14;
  draw(`Bill to: ${invoice.customers?.company_name || invoice.customers?.name || ""}`, 40, 11); y -= 30;

  draw("Description", 40, 10, bold);
  draw("Qty", 300, 10, bold);
  draw("Unit price", 360, 10, bold);
  draw("Total", 480, 10, bold);
  y -= 16;
  for (const it of items || []) {
    draw(it.description.slice(0, 40), 40, 10);
    draw(String(it.quantity), 300, 10);
    draw(it.unit_price.toFixed(2), 360, 10);
    draw(it.line_total.toFixed(2), 480, 10);
    y -= 16;
  }
  y -= 10;
  draw(`Subtotal: ${invoice.currency} ${invoice.subtotal.toFixed(2)}`, 360, 10); y -= 14;
  if (invoice.discount) { draw(`Discount: -${invoice.currency} ${invoice.discount.toFixed(2)}`, 360, 10); y -= 14; }
  if (invoice.tax) { draw(`Tax: ${invoice.currency} ${invoice.tax.toFixed(2)}`, 360, 10); y -= 14; }
  if (invoice.shipping) { draw(`Shipping: ${invoice.currency} ${invoice.shipping.toFixed(2)}`, 360, 10); y -= 14; }
  draw(`Total: ${invoice.currency} ${invoice.total.toFixed(2)}`, 360, 13, bold); y -= 20;
  if (invoice.notes) { draw(`Notes: ${invoice.notes}`, 40, 10); }

  const bytes = await pdf.save();
  const path = `${ownerId}/${invoice.invoice_number}.pdf`;
  const { error: uploadError } = await db.storage.from("invoices").upload(path, bytes, { contentType: "application/pdf", upsert: true });
  if (uploadError) return { success: false, error: uploadError.message };
  const { data: pub } = db.storage.from("invoices").getPublicUrl(path);

  await db.from("invoices").update({ pdf_url: pub.publicUrl }).eq("id", input.invoice_id);
  return { success: true, pdf_url: pub.publicUrl };
}
