"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { friendlyAuthError } from "@/lib/utils/auth-errors";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // Supabase emails a recovery link that lands here. We point it at
    // /reset-password directly (no auth callback hop) — the Supabase
    // client on that page auto-detects the recovery session from the
    // URL (code query or hash fragment), so we don't need a dedicated
    // exchange route. The exact URL below MUST be in the project's
    // Redirect URL allow-list (Supabase dashboard → Authentication →
    // URL Configuration), otherwise Supabase silently falls back to
    // the Site URL and the user lands on the homepage instead.
    const redirectTo = `${window.location.origin}/reset-password`;

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      setError(friendlyAuthError(error));
      setLoading(false);
      return;
    }

    setSent(email);
    setLoading(false);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center">
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            Recipe Box
          </h1>
          <p className="mt-2 text-sm text-muted">Reset your password</p>
        </div>

        {sent ? (
          <div className="space-y-4">
            <div className="rounded-md bg-accent-light/60 p-4 text-sm text-foreground">
              If an account exists for <strong>{sent}</strong>, we&apos;ve
              sent a reset link. Check your email and follow the link to
              set a new password.
            </div>
            <p className="text-center text-sm text-muted">
              <Link
                href="/login"
                className="font-medium text-accent hover:text-accent-dark"
              >
                Back to sign in
              </Link>
            </p>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-sm font-medium">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                  placeholder="you@example.com"
                />
                <p className="mt-1.5 text-xs text-muted">
                  We&apos;ll email a link to reset your password.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 disabled:opacity-50"
              >
                {loading ? "Sending..." : "Send reset link"}
              </button>
            </form>

            <p className="text-center text-sm text-muted">
              Remembered it?{" "}
              <Link
                href="/login"
                className="font-medium text-accent hover:text-accent-dark"
              >
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
