"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "../../lib/supabase";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);

  function refresh() {
    supabaseBrowser().from("customers").select("*").order("created_at", { ascending: false }).then(({ data }) => setCustomers(data || []));
  }
  useEffect(refresh, []);

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    const { data: userRes } = await supabaseBrowser().auth.getUser();
    const owner_id = userRes.user?.id;
    await supabaseBrowser().from("customers").insert({
      owner_id, name: name.trim(), company_name: company || null, whatsapp_number: whatsapp || null, email: email || null,
    });
    setSaving(false);
    setShowAdd(false);
    setName(""); setCompany(""); setWhatsapp(""); setEmail("");
    refresh();
  }

  return (
    <div className="px-4 pt-4 space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-stone-800">Customers</h1>
        <button onClick={() => setShowAdd((s) => !s)} className="text-xs bg-blue-900 text-white rounded-full px-3 py-1.5">+ Add</button>
      </div>

      {showAdd && (
        <div className="bg-white border border-stone-100 rounded-2xl p-4 space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name *" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
          <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
          <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="WhatsApp number (with country code)" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
          <button onClick={save} disabled={saving || !name.trim()} className="w-full bg-blue-900 disabled:bg-stone-300 text-white rounded-lg py-2 text-sm font-medium">
            {saving ? "Saving…" : "Save customer"}
          </button>
        </div>
      )}

      {customers.length === 0 && !showAdd && (
        <p className="text-sm text-stone-400">No customers yet — tap "+ Add" above, or ask the Assistant, e.g. "Add a new customer, Ahmed Trading."</p>
      )}
      {customers.map((c) => (
        <div key={c.id} className="bg-white border border-stone-100 rounded-2xl p-4">
          <p className="text-sm font-medium text-stone-800">{c.name}{c.company_name ? ` — ${c.company_name}` : ""}</p>
          <p className="text-xs text-stone-400">{c.whatsapp_number} {c.email}</p>
        </div>
      ))}
    </div>
  );
}

