"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "../../lib/supabase";

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  useEffect(() => {
    supabaseBrowser().from("invoices").select("*, customers(name, company_name)").order("created_at", { ascending: false }).then(({ data }) => setInvoices(data || []));
  }, []);
  return (
    <div className="px-4 pt-4 space-y-3">
      <h1 className="text-lg font-semibold text-stone-800">Invoices</h1>
      {invoices.length === 0 && <p className="text-sm text-stone-400">No invoices yet — ask the Assistant, e.g. "Create an invoice for Ahmed Trading, 500 units at $2 each."</p>}
      {invoices.map((inv) => (
        <div key={inv.id} className="bg-white border border-stone-100 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-stone-800">{inv.invoice_number} — {inv.customers?.company_name || inv.customers?.name}</p>
            <p className="text-xs text-stone-400">{inv.currency} {Number(inv.total).toFixed(2)} · {inv.status}</p>
          </div>
          {inv.pdf_url && <a href={inv.pdf_url} target="_blank" className="text-xs text-blue-800 underline">PDF</a>}
        </div>
      ))}
    </div>
  );
}
