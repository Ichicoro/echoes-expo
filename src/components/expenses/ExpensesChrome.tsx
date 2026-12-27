import { Icon } from '@/components/ui/Icon';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { withAlpha } from '@/lib/color';
import { useSettingsStore, type BackgroundTint } from '@/store/settings';
import { Button, Column, Host, Row, Text as UIText } from '@expo/ui';
import {
  ExtendedFloatingActionButton as ComposeExtendedFloatingActionButton,
  FloatingActionButton as ComposeFloatingActionButton,
  IconButton as ComposeIconButton,
  Surface as ComposeSurface,
  useMaterialColors
} from '@expo/ui/jetpack-compose';
import { clip, size as composeSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import {
  ContextMenu,
  GlassEffectContainer,
  Button as SwiftUIButton,
  RNHostView as SwiftUIHostView,
} from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, frame, glassEffect, offset, padding } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useToastClearance } from '@/components/ToastProvider';
import { useVerticalBarEdge } from 'expo-vertical-bar';

import type { ExpenseRowAction, ExpensesChromeActions } from './ExpensesChrome.types';

export type { ExpenseRowAction } from './ExpensesChrome.types';

// The expenses screen's native chrome: the header capsule, the bottom glass
// bar and the row context menu. All of it is SwiftUI/Compose hosted through
// @expo/ui, which has no web side — ExpensesChrome.web.tsx is the plain
// react-native-web rendering of the same three pieces.

// The diameter of the iOS corner buttons: the same circle UIKit draws for a bar button item in
// the iPhone Duo's vertical bar, which is the look the corner stack copies everywhere else.
const CORNER_BUTTON_SIZE = 52;
const CORNER_BUTTON_SPACING = 12;

// iOS doesn't expose the display's corner radius. Recent iPhones sit between ~47 and ~62pt; 55 is
// the middle of that range, close enough that the circles read as following the corner.
const DISPLAY_CORNER_RADIUS = 55;
// Margin for square-cornered screens (home-button iPhones, which have no bottom inset).
const SQUARE_SCREEN_MARGIN = 16;

