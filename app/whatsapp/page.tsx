"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "../../lib/supabase";

export default function WhatsAppPage() {
  const [conversations, setConversations] = useState<any[]>([]);
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    const db = supabaseBrowser();
    db.from("integrations").select("*").eq("provider", "whatsapp").single().then(({ data }) => setConnected(data?.status === "connected"));
    db.from("whatsapp_conversations").select("*, customers(name)").order("last_message_at", { ascending: false }).then(({ data }) => setConversations(data || []));
  }, []);

  return (
    <div className="px-4 pt-4 space-y-3">
      <h1 className="text-lg font-semibold text-stone-800">WhatsApp</h1>
      {connected === false && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900">
          Not connected yet. Go to Settings → Integrations → WhatsApp, then follow SETUP_STEPS.md to register your
          Meta WhatsApp Business Cloud API webhook.
        </div>
      )}
      {conversations.length === 0 && connected && <p className="text-sm text-stone-400">No conversations yet.</p>}
      {conversations.map((c) => (
        <div key={c.id} className="bg-white border border-stone-100 rounded-2xl p-4">
          <p className="text-sm font-medium text-stone-800">{c.customers?.name || c.phone_number}</p>
          <p className="text-xs text-stone-400">{c.status}</p>
        </div>
      ))}
    </div>
  );
}
