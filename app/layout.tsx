import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { isAdmin } from "@/lib/auth";
import Logo from "./logo";
import { logout } from "./login/actions";
import "./globals.css";

// The logo is served from public/escudos/logo.png; it is also the icon when the site is saved on a phone's home screen.
export const metadata: Metadata = {
  title: "Santo Domingo Juventud",
  icons: { icon: "/escudos/logo.png", apple: "/escudos/logo.png" },
  appleWebApp: { capable: true, title: "Juventud" },
};
export const viewport: Viewport = { themeColor: "#1e40af" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const admin = await isAdmin();
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="bg-blue-800 text-white shadow">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <Link href="/" className="flex items-center gap-3">
              <Logo />
              <span className="flex items-baseline gap-3">
                <span className="text-lg font-semibold tracking-tight">Santo Domingo Juventud</span>
                <span className="hidden text-sm text-blue-200 sm:inline">Control de equipos</span>
              </span>
            </Link>
            <div className="ml-auto text-sm">
              {admin ? (
                <form action={logout}><button className="text-blue-100 hover:underline">Salir</button></form>
              ) : (
                <Link href="/login" className="text-blue-100 hover:underline">Entrar</Link>
              )}
            </div>
          </div>
        </header>
        <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
      </body>
    </html>
  );
}
