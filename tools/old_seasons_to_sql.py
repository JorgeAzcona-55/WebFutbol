"""Generate supabase/import_old_seasons.sql from Segunda_Benjamin.xlsx (24-25) and Segunda_Alevin.xlsx (25-26).

Imports players, league and second phase (Copa in 24-25) with results, home/away and goals per player.
Pre-season friendlies and the small tournaments are not imported.
"""
import re
import sys
from pathlib import Path

from openpyxl import load_workbook

from excel_to_sql import norm, q

CLUB = "domingo juventud"
FIRST_LEG_ROUNDS = 7

# cols = (home name, home goals, away goals, away name), zero-based
CONFIGS = [
    {
        "file": "Segunda_Benjamin.xlsx", "season": "Temporada 24-25", "created": "2024-09-01",
        "team": "Benjamín", "club": 'Santo Domingo Juventud "A"',
        "league": {"rows": range(6, 20), "cols": (7, 8, 10, 11), "goals": "Goles Liga"},
        "second_phase": {"rows": range(23, 37), "cols": (7, 8, 10, 11), "goals": "Goles Copa",
                         "extra": {"rows": range(41, 44), "cols": (7, 8, 10, 11)}},
    },
    {
        "file": "Segunda_Alevin.xlsx", "season": "Temporada 25-26", "created": "2025-09-01",
        "team": "Alevín", "club": "Santo Domingo Juventud",
        "league": {"rows": range(3, 17), "cols": (8, 9, 11, 12), "goals": "Goles Liga"},
        "second_phase": {"rows": range(18, 32), "cols": (1, 2, 4, 5), "goals": "Goles Segunda fase",
                         "extra": {"rows": range(26, 28), "cols": (8, 9, 11, 12)}},
    },
]


def lit(value):
    if value is None:
        return "null"
    if isinstance(value, bool):
        return str(value).lower()
    return str(value) if isinstance(value, int) else q(value)


def clean(name):
    return re.sub(r"\s+", " ", str(name)).strip().replace("- ", "-")


def read_block(ws, block, phase, first_round):
    home_c, gh_c, ga_c, away_c = block["cols"]
    out = []
    for n, r in enumerate(block["rows"], start=first_round):
        row = [c.value for c in ws[r]]
        home, away = row[home_c], row[away_c]
        if norm(str(home)).strip() == "descanso":
            out.append({"phase": phase, "round": n, "rest": True, "home": None, "rival": None, "gf": None, "ga": None})
            continue
        ours_home = CLUB in norm(str(home))
        gh, ga = row[gh_c], row[ga_c]
        out.append({"phase": phase, "round": n, "rest": False, "home": ours_home,
                    "rival": clean(away if ours_home else home),
                    "gf": gh if ours_home else ga, "ga": ga if ours_home else gh})
    return out


def read_matches(wb, cfg):
    ws = wb["Partidos"]
    league = read_block(ws, cfg["league"], "league", 1)
    second = read_block(ws, cfg["second_phase"], "second_phase", 1)
    second += read_block(ws, cfg["second_phase"]["extra"], "second_phase", len(second) + 1)
    return league + second


def read_players(ws):
    return {r: (f"{row[1]}, {row[0]}".upper(), row[2])
            for r, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2)
            if row[0] and row[1] and isinstance(row[2], int)}


def source_row(wb, sheet, r):
    """Follow the name formulas of a goals sheet back to its row in Jugadores."""
    value = wb[sheet].cell(r, 1).value
    m = re.match(r"^='?([^'!]+)'?!A(\d+)$", str(value))
    if not m:
        return None
    return int(m.group(2)) if m.group(1) == "Jugadores" else source_row(wb, m.group(1), int(m.group(2)))


def read_goals(wb, sheet, rounds, players):
    ws = wb[sheet]
    ncols = sum(1 for c in ws[1][2:] if isinstance(c.value, str) and not c.value.startswith("=") and c.value != "Total")
    if ncols != len(rounds):
        raise SystemExit(f"{sheet}: {ncols} goal columns but {len(rounds)} matches played")
    goals = []
    for r in range(2, ws.max_row + 1):
        pr = source_row(wb, sheet, r)
        if pr not in players:
            continue
        for k in range(ncols):
            value = ws.cell(r, 3 + k).value
            if value:
                goals.append((rounds[k], players[pr][1], int(value)))
    return goals


def team_sql(cfg, wb):
    players = read_players(wb["Jugadores"])
    matches = read_matches(wb, cfg)
    t = cfg["team"]
    out = [f"  insert into teams (season_id, name, club_name) values (s, {q(t)}, {q(cfg['club'])}) on conflict (season_id, name) do update set club_name = excluded.club_name;",
           f"  select id into t from teams where season_id = s and name = {q(t)};"]
    for name, shirt in players.values():
        out.append(f"  insert into players (team_id, name, shirt_number) values (t, {q(name)}, {shirt}) on conflict do nothing;")
    for m in matches:
        phase = q(m["phase"])
        if m["rest"]:
            rival_ref = "null"
        else:
            out.append(f"  insert into rivals (team_id, phase, name) values (t, {phase}, {q(m['rival'])}) on conflict do nothing;")
            rival_ref = f"(select id from rivals where team_id = t and phase = {phase} and name = {q(m['rival'])})"
        leg = ("first" if m["round"] <= FIRST_LEG_ROUNDS else "second") if m["phase"] == "league" else None
        out.append(f"  insert into matches (team_id, phase, round, leg, rest, is_home, rival_id, goals_for, goals_against) values (t, {phase}, {m['round']}, {lit(leg)}, {lit(m['rest'])}, {lit(m['home'])}, {rival_ref}, {lit(m['gf'])}, {lit(m['ga'])}) on conflict do nothing;")
    for phase in ("league", "second_phase"):
        played = [m for m in matches if m["phase"] == phase and not m["rest"]]
        goals = read_goals(wb, cfg[phase]["goals"], [m["round"] for m in played], players)
        per_match = {}
        for rnd, shirt, n in goals:
            per_match[rnd] = per_match.get(rnd, 0) + n
            out.append(f"  insert into goals (match_id, player_id, goals) values ((select id from matches where team_id = t and phase = {q(phase)} and round = {rnd}), (select id from players where team_id = t and shirt_number = {shirt}), {n}) on conflict do nothing;")
        bad = [f"J{m['round']} (players {per_match.get(m['round'], 0)}, result {m['gf']})" for m in played
               if m["gf"] is not None and per_match.get(m["round"], 0) != m["gf"]]
        print(f"{cfg['season']} {t} {phase}: {len(played)} matches, {sum(per_match.values())} player goals, "
              f"{sum(m['gf'] or 0 for m in played)} goals in results; mismatches: {', '.join(bad) or 'none'}")
    return out


if __name__ == "__main__":
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    lines = ["alter table teams add column if not exists club_name text;",
             "alter table matches add column if not exists is_home boolean;", ""]
    for cfg in CONFIGS:
        lines += ["do $$", "declare s uuid; t uuid;", "begin",
                  f"  insert into seasons (name, created_at) values ({q(cfg['season'])}, {q(cfg['created'])}) on conflict (name) do nothing;",
                  f"  select id into s from seasons where name = {q(cfg['season'])};"]
        lines += team_sql(cfg, load_workbook(folder / cfg["file"]))
        lines += ["end $$;", ""]
    target = Path(__file__).resolve().parent.parent / "supabase" / "import_old_seasons.sql"
    target.write_text("\n".join(lines), encoding="utf-8")
    print(f"Written {target}")
