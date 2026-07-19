export type OriginalSnapshotIngredient = {
  name: string;
  quantity: number | null;
  quantity_max: number | null;
  unit: string | null;
  sort_order: number;
};

export type OriginalSnapshotStep = {
  instruction: string;
  sort_order: number;
};

export type OriginalSnapshot = {
  captured_at: string; // ISO timestamp
  source: "url_import" | "variation_copy" | "manual" | "shared";
  source_url: string | null;
  title: string;
  description: string | null;
  servings: number | null;
  servings_max: number | null;
  servings_type: string | null;
  prep_time_minutes: number | null;
  prep_time_minutes_max: number | null;
  cook_time_minutes: number | null;
  cook_time_minutes_max: number | null;
  notes: string | null;
  ingredients: OriginalSnapshotIngredient[];
  steps: OriginalSnapshotStep[];
};

export type Recipe = {
  id: string;
  user_id: string;
  slug: string;
  title: string;
  description: string | null;
  servings: number | null;
  servings_max: number | null;
  servings_type: string | null;
  prep_time_minutes: number | null;
  prep_time_minutes_max: number | null;
  cook_time_minutes: number | null;
  cook_time_minutes_max: number | null;
  notes: string | null;
  /**
   * User's running journal kept while cooking. Distinct from `notes`,
   * which holds recipe-author/source tips. Edited via the Cook Mode
   * bottom sheet and the detail-page "Cook's Notes" section.
   */
  cook_notes: string | null;
  source_url: string | null;
  thumbnail_url: string | null;
  gallery_images: string[] | null;
  bake_time: number | null;
  bake_time_max: number | null;
  bake_time_unit: string | null;
  bake_temp: number | null;
  bake_temp_max: number | null;
  bake_temp_unit: string | null;
  is_image_only: boolean;
  family_id: string | null;
  variant_label: string | null;
  status: "saved" | "tried" | "favorite";
  original_snapshot: OriginalSnapshot | null;
  last_cooked_at: string | null;
  /** Times made: +1 per Cook Mode entry (stamp_cooked, 018); seeded to 1 when
   *  a saved recipe is first marked tried (trigger, 019).
   *  Powers the "Most made" sort. */
  cook_count: number;
  /** "Current Lineup" membership - quick bucket of "recipes to make soon".
   *  Toggled via SaveMenu. Auto-cleared on Cook Mode entry so the lineup
   *  self-empties as recipes get made. Surfaces in a dedicated row on
   *  the homepage. */
  in_lineup: boolean;
  /** Attribution when this recipe arrived via a share (sender email + when). */
  shared_from: string | null;
  shared_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Ingredient = {
  id: string;
  recipe_id: string;
  name: string;
  quantity: number | null;
  quantity_max: number | null;
  unit: string | null;
  sort_order: number;
};

export type Step = {
  id: string;
  recipe_id: string;
  instruction: string;
  image_url: string | null;
  sort_order: number;
};

export type RecipeImage = {
  id: string;
  recipe_id: string;
  image_url: string;
  caption: string | null;
  sort_order: number;
};

export type TagCategory =
  | "meal_type"
  | "season"
  | "cuisine"
  | "dietary"
  | "method"
  | "occasion"
  | "ingredient"
  | "dish_type"
  | "baked_goods"
  | "custom";

export type Tag = {
  id: string;
  user_id: string;
  name: string;
  category: TagCategory;
};

export type RecipeTag = {
  recipe_id: string;
  tag_id: string;
};

export type Collection = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  created_at: string;
};

export type CollectionRecipe = {
  collection_id: string;
  recipe_id: string;
  sort_order: number;
};

/** "Served with" serving group - recipes that together form one plate/dish.
 *  See docs/served-with-spec.md. Roles live on the junction; the "served
 *  with" links are derived at read time by lib/served-with.ts. */
export type ServingGroup = {
  id: string;
  user_id: string;
  name: string | null;
  anchor_visibility: "mutual" | "leaves_to_anchor" | "anchor_to_leaves";
  created_at: string;
  updated_at: string;
};

export type ServingGroupRecipe = {
  group_id: string;
  recipe_id: string;
  is_anchor: boolean;
  sort_order: number;
};

/** A recipe share between users - frozen payload snapshot, copy-not-sync.
 *  See README "Recipe Sharing" and lib/recipe-sharing.ts. */
export type RecipeShare = {
  id: string;
  from_user_id: string;
  from_email: string;
  to_email: string;
  payload: unknown; // SharePayload (versioned) - typed in lib/recipe-sharing.ts
  message: string | null;
  status: "pending" | "accepted" | "declined";
  created_at: string;
  responded_at: string | null;
};

// Composite types for queries
export type RecipeWithDetails = Recipe & {
  ingredients: Ingredient[];
  steps: Step[];
  images: RecipeImage[];
  tags: Tag[];
};

export type RecipeFormData = {
  title: string;
  description?: string;
  servings?: number;
  prep_time_minutes?: number;
  prep_time_minutes_max?: number;
  cook_time_minutes?: number;
  cook_time_minutes_max?: number;
  notes?: string;
  source_url?: string;
  is_image_only?: boolean;
  ingredients: Omit<Ingredient, "id" | "recipe_id">[];
  steps: Omit<Step, "id" | "recipe_id">[];
  tag_ids: string[];
};
