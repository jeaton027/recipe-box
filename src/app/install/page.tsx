import Image from "next/image";
import Link from "next/link";

/**
 * Public install guide - exempted from the auth redirect in middleware so
 * it can be texted to family members who don't have accounts yet. Covers
 * Add to Home Screen plus the share-sheet Shortcut that stands in for
 * Android's native share-to-import.
 */
export const metadata = { title: "Install - Recipe Box" };

// iCloud link for the "Save to Recipe Box" Shortcut (Shortcuts app →
// share → Copy iCloud Link). Empty string shows a "coming soon" note
// instead of the install button - see docs/pwa.md.
const SHORTCUT_ICLOUD_URL = "https://www.icloud.com/shortcuts/eab565e9135549d19e151f13072deb58";

const shortcutSteps = [
  {
    title: "Add the shortcut",
    body: "Tap “Get the Shortcut” below, then “Add Shortcut”. One time only.",
  },
  {
    title: "Find a recipe anywhere",
    body: "In Safari, tap the Share button. In Instagram, tap the paper-plane under the post, then “Share to…”.",
  },
  {
    title: "Tap “Save to Recipe Box”",
    body: "It's in the list of apps in the share menu (scroll if needed). Recipe Box opens and starts importing - look it over, tweak anything, and save.",
  },
  {
    title: "Instagram posts: check the caption",
    body: "Instagram keeps recipes in the caption, so Recipe Box grabs it for you when it can - just review it and tap Import. If it couldn't be fetched, open the post at instagram.com in your browser and copy the caption there (the Instagram app blocks copying).",
  },
];

const steps = [
  {
    title: "Open this site in Safari",
    body: "If you're reading this in another app or browser, copy the link and open it in Safari first - that's where iPhone and iPad install apps from.",
  },
  {
    title: "Tap the Share button",
    body: "The square with an arrow pointing up, at the bottom of the screen (top right on iPad).",
  },
  {
    title: "Tap “Add to Home Screen”, then “Add”",
    body: "Scroll down the share menu a little to find it. Recipe Box now sits on your Home Screen like any other app.",
  },
];

export default function InstallPage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <div className="mb-8 flex items-center gap-4">
        <Image
          src="/icons/icon-192.png"
          alt="Recipe Box icon"
          width={64}
          height={64}
          className="rounded-2xl border border-border"
        />
        <div>
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            Install Recipe Box
          </h1>
          <p className="text-muted">For iPhone and iPad</p>
        </div>
      </div>

      <ol className="space-y-6">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-light font-semibold text-accent-dark">
              {i + 1}
            </span>
            <div>
              <h2 className="font-semibold">{step.title}</h2>
              <p className="text-sm text-muted">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <hr className="my-10 border-border" />

      <section>
        <h2 className="font-heading text-xl font-bold tracking-tight">
          Bonus: save recipes straight from Safari or Instagram
        </h2>
        <p className="mt-2 text-sm text-muted">
          Install the <strong>Save to Recipe Box</strong> shortcut once, and
          “Save to Recipe Box” appears in your share menu everywhere.
        </p>

        {SHORTCUT_ICLOUD_URL ? (
          <>
            <ol className="mt-5 space-y-5">
              {shortcutSteps.map((step, i) => (
                <li key={step.title} className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-light font-semibold text-accent-dark">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="text-sm text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <a
              href={SHORTCUT_ICLOUD_URL}
              className="mt-6 inline-block rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent-dark"
            >
              Get the Shortcut
            </a>
            <p className="mt-3 text-xs text-muted">
              Make sure you&apos;re signed in to Recipe Box first. The first
              time you use it, your phone may ask permission to open
              recipebox - allow it, that&apos;s the import kicking off.
            </p>
          </>
        ) : (
          <p className="mt-4 rounded-lg border border-border bg-accent-light/40 p-4 text-sm">
            Shortcut link coming soon - for now, copy the recipe&apos;s link,
            open Recipe Box, and paste it on the{" "}
            <Link href="/recipes/import" className="underline">
              Import page
            </Link>
            .
          </p>
        )}
      </section>

      <p className="mt-10 text-center text-sm text-muted">
        Already installed?{" "}
        <Link href="/" className="underline">
          Open your recipes
        </Link>
      </p>
    </main>
  );
}
