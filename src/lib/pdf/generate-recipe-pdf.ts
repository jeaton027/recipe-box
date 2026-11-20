import { jsPDF } from "jspdf";

export type PdfIngredient = {
  name: string;
  quantity: number | null;
  quantity_max: number | null;
  unit: string | null;
  sort_order: number;
};

export type PdfStep = {
  instruction: string;
  sort_order: number;
};

export type PdfRecipe = {
  title: string;
  slug: string;
  description: string | null;
  servings: number | null;
  servings_max: number | null;
  servings_type: string | null;
  prep_time_minutes: number | null;
  prep_time_minutes_max: number | null;
  cook_time_minutes: number | null;
  cook_time_minutes_max: number | null;
  bake_time: number | null;
  bake_time_max: number | null;
  bake_time_unit: string | null;
  bake_temp: number | null;
  bake_temp_max: number | null;
  bake_temp_unit: string | null;
  notes: string | null;
  source_url: string | null;
  thumbnail_url: string | null;
};

// Layout constants (points — jsPDF default)
const PAGE_W = 612; // 8.5"
const PAGE_H = 792; // 11"
const MARGIN = 54; // 0.75"
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_H - MARGIN;

/**
 * Format a numeric quantity for PDF output. jsPDF's default Helvetica
 * can't render Unicode fraction glyphs (½, ¼, …) reliably, so we use
 * ASCII fractions here instead of the display helper used in the UI.
 */
function formatPdfQuantity(value: number): string {
  if (value === 0) return "0";
  const whole = Math.floor(value);
  const frac = value - whole;
  if (frac < 0.02) return whole > 0 ? whole.toString() : "0";
  if (frac > 0.98) return (whole + 1).toString();

  const candidates: [number, string][] = [
    [1 / 8, "1/8"],
    [1 / 4, "1/4"],
    [1 / 3, "1/3"],
    [3 / 8, "3/8"],
    [1 / 2, "1/2"],
    [5 / 8, "5/8"],
    [2 / 3, "2/3"],
    [3 / 4, "3/4"],
    [7 / 8, "7/8"],
  ];
  let best = candidates[0];
  let bestDiff = Math.abs(frac - best[0]);
  for (const c of candidates) {
    const d = Math.abs(frac - c[0]);
    if (d < bestDiff) { best = c; bestDiff = d; }
  }
  if (bestDiff < 0.03) {
    return whole > 0 ? `${whole} ${best[1]}` : best[1];
  }
  return value.toFixed(2).replace(/\.?0+$/, "");
}

function formatIngredient(ing: PdfIngredient): string {
  const parts: string[] = [];
  if (ing.quantity != null) {
    let q = formatPdfQuantity(ing.quantity);
    if (ing.quantity_max != null) q += `-${formatPdfQuantity(ing.quantity_max)}`;
    parts.push(q);
  }
  if (ing.unit) parts.push(ing.unit);
  parts.push(ing.name);
  return parts.join(" ");
}

/**
 * Load an image URL as a data URL via a hidden canvas. We re-encode the
 * fetched image client-side rather than passing the remote URL straight
 * to jsPDF so the result works offline-safely in the PDF and sidesteps
 * CORS pitfalls. First we try the direct fetch; third-party CDNs will
 * usually fail CORS here, so we retry through our /api/proxy-image
 * route which fetches server-side and re-emits with permissive CORS.
 */
async function fetchAsBitmap(url: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

async function imageToDataUrl(
  url: string
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  let bitmap = await fetchAsBitmap(url);
  if (!bitmap) {
    // Fall back to server-side proxy for CORS-blocked third-party hosts.
    const proxied = `/api/proxy-image?url=${encodeURIComponent(url)}`;
    bitmap = await fetchAsBitmap(proxied);
  }
  if (!bitmap) return null;

  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0);
  return {
    dataUrl: canvas.toDataURL("image/jpeg", 0.85),
    width: bitmap.width,
    height: bitmap.height,
  };
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "recipe";
}

export type GenerateRecipePdfOptions = {
  /** Default true. When false, the thumbnail is skipped. */
  includeImage?: boolean;
};

/**
 * Build a printable PDF of a single recipe and trigger a browser
 * download. Omits "meta" data (tags, cook notes, gallery, status). Only
 * includes fields that are actually filled on the recipe.
 */
