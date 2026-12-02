import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

// The logo is served from public/escudos/logo.png
export const metadata: Metadata = { title: "Santo Domingo Juventud", icons: { icon: "/escudos/logo.png" } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="bg-blue-800 text-white shadow">
          <div className="mx-auto flex max-w-6xl items-baseline gap-3 px-4 py-3">
            <Link href="/" className="flex items-center gap-3 text-lg font-semibold tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/escudos/logo.png" alt="" className="h-10 w-auto rounded bg-white/95 p-0.5" />
              Santo Domingo Juventud
            </Link>
            <span className="text-sm text-blue-200">Control de equipos</span>
          </div>
        </header>
        <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
      </body>
    </html>
  );
}
