-- Teams web schema. Safe to run more than once: it creates what is missing and upgrades older setups.
-- Access goes through the Next.js server with the secret key; RLS is on with no policies.

create table if not exists seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists teams (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references seasons on delete cascade,
  name text not null,
  club_name text,
  unique (season_id, name)
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams on delete cascade,
  name text not null,
  shirt_number int not null,
  unique (team_id, shirt_number)
);

create table if not exists rivals (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams on delete cascade,
  phase text not null check (phase in ('league', 'second_phase')),
  name text not null,
  unique (team_id, phase, name)
);

create table if not exists matches (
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

create table if not exists goals (
  match_id uuid not null references matches on delete cascade,
  player_id uuid not null references players on delete cascade,
  goals int not null check (goals > 0),
  primary key (match_id, player_id)
);

create table if not exists unavailable (
  match_id uuid not null references matches on delete cascade,
  player_id uuid not null references players on delete cascade,
  reason text,
  primary key (match_id, player_id)
);

-- Columns added after the first version
alter table teams add column if not exists club_name text;
alter table matches add column if not exists is_home boolean;

-- Totals are derived, never stored.
create or replace view player_totals with (security_invoker = on) as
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

-- Standings of the other categories
create table if not exists divisions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams on delete cascade,
  name text not null,
  sort int not null,
  level int,
  zones jsonb not null default '[]',
  wildcards int not null default 0,
  unique (team_id, name)
);

create table if not exists division_groups (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references divisions on delete cascade,
  name text not null,
  unique (division_id, name)
);

-- One row per club, shared by every category and season. key = name without capitals, accents or extra spaces,
-- so the same club is recognised in every list (this is what detects a club with a team in a higher category).
create table if not exists clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  key text,
  crest_url text
);

create table if not exists standings (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references division_groups on delete cascade,
  club_id uuid not null references clubs,
  rank int not null,
  played int check (played >= 0),
  points int check (points >= 0),
  unique (group_id, club_id),
  -- checked at the end of each statement, so a whole group can be renumbered in one update
  unique (group_id, rank) deferrable initially immediate
);

alter table standings drop column if exists wildcard;
alter table divisions add column if not exists level int;
alter table clubs add column if not exists key text;
update divisions set level = case name
  when 'División de Honor' then 1 when 'Autonómica' then 2 when 'Preferente' then 3 when 'Primera' then 4 else 5 end
  where level is null;

-- Moves everything of club p_old to club p_keep and deletes p_old.
create or replace function merge_club_into(p_old uuid, p_keep uuid) returns void
language plpgsql as $$
begin
  -- a club listed twice in the same group keeps only its best-placed row
  delete from standings s using (
    select id, row_number() over (partition by group_id order by rank) as rn
    from standings where club_id in (p_old, p_keep)
  ) d
  where s.id = d.id and d.rn > 1;
  update standings set club_id = p_keep where club_id = p_old;
  update clubs set crest_url = coalesce(crest_url, (select crest_url from clubs where id = p_old)) where id = p_keep;
  delete from clubs where id = p_old;
end $$;

-- By name, for duplicates found by hand: select merge_clubs('La puebla Alfinden', 'La Puebla de Alfinden');
create or replace function merge_clubs(p_old text, p_keep text) returns text
language plpgsql as $$
declare old_id uuid; keep_id uuid;
begin
  select id into keep_id from clubs where name = p_keep;
  if keep_id is null then return 'ERROR: no existe "' || p_keep || '"'; end if;
  select id into old_id from clubs where name = p_old;
  if old_id is null then return 'sin cambios: no existe "' || p_old || '" (ya fusionado o mal escrito)'; end if;
  if old_id = keep_id then return 'sin cambios: es el mismo club'; end if;
  perform merge_club_into(old_id, keep_id);
  return 'fusionado "' || p_old || '" en "' || p_keep || '"';
end $$;

revoke all on function merge_club_into(uuid, uuid), merge_clubs(text, text) from public, anon, authenticated;

-- key = name in lower case, without accents and without "de" / "del": the same club is recognised however it is written.
-- It is recalculated on every run, so the unique index is dropped while the repeated clubs are merged.
drop index if exists clubs_key_idx;
update clubs set key = lower(trim(regexp_replace(regexp_replace(
  translate(name, 'áàéèíìóòúùüñçÁÀÉÈÍÌÓÒÚÙÜÑÇ', 'aaeeiioouuuncAAEEIIOOUUUNC'),
  '\m(de|del)\M', ' ', 'gi'), '\s+', ' ', 'g')));

-- Repeated clubs (same key): keep the one with a crest, else the best written, and merge the others into it.
do $$
declare m record;
begin
  for m in
    select c.id as old_id, k.keep_id
    from clubs c
    join (
      select key, (array_agg(id order by (crest_url is null), length(regexp_replace(name, '[^[:upper:]]', '', 'g')) desc,
                             (name !~ '[áéíóúüñÁÉÍÓÚÜÑ]'), length(name), id))[1] as keep_id
      from clubs group by key having count(*) > 1
    ) k on k.key = c.key
    where c.id <> k.keep_id
  loop
    perform merge_club_into(m.old_id, m.keep_id);
  end loop;
end $$;

alter table divisions alter column level set not null;
alter table clubs alter column key set not null;
create unique index if not exists clubs_key_idx on clubs (key);

-- Sets rank = position in the given list. Fails if the list does not contain the whole group.
create or replace function reorder_group(p_group uuid, p_ids uuid[]) returns void
language sql as $$
  update standings s set rank = o.pos::int
  from unnest(p_ids) with ordinality as o(id, pos)
  where s.id = o.id and s.group_id = p_group;
$$;

alter table seasons enable row level security;
alter table teams enable row level security;
alter table players enable row level security;
alter table rivals enable row level security;
alter table matches enable row level security;
alter table goals enable row level security;
alter table unavailable enable row level security;
alter table divisions enable row level security;
alter table division_groups enable row level security;
alter table clubs enable row level security;
alter table standings enable row level security;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
revoke all on function reorder_group(uuid, uuid[]) from public, anon, authenticated;

-- Public bucket for club crests; uploads only go through the server with the secret key.
insert into storage.buckets (id, name, public) values ('crests', 'crests', true) on conflict (id) do nothing;

-- Make the API see the new tables and columns right away.
notify pgrst, 'reload schema';

-- Check: this lists the 11 tables and the player_totals view.
select table_name from information_schema.tables where table_schema = 'public' order by table_name;
