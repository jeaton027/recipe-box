import type { Recipe } from "@/lib/types/database";

/**
 * Sort orders for recipe lists (/recipes, /search). Driven by the ?sort=
 * URL param so other pages can deep-link (e.g. the homepage "Recently
 * Added" rail links to /recipes?sort=recent).
 */
export type RecipeSortKey =
  | "az"
  | "za"
  | "recent"
  | "oldest"
  | "cooked"
  | "most_made";

export const DEFAULT_SORT: RecipeSortKey = "az";

export const sortOptions: { value: RecipeSortKey; label: string }[] = [
  { value: "az", label: "A → Z" },
  { value: "za", label: "Z → A" },
  { value: "recent", label: "Recently added" },
  { value: "oldest", label: "Oldest first" },
  { value: "cooked", label: "Recently cooked" },
  { value: "most_made", label: "Most made" },
];

export function isRecipeSortKey(v: string | undefined): v is RecipeSortKey {
  return !!v && sortOptions.some((o) => o.value === v);
}

/** Returns a new sorted array; never mutates the input. */
export function sortRecipes(recipes: Recipe[], key: RecipeSortKey): Recipe[] {
  const byTitle = (a: Recipe, b: Recipe) => a.title.localeCompare(b.title);
  const sorted = [...recipes];
  switch (key) {
    case "az":
      return sorted.sort(byTitle);
    case "za":
      return sorted.sort((a, b) => byTitle(b, a));
    case "recent":
      return sorted.sort(
        (a, b) => b.created_at.localeCompare(a.created_at) || byTitle(a, b)
      );
    case "oldest":
      return sorted.sort(
        (a, b) => a.created_at.localeCompare(b.created_at) || byTitle(a, b)
      );
    case "cooked":
      // Never-cooked recipes sink to the bottom (alphabetical there).
      return sorted.sort((a, b) => {
        if (a.last_cooked_at && b.last_cooked_at) {
          return b.last_cooked_at.localeCompare(a.last_cooked_at) || byTitle(a, b);
        }
        if (a.last_cooked_at) return -1;
        if (b.last_cooked_at) return 1;
        return byTitle(a, b);
      });
    case "most_made":
      // Ties break by most recently cooked, then title; never-cooked
      // recipes (count 0) end up at the bottom alphabetically.
      return sorted.sort(
        (a, b) =>
          (b.cook_count ?? 0) - (a.cook_count ?? 0) ||
          (b.last_cooked_at ?? "").localeCompare(a.last_cooked_at ?? "") ||
          byTitle(a, b)
      );
  }
}
