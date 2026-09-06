import { glyphFromAndroidAsset } from '@/lib/material-glyph';
import { loadWebFonts, MATERIAL_SYMBOLS_ROUNDED_FAMILY } from '@/lib/web-fonts';
import type { SymbolViewProps } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

export type { SymbolViewProps } from 'expo-symbols';

// Call sites that pass a bare SF Symbol string (iOS-only by intent) still
// need something on web. Only the handful actually used in the app.
const SF_TO_MATERIAL: Record<string, string> = {
  xmark: 'close',
  'chevron.down': 'keyboard_arrow_down',
  'chevron.right': 'chevron_right',
  checkmark: 'check',
  plus: 'add',
  trash: 'delete',
};

const WEIGHT_TO_WGHT: Record<string, number> = {
  ultraLight: 200,
  thin: 100,
  light: 300,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  heavy: 700,
  black: 700,
};

function resolveName(name: SymbolViewProps['name']): { glyph: string | null; filled: boolean } {
  if (typeof name === 'string') {
    return { glyph: SF_TO_MATERIAL[name] ?? null, filled: name.endsWith('.fill') };
  }
  // A few call sites hand the Android side a drawable asset instead of a name.
  const asset = glyphFromAndroidAsset(name.android as unknown as string);
  const glyph =
    name.web ??
    asset?.glyph ??
    (typeof name.android === 'string' ? name.android : null) ??
    (name.ios ? SF_TO_MATERIAL[name.ios] : null) ??
    null;
  // The Android side of a `{ios, android}` pair is the outline glyph; whether
  // the design wants it filled is only recorded on the iOS side (or the asset name).
  return { glyph, filled: (name.ios?.endsWith('.fill') || asset?.filled) ?? false };
}

/**
 * Material Symbols Rounded via font ligatures: the glyph name *is* the text.
 */
export function SymbolView(props: SymbolViewProps) {
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    loadWebFonts().then(() => setFontsReady(true));
  }, []);

  const { glyph, filled } = resolveName(props.name);
  if (!glyph) return <>{props.fallback ?? null}</>;

  const size = props.size ?? 24;
  const weight = typeof props.weight === 'string' ? props.weight : props.weight?.ios;
  const wght = WEIGHT_TO_WGHT[weight ?? 'regular'] ?? 400;

  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, props.style]}>
      {fontsReady && (
        <Text
          selectable={false}
          style={{
            fontFamily: MATERIAL_SYMBOLS_ROUNDED_FAMILY,
            fontSize: size,
            lineHeight: size,
            color: props.tintColor ?? '#7d9bd4',
            // react-native-web passes unknown style keys through to the DOM
            // as CSS; these drive the variable font's axes.
            fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' ${wght}, 'opsz' ${Math.min(48, Math.max(20, size))}`,
            fontFeatureSettings: "'liga'",
          } as never}
        >
          {glyph}
        </Text>
      )}
    </View>
  );
}
