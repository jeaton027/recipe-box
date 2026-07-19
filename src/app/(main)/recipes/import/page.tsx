"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ImportForm from "@/components/recipes/ImportForm";

function ImportPageContent() {
  const router = useRouter();
  // ?url= comes from the iOS share-sheet Shortcut (see /install) - prefill
  // and start the import so sharing feels like the Android app's flow.
  const sharedUrl = useSearchParams().get("url") ?? "";

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="mb-2 flex items-baseline justify-between">
        <h1 className="font-heading text-2xl font-bold">Import Recipe</h1>
        <button
          onClick={() => router.push("/recipes/new")}
          className="rounded-md bg-accent-soft px-4 py-2 text-sm font-medium text-accent-dark transition-colors hover:bg-accent-light"
        >
          From Scratch
        </button>
      </div>
      <div className="mb-8 flex items-baseline justify-between">
        <p className="text-sm text-muted">
          Import from a URL or paste recipe text directly.
        </p>
        <p className="text-xs text-muted">
          Manually enter recipe details.
        </p>
      </div>
      <ImportForm initialUrl={sharedUrl} autoStart={Boolean(sharedUrl)} />
    </div>
  );
}

export default function ImportPage() {
  // useSearchParams requires a Suspense boundary for prerendering.
  return (
    <Suspense fallback={null}>
      <ImportPageContent />
    </Suspense>
  );
}
