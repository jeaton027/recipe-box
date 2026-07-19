/**
 * Recipe sharing - shared, app-agnostic logic.
 *
 * Copy-not-sync: a share is a frozen jsonb snapshot (payload v1) in
 * `recipe_shares`. Accept runs client-side as the recipient inserting into
 * their own tables (RLS-pure). See README "Recipe Sharing".
 *
 * IMPORTANT: this file is duplicated byte-for-byte in the Expo app at
 * recipe-box-app/lib/recipe-sharing.ts so both apps behave identically.
 * Keep it free of app-specific imports and edit both copies together.
 *
 * Defines its own payload/input types (not each app's database.ts types)
 * because the two apps' local type files drift independently.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

// ── Payload types (version 1) ────────────────────────────────────────────

export type CookNotesMode = "none" | "all" | "selected";

export type SharePayloadIngredient = {
  name: string;
  quantity: number | null;
  quantity_max: number | null;
  unit: string | null;
  sort_order: number;
};

export type SharePayloadStep = {
  instruction: string;
  image_url: string | null;
  sort_order: number;
};

export type SharePayloadTag = { name: string; category: string };

export type SharePayloadRecipe = {
  /** Sender-side recipe id - a stable key within this payload only. */
  key: string;
  title: string;
  description: string | null;
  servings: number | null;
  servings_max: number | null;
  servings_type: string | null;
  prep_time_minutes: number | null;
  prep_time_minutes_max: number | null;
  cook_time_minutes: number | null;
  cook_time_minutes_max: number | null;
  bake_time: number | null;
  bake_time_max: number | null;
  bake_time_unit: string | null;
  bake_temp: number | null;
  bake_temp_max: number | null;
  bake_temp_unit: string | null;
  notes: string | null;
  /** Only present when the sender's cook-notes control includes this recipe. */
  cook_notes: string | null;
  source_url: string | null;
  thumbnail_url: string | null;
  gallery_images: string[];
  is_image_only: boolean;
  variant_label: string | null;
  ingredients: SharePayloadIngredient[];
  steps: SharePayloadStep[];
  tags: SharePayloadTag[];
};

/** A variation family: member keys. Only kept when >= 2 members shared. */
export type SharePayloadFamily = { members: string[] };

export type SharePayloadGroup = {
  name: string | null;
  anchor_visibility: "mutual" | "leaves_to_anchor" | "anchor_to_leaves";
  members: { key: string; is_anchor: boolean; sort_order: number }[];
};

export type SharePayload = {
  version: 1;
  recipes: SharePayloadRecipe[];
  families: SharePayloadFamily[];
  groups: SharePayloadGroup[];
};

// ── Sender side ──────────────────────────────────────────────────────────

/** Full recipe detail as fetched for sharing (fetchRecipesForShare). */
export type ShareSourceRecipe = Omit<SharePayloadRecipe, "key" | "cook_notes"> & {
  id: string;
  cook_notes: string | null;
};

export type ShareCandidateGroup = {
  id: string;
  name: string | null;
  anchor_visibility: SharePayloadGroup["anchor_visibility"];
  members: { recipeId: string; is_anchor: boolean; sort_order: number }[];
};

/**
 * Build the frozen payload from full source recipes plus the sender's
 * selections. Families/groups are trimmed to included members; families
 * below 2 members and groups below 2 members or without an anchor are
 * dropped (mirrors the serving-group invariants).
 */
