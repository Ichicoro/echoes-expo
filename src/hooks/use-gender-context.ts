import { resolveGenderContext, type GrammaticalGender } from '@/i18n/gender';
import { useSettingsStore } from '@/store/settings';

/**
 * The i18next `context` for strings that grammatically agree with the person
 * being addressed, or undefined to use the neutral base key.
 *
 * Pass it explicitly at the call sites that need it — `t('key', { context })`.
 * Only second-person copy qualifies: this describes the device owner, so it
 * says nothing about other board members, whose gender the app never knows.
 */
export function useGenderContext(): GrammaticalGender | undefined {
  const setting = useSettingsStore((s) => s.grammaticalGender);
  return resolveGenderContext(setting);
}
