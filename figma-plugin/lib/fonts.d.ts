// Type surface for fonts.js so code.ts stays fully type-checked by tsc.
export const GENERIC_FONT_FALLBACKS: Record<string, string>;
export const DEFAULT_FONT: { family: string; style: string };
export const BOLD_WEIGHT_THRESHOLD: number;
export function pickFontFamily(stack: string): string;
export function pickFontStyle(fontWeight?: number, italic?: boolean): string;
export function resolveFontName(raw: {
  fontName?: { family?: string; style?: string };
  fontFamily?: string;
  fontWeight?: number;
  italic?: boolean;
}): { family: string; style: string };
