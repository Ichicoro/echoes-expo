import '@/global.css';

import { ToastProvider } from '@/components/Toast';
import { SENTRY_DSN } from '@/constants/app';
import { useAuthStore } from '@/store/auth';
import { useSettingsStore } from '@/store/settings';
import * as Sentry from '@sentry/react-native';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { colorScheme } from 'react-native-css';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync();

Sentry.init({
  dsn: SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0.2,
  // Tells us whether an error came from a dev build or a real release.
  environment: __DEV__ ? 'development' : 'production',
});

function RootLayout() {
  const init = useAuthStore((s) => s.init);
  const loadSettings = useSettingsStore((s) => s.load);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const systemScheme = useColorScheme();

  useEffect(() => {
    Promise.all([init(), loadSettings()]).finally(() => {
      SplashScreen.hideAsync();
    });
  }, []);

  const effectiveScheme =
    themeMode === 'system' ? systemScheme : themeMode === 'dark' ? 'dark' : 'light';

  useEffect(() => {
    colorScheme.set(effectiveScheme ?? 'light');
    Appearance.setColorScheme(themeMode === 'system' ? 'unspecified' : effectiveScheme);
  }, [effectiveScheme, themeMode, systemScheme]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider value={effectiveScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <ToastProvider>
            <Stack screenOptions={{ headerShown: false, headerTitleAlign: 'center', headerTitleStyle: {
              fontFamily: "Basteleur-Bold",
            } }}>
              <Stack.Screen name="index" options={{ animation: 'none' }} />
              <Stack.Screen name="login" options={{ animation: 'none' }} />
              <Stack.Screen name="join" options={{ animation: 'none' }} />
              <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
              <Stack.Screen
                name="add-expense"
                options={{
                  presentation: 'modal',
                  headerShown: true,
                  headerTransparent: true,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="create-board"
                options={{
                  presentation: 'modal',
                  headerShown: true,
                  headerTransparent: true,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="board-invite"
                options={{
                  presentation: 'modal',
                  headerShown: true,
                  headerTransparent: true,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="join-board"
                options={{
                  presentation: 'modal',
                  headerShown: true,
                  headerTransparent: true,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="expense/[id]"
                options={{
                  presentation: 'modal',
                  headerShown: true,
                  headerTransparent: true,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
            </Stack>
            <StatusBar style="auto" />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
