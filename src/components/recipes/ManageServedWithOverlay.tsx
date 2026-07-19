"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { emitMembershipsChanged } from "@/lib/hooks/use-recipe-memberships";
import OverlayShell from "@/components/shared/OverlayShell";
import RecipePickerOverlay from "@/components/shared/RecipePickerOverlay";
import type { Recipe, ServingGroup } from "@/lib/types/database";

type MemberDraft = {
  id: string;
  title: string;
  thumbnail_url: string | null;
  isAnchor: boolean;
};

type GroupRow = {
  id: string;
  name: string | null;
  anchor_visibility: ServingGroup["anchor_visibility"];
  members: MemberDraft[];
};

type Props = {
  open: boolean;
  onClose: () => void;
  recipeId: string;
  recipeTitle: string;
  recipeThumbnail?: string | null;
};

/**
 * "Served with" authoring overlay (docs/served-with-spec.md §6).
 *
 * List view: every serving group this recipe belongs to, with member chips
 * (★ = anchor) and an Edit action. Editor view: quick-setup presets
 * (Family / Main + accompaniments - stars stay directly editable), member
 * management via RecipePickerOverlay, per-group direction, optional name.
 *
 * Rules enforced here: ≥ 2 members, ≥ 1 anchor. Groups are the source of
 * truth - the display sections re-derive on the memberships-changed event.
 */
