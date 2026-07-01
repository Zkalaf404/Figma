// Imports the layers.json produced by ../extract.js as real, editable Figma
// nodes. The JSON is a best-effort tree shaped like Figma's own scene node
// types (fills, strokes, cornerRadius, layoutMode, etc.), so most of this
// file is just: create the right node kind, then copy matching properties
// straight across.

figma.showUI(__html__, { width: 360, height: 460 });

interface RawFill {
  type?: string;
  color?: RGB;
  opacity?: number;
  url?: string;
  imageHash?: string;
  scaleMode?: string;
  gradientStops?: readonly ColorStop[];
  gradientTransform?: Transform;
}

interface RawNode {
  type?: string;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  opacity?: number;
  visible?: boolean;
  fills?: RawFill[];
  backgrounds?: RawFill[]; // frames report their background under this key, not `fills`
  strokes?: RawFill[];
  strokeWeight?: number;
  cornerRadius?: number;
  topLeftRadius?: number;
  topRightRadius?: number;
  bottomLeftRadius?: number;
  bottomRightRadius?: number;
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL";
  primaryAxisSizingMode?: "FIXED" | "AUTO";
  counterAxisSizingMode?: "FIXED" | "AUTO";
  primaryAxisAlignItems?: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  counterAxisAlignItems?: "MIN" | "CENTER" | "MAX";
  itemSpacing?: number;
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  clipsContent?: boolean;
  children?: RawNode[];
  characters?: string;
  fontSize?: number;
  fontName?: { family: string; style: string }; // rarely present
  fontFamily?: string; // usually present instead: a raw CSS font-family stack, e.g. "system-ui, sans-serif"
  fontWeight?: number;
  italic?: boolean;
  textDecoration?: "NONE" | "UNDERLINE" | "STRIKETHROUGH";
  textAlignHorizontal?: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
  textAlignVertical?: "TOP" | "CENTER" | "BOTTOM";
  letterSpacing?: LetterSpacing;
  lineHeight?: LineHeight;
  svg?: string;
}

