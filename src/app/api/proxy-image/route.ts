import { NextRequest, NextResponse } from "next/server";

/**
 * Image proxy for client-side PDF generation. jsPDF's recipe PDF builder
 * fetches the thumbnail and re-encodes it via canvas before embedding;
 * when the thumbnail is URL-imported (hosted on a third-party food blog),
 * the fetch is blocked by CORS. Routing through here fetches server-side
 * and re-emits with permissive CORS so canvas conversion works.
 *
 * We validate the URL protocol and block internal addresses to avoid
 * turning this into an open SSRF surface.
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) return NextResponse.json({ error: "Missing url" }, { status: 400 });

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return NextResponse.json({ error: "Only http/https allowed" }, { status: 400 });
  }

  // Block loopback / private host targets so this proxy can't be used
  // to reach internal services from the server. Simple hostname check
  // covers the common cases without a DNS lookup.
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return NextResponse.json({ error: "Blocked host" }, { status: 400 });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      headers: {
        // Some CDNs reject requests without a UA.
        "user-agent":
          "Mozilla/5.0 (compatible; RecipeBoxImageProxy/1.0)",
        accept: "image/*",
      },
      // Not caching aggressively — thumbnails are small and this is a
      // user-initiated action (building a PDF).
      cache: "no-store",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream ${upstream.status}` },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json({ error: "Not an image" }, { status: 415 });
    }

    const body = await upstream.arrayBuffer();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "content-type": contentType,
        "cache-control": "private, max-age=300",
        "access-control-allow-origin": "*",
      },
    });
  } catch {
    return NextResponse.json({ error: "Fetch failed" }, { status: 502 });
  }
}
