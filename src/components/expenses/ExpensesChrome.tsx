import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { darken, darkenForWhiteText, lighten, withAlpha } from '@/lib/color';
import { useSettingsStore, type BackgroundTint } from '@/store/settings';
import { Button, Host, Icon, Row, Text as UIText } from '@expo/ui';
import {
  Button as ComposeButton,
  FilledTonalButton as ComposeFilledTonalButton,
  IconButton as ComposeIconButton,
  Surface as ComposeSurface,
} from '@expo/ui/jetpack-compose';
import { clip, size as composeSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import {
  ContextMenu,
  GlassEffectContainer,
  Button as SwiftUIButton,
  RNHostView as SwiftUIHostView,
} from '@expo/ui/swift-ui';
import { buttonStyle, font, frame, glassEffect, padding } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useToastClearance } from '@/components/ToastProvider';

import {
  bottomFadeGradient,
  BUTTON_NAV_MIN_INSET,
  FADE_OVERHANG,
  useSuppressNavigationBarFade,
} from '@/components/NavigationBarFade';
import type { ExpenseRowAction, ExpensesChromeActions } from './ExpensesChrome.types';

export type { ExpenseRowAction } from './ExpensesChrome.types';

// The expenses screen's native chrome: the header capsule, the bottom glass
// bar and the row context menu. All of it is SwiftUI/Compose hosted through
// @expo/ui, which has no web side — ExpensesChrome.web.tsx is the plain
// react-native-web rendering of the same three pieces.

// iOS only: `buttonStyle('plain')` contributes no padding of its own, unlike the glass
// button styles, so the height has to be pinned explicitly. 44 is the standard height a
// regular-size control resolves to. Android is left on Material's own button metrics.
const GLASS_BUTTON_HEIGHT = 44;

// Liquid Glass elements only blend with each other inside a GlassEffectContainer, and
// the container's `spacing` is the blend radius — it has to exceed the gap between the
// buttons for their glass to interact. No Compose equivalent, so Android renders bare.
function GlassBar({ children, spacing = 10 }: { children: React.ReactNode; spacing?: number }) {
  if (Platform.OS !== 'ios') return <>{children}</>;
  return <GlassEffectContainer spacing={spacing}>{children}</GlassEffectContainer>;
}