export function buildSharePayload(args: {
  recipes: ShareSourceRecipe[];
  includedIds: string[];
  cookNotesMode: CookNotesMode;
  /** Recipe ids whose cook notes ship when mode is "selected". */
  cookNotesSelectedIds?: string[];
  /** Candidate variation families: arrays of sender recipe ids. */
  families?: string[][];
  groups?: ShareCandidateGroup[];
}): SharePayload {
  const included = new Set(args.includedIds);
  const notesSelected = new Set(args.cookNotesSelectedIds ?? []);

  const recipes: SharePayloadRecipe[] = args.recipes
    .filter((r) => included.has(r.id))
    .map((r) => {
      const { id, cook_notes, ...rest } = r;
      const shareNotes =
        args.cookNotesMode === "all" ||
        (args.cookNotesMode === "selected" && notesSelected.has(id));
      return {
        key: id,
        ...rest,
        cook_notes: shareNotes ? cook_notes : null,
        gallery_images: r.gallery_images ?? [],
        ingredients: r.ingredients ?? [],
        steps: r.steps ?? [],
        tags: r.tags ?? [],
      };
    });

  const families: SharePayloadFamily[] = (args.families ?? [])
    .map((members) => ({ members: members.filter((m) => included.has(m)) }))
    .filter((f) => f.members.length >= 2);

  const groups: SharePayloadGroup[] = (args.groups ?? [])
    .map((g) => ({
      name: g.name,
      anchor_visibility: g.anchor_visibility,
      members: g.members
        .filter((m) => included.has(m.recipeId))
        .map((m) => ({
          key: m.recipeId,
          is_anchor: m.is_anchor,
          sort_order: m.sort_order,
        })),
    }))
    .filter(
      (g) => g.members.length >= 2 && g.members.some((m) => m.is_anchor)
    );

  return { version: 1, recipes, families, groups };
}

/**
 * One-hop share candidates for a recipe: its variation-family members and
 * its serving groups (with member roles). The UI renders these as the
 * bundle builder's optional includes.
 */
export async function fetchShareCandidates(
  supabase: SupabaseClient,
  recipeId: string
): Promise<{
  familyMembers: { id: string; title: string; variant_label: string | null }[];
  groups: (ShareCandidateGroup & {
    memberTitles: Record<string, string>;
  })[];
}> {
  const { data: recipe } = await supabase
    .from("recipes")
    .select("id, family_id")
    .eq("id", recipeId)
    .single();

  let familyMembers: { id: string; title: string; variant_label: string | null }[] =
    [];
  if (recipe?.family_id) {
    const { data } = await supabase
      .from("recipes")
      .select("id, title, variant_label")
      .eq("family_id", recipe.family_id)
      .neq("id", recipeId);
    familyMembers = data ?? [];
  }

  const { data: myGroups } = await supabase
    .from("serving_group_recipes")
    .select("group_id")
    .eq("recipe_id", recipeId);
  const groupIds = (myGroups ?? []).map((r: { group_id: string }) => r.group_id);

  let groups: (ShareCandidateGroup & { memberTitles: Record<string, string> })[] =
    [];
  if (groupIds.length > 0) {
    const { data } = await supabase
      .from("serving_groups")
      .select(
        "id, name, anchor_visibility, serving_group_recipes(recipe_id, is_anchor, sort_order, recipes(id, title))"
      )
      .in("id", groupIds);
    groups = (data ?? []).map((g: any) => {
      const memberTitles: Record<string, string> = {};
      const members = (g.serving_group_recipes ?? []).map((m: any) => {
        if (m.recipes) memberTitles[m.recipe_id] = m.recipes.title;
        return {
          recipeId: m.recipe_id,
          is_anchor: m.is_anchor,
          sort_order: m.sort_order,
        };
      });
      return {
        id: g.id,
        name: g.name,
        anchor_visibility: g.anchor_visibility,
        members,
        memberTitles,
      };
    });
  }

  return { familyMembers, groups };
}

/** Fetch full detail for the included recipes (hard data + tags). */
export async function fetchRecipesForShare(
  supabase: SupabaseClient,
  ids: string[]
): Promise<ShareSourceRecipe[]> {
  const { data, error } = await supabase
    .from("recipes")
    .select(
      `id, title, description, servings, servings_max, servings_type,
       prep_time_minutes, prep_time_minutes_max, cook_time_minutes, cook_time_minutes_max,
       bake_time, bake_time_max, bake_time_unit, bake_temp, bake_temp_max, bake_temp_unit,
       notes, cook_notes, source_url, thumbnail_url, gallery_images, is_image_only, variant_label,
       ingredients(name, quantity, quantity_max, unit, sort_order),
       steps(instruction, image_url, sort_order),
       recipe_tags(tags(name, category))`
    )
    .in("id", ids);
  if (error) throw error;

  return (data ?? []).map((r: any) => ({
    ...r,
    gallery_images: r.gallery_images ?? [],
    ingredients: (r.ingredients ?? []).sort(
      (a: any, b: any) => a.sort_order - b.sort_order
    ),
    steps: (r.steps ?? []).sort((a: any, b: any) => a.sort_order - b.sort_order),
    tags: (r.recipe_tags ?? [])
      .map((rt: any) => rt.tags)
      .filter(Boolean)
      .map((t: any) => ({ name: t.name, category: t.category })),
  }));
}

