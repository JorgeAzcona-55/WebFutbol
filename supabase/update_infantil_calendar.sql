-- Infantil league calendar (Santo Domingo Juventud C.P. "A"):
-- dates for the 14 rounds, results for rounds 1-8 (our goals first) and home/away.
-- Safe to run more than once. Requires the columns added by update_alevin_calendar.sql.
alter table teams add column if not exists club_name text;
alter table matches add column if not exists is_home boolean;

do $$
declare t uuid;
begin
  select tm.id into t
  from teams tm join seasons s on s.id = tm.season_id
  where s.name = 'Temporada 26-27' and tm.name = 'Infantil';

  update teams set club_name = 'Santo Domingo Juventud C.P. "A"' where id = t;

  update matches m
  set played_on = v.d, goals_for = v.gf, goals_against = v.ga, is_home = v.h
  from (values
    (1,  date '2026-09-26', 5,         1,         true),
    (2,  date '2026-10-03', 8,         2,         false),
    (3,  date '2026-10-17', 11,        1,         true),
    (4,  date '2026-10-24', 3,         1,         false),
    (5,  date '2026-10-31', 4,         0,         true),
    (6,  date '2026-11-07', 6,         0,         false),
    (7,  date '2026-11-14', 7,         0,         true),
    (8,  date '2026-11-21', 3,         1,         false),
    (9,  date '2026-11-28', null::int, null::int, true),
    (10, date '2026-12-12', null::int, null::int, false),
    (11, date '2026-12-19', null::int, null::int, true),
    (12, date '2027-01-09', null::int, null::int, false),
    (13, date '2027-01-16', null::int, null::int, true),
    (14, date '2027-01-23', null::int, null::int, false)
  ) as v(round, d, gf, ga, h)
  where m.team_id = t and m.phase = 'league' and m.round = v.round;
end $$;
