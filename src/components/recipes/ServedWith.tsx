"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { useOnMembershipsChanged } from "@/lib/hooks/use-recipe-memberships";
import {
  servedWithClusters,
  servedWithIds,
  type ServedWithCluster,
  type ServingGroupMembership,
  type ServingGroupVisibility,
} from "@/lib/served-with";

export type ServedWithRecipeCard = {
  id: string;
  slug: string;
  title: string;
  thumbnail_url: string | null;
};

type Cluster = ServedWithCluster<ServedWithRecipeCard>;

/**
 * "Served with" section: explicit serving-group links, rendered as grouped
 * thumbnail clusters (one labeled row per group). Sits above the derived
 * "Related" carousel; see docs/served-with-spec.md §7.
 *
 * Fetches the viewed recipe's group memberships and derives visibility via
 * the shared lib/served-with read rule. `onClustersChange` reports the
 * visible recipe ids upward so RelatedRecipes can exclude them (dedupe).
 */
export default function ServedWith({
  recipeId,
  onClustersChange,
}: {
  recipeId: string;
  onClustersChange?: (visibleIds: Set<string> | null) => void;
}) {
  const [clusters, setClusters] = useState<Cluster[] | null>(null);
  const [refetchKey, setRefetchKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const supabase = createClient();

      const { data: mine } = await supabase
        .from("serving_group_recipes")
        .select("group_id")
        .eq("recipe_id", recipeId);

      const groupIds = (mine ?? []).map((r) => r.group_id);
      if (groupIds.length === 0) {
        if (!cancelled) setClusters([]);
        return;
      }

      const { data: groups } = await supabase
        .from("serving_groups")
        .select(
          "id, name, anchor_visibility, serving_group_recipes(recipe_id, is_anchor, sort_order, recipes(id, slug, title, thumbnail_url))"
        )
        .in("id", groupIds)
        .order("created_at", { ascending: true });

      if (cancelled) return;

      const memberships: ServingGroupMembership<ServedWithRecipeCard>[] = (
        groups ?? []
      ).map((g) => ({
        groupId: g.id,
        groupName: g.name,
        visibility: g.anchor_visibility as ServingGroupVisibility,
        members: (g.serving_group_recipes ?? [])
          .map((m) => ({
            recipe: m.recipes as unknown as ServedWithRecipeCard | null,
            isAnchor: m.is_anchor,
            sortOrder: m.sort_order,
          }))
          .filter((m): m is (typeof m & { recipe: ServedWithRecipeCard }) =>
            Boolean(m.recipe)
          ),
      }));

      setClusters(servedWithClusters(recipeId, memberships));
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [recipeId, refetchKey]);

  // Re-fetch when the authoring overlay changes this recipe's groups.
  useOnMembershipsChanged(recipeId, () => setRefetchKey((k) => k + 1));

  // Report visible ids upward (null while loading) for the Related dedupe.
  useEffect(() => {
    onClustersChange?.(clusters === null ? null : servedWithIds(clusters));
  }, [clusters, onClustersChange]);

  if (!clusters || clusters.length === 0) return null;

  return (
    <div className="print:hidden space-y-4">
      <h3 className="font-heading text-xl font-semibold text-foreground">
        Served with
      </h3>
      {clusters.map((cluster) => (
        <div key={cluster.groupId}>
          <p className="mb-2 text-sm font-medium text-muted">{cluster.label}</p>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {cluster.recipes.map((r) => (
              <Link
                key={r.id}
                href={`/recipes/${r.slug}`}
                className="group w-36 flex-shrink-0 overflow-hidden rounded-lg border border-border bg-white transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-[4/3] bg-gray-100">
                  {r.thumbnail_url ? (
                    <Image
                      src={r.thumbnail_url}
                      alt={r.title}
                      fill
                      className="object-cover transition-transform group-hover:scale-105"
                      sizes="144px"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <svg
                        className="h-6 w-6 text-gray-300"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1}
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5a2.25 2.25 0 0 0 2.25-2.25V5.25a2.25 2.25 0 0 0-2.25-2.25H3.75A2.25 2.25 0 0 0 1.5 5.25v13.5A2.25 2.25 0 0 0 3.75 21Z"
                        />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="p-2">
                  <h4 className="text-xs font-medium leading-tight line-clamp-2">
                    {r.title}
                  </h4>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
