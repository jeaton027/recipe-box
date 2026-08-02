import { NextRequest, NextResponse } from "next/server";

/** Decode the handful of HTML entities Instagram uses in meta content. */
function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * Instagram's og:description usually embeds the caption:
 *   `1,234 likes, 56 comments - author on January 1, 2026: "CAPTION..."`
 * The Instagram app blocks copying captions on iOS, so this scrape is the
 * user's best shot at not retyping a recipe. Best-effort: returns null
 * when the format doesn't match (private posts, layout changes).
 */
function extractCaption(ogDescription: string | null, ogTitle: string | null): string | null {
  if (ogDescription) {
    const s = decodeEntities(ogDescription).trim();
    const m = s.match(
      /^[\d.,KM\s]*likes?,\s*[\d.,KM\s]*comments?\s*-\s*.+?\s+on\s+[^:]+:\s*([\s\S]+)$/i
    );
    if (m) {
      const caption = m[1].replace(/^["“]/, "").replace(/["”]$/, "").trim();
      if (caption) return caption;
    }
  }
  // Fallback: og:title sometimes reads `author on Instagram: "caption"`.
  if (ogTitle) {
    const t = decodeEntities(ogTitle);
    const m = t.match(/on Instagram:\s*([\s\S]+)$/i);
    if (m) {
      const caption = m[1].replace(/^["“]/, "").replace(/["”]$/, "").trim();
      if (caption) return caption;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "URL required" }, { status: 400 });
    }

    // Fetch the Instagram page HTML to extract og:image and author meta tags
    // (oEmbed thumbnail_url was deprecated by Meta in 2025)
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Could not fetch Instagram page. The post may be private." },
        { status: 422 }
      );
    }

    const html = await res.text();

    // Extract og:image
    const ogImageMatch = html.match(
      /<meta\s+(?:property|name)="og:image"\s+content="([^"]+)"/i
    ) ?? html.match(
      /<meta\s+content="([^"]+)"\s+(?:property|name)="og:image"/i
    );
    const thumbnailUrl = ogImageMatch?.[1] ?? null;

    // Extract og:title or author from meta tags
    const ogTitleMatch = html.match(
      /<meta\s+(?:property|name)="og:title"\s+content="([^"]+)"/i
    ) ?? html.match(
      /<meta\s+content="([^"]+)"\s+(?:property|name)="og:title"/i
    );
    const ogTitle = ogTitleMatch?.[1] ?? null;

    // Try to extract @username from the og:title (usually "Author on Instagram: ...")
    const authorMatch = ogTitle?.match(/^(.+?)\s+on\s+Instagram/i);
    const authorName = authorMatch?.[1] ?? null;

    // Extract og:description - usually carries the caption
    const ogDescMatch = html.match(
      /<meta\s+(?:property|name)="og:description"\s+content="([^"]+)"/i
    ) ?? html.match(
      /<meta\s+content="([^"]+)"\s+(?:property|name)="og:description"/i
    );
    const caption = extractCaption(ogDescMatch?.[1] ?? null, ogTitle);

    return NextResponse.json({
      thumbnail_url: thumbnailUrl,
      author_name: authorName,
      title: ogTitle,
      caption,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch Instagram data" },
      { status: 500 }
    );
  }
}