// iOS: a Liquid Glass circle. Liquid Glass elements only blend with each other inside a
// GlassEffectContainer, whose `spacing` is the blend radius. It has to exceed the gap between the
// buttons for their glass to interact (see IosBottomBar).
function IosCornerButton({
  icon,
  iconSize,
  label,
  tinted = false,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  iconSize: number;
  label: string;
  tinted?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const mode = useResolvedThemeMode();
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  // The primary matches the native prominent bar item (the vertical-bar layout): a solid accent
  // fill with onAccent content, rather than a translucent wash.
  const contentColor = tinted ? theme.onAccent : theme.text;

  return (
    <Button
      variant="outlined"
      onPress={onPress}
      modifiers={[
        // `buttonStyle('glass')` paints its glass internally and so never
        // blends with siblings. The container only sees `glassEffect`.
        buttonStyle('plain'),
        glassEffect({
          glass: {
            variant: 'regular',
            interactive: true,
            // The primary keeps its fixed strength: it's the accent button, so it answers to
            // neither the tint setting nor the mode. The secondary is decoration and does.
            ...(tinted
              ? { tint: theme.accent }
              : glassTint(theme.accent, backgroundTint, mode, SECONDARY_GLASS_TINT)),
          },
          shape: 'circle',
        }),
        accessibilityLabel(label),
      ]}
    >
      <Row
        alignment="center"
        modifiers={[frame({ width: CORNER_BUTTON_SIZE, height: CORNER_BUTTON_SIZE })]}
      >
        <Icon name={icon} size={iconSize} color={contentColor} />
      </Row>
    </Button>
  );
}

// Android: a Material extended FAB, recolored to the accent and otherwise left on
// Material's own metrics. Compose rejects negative padding outright (it throws, killing
// the process), so none of the iOS per-glyph optical nudges carry over.
function AndroidBarButton({
  icon,
  label,
  tinted = false,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label?: string;
  tinted?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const mode = useResolvedThemeMode();
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);

  // The same scheme the Host builds (the system's dynamic one under Material You, otherwise a
  // TonalSpot scheme from the accent), so these are real Material roles rather than hand-mixed
  // approximations: the primary action gets the filled primary
  // pair, the secondary one the tonal secondary-container pair.
  const palette = useMaterialColors({ seedColor: theme.materialSeed, colorScheme: mode });
  const { containerColor, contentColor } = tinted
    ? { containerColor: palette.primary, contentColor: palette.onPrimary }
    : { containerColor: palette.secondaryContainer, contentColor: palette.onSecondaryContainer };

  if (!label) {
    return (
      <ComposeFloatingActionButton onClick={onPress} containerColor={containerColor}>
        <ComposeFloatingActionButton.Icon>
          <Icon name={icon} color={contentColor} />
        </ComposeFloatingActionButton.Icon>
      </ComposeFloatingActionButton>
    );
  }

  return (
    <ComposeExtendedFloatingActionButton onClick={onPress} containerColor={containerColor}>
      <ComposeExtendedFloatingActionButton.Icon>
        <Icon name={icon} color={contentColor} />
      </ComposeExtendedFloatingActionButton.Icon>
      <ComposeExtendedFloatingActionButton.Text>
        <UIText
          textStyle={{
            fontFamily: useSystemFont ? undefined : 'Google Sans Flex Rounded',
            fontWeight: '500',
            fontSize: 18,
            // Matches the tracking the tw Text layer applies to Google Sans Flex Rounded elsewhere.
            letterSpacing: useSystemFont ? undefined : 0.5,
            color: contentColor,
          }}
        >
          {label}
        </UIText>
      </ComposeExtendedFloatingActionButton.Text>
    </ComposeExtendedFloatingActionButton>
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

// SwiftUI centres a symbol by its alignment box, which follows the text baseline and cap height
// and leaves out badges. A badged glyph's ink therefore sits off-centre; `nudge` (iOS, in points,
// y down) moves it back. Measure with NSImage's alignmentRect against its size.
function HeaderIconButton({
  icon,
  nudge,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  nudge?: { x?: number; y?: number };
  onPress: () => void;
}) {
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
        <Icon
          name={icon}
          size={17}
          color={theme.text}
          modifiers={nudge ? [offset({ x: nudge.x ?? 0, y: nudge.y ?? 0 })] : undefined}
        />
      </Row>
    </Button>
  );
}

/** The statistics / board settings / settings capsule in the header's trailing slot. */
// Where the system has a vertical bar (iPhone Duo's side bar), the header actions and the bottom
// pair are plain native bar button items instead: UIKit moves those into the vertical bar, but a
// custom view (the SwiftUI glass capsule and buttons below) always stays in the horizontal bars.
// Everywhere else the custom versions are kept for their tighter, hand-tuned look.
function useNativeBarItems(): boolean {
  return useVerticalBarEdge() != null;
}

function NativeHeaderActions({ onStats, onBoardSettings, onSettings }: ExpensesChromeActions) {
  const { t } = useTranslation();
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button icon="chart.bar.fill" accessibilityLabel={t('stats:title')} onPress={onStats} />
      <Stack.Toolbar.Button
        icon={BOARD_SETTINGS_SYMBOL}
        accessibilityLabel={t('board:settings.title')}
        onPress={onBoardSettings}
      />
      <Stack.Toolbar.Button icon="gearshape.fill" accessibilityLabel={t('settings:title')} onPress={onSettings} />
    </Stack.Toolbar>
  );
}

function NativeBottomBar({ onOpenBoards, onAdd }: BottomBarProps) {
  const { t } = useTranslation('expense');
  const theme = useTheme();
  return (
    <Stack.Toolbar placement="bottom">
      <Stack.Toolbar.Spacer />
      {/* Separate backgrounds, so the pair reads as two buttons rather than one fused capsule. */}
      <Stack.Toolbar.Button icon="square.grid.2x2.fill" separateBackground onPress={onOpenBoards}>
        {t('board:picker.title')}
      </Stack.Toolbar.Button>
      <Stack.Toolbar.Spacer width={8} />
      <Stack.Toolbar.Button
        separateBackground
        variant="prominent"
        tintColor={theme.accent}
        onPress={onAdd}
      >
        {/* A custom symbol (assets/symbols): the `icon` prop only takes system SF Symbols. Next to
            an Icon child the title has to be a Label: a bare string is only allowed on its own. */}
        <Stack.Toolbar.Icon xcasset={ADD_SYMBOL} renderingMode="template" />
        <Stack.Toolbar.Label>{t('add')}</Stack.Toolbar.Label>
      </Stack.Toolbar.Button>
      <Stack.Toolbar.Spacer />
    </Stack.Toolbar>
  );
}

export function ExpensesHeaderActions(props: ExpensesChromeActions) {
  if (useNativeBarItems()) return <NativeHeaderActions {...props} />;
  return <CustomHeaderActions {...props} />;
}

function CustomHeaderActions({ onStats, onBoardSettings, onSettings }: ExpensesChromeActions) {
  const theme = useTheme();
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const mode = useResolvedThemeMode();

  return (
    <Stack.Toolbar placement='right'>
      <Stack.Toolbar.View hidesSharedBackground>
        <Host matchContents seedColor={Platform.OS === 'android' ? theme.materialSeed : undefined}>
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
                  android: require("@/assets/manage_accounts_rounded_fill.xml"),
                  ios: BOARD_SETTINGS_SYMBOL
                })}
                // The glyph's ink sits above and right of its alignment box (the badge isn't
                // counted in it), leaving it 2pt high and 2pt right of its neighbours.
                nudge={BOARD_SETTINGS_NUDGE}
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

