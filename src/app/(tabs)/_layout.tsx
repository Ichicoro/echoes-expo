import { BoardPicker } from '@/components/BoardPicker';
import { NoBoardsScreen } from '@/components/NoBoardsScreen';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { useBoardPickerStore } from '@/store/boardPicker';
import { Pressable, Text, View } from '@/tw';
import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';

const HIDE_TAB_BAR_LABELS_IOS = false

export default function TabsLayout() {
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const logout = useAuthStore((s) => s.logout);
  const boards = useBoardStore((s) => s.boards);
  const boardsError = useBoardStore((s) => s.boardsError);
  const fetchData = useBoardStore((s) => s.fetchData);
  const theme = useTheme();
  const boardPickerVisible = useBoardPickerStore((s) => s.visible);
  const closeBoardPicker = useBoardPickerStore((s) => s.close);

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
        <ActivityIndicator size="large" />
      </View>
    );
  }

  // A failed fetch must not be treated as "user has no boards" — that would
  // silently hide boards the user actually belongs to (e.g. on a network blip).
  if (boardsError && boards.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-6 gap-3">
        <Text className="text-foreground text-center mb-4">
          Couldn't load your boards. {boardsError}
        </Text>
        <Pressable
          onPress={() => {
            setCheckedBoards(false);
            load({ force: true });
          }}
          className="rounded-xl py-3 px-6 bg-background-element active:opacity-80"
        >
          <Text className="text-foreground font-semibold">Retry</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            logout();
          }}
          className="rounded-xl py-3 px-6 bg-red-600 active:opacity-80"
        >
          <Text className="text-foreground font-semibold">Logout</Text>
        </Pressable>
      </View>
    );
  }

  if (boards.length === 0) {
    return <NoBoardsScreen />;
  }

  return (
    <>
    <NativeTabs
      tintColor={theme.accent}
      backgroundColor={theme.background}
      labelStyle={{ fontFamily: "Space Grotesk", fontWeight: "600" }}
      indicatorColor={`${theme.accent}33`}
      rippleColor={`${theme.accent}22`}
      unstable_nativeProps={{
        ios: {
          tabBarTintColor: "red",
        },
      }}
    >
      <NativeTabs.Trigger name="(expenses)">
        <NativeTabs.Trigger.Icon src={require("@/assets/echoes/echoes.png")} renderingMode="template" />
        <NativeTabs.Trigger.Label hidden={Platform.OS === "ios" && HIDE_TAB_BAR_LABELS_IOS}>Expenses</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(statistics)">
        <NativeTabs.Trigger.Icon sf="chart.bar.fill" md="bar_chart" />
        <NativeTabs.Trigger.Label hidden={Platform.OS === "ios" && HIDE_TAB_BAR_LABELS_IOS}>Statistics</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(settings)">
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
        <NativeTabs.Trigger.Label hidden={Platform.OS === "ios" && HIDE_TAB_BAR_LABELS_IOS}>Settings</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>

    <BoardPicker visible={boardPickerVisible} onClose={closeBoardPicker} />
    </>
  );
}
