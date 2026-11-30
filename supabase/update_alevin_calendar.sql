-- Adds home/away support and loads the Alevin league calendar:
-- dates for the 14 rounds, results for rounds 1-8 (Santo Domingo Juventud C.P. "A" perspective)
-- and whether the team plays at home. Safe to run more than once.
alter table teams add column if not exists club_name text;
alter table matches add column if not exists is_home boolean;

do $$
declare t uuid;
begin
  select tm.id into t
  from teams tm join seasons s on s.id = tm.season_id
  where s.name = 'Temporada 26-27' and tm.name = 'Alevín';

  update teams set club_name = 'Santo Domingo Juventud C.P. "A"' where id = t;

  update matches m
  set played_on = v.d, goals_for = v.gf, goals_against = v.ga, is_home = v.h
  from (values
    (1,  date '2026-09-26', 5,         1,         false),
    (2,  date '2026-10-03', 16,        0,         true),
    (3,  date '2026-10-17', null::int, null::int, null::boolean),
    (4,  date '2026-10-24', 12,        1,         true),
    (5,  date '2026-10-31', 13,        0,         false),
    (6,  date '2026-11-07', 12,        0,         true),
    (7,  date '2026-11-14', 3,         0,         false),
    (8,  date '2026-11-21', 5,         1,         true),
    (9,  date '2026-11-28', null::int, null::int, false),
    (10, date '2026-12-12', null::int, null::int, null::boolean),
    (11, date '2026-12-19', null::int, null::int, false),
    (12, date '2027-01-09', null::int, null::int, true),
    (13, date '2027-01-16', null::int, null::int, false),
    (14, date '2027-01-23', null::int, null::int, true)
  ) as v(round, d, gf, ga, h)
  where m.team_id = t and m.phase = 'league' and m.round = v.round;
end $$;