/** Insert the share row. `fromEmail` is denormalized so the recipient can
 *  see who sent it (auth.users isn't client-readable). */
export async function sendShare(
  supabase: SupabaseClient,
  args: {
    fromEmail: string;
    toEmail: string;
    message: string | null;
    payload: SharePayload;
  }
): Promise<void> {
  const { error } = await supabase.from("recipe_shares").insert({
    from_email: args.fromEmail.toLowerCase(),
    to_email: args.toEmail.trim().toLowerCase(),
    message: args.message || null,
    payload: args.payload,
  });
  if (error) throw error;
}

// ── Recipient side ───────────────────────────────────────────────────────

/** Pure: which payload tags already exist (case-insensitive by name) and
 *  which need creating. */
export function planTags(
  payloadRecipes: SharePayloadRecipe[],
  existing: { id: string; name: string }[]
): {
  toCreate: SharePayloadTag[];
  existingIdByName: Map<string, string>;
} {
  const existingIdByName = new Map(
    existing.map((t) => [t.name.toLowerCase(), t.id])
  );
  const seen = new Set<string>();
  const toCreate: SharePayloadTag[] = [];
  for (const r of payloadRecipes) {
    for (const t of r.tags) {
      const k = t.name.toLowerCase();
      if (existingIdByName.has(k) || seen.has(k)) continue;
      seen.add(k);
      toCreate.push(t);
    }
  }
  return { toCreate, existingIdByName };
}

/** Pure: the recipient's original snapshot = exactly what was shared. */
export function buildSharedSnapshot(
  r: SharePayloadRecipe,
  capturedAt: string
): Record<string, unknown> {
  return {
    captured_at: capturedAt,
    source: "shared",
    source_url: r.source_url,
    title: r.title,
    description: r.description,
    servings: r.servings,
    servings_max: r.servings_max,
    servings_type: r.servings_type,
    prep_time_minutes: r.prep_time_minutes,
    prep_time_minutes_max: r.prep_time_minutes_max,
    cook_time_minutes: r.cook_time_minutes,
    cook_time_minutes_max: r.cook_time_minutes_max,
    notes: r.notes,
    ingredients: r.ingredients.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      quantity_max: i.quantity_max,
      unit: i.unit,
      sort_order: i.sort_order,
    })),
    steps: r.steps.map((s) => ({
      instruction: s.instruction,
      sort_order: s.sort_order,
    })),
  };
}

function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "recipe"
  );
}

async function uniqueSlug(
  supabase: SupabaseClient,
  title: string
): Promise<string> {
  const base = slugify(title);
  let candidate = base;
  let counter = 1;
  // RLS scopes the lookup to the current user's recipes; slugs are unique
  // per user (migration 012).
  for (;;) {
    const { data } = await supabase
      .from("recipes")
      .select("id")
      .eq("slug", candidate)
      .limit(1);
    if (!data || data.length === 0) return candidate;
    counter++;
    candidate = `${base}-${counter}`;
  }
}

export type AcceptResult = {
  /** New recipe id per payload key. */
  recipeIdByKey: Map<string, string>;
  /** Slug of the first accepted recipe (for navigation). */
  firstSlug: string | null;
  /** Everything copyShareImages needs afterwards. */
  images: {
    recipeId: string;
    thumbnail_url: string | null;
    gallery_images: string[];
  }[];
};

