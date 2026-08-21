/**
 * The novelty-receipt model. A receipt is a flat list of rows so the renderer
 * (paper on screen) and the plain-text builder (clipboard) stay in sync — one
 * source of truth, two outputs.
 */

/** Character width of the plain-text receipt. 32 is what a 58mm thermal roll fits. */
export const RECEIPT_COLUMNS = 32;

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

function padPair(label: string, value: string, filler = ' '): string {
  const room = RECEIPT_COLUMNS - label.length - value.length;
  if (room <= 0) return `${label} ${value}`.slice(0, RECEIPT_COLUMNS);
  return label + filler.repeat(room) + value;
}

function center(text: string): string {
  if (text.length >= RECEIPT_COLUMNS) return text;
  return ' '.repeat(Math.floor((RECEIPT_COLUMNS - text.length) / 2)) + text;
}

/** The same receipt as monospaced text, for sharing / pasting into a chat. */
export function receiptToText(rows: ReceiptRow[]): string {
  return rows
    .map((row) => {
      switch (row.kind) {
        case 'center':
          return center(row.text);
        case 'left':
          return row.text;
        case 'pair':
          return padPair(row.label, row.value, row.strong ? ' ' : '.');
        case 'rule':
          return (row.style === 'solid' ? '=' : '-').repeat(RECEIPT_COLUMNS);
        case 'gap':
          return '';
        case 'barcode':
          return `${center('|| ||| | |||| || | ||| ||')}\n${center(row.value)}`;
      }
    })
    .join('\n');
}
