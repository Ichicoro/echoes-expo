import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { Stack } from 'expo-router/stack';

export default function SettingsStack() {
  const headerStyle = useHeaderGlobalStyle();

  return (
    <Stack
      screenOptions={{
        headerTransparent: true,
        headerLargeTitle: false,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        ...headerStyle,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen
        name="user-settings"
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          title: 'User Settings',
        }}
      />
    </Stack>
  );
}
