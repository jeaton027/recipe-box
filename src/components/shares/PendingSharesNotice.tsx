"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { RecipeShare } from "@/lib/types/database";
import {
  acceptShare,
  copyShareImages,
  type SharePayload,
} from "@/lib/recipe-sharing";
import {
  emitSharesChanged,
  useOnSharesChanged,
} from "@/lib/hooks/use-shares-changed";

/**
 * "Shared with you" notification at the top of the profile page: pending
 * incoming shares only, with Accept / Decline. Once answered, a share
 * disappears from here and shows up in the Recipe Sharing history section
 * near the bottom of the page (SharesSection).
 */
export default function PendingSharesNotice({ email }: { email: string }) {
  const supabase = createClient();
  const router = useRouter();
  const me = email.toLowerCase();

  const [shares, setShares] = useState<RecipeShare[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [acceptedSlug, setAcceptedSlug] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("recipe_shares")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });
    setShares((data ?? []) as RecipeShare[]);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);
  useOnSharesChanged(load);

  const pending = (shares ?? []).filter((s) => s.to_email === me);

  function titlesOf(share: RecipeShare): string[] {
    const p = share.payload as SharePayload | null;
    return p?.recipes?.map((r) => r.title) ?? [];
  }

  function notesCount(share: RecipeShare): number {
    const p = share.payload as SharePayload | null;
    return p?.recipes?.filter((r) => r.cook_notes).length ?? 0;
  }

  async function handleAccept(share: RecipeShare) {
    setBusyId(share.id);
    setBusyLabel("Adding recipes…");
    setError(null);
    try {
      const result = await acceptShare(
        { supabase, genId: () => crypto.randomUUID() },
        share
      );
      setBusyLabel("Copying photos…");
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await copyShareImages({ supabase, userId: user.id }, result.images);
      }
      setAcceptedSlug(result.firstSlug);
      await load();
      emitSharesChanged();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to accept share");
    } finally {
      setBusyId(null);
      setBusyLabel("");
    }
  }

  async function handleDecline(share: RecipeShare) {
    setBusyId(share.id);
    setError(null);
    const { error: e } = await supabase
      .from("recipe_shares")
      .update({ status: "declined", responded_at: new Date().toISOString() })
      .eq("id", share.id);
    if (e) setError(e.message);
    await load();
    emitSharesChanged();
    setBusyId(null);
  }

  if (pending.length === 0 && !acceptedSlug && !error) return null;

  return (
    <section className="mb-8 rounded-lg border border-accent-soft bg-accent-light/30 p-5">
      <h2 className="font-heading text-lg font-semibold">Shared with you</h2>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {acceptedSlug && (
        <p className="mt-2 text-sm text-green-700">
          Added to your box.{" "}
          <Link href={`/recipes/${acceptedSlug}`} className="underline">
            View the first recipe
          </Link>
          . You can delete any you don&apos;t want from their pages.
        </p>
      )}

      {pending.map((share) => (
        <div
          key={share.id}
          className="mt-3 rounded-md border border-accent-light bg-white p-3"
        >
          <p className="text-sm text-foreground">
            <strong>{share.from_email}</strong> shared {titlesOf(share).length}{" "}
            {titlesOf(share).length === 1 ? "recipe" : "recipes"}
          </p>
          {share.message && (
            <p className="mt-1 text-sm italic text-muted">
              &ldquo;{share.message}&rdquo;
            </p>
          )}
          <ul className="mt-1.5 list-inside list-disc text-sm text-muted">
            {titlesOf(share).map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
          {notesCount(share) > 0 && (
            <p className="mt-1 text-xs text-muted">
              Includes cook&apos;s notes for {notesCount(share)}{" "}
              {notesCount(share) === 1 ? "recipe" : "recipes"}
            </p>
          )}
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => handleAccept(share)}
              disabled={busyId !== null}
              className="rounded-md bg-accent px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:opacity-50"
            >
              {busyId === share.id ? busyLabel || "Working…" : "Accept"}
            </button>
            <button
              type="button"
              onClick={() => handleDecline(share)}
              disabled={busyId !== null}
              className="rounded-md border border-border bg-white px-3 py-1 text-sm text-muted transition-colors hover:text-foreground disabled:opacity-50"
            >
              Decline
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
