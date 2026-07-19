-- Marking a 'saved' recipe as tried (bookmark) implies it's been made at
-- least once, so seed cook_count = 1 at that moment. Cook Mode entries
-- keep incrementing via stamp_cooked() (018).
--
-- Trigger rules:
--   - only the saved -> not-saved transition seeds (tried<->favorite
--     toggles never touch the counter);
--   - only when the counter is still 0 ("initial"), so unmark/remark can
--     never double-count;
--   - only when the same UPDATE didn't already change cook_count itself,
--     so stamp_cooked()'s own promotion doesn't get seeded on top of its
--     increment.

CREATE FUNCTION seed_cook_count() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'saved' AND NEW.status <> 'saved'
     AND OLD.cook_count = 0 AND NEW.cook_count = OLD.cook_count THEN
    NEW.cook_count := 1;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER recipes_seed_cook_count
  BEFORE UPDATE OF status ON recipes
  FOR EACH ROW EXECUTE FUNCTION seed_cook_count();

-- Backfill under the same rule: anything already marked tried/favorite has
-- been made at least once.
UPDATE recipes SET cook_count = 1
WHERE status IN ('tried', 'favorite') AND cook_count = 0;
