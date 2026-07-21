import { Stack } from 'expo-router/stack';

export default function SettingsStack() {
  return (
    <Stack
      screenOptions={{
        headerTransparent: true,
        headerLargeTitle: false,
        headerShadowVisible: false,
        headerTitleAlign: 'center',
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="user-settings" />
      <Stack.Screen name="board-settings" />
      <Stack.Screen name="developer-options" />
      <Stack.Screen name="acknowledgements" />
      <Stack.Screen name="acknowledgements/detail" />
    </Stack>
  );
}