const BOARDS_ICON = Icon.select({
  android: require("@/assets/grid_view_rounded_fill.xml"),
  ios: "square.grid.2x2.fill"
});
const BOARD_SETTINGS_SYMBOL = 'person.2.badge.gearshape.fill';
const BOARD_SETTINGS_NUDGE = { x: -1, y: 1.5 };
const ADD_SYMBOL = 'echoes.plus';
// The same slanted plus on both: the custom symbol derives from Apple's, which is licensed for Apple
// platforms only, so Android's is add_rounded_fill.xml with its vertical bar rotated 10° instead.
const ADD_ICON = Icon.select({
  android: require("@/assets/add_slanted_rounded_fill.xml"),
  ios: Icon.custom(ADD_SYMBOL)
});

type BottomBarProps = { onOpenBoards: () => void; onAdd: () => void };

/** The floating "Boards" / "Add" pair pinned above the home indicator. */
export function ExpensesBottomBar(props: BottomBarProps) {
  if (useNativeBarItems()) return <NativeBottomBar {...props} />;
  return Platform.OS === 'android' ? <AndroidBottomBar {...props} /> : <IosBottomBar {...props} />;
}

// iOS stacks the pair as glass circles in a bottom corner, the way the iPhone Duo's vertical bar
// lays them out: the right corner, or the left in left-handed mode, with the primary lowest where
// the thumb lands first. Each circle's centre sits one display-corner radius in from both edges,
// so the bottom one is concentric with the screen's rounded corner and the gap around it follows
// the curve.
function IosBottomBar({ onOpenBoards, onAdd }: BottomBarProps) {
  const { t } = useTranslation('expense');
  const insets = useSafeAreaInsets();
  const leftHanded = useSettingsStore((s) => s.leftHanded);
  // The stack's height is intrinsic, so it gets measured rather than assumed, and handed to the
  // toast stack so toasts on this screen clear it. Screens without this bar register nothing and
  // keep their toasts at the plain safe-area edge.
  const [stackHeight, setStackHeight] = useState(0);

  const roundedScreen = insets.bottom > 0;
  const margin = roundedScreen ? DISPLAY_CORNER_RADIUS - CORNER_BUTTON_SIZE / 2 : SQUARE_SCREEN_MARGIN;
  // Toast clearance counts from the bottom inset, so only what the stack reaches above it counts.
  useToastClearance(stackHeight ? Math.max(0, stackHeight + margin - insets.bottom) : 0);

  return (
    <View
      pointerEvents="box-none"
      onLayout={(e) => setStackHeight(e.nativeEvent.layout.height)}
      style={{
        position: 'absolute',
        bottom: margin,
        ...(leftHanded ? { left: margin + insets.left } : { right: margin + insets.right }),
      }}
    >
      <Host matchContents>
        <GlassEffectContainer spacing={CORNER_BUTTON_SPACING + 4}>
          <Column spacing={CORNER_BUTTON_SPACING}>
            <IosCornerButton
              label={t('board:picker.title')}
              icon={BOARDS_ICON}
              iconSize={20}
              onPress={onOpenBoards}
            />
            <IosCornerButton label={t('add')} tinted icon={ADD_ICON} iconSize={22} onPress={onAdd} />
          </Column>
        </GlassEffectContainer>
      </Host>
    </View>
  );
}

