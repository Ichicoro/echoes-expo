export const APP_NAME = 'Echoes';
export const DEFAULT_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://zeldas-macbook-pro.local:3000';

// Sentry DSNs are meant to be embedded in client bundles - not a secret.
export const SENTRY_DSN =
  process.env.EXPO_PUBLIC_SENTRY_DSN ??
  'https://cfc39c325a5195db4e7f69df2e3bf381@o4511768570232832.ingest.de.sentry.io/4511768661196880';

export const CURRENCY_SYMBOL = 'E';
export const CURRENCY_NAME = 'Echo';
export const CURRENCY_NAME_PLURAL = 'Echoes';
export const CURRENCY_DECIMALS = 2;

export const SHOW_QR_CODE_LOGO = false; // Set to true to show the Echoes logo in the QR code, false to hide it
