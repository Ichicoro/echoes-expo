import { requireOptionalNativeModule } from 'expo';

/**
 * Grammatical forms used for agreement. `neutral` is an explicit choice, not
 * the same as "unset" — an unset preference is reported as `null`.
 */
export type GrammaticalGender = 'feminine' | 'masculine' | 'neutral';

interface ExpoGrammaticalGenderModule {
  getPreferred(): GrammaticalGender | null;
  setPreferred(gender: GrammaticalGender | null): void;
}

// Optional so the JS bundle still runs against a dev build that predates this
// module (and on web, where there's no native side at all) instead of throwing
// at import time.
const native = requireOptionalNativeModule<ExpoGrammaticalGenderModule>('ExpoGrammaticalGender');

/**
 * The user's preferred grammatical gender, or null when they haven't chosen
 * one. On iOS this is the system Term of Address (Settings → General → Language
 * & Region, iOS 17+). On Android it is this app's own value, stored through
 * GrammaticalInflectionManager (API 34+).
 */
export function getPreferredGrammaticalGender(): GrammaticalGender | null {
  return native?.getPreferred() ?? null;
}

/**
 * Persists an app-scoped preference. Android only — iOS exposes no setter for
 * the system Term of Address, so this is a no-op there and the in-app override
 * has to be stored by the caller.
 */
export function setPreferredGrammaticalGender(gender: GrammaticalGender | null): void {
  native?.setPreferred(gender);
}

/** Whether the native module is present in the running build. */
export const isGrammaticalGenderAvailable = native != null;
