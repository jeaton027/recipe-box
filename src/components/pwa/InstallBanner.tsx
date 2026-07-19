"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

const DISMISS_KEY = "recipe-box-install-banner-dismissed";

function isIos() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  // iPadOS masquerades as macOS but is the only "Mac" with touch points.
  const iPadOs = ua.includes("Macintosh") && navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod/.test(ua) || iPadOs;
}

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // Legacy Safari-only flag, still the reliable signal on older iOS.
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/**
 * Suggests "Add to Home Screen" to iOS users browsing in Safari. iOS has
 * no install prompt API, so this banner is the only discovery mechanism.
 * Dismissal is remembered in localStorage.
 */
export default function InstallBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isIos() || isInstalled()) return;
    if (localStorage.getItem(DISMISS_KEY)) return;
    // Deliberate one-time client-only detection: the banner must stay out of
    // the server-rendered HTML (navigator/localStorage don't exist there), so
    // visibility can only be decided after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisible(true);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-16 z-40 mx-3 mb-2 flex items-center gap-3 rounded-xl border border-border bg-white p-3 shadow-lg md:bottom-0 print:hidden">
      <Image
        src="/icons/icon-192.png"
        alt=""
        width={40}
        height={40}
        className="h-10 w-10 rounded-lg"
      />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">Put Recipe Box on your Home Screen</p>
        <p className="text-muted">
          <Link href="/install" className="underline">
            Two taps in Safari
          </Link>{" "}
          and it works like an app.
        </p>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          localStorage.setItem(DISMISS_KEY, "1");
          setVisible(false);
        }}
        className="p-1 text-muted"
      >
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.8}
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 18 18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}
