import {
  getPreferredGrammaticalGender,
  type GrammaticalGender,
} from 'expo-grammatical-gender';

export type { GrammaticalGender };

/** What the user picked in Settings; `system` defers to the OS preference. */
export type GrammaticalGenderSetting = 'system' | GrammaticalGender;

export const GRAMMATICAL_GENDERS: GrammaticalGender[] = ['neutral', 'feminine', 'masculine'];

export function isGrammaticalGenderSetting(
  value: string | null | undefined,
): value is GrammaticalGenderSetting {
  return value === 'system' || GRAMMATICAL_GENDERS.includes(value as GrammaticalGender);
}

/**
 * Resolves the setting to the i18next `context` suffix to look up.
 *
 * Returns undefined for neutral and for an unset system preference — both mean
 * "use the base key", which is written neutrally. Passing `undefined` (rather
 * than the string 'neutral') keeps i18next from hunting for a `_neutral`
 * variant that deliberately doesn't exist.
 */
export function resolveGenderContext(
  setting: GrammaticalGenderSetting,
): GrammaticalGender | undefined {
  const resolved = setting === 'system' ? getPreferredGrammaticalGender() : setting;
  return resolved === 'feminine' || resolved === 'masculine' ? resolved : undefined;
}
