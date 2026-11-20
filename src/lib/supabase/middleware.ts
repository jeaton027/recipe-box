import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/utils/next-param";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Redirect unauthenticated users to login (except for auth pages).
  // /forgot-password is reachable without a session (that's the whole
  // point).
  const isAuthPage =
    request.nextUrl.pathname.startsWith("/login") ||
    request.nextUrl.pathname.startsWith("/signup") ||
    request.nextUrl.pathname.startsWith("/forgot-password") ||
    request.nextUrl.pathname.startsWith("/api/auth");

  // Public pages: bypass BOTH the unauthenticated-bounce and the
  // authenticated-bounce-away-from-auth-pages rules.
  //   /install — texted to people without accounts.
  //   /reset-password — recovery emails land here; the Supabase client
  //     exchanges the one-time code for a session CLIENT-SIDE on page
  //     load. The initial request has no cookie (middleware would
  //     bounce to /login), and after the exchange runs the user IS
  //     authenticated — so a form refresh must not bounce them to /
  //     either. Hence: public, not auth.
  const isPublicPage =
    request.nextUrl.pathname === "/install" ||
    request.nextUrl.pathname.startsWith("/reset-password");

  if (!user && !isAuthPage && !isPublicPage) {
    const url = request.nextUrl.clone();
    // Remember where they were headed, so sign-in can resume it. Matters
    // most for the share-sheet Shortcut: it opens /recipes/import?url=… in
    // Safari, which frequently has no session even when the installed PWA
    // does. Without this the shared recipe is silently dropped at login.
    const intended = request.nextUrl.pathname + request.nextUrl.search;
    url.pathname = "/login";
    url.search = "";
    if (safeNextPath(intended)) url.searchParams.set("next", intended);
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from auth pages
  if (user && isAuthPage && !request.nextUrl.pathname.startsWith("/api/auth")) {
    const url = request.nextUrl.clone();
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    url.search = "";
    if (next) {
      // Already signed in and arriving at /login?next=… (e.g. a second
      // share tap): go straight to the destination.
      return NextResponse.redirect(new URL(next, request.nextUrl.origin));
    }
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
