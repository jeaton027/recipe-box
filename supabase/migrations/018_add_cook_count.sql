-- "Most made" tracking + one atomic cook-mode stamp for both apps.
--
-- Previously each app hand-rolled the cook-mode side effects and they had
-- drifted: web stamped last_cooked_at + cleared lineup + promoted
-- saved->tried; the Expo app stamped but never promoted, leaving
-- cooked-but-still-'saved' rows (visible as "Recently cooked" sort vs
-- "previously prepared" filter disagreeing). stamp_cooked() is now the
-- single entry point.

ALTER TABLE recipes ADD COLUMN cook_count integer NOT NULL DEFAULT 0;

-- Baseline: anything ever cooked counts at least once.
UPDATE recipes SET cook_count = 1 WHERE last_cooked_at IS NOT NULL;

-- Heal the drift: recipes cooked via the app never got promoted.
UPDATE recipes SET status = 'tried'
WHERE last_cooked_at IS NOT NULL AND status = 'saved';

-- Everything entering Cook Mode should do, in one atomic statement.
-- SECURITY INVOKER (default): runs as the caller, RLS applies, so users
-- can only stamp their own recipes.
CREATE FUNCTION stamp_cooked(p_recipe_id uuid) RETURNS void
LANGUAGE sql AS $$
  UPDATE recipes SET
    last_cooked_at = now(),
    in_lineup = false,
    cook_count = cook_count + 1,
    status = CASE WHEN status = 'saved' THEN 'tried' ELSE status END
  WHERE id = p_recipe_id;
$$;
