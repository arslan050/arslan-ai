"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabaseBrowser } from "../lib/supabase";
import BottomNav from "./bottom-nav";

// Wraps the app: if the signed-in user has a PIN set (company_settings.pin_hash),
// shows a lock screen once per browser session until the correct PIN is entered.
// Skipped entirely on /login since that's already behind Supabase auth.
export default function PinGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [needsPin, setNeedsPin] = useState<boolean | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pathname === "/login") { setNeedsPin(false); return; }
    if (sessionStorage.getItem("pin_ok") === "1") { setNeedsPin(false); return; }

    supabaseBrowser().from("company_settings").select("pin_hash").maybeSingle().then(({ data }) => {
      setNeedsPin(!!data?.pin_hash);
    });
  }, [pathname]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await fetch("/api/settings/verify-pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
    const data = await res.json();
    setBusy(false);
    if (data.ok) { sessionStorage.setItem("pin_ok", "1"); setNeedsPin(false); }
    else { setError("Wrong PIN"); setPin(""); }
  }

  if (needsPin === null) return null; // brief loading state, avoids a flash of content
  if (!needsPin) {
    return (
      <>
        {children}
        {pathname !== "/login" && <BottomNav />}
      </>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50 px-6">
      <form onSubmit={submit} className="w-full max-w-xs text-center space-y-3">
        <p className="text-lg font-semibold text-stone-800">Enter PIN</p>
        <input
          autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          type="password" inputMode="numeric" placeholder="••••"
          className="w-full border border-stone-200 rounded-lg px-3 py-3 text-center text-lg tracking-widest"
        />
        {error && <p className="text-xs text-red-500">{error}</p>}
        <button type="submit" disabled={busy || pin.length < 4} className="w-full bg-blue-900 disabled:bg-stone-300 text-white rounded-lg py-2.5 text-sm font-medium">
          Unlock
        </button>
      </form>
    </div>
  );
}
