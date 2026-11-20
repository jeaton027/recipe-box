/**
 * Validation for the `?next=` post-login destination.
 *
 * The share-sheet Shortcut opens /recipes/import?url=… in Safari, which
 * often has no session even when the installed PWA does (iOS gives
 * home-screen apps their own cookie jar). Middleware stashes the intended
 * destination in `next` so sign-in can resume it instead of dumping the
 * user on the homepage.
 *
 * Only same-origin relative paths are allowed — anything else is an open
 * redirect waiting to happen, since `next` arrives from the URL bar.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value) return null;
  // Must be a root-relative path. Reject "//evil.com" and "/\evil.com",
  // which browsers resolve as protocol-relative absolute URLs.
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  // Never bounce back into the auth pages themselves.
  if (/^\/(login|signup)(\/|\?|$)/.test(value)) return null;
  return value;
}
