// Pure font-resolution helpers, kept free of any Figma runtime globals so they
// can be unit-tested with `node --test` (see test/fonts.test.js) and bundled
// into code.js by esbuild for the plugin. Inputs/outputs are plain data.

// CSS generic font-family keywords -> a concrete font that ships with Figma.
const GENERIC_FONT_FALLBACKS = {
  serif: "Times New Roman",
  "sans-serif": "Inter",
  monospace: "Roboto Mono",
  cursive: "Inter",
  fantasy: "Inter",
  "system-ui": "Inter",
  "-apple-system": "Inter",
  "ui-sans-serif": "Inter",
  "ui-serif": "Times New Roman",
  "ui-monospace": "Roboto Mono",
  emoji: "Inter",
};

const DEFAULT_FONT = { family: "Inter", style: "Regular" };

// Weights at or above this map to a Bold style; below it, Regular. Families that
// don't ship the resolved style fall back to Inter/Regular at load time.
const BOLD_WEIGHT_THRESHOLD = 600;

// Picks the first concrete (non-generic) family from a CSS font-family stack,
// e.g. `"Roboto", system-ui, sans-serif` -> "Roboto". If every entry is a
// generic keyword, maps the first one to its Figma equivalent.
function pickFontFamily(stack) {
  const candidates = String(stack)
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
  for (const candidate of candidates) {
    if (!GENERIC_FONT_FALLBACKS[candidate.toLowerCase()]) return candidate;
  }
  const firstGeneric = candidates[0] ? candidates[0].toLowerCase() : "";
  return GENERIC_FONT_FALLBACKS[firstGeneric] || DEFAULT_FONT.family;
}

function pickFontStyle(fontWeight, italic) {
  const bold = (fontWeight || 400) >= BOLD_WEIGHT_THRESHOLD;
  if (bold && italic) return "Bold Italic";
  if (bold) return "Bold";
  if (italic) return "Italic";
  return "Regular";
}

// Resolves a { family, style } from a raw node's font hints. Prefers an explicit
// fontName if present, otherwise derives from the CSS fontFamily stack + weight.
function resolveFontName(raw) {
  if (raw && raw.fontName && raw.fontName.family) {
    return { family: raw.fontName.family, style: raw.fontName.style || "Regular" };
  }
  if (raw && raw.fontFamily) {
    return {
      family: pickFontFamily(raw.fontFamily),
      style: pickFontStyle(raw.fontWeight, raw.italic),
    };
  }
  return { ...DEFAULT_FONT };
}

module.exports = {
  GENERIC_FONT_FALLBACKS,
  DEFAULT_FONT,
  BOLD_WEIGHT_THRESHOLD,
  pickFontFamily,
  pickFontStyle,
  resolveFontName,
};
