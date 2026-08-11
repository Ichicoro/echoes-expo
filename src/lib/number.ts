import { CURRENCY_DECIMALS } from '@/constants/app';
import i18next from '@/i18n';

/**
 * Locale-aware decimal formatting for money amounts. Deliberately `decimal`
 * and not `currency` style: the E symbol is part of the app's branding and is
 * rendered separately, so only the digits are localized (1,234.56 / 1.234,56).
 *
 * Hermes on RN 0.86 ships full ICU, so Intl is available on both platforms.
 */
export function formatAmount(amount: number): string {
  return new Intl.NumberFormat(i18next.resolvedLanguage, {
    minimumFractionDigits: CURRENCY_DECIMALS,
    maximumFractionDigits: CURRENCY_DECIMALS,
  }).format(amount);
}

/** Percentages, rounded to whole numbers as the stats screens display them. */
export function formatPercent(fraction: number): string {
  return new Intl.NumberFormat(i18next.resolvedLanguage, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(fraction);
}
