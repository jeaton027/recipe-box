"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RecipeShare } from "@/lib/types/database";
import { type SharePayload } from "@/lib/recipe-sharing";
import {
  emitSharesChanged,
  useOnSharesChanged,
} from "@/lib/hooks/use-shares-changed";

/**
 * Profile-page sharing history (README "Recipe Sharing"), near the bottom
 * of the page:
 *  - "Shared with you": incoming shares you've already accepted or
 *    declined, so you can revisit what arrived and from whom.
 *  - "Sent": outgoing shares with status; pending ones can be cancelled.
 * Pending INCOMING shares are not here — they surface in
 * PendingSharesNotice at the top of the profile, and land in this history
 * once answered.
 */
export default function SharesSection({ email }: { email: string }) {
  const supabase = createClient();
  const me = email.toLowerCase();

  const [shares, setShares] = useState<RecipeShare[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  useOnSharesChanged(load);

  const inbox = (shares ?? []).filter((s) => s.to_email === me);
  const history = inbox
    .filter((s) => s.status === "accepted" || s.status === "declined")
    .slice(0, 10);
  const sent = (shares ?? []).filter((s) => s.from_email === me);

  function titlesOf(share: RecipeShare): string[] {
    const p = share.payload as SharePayload | null;
    return p?.recipes?.map((r) => r.title) ?? [];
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
    emitSharesChanged();
    setBusyId(null);
  }

  // Hide the whole section only when there's provably nothing to show.
  if (shares !== null && history.length === 0 && sent.length === 0) return null;

  return (
    <section className="mb-8 rounded-lg border border-border bg-white p-5">
      <h2 className="font-heading text-lg font-semibold">Recipe Sharing</h2>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      {/* ── Shared with you: answered history ── */}
      {history.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium text-foreground">Shared with you</p>
          {history.map((share) => (
            <div
              key={share.id}
              className="mt-1.5 rounded-md border border-border p-2.5"
            >
              <p className="text-xs text-muted">
                From <strong>{share.from_email}</strong>
                {share.responded_at &&
                  ` · ${new Date(share.responded_at).toLocaleDateString()}`}{" "}
                ·{" "}
                <span
                  className={
                    share.status === "accepted"
                      ? "text-green-700"
                      : "text-red-600"
                  }
                >
                  {share.status}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {titlesOf(share).join(", ")}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* ── Sent ── */}
      {sent.length > 0 && (
        <div
          className={`mt-4 ${history.length > 0 ? "border-t border-border pt-4" : ""}`}
        >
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
