import { Stack } from 'expo-router/stack';

export default function ExpensesStack() {
  return (
    <Stack screenOptions={{ headerTransparent: true, headerShadowVisible: false, headerBackButtonDisplayMode: "minimal" }}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
