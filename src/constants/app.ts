export const APP_NAME = 'Echoes';
export const DEFAULT_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://zeldas-macbook-pro.local:3000';

// Supplied per-build via EXPO_PUBLIC_SENTRY_DSN (.env.production locally, an EAS
// secret on EAS, a repo secret in CI). Deliberately has no fallback: a DSN baked
// into a public repo lets anyone send events into the project, and a fork would
// silently report its crashes here. Undefined is fine - Sentry.init then has no
// transport and quietly collects nothing.
export const SENTRY_DSN: string | undefined = process.env.EXPO_PUBLIC_SENTRY_DSN;

export const CURRENCY_SYMBOL = 'E';
export const CURRENCY_NAME = 'Echo';
export const CURRENCY_NAME_PLURAL = 'Echoes';
export const CURRENCY_DECIMALS = 2;

export const SHOW_QR_CODE_LOGO = false; // Set to true to show the Echoes logo in the QR code, false to hide it
