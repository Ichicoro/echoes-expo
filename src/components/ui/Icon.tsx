import { SymbolView } from '@/components/ui/SymbolView';
import { glyphFromAndroidAsset } from '@/lib/material-glyph';
import { Icon as UniversalIcon } from '@expo/ui';
import { Image as SwiftUIImage } from '@expo/ui/swift-ui';
import { Platform, type ImageSourcePropType } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

/**
 * A custom SF Symbol from assets/symbols (see plugins/with-ios-custom-symbols.js). iOS loads
 * these by asset name, not `systemName`, so they're marked rather than passed as bare strings.
 */
export type CustomSymbol = { readonly customSymbol: string };

type UniversalIconProps = React.ComponentProps<typeof UniversalIcon>;
type IconName = UniversalIconProps['name'] | CustomSymbol;
type IconProps = Omit<UniversalIconProps, 'name'> & { name: IconName };
type IconSelectSpec = Omit<Parameters<typeof UniversalIcon.select>[0], 'ios'> & {
  ios: SFSymbol | CustomSymbol;
};

function isCustomSymbol(name: unknown): name is CustomSymbol {
  return typeof name === 'object' && name !== null && 'customSymbol' in name;
}

// @expo/ui's universal Icon renders `null` on web, so the web branch draws the
// same Material glyph the Android side names, through SymbolView.
type WebIconName = { ios?: SFSymbol | CustomSymbol; android?: ImageSourcePropType };

export function Icon(props: IconProps) {
  const { name } = props;
  if (Platform.OS === 'ios' && isCustomSymbol(name)) {
    // What UniversalIcon does, but through `assetName`. It also folds `style` and the lifecycle
    // props into modifiers; no custom-symbol call site uses those yet.
    return (
      <SwiftUIImage
        assetName={name.customSymbol}
        size={props.size}
        color={props.color}
        onPress={props.onPress}
        modifiers={props.modifiers}
      />
    );
  }
  // A custom symbol has no Android rendering; Icon.select picks the drawable there.
  if (isCustomSymbol(name) && Platform.OS !== 'web') return null;
  if (Platform.OS !== 'web') return <UniversalIcon {...(props as UniversalIconProps)} />;

  const { size = 24, color, style } = props;
  const spec: WebIconName =
    typeof name === 'string'
      ? { ios: name }
      : typeof name === 'number'
        ? { android: name }
        : (name as WebIconName);
  const derived = glyphFromAndroidAsset(spec.android);
  // Web draws Material glyphs, so a custom symbol only shows through its Android drawable.
  const named = isCustomSymbol(spec.ios) ? undefined : spec.ios;
  if (!derived && !named) return null;

  // SymbolView reads "filled" off the iOS name; when only the drawable says so,
  // hand it a synthetic one.
  const ios = named ?? (derived?.filled ? (`${derived.glyph}.fill` as SFSymbol) : undefined);
  const resolved = derived ? { ios, web: derived.glyph } : (ios as SFSymbol);

  return <SymbolView name={resolved as never} size={size} tintColor={color as string | undefined} style={style} />;
}

// On web the return value is only ever read back by this component, which
// understands the whole spec; on native it picks the platform's side.
// A spec with a system symbol keeps the universal type, so it still fits props that take only
// SF Symbols or images (e.g. Stack.Toolbar.Button's `icon`).
function select(spec: Parameters<typeof UniversalIcon.select>[0]): ReturnType<typeof UniversalIcon.select>;
function select(spec: IconSelectSpec): IconName;
function select(spec: IconSelectSpec): IconName {
  if (Platform.OS === 'web') return spec as unknown as SFSymbol;
  if (Platform.OS === 'ios') return spec.ios;
  return UniversalIcon.select(spec as Parameters<typeof UniversalIcon.select>[0]);
}
Icon.select = select;

/** Names a custom SF Symbol (assets/symbols/<name>.svg) for `Icon`. */
Icon.custom = (name: string): CustomSymbol => ({ customSymbol: name });
