/**
 * Unit tests for the "served with" read rule, exercising every motivating
 * example from docs/served-with-spec.md §1.
 *
 * Run: npm test  (tsx --test src/lib/served-with.test.ts)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  servedWithClusters,
  servedWithIds,
  isVisible,
  type ServingGroupMembership,
} from "./served-with";

type R = { id: string; title: string };
const r = (id: string, title: string): R => ({ id, title });

const focaccia = r("focaccia", "Focaccia");
const shirazi = r("shirazi", "Shirazi Salad");
const labneh = r("labneh", "Labneh Dip");
const batter = r("batter", "Cake Batter");
const vanillaFill = r("vanilla-fill", "Vanilla Filling");
const chocFill = r("choc-fill", "Chocolate Filling");
const ganache = r("ganache", "Ganache Frosting");
const polenta = r("polenta", "Polenta");
const ragu = r("ragu", "Ragù");
const braise = r("braise", "Beef Braise");
const tortilla = r("tortilla", "Tortillas");
const salsa = r("salsa", "Salsa Roja");
const carnitas = r("carnitas", "Carnitas");
const alPastor = r("al-pastor", "Al Pastor");

function group(
  groupId: string,
  groupName: string | null,
  visibility: ServingGroupMembership<R>["visibility"],
  members: Array<[R, boolean]>
): ServingGroupMembership<R> {
  return {
    groupId,
    groupName,
    visibility,
    members: members.map(([recipe, isAnchor], i) => ({
      recipe,
      isAnchor,
      sortOrder: i,
    })),
  };
}

// ── Mezze plate: clique (all anchors) ────────────────────────────────────
const mezze = group("g-mezze", "Mezze Plate", "mutual", [
  [focaccia, true],
  [shirazi, true],
  [labneh, true],
]);

test("clique: every member sees every other member", () => {
  for (const [self, others] of [
    [focaccia, [shirazi, labneh]],
    [shirazi, [focaccia, labneh]],
    [labneh, [focaccia, shirazi]],
  ] as const) {
    const clusters = servedWithClusters(self.id, [mezze]);
    assert.equal(clusters.length, 1);
    assert.equal(clusters[0].label, "Mezze Plate");
    assert.deepEqual(
      clusters[0].recipes.map((x) => x.id).sort(),
      others.map((x) => x.id).sort()
    );
  }
});

// ── Cake: star (one anchor + leaves), mutual ─────────────────────────────
const cake = group("g-cake", null, "mutual", [
  [batter, true],
  [vanillaFill, false],
  [chocFill, false],
  [ganache, false],
]);

test("star: anchor sees all leaves", () => {
  const clusters = servedWithClusters(batter.id, [cake]);
  assert.equal(clusters.length, 1);
  assert.deepEqual(
    clusters[0].recipes.map((x) => x.id).sort(),
    [vanillaFill.id, chocFill.id, ganache.id].sort()
  );
});

test("star: leaf sees only the anchor, never sibling leaves", () => {
  const clusters = servedWithClusters(vanillaFill.id, [cake]);
  assert.equal(clusters.length, 1);
  assert.deepEqual(clusters[0].recipes.map((x) => x.id), [batter.id]);
});

test("unnamed star derives label from anchor title", () => {
  const clusters = servedWithClusters(vanillaFill.id, [cake]);
  assert.equal(clusters[0].label, "Serve with Cake Batter");
});

test("unnamed star viewed from its own anchor labels as Accompaniments", () => {
  const clusters = servedWithClusters(batter.id, [cake]);
  assert.equal(clusters[0].label, "Accompaniments");
});

test("unnamed clique label excludes the viewing recipe", () => {
  const unnamedMezze = { ...mezze, groupName: null };
  const clusters = servedWithClusters(focaccia.id, [unnamedMezze]);
  // sort_order wins over title: shirazi (1) before labneh (2)
  assert.equal(clusters[0].label, "Serve with Shirazi Salad & Labneh Dip");
});

// ── Polenta: star with leaves_to_anchor (staple base, no hub flooding) ───
const polentaGroup = group("g-polenta", null, "leaves_to_anchor", [
  [polenta, true],
  [ragu, false],
  [braise, false],
]);

test("leaves_to_anchor: leaf pages show the anchor", () => {
  const clusters = servedWithClusters(ragu.id, [polentaGroup]);
  assert.equal(clusters.length, 1);
  assert.deepEqual(clusters[0].recipes.map((x) => x.id), [polenta.id]);
  assert.equal(clusters[0].label, "Serve with Polenta");
});

test("leaves_to_anchor: anchor page stays clean (group dropped)", () => {
  assert.deepEqual(servedWithClusters(polenta.id, [polentaGroup]), []);
});

// ── anchor_to_leaves: the inverse (tasting-board case) ───────────────────
const board = group("g-board", "Tasting Board", "anchor_to_leaves", [
  [polenta, true],
  [ragu, false],
]);

test("anchor_to_leaves: anchor lists leaves, leaves don't back-link", () => {
  const anchorView = servedWithClusters(polenta.id, [board]);
  assert.deepEqual(anchorView[0].recipes.map((x) => x.id), [ragu.id]);
  assert.deepEqual(servedWithClusters(ragu.id, [board]), []);
});

// ── Taco night: two anchors + leaves ─────────────────────────────────────
const taco = group("g-taco", null, "mutual", [
  [tortilla, true],
  [salsa, true],
  [carnitas, false],
  [alPastor, false],
]);

test("two-hub: anchors see each other and all leaves", () => {
  const clusters = servedWithClusters(tortilla.id, [taco]);
  assert.deepEqual(
    clusters[0].recipes.map((x) => x.id).sort(),
    [salsa.id, carnitas.id, alPastor.id].sort()
  );
});

test("two-hub: leaf sees both anchors but not the other leaf", () => {
  const clusters = servedWithClusters(carnitas.id, [taco]);
  assert.deepEqual(
    clusters[0].recipes.map((x) => x.id).sort(),
    [tortilla.id, salsa.id].sort()
  );
});

test("two-hub: unnamed label joins anchor titles", () => {
  const clusters = servedWithClusters(carnitas.id, [taco]);
  assert.equal(clusters[0].label, "Serve with Tortillas & Salsa Roja");
});

// ── anchor↔anchor ignores visibility (always mutual) ─────────────────────
test("anchors see each other even under leaves_to_anchor", () => {
  const g = group("g", null, "leaves_to_anchor", [
    [tortilla, true],
    [salsa, true],
    [carnitas, false],
  ]);
  const clusters = servedWithClusters(tortilla.id, [g]);
  // salsa (anchor) visible; carnitas (leaf) hidden on the anchor's page
  assert.deepEqual(clusters[0].recipes.map((x) => x.id), [salsa.id]);
});

// ── Multiple groups: non-transitivity & multi-membership ─────────────────
test("recipe in several groups gets one cluster per group; no bleed-through", () => {
  // Polenta anchors its own group AND is a mezze member? Use ragu instead:
  // ragu is a leaf under polenta and (say) anchor of its own pasta pairing.
  const raguGroup = group("g-ragu", null, "mutual", [
    [ragu, true],
    [braise, false],
  ]);
  const clusters = servedWithClusters(ragu.id, [polentaGroup, raguGroup]);
  assert.equal(clusters.length, 2);
  // Non-transitive: braise (via g-ragu) never appears in the polenta cluster
  assert.deepEqual(clusters[0].recipes.map((x) => x.id), [polenta.id]);
  assert.deepEqual(clusters[1].recipes.map((x) => x.id), [braise.id]);
});

test("groups not containing the recipe are ignored", () => {
  assert.deepEqual(servedWithClusters(batter.id, [mezze]), []);
});

// ── Ordering & dedupe helper ─────────────────────────────────────────────
test("recipes sort by sort_order then title", () => {
  const g: ServingGroupMembership<R> = {
    groupId: "g",
    groupName: null,
    visibility: "mutual",
    members: [
      { recipe: batter, isAnchor: true, sortOrder: 0 },
      { recipe: ganache, isAnchor: false, sortOrder: 2 },
      { recipe: vanillaFill, isAnchor: false, sortOrder: 1 },
      { recipe: chocFill, isAnchor: false, sortOrder: 1 }, // ties with vanilla → title
    ],
  };
  const clusters = servedWithClusters(batter.id, [g]);
  assert.deepEqual(clusters[0].recipes.map((x) => x.id), [
    chocFill.id, // "Chocolate Filling" < "Vanilla Filling"
    vanillaFill.id,
    ganache.id,
  ]);
});

test("servedWithIds unions all clusters for Related dedupe", () => {
  const clusters = servedWithClusters(carnitas.id, [taco, mezze]);
  assert.deepEqual(
    [...servedWithIds(clusters)].sort(),
    [tortilla.id, salsa.id].sort()
  );
});

// ── isVisible truth table ────────────────────────────────────────────────
test("isVisible: full truth table", () => {
  const A = { isAnchor: true };
  const L = { isAnchor: false };
  for (const v of ["mutual", "leaves_to_anchor", "anchor_to_leaves"] as const) {
    assert.equal(isVisible(A, A, v), true, `anchor↔anchor under ${v}`);
    assert.equal(isVisible(L, L, v), false, `leaf↔leaf under ${v}`);
  }
  assert.equal(isVisible(A, L, "mutual"), true);
  assert.equal(isVisible(L, A, "mutual"), true);
  assert.equal(isVisible(A, L, "leaves_to_anchor"), false);
  assert.equal(isVisible(L, A, "leaves_to_anchor"), true);
  assert.equal(isVisible(A, L, "anchor_to_leaves"), true);
  assert.equal(isVisible(L, A, "anchor_to_leaves"), false);
});
