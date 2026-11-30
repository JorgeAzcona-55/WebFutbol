import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "Santo Domingo Juventud" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="bg-blue-800 text-white shadow">
          <div className="mx-auto flex max-w-6xl items-baseline gap-3 px-4 py-3">
            <Link href="/" className="text-lg font-semibold tracking-tight">Santo Domingo Juventud</Link>
            <span className="text-sm text-blue-200">Control de equipos</span>
          </div>
        </header>
        <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
      </body>
    </html>
  );
}
