"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "../../lib/supabase";

export default function SettingsPage() {
  const params = useSearchParams();
  const googleStatus = params.get("google");

  const [company, setCompany] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [pin, setPin] = useState("");
  const [pinSaving, setPinSaving] = useState(false);
  const [whatsappToken, setWhatsappToken] = useState("");
  const [whatsappPhoneId, setWhatsappPhoneId] = useState("");
  const [waSaving, setWaSaving] = useState(false);
  const [integrations, setIntegrations] = useState<any[]>([]);

  useEffect(() => {
    supabaseBrowser().from("company_settings").select("*").maybeSingle().then(({ data }) => data && setCompany(data));
    supabaseBrowser().from("integrations").select("provider, status, connected_at").then(({ data }) => setIntegrations(data || []));
  }, []);

  async function saveCompany() {
    setSaving(true);
    const { data: userRes } = await supabaseBrowser().auth.getUser();
    const owner_id = userRes.user?.id;
    await supabaseBrowser().from("company_settings").upsert({ owner_id, ...company }, { onConflict: "owner_id" });
    setSaving(false);
  }

  async function savePin() {
    if (pin.length < 4) return;
    setPinSaving(true);
    // Hashing happens server-side in a real deployment (API route) so the PIN
    // never sits in plaintext client JS longer than the request — for now this
    // calls a tiny API route you should add: POST /api/settings/pin { pin }.
    await fetch("/api/settings/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
    setPin("");
    setPinSaving(false);
  }

  async function connectWhatsApp() {
    setWaSaving(true);
    const res = await fetch("/api/settings/whatsapp", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone_number_id: whatsappPhoneId, access_token: whatsappToken }),
    });
    setWaSaving(false);
    if (res.ok) {
      setWhatsappToken("");
      supabaseBrowser().from("integrations").select("provider, status, connected_at").then(({ data }) => setIntegrations(data || []));
    }
  }

  const googleConnected = integrations.find((i) => i.provider === "google")?.status === "connected";
  const whatsappConnected = integrations.find((i) => i.provider === "whatsapp")?.status === "connected";

  return (
    <div className="px-4 pt-4 space-y-4 pb-8">
      <h1 className="text-lg font-semibold text-stone-800">Settings</h1>

      {googleStatus === "connected" && <p className="text-xs bg-green-50 text-green-700 rounded-lg p-2">Google connected.</p>}
      {googleStatus === "error" && <p className="text-xs bg-red-50 text-red-700 rounded-lg p-2">Google connection failed — try again.</p>}

      <div className="bg-white border border-stone-100 rounded-2xl p-4 space-y-3">
        <p className="text-sm font-medium text-stone-800">Integrations</p>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-stone-700">Google (Gmail, Sheets, Drive)</p>
            <p className="text-xs text-stone-400">{googleConnected ? "Connected" : "Not connected"}</p>
          </div>
          <a href="/api/google/connect" className="text-xs bg-blue-900 text-white rounded-full px-3 py-1.5">
            {googleConnected ? "Reconnect" : "Connect"}
          </a>
        </div>

        <div className="border-t border-stone-100 pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm text-stone-700">WhatsApp Business</p>
            <p className="text-xs text-stone-400">{whatsappConnected ? "Connected" : "Not connected"}</p>
          </div>
          <input value={whatsappPhoneId} onChange={(e) => setWhatsappPhoneId(e.target.value)} placeholder="Phone Number ID"
            className="w-full border border-stone-200 rounded-lg px-3 py-2 text-xs" />
          <input value={whatsappToken} onChange={(e) => setWhatsappToken(e.target.value)} placeholder="Permanent access token" type="password"
            className="w-full border border-stone-200 rounded-lg px-3 py-2 text-xs" />
          <button onClick={connectWhatsApp} disabled={waSaving || !whatsappPhoneId || !whatsappToken}
            className="w-full bg-blue-900 disabled:bg-stone-300 text-white rounded-lg py-2 text-xs font-medium">
            {waSaving ? "Saving…" : "Save WhatsApp connection"}
          </button>
          <p className="text-[10px] text-stone-400">Get these from Meta for Developers → your app → WhatsApp → API Setup. See SETUP_STEPS.md Step 6.</p>
        </div>
      </div>

      <div className="bg-white border border-stone-100 rounded-2xl p-4 space-y-2">
        <p className="text-sm font-medium text-stone-800">Company details</p>
        <input value={company.company_name || ""} onChange={(e) => setCompany({ ...company, company_name: e.target.value })} placeholder="Company name" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
        <input value={company.address || ""} onChange={(e) => setCompany({ ...company, address: e.target.value })} placeholder="Address" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
        <input value={company.phone || ""} onChange={(e) => setCompany({ ...company, phone: e.target.value })} placeholder="Phone" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
        <input value={company.email || ""} onChange={(e) => setCompany({ ...company, email: e.target.value })} placeholder="Email" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
        <input value={company.default_currency || "USD"} onChange={(e) => setCompany({ ...company, default_currency: e.target.value })} placeholder="Default currency (USD, PKR, RMB...)" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
        <button onClick={saveCompany} disabled={saving} className="w-full bg-blue-900 disabled:bg-stone-300 text-white rounded-lg py-2 text-sm font-medium">
          {saving ? "Saving…" : "Save company details"}
        </button>
      </div>

      <div className="bg-white border border-stone-100 rounded-2xl p-4 space-y-2">
        <p className="text-sm font-medium text-stone-800">PIN lock</p>
        <p className="text-xs text-stone-400">Set a 4–6 digit PIN. (Enforcing it on app open is a small addition to app/layout.tsx once you're ready — see docs/05-PIN-LOCK.md.)</p>
        <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="New PIN" type="password" inputMode="numeric" className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm" />
        <button onClick={savePin} disabled={pinSaving || pin.length < 4} className="w-full bg-blue-900 disabled:bg-stone-300 text-white rounded-lg py-2 text-sm font-medium">
          {pinSaving ? "Saving…" : "Save PIN"}
        </button>
      </div>

      <button
        onClick={async () => { await supabaseBrowser().auth.signOut(); window.location.href = "/login"; }}
        className="w-full border border-stone-200 text-stone-500 rounded-lg py-2.5 text-sm"
      >
        Sign out
      </button>
    </div>
  );
}
