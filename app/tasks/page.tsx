"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "../../lib/supabase";

export default function TasksPage() {
  const [tasks, setTasks] = useState<any[]>([]);
  useEffect(() => {
    supabaseBrowser().from("tasks").select("*").order("due_date", { ascending: true }).then(({ data }) => setTasks(data || []));
  }, []);
  return (
    <div className="px-4 pt-4 space-y-3">
      <h1 className="text-lg font-semibold text-stone-800">Tasks</h1>
      {tasks.length === 0 && <p className="text-sm text-stone-400">No tasks yet — ask the Assistant, e.g. "Remind me tomorrow at 10am to follow up with the supplier."</p>}
      {tasks.map((t) => (
        <div key={t.id} className="bg-white border border-stone-100 rounded-2xl p-4 flex items-center justify-between">
          <p className={`text-sm ${t.completed ? "line-through text-stone-400" : "text-stone-800"}`}>{t.title}</p>
          <p className="text-xs text-stone-400">{t.due_date ? new Date(t.due_date).toLocaleDateString() : ""}</p>
        </div>
      ))}
    </div>
  );
}