// Material's standard margin between a FAB and the screen edges.
const FAB_MARGIN = 16;

// Android stacks the pair as FABs in a bottom corner — the right one, or the left in left-handed
// mode — with the primary one lowest where the thumb lands first. With 3-button navigation the
// list blurs out behind them (ProgressiveBlur, on the screen itself), standing in for the global
// navigation bar fade; with gesture navigation the list runs to the edge untouched.
function AndroidBottomBar({ onOpenBoards, onAdd }: BottomBarProps) {
  const { t } = useTranslation('expense');
  const theme = useTheme();
  const mode = useResolvedThemeMode();
  const insets = useSafeAreaInsets();
  const leftHanded = useSettingsStore((s) => s.leftHanded);
  const [stackHeight, setStackHeight] = useState(0);
  // Toast clearance counts from the inset, so the margin below the stack is part of it.
  useToastClearance(stackHeight ? stackHeight + FAB_MARGIN : 0);

  return (
    <View
      pointerEvents="box-none"
      onLayout={(e) => setStackHeight(e.nativeEvent.layout.height)}
      style={{
        position: 'absolute',
        bottom: insets.bottom + FAB_MARGIN,
        ...(leftHanded ? { left: FAB_MARGIN } : { right: FAB_MARGIN }),
      }}
    >
      <Host matchContents seedColor={theme.materialSeed} colorScheme={mode}>
        {/* The stack aligns to the edge it hugs, so the narrower FAB doesn't float inward. */}
        <Column spacing={FAB_MARGIN} alignment={leftHanded ? 'start' : 'end'}>
          <AndroidBarButton /* label={t('board:picker.title')} */ icon={BOARDS_ICON} onPress={onOpenBoards} />
          <AndroidBarButton /* label={t('add')} */ tinted icon={ADD_ICON} onPress={onAdd} />
        </Column>
      </Host>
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
    // `ignoreSafeArea`: a row in a list is already laid out by RN, but the hosting view still
    // insets its SwiftUI content by any safe area it overlaps (e.g. a side camera cutout),
    // leaving the row short of the trailing edge with a swipe action peeking out.
    <Host matchContents={{ vertical: true }} ignoreSafeArea="all" style={{ width: '100%' }}>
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
          {/* Vertical only: matching both axes sizes the row to its intrinsic width, which
              leaves it shrink-wrapped and exposes the swipe actions behind it. */}
          <SwiftUIHostView matchContents={{ vertical: true }}>{children}</SwiftUIHostView>
        </ContextMenu.Trigger>
      </ContextMenu>
    </Host>
  );
}