/**
 * Accept a share: create tags, recipes, ingredients, steps, tag links,
 * variation families, and serving groups in the recipient's account, then
 * mark the share accepted. On any failure, best-effort compensation deletes
 * everything created so a crash never leaves a partial bundle.
 *
 * Images are NOT copied here - rows initially point at the sender's public
 * URLs. Call copyShareImages afterwards to upgrade them (per-image fallback
 * to the sender URL on failure, by design).
 */
export async function acceptShare(
  deps: { supabase: SupabaseClient; genId: () => string },
  share: { id: string; from_email: string; payload: unknown }
): Promise<AcceptResult> {
  const { supabase, genId } = deps;
  const payload = share.payload as SharePayload;
  if (!payload || payload.version !== 1 || !Array.isArray(payload.recipes)) {
    throw new Error("Unsupported share payload");
  }

  // The original tables (recipes, tags) have no DEFAULT auth.uid() on
  // user_id, so every insert must carry it explicitly.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const userId = user.id;

  const createdTagIds: string[] = [];
  const createdRecipeIds: string[] = [];
  const createdGroupIds: string[] = [];

  try {
    // 1. Tags: match case-insensitively by name, create the rest.
    const { data: myTags } = await supabase.from("tags").select("id, name");
    const { toCreate, existingIdByName } = planTags(
      payload.recipes,
      myTags ?? []
    );
    const tagIdByName = new Map(existingIdByName);
    if (toCreate.length > 0) {
      const { data: newTags, error } = await supabase
        .from("tags")
        .insert(
          toCreate.map((t) => ({
            user_id: userId,
            name: t.name,
            category: t.category,
          }))
        )
        .select("id, name");
      if (error) throw error;
      for (const t of newTags ?? []) {
        createdTagIds.push(t.id);
        tagIdByName.set(t.name.toLowerCase(), t.id);
      }
    }

    // 2. Variation families: fresh ids on the recipient's side.
    const familyIdByKey = new Map<string, string>();
    for (const family of payload.families ?? []) {
      const familyId = genId();
      for (const key of family.members) familyIdByKey.set(key, familyId);
    }

    // 3. Recipes (rows point at sender image URLs for now).
    const sharedAt = new Date().toISOString();
    const recipeIdByKey = new Map<string, string>();
    let firstSlug: string | null = null;
    const images: AcceptResult["images"] = [];

    for (const r of payload.recipes) {
      const slug = await uniqueSlug(supabase, r.title);
      const { data: inserted, error } = await supabase
        .from("recipes")
        .insert({
          user_id: userId,
          slug,
          title: r.title,
          description: r.description,
          servings: r.servings,
          servings_max: r.servings_max,
          servings_type: r.servings_type,
          prep_time_minutes: r.prep_time_minutes,
          prep_time_minutes_max: r.prep_time_minutes_max,
          cook_time_minutes: r.cook_time_minutes,
          cook_time_minutes_max: r.cook_time_minutes_max,
          bake_time: r.bake_time,
          bake_time_max: r.bake_time_max,
          bake_time_unit: r.bake_time_unit,
          bake_temp: r.bake_temp,
          bake_temp_max: r.bake_temp_max,
          bake_temp_unit: r.bake_temp_unit,
          notes: r.notes,
          cook_notes: r.cook_notes,
          source_url: r.source_url,
          thumbnail_url: r.thumbnail_url,
          gallery_images: r.gallery_images,
          is_image_only: r.is_image_only,
          family_id: familyIdByKey.get(r.key) ?? null,
          variant_label: familyIdByKey.has(r.key) ? r.variant_label : null,
          status: "saved",
          original_snapshot: buildSharedSnapshot(r, sharedAt),
          shared_from: share.from_email,
          shared_at: sharedAt,
        })
        .select("id, slug")
        .single();
      if (error) throw error;

      createdRecipeIds.push(inserted.id);
      recipeIdByKey.set(r.key, inserted.id);
      if (!firstSlug) firstSlug = inserted.slug;
      images.push({
        recipeId: inserted.id,
        thumbnail_url: r.thumbnail_url,
        gallery_images: r.gallery_images,
      });

      if (r.ingredients.length > 0) {
        const { error: e } = await supabase.from("ingredients").insert(
          r.ingredients.map((i) => ({ ...i, recipe_id: inserted.id }))
        );
        if (e) throw e;
      }
      if (r.steps.length > 0) {
        const { error: e } = await supabase.from("steps").insert(
          r.steps.map((s) => ({ ...s, recipe_id: inserted.id }))
        );
        if (e) throw e;
      }
      const tagIds = r.tags
        .map((t) => tagIdByName.get(t.name.toLowerCase()))
        .filter((id): id is string => Boolean(id));
      if (tagIds.length > 0) {
        const { error: e } = await supabase.from("recipe_tags").insert(
          tagIds.map((tag_id) => ({ recipe_id: inserted.id, tag_id }))
        );
        if (e) throw e;
      }
    }

    // 4. Serving groups among the arrived recipes.
    for (const g of payload.groups ?? []) {
      const { data: group, error } = await supabase
        .from("serving_groups")
        .insert({ name: g.name, anchor_visibility: g.anchor_visibility })
        .select("id")
        .single();
      if (error) throw error;
      createdGroupIds.push(group.id);
      const { error: e } = await supabase.from("serving_group_recipes").insert(
        g.members.map((m) => ({
          group_id: group.id,
          recipe_id: recipeIdByKey.get(m.key)!,
          is_anchor: m.is_anchor,
          sort_order: m.sort_order,
        }))
      );
      if (e) throw e;
    }

    // 5. Mark accepted.
    const { error: e } = await supabase
      .from("recipe_shares")
      .update({ status: "accepted", responded_at: sharedAt })
      .eq("id", share.id);
    if (e) throw e;

    return { recipeIdByKey, firstSlug, images };
  } catch (err) {
    // Compensation: unwind everything created (children cascade off recipes).
    if (createdGroupIds.length > 0) {
      await supabase.from("serving_groups").delete().in("id", createdGroupIds);
    }
    if (createdRecipeIds.length > 0) {
      await supabase.from("recipes").delete().in("id", createdRecipeIds);
    }
    if (createdTagIds.length > 0) {
      await supabase.from("tags").delete().in("id", createdTagIds);
    }
    throw err;
  }
}

