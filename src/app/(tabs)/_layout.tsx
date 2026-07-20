import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Platform } from 'react-native';

const HIDE_TAB_BAR_LABELS_IOS = false

export default function TabsLayout() {
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const theme = useTheme();

  if (!initialized) return null;
  if (!token) return <Redirect href="/login" />;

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