// One button for both platforms. iOS gets a Liquid Glass capsule; Android gets the
// stock Material filled / filled-tonal pair, recolored to the accent and otherwise
// left on Material's own metrics — the height, content padding, corner radius and
// drop shadow we used to pin by hand were all fighting them. The universal `Button`
// can't express "tonal", and its container color comes from the Host seedColor, so
// Android still goes through the Compose components directly.
function GlassBarButton({
  icon,
  iconSize,
  iconStyle,
  label,
  tinted = false,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  iconSize: number;
  iconStyle?: { paddingTop?: number };
  label: string;
  tinted?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const mode = useResolvedThemeMode();
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);

  // Material derives filled/tonal colors from a generated scheme; we only have the raw
  // accent, so the two container/content pairs are mixed from it the same way a scheme
  // would — the tonal pair lands near-white on light and a muted accent on dark.
  const androidColors = tinted
    // Filled carries white label text, so a pastel accent gets darkened until that stays legible.
    ? { containerColor: darkenForWhiteText(theme.accent), contentColor: '#ffffff' }
    : mode === 'dark'
      ? { containerColor: darken(theme.accent, 0.55), contentColor: lighten(theme.accent, 0.7) }
      : { containerColor: lighten(theme.accent, 0.82), contentColor: darken(theme.accent, 0.45) };

  const contentColor = Platform.OS === 'android' ? androidColors.contentColor : theme.text;

  const content = (
    <Row
      spacing={6}
      alignment="center"
      modifiers={
        Platform.OS === 'ios'
          ? [padding({ horizontal: 16 }), frame({ height: GLASS_BUTTON_HEIGHT })]
          : []
      }
    >
      <Icon
        name={icon}
        // Material sizes button icons at 18dp; the iOS sizes are tuned per-glyph.
        size={Platform.OS === 'android' ? 18 : iconSize}
        color={contentColor}
        // Compose rejects negative padding outright (it throws, killing the
        // process), so the optical nudge stays iOS-only.
        style={Platform.OS === 'ios' ? iconStyle : undefined}
      />
      <UIText
        textStyle={{
          fontFamily: useSystemFont ? undefined : 'Figtree',
          // Material's label-large metrics on Android; iOS matches the glass bar's own.
          fontWeight: Platform.OS === 'android' ? '500' : '800',
          fontSize: Platform.OS === 'android' ? 18 : 18,
          // Matches the tracking the tw Text layer applies to Figtree elsewhere.
          letterSpacing: useSystemFont ? undefined : 0.5,
          color: contentColor,
        }}
        modifiers={
          Platform.OS === 'ios'
            ? [font({ family: useSystemFont ? undefined : 'Figtree', textStyle: 'body', weight: 'heavy' })]
            : []
        }
      >
        {label}
      </UIText>
    </Row>
  );

  if (Platform.OS === 'android') {
    const AndroidButton = tinted ? ComposeButton : ComposeFilledTonalButton;
    return (
      <AndroidButton onClick={onPress} colors={androidColors}>
        {content}
      </AndroidButton>
    );
  }

  return (
    <Button
      variant="outlined"
      onPress={onPress}
      modifiers={[
        // `buttonStyle('glass')` paints its glass internally and so never
        // blends with siblings — the container only sees `glassEffect`.
        buttonStyle('plain'),
        glassEffect({
          glass: {
            variant: 'regular',
            interactive: true,
            // The primary keeps its fixed strength — it's the accent button, so it answers to
            // neither the tint setting nor the mode. The secondary is decoration and does.
            ...(tinted
              ? { tint: `${theme.accent}88` }
              : glassTint(theme.accent, backgroundTint, mode, SECONDARY_GLASS_TINT)),
          },
          shape: 'capsule',
        }),
      ]}
    >
      {content}
    </Button>
  );
}

// Header controls sit in a shorter bar than the bottom one, so they get their own
// metrics. UIKit's own bar-button spacing isn't adjustable, which is why these are
// plain @expo/ui buttons inside a single Stack.Toolbar.View rather than three
// Stack.Toolbar.Buttons — laying them out ourselves is the only way to tighten the gap.
//
// The glass lives on the enclosing Row, not on each button: three separate glass
// capsules this close together get bridged by the metaball blend into a lumpy blob.
// One capsule with bare icons inside is what the native toolbar renders anyway.
const HEADER_BUTTON_SIZE = 32;
const HEADER_BUTTON_SPACING = Platform.OS === 'ios' ? 18 : 18;

// How much accent the header capsule's glass carries, per tint level. Untinted glass reads as
// plain grey next to an accented bottom bar, but this capsule sits behind icons rather than a
// label, so it runs far lighter than the bottom bar's primary button (which tints at 0x88/53%)
// — enough to pick up the hue, not enough to compete with the glyphs.
const HEADER_GLASS_TINT = { subtle: 0.08, medium: 0.14, strong: 0.22 } as const;

// The secondary bottom-bar button. Heavier than the header capsule (it carries a label, and it
// sits right next to the primary, where plain grey reads as a different material rather than a
// quieter version of the same one) but nowhere near the primary's 53% — the gap between the two
// is what makes it legible as secondary.
const SECONDARY_GLASS_TINT = { subtle: 0.08, medium: 0.15, strong: 0.2 } as const;

/**
 * The `glass` tint for a decorative (non-accent) control, or nothing at all.
 *
 * Light mode gets no tint: glass over a light background is already close to white, so the same
 * alpha that reads as a hint of color on dark reads as a dirty smudge there — the material has
 * no depth left to carry it. Dark mode is where the tint does its job.
 */
