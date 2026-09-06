import { SymbolView } from '@/components/ui/SymbolView';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { darken, darkenForWhiteText, lighten } from '@/lib/color';
import { Pressable, Text, View } from '@/tw';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastClearance } from '@/components/ToastProvider';

import type { ExpenseRowAction, ExpensesChromeActions } from './ExpensesChrome.types';

export type { ExpenseRowAction } from './ExpensesChrome.types';

// The expenses screen's chrome drawn with plain views: the native file hosts
// SwiftUI/Compose through @expo/ui, which has no web side. Layout follows the
// Android (Material) branch — same icon set, filled/tonal button pair.

const HEADER_BUTTON_SIZE = 40;

function HeaderIconButton({
  icon,
  label,
  onPress,
  busy,
}: {
  icon: { ios: string; android: string };
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="items-center justify-center rounded-full"
      style={({ pressed }) => ({
        width: HEADER_BUTTON_SIZE,
        height: HEADER_BUTTON_SIZE,
        backgroundColor: pressed ? `${theme.text}14` : 'transparent',
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={theme.text} />
      ) : (
        <SymbolView name={icon as never} size={24} tintColor={theme.text} />
      )}
    </Pressable>
  );
}

/** Statistics / board settings / settings — and a refresh, standing in for pull-to-refresh. */
export function ExpensesHeaderActions({
  onStats,
  onBoardSettings,
  onSettings,
  onRefresh,
  refreshing,
}: ExpensesChromeActions) {
  const { t } = useTranslation('common');
  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <View className="flex-row items-center gap-1 pr-2">
            {onRefresh && (
              <HeaderIconButton
                icon={{ ios: 'arrow.clockwise', android: 'refresh' }}
                label={t('retry')}
                onPress={onRefresh}
                busy={refreshing}
              />
            )}
            <HeaderIconButton
              icon={{ ios: 'chart.bar.fill', android: 'bar_chart' }}
              label={t('stats:title')}
              onPress={onStats}
            />
            <HeaderIconButton
              icon={{ ios: 'rectangle.3.offgrid.fill', android: 'dashboard_2' }}
              label={t('board:settings.title')}
              onPress={onBoardSettings}
            />
            <HeaderIconButton
              icon={{ ios: 'gearshape.fill', android: 'settings' }}
              label={t('settings:title')}
              onPress={onSettings}
            />
          </View>
        ),
      }}
    />
  );
}

function BarButton({
  icon,
  label,
  tinted = false,
  onPress,
}: {
  icon: { ios: string; android: string };
  label: string;
  tinted?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const mode = useResolvedThemeMode();

  // Same filled / filled-tonal mix the Android branch derives from the accent.
  const colors = tinted
    ? { container: darkenForWhiteText(theme.accent), content: '#ffffff' }
    : mode === 'dark'
      ? { container: darken(theme.accent, 0.55), content: lighten(theme.accent, 0.7) }
      : { container: lighten(theme.accent, 0.82), content: darken(theme.accent, 0.45) };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-1.5 rounded-full px-5 h-11"
      style={({ pressed }) => ({
        backgroundColor: colors.container,
        opacity: pressed ? 0.85 : 1,
        boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
      })}
    >
      <SymbolView name={icon as never} size={18} tintColor={colors.content} />
      <Text className="text-sm font-semibold" style={{ color: colors.content, letterSpacing: 0.5 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The floating "Boards" / "Add" pair at the bottom of the viewport. */
export function ExpensesBottomBar({ onOpenBoards, onAdd }: { onOpenBoards: () => void; onAdd: () => void }) {
  const { t } = useTranslation('expense');
  const insets = useSafeAreaInsets();
  // Mirrors the native bar: measure, and let the toast stack clear it on this screen only.
  const [barHeight, setBarHeight] = useState(0);
  useToastClearance(barHeight ? barHeight + 16 : 0);

  return (
    <View
      pointerEvents="box-none"
      onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
      style={{ position: 'absolute', bottom: insets.bottom + 16, left: 0, right: 0, alignItems: 'center' }}
    >
      <View className="flex-row gap-2.5">
        <BarButton
          label={t('board:picker.title')}
          icon={{ ios: 'square.stack.3d.up.fill', android: 'dashboard_2' }}
          onPress={onOpenBoards}
        />
        <BarButton label={t('add')} tinted icon={{ ios: 'plus', android: 'add' }} onPress={onAdd} />
      </View>
    </View>
  );
}

/** No long-press menu on web; the swipe actions and the row tap cover the same operations. */
export function ExpenseRowMenu({ children }: { actions: ExpenseRowAction[]; children: React.ReactElement }) {
  return children;
}
