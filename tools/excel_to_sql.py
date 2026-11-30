"""Generate supabase/import_<season>.sql from the team workbooks (Jugadores + Goles Liga)."""
import re
import sys
import unicodedata
from pathlib import Path

from openpyxl import load_workbook

SEASON = "Temporada 26-27"
FILES = {"Alevín": "Alevin.xlsx", "Infantil": "Infantil.xlsx"}
LEAGUE_ROUNDS = 14
FIRST_LEG_ROUNDS = 7


def q(value):
    return "'" + str(value).replace("'", "''") + "'"


def norm(text):
    decomposed = unicodedata.normalize("NFD", str(text).lower())
    return "".join(c for c in decomposed if unicodedata.category(c) != "Mn")


def team_sql(team, path):
    wb = load_workbook(path)
    out = [
        f"  insert into teams (season_id, name) values (s, {q(team)}) on conflict do nothing;",
        f"  select id into t from teams where season_id = s and name = {q(team)};",
    ]

    unavailable = []
    shirt_by_row = {}  # worksheet row -> shirt number; Goles Liga rows mirror Jugadores rows
    for r, row in enumerate(wb["Jugadores"].iter_rows(min_row=4, values_only=True), start=4):
        if not row[1]:
            continue
        shirt = int(row[2])
        shirt_by_row[r] = shirt
        out.append(f"  insert into players (team_id, name, shirt_number) values (t, {q(row[1])}, {shirt}) on conflict do nothing;")
        if row[4]:
            unavailable.append((shirt, str(row[4])))

    ws = wb["Goles Liga"]
    rivals = [str(c.value).strip() for c in ws[3][2:2 + LEAGUE_ROUNDS]]
    for i, rival in enumerate(rivals, start=1):
        rest = rival.lower() == "descansa"
        leg = "first" if i <= FIRST_LEG_ROUNDS else "second"
        if rest:
            rival_ref = "null"
        else:
            out.append(f"  insert into rivals (team_id, phase, name) values (t, 'league', {q(rival)}) on conflict do nothing;")
            rival_ref = f"(select id from rivals where team_id = t and phase = 'league' and name = {q(rival)})"
        out.append(f"  insert into matches (team_id, phase, round, leg, rest, rival_id) values (t, 'league', {i}, '{leg}', {str(rest).lower()}, {rival_ref}) on conflict do nothing;")

    match_ref = "(select id from matches where team_id = t and phase = 'league' and round = {})"
    player_ref = "(select id from players where team_id = t and shirt_number = {})"

    total = 0
    for r, row in enumerate(ws.iter_rows(min_row=4, values_only=True), start=4):
        shirt = shirt_by_row.get(r)
        if shirt is None:
            continue  # skips the team total row and the notes
        for i, value in enumerate(row[2:2 + LEAGUE_ROUNDS], start=1):
            if value:
                total += int(value)
                out.append(f"  insert into goals (match_id, player_id, goals) values ({match_ref.format(i)}, {player_ref.format(shirt)}, {int(value)}) on conflict do nothing;")

    absences = 0
    for shirt, text in unavailable:
        for part in text.split(","):
            m = re.match(r"^\s*(.*?)\s*([12])\s*$", part)
            if not m:
                print(f"WARNING {team}: cannot parse '{part.strip()}' (shirt {shirt}); add it manually")
                continue
            first_leg = m.group(2) == "1"
            hits = [i for i, r in enumerate(rivals, start=1)
                    if norm(m.group(1)) in norm(r) and (i <= FIRST_LEG_ROUNDS) == first_leg]
            if not hits:
                print(f"WARNING {team}: no league match for '{part.strip()}' (shirt {shirt}); add it manually")
                continue
            absences += 1
            out.append(f"  insert into unavailable (match_id, player_id) values ({match_ref.format(hits[0])}, {player_ref.format(shirt)}) on conflict do nothing;")

    print(f"{team}: {total} league goals, {absences} absences imported")
    return out


if __name__ == "__main__":
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    lines = [
        "do $$", "declare s uuid; t uuid;", "begin",
        f"  insert into seasons (name) values ({q(SEASON)}) on conflict do nothing;",
        f"  select id into s from seasons where name = {q(SEASON)};",
    ]
    for team, filename in FILES.items():
        lines += team_sql(team, folder / filename)
    lines.append("end $$;")
    target = Path(__file__).resolve().parent.parent / "supabase" / "import_26_27.sql"
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Written {target}")
