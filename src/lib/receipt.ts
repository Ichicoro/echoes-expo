/**
 * The novelty-receipt model. A receipt is a flat list of rows, built once and
 * handed to the renderer — the paper on screen is the only output, and it
 * leaves the app as a picture of itself.
 */

export type ReceiptRow =
  | { kind: 'center'; text: string; emphasis?: 'title' | 'strong' | 'muted' }
  | { kind: 'left'; text: string; muted?: boolean }
  | { kind: 'pair'; label: string; value: string; strong?: boolean; muted?: boolean }
  | { kind: 'rule'; style?: 'dashed' | 'solid' }
  | { kind: 'gap' }
  | { kind: 'barcode'; value: string };

/**
 * FNV-1a over the expense id. Every random-looking flourish on the receipt
 * (which joke it prints, its register number, its barcode) is derived from
 * this, so the same expense always prints the same receipt — re-printing it
 * shuffling the jokes would give away that none of it is real.
 */
export function receiptSeed(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Picks from a list by seed. `salt` gives one seed several independent picks. */
export function pickBySeed<T>(items: readonly T[], seed: number, salt = 0): T {
  return items[(seed + Math.imul(salt, 0x9e3779b1)) % items.length];
}

function digits(seed: number, salt: number, length: number): string {
  return String((seed ^ Math.imul(salt, 0x45d9f3b)) >>> 0)
    .padStart(length, '0')
    .slice(-length);
}

/** "REG #04 · LANE 2"-style hardware identity for the store. */
export function registerLabels(seed: number) {
  return {
    register: digits(seed, 1, 2),
    lane: (seed % 7) + 1,
    receiptNumber: `${digits(seed, 2, 4)}-${digits(seed, 3, 4)}`,
  };
}

/** Bar widths for the fake barcode, in 1–3 "modules". */
export function barcodeBars(seed: number, count = 38): number[] {
  const bars: number[] = [];
  let state = seed || 1;
  for (let i = 0; i < count; i++) {
    // xorshift32 — cheap, and deterministic from the same expense id.
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    bars.push((Math.abs(state) % 3) + 1);
  }
  return bars;
}

/** Three to five filled stars out of five, seeded. */
export function starRating(seed: number): string {
  const filled = 3 + (seed % 3);
  return '*'.repeat(filled) + 'ø'.repeat(5 - filled);
}
