# "Served With" - Serving Groups Spec

Status: **agreed design, not yet built** (interviewed + resolved 2026-07-09)
Scope: web (`recipe-box`) + mobile (`recipe-box-app`), shared Supabase schema.

## 1. Concept

A **serving group** links recipes that are eaten together as **one dish or
plate**. It is distinct from the three existing grouping features:

| Feature     | Meaning                              | Structure                    |
|-------------|--------------------------------------|------------------------------|
| Variations  | Same dish, different versions        | `family_id` on `recipes`     |
| Menus       | Event / meal plans                   | `menus` + junction           |
| Collections | Playlists of recipes                 | `collections` + junction     |
| **Serving groups** | **Components of one plate**   | `serving_groups` + junction  |

Motivating examples:

- **Mezze plate** - focaccia + shirazi salad + labneh dip: three recipes,
  one appetizer. All should point at each other.
- **Cake** - one batter recipe + several fillings + several frostings: batter
  connects to every filling/frosting, but fillings don't connect to frostings.
- **Polenta** - one base served with many mains (ragù, braise, mushrooms):
  each main pairs with polenta, but the mains don't pair with each other.
- **Taco night** - tortillas + salsa each go with every meat *and* with each
  other; the meats don't go with each other.

Crucially, "served with" is **non-transitive**: A↔B and A↔C must not imply
B↔C. And a recipe can be in **many groups at once** (polenta can anchor one
group and be a component in another).

## 2. Core model: anchors and leaves

Each membership in a group has a role - **anchor** or **leaf**. One rule
drives everything:

> Two recipes in the same group are "served with" each other **iff at least
> one of them is an anchor**. Leaf↔leaf never connects.

This single primitive expresses every shape above:

| Shape | Role assignment | Example |
|---|---|---|
| **Clique** ("family") | all members anchors | mezze plate - everyone ↔ everyone |
| **Star** (hub + spokes) | one anchor + leaves | cake (batter*), polenta (polenta*) |
| **Two-hub** | two anchors + leaves | taco night (tortilla*, salsa*, meats) |

There is **no stored group "type"** - clique vs. star is derived from the
role flags. The authoring UI's presets (§6) just set `is_anchor` values.

### Deliberately deferred: sub-combinations

