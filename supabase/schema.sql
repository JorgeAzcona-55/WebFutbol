-- Teams web schema. Access goes through the Next.js server with the secret key.
-- RLS is enabled with no policies, and anon/authenticated have no privileges.

create table seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references seasons on delete cascade,
  name text not null,
  club_name text,
  unique (season_id, name)
);

create table players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams on delete cascade,
  name text not null,
  shirt_number int not null,
  unique (team_id, shirt_number)
);

create table rivals (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams on delete cascade,
  phase text not null check (phase in ('league', 'second_phase')),
  name text not null,
  unique (team_id, phase, name)
);

create table matches (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams on delete cascade,
  phase text not null check (phase in ('league', 'second_phase')),
  round int not null,
  leg text check (leg in ('first', 'second')),
  rest boolean not null default false,
  is_home boolean,
  rival_id uuid references rivals,
  goals_for int check (goals_for >= 0),
  goals_against int check (goals_against >= 0),
  played_on date,
  unique (team_id, phase, round),
  check (rest or rival_id is not null)
);

create table goals (
  match_id uuid not null references matches on delete cascade,
  player_id uuid not null references players on delete cascade,
  goals int not null check (goals > 0),
  primary key (match_id, player_id)
);

create table unavailable (
  match_id uuid not null references matches on delete cascade,
  player_id uuid not null references players on delete cascade,
  reason text,
  primary key (match_id, player_id)
);

-- Totals are derived, never stored.
create view player_totals with (security_invoker = on) as
select
  p.id as player_id, p.team_id, p.name, p.shirt_number,
  coalesce(sum(g.goals) filter (where m.phase = 'league'), 0)::int as league_goals,
  coalesce(sum(g.goals) filter (where m.phase = 'second_phase'), 0)::int as second_phase_goals,
  coalesce(sum(g.goals), 0)::int as total_goals,
  (select count(*) from unavailable u where u.player_id = p.id)::int as unavailable_count
from players p
left join goals g on g.player_id = p.id
left join matches m on m.id = g.match_id
group by p.id;

alter table seasons enable row level security;
alter table teams enable row level security;
alter table players enable row level security;
alter table rivals enable row level security;
alter table matches enable row level security;
alter table goals enable row level security;
alter table unavailable enable row level security;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
