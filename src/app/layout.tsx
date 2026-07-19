import type { Metadata, Viewport } from "next";
import { Playfair_Display, Source_Sans_3 } from "next/font/google";
import "./globals.css";
import PWARegister from "@/components/pwa/PWARegister";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
});

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Recipe Box",
  description:
    "Your personal recipe collection - gathered from the web, Instagram, and your own kitchen.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/favicon-32.png",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Recipe Box",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#fafaf8",
  // viewport-fit=cover lets the bottom nav extend under the home indicator
  // on notched iPhones (padded back via env(safe-area-inset-bottom)).
  viewportFit: "cover",
};

/**
 * Root layout: just fonts + html/body shell. Navbar / footer / mobile-nav
 * live in the (main) route group's layout so that full-bleed routes like
 * Cook Mode (under (cook)) can opt out of that chrome entirely.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${sourceSans.variable} h-full`}
    >
      <body className="min-h-full antialiased">
        <PWARegister />
        {children}
      </body>
    </html>
  );
}
