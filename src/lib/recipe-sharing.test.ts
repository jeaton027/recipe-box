/**
 * Unit tests for the pure parts of recipe sharing: payload building
 * (bundle trimming, cook-notes modes), tag planning, snapshot building.
 *
 * Run: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSharePayload,
  planTags,
  buildSharedSnapshot,
  type ShareSourceRecipe,
  type ShareCandidateGroup,
} from "./recipe-sharing";

function src(id: string, title: string, cookNotes: string | null = null): ShareSourceRecipe {
  return {
    id,
    title,
    description: null,
    servings: 4,
    servings_max: null,
    servings_type: null,
    prep_time_minutes: 10,
    prep_time_minutes_max: null,
    cook_time_minutes: 30,
    cook_time_minutes_max: null,
    bake_time: null,
    bake_time_max: null,
    bake_time_unit: null,
    bake_temp: null,
    bake_temp_max: null,
    bake_temp_unit: null,
    notes: "author notes",
    cook_notes: cookNotes,
    source_url: null,
    thumbnail_url: `https://x/${id}.jpg`,
    gallery_images: [],
    is_image_only: false,
    variant_label: null,
    ingredients: [
      { name: "flour", quantity: 1, quantity_max: null, unit: "cup", sort_order: 0 },
    ],
    steps: [{ instruction: "mix", image_url: null, sort_order: 0 }],
    tags: [{ name: "Dinner", category: "meal_type" }],
  };
}

const polenta = src("p", "Polenta", "stir constantly");
const ragu = src("r", "Ragu", "better next day");
const mushrooms = src("m", "Mushrooms");

const polentaGroup: ShareCandidateGroup = {
  id: "g1",
  name: null,
  anchor_visibility: "mutual",
  members: [
    { recipeId: "p", is_anchor: true, sort_order: 0 },
    { recipeId: "r", is_anchor: false, sort_order: 1 },
    { recipeId: "m", is_anchor: false, sort_order: 2 },
  ],
};

// ── buildSharePayload: bundle trimming ───────────────────────────────────

test("payload only contains included recipes", () => {
  const p = buildSharePayload({
    recipes: [polenta, ragu, mushrooms],
    includedIds: ["p", "r"],
    cookNotesMode: "none",
    groups: [polentaGroup],
  });
  assert.deepEqual(p.recipes.map((r) => r.key), ["p", "r"]);
  assert.equal(p.version, 1);
});

test("group membership trimmed to included; group survives with >= 2 + anchor", () => {
  const p = buildSharePayload({
    recipes: [polenta, ragu, mushrooms],
    includedIds: ["p", "r"],
    cookNotesMode: "none",
    groups: [polentaGroup],
  });
  assert.equal(p.groups.length, 1);
  assert.deepEqual(p.groups[0].members.map((m) => m.key), ["p", "r"]);
});

test("group reduced below 2 members is dropped", () => {
  const p = buildSharePayload({
    recipes: [polenta, ragu, mushrooms],
    includedIds: ["p"],
    cookNotesMode: "none",
    groups: [polentaGroup],
  });
  assert.equal(p.groups.length, 0);
});

test("group whose anchors were all deselected is dropped", () => {
  const p = buildSharePayload({
    recipes: [polenta, ragu, mushrooms],
    includedIds: ["r", "m"], // both leaves, anchor polenta excluded
    cookNotesMode: "none",
    groups: [polentaGroup],
  });
  assert.equal(p.groups.length, 0);
});

test("family trimmed to included; drops below 2", () => {
  const p1 = buildSharePayload({
    recipes: [polenta, ragu, mushrooms],
    includedIds: ["p", "r", "m"],
    cookNotesMode: "none",
    families: [["p", "r"], ["m", "absent"]],
  });
  assert.equal(p1.families.length, 1);
  assert.deepEqual(p1.families[0].members, ["p", "r"]);
});

// ── buildSharePayload: cook-notes modes ──────────────────────────────────

test("cook notes mode none strips all notes", () => {
  const p = buildSharePayload({
    recipes: [polenta, ragu],
    includedIds: ["p", "r"],
    cookNotesMode: "none",
  });
  assert.ok(p.recipes.every((r) => r.cook_notes === null));
});

test("cook notes mode all ships every note", () => {
  const p = buildSharePayload({
    recipes: [polenta, ragu],
    includedIds: ["p", "r"],
    cookNotesMode: "all",
  });
  assert.equal(p.recipes.find((r) => r.key === "p")!.cook_notes, "stir constantly");
  assert.equal(p.recipes.find((r) => r.key === "r")!.cook_notes, "better next day");
});

test("cook notes mode selected ships only checked recipes", () => {
  const p = buildSharePayload({
    recipes: [polenta, ragu],
    includedIds: ["p", "r"],
    cookNotesMode: "selected",
    cookNotesSelectedIds: ["p"],
  });
  assert.equal(p.recipes.find((r) => r.key === "p")!.cook_notes, "stir constantly");
  assert.equal(p.recipes.find((r) => r.key === "r")!.cook_notes, null);
});

test("payload never leaks the sender recipe id field", () => {
  const p = buildSharePayload({
    recipes: [polenta],
    includedIds: ["p"],
    cookNotesMode: "none",
  });
  assert.ok(!("id" in p.recipes[0]));
  assert.equal(p.recipes[0].key, "p");
});

// ── planTags ─────────────────────────────────────────────────────────────

test("planTags matches case-insensitively and dedupes creations", () => {
  const payload = buildSharePayload({
    recipes: [
      { ...polenta, tags: [{ name: "Dinner", category: "meal_type" }, { name: "Italian", category: "cuisine" }] },
      { ...ragu, tags: [{ name: "dinner", category: "meal_type" }, { name: "Cozy", category: "custom" }] },
    ],
    includedIds: ["p", "r"],
    cookNotesMode: "none",
  });
  const { toCreate, existingIdByName } = planTags(payload.recipes, [
    { id: "t1", name: "DINNER" },
  ]);
  assert.equal(existingIdByName.get("dinner"), "t1");
  assert.deepEqual(
    toCreate.map((t) => t.name).sort(),
    ["Cozy", "Italian"]
  );
});

// ── buildSharedSnapshot ──────────────────────────────────────────────────

test("snapshot mirrors the shared state with source shared", () => {
  const p = buildSharePayload({
    recipes: [polenta],
    includedIds: ["p"],
    cookNotesMode: "all",
  });
  const snap = buildSharedSnapshot(p.recipes[0], "2026-07-09T00:00:00Z") as any;
  assert.equal(snap.source, "shared");
  assert.equal(snap.title, "Polenta");
  assert.equal(snap.captured_at, "2026-07-09T00:00:00Z");
  assert.equal(snap.ingredients.length, 1);
  assert.equal(snap.steps[0].instruction, "mix");
  // Snapshot is the recipe content, not the journal:
  assert.ok(!("cook_notes" in snap));
});
