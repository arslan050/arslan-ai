import "./globals.css";
import PinGate from "./pin-gate";

export const metadata = {
  title: "Arslan AI Personal Assistant",
  description: "AI business assistant for WhatsApp, invoices, email and Sheets",
  manifest: "/manifest.json",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#183a5c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Arslan AI" />
      </head>
      <body className="min-h-screen">
        <div className="max-w-md mx-auto pb-20 min-h-screen relative">
          <PinGate>{children}</PinGate>
        </div>
        <script
          dangerouslySetInnerHTML={{
            __html: `if ("serviceWorker" in navigator) { window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(()=>{})); }`,
          }}
        />
      </body>
    </html>
  );
}
