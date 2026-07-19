"use client";

import { useCallback, useState } from "react";
import ServedWith from "./ServedWith";
import RelatedRecipes from "./RelatedRecipes";

/**
 * Mounts the explicit "Served with" section above the derived "Related"
 * carousel and wires the dedupe rule between them: anything shown in
 * Served-with is excluded from Related (spec §7). Related waits until the
 * served-with ids are known so excluded cards never flash in.
 */
export default function ServedWithAndRelated({ recipeId }: { recipeId: string }) {
  const [servedIds, setServedIds] = useState<Set<string> | null>(null);
  const handleClustersChange = useCallback(
    (ids: Set<string> | null) => setServedIds(ids),
    []
  );

  return (
    <div className="space-y-4">
      <ServedWith recipeId={recipeId} onClustersChange={handleClustersChange} />
      {servedIds !== null && (
        <RelatedRecipes recipeId={recipeId} excludeIds={servedIds} />
      )}
    </div>
  );
}
