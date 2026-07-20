import { NoBoardsScreen } from '@/components/NoBoardsScreen';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import { View } from '@/tw';

const HIDE_TAB_BAR_LABELS_IOS = false

export default function TabsLayout() {
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const boards = useBoardStore((s) => s.boards);
  const fetchData = useBoardStore((s) => s.fetchData);
  const theme = useTheme();

  const [checkedBoards, setCheckedBoards] = useState(false);

  useEffect(() => {
    if (!token) return;
    fetchData().finally(() => setCheckedBoards(true));
  }, [token]);

  if (!initialized) return null;
  if (!token) return <Redirect href="/login" />;

  if (!checkedBoards) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (boards.length === 0) {
    return <NoBoardsScreen />;
  }

  return (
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
  );
}
