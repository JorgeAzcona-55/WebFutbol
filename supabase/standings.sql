-- Standings of the other categories (run after schema.sql). Access is server-only, like the rest.
create table divisions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams on delete cascade,
  name text not null,
  sort int not null,
  zones jsonb not null default '[]',
  wildcards int not null default 0,
  unique (team_id, name)
);

create table division_groups (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references divisions on delete cascade,
  name text not null,
  unique (division_id, name)
);

-- One row per club, shared by every category and season, so a crest is uploaded once.
create table clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  crest_url text
);

create table standings (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references division_groups on delete cascade,
  club_id uuid not null references clubs,
  rank int not null,
  played int check (played >= 0),
  points int check (points >= 0),
  wildcard boolean not null default false,
  unique (group_id, club_id),
  -- checked at the end of each statement, so a whole group can be renumbered in one update
  unique (group_id, rank) deferrable initially immediate
);

-- Sets rank = position in the given list. Fails if the list does not contain the whole group.
create function reorder_group(p_group uuid, p_ids uuid[]) returns void
language sql as $$
  update standings s set rank = o.pos::int
  from unnest(p_ids) with ordinality as o(id, pos)
  where s.id = o.id and s.group_id = p_group;
$$;

alter table divisions enable row level security;
alter table division_groups enable row level security;
alter table clubs enable row level security;
alter table standings enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on function reorder_group(uuid, uuid[]) from public, anon, authenticated;

-- Public bucket for club crests; uploads only go through the server with the secret key.
insert into storage.buckets (id, name, public) values ('crests', 'crests', true) on conflict (id) do nothing;
