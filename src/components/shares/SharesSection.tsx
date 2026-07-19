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

/**
 * Profile-page sharing hub (README "Recipe Sharing"):
 *  - "Shared with you": pending shares with sender, message, and the full
 *    recipe list; Accept copies the whole bundle, Decline copies nothing.
 *    Recently accepted shares stay listed so the recipient can revisit
 *    what arrived and hand-delete individual recipes.
 *  - "Sent": outgoing shares with status; pending ones can be cancelled.
 */
export default function SharesSection({ email }: { email: string }) {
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
      .order("created_at", { ascending: false });
    setShares((data ?? []) as RecipeShare[]);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const inbox = (shares ?? []).filter((s) => s.to_email === me);
  const pending = inbox.filter((s) => s.status === "pending");
  const acceptedHistory = inbox.filter((s) => s.status === "accepted").slice(0, 5);
  const sent = (shares ?? []).filter((s) => s.from_email === me);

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
    setBusyId(null);
  }

  async function handleCancel(share: RecipeShare) {
    setBusyId(share.id);
    setError(null);
    const { error: e } = await supabase
      .from("recipe_shares")
      .delete()
      .eq("id", share.id);
    if (e) setError(e.message);
    await load();
    setBusyId(null);
  }

  // Hide the whole section only when there's provably nothing to show.
  if (shares !== null && inbox.length === 0 && sent.length === 0) return null;

  return (
    <section className="mb-8 rounded-lg border border-border bg-white p-5">
      <h2 className="font-heading text-lg font-semibold">Recipe Sharing</h2>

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

      {/* ── Shared with you ── */}
      {(pending.length > 0 || acceptedHistory.length > 0) && (
        <div className="mt-4">
          <p className="text-sm font-medium text-foreground">Shared with you</p>

          {pending.map((share) => (
            <div
              key={share.id}
              className="mt-2 rounded-md border border-accent-light bg-accent-light/20 p-3"
            >
              <p className="text-sm text-foreground">
                <strong>{share.from_email}</strong> shared{" "}
                {titlesOf(share).length}{" "}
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
                  className="rounded-md border border-border px-3 py-1 text-sm text-muted transition-colors hover:text-foreground disabled:opacity-50"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}

          {acceptedHistory.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted">
                Previously accepted ({acceptedHistory.length})
              </summary>
              {acceptedHistory.map((share) => (
                <div key={share.id} className="mt-1.5 rounded-md border border-border p-2.5">
                  <p className="text-xs text-muted">
                    From <strong>{share.from_email}</strong>
                    {share.responded_at &&
                      ` · ${new Date(share.responded_at).toLocaleDateString()}`}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {titlesOf(share).join(", ")}
                  </p>
                </div>
              ))}
            </details>
          )}
        </div>
      )}

      {/* ── Sent ── */}
      {sent.length > 0 && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="text-sm font-medium text-foreground">Sent</p>
          {sent.map((share) => (
            <div
              key={share.id}
              className="mt-2 flex items-center justify-between gap-2 rounded-md border border-border p-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm text-foreground">
                  To <strong>{share.to_email}</strong> ·{" "}
                  {titlesOf(share).length}{" "}
                  {titlesOf(share).length === 1 ? "recipe" : "recipes"}
                </p>
                <p className="text-xs text-muted">
                  {new Date(share.created_at).toLocaleDateString()} ·{" "}
                  <span
                    className={
                      share.status === "accepted"
                        ? "text-green-700"
                        : share.status === "declined"
                          ? "text-red-600"
                          : ""
                    }
                  >
                    {share.status}
                  </span>
                </p>
              </div>
              {share.status === "pending" && (
                <button
                  type="button"
                  onClick={() => handleCancel(share)}
                  disabled={busyId !== null}
                  className="shrink-0 rounded-md border border-border px-2.5 py-1 text-xs text-muted transition-colors hover:text-red-600 disabled:opacity-50"
                >
                  Cancel
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
