import Link from "next/link";
import { notFound } from "next/navigation";
import { createTeam } from "@/app/actions";
import { db, must } from "@/lib/db";
import { button, card, input } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function SeasonPage({ params }: { params: Promise<{ season: string }> }) {
  const { season } = await params;
  const found = await db.from("seasons").select("name").eq("id", season).maybeSingle();
  if (!found.data) notFound();
  const teams = must<{ id: string; name: string }[]>(
    await db.from("teams").select("id,name").eq("season_id", season).order("name"),
  );
  return (
    <main>
      <Link href="/" className="text-sm text-blue-700 hover:underline">Temporadas</Link>
      <h1 className="mb-5 text-2xl font-semibold">{found.data.name}</h1>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {teams.map((t) => (
          <Link key={t.id} href={`/${season}/${t.id}`} className={`${card} text-lg font-medium transition hover:border-blue-400 hover:shadow`}>
            {t.name}
          </Link>
        ))}
      </div>
      <form action={createTeam} className={`${card} flex flex-wrap items-end gap-2`}>
        <input type="hidden" name="season_id" value={season} />
        <label className="text-sm text-slate-600">
          Nuevo equipo
          <input name="name" required placeholder="Equipo" className={`${input} mt-1 block`} />
        </label>
        <button className={button}>Añadir equipo</button>
      </form>
    </main>
  );
}
