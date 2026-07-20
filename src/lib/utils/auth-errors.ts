/**
 * Auth network failures surface browser-native fetch messages ("Load
 * failed" in Safari, "Failed to fetch" in Chrome) that mean nothing to
 * users — especially on a phone in a dead zone. Map them to a plain
 * explanation; pass real auth errors (wrong password, unconfirmed email)
 * through untouched.
 */
export function friendlyAuthError(error: {
  name?: string;
  message: string;
}): string {
  const networkError =
    error.name === "AuthRetryableFetchError" ||
    /load failed|failed to fetch|network|timeout/i.test(error.message);
  return networkError
    ? "Can't reach the server. Check your internet connection and try again."
    : error.message;
}
