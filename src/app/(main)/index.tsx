import { BoardPickerHeader } from '@/components/BoardPickerHeader';
import { useToast } from '@/components/Toast';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { MoneyText } from '@/components/ui/MoneyText';
import { PullRefreshIndicator } from '@/components/ui/PullRefreshIndicator';
import { groupedRowStyle, showsRowDivider } from '@/components/ui/SegmentedList';
import { APP_NAME } from '@/constants/app';
import { useGenderContext } from '@/hooks/use-gender-context';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { darken, darkenForWhiteText, lighten, withAlpha } from '@/lib/color';
import { formatExpenseDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useBoardPickerStore } from '@/store/boardPicker';
import { useSettingsStore, type BackgroundTint } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { Pressable, Text, View } from '@/tw';
import { userName, type Expense } from '@/types';
import type { IconName } from '@expo/ui';
import { Button, Host, Icon, Row, Text as UIText } from '@expo/ui';
import {
  Button as ComposeButton,
  FilledTonalButton as ComposeFilledTonalButton,
  RNHostView as ComposeHostView,
  IconButton as ComposeIconButton,
  DropdownMenu,
  DropdownMenuItem,
} from '@expo/ui/jetpack-compose';
import { clip, size as composeSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import {
  ContextMenu,
  GlassEffectContainer,
  Button as SwiftUIButton,
  RNHostView as SwiftUIHostView,
} from '@expo/ui/swift-ui';
import { buttonStyle, font, frame, glassEffect, padding } from '@expo/ui/swift-ui/modifiers';
import { CustomRefreshControl } from 'expo-custom-refresh';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, SectionList, type ViewStyle } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SFSymbol } from 'sf-symbols-typescript';

