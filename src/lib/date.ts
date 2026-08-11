import type { Language } from '@/i18n';
import i18next from '@/i18n';
import { format, parseISO } from 'date-fns';
import { enUS, it } from 'date-fns/locale';
import type { Locale } from 'date-fns/locale';

const LOCALES: Record<Language, Locale> = { en: enUS, it };

function activeLocale(): Locale {
  // i18next resolves regional tags (it-CH) to the base language we ship.
  return LOCALES[i18next.resolvedLanguage as Language] ?? enUS;
}

function toDate(value: Date | string): Date {
  return typeof value === 'string' ? parseISO(value) : value;
}

/**
 * Long localized date — "Wed, Mar 5, 2026" in en, "mer 5 marzo 2026" in it.
 * `PPP` is a locale-defined pattern rather than a fixed field order, so the
 * components rearrange per language instead of staying in US order.
 */
export function formatExpenseDate(value: Date | string): string {
  return format(toDate(value), 'PPP', { locale: activeLocale() });
}

/** Localized date + time. `p` follows the locale's 12/24-hour convention. */
export function formatDateTime(value: Date | string): string {
  return format(toDate(value), 'PP p', { locale: activeLocale() });
}

/** Wire format for the API — must stay ISO regardless of locale. */
export function formatDateForApi(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}
