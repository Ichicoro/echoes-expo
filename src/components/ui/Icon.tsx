import { SymbolView } from '@/components/ui/SymbolView';
import { glyphFromAndroidAsset } from '@/lib/material-glyph';
import { Icon as UniversalIcon } from '@expo/ui';
import { Platform, type ImageSourcePropType } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

type IconProps = React.ComponentProps<typeof UniversalIcon>;
type IconSelectSpec = Parameters<typeof UniversalIcon.select>[0];

// @expo/ui's universal Icon renders `null` on web, so the web branch draws the
// same Material glyph the Android side names, through SymbolView.
type WebIconName = { ios?: SFSymbol; android?: ImageSourcePropType };

export function Icon(props: IconProps) {
  if (Platform.OS !== 'web') return <UniversalIcon {...props} />;

  const { name, size = 24, color, style } = props;
  const spec: WebIconName =
    typeof name === 'string'
      ? { ios: name }
      : typeof name === 'number'
        ? { android: name }
        : (name as WebIconName);
  const derived = glyphFromAndroidAsset(spec.android);
  if (!derived && !spec.ios) return null;

  // SymbolView reads "filled" off the iOS name; when only the drawable says so,
  // hand it a synthetic one.
  const ios = spec.ios ?? (derived?.filled ? (`${derived.glyph}.fill` as SFSymbol) : undefined);
  const resolved = derived ? { ios, web: derived.glyph } : (ios as SFSymbol);

  return <SymbolView name={resolved as never} size={size} tintColor={color as string | undefined} style={style} />;
}

// On web the return value is only ever read back by this component, which
// understands the whole spec; on native it picks the platform's side.
Icon.select = (spec: IconSelectSpec) =>
  Platform.OS === 'web' ? (spec as unknown as SFSymbol) : UniversalIcon.select(spec);
