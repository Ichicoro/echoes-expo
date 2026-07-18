import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Platform } from 'react-native';

const HIDE_TAB_BAR_ICONS_IOS = false

export default function TabsLayout() {
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const theme = useTheme();

  if (!initialized) return null;
  if (!token) return <Redirect href="/login" />;

  return (
    <NativeTabs
      tintColor={theme.accent}
      labelStyle={{ fontFamily: "Basteleur-Bold" }}
      backgroundColor={theme.background}
      indicatorColor={`${theme.accent}33`}
      rippleColor={`${theme.accent}22`}
      unstable_nativeProps={{
        ios: {
          tabBarTintColor: "red",
        },
      }}
    >
      <NativeTabs.Trigger name="(expenses)">
        <NativeTabs.Trigger.Icon sf="dollarsign.circle.fill" md="attach_money" />
        <NativeTabs.Trigger.Label hidden={Platform.OS == "ios" && HIDE_TAB_BAR_ICONS_IOS}>Expenses</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(statistics)">
        <NativeTabs.Trigger.Icon sf="chart.bar.fill" md="bar_chart" />
        <NativeTabs.Trigger.Label hidden={Platform.OS == "ios" && HIDE_TAB_BAR_ICONS_IOS}>Statistics</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(settings)">
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
        <NativeTabs.Trigger.Label hidden={Platform.OS == "ios" && HIDE_TAB_BAR_ICONS_IOS}>Settings</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