Specific leaf↔leaf pairs inside a group (e.g. "raspberry filling pairs with
dark-chocolate frosting" within the cake group) are **out of scope for v1**.
If ever needed, add an override-edge table (`served_pairs`) later - it layers
on top of this model without breaking it.

## 3. Direction (per group)

Role decides *whether* two recipes connect; **`anchor_visibility`** decides
*which pages show it*. It governs anchor↔leaf links only - anchor↔anchor is
always mutual, leaf↔leaf never exists.

| Value | Behavior | Use case |
|---|---|---|
| `mutual` (default) | anchor's page shows leaves, leaves' pages show anchor | cake: batter ↔ fillings |
| `leaves_to_anchor` | each leaf shows the anchor; anchor's page stays clean | staple bases: every main says "serve with polenta" without flooding polenta's page with 20 mains |
| `anchor_to_leaves` | anchor lists its leaves; leaves don't back-link | a "tasting board" recipe listing its components |

Direction is per-group, not per-relationship (per-relationship was considered
and rejected as too heavy to author and reason about).

## 4. Schema

One migration, shared by both apps:

```sql
create table serving_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users default auth.uid() not null,
  name text,                          -- optional; null → label derives from anchor title
  anchor_visibility text not null default 'mutual'
    check (anchor_visibility in ('mutual','leaves_to_anchor','anchor_to_leaves')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table serving_group_recipes (
  group_id  uuid references serving_groups on delete cascade,
  recipe_id uuid references recipes on delete cascade,
  is_anchor boolean not null default false,
  sort_order int not null default 0,
  primary key (group_id, recipe_id)
);

create index serving_group_recipes_recipe_idx on serving_group_recipes(recipe_id);
```

RLS mirrors the `menus` pattern: owner-only policies on `serving_groups`;
junction access via group ownership (`EXISTS (... user_id = auth.uid())`).

### Invariants

- **≥ 1 anchor per group** - an all-leaf group connects nothing (dead state).
  Enforce in the UI; warn/auto-promote if the last anchor is removed or its
  recipe deleted.
- **≥ 2 members per group** - auto-dissolve a group that drops to one member.
- Recipe deletion cascades out of the junction (`ON DELETE CASCADE`), same as
  `menu_recipes`.

## 5. Read rule (derive-on-read)

The group is the **source of truth**; "served with" is **computed at read
time** - no materialized edge table. (Same approach as the existing
`RelatedRecipes` menu-co-occurrence derivation. At personal-app scale this is
cheap, and it means editing a group instantly and correctly updates every
affected recipe page with no sync/reconciliation layer.)

For recipe **X**, for each group X belongs to, group-mate **Y** appears on
X's page when:

1. `X.is_anchor OR Y.is_anchor` (the core rule), **and**
2. visibility passes:
   - both anchors → always shown;
   - anchor↔leaf → filtered by the group's `anchor_visibility`
     (`mutual` → shown both ways; `anchor_to_leaves` → shown only on the
     anchor's page; `leaves_to_anchor` → shown only on the leaf's page).

Results are returned **grouped by group** (for clustered display), each
cluster labeled by `name`, falling back to `Serve with <anchor title>` for
unnamed star groups.

**Implementation note:** extract this rule as a shared pure helper
(memberships in → clusters out) so web and mobile compute identical results
and can be unit-tested against the examples in §1.

## 6. Authoring UX

**Inline only, no browse route** - serving groups are a *relationship* you
encounter on recipe pages (like Variations), not a *destination* you browse
(like Menus/Collections). No `/served-with` index.

- **Entry point:** folded into the existing `SaveMenu` "attach to…" dropdown
  on the recipe detail page (alongside Collection / Menu / Lineup).
- **Create/edit overlay** (reuses `OverlayShell` + `RecipePickerOverlay`),
  guided by a preset toggle:
  - **Family** - "these all go together" → everyone becomes an anchor (clique).
  - **Main + accompaniments** - pick the main → one anchor (star). When
    created from recipe X's page, X defaults to anchor, re-assignable.
  - **Custom** - per-member anchor stars revealed (covers two-hub cases).
- Then: optional **name**, **direction** picker (default `mutual`).
- Common cases should stay ~2 taps; the preset toggle is what keeps
  anchor/leaf + direction from overwhelming the overlay. **Prototype this
  first** - the authoring surface is the riskiest part of the feature.

## 7. Display

New **"Served with"** section on the recipe detail page, placed **above** the
existing menu-derived "Related" carousel:

- **Grouped thumbnail clusters** - same card style as `RelatedRecipes`, under
  per-group sub-headers (group name or "Serve with *Anchor*").
- **Dedupe:** any recipe shown in "Served with" is **excluded from the
  "Related" carousel** below it - explicit curation wins over incidental menu
  co-occurrence; no duplicate cards on the page.
- Section hidden entirely when the recipe has no visible connections.

## 8. Scope & sequencing

- **Both apps at parity.** Migration + RLS written once. UI built twice:
  detail-page section + authoring overlays in `recipe-box` (Next.js) and
  `recipe-box-app` (Expo).
- Suggested order: migration → shared read-rule helper (+ unit tests against
  §1 examples) → web display section → web authoring overlay → mobile display
  → mobile authoring.

## 9. Recorded risks

- **Authoring complexity** - anchor/leaf + direction in one overlay can
  confuse; presets mitigate. Prototype before polishing.
- **Conceptual load** - four grouping features now coexist. Each needs a
  one-line "what's this for" in empty states so served-with isn't confused
  with menus/collections.
- **Hub flooding** - staples with many groups can still accumulate large
  pages under `mutual`; `leaves_to_anchor` is the pressure valve.
- **Two UIs to maintain** - the shared read-rule helper prevents logic drift,
  but visual components are duplicated across web and mobile.
- **Deferred generality** - leaf↔leaf sub-combinations intentionally punted;
  revisit only if a real case appears (non-breaking to add).

## 10. Alternatives considered and rejected

- **Pure pairwise edge table** - expresses all constraints but loses set
  identity ("these 3 form one plate") and requires O(n²) hand-wiring for hubs.
- **Reusing menus/collections as serving groups** - zero new schema, but
  incidental co-occurrence noise, and semantically wrong (a plate is not an
  event plan).
- **Single group-level anchor** - one FK instead of a role flag; couldn't
  express two-hub groups (taco night) without a migration.
- **Materialized edges** - rejected in favor of derive-on-read (§5).
- **Per-relationship direction** - rejected as too heavy; per-group covers
  the real cases.
