// Fixed-order categorical palette (8 hues, validated for CVD-safe adjacent
// contrast in both light and dark mode against this app's surfaces — see
// habits-backend statistics feature plan). Order matters: it's the
// colorblind-safety mechanism, so slots are assigned in this order and never
// re-sorted by value.
const CATEGORICAL_LIGHT = [
  '#2a78d6', // blue
  '#eb6834', // orange
  '#1baf7a', // aqua
  '#eda100', // yellow
  '#e87ba4', // magenta
  '#008300', // green
  '#4a3aa7', // violet
  '#e34948', // red
];

const CATEGORICAL_DARK = [
  '#3987e5',
  '#d95926',
  '#199e70',
  '#c98500',
  '#d55181',
  '#008300',
  '#9085e9',
  '#e66767',
];

const OTHER_COLOR_LIGHT = '#9a9890';
const OTHER_COLOR_DARK = '#6f6d67';

/**
 * Assigns fixed-order categorical colors to up to 8 slots; anything beyond
 * that should be folded into an "Other" bucket by the caller before this is
 * called, since a 9th generated hue can't be validated as CVD-safe.
 */
export function categoricalColor(index: number, mode: 'light' | 'dark'): string {
  const palette = mode === 'dark' ? CATEGORICAL_DARK : CATEGORICAL_LIGHT;
  return palette[index % palette.length];
}

export function otherColor(mode: 'light' | 'dark'): string {
  return mode === 'dark' ? OTHER_COLOR_DARK : OTHER_COLOR_LIGHT;
}

export const MAX_CATEGORICAL_SLICES = CATEGORICAL_LIGHT.length;
