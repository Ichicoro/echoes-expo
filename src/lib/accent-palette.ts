import { argbFromHex, hexFromArgb, TonalPalette } from '@material/material-color-utilities';

export type AccentPalette = {
  /** M3 `primary`: fills, links, tints. */
  accent: string;
  /** Text and icons drawn on an `accent` fill (M3 `onPrimary`). */
  onAccent: string;
  /** `accent` while pressed — one tone further from the surface. */
  accentPressed: string;
  /** A quieter accent surface for selections (M3 `primaryContainer`). */
  accentContainer: string;
};

/**
 * Derives the accent roles from a seed color the way Material 3 does: one HCT tonal palette,
 * sampled at the tones M3 assigns each role per scheme. Unlike blending toward white or black
 * in RGB, moving along the palette keeps hue and colorfulness steady, and dark mode picks up a
 * lighter tone — so a deep seed like the default plum stays legible on a near-black page.
 *
 * `TonalPalette.fromInt` keeps the seed's own chroma (the "fidelity" behaviour) rather than
 * pinning it the way the tonal-spot scheme does, so a muted preset stays muted.
 */
export function accentPalette(seed: string, mode: 'light' | 'dark'): AccentPalette {
  const palette = TonalPalette.fromInt(argbFromHex(seed));
  const tone = (t: number) => hexFromArgb(palette.tone(t)).toUpperCase();

  return mode === 'dark'
    ? { accent: tone(80), onAccent: tone(20), accentPressed: tone(70), accentContainer: tone(30) }
    : { accent: tone(40), onAccent: tone(100), accentPressed: tone(30), accentContainer: tone(90) };
}