// CSS generic font-family keywords -> a concrete font that ships with Figma.
const GENERIC_FONT_FALLBACKS: Record<string, string> = {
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

function pickFontFamily(stack: string): string {
  const candidates = stack.split(",").map((s) => s.trim().replace(/^["']|["']$/g, ""));
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    if (!GENERIC_FONT_FALLBACKS[lower]) return candidate;
  }
  const firstGeneric = candidates[0]?.toLowerCase();
  return GENERIC_FONT_FALLBACKS[firstGeneric] || DEFAULT_FONT.family;
}

function pickFontStyle(raw: RawNode): string {
  const bold = (raw.fontWeight || 400) >= 600;
  if (bold && raw.italic) return "Bold Italic";
  if (bold) return "Bold";
  if (raw.italic) return "Italic";
  return "Regular";
}

function resolveFontName(raw: RawNode): FontName {
  if (raw.fontName?.family) {
    return { family: raw.fontName.family, style: raw.fontName.style || "Regular" };
  }
  if (raw.fontFamily) {
    return { family: pickFontFamily(raw.fontFamily), style: pickFontStyle(raw) };
  }
  return DEFAULT_FONT;
}

const DEFAULT_FONT: FontName = { family: "Inter", style: "Regular" };
const loadedFonts = new Set<string>();
const imageCache = new Map<string, string>(); // url -> imageHash

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

async function ensureFont(requested: FontName): Promise<FontName> {
  const key = `${requested.family}::${requested.style}`;
  if (loadedFonts.has(key)) return requested;
  try {
    await figma.loadFontAsync(requested);
    loadedFonts.add(key);
    return requested;
  } catch {
    const fallbackKey = `${DEFAULT_FONT.family}::${DEFAULT_FONT.style}`;
    if (!loadedFonts.has(fallbackKey)) {
      await figma.loadFontAsync(DEFAULT_FONT);
      loadedFonts.add(fallbackKey);
    }
    return DEFAULT_FONT;
  }
}

async function resolveImageFill(fill: RawFill): Promise<Paint | null> {
  if (!fill.url) return null;
  try {
    let hash = imageCache.get(fill.url);
    if (!hash) {
      const res = await fetch(fill.url);
      const buf = await res.arrayBuffer();
      const image = figma.createImage(new Uint8Array(buf));
      hash = image.hash;
      imageCache.set(fill.url, hash);
    }
    return {
      type: "IMAGE",
      scaleMode: (fill.scaleMode as any) || "FILL",
      imageHash: hash,
      opacity: fill.opacity != null ? clamp01(fill.opacity) : 1,
    } as ImagePaint;
  } catch (err) {
    console.warn("Could not fetch image fill, using placeholder:", fill.url, err);
    return { type: "SOLID", color: { r: 0.85, g: 0.85, b: 0.85 } } as SolidPaint;
  }
}

async function resolveFills(fills?: RawFill[]): Promise<Paint[]> {
  if (!fills || !fills.length) return [];
  const out: Paint[] = [];
  for (const fill of fills) {
    if (!fill || !fill.type) continue;
    if (fill.type === "IMAGE") {
      const resolved = await resolveImageFill(fill);
      if (resolved) out.push(resolved);
    } else if (fill.type === "SOLID" && fill.color) {
      out.push({
        type: "SOLID",
        color: fill.color,
        opacity: fill.opacity != null ? clamp01(fill.opacity) : 1,
      } as SolidPaint);
    } else if (
      (fill.type === "GRADIENT_LINEAR" ||
        fill.type === "GRADIENT_RADIAL" ||
        fill.type === "GRADIENT_ANGULAR" ||
        fill.type === "GRADIENT_DIAMOND") &&
      fill.gradientStops &&
      fill.gradientTransform
    ) {
      out.push(fill as unknown as GradientPaint);
    }
  }
  return out;
}

function applyCorners(node: RectangleNode | FrameNode, raw: RawNode) {
  if (raw.cornerRadius != null) node.cornerRadius = raw.cornerRadius;
  if (
    raw.topLeftRadius != null ||
    raw.topRightRadius != null ||
    raw.bottomLeftRadius != null ||
    raw.bottomRightRadius != null
  ) {
    node.topLeftRadius = raw.topLeftRadius ?? 0;
    node.topRightRadius = raw.topRightRadius ?? 0;
    node.bottomLeftRadius = raw.bottomLeftRadius ?? 0;
    node.bottomRightRadius = raw.bottomRightRadius ?? 0;
  }
}

async function applyStrokes(node: RectangleNode | FrameNode, raw: RawNode) {
  if (!raw.strokes || !raw.strokes.length) return;
  node.strokes = await resolveFills(raw.strokes);
  if (raw.strokeWeight != null) node.strokeWeight = raw.strokeWeight;
}

function applyCommon(node: SceneNode, raw: RawNode) {
  node.name = raw.name || raw.type || node.name;
  if (raw.visible != null) node.visible = raw.visible;
  if (raw.opacity != null && "opacity" in node) {
    (node as MinimalBlendMixin).opacity = clamp01(raw.opacity);
  }
  if (raw.rotation != null && "rotation" in node) {
    (node as LayoutMixin).rotation = raw.rotation;
  }
}

async function buildRectangle(raw: RawNode): Promise<RectangleNode> {
  const rect = figma.createRectangle();
  rect.resize(Math.max(1, raw.width || 1), Math.max(1, raw.height || 1));
  rect.fills = await resolveFills(raw.fills);
  await applyStrokes(rect, raw);
  applyCorners(rect, raw);
  return rect;
}

async function buildText(raw: RawNode): Promise<TextNode> {
  const text = figma.createText();
  const font = await ensureFont(resolveFontName(raw));
  text.fontName = font;
  text.characters = raw.characters || "";
  if (raw.fontSize) text.fontSize = raw.fontSize;
  if (raw.textAlignHorizontal) text.textAlignHorizontal = raw.textAlignHorizontal;
  if (raw.textAlignVertical) text.textAlignVertical = raw.textAlignVertical;
  if (raw.letterSpacing) text.letterSpacing = raw.letterSpacing;
  if (raw.lineHeight) text.lineHeight = raw.lineHeight;
  if (raw.textDecoration) text.textDecoration = raw.textDecoration;

  const fills = raw.fills && raw.fills.length ? raw.fills : [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }];
  text.fills = await resolveFills(fills);

  if (raw.width && raw.height) {
    text.textAutoResize = "NONE";
    text.resize(Math.max(1, raw.width), Math.max(1, raw.height));
  }
  return text;
}

function buildSvg(raw: RawNode): SceneNode {
  try {
    const node = figma.createNodeFromSvg(raw.svg || "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>");
    if (raw.width && raw.height) {
      node.resize(Math.max(1, raw.width), Math.max(1, raw.height));
    }
    return node;
  } catch (err) {
    console.warn("Failed to parse SVG, using placeholder rectangle:", err);
    const fallback = figma.createRectangle();
    fallback.resize(Math.max(1, raw.width || 24), Math.max(1, raw.height || 24));
    fallback.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.9 } }];
    return fallback;
  }
}

