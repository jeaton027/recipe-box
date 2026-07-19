"use client";

import { useEffect } from "react";

/**
 * Tiny window-event bus for "the recipe_shares table changed" — same
 * pattern as use-recipe-memberships. The profile page renders pending
 * shares (PendingSharesNotice, top of page) and share history
 * (SharesSection, bottom) as separate client components with their own
 * fetches; accepting/declining/cancelling in one must re-fetch the other.
 */
const EVENT = "recipe-shares-changed";

export function emitSharesChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(EVENT));
}

/** Re-run `onChange` whenever any share is accepted/declined/cancelled. */
export function useOnSharesChanged(onChange: () => void) {
  useEffect(() => {
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [onChange]);
}
