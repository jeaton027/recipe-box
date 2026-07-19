# Recipe Box

A personal recipe organizer PWA - gather recipes from the web, Instagram, and manual entry into one searchable collection.

## Recipe Sharing

Users can share recipes directly with each other, addressed by email - like
handing over a recipe card, not linking live data.

- **Copy, not sync**: the share is a frozen snapshot (`recipe_shares.payload`);
  later edits by the sender never propagate. Accept inserts fresh rows owned
  by the recipient, keeping everything RLS-pure with no server code.
- **What's shared**: all hard data (title, ingredients, steps, times,
  servings, author notes, source, images) plus tags matched-or-created by
  name on the recipient's side. Cook's notes are governed by a three-way
  control: share none (default), share all, or share selected - with a
  per-recipe checkbox when "selected" is chosen.
- **Bundles**: the share sheet lists the recipe's variations and served-with
  groups with per-member checkboxes. Connections are recreated among the
  recipes actually included; groups reduced to one member are dropped.
- **Inbox + Sent**: shares land in "Shared with you" (Profile) with the
  sender, message, and the full recipe list. Accept takes the whole bundle
  (individual recipes can be deleted afterward); decline copies nothing.
  Senders see a "Sent" list with per-share status and can cancel while
  pending. If an image fails to copy on accept, the recipient's copy falls
  back to the sender's public URL rather than failing the accept.
- **Provenance**: accepted recipes record `shared_from` + `shared_at`, get a
  fresh original snapshot (source `"shared"`), and images are copied into the
  recipient's own storage so their copy is fully independent.

## Tech Stack

- **Next.js 14+** (App Router, TypeScript)
- **Supabase** (Postgres, Auth, Storage)
- **Tailwind CSS**
- **Vercel** (deployment)

## Getting Started

### 1. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Run `supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor
3. Create a storage bucket named `recipe-images` (Storage → New Bucket → Public: on)

### 2. Configure environment

```bash
cp .env.local.example .env.local
```

Fill in your Supabase project URL and anon key from the Supabase dashboard (Settings → API).

### 3. Install and run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project Structure

```
src/
├── app/                  # Next.js App Router pages
├── components/
│   ├── layout/           # Navbar, MobileNav
│   ├── recipes/          # RecipeCard, RecipeGrid, RecipeForm
│   └── ui/               # ImageUpload, shared primitives
├── lib/
│   ├── supabase/         # Browser + server clients, middleware
│   └── types/            # TypeScript types for all DB tables
supabase/
└── migrations/           # SQL schema, RLS policies, seed data
docs/                     # Project spec and architecture diagrams
```