async function buildFrame(raw: RawNode): Promise<FrameNode> {
  const frame = figma.createFrame();
  frame.resize(Math.max(1, raw.width || 100), Math.max(1, raw.height || 100));
  const frameFills = raw.fills && raw.fills.length ? raw.fills : raw.backgrounds;
  frame.fills = frameFills && frameFills.length ? await resolveFills(frameFills) : [];
  await applyStrokes(frame, raw);
  applyCorners(frame, raw);
  if (raw.clipsContent != null) frame.clipsContent = raw.clipsContent;

  if (raw.layoutMode && raw.layoutMode !== "NONE") {
    frame.layoutMode = raw.layoutMode;
    frame.primaryAxisSizingMode = raw.primaryAxisSizingMode || "FIXED";
    frame.counterAxisSizingMode = raw.counterAxisSizingMode || "FIXED";
    if (raw.primaryAxisAlignItems) frame.primaryAxisAlignItems = raw.primaryAxisAlignItems;
    if (raw.counterAxisAlignItems) frame.counterAxisAlignItems = raw.counterAxisAlignItems;
    frame.itemSpacing = raw.itemSpacing || 0;
    frame.paddingLeft = raw.paddingLeft || 0;
    frame.paddingRight = raw.paddingRight || 0;
    frame.paddingTop = raw.paddingTop || 0;
    frame.paddingBottom = raw.paddingBottom || 0;
  }

  for (const child of raw.children || []) {
    const built = await convert(child);
    if (built) frame.appendChild(built);
  }
  return frame;
}

async function convert(raw: RawNode): Promise<SceneNode | null> {
  if (!raw || !raw.type) return null;

  let node: SceneNode;
  switch (raw.type) {
    case "FRAME":
    case "GROUP":
    case "COMPONENT":
    case "INSTANCE":
      node = await buildFrame(raw);
      break;
    case "TEXT":
      node = await buildText(raw);
      break;
    case "SVG":
      node = buildSvg(raw);
      break;
    case "RECTANGLE":
    case "IMAGE":
    default:
      node = await buildRectangle(raw);
      break;
  }

  applyCommon(node, raw);
  if (raw.x != null && "x" in node) (node as LayoutMixin).x = raw.x;
  if (raw.y != null && "y" in node) (node as LayoutMixin).y = raw.y;
  return node;
}

async function importLayers(json: string) {
  const data = JSON.parse(json);
  const layers: RawNode[] = Array.isArray(data) ? data : [data];

  const root = figma.createFrame();
  root.name = "Imported from HTML";
  root.x = figma.viewport.center.x;
  root.y = figma.viewport.center.y;
  root.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];

  let maxW = 1;
  let maxH = 1;
  let built = 0;

  for (const layer of layers) {
    const node = await convert(layer);
    if (node) {
      root.appendChild(node);
      built++;
      maxW = Math.max(maxW, (layer.x || 0) + (layer.width || 0));
      maxH = Math.max(maxH, (layer.y || 0) + (layer.height || 0));
    }
  }
  root.resize(maxW, maxH);

  figma.currentPage.selection = [root];
  figma.viewport.scrollAndZoomIntoView([root]);
  return built;
}

figma.ui.onmessage = async (msg: { type: string; json?: string }) => {
  if (msg.type === "import-json" && msg.json) {
    try {
      const count = await importLayers(msg.json);
      figma.ui.postMessage({ type: "import-complete", count });
    } catch (err) {
      figma.ui.postMessage({
        type: "import-error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  if (msg.type === "close") {
    figma.closePlugin();
  }
};
