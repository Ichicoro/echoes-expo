import { getLocales } from 'expo-localization';
import i18next, { changeLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import it from './locales/it.json';

export const SUPPORTED_LANGUAGES = ['en', 'it'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Shown in the settings language picker; each label is in its own language. */
export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  it: 'Italiano',
};

export const FALLBACK_LANGUAGE: Language = 'en';

const resources = { en, it } as const;

export function isSupportedLanguage(value: string | null | undefined): value is Language {
  return !!value && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/**
 * First device locale we actually ship, matched on the base language so that
 * regional tags (it-CH, en-GB) resolve instead of silently falling back.
 */
export function deviceLanguage(): Language {
  for (const locale of getLocales()) {
    if (isSupportedLanguage(locale.languageCode)) return locale.languageCode;
  }
  return FALLBACK_LANGUAGE;
}

/**
 * `stored` is the user's explicit override from settings, or null to follow the
 * device. Called once at startup, before the splash screen hides.
 */
export function initI18n(stored?: string | null) {
  if (i18next.isInitialized) return i18next;

  i18next.use(initReactI18next);
  i18next.init({
    resources,
    lng: isSupportedLanguage(stored) ? stored : deviceLanguage(),
    fallbackLng: FALLBACK_LANGUAGE,
    defaultNS: 'common',
    // React already escapes everything it renders.
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  return i18next;
}

export function setLanguage(language: Language) {
  return changeLanguage(language);
}

export default i18next;
