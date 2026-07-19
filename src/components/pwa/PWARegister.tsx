"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (production only - caching in dev makes
 * hot-reload debugging miserable). Also checks for a new worker on every
 * launch so deploys roll out silently on next open.
 */
export default function PWARegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => registration.update())
      .catch(() => {
        // Registration failing (private browsing, unsupported) just means
        // no offline support - the app itself works fine.
      });
  }, []);

  return null;
}
