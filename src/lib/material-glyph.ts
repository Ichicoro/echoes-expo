import { Asset } from 'expo-asset';
import type { ImageSourcePropType } from 'react-native';

/**
 * Web only: the Material glyph an Android drawable asset stands for.
 *
 * `@expo/material-symbols/share.xml` registers as an asset called "share"; the
 * app's own drawables are exported as "<glyph>_rounded_fill". Either way the
 * glyph name is the leading part, and `_fill` says whether it's filled.
 *
 * Metro hands the asset over as a registry id in dev and as a hashed URL
 * ("/assets/…/share.<hash>.xml") in a static export, so both are read.
 */
export function glyphFromAndroidAsset(source: ImageSourcePropType | string | undefined) {
  let name: string | null = null;
  if (typeof source === 'number') {
    try {
      name = Asset.fromModule(source).name;
    } catch {
      return null;
    }
  } else if (typeof source === 'string' && /\.xml(\?|$)/.test(source)) {
    name = source.split('/').pop()?.split('.')[0] ?? null;
  }
  if (!name) return null;
  return { glyph: name.replace(/(_rounded)?(_fill)?$/, ''), filled: /_fill$/.test(name) };
}