const SWIPE_ACTION_WIDTH = 70;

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
          fontFamily: 'Figtree',
          // Material's label-large metrics on Android; iOS matches the glass bar's own.
          fontWeight: Platform.OS === 'android' ? '500' : '800',
          fontSize: Platform.OS === 'android' ? 14 : 18,
          // Matches the tracking the tw Text layer applies to Figtree elsewhere.
          letterSpacing: 0.5,
          color: contentColor,
        }}
        modifiers={
          Platform.OS === 'ios'
            ? [font({ family: 'Figtree', textStyle: 'body', weight: 'heavy' })]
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

function SwipeActions({
  translation,
  onEdit,
  onDelete,
}: {
  translation: SharedValue<number>;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation('common');
  const deleteStyle = useAnimatedStyle(() => ({
    width: Math.max(SWIPE_ACTION_WIDTH, -translation.value - SWIPE_ACTION_WIDTH),
  }));
  const theme = useTheme();

  return (
    <View className="flex-row h-full">
      <View
        style={{ width: SWIPE_ACTION_WIDTH, backgroundColor: theme.accent }}
        className="items-center justify-center"
      >
        <Pressable onPress={onEdit} className="w-full h-full items-center justify-center">
          {Platform.OS === 'ios' ? (
            <SymbolView name="pencil" size={20} tintColor="#fff" />
          ) : (
            <Text className="text-white font-medium">{t('edit')}</Text>
          )}
        </Pressable>
      </View>
      <Animated.View style={[{ height: '100%', backgroundColor: '#fb2c36' }, deleteStyle]}>
        <Pressable onPress={onDelete} className="w-full h-full items-center justify-center">
          {Platform.OS === 'ios' ? (
            <SymbolView name="trash" size={20} tintColor="#fff" />
          ) : (
            <Text className="text-white font-medium">{t('delete')}</Text>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

type ExpenseRowAction = {
  label: string;
  /** SF Symbol, shown next to the label in the iOS context menu. */
  systemImage: SFSymbol;
  /** Leading icon for the Android dropdown. Build it with `Icon.select` so Metro drops the other platform's asset. */
  icon: IconName;
  destructive?: boolean;
  onPress: () => void;
};

// The red the swipe action already uses for delete; the menus reuse it so destructive
// reads the same everywhere. iOS gets it from the `destructive` button role instead.
const DESTRUCTIVE_COLOR = '#fb2c36';

/**
 * Wraps a row in the platform's native long-press menu.
 *
 * iOS gets a SwiftUI `contextMenu` with no `Preview` slot, which is what makes UIKit lift and
 * highlight the trigger — the row itself — rather than a separate preview card. Android has no
 * equivalent, so it gets a Material dropdown anchored to the row, opened by the row's own
 * `onLongPress` (Compose's `DropdownMenu` is a controlled component; nothing opens it for us).
 *
 * The row stays a React Native view on both platforms: `RNHostView` bridges it into the native
 * hierarchy, and `matchContents` hands its Yoga size back so the host doesn't collapse or stretch
 * it. `children` is a render prop only because Android has to attach that long-press handler.
 */
function ExpenseRowMenu({
  actions,
  children,
}: {
  actions: ExpenseRowAction[];
  children: (props: { onLongPress?: () => void }) => React.ReactElement;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);

  if (Platform.OS === 'ios') {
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
                systemImage={action.systemImage}
                role={action.destructive ? 'destructive' : 'default'}
                onPress={action.onPress}
              />
            ))}
          </ContextMenu.Items>
          <ContextMenu.Trigger>
            <SwiftUIHostView matchContents>{children({})}</SwiftUIHostView>
          </ContextMenu.Trigger>
        </ContextMenu>
      </Host>
    );
  }

  if (Platform.OS === 'android') {
    return (
      <Host matchContents={{ vertical: true }} style={{ width: '100%' }} seedColor={theme.accent}>
        <DropdownMenu expanded={expanded} onDismissRequest={() => setExpanded(false)}>
          <DropdownMenu.Items>
            {actions.map((action) => {
              const color = action.destructive ? DESTRUCTIVE_COLOR : theme.text;
              return (
                <DropdownMenuItem
                  key={action.label}
                  elementColors={{ textColor: color, leadingIconColor: color }}
                  onClick={() => {
                    setExpanded(false);
                    action.onPress();
                  }}
                >
                  <DropdownMenuItem.LeadingIcon>
                    <Icon name={action.icon} size={24} color={color} />
                  </DropdownMenuItem.LeadingIcon>
                  <DropdownMenuItem.Text>
                    {/* Material's label-large metrics, same as the bottom bar's buttons. */}
                    <UIText
                      textStyle={{
                        fontFamily: 'Figtree',
                        fontWeight: '500',
                        fontSize: 14,
                        letterSpacing: 0.5,
                        color,
                      }}
                    >
                      {action.label}
                    </UIText>
                  </DropdownMenuItem.Text>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenu.Items>
          <DropdownMenu.Trigger>
            <ComposeHostView matchContents>
              {children({
                onLongPress: () => {
                  // Compose fires no haptic of its own here, and iOS's context menu does.
                  haptics.medium();
                  setExpanded(true);
                },
              })}
            </ComposeHostView>
          </DropdownMenu.Trigger>
        </DropdownMenu>
      </Host>
    );
  }

  return children({});
}

function ExpenseRow({
  expense,
  cornerStyle,
  openSwipeableRef,
  onDelete,
}: {
  expense: Expense;
  cornerStyle: ViewStyle;
  openSwipeableRef: React.RefObject<SwipeableMethods | null>;
  onDelete: (expense: Expense) => void;
}) {
  const { t } = useTranslation('expense');
  const theme = useTheme();
  const swipeableRef = useRef<SwipeableMethods>(null);
  // The underlying Pressable's touch responder isn't reconciled with the
  // swipe pan gesture, so a drag that reveals the actions and then snaps
  // back closed (row never actually opens) still lets the Pressable see a
  // tap on release. Suppress onPress for the duration of any drag.
  const isSwiping = useRef(false);

  const openExpense = useCallback(() => {
    router.push(`/expense/${expense.id}` as never);
  }, [expense.id]);

  const actions: ExpenseRowAction[] = useMemo(
    () => [
      {
        label: t('receipt:actions.print'),
        systemImage: 'printer.fill',
        icon: Icon.select({ ios: 'printer.fill', android: require('@expo/material-symbols/receipt_long.xml') }),
        onPress: () => router.push(`/receipt/${expense.id}` as never),
      },
      {
        label: t('common:edit'),
        systemImage: 'pencil',
        icon: Icon.select({ ios: 'pencil', android: require('@expo/material-symbols/edit.xml') }),
        onPress: openExpense,
      },
      {
        label: t('common:delete'),
        systemImage: 'trash',
        icon: Icon.select({ ios: 'trash', android: require('@/assets/delete_rounded_fill.xml') }),
        destructive: true,
        onPress: () => onDelete(expense),
      },
    ],
    [expense, onDelete, openExpense, t]
  );

  return (
    <Swipeable
      ref={swipeableRef}
      containerStyle={cornerStyle}
      animationOptions={{
        mass: 0.5,
        damping: 20,
        stiffness: 300,
        overshootClamping: false,
      }}
      onSwipeableOpenStartDrag={() => {
        isSwiping.current = true;
        if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
          openSwipeableRef.current.close();
        }
        openSwipeableRef.current = swipeableRef.current;
      }}
      onSwipeableCloseStartDrag={() => { isSwiping.current = true; }}
      onSwipeableClose={() => {
        isSwiping.current = false;
        if (openSwipeableRef.current === swipeableRef.current) {
          openSwipeableRef.current = null;
        }
      }}
      renderRightActions={(_progress, translation, swipeable) => (
        <SwipeActions
          translation={translation}
          onEdit={() => {
            swipeable.close();
            openExpense();
          }}
          onDelete={() => {
            swipeable.close();
            onDelete(expense);
          }}
        />
      )}
    >
      <ExpenseRowMenu actions={actions}>
        {({ onLongPress }) => (
        <Pressable
          onPress={() => {
            if (isSwiping.current) return;
            if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
              openSwipeableRef.current.close();
              openSwipeableRef.current = null;
            }
            openExpense();
          }}
          // iOS never gets a handler here: the SwiftUI context menu owns the long press, and a
          // competing RN one would fight its lift animation. Android's dropdown has to be opened
          // by hand, so there it does.
          onLongPress={onLongPress}
          // Foreground, or the row's opaque background paints over it; and tied to the text
          // color so it stays visible in dark mode. Same as SegmentedRow.
          android_ripple={{ color: `${theme.text}1f`, foreground: true }}
          style={({ pressed }) => ({
            opacity: pressed && Platform.OS === 'ios' ? 0.6 : 1,
          })}
        >
          {/* Same Android row rhythm as SegmentedList: 56dp minimum, 44 elsewhere. */}
          <View
            className={`flex-row items-center px-4 py-3 bg-background-element ${
              Platform.OS === 'android' ? 'min-h-[56px]' : 'min-h-[44px]'
            }`}
          >
            <View className="mr-3">
              <CategoryIcon category={expense.category} />
            </View>

            <View className="flex-1">
              <Text
                className="font-medium text-foreground"
                numberOfLines={1}
              >
                {expense.description ?? '???'}
              </Text>
              <Text className="text-xs text-foreground-secondary mt-0.5">
                {t('paidBy', { name: userName(expense.payer) })}
              </Text>
            </View>

            <View className="items-end">
              <MoneyText amount={expense.amount} />
            </View>
          </View>
        </Pressable>
        )}
      </ExpenseRowMenu>
    </Swipeable>
  );
}

function groupExpensesByDay(expenses: Expense[]) {
  const sections: { title: string; data: Expense[] }[] = [];
  const indexByTitle = new Map<string, number>();

  for (const expense of expenses) {
    const title = formatExpenseDate(expense.date);
    let index = indexByTitle.get(title);
    if (index === undefined) {
      index = sections.length;
      indexByTitle.set(title, index);
      sections.push({ title, data: [] });
    }
    sections[index].data.push(expense);
  }

  return sections;
}

export default function ExpensesScreen() {
  const { t, i18n } = useTranslation('expense');
  const genderContext = useGenderContext();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const { show: showToast } = useToast();
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const mode = useResolvedThemeMode();

  const expenses = useBoardStore((s) => s.expenses);
  const isLoading = useBoardStore((s) => s.isLoading);
  const isRefreshing = useBoardStore((s) => s.isRefreshing);
  const fetchData = useBoardStore((s) => s.fetchData);
  const refreshExpenses = useBoardStore((s) => s.refreshExpenses);
  const refreshBoard = useBoardStore((s) => s.refreshBoard);
  const deleteExpense = useBoardStore((s) => s.deleteExpense);
  const fetchCurrentUser = useUserStore((s) => s.fetchCurrentUser);
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);
  const openBoardPicker = useBoardPickerStore((s) => s.open);

  // i18n.language is load-bearing: groupExpensesByDay keys sections on the
  // locale-formatted date, so a language switch has to regroup them. The lint
  // rule can't see the dependency through the i18next singleton.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sections = useMemo(() => groupExpensesByDay(expenses), [expenses, i18n.language]);

  useEffect(() => {
    fetchData();
    fetchCurrentUser();
  }, []);

  const handleRefresh = useCallback(async () => {
    await Promise.all([refreshExpenses(), refreshBoard()]);
  }, [refreshExpenses, refreshBoard]);

  // Mock for now — the menu item is wired, the sharing itself isn't built yet.
  const shareExpense = useCallback(
    (expense: Expense) => {
      haptics.light();
      showToast(t('share.soon', { description: expense.description ?? '???' }), 'info');
    },
    [showToast, t]
  );

  function confirmDeleteExpense(expense: Expense) {
    Alert.alert(t('delete.title'), t('delete.message', { context: genderContext }), [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: t('common:delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExpense(expense.id);
            haptics.success();
            showToast(t('delete.done'), 'success');
          } catch (err) {
            haptics.error();
            showToast(parseDjangoError(err), 'error');
          }
        },
      },
    ]);
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerTitle: () => <BoardPickerHeader title={APP_NAME} />,
          ...headerStyle,
        }}
      />

      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.View hidesSharedBackground>
          <Host matchContents seedColor={Platform.OS === 'android' ? theme.accent : undefined}>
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
                  : [paddingAll(6), clip({ type: 'roundedCorner', radius: 100 })]
              }
            >
              <HeaderIconButton
                icon={Icon.select({
                  android: require("@/assets/bar_chart_rounded_fill.xml"),
                  ios: 'chart.bar.fill'
                })}
                onPress={() => router.push('/(main)/(statistics)')}
              />
              <HeaderIconButton
                icon={Icon.select({
                  android: require("@/assets/dashboard_2_gear_rounded_fill.xml"),
                  ios: 'rectangle.3.offgrid.fill'
                })}
                onPress={() => router.push('/board-settings')}
              />
              <HeaderIconButton
                icon={Icon.select({
                  android: require("@/assets/settings_rounded_fill.xml"),
                  ios: 'gearshape.fill'
                })}
                onPress={() => router.push('/(main)/(settings)')}
              />
            </Row>
          </Host>
        </Stack.Toolbar.View>
      </Stack.Toolbar>

      {isLoading && expenses.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <Text className="text-zinc-400">{t('common:loading')}</Text>
        </View>
      ) : (
        <CustomRefreshControl
          refreshing={isRefreshing}
          indicatorHeight={30}
          indicatorBoxHeight={headerHeight}
          triggerThreshold={50}
          onRefresh={() => {
            handleRefresh();
          }}
          renderIndicator={(props) => (
            <PullRefreshIndicator progress={props.progress} state={props.state} />
          )}
        >
        <SectionList
          sections={sections}
          keyExtractor={(e) => e.id}
          stickySectionHeadersEnabled={false}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            padding: 16,
            paddingTop: 16,
            paddingBottom: insets.bottom + 100,
            flexGrow: 1,
          }}
          onScrollBeginDrag={() => {
            openSwipeableRef.current?.close();
            openSwipeableRef.current = null;
          }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-24">
              <Text className="text-zinc-400 text-center">
                {t('empty')}
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text
              className={`text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-1 mb-2 ${
                section === sections[0] ? '' : 'mt-5'
              }`}
            >
              {section.title}
            </Text>
          )}
          renderItem={({ item: expense, index, section }) => {
            const isFirst = index === 0;
            const isLast = index === section.data.length - 1;

            return (
              <>
                {!isFirst && showsRowDivider && (
                  <View className="h-px bg-black/8 dark:bg-black/8" />
                )}
                <ExpenseRow
                  expense={expense}
                  cornerStyle={groupedRowStyle(isFirst, isLast)}
                  openSwipeableRef={openSwipeableRef}
                  onDelete={confirmDeleteExpense}
                />
              </>
            );
          }}
        />
        </CustomRefreshControl>
      )}
      <View style={{ position: 'absolute', bottom: insets.bottom, left: 0, right: 0, height: Platform.OS === "android" ? 52 : undefined, alignItems: 'center' }}>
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
              onPress={() => {
                // open board picker
                openBoardPicker();
              }}
            />

            <GlassBarButton
              label={t('add')}
              tinted
              icon={Icon.select({
                android: require("@expo/material-symbols/add.xml"),
                ios: "plus"
              })}
              iconSize={17}
              onPress={() => {
                router.push('/add-expense' as never);
              }}
            />
            </Row>
          </GlassBar>
        </Host>
      </View>
    </View>
  );
}