export default function ManageServedWithOverlay({
  open,
  onClose,
  recipeId,
  recipeTitle,
  recipeThumbnail,
}: Props) {
  const supabase = createClient();

  const [groups, setGroups] = useState<GroupRow[] | null>(null);

  // Editor state; null = list view, "new" = creating, else editing that id.
  const [editing, setEditing] = useState<"new" | string | null>(null);
  const [members, setMembers] = useState<MemberDraft[]>([]);
  const [name, setName] = useState("");
  const [visibility, setVisibility] =
    useState<ServingGroup["anchor_visibility"]>("mutual");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Picker state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSelected, setPickerSelected] = useState<Map<string, Recipe>>(
    new Map()
  );

  const loadGroups = useCallback(async () => {
    const { data: mine } = await supabase
      .from("serving_group_recipes")
      .select("group_id")
      .eq("recipe_id", recipeId);
    const ids = (mine ?? []).map((r) => r.group_id);
    if (ids.length === 0) {
      setGroups([]);
      return;
    }
    const { data } = await supabase
      .from("serving_groups")
      .select(
        "id, name, anchor_visibility, serving_group_recipes(recipe_id, is_anchor, sort_order, recipes(id, title, thumbnail_url))"
      )
      .in("id", ids)
      .order("created_at", { ascending: true });
    setGroups(
      (data ?? []).map((g) => ({
        id: g.id,
        name: g.name,
        anchor_visibility:
          g.anchor_visibility as ServingGroup["anchor_visibility"],
        members: (g.serving_group_recipes ?? [])
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((m) => {
            const r = m.recipes as unknown as {
              id: string;
              title: string;
              thumbnail_url: string | null;
            };
            return { ...r, isAnchor: m.is_anchor };
          }),
      }))
    );
  }, [supabase, recipeId]);

  useEffect(() => {
    if (open) {
      setEditing(null);
      setConfirmingDelete(false);
      setError(null);
      loadGroups();
    }
  }, [open, loadGroups]);

  function startCreate() {
    setMembers([
      {
        id: recipeId,
        title: recipeTitle,
        thumbnail_url: recipeThumbnail ?? null,
        isAnchor: true, // spec: viewed recipe defaults to anchor
      },
    ]);
    setName("");
    setVisibility("mutual");
    setError(null);
    setConfirmingDelete(false);
    setEditing("new");
  }

  function startEdit(group: GroupRow) {
    setMembers(group.members.map((m) => ({ ...m })));
    setName(group.name ?? "");
    setVisibility(group.anchor_visibility);
    setError(null);
    setConfirmingDelete(false);
    setEditing(group.id);
  }

  // ── Quick-setup presets: transforms over the star flags. Stars remain
  //    directly editable afterwards (the flags are the truth, not the preset).
  function applyFamily() {
    setMembers((ms) => ms.map((m) => ({ ...m, isAnchor: true })));
  }
  function applyMainAccompaniments() {
    // Star only the viewed recipe if present, else the first member.
    setMembers((ms) => {
      const mainId = ms.some((m) => m.id === recipeId) ? recipeId : ms[0]?.id;
      return ms.map((m) => ({ ...m, isAnchor: m.id === mainId }));
    });
  }

  function toggleAnchor(id: string) {
    setMembers((ms) =>
      ms.map((m) => (m.id === id ? { ...m, isAnchor: !m.isAnchor } : m))
    );
  }

  function removeMember(id: string) {
    setMembers((ms) => ms.filter((m) => m.id !== id));
  }

  function addPicked() {
    setMembers((ms) => [
      ...ms,
      ...[...pickerSelected.values()]
        .filter((r) => !ms.some((m) => m.id === r.id))
        .map((r) => ({
          id: r.id,
          title: r.title,
          thumbnail_url: r.thumbnail_url,
          isAnchor: false,
        })),
    ]);
    setPickerSelected(new Map());
    setPickerOpen(false);
  }

  const anchorCount = members.filter((m) => m.isAnchor).length;
  const valid = members.length >= 2 && anchorCount >= 1;

  async function handleSave() {
    if (!valid || saving) return;
    setSaving(true);
    setError(null);
    try {
      let groupId: string;
      if (editing === "new") {
        const { data, error: e } = await supabase
          .from("serving_groups")
          .insert({
            name: name.trim() || null,
            anchor_visibility: visibility,
          })
          .select("id")
          .single();
        if (e) throw e;
        groupId = data.id;
      } else {
        groupId = editing as string;
        const { error: e } = await supabase
          .from("serving_groups")
          .update({
            name: name.trim() || null,
            anchor_visibility: visibility,
            updated_at: new Date().toISOString(),
          })
          .eq("id", groupId);
        if (e) throw e;
        // Replace memberships wholesale - simplest correct approach at this scale.
        const { error: delErr } = await supabase
          .from("serving_group_recipes")
          .delete()
          .eq("group_id", groupId);
        if (delErr) throw delErr;
      }
      const { error: insErr } = await supabase
        .from("serving_group_recipes")
        .insert(
          members.map((m, i) => ({
            group_id: groupId,
            recipe_id: m.id,
            is_anchor: m.isAnchor,
            sort_order: i,
          }))
        );
      if (insErr) throw insErr;

      notifyMembers();
      await loadGroups();
      setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save group");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteGroup() {
    if (editing === "new" || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { error: e } = await supabase
        .from("serving_groups")
        .delete()
        .eq("id", editing as string);
      if (e) throw e;
      notifyMembers();
      await loadGroups();
      setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete group");
    } finally {
      setSaving(false);
      setConfirmingDelete(false);
    }
  }

  /** Poke every affected recipe's ServedWith section (current draft members
   *  plus anything previously in the group being edited). */
  function notifyMembers() {
    const ids = new Set<string>(members.map((m) => m.id));
    ids.add(recipeId);
    const prior = groups?.find((g) => g.id === editing);
    for (const m of prior?.members ?? []) ids.add(m.id);
    for (const id of ids) emitMembershipsChanged(id);
  }

  function labelFor(group: GroupRow): string {
    if (group.name) return group.name;
    const anchors = group.members
      .filter((m) => m.isAnchor && m.id !== recipeId)
      .map((m) => m.title);
    return anchors.length > 0
      ? `Serve with ${anchors.join(" & ")}`
      : "Accompaniments";
  }

  const editorTitle =
    editing === "new" ? "New Served-With Group" : "Edit Served-With Group";

  return (
    <>
      <OverlayShell
        open={open && !pickerOpen}
        onClose={onClose}
        title={editing === null ? "Served With" : editorTitle}
        maxWidth="max-w-lg"
      >
        {editing === null ? (
          /* ── List view ─────────────────────────────────────────────── */
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            <p className="text-sm text-muted">
              Link recipes that are served or made together.
            </p>
            {groups === null ? (
              <p className="py-6 text-center text-sm text-muted">Loading…</p>
            ) : groups.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                This recipe isn&apos;t part of any served-with groups yet.
              </p>
            ) : (
              groups.map((g) => (
                <div
                  key={g.id}
                  className="rounded-lg border border-border bg-white p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">
                      {labelFor(g)}
                    </p>
                    <button
                      type="button"
                      onClick={() => startEdit(g)}
                      className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-accent"
                    >
                      Edit
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.members.map((m) => (
                      <span
                        key={m.id}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${
                          m.id === recipeId
                            ? "border-accent bg-accent-light/50 font-medium text-accent-dark"
                            : "border-border bg-white text-foreground"
                        }`}
                      >
                        {m.isAnchor && <span aria-label="anchor">★</span>}
                        {m.title}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
            <button
              type="button"
              onClick={startCreate}
              className="w-full rounded-lg border border-dashed border-border bg-accent-light/30 px-3 py-2.5 text-sm font-medium text-accent-dark transition-colors hover:border-accent hover:bg-accent-light"
            >
              + New served-with group
            </button>
          </div>
        ) : (
          /* ── Editor view ───────────────────────────────────────────── */
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {/* Quick setup */}
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">
                Quick setup
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={applyFamily}
                  className="flex-1 rounded-md border border-border px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent hover:text-accent"
                  title="These all go together - everyone links to everyone"
                >
                  Family - all together
                </button>
                <button
                  type="button"
                  onClick={applyMainAccompaniments}
                  className="flex-1 rounded-md border border-border px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent hover:text-accent"
                  title="One main dish plus accompaniments - sides link to the main, not to each other"
                >
                  Main + accompaniments
                </button>
              </div>
              <p className="mt-1.5 text-xs text-muted">
                ★ marks anchors. Everything links to an anchor; non-anchors
                don&apos;t link to each other. Tap a star to toggle.
              </p>
            </div>

            {/* Members */}
            <div className="space-y-1.5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-2.5 rounded-md border border-border bg-white px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleAnchor(m.id)}
                    aria-label={m.isAnchor ? "Remove anchor" : "Make anchor"}
                    className={`text-base leading-none transition-colors ${
                      m.isAnchor
                        ? "text-amber-500 hover:text-amber-600"
                        : "text-gray-300 hover:text-amber-400"
                    }`}
                  >
                    ★
                  </button>
                  {m.thumbnail_url ? (
                    <span className="relative h-7 w-7 overflow-hidden rounded">
                      <Image
                        src={m.thumbnail_url}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="28px"
                      />
                    </span>
                  ) : (
                    <span className="h-7 w-7 rounded bg-gray-100" />
                  )}
                  <span className="flex-1 truncate text-sm text-foreground">
                    {m.title}
                    {m.id === recipeId && (
                      <span className="ml-1.5 text-xs text-muted">(this recipe)</span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeMember(m.id)}
                    aria-label={`Remove ${m.title}`}
                    className="text-muted transition-colors hover:text-red-600"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPickerSelected(new Map());
                  setPickerOpen(true);
                }}
                className="w-full rounded-md border border-dashed border-border px-2.5 py-1.5 text-sm text-accent-dark transition-colors hover:border-accent hover:bg-accent-light/40"
              >
                + Add recipes
              </button>
            </div>

            {/* Direction */}
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">
                Where links appear
              </p>
              <div className="space-y-1">
                {(
                  [
                    ["mutual", "Both ways - anchors and accompaniments show each other"],
                    ["leaves_to_anchor", "On accompaniments only - the anchor's page stays clean"],
                    ["anchor_to_leaves", "On the anchor only - accompaniments don't link back"],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-2 text-sm text-foreground"
                  >
                    <input
                      type="radio"
                      name="anchor_visibility"
                      checked={visibility === value}
                      onChange={() => setVisibility(value)}
                      className="accent-current"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            {/* Name */}
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
                Name (optional)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mezze Plate"
                className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
              />
            </div>

            {!valid && (
              <p className="text-xs text-amber-700">
                {members.length < 2
                  ? "Add at least one more recipe."
                  : "Mark at least one recipe with a ★ - nothing links without an anchor."}
              </p>
            )}
            {error && <p className="text-xs text-red-600">{error}</p>}

            <div className="flex items-center justify-between gap-2 pt-1">
              {editing !== "new" ? (
                confirmingDelete ? (
                  <span className="flex items-center gap-2 text-xs">
                    <span className="text-muted">Delete this group?</span>
                    <button
                      type="button"
                      onClick={handleDeleteGroup}
                      disabled={saving}
                      className="font-medium text-red-600 hover:text-red-700"
                    >
                      Yes, delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="text-muted hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="text-xs font-medium text-red-600 transition-colors hover:text-red-700"
                  >
                    Delete group
                  </button>
                )
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-md border border-border px-3 py-1.5 text-sm text-muted transition-colors hover:text-foreground"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!valid || saving}
                  className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        )}
      </OverlayShell>

      <RecipePickerOverlay
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        actionLabel={`Add${pickerSelected.size > 0 ? ` (${pickerSelected.size})` : ""}`}
        actionDisabled={pickerSelected.size === 0}
        onAction={addPicked}
        selectedIds={new Set(pickerSelected.keys())}
        onToggle={(recipe) => {
          setPickerSelected((prev) => {
            const next = new Map(prev);
            if (next.has(recipe.id)) next.delete(recipe.id);
            else next.set(recipe.id, recipe);
            return next;
          });
        }}
        excludeIds={new Set(members.map((m) => m.id))}
      />
    </>
  );
}
