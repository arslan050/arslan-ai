"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: [string, string, string][] = [
  ["/", "💬", "Assistant"],
  ["/whatsapp", "📱", "WhatsApp"],
  ["/customers", "👥", "Customers"],
  ["/invoices", "🧾", "Invoices"],
  ["/tasks", "✅", "Tasks"],
  ["/settings", "⚙️", "Settings"],
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 flex justify-around py-2 max-w-md mx-auto">
      {ITEMS.map(([href, emoji, label]) => (
        <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 px-2 py-1 ${pathname === href ? "text-blue-900" : "text-stone-400"}`}>
          <span className="text-lg">{emoji}</span>
          <span className="text-[9px] font-medium">{label}</span>
        </Link>
      ))}
    </div>
  );
}
