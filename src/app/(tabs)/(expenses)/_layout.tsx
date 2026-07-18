import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { Stack } from 'expo-router/stack';

export default function ExpensesStack() {
  const headerStyle = useHeaderGlobalStyle();

  return (
    <Stack screenOptions={{ headerTransparent: true, headerShadowVisible: false, headerBackButtonDisplayMode: "minimal", ...headerStyle }}>
      <Stack.Screen name="index" options={{ ...headerStyle }} />
    </Stack>
  );
}
