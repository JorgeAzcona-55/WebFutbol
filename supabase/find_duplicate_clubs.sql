-- Read-only: lists pairs of clubs that look like the same club written in different ways
-- (for example "Santo Domingo Silos" and "Santo Domingo de Silos"). Run it in the SQL Editor and send me the result.
create extension if not exists pg_trgm;

with names as (
  select c.id, c.name, c.key,
         -- key without punctuation and without small words that people often add or drop
         trim(regexp_replace(regexp_replace(regexp_replace(c.key, '[^a-z0-9 ]', ' ', 'g'),
              '\m(de|del|la|el|los|las|club|cd|cf|ud|ad|sd|rsd|ef|efb|cp)\M', ' ', 'g'), '\s+', ' ', 'g')) as core
  from clubs c
), used as (
  select s.club_id, string_agg(distinct d.name || ' ' || g.name, ', ' order by d.name || ' ' || g.name) as places
  from standings s
  join division_groups g on g.id = s.group_id
  join divisions d on d.id = g.division_id
  group by s.club_id
)
select a.name as club_a, b.name as club_b,
       round(similarity(a.core, b.core)::numeric, 2) as similarity,
       ua.places as used_a, ub.places as used_b
from names a
join names b on a.id < b.id and (a.core = b.core or similarity(a.core, b.core) >= 0.45)
left join used ua on ua.club_id = a.id
left join used ub on ub.club_id = b.id
order by similarity desc, club_a;