export async function generateRecipePdf(
  recipe: PdfRecipe,
  ingredients: PdfIngredient[],
  steps: PdfStep[],
  options: GenerateRecipePdfOptions = {}
): Promise<void> {
  const includeImage = options.includeImage ?? true;
  const doc = new jsPDF({ unit: "pt", format: "letter" });

  let y = MARGIN;

  function pageBreakIfNeeded(spaceNeeded: number) {
    if (y + spaceNeeded > BOTTOM_LIMIT) {
      doc.addPage();
      y = MARGIN;
    }
  }

  function writeWrapped(text: string, size: number, opts: { bold?: boolean; indent?: number } = {}) {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    const indent = opts.indent ?? 0;
    const lines = doc.splitTextToSize(text, CONTENT_W - indent) as string[];
    const lineHeight = size * 1.3;
    for (const line of lines) {
      pageBreakIfNeeded(lineHeight);
      doc.text(line, MARGIN + indent, y);
      y += lineHeight;
    }
  }

  // ── Title ──
  writeWrapped(recipe.title, 22, { bold: true });
  y += 6;

  // ── Thumbnail ──
  if (includeImage && recipe.thumbnail_url) {
    const img = await imageToDataUrl(recipe.thumbnail_url);
    if (img) {
      const maxW = CONTENT_W;
      const maxH = 260;
      const ratio = img.width / img.height;
      let w = maxW;
      let h = w / ratio;
      if (h > maxH) {
        h = maxH;
        w = h * ratio;
      }
      pageBreakIfNeeded(h + 10);
      const x = MARGIN + (CONTENT_W - w) / 2;
      doc.addImage(img.dataUrl, "JPEG", x, y, w, h);
      y += h + 12;
    }
  }

  // ── Description ──
  if (recipe.description) {
    doc.setFont("helvetica", "italic");
    writeWrapped(recipe.description, 11);
    y += 4;
  }

  // ── Meta row (prep, cook, bake, servings) ──
  const metaParts: string[] = [];
  if (recipe.prep_time_minutes != null) {
    let s = `Prep: ${recipe.prep_time_minutes}`;
    if (recipe.prep_time_minutes_max != null) s += `-${recipe.prep_time_minutes_max}`;
    s += " min";
    metaParts.push(s);
  }
  if (recipe.cook_time_minutes != null) {
    let s = `Cook: ${recipe.cook_time_minutes}`;
    if (recipe.cook_time_minutes_max != null) s += `-${recipe.cook_time_minutes_max}`;
    s += " min";
    metaParts.push(s);
  }
  if (recipe.bake_time != null || recipe.bake_temp != null) {
    const bakeBits: string[] = [];
    if (recipe.bake_time != null) {
      let s = `${recipe.bake_time}`;
      if (recipe.bake_time_max != null) s += `-${recipe.bake_time_max}`;
      s += ` ${recipe.bake_time_unit || "min"}`;
      bakeBits.push(s);
    }
    if (recipe.bake_temp != null) {
      let s = `${recipe.bake_temp}`;
      if (recipe.bake_temp_max != null) s += `-${recipe.bake_temp_max}`;
      s += `°${recipe.bake_temp_unit || "F"}`;
      bakeBits.push(s);
    }
    metaParts.push(`Bake: ${bakeBits.join(" @ ")}`);
  }
  if (recipe.servings != null) {
    let s = `Yield: ${recipe.servings}`;
    if (recipe.servings_max != null) s += `-${recipe.servings_max}`;
    s += ` ${recipe.servings_type || "servings"}`;
    metaParts.push(s);
  }
  if (metaParts.length > 0) {
    pageBreakIfNeeded(16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(metaParts.join("    "), MARGIN, y);
    doc.setTextColor(0, 0, 0);
    y += 18;
  }

  // ── Ingredients ──
  if (ingredients.length > 0) {
    pageBreakIfNeeded(28);
    writeWrapped("Ingredients", 14, { bold: true });
    y += 2;
    for (const ing of ingredients) {
      if (ing.unit === "§") {
        y += 4;
        writeWrapped(ing.name, 11, { bold: true });
      } else {
        writeWrapped(`• ${formatIngredient(ing)}`, 11, { indent: 10 });
      }
    }
    y += 10;
  }

  // ── Steps ──
  if (steps.length > 0) {
    pageBreakIfNeeded(28);
    writeWrapped("Steps", 14, { bold: true });
    y += 2;
    let stepNum = 0;
    for (const step of steps) {
      if (step.instruction.startsWith("§")) {
        y += 4;
        writeWrapped(step.instruction.slice(1), 11, { bold: true });
      } else {
        stepNum++;
        writeWrapped(`${stepNum}. ${step.instruction}`, 11, { indent: 10 });
        y += 2;
      }
    }
    y += 8;
  }

  // ── Notes ──
  if (recipe.notes) {
    pageBreakIfNeeded(28);
    writeWrapped("Notes", 14, { bold: true });
    y += 2;
    writeWrapped(recipe.notes, 11);
    y += 6;
  }

  // ── Source ──
  if (recipe.source_url) {
    pageBreakIfNeeded(20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    try {
      const host = new URL(recipe.source_url).hostname;
      doc.text(`Source: ${host}`, MARGIN, y);
    } catch {
      doc.text(`Source: ${recipe.source_url}`, MARGIN, y);
    }
    doc.setTextColor(0, 0, 0);
  }

  doc.save(`${slugify(recipe.slug || recipe.title)}.pdf`);
}