function glassTint(
  accent: string,
  backgroundTint: BackgroundTint,
  mode: 'light' | 'dark',
  levels: Record<Exclude<BackgroundTint, 'off'>, number>
) {
  if (backgroundTint === 'off' || mode === 'light') return {};
  return { tint: withAlpha(accent, levels[backgroundTint]) };
}

// Material's IconButton is a bare Box, not a Surface, so its ripple reads
// `LocalContentColor` from *outside* the button — the `colors` prop only reaches the
// icon, never the state layer. Nothing above provides that local here (the Host sets up
// a theme, not a Surface), so it falls back to Material's default of solid black, which
// is invisible on a dark header. A transparent Surface exists purely to publish the
// content color the ripple should use; on iOS the glass capsule handles its own
// highlight and this renders nothing.
function HeaderRippleColor({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  if (Platform.OS !== 'android') return <>{children}</>;
  return (
    <ComposeSurface color="#00000000" contentColor={theme.text}>
      {children}
    </ComposeSurface>
  );
}

function HeaderIconButton({ icon, onPress }: { icon: React.ComponentProps<typeof Icon>['name']; onPress: () => void }) {
  const theme = useTheme();

  // `frame` is a SwiftUI modifier, so on Android the button falls back to the
  // Material text-button metrics — a ~58dp min width plus its own content
  // padding, which the universal Button doesn't let us override. That's what
  // spreads the icons out. IconButton has neither, so pinning it with `size`
  // is what actually gets Android down to the iOS metrics.
  if (Platform.OS === 'android') {
    return (
      <ComposeIconButton
        onClick={onPress}
        modifiers={[composeSize(HEADER_BUTTON_SIZE, HEADER_BUTTON_SIZE)]}
      >
        <Icon name={icon} size={24} color={theme.text} />
      </ComposeIconButton>
    );
  }

  return (
    <Button
      variant="text"
      onPress={onPress}
      modifiers={[buttonStyle('plain')]}
    >
      <Row
        alignment="center"
        modifiers={[frame({ width: HEADER_BUTTON_SIZE, height: HEADER_BUTTON_SIZE })]}
      >
        <Icon name={icon} size={17} color={theme.text} />
      </Row>
    </Button>
  );
}

/** The statistics / board settings / settings capsule in the header's trailing slot. */
export function ExpensesHeaderActions({ onStats, onBoardSettings, onSettings }: ExpensesChromeActions) {
  const theme = useTheme();
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const mode = useResolvedThemeMode();

  return (
    <Stack.Toolbar placement='right'>
      <Stack.Toolbar.View hidesSharedBackground>
        <Host matchContents seedColor={Platform.OS === 'android' ? theme.accent : undefined}>
          <HeaderRippleColor>
            <Row
              spacing={HEADER_BUTTON_SPACING}
              alignment="center"
              modifiers={
                Platform.OS === 'ios'
                  ? [
                    padding({ horizontal: 6, vertical: 6 }),
                    glassEffect({
                      glass: {
                        variant: 'regular',
                        interactive: true,
                        ...glassTint(theme.accent, backgroundTint, mode, HEADER_GLASS_TINT),
                      },
                      shape: 'capsule',
                    }),
                  ]
                  : [paddingAll(0), clip({ type: 'roundedCorner', radius: 100 })]
              }
            >
              <HeaderIconButton
                icon={Icon.select({
                  android: require("@/assets/bar_chart_rounded_fill.xml"),
                  ios: 'chart.bar.fill'
                })}
                onPress={onStats}
              />
              <HeaderIconButton
                icon={Icon.select({
                  android: require("@/assets/dashboard_2_gear_rounded_fill.xml"),
                  ios: 'rectangle.3.offgrid.fill'
                })}
                onPress={onBoardSettings}
              />
              <HeaderIconButton
                icon={Icon.select({
                  android: require("@/assets/settings_rounded_fill.xml"),
                  ios: 'gearshape.fill'
                })}
                onPress={onSettings}
              />
            </Row>
          </HeaderRippleColor>
        </Host>
      </Stack.Toolbar.View>
    </Stack.Toolbar>
  );
}

/** The floating "Boards" / "Add" pair pinned above the home indicator. */
export function ExpensesBottomBar({ onOpenBoards, onAdd }: { onOpenBoards: () => void; onAdd: () => void }) {
  const { t } = useTranslation('expense');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // The bar's height is intrinsic on iOS (only Android pins it), so it gets measured rather than
  // assumed, and handed to the toast stack so toasts on this screen clear it. Screens without
  // this bar register nothing and keep their toasts at the plain safe-area edge.
  const [barHeight, setBarHeight] = useState(0);
  useToastClearance(barHeight);
  // Android has no glass, so the bar's background is a fade reaching from the screen's bottom
  // edge up past the buttons. It covers the nav bar strip too, so the global fade stands down.
  useSuppressNavigationBarFade();

  return (
    <View
      pointerEvents="box-none"
      style={
        Platform.OS === 'android'
          ? {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            paddingTop: FADE_OVERHANG,
            paddingBottom: insets.bottom,
            experimental_backgroundImage: bottomFadeGradient(theme.background),
          }
          : { position: 'absolute', bottom: insets.bottom, left: 0, right: 0 }
      }
    >
    <View
      // Measured without the fade's padding: toast clearance is the bar's height above the inset.
      onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
      style={{ height: Platform.OS === "android" ? (insets.bottom >= BUTTON_NAV_MIN_INSET ? insets.bottom + 10 : 64) : undefined, alignItems: 'center' }}
    >
      <Host matchContents style={Platform.OS === "android" ? { alignSelf: 'center' } : undefined} seedColor={Platform.OS === "android" ? theme.accentDark : undefined}>
        <GlassBar>
        <Row spacing={10}>
          <GlassBarButton
            label={t('board:picker.title')}
            icon={Icon.select({
              android: require("@/assets/dashboard_2_gear_rounded_fill.xml"),
              ios: "square.stack.3d.up.fill"
            })}
            iconSize={14}
            iconStyle={{ paddingTop: -2 }}
            onPress={onOpenBoards}
          />

          <GlassBarButton
            label={t('add')}
            tinted
            icon={Icon.select({
              android: require("@expo/material-symbols/add.xml"),
              ios: "plus"
            })}
            iconSize={17}
            onPress={onAdd}
          />
          </Row>
        </GlassBar>
      </Host>
    </View>
    </View>
  );
}

/**
 * Wraps a row in the iOS long-press context menu. Other platforms render the row untouched.
 *
 * The SwiftUI `contextMenu` has no `Preview` slot, which is what makes UIKit lift and highlight
 * the trigger — the row itself — rather than a separate preview card.
 *
 * The row stays a React Native view: `RNHostView` bridges it into the native hierarchy, and
 * `matchContents` hands its Yoga size back so the host doesn't collapse or stretch it.
 */
export function ExpenseRowMenu({
  actions,
  children,
}: {
  actions: ExpenseRowAction[];
  children: React.ReactElement;
}) {
  if (Platform.OS !== 'ios') return children;

  return (
    // Width comes from RN layout (the row fills the list); only the height is measured
    // back out of SwiftUI, which is what `matchContents` on the inner host produces.
    <Host matchContents={{ vertical: true }} style={{ width: '100%' }}>
      <ContextMenu>
        <ContextMenu.Items>
          {actions.map((action) => (
            <SwiftUIButton
              key={action.label}
              label={action.label}
              systemImage={action.systemImage as SFSymbol}
              role={action.destructive ? 'destructive' : 'default'}
              onPress={action.onPress}
            />
          ))}
        </ContextMenu.Items>
        <ContextMenu.Trigger>
          <SwiftUIHostView matchContents>{children}</SwiftUIHostView>
        </ContextMenu.Trigger>
      </ContextMenu>
    </Host>
  );
}
