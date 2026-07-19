-- "Served with" serving groups: recipes that together form one plate/dish.
-- See docs/served-with-spec.md for the full design.
--
-- Each membership has a role (is_anchor). Two members are "served with"
-- each other iff at least one is an anchor (leaf<->leaf never connects).
-- anchor_visibility controls which pages display anchor<->leaf links:
--   mutual           - both pages show each other
--   leaves_to_anchor - leaf pages show the anchor; anchor page stays clean
--   anchor_to_leaves - anchor page lists leaves; leaves don't back-link
-- Group is the source of truth; "served with" is derived at read time.

CREATE TABLE serving_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
  name text,  -- optional; null → display label derives from anchor title
  anchor_visibility text NOT NULL DEFAULT 'mutual'
    CHECK (anchor_visibility IN ('mutual', 'leaves_to_anchor', 'anchor_to_leaves')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE serving_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own serving groups" ON serving_groups
  FOR ALL USING (auth.uid() = user_id);

-- Junction (PK enforces no duplicate recipe per group)
CREATE TABLE serving_group_recipes (
  group_id uuid REFERENCES serving_groups ON DELETE CASCADE,
  recipe_id uuid REFERENCES recipes ON DELETE CASCADE,
  is_anchor boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, recipe_id)
);

-- Fast "which groups is this recipe in" lookup (the read rule's entry point)
CREATE INDEX serving_group_recipes_recipe_idx ON serving_group_recipes(recipe_id);

ALTER TABLE serving_group_recipes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own serving group recipes" ON serving_group_recipes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM serving_groups WHERE serving_groups.id = group_id AND serving_groups.user_id = auth.uid())
  );
