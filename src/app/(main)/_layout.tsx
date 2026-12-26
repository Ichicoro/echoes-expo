import { BoardPicker } from '@/components/BoardPicker';
import { NoBoardsScreen } from '@/components/NoBoardsScreen';
import { elevatedScreenLayout } from '@/components/theme-variables-provider';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { Icon } from '@/components/ui/Icon';
import { Host } from '@expo/ui';
import { headerBackgroundOptions } from '@/hooks/use-header-background';
import { useIsTablet } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { useBoardPickerStore } from '@/store/boardPicker';
import { Text, View } from '@/tw';
import { Redirect, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform } from 'react-native';

export default function MainLayout() {
  const { t } = useTranslation('common');
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const logout = useAuthStore((s) => s.logout);
  const boards = useBoardStore((s) => s.boards);
  const boardsError = useBoardStore((s) => s.boardsError);
  const fetchData = useBoardStore((s) => s.fetchData);
  const boardPickerVisible = useBoardPickerStore((s) => s.visible);
  const closeBoardPicker = useBoardPickerStore((s) => s.close);
  const theme = useTheme();
  // Same rule as the root layout's sheets: pageSheet on iPad, where formSheet loses its
  // React content on rotation; a plain push everywhere else.
  const isTablet = useIsTablet();
  const sheetPresentation =
    Platform.OS === 'ios' && isTablet ? ('pageSheet' as const) : ('card' as const);

  const [checkedBoards, setCheckedBoards] = useState(false);

  const load = useCallback((opts?: { force?: boolean }) => {
    fetchData(opts).catch(() => {}).finally(() => setCheckedBoards(true));
  }, [fetchData]);

  useEffect(() => {
    if (!token) return;
    load();
  }, [token, load]);

  if (!initialized) return null;
  if (!token) return <Redirect href="/login" />;

  if (!checkedBoards) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  // A failed fetch must not be treated as "user has no boards" — that would
  // silently hide boards the user actually belongs to (e.g. on a network blip).
  if (boardsError && boards.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-6 gap-3">
        <Host style={{ width: 72, height: 72 }}>
          <Icon name={Icon.select({
            ios: "wifi.slash",
            android: require("@/assets/wifi_off_rounded_fill.xml"),
          })} size={72} color={theme.text} />
        </Host>
        <Text className="text-4xl font-basteleur-bold text-foreground">{t('error')}</Text>
        <Text className="text-foreground text-center mt-3 mb-3">
          {t('boardsLoadFailed', { error: boardsError })}
        </Text>
        <SegmentedList className="w-full">
          <SegmentedRow centerContent onPress={() => {
            setCheckedBoards(false);
            load({ force: true });
          }}>
            <Text className="font-semibold text-foreground">{t('retry')}</Text>
          </SegmentedRow>
          <SegmentedRow destructive centerContent onPress={() => logout()}>
            <Text className="text-red-600 font-semibold">{t('logout')}</Text>
          </SegmentedRow>
        </SegmentedList>
        {/* <Pressable
          onPress={() => {
            setCheckedBoards(false);
            load({ force: true });
          }}
          className="rounded-xl py-3 px-6 bg-background-element active:opacity-80"
        >
          <Text className="text-foreground font-semibold">{t('retry')}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            logout();
          }}
          className="rounded-xl py-3 px-6 bg-red-600 active:opacity-80"
        >
          <Text className="text-background font-semibold">{t('logout')}</Text>
        </Pressable> */}
      </View>
    );
  }

  if (boards.length === 0) {
    return <NoBoardsScreen />;
  }

  return (
    <>
      <Stack
        screenLayout={elevatedScreenLayout}
        screenOptions={{
          headerTransparent: Platform.OS === 'ios',
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          headerBackVisible: true,
          ...headerBackgroundOptions(theme),
        }}
      >
        {/* Expenses is the app — everything else covers it. */}
        {/* It's also the bottom of the app, so it never has a back button. On
            Android release builds the startup redirect (index → (main)) briefly
            leaves the root index screen underneath, and the native header shows
            a back arrow for it that isn't cleared once the redirect finishes. */}
        <Stack.Screen name="index" options={{ title: "Echoes", headerBackVisible: false }} />
        {/* Statistics and settings are flat inside this stack rather than nested
            ones: a nested Stack draws its own header underneath this one, and the
            only way to hide the duplicate is to drop this stack's header — which
            costs the group its native back button. Flat, each screen gets exactly
            one header from here and the back chain (settings → acknowledgements →
            detail) is the native one. Titles are set by the screens themselves. */}
        <Stack.Screen name="(statistics)/index" options={{ presentation: 'card' }} />
        <Stack.Screen name="(settings)/index" />
        <Stack.Screen name="(settings)/user-settings" />
        <Stack.Screen name="(settings)/developer-options" />
        <Stack.Screen name="(settings)/acknowledgements" />
        <Stack.Screen name="(settings)/acknowledgements/detail" />
        {/* Add expense and board settings live here rather than on the root stack for the same
            reason as above: pushed onto the root stack they sit over `(main)`, whose root-stack
            header is hidden, so popping them hides the root bar mid-swipe — on devices whose
            back button sits outside the bar (iPhone Duo) that slides the title to the edge. */}
        <Stack.Screen
          name="add-expense"
          options={{
            presentation: sheetPresentation,
            headerShown: true,
            headerShadowVisible: true,
          }}
        />
        <Stack.Screen
          name="board-settings"
          options={Platform.OS === 'ios' ? { presentation: 'card', headerShadowVisible: true } : {}}
        />
      </Stack>

      <BoardPicker visible={boardPickerVisible} onClose={closeBoardPicker} />
    </>
  );
}
