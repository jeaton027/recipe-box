"use client";

import { useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import RecipeGrid from "@/components/recipes/RecipeGrid";
import RecipeListItem from "@/components/browse/RecipeListItem";
import type { Recipe, Tag, TagCategory } from "@/lib/types/database";
import { categoryLabels, categoryOrder } from "@/lib/utils/tag-helpers";
import {
  DEFAULT_SORT,
  sortOptions,
  sortRecipes,
  type RecipeSortKey,
} from "@/lib/utils/recipe-sort";

/** User-facing names for the status buckets ("" = no filter).
 *  "Made" includes favorites; "Not Made" = status 'saved' (never cooked). */
const statusOptions = [
  { value: "", label: "All" },
  { value: "saved", label: "Not Made" },
  { value: "tried", label: "Made" },
  { value: "favorite", label: "Favorites" },
];

type Props = {
  initialRecipes: Recipe[];
  allRecipes?: Recipe[];
  allTags: Tag[];
  initialQuery: string;
  initialTagIds: string[];
  initialStatus?: string;
  /** Initial sort order, usually from the ?sort= URL param (deep links). */
  initialSort?: RecipeSortKey;
  pageTitle?: string;
  basePath?: string;
};

export default function SearchClient({
  initialRecipes,
  allRecipes = [],
  allTags,
  initialQuery,
  initialTagIds,
  initialStatus = "",
  initialSort,
  pageTitle = "Search",
  basePath = "/search",
}: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState(initialQuery);
  const [filterOpen, setFilterOpen] = useState(false);
  const [pendingTagIds, setPendingTagIds] = useState<string[]>(initialTagIds);
  const [pendingStatus, setPendingStatus] = useState(initialStatus);
  const [isListView, setIsListView] = useState(false);
  // null = user hasn't chosen a sort; the browse list then falls back to
  // DEFAULT_SORT. Sorting is client-side - all rows are already loaded.
  const [sortKey, setSortKey] = useState<RecipeSortKey | null>(
    initialSort ?? null
  );

  // Ordering has two modes, independent of which recipes are *shown*
  // (that's the query ∩ tags ∩ status intersection, handled server-side):
  //   - a committed text query → always relevance (title matches first),
  //     because a typed term is the only thing carrying a ranking signal;
  //   - otherwise → the chosen sort.
  // A sort picked before searching isn't discarded, just dormant: the
  // select is disabled and reads "Relevance" while searching, then the
  // stored choice takes effect again once the query is cleared. Tag and
  // status filters never trigger relevance - every match is equally
  // relevant to a tag, so sorting stays useful there.
  const isSearching = !!initialQuery;

  const sortedResults = useMemo(
    () =>
      isSearching || !sortKey
        ? initialRecipes
        : sortRecipes(initialRecipes, sortKey),
    [initialRecipes, sortKey, isSearching]
  );
  const sortedAll = useMemo(
    () => sortRecipes(allRecipes, sortKey ?? DEFAULT_SORT),
    [allRecipes, sortKey]
  );

  const tagsByCategory = allTags.reduce(
    (acc, tag) => {
      if (!acc[tag.category]) acc[tag.category] = [];
      acc[tag.category].push(tag);
      return acc;
    },
    {} as Record<string, Tag[]>
  );

  const activeTagNames = initialTagIds
    .map((id) => allTags.find((t) => t.id === id)?.name)
    .filter(Boolean) as string[];

  function buildUrl(q: string, tagIds: string[], status?: string) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (tagIds.length > 0) params.set("tags", tagIds.join(","));
    const s = status ?? pendingStatus;
    if (s) params.set("status", s);
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    router.push(buildUrl(query, initialTagIds));
  }

  function handleRemoveTag(tagId: string) {
    const newTagIds = initialTagIds.filter((id) => id !== tagId);
    setPendingTagIds(newTagIds);
    router.push(buildUrl(query, newTagIds));
  }

  function togglePendingTag(tagId: string) {
    const next = pendingTagIds.includes(tagId)
      ? pendingTagIds.filter((id) => id !== tagId)
      : [...pendingTagIds, tagId];
    setPendingTagIds(next);
    router.push(buildUrl(query, next));
  }

  // Single-select: tapping a pill sets it (All = ""). No toggle-off - the
  // row always has exactly one active choice.
  function setStatusFilter(value: string) {
    setPendingStatus(value);
    router.push(buildUrl(query, pendingTagIds, value));
  }

  const hasResults = initialRecipes.length > 0;
  const hasSearch = initialQuery || initialTagIds.length > 0 || !!initialStatus;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="font-heading mb-6 text-2xl font-bold tracking-tight">
        {pageTitle}
      </h1>

      {/* Search bar */}
      <form onSubmit={handleSearch} className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search recipes..."
          className="w-full rounded-lg border border-border bg-white py-2.5 pl-4 pr-11 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <button
          type="submit"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted transition-colors hover:text-accent"
          title="Search"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
          </svg>
        </button>
      </form>

      {/* Filter button */}
      <div className="mt-3">
        <button
          type="button"
          onClick={() => {
            setPendingTagIds(initialTagIds);
            setPendingStatus(initialStatus);
            setFilterOpen(true);
          }}
          className={`flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
            initialTagIds.length > 0 || initialStatus
              ? "border-accent bg-accent-light text-accent-dark"
              : "border-border text-muted hover:border-accent hover:text-foreground"
          }`}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75" />
          </svg>
          Filter
          {(initialTagIds.length > 0 || initialStatus) && (
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] text-white">
              {initialTagIds.length + (initialStatus ? 1 : 0)}
            </span>
          )}
        </button>
      </div>

      {/* Active filter chips */}
      {(activeTagNames.length > 0 || !!initialStatus) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {initialStatus && (
            <button
              onClick={() => setStatusFilter("")}
              className="flex items-center gap-1 rounded-full bg-accent-dark px-3 py-1 text-xs font-medium text-white"
            >
              {statusOptions.find((s) => s.value === initialStatus)?.label ?? initialStatus}
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          )}
          {initialTagIds.map((tagId, i) => (
            <button
              key={tagId}
              onClick={() => handleRemoveTag(tagId)}
              className="flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs font-medium text-white"
            >
              {activeTagNames[i]}
              <svg
                className="h-3 w-3"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18 18 6M6 6l12 12"
                />
              </svg>
            </button>
          ))}
        </div>
      )}

      {/* Results header / view toggle */}
      {(hasSearch || allRecipes.length > 0) && (
        <div className="mt-6 flex items-center justify-between">
          {hasSearch ? (
            <p className="text-sm text-muted">
              {hasResults
                ? `${initialRecipes.length} ${initialRecipes.length === 1 ? "recipe" : "recipes"}`
                : "No recipes found"}
            </p>
          ) : (
            <span />
          )}
          {(hasResults || (!hasSearch && allRecipes.length > 0)) && (
            <div className="flex items-center gap-2">
            {/* While searching, the control reads "Relevance" and is
                disabled - never display an ordering that isn't the one on
                screen. Clearing the search re-enables the stored choice. */}
            <select
              value={isSearching ? "relevance" : (sortKey ?? DEFAULT_SORT)}
              onChange={(e) => setSortKey(e.target.value as RecipeSortKey)}
              disabled={isSearching}
              aria-label="Sort recipes"
              title={
                isSearching
                  ? "Search results are ordered by relevance"
                  : undefined
              }
              className="rounded-lg border border-border bg-white px-2.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-muted"
            >
              {isSearching ? (
                <option value="relevance">Relevance</option>
              ) : (
                sortOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))
              )}
            </select>
            <div className="flex items-center gap-1 rounded-lg border border-border p-1">
              <button
                onClick={() => setIsListView(false)}
                className={`rounded-md p-1.5 transition-colors ${
                  !isListView ? "bg-accent text-white" : "text-muted hover:text-foreground"
                }`}
                title="Grid view"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
                </svg>
              </button>
              <button
                onClick={() => setIsListView(true)}
                className={`rounded-md p-1.5 transition-colors ${
                  isListView ? "bg-accent text-white" : "text-muted hover:text-foreground"
                }`}
                title="List view"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
                </svg>
              </button>
            </div>
            </div>
          )}
        </div>
      )}

      {/* Results */}
      {hasSearch && hasResults && (
        <div className="mt-4">
          {isListView ? (
            <div className="space-y-2">
              {sortedResults.map((recipe) => (
                <RecipeListItem key={recipe.id} recipe={recipe} />
              ))}
            </div>
          ) : (
            <RecipeGrid recipes={sortedResults} />
          )}
        </div>
      )}

      {/* All recipes when no search active */}
      {!hasSearch && allRecipes.length > 0 && (
        <div className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-xl font-semibold">
              All Recipes
            </h2>
            <p className="text-sm text-muted">
              {allRecipes.length} {allRecipes.length === 1 ? "recipe" : "recipes"}
            </p>
          </div>
          {isListView ? (
            <div className="space-y-2">
              {sortedAll.map((recipe) => (
                <RecipeListItem key={recipe.id} recipe={recipe} />
              ))}
            </div>
          ) : (
            <RecipeGrid recipes={sortedAll} />
          )}
        </div>
      )}

      {!hasSearch && allRecipes.length === 0 && (
        <p className="mt-12 text-center text-sm text-muted">
          No recipes yet. Add your first one!
        </p>
      )}

      {/* Filter panel overlay */}
      {filterOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/20"
            onClick={() => setFilterOpen(false)}
          />
          <div className="fixed bottom-[60px] left-0 right-0 z-50 flex max-h-[70vh] flex-col rounded-t-2xl bg-white shadow-xl md:left-6 md:right-auto md:top-20 md:bottom-6 md:w-[25rem] md:max-h-none md:rounded-xl">
            {/* Sticky top bar */}
            <div className="flex items-center justify-between border-b border-border px-6 py-3">
              <h2 className="font-heading text-lg font-semibold">Filters</h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setPendingTagIds([]);
                    setPendingStatus("");
                    router.push(buildUrl(query, [], ""));
                  }}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-muted hover:text-foreground"
                >
                  Clear
                </button>
                <button
                  onClick={() => setFilterOpen(false)}
                  className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white hover:bg-accent-dark"
                >
                  Done
                </button>
              </div>
            </div>

            {/* Scrollable tag content */}
            <div className="flex-1 overflow-y-auto p-6 pb-0">
              {/* Show: single-select pill row (exactly one always active).
                  "Made" includes favorites; "Not Made" = never cooked. */}
              <div className="mb-5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                  Show
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {statusOptions.map(({ value, label }) => {
                    const selected = pendingStatus === value;
                    return (
                      <button
                        key={value || "all"}
                        onClick={() => setStatusFilter(value)}
                        className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                          selected
                            ? "border-accent bg-accent text-white"
                            : "border-border bg-white text-foreground hover:border-accent"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tag categories */}
              <div className="space-y-5 pb-14">
                {categoryOrder
                  .filter((cat) => tagsByCategory[cat]?.length > 0)
                  .map((category) => (
                  <div key={category}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      {categoryLabels[category]}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {tagsByCategory[category].map((tag) => {
                        const selected = pendingTagIds.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            onClick={() => togglePendingTag(tag.id)}
                            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                              selected
                                ? "bg-accent text-white"
                                : "bg-accent-light text-accent-dark hover:bg-accent/20"
                            }`}
                          >
                            {tag.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
