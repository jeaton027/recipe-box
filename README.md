# Recipe Box

A personal recipe organizer to collect recipes from the web, Instagram, and
by manual entry into one searchable collection. Runs as a website, an
installable PWA on iPhone/iPad, and has a companion Android app
([recipe-box-app](https://github.com/jeaton027/recipe-box-app)) that shares
the same Supabase backend.

## Features

### Recipes

- Structured recipes: ingredients with quantities/units, ordered steps with
  optional section headers, servings (single value or range), prep/cook/bake
  times, bake temperature, freeform notes, source URL, and a photo gallery
  with a designated thumbnail.
- Status tracking: every recipe is Not Made, Made, or a Favorite. Cooking a
  recipe stamps `last_cooked_at` and increments a cook count, which powers
  the "Recently Made" rail and the "Most made" sort.
- Servings multiplier: scale ingredient quantities up or down; chosen
  multiplier carries into Cook Mode.
- Original snapshot: imported recipes keep a frozen copy of what was
  originally scraped, viewable side-by-side after edits. Auto-saves upon first
  save, or can 'lock-in' and continue editing during first upload.
- Print / save as PDF with a clean, chrome-free layout.

### Import

- **URL import**: paste a link (or share one from the mobile apps) and a
  server-side route parses the page's structured recipe data, with fallbacks
  for common recipe-plugin markup. Page images are offered for selection,
  and the source URL is always kept.
- **Paste text**: a heuristic parser turns plain recipe text 
   into structured fields.
- **Image only**: a recipe can be just a title, tags, and photos of a
  handwritten card or cookbook page.
- **Instagram**: paste a post URL and the server scrapes the post's public
  meta tags for the thumbnail and caption (no Instagram API); the caption
  auto-fills for parsing when available, with manual paste as fallback.


### Cook Mode

A minimal full-screen view for actually cooking: upsized type, bake info up
top, a wake lock so the screen stays on, and an autosaving Cook's Notes
sheet for margin scribbles. On tablet landscape and desktop it becomes a
two-column spread - ingredients pinned left, steps scrolling right. Entering
Cook Mode is what marks a recipe as cooked.

### Search & browse

- Multi-word search across titles, ingredient names, and tag names - every
  word must match somewhere, but each can match in a different field.
- Filter panel with multi-tag selection and status buckets (All / Not Made /
  Made / Favorites); filters apply on Done rather than live.
- Sorts: A-Z, Z-A, recently added, oldest, recently cooked, most made.
- Browse-by-tag pages grouped by category (meal type, cuisine, dish type,
  occasion, dietary, ingredient, method, baked goods, season, custom), each
  with a photo-grid or title-list view.
- Tags are managed on the profile page (create, rename, delete) and edited
  inline on any recipe.

### Organizing

Four distinct grouping features:

| Feature        | Meaning                            |
|----------------|------------------------------------|
| Variations     | Same dish, different versions      |
| Menus          | Event / meal plans                 |
| Collections    | Custom groupings for any purpose   |
| Served With    | Recipes that pair, combine, or go together |

- **Variations** lives under one family - pills switch between versions, and
  a Compare view lays recipes out side-by-side, each column with its own
  servings multiplier.
- **Menus** also drive the "Related" rail on recipe pages: recipes that
  appear together in menus are suggested alongside each other, and each
  recipe lists the menus and collections it appears in.
- **Served With** groups are non-transitive by design: linking a side to 
  bases (eg. three mains each served with the same side) doesn't link the mains
  to each other.

### Recipe Sharing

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
- **Notifications + history**: pending shares surface in a "Shared with you"
  notice at the top of the profile with the sender, message, and full recipe
  list. Accept takes the whole bundle (individual recipes can be deleted
  afterward); decline copies nothing. Answered shares move into the Recipe
  Sharing history lower on the page, alongside a "Sent" list with per-share
  status and cancel-while-pending. If an image fails to copy on accept, the
  recipient's copy falls back to the sender's public URL rather than
  failing the accept.
- **Provenance**: accepted recipes record `shared_from` + `shared_at`, get a
  fresh original snapshot (source `"shared"`), and images are copied into the
  recipient's own storage so their copy is fully independent.

### Homepage

Horizontally scrolling rails, each with a view-all link: a seasonal pick
(roating selections with the current season's tag), Current Lineup (recipes 
planned to make soon — cleared when you enter Cook Mode),
Recently Made, Recently Added, and Try Something New (a daily shuffle of
not-yet-made recipes).

### PWA (iPhone / iPad)

The site installs to the home screen via Safari's Add to Home Screen and
runs standalone - no browser chrome, with in-app back buttons where the
browser's would have been.

- **Offline**: a hand-rolled service worker caches pages as you view them
  (capped, oldest-evicted, images included), so recently opened recipes are
  readable with no connection; everything else gets an offline page.
  Updates roll out silently on next launch, and a kill-switch worker is kept
  in the repo (see `docs/pwa.md`).
- **Install flow**: an in-app banner guides iOS Safari users, and `/install`
  is a public step-by-step page.
- **Share-sheet import**: iOS PWAs can't register as share targets, so an
  iOS Shortcut sends shared URLs to `/recipes/import?url=...`, which
  auto-starts the import - mirroring the Android app's native share intent.

### Internal tooling

- `npm run parse-recipe` - CLI for testing the recipe text parser.
- `/labeling` - an internal tool for labeling parser output against real
  pages, exported as a dataset for evaluating parser changes.

## Tech Stack

- **Next.js 16** (App Router, TypeScript)
- **Supabase** (Postgres, Auth, Storage - row-level security throughout)
- **Tailwind CSS**
- **Vercel** (deployment)

## Getting Started

### 1. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Run the files in `supabase/migrations/` **in order** in the SQL Editor
3. Create a storage bucket named `recipe-images` (Storage → New Bucket → Public: on)
4. Authentication → URL Configuration: set **Site URL** to the deployed
   origin (not `localhost`) and add both the deployed and local callbacks to
   **Redirect URLs**. Site URL is what confirmation and password-reset emails
   link to, so a localhost value silently breaks signup for everyone but you.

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

Note: the service worker (offline support) only registers in production
builds. To exercise PWA behavior locally, use `npm run build && npm run start`.

## Project Structure

```
src/
├── app/                  # Next.js App Router pages
│   ├── (main)/           # Standard app chrome (nav, footer, mobile tabs)
│   ├── (cook)/           # Cook Mode - minimal full-screen layout
│   ├── install/          # Public PWA install guide
│   └── api/              # Import/parse routes (server-side scraping)
├── components/
│   ├── recipes/          # Cards, forms, overlays, variation/compare UI
│   ├── shares/           # Pending-share notice + sharing history
│   ├── pwa/              # Service-worker registration, install banner
│   └── shared/           # OverlayShell and other primitives
├── lib/
│   ├── supabase/         # Browser + server clients, auth middleware
│   ├── parsers/          # Recipe/ingredient/text parsing
│   └── utils/            # Search, sorting, slugs, quantity formatting
public/
├── sw.js                 # Hand-rolled service worker (+ sw-kill.js)
└── manifest.webmanifest  # PWA manifest + icons
supabase/
└── migrations/           # SQL schema, RLS policies (run in order)
docs/                     # Project spec, PWA notes, architecture diagrams
```