/**
 * Best-effort post-accept image copy: download each sender image and
 * re-upload into the recipient's storage, updating rows as copies land.
 * Any failure leaves that image pointing at the sender's public URL
 * (the accepted degradation mode). Step images are not copied - they stay
 * hot-linked; the gallery doesn't distinguish step photos today.
 */
export async function copyShareImages(
  deps: { supabase: SupabaseClient; userId: string },
  images: AcceptResult["images"]
): Promise<void> {
  const { supabase, userId } = deps;

  async function copyOne(url: string, tag: string): Promise<string | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      const contentType = res.headers.get("content-type") ?? "image/jpeg";
      const ext = contentType.includes("png")
        ? "png"
        : contentType.includes("webp")
          ? "webp"
          : "jpg";
      const path = `${userId}/shared-${Date.now()}-${tag}.${ext}`;
      const { error } = await supabase.storage
        .from("recipe-images")
        .upload(path, buf, { contentType });
      if (error) return null;
      return supabase.storage.from("recipe-images").getPublicUrl(path).data
        .publicUrl;
    } catch {
      return null;
    }
  }

  for (const item of images) {
    const updates: { thumbnail_url?: string; gallery_images?: string[] } = {};

    if (item.thumbnail_url) {
      const copied = await copyOne(item.thumbnail_url, `${item.recipeId}-thumb`);
      if (copied) updates.thumbnail_url = copied;
    }
    if (item.gallery_images.length > 0) {
      const copies = await Promise.all(
        item.gallery_images.map((url, i) =>
          copyOne(url, `${item.recipeId}-g${i}`)
        )
      );
      // Per-image fallback: keep the sender URL wherever the copy failed.
      const next = item.gallery_images.map((url, i) => copies[i] ?? url);
      if (copies.some(Boolean)) updates.gallery_images = next;
    }

    if (Object.keys(updates).length > 0) {
      await supabase.from("recipes").update(updates).eq("id", item.recipeId);
    }
  }
}
