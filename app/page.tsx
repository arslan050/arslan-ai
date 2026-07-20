"use client";
import { useState, useRef } from "react";

type ChatMsg = { role: "user" | "assistant"; text: string };
type PendingApproval = { tool_use_id: string; tool_name: string; level: number; input: any; messages: any[] } | null;

export default function AssistantPage() {
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingApproval>(null);
  const [confirmText, setConfirmText] = useState("");
  const claudeMessagesRef = useRef<any[]>([]);

  async function send(text: string) {
    if (!text.trim()) return;
    setChat((c) => [...c, { role: "user", text }]);
    setInput("");
    setBusy(true);
    claudeMessagesRef.current = [...claudeMessagesRef.current, { role: "user", content: text }];
    await callAgent();
  }

  async function callAgent(approvedToolUseId?: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: claudeMessagesRef.current,
          approvedToolUseId,
        }),
      });
      const data = await res.json();
      claudeMessagesRef.current = data.messages || claudeMessagesRef.current;

      if (data.needs_approval) {
        setPending({ tool_use_id: data.tool_use_id, tool_name: data.tool_name, level: data.level, input: data.input, messages: data.messages });
      } else {
        setPending(null);
        setChat((c) => [...c, { role: "assistant", text: data.reply || "" }]);
      }
    } catch (e) {
      setChat((c) => [...c, { role: "assistant", text: "Something went wrong reaching the assistant — check that the server is deployed and ANTHROPIC_API_KEY is set." }]);
    } finally {
      setBusy(false);
    }
  }

  async function confirmPending() {
    if (!pending) return;
    if (pending.level === 3 && confirmText.trim().toUpperCase() !== "CONFIRM") return;
    const id = pending.tool_use_id;
    setPending(null);
    setConfirmText("");
    await callAgent(id);
  }

  function startVoice() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert("Voice commands aren't supported in this browser."); return; }
    const rec = new SR();
    rec.lang = "en-US"; // swap to "ur-PK" based on the user's language setting
    rec.onresult = (e: any) => send(e.results[0][0].transcript);
    rec.start();
  }

  return (
    <div className="px-4 pt-4 space-y-3">
      <h1 className="text-lg font-semibold text-stone-800">Arslan AI</h1>

      <div className="space-y-2 pb-4">
        {chat.map((m, i) => (
          <div key={i} className={`rounded-2xl px-4 py-2.5 text-sm max-w-[85%] ${m.role === "user" ? "bg-blue-900 text-white ml-auto" : "bg-white border border-stone-100"}`}>
            {m.text}
          </div>
        ))}
        {busy && <p className="text-xs text-stone-400">Thinking…</p>}
      </div>

      {pending && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2">
          <p className="text-sm font-semibold text-amber-900">Confirm: {pending.tool_name}</p>
          <pre className="text-xs bg-white rounded-lg p-2 overflow-x-auto">{JSON.stringify(pending.input, null, 2)}</pre>
          {pending.level === 3 && (
            <input
              value={confirmText} onChange={(e) => setConfirmText(e.target.value)}
              placeholder='Type "CONFIRM" to proceed'
              className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm"
            />
          )}
          <div className="flex gap-2">
            <button onClick={() => { setPending(null); setConfirmText(""); }} className="flex-1 border border-stone-200 rounded-xl py-2 text-sm">Cancel</button>
            <button onClick={confirmPending} className="flex-1 bg-blue-900 text-white rounded-xl py-2 text-sm font-medium">Confirm & send</button>
          </div>
        </div>
      )}

      <div className="fixed bottom-16 left-0 right-0 max-w-md mx-auto px-4 flex gap-2">
        <input
          value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send(input)}
          placeholder="Type or tap the mic…"
          className="flex-1 border border-stone-200 bg-white rounded-full px-4 py-2.5 text-sm shadow-sm"
        />
        <button onClick={startVoice} className="bg-amber-500 text-white rounded-full w-11 h-11 flex items-center justify-center shadow-sm">🎤</button>
      </div>
    </div>
  );
}
