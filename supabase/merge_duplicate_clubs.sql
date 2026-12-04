-- One-off: merges repeated clubs found with find_duplicate_clubs.sql that the key cannot detect (typos).
-- Run schema.sql first. "La puebla Alfinden" / "La Puebla de Alfinden" and "Santo Domingo de Silos" / "Santo Domingo Silos"
-- are merged automatically by schema.sql. Each row of the result says what happened.
-- To merge another one add a row: ('name to remove', 'name to keep').
select merge_clubs(old_name, keep_name) as resultado
from (values
  ('Montñana', 'Montañana'),
  ('Escalerrilas', 'Escalerillas')
) as v(old_name, keep_name);
