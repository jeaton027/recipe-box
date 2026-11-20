# PWA notes

## How it works

- [public/manifest.webmanifest](../public/manifest.webmanifest) + apple-touch-icon
  make the app installable ("Add to Home Screen" on iOS Safari).
- [public/sw.js](../public/sw.js) is a hand-rolled service worker (Next 16 runs
  Turbopack, so webpack-based SW plugins like `@serwist/next` don't apply).
  Runtime caching only:
  - **Navigations**: network-first; successful non-redirect pages are cached
    (max 60), falling back to the cached copy of that URL, then an inline
    "You're offline" page synthesized inside the worker.
  - **`/_next/static`**: cache-first (content-hashed).
  - **Images**: cache-first, capped at 100 entries, oldest evicted.
  - **`/api/*`**: never intercepted.
- **WebKit gotcha** (verified in the iOS Simulator): serving a *cached
  response from a different URL* for a navigation - the classic
  "serve /offline for any cache miss" pattern - makes iOS Safari show its
  network-error page. Same-URL cached replay and synthetic string-bodied
  Responses both work fine, which is why the offline fallback is inline HTML
  in sw.js rather than a cached app route.
- Registered by `src/components/pwa/PWARegister.tsx` (production only).
- `sw.js` and `manifest.webmanifest` are exempted from the auth middleware,
  and `/install` is a public page.
- `sw.js` is served with `Cache-Control: max-age=0, must-revalidate`
  (see next.config.ts) so updates and the kill switch roll out immediately.

## Updating

Deploys roll out silently: on next launch the browser fetches `sw.js`, sees
it changed, installs and activates it (`skipWaiting` + `clients.claim`).
If you change the cache layout, bump `VERSION` in `sw.js` - old caches are
deleted on activate.

## Kill switch

If a shipped worker misbehaves (stale pages that won't clear, broken offline
behavior), **do not debug in place** - replace it:

```bash
cp public/sw-kill.js public/sw.js
git commit -am "chore: service worker kill switch" && git push
```

On each user's next launch the kill-switch worker installs, deletes all
caches, unregisters itself, and reloads the app from the network. Once the
underlying bug is fixed, restore a corrected `sw.js` and deploy again.

## "Save to Recipe Box" iOS Shortcut

iOS PWAs can't register as share-sheet targets, so a Shortcut stands in for
the Android app's share-to-import flow. `/recipes/import?url=<link>` prefills
and auto-starts the import.

Build it once in the Shortcuts app (on any iPhone/iPad, or the simulator):

1. New Shortcut → rename to **Save to Recipe Box**.
2. Shortcut settings (ⓘ) → enable **Show in Share Sheet** → set accepted
   types to **URLs** and **Text**. The editor should read "Receives URLs
   and Text from Share Sheet".
3. Add action **URL Encode** (a Text action), encoding **Shortcut Input**.
   This protects shared links that carry their own query strings
   (Instagram's `?igsh=...` etc.) from splitting our `?url=` parameter.
4. Add action **Open URL**, set to exactly this — the **production** domain,
   never localhost:

   ```
   https://recipe-box-umber.vercel.app/recipes/import?url=
   ```

   followed by the **URL Encoded Text** variable. Insert it as a variable
   chip (from the variable picker) — typed-out text won't substitute.
5. Share the Shortcut → **Copy iCloud Link**, then put that link in
   `SHORTCUT_ICLOUD_URL` at the top of `src/app/install/page.tsx`. The link
   is a **snapshot**: edit the shortcut later and you must re-share and
   update this constant, or family members keep installing the old version.

## Testing

Service worker only registers in production builds:

```bash
npm run build && npm run start
```

Then test in the iOS Simulator (Safari → share → Add to Home Screen).

**Testing offline against a local server: kill the server** (`Ctrl+C` /
`lsof -ti :3000 | xargs kill`), don't turn off the Mac's Wi-Fi. The
simulator reaches localhost without Wi-Fi, so Wi-Fi-off creates a state
that can't happen on a real phone: the app server responds but Supabase is
unreachable, every page auth-redirects to /login, and sign-in itself fails.
Real devices offline lose the server too, which is what the service worker
handles. (Testing against the Vercel preview URL, Wi-Fi-off is fine — the
server really is unreachable then.)

