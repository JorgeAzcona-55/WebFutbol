import Link from "next/link";
import { isAdmin } from "@/lib/auth";
import { db, must } from "@/lib/db";
import { button, card, input } from "@/lib/ui";
import { createSeason } from "./actions";

export const dynamic = "force-dynamic";

export default async function Home() {
  const admin = await isAdmin();
  const seasons = must<{ id: string; name: string }[]>(
    await db.from("seasons").select("id,name").order("created_at", { ascending: false }),
  );
  return (
    <main>
      <h1 className="text-2xl font-semibold">Temporadas</h1>
      <p className="mb-5 text-sm text-slate-500">Elige una temporada para ver sus equipos.</p>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {seasons.map((s) => (
          <Link key={s.id} href={`/${s.id}`} className={`${card} font-medium transition hover:border-blue-400 hover:shadow`}>
            {s.name}
          </Link>
        ))}
      </div>
      {admin && (
        <form action={createSeason} className={`${card} flex flex-wrap items-end gap-2`}>
          <label className="text-sm text-slate-600">
            Nueva temporada
            <input name="name" required placeholder="Temporada 27-28" className={`${input} mt-1 block`} />
          </label>
          <button className={button}>Crear temporada</button>
        </form>
      )}
    </main>
  );
}
