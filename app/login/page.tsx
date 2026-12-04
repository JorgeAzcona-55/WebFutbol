import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { button, card, input } from "@/lib/ui";
import { login } from "./actions";

const MESSAGES: Record<string, string> = {
  invalid: "Usuario o contraseña incorrectos",
  config: "Falta configurar ADMIN_USER, ADMIN_PASSWORD y SESSION_SECRET (mínimo 32 caracteres)",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await isAdmin()) redirect("/");
  const { error } = await searchParams;
  return (
    <main className="mx-auto max-w-sm">
      <h1 className="mb-1 text-2xl font-semibold">Entrar</h1>
      <p className="mb-5 text-sm text-slate-500">Solo el administrador puede editar. El resto puede consultar.</p>
      <form action={login} className={`${card} space-y-3`}>
        <label className="block text-sm text-slate-600">
          Usuario
          <input name="user" required autoComplete="username" className={`${input} mt-1 block w-full`} />
        </label>
        <label className="block text-sm text-slate-600">
          Contraseña
          <input name="password" type="password" required autoComplete="current-password" className={`${input} mt-1 block w-full`} />
        </label>
        {error && <p role="alert" className="rounded bg-red-100 px-3 py-2 text-sm text-red-900">{MESSAGES[error] ?? MESSAGES.invalid}</p>}
        <button className={button}>Entrar</button>
      </form>
    </main>
  );
}
