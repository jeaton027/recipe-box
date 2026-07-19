"use client";

import { useRouter } from "next/navigation";

/**
 * Back affordance for the installed PWA: home-screen web apps have no
 * browser chrome, so detail pages need their own back control. The media
 * query keeps it hidden in regular browsers, where the browser back
 * button already covers this.
 */
export default function StandaloneBackButton({
  className = "mb-3",
}: {
  /** Extra layout classes for the host context (default: block spacing). */
  className?: string;
}) {
  const router = useRouter();

  return (
    <button
      type="button"
      aria-label="Go back"
      onClick={() => {
        if (window.history.length > 1) {
          router.back();
        } else {
          router.push("/");
        }
      }}
      className={`hidden items-center gap-1.5 text-sm text-muted print:!hidden [@media(display-mode:standalone)]:inline-flex ${className}`}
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
          d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
        />
      </svg>
      Back
    </button>
  );
}
