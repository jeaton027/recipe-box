"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { friendlyAuthError } from "@/lib/utils/auth-errors";
import PasswordInput from "@/components/auth/PasswordInput";

/**
 * Pick-a-new-password page. The user arrives here after clicking the
 * recovery email link, which hands them a short-lived session via
 * /api/auth/callback. From that session we can just call updateUser
 * with a new password — no token wrangling needed on this page.
 *
 * If someone hits this URL without a recovery session the updateUser
 * call will fail and we surface Supabase's error.
 */
export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const supabase = createClient();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      setLoading(false);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setError(friendlyAuthError(error));
      setLoading(false);
      return;
    }

    setDone(true);
    setLoading(false);
    // Hard navigate home after a brief pause so the session re-renders
    // the main app with the new credentials in place.
    setTimeout(() => window.location.assign("/"), 1200);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center">
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            Recipe Box
          </h1>
          <p className="mt-2 text-sm text-muted">Set a new password</p>
        </div>

        {done ? (
          <div className="rounded-md bg-accent-light/60 p-4 text-sm text-foreground">
            Password updated. Taking you home…
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <PasswordInput
              id="password"
              label="New password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              placeholder="At least 6 characters"
            />

            <PasswordInput
              id="confirmPassword"
              label="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              placeholder="Confirm your new password"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update password"}
            </button>

            <p className="text-center text-sm text-muted">
              <Link
                href="/login"
                className="font-medium text-accent hover:text-accent-dark"
              >
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
