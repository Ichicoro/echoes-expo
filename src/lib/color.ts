/** Relative luminance per WCAG, used to pick text/background pairings that stay readable. */
function relativeLuminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [rl, gl, bl] = [r, g, b].map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

function contrastRatio(hexA: string, hexB: string): number {
  const [la, lb] = [relativeLuminance(hexA), relativeLuminance(hexB)].sort((a, b) => b - a);
  return (la + 0.05) / (lb + 0.05);
}

/**
 * Darkens a hex color (in HSL lightness) until it has enough contrast against white text.
 * Some theme colors (e.g. pastel accents) look fine with dark text but aren't dark enough
 * for white text to stay legible on platforms that render it that way.
 */
export function darkenForWhiteText(hex: string, minContrast = 4.5): string {
  const normalized = hex.startsWith('#') ? hex : `#${hex}`;
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(normalized.slice(i, i + 2), 16));

  for (let step = 0; step < 20 && contrastRatio(rgbToHex(r, g, b), '#ffffff') < minContrast; step++) {
    r = Math.round(r * 0.92);
    g = Math.round(g * 0.92);
    b = Math.round(b * 0.92);
  }

  return rgbToHex(r, g, b);
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.startsWith('#') ? hex : `#${hex}`;
  return [1, 3, 5].map((i) => parseInt(normalized.slice(i, i + 2), 16)) as [number, number, number];
}

/** Blends a hex color toward white by `amount` (0-1). */
export function lighten(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return rgbToHex(mix(r), mix(g), mix(b));
}

/** Blends a hex color toward black by `amount` (0-1). */
export function darken(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (c: number) => Math.round(c * (1 - amount));
  return rgbToHex(mix(r), mix(g), mix(b));
}
