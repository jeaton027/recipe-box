"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * On Cook Mode mount, calls the stamp_cooked() DB function (migration 018),
 * which atomically:
 *   - stamps `last_cooked_at = now()` (powers "Recently Made" + the
 *     "Recently cooked" sort),
 *   - clears `in_lineup` (the lineup self-empties as recipes get made),
 *   - increments `cook_count` (powers the "Most made" sort),
 *   - promotes status "saved" → "tried" (never downgrades a favorite).
 *
 * One RPC shared with the Expo app so the two can't drift again. Retries
 * once on failure - a phone with a flaky connection previously lost stamps
 * silently.
 */
export default function StampLastCooked({ recipeId }: { recipeId: string }) {
  useEffect(() => {
    const supabase = createClient();

    (async () => {
      const { error } = await supabase.rpc("stamp_cooked", {
        p_recipe_id: recipeId,
      });
      if (!error) return;
      // One retry after a short pause, then give up loudly in the console.
      await new Promise((r) => setTimeout(r, 3000));
      const { error: retryError } = await supabase.rpc("stamp_cooked", {
        p_recipe_id: recipeId,
      });
      if (retryError) {
        console.warn("[cook] failed to stamp cook:", retryError.message);
      }
    })();
  }, [recipeId]);

  return null;
}
