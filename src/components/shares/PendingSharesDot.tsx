"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Small notification dot shown on the Profile nav entries when the user has
 * pending incoming shares. Checked once on mount (app load) - README
 * "Recipe Sharing" scopes v1 discovery to this, no push.
 */
export default function PendingSharesDot() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email) return;
      const { count: n } = await supabase
        .from("recipe_shares")
        .select("*", { count: "exact", head: true })
        .eq("to_email", user.email.toLowerCase())
        .eq("status", "pending");
      if (!cancelled) setCount(n ?? 0);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (count === 0) return null;

  return (
    <span
      aria-label={`${count} pending shared ${count === 1 ? "recipe" : "recipes"}`}
      className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent"
    />
  );
}
