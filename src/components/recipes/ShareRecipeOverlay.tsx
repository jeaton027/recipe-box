"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import OverlayShell from "@/components/shared/OverlayShell";
import {
  buildSharePayload,
  fetchShareCandidates,
  fetchRecipesForShare,
  sendShare,
  type ShareCandidateGroup,
  type ShareSourceRecipe,
} from "@/lib/recipe-sharing";
import { generateRecipePdf } from "@/lib/pdf/generate-recipe-pdf";

type Props = {
  open: boolean;
  onClose: () => void;
  recipeId: string;
  recipeTitle: string;
};

/**
 * "Share Recipe" sheet (README "Recipe Sharing").
 *
 * Bundle builder: the recipe itself is always included; its variation
 * family and served-with groups appear as optional includes with
 * per-member checkboxes (unchecked by default - sharing is opt-in).
 * Cook's notes are never shared through this flow — a user who wants
 * those included should use the browser's print page instead.
 */
export default function ShareRecipeOverlay({
  open,
  onClose,
  recipeId,
  recipeTitle,
}: Props) {
  const supabase = createClient();

  const [familyMembers, setFamilyMembers] = useState<
    { id: string; title: string; variant_label: string | null }[]
  >([]);
  const [groups, setGroups] = useState<
    (ShareCandidateGroup & { memberTitles: Record<string, string> })[]
  >([]);
  const [details, setDetails] = useState<Map<string, ShareSourceRecipe>>(
    new Map()
  );
  const [loaded, setLoaded] = useState(false);

  const [included, setIncluded] = useState<Set<string>>(new Set([recipeId]));
  const [toEmail, setToEmail] = useState("");
  const [message, setMessage] = useState("");

  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Share mode — "user" sends via the Supabase inbox (existing flow),
  // "pdf" downloads a printable PDF of just this recipe.
  const [mode, setMode] = useState<"user" | "pdf">("user");
  const [downloading, setDownloading] = useState(false);
  // Default on: the PDF is normally kept as a reference, where the image
  // helps. User can uncheck for a print-friendly text-only output.
  const [includeImage, setIncludeImage] = useState(true);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoaded(false);
    setIncluded(new Set([recipeId]));
    setSentTo(null);
    setError(null);
    setMode("user");
    setIncludeImage(true);

    (async () => {
      try {
        const candidates = await fetchShareCandidates(supabase, recipeId);
        const allIds = [
          recipeId,
          ...candidates.familyMembers.map((m) => m.id),
          ...candidates.groups.flatMap((g) =>
            g.members.map((m) => m.recipeId)
          ),
        ];
        const detailRows = await fetchRecipesForShare(supabase, [
          ...new Set(allIds),
        ]);
        if (cancelled) return;
        setFamilyMembers(candidates.familyMembers);
        setGroups(candidates.groups);
        setDetails(new Map(detailRows.map((r) => [r.id, r])));
        setLoaded(true);
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Failed to load");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, recipeId]);

  function toggleIncluded(id: string) {
    if (id === recipeId) return; // the shared recipe itself is fixed
    setIncluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const emailValid = /\S+@\S+\.\S+/.test(toEmail.trim());

  async function handleDownloadPdf() {
    if (downloading) return;
    setError(null);
    setDownloading(true);
    try {
      // Pull the full recipe plus its ingredients and steps. We query
      // the recipes table directly rather than reuse the share-payload
      // helpers because the PDF needs raw fields (bake_temp, source_url,
      // etc.) that the share payload strips.
      const [{ data: rec, error: recErr }, { data: ings }, { data: steps }] =
        await Promise.all([
          supabase.from("recipes").select("*").eq("id", recipeId).single(),
          supabase
            .from("ingredients")
            .select("*")
            .eq("recipe_id", recipeId)
            .order("sort_order"),
          supabase
            .from("steps")
            .select("*")
            .eq("recipe_id", recipeId)
            .order("sort_order"),
        ]);
      if (recErr || !rec) throw recErr ?? new Error("Recipe not found");

      await generateRecipePdf(rec, ings ?? [], steps ?? [], { includeImage });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't build PDF");
    } finally {
      setDownloading(false);
    }
  }

  async function handleSend() {
    if (!emailValid || sending) return;
    setSending(true);
    setError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email) throw new Error("Not signed in");

      const payload = buildSharePayload({
        recipes: [...details.values()],
        includedIds: [...included],
        // Cook's notes are intentionally excluded from all share payloads.
        // If the sender wants them included, they can print the detail page.
        cookNotesMode: "none",
        cookNotesSelectedIds: [],
        families:
          familyMembers.length > 0
            ? [[recipeId, ...familyMembers.map((m) => m.id)]]
            : [],
        groups,
      });
      await sendShare(supabase, {
        fromEmail: user.email,
        toEmail,
        message: message.trim() || null,
        payload,
      });
      setSentTo(toEmail.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send");
    } finally {
      setSending(false);
    }
  }

  const checkboxRow = (
    id: string,
    label: string,
    sublabel?: string | null
  ) => (
    <label
      key={id}
      className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-white px-2.5 py-1.5"
    >
      <input
        type="checkbox"
        checked={included.has(id)}
        onChange={() => toggleIncluded(id)}
        className="accent-current"
      />
      <span className="flex-1 truncate text-sm text-foreground">
        {label}
        {sublabel && <span className="ml-1.5 text-xs text-muted">{sublabel}</span>}
      </span>
    </label>
  );

  return (
    <OverlayShell open={open} onClose={onClose} title="Share or Export" maxWidth="max-w-lg">
      {sentTo ? (
        <div className="flex-1 space-y-3 p-6 text-center">
          <p className="text-sm text-foreground">
            Shared with <strong>{sentTo}</strong>. They&apos;ll see it in
            their &quot;Shared with you&quot; inbox.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark"
          >
            Done
          </button>
        </div>
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Mode toggle: send to another user vs download a printable PDF */}
          <div className="flex gap-1 rounded-md border border-border p-1">
            {(
              [
                ["user", "Send to user"],
                ["pdf", "Download PDF"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={`flex-1 rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  mode === value
                    ? "bg-accent text-white"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "pdf" ? (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                Downloads a printable PDF of{" "}
                <span className="font-medium text-foreground">
                  {recipeTitle}
                </span>
              </p>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={includeImage}
                  onChange={(e) => setIncludeImage(e.target.checked)}
                  className="accent-current"
                />
                Include image
                <span className="text-xs text-muted">
                  (uncheck for a print-friendly version)
                </span>
              </label>

              {error && <p className="text-xs text-red-600">{error}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-border px-3 py-1.5 text-sm text-muted transition-colors hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloading}
                  className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {downloading ? "Building…" : "Download"}
                </button>
              </div>
            </div>
          ) : (
          <>
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
              Send to (email)
            </label>
            <input
              type="email"
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="friend@example.com"
              className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
              Message (optional)
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              placeholder="Pulled from my recipes"
              className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
            />
          </div>

          {/* Bundle builder */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              What&apos;s included
            </p>
            <div className="flex items-center gap-2.5 rounded-md border border-accent-light bg-accent-light/40 px-2.5 py-1.5">
              <span className="text-sm font-medium text-accent-dark">
                {recipeTitle}
              </span>
            </div>

            {!loaded && !error && (
              <p className="py-2 text-center text-xs text-muted">Loading…</p>
            )}

            {loaded && familyMembers.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs text-muted">Variations</p>
                {familyMembers.map((m) =>
                  checkboxRow(m.id, m.title, m.variant_label)
                )}
              </div>
            )}

            {loaded &&
              groups.map((g) => {
                const others = g.members.filter(
                  (m) => m.recipeId !== recipeId
                );
                if (others.length === 0) return null;
                return (
                  <div key={g.id} className="space-y-1.5 pt-1">
                    <p className="text-xs text-muted">
                      Served with{g.name ? ` · ${g.name}` : ""}
                    </p>
                    {others.map((m) =>
                      checkboxRow(
                        m.recipeId,
                        g.memberTitles[m.recipeId] ?? "Untitled",
                        m.is_anchor ? "★" : null
                      )
                    )}
                  </div>
                );
              })}
          </div>

          <p className="text-xs text-muted">
            Cook&apos;s notes are never shared. To include them, use your
            browser&apos;s print option on the recipe page.
          </p>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-border px-3 py-1.5 text-sm text-muted transition-colors hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={!emailValid || !loaded || sending}
              className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? "Sending…" : `Send (${included.size})`}
            </button>
          </div>
          </>
          )}
        </div>
      )}
    </OverlayShell>
  );
}
