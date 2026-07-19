/**
 * "Served with" read rule - pure, shared logic.
 *
 * The serving group is the source of truth; what appears in a recipe's
 * "Served with" section is DERIVED here at read time (no stored edges).
 * See docs/served-with-spec.md §5.
 *
 * Core rule: two members of a group are "served with" each other iff at
 * least one of them is an anchor. Leaf↔leaf never connects. The group's
 * anchor_visibility then filters anchor↔leaf links per direction;
 * anchor↔anchor is always mutual.
 *
 * IMPORTANT: this file is duplicated byte-for-byte in the Expo app at
 * recipe-box-app/lib/served-with.ts so both apps compute identical results.
 * Keep it dependency-free and edit both copies together.
 */

export type ServingGroupVisibility =
  | "mutual"
  | "leaves_to_anchor"
  | "anchor_to_leaves";

/** Minimal recipe shape the rule needs; callers pass their richer types. */
export type ServedWithRecipe = {
  id: string;
  title: string;
};

export type ServingGroupMember<R extends ServedWithRecipe> = {
  recipe: R;
  isAnchor: boolean;
  sortOrder: number;
};

/** One group the viewed recipe belongs to, with all members (self included). */
export type ServingGroupMembership<R extends ServedWithRecipe> = {
  groupId: string;
  groupName: string | null;
  visibility: ServingGroupVisibility;
  members: ServingGroupMember<R>[];
};

/** One rendered cluster: a labeled set of visible group-mates. */
export type ServedWithCluster<R extends ServedWithRecipe> = {
  groupId: string;
  /** Group name, falling back to "Serve with <anchor title(s)>". */
  label: string;
  recipes: R[];
};

/**
 * Whether `other` is visible on `self`'s page, given the group's visibility.
 * Exported for tests; UI code should use servedWithClusters().
 */
export function isVisible(
  self: { isAnchor: boolean },
  other: { isAnchor: boolean },
  visibility: ServingGroupVisibility
): boolean {
  if (self.isAnchor && other.isAnchor) return true; // anchors always mutual
  if (!self.isAnchor && !other.isAnchor) return false; // leaf↔leaf never
  if (visibility === "mutual") return true;
  // Exactly one side is an anchor:
  //   anchor_to_leaves → shown only on the anchor's page
  //   leaves_to_anchor → shown only on the leaf's page
  return visibility === "anchor_to_leaves" ? self.isAnchor : !self.isAnchor;
}

/**
 * Derive the "Served with" clusters for recipe `recipeId` from its group
 * memberships. Groups where nothing is visible are dropped. Cluster order
 * follows input order; recipes within a cluster sort by sort_order, then
 * title.
 */
export function servedWithClusters<R extends ServedWithRecipe>(
  recipeId: string,
  groups: ServingGroupMembership<R>[]
): ServedWithCluster<R>[] {
  const clusters: ServedWithCluster<R>[] = [];

  for (const group of groups) {
    const self = group.members.find((m) => m.recipe.id === recipeId);
    if (!self) continue;

    const visible = group.members
      .filter(
        (m) =>
          m.recipe.id !== recipeId && isVisible(self, m, group.visibility)
      )
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          a.recipe.title.localeCompare(b.recipe.title)
      )
      .map((m) => m.recipe);

    if (visible.length === 0) continue;

    clusters.push({
      groupId: group.groupId,
      label: group.groupName ?? deriveLabel(group, recipeId),
      recipes: visible,
    });
  }

  return clusters;
}

/**
 * Unnamed-group label: "Serve with <anchor(s)>", excluding the viewing
 * recipe (its own title in its own cluster label reads oddly). When the
 * viewer is the only anchor - a star seen from its hub - fall back to
 * "Accompaniments", matching the authoring preset vocabulary.
 */
function deriveLabel<R extends ServedWithRecipe>(
  group: ServingGroupMembership<R>,
  viewerId: string
): string {
  const anchors = group.members
    .filter((m) => m.isAnchor && m.recipe.id !== viewerId)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        a.recipe.title.localeCompare(b.recipe.title)
    )
    .map((m) => m.recipe.title);
  return anchors.length > 0
    ? `Serve with ${anchors.join(" & ")}`
    : "Accompaniments";
}

/**
 * Union of all recipe ids shown across clusters - used to exclude them from
 * the menu-derived "Related" carousel (spec §7 dedupe rule).
 */
export function servedWithIds<R extends ServedWithRecipe>(
  clusters: ServedWithCluster<R>[]
): Set<string> {
  const ids = new Set<string>();
  for (const c of clusters) for (const r of c.recipes) ids.add(r.id);
  return ids;
}
