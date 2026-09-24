import '@/global.css';

import { AlertHost } from '@/components/AlertHost';
import { NavigationBarFade } from '@/components/NavigationBarFade';
import { ReceiptShareProvider } from '@/components/ReceiptShareProvider';
import { ThemeVariablesProvider } from '@/components/theme-variables-provider';
import { ToastProvider } from '@/components/ToastProvider';
import { SENTRY_DSN } from '@/constants/app';
import { headerBackgroundOptions } from '@/hooks/use-header-background';
import { KeyboardHeightProvider } from '@/hooks/use-keyboard-height';
import { SheetHostProvider } from '@/hooks/use-sheet-host';
import { useIsTablet } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { initI18n } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { useSettingsStore } from '@/store/settings';
import * as Sentry from '@sentry/react-native';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { colorScheme } from 'react-native-css';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync();

// Only iOS gets the blur-effect header; Android and web draw an opaque bar in
// the theme background instead, because a transparent header on them has
// nothing behind it and just overlaps the content.
const HEADER_TRANSPARENT = Platform.OS === 'ios';

// Web has no push registration; the consent screen and the response listeners
// only make sense where a device token exists.
const PUSH_SUPPORTED = Platform.OS !== 'web';

// Synchronous so the first render already has strings. The stored override (if
// any) is applied by the settings store once AsyncStorage resolves, while the
// splash screen is still up.
initI18n();

// Consent gate: nothing leaves the device until the user has answered the crash reporting
// prompt and opted in. Dropping events here (rather than skipping Sentry.init) keeps native
// crash capture wired up so we don't lose reports generated before the JS layer is ready.
function crashReportingConsented() {
  const { loaded, crashReportingEnabled } = useSettingsStore.getState();
  return loaded && crashReportingEnabled;
}

Sentry.init({
  dsn: SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0.2,
  // Tells us whether an error came from a dev build or a real release.
  environment: __DEV__ ? 'development' : 'production',
  beforeSend: (event) => (crashReportingConsented() ? event : null),
  beforeSendTransaction: (event) => (crashReportingConsented() ? event : null),
  beforeBreadcrumb: (breadcrumb) => (crashReportingConsented() ? breadcrumb : null),
});

function RootLayout() {
  const theme = useTheme();
  const init = useAuthStore((s) => s.init);
  const loadSettings = useSettingsStore((s) => s.load);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const settingsLoaded = useSettingsStore((s) => s.loaded);
  const crashReportingPromptSeen = useSettingsStore((s) => s.crashReportingPromptSeen);
  const pushNotificationsPromptSeen = useSettingsStore((s) => s.pushNotificationsPromptSeen);
  const authToken = useAuthStore((s) => s.token);
  const systemScheme = useColorScheme();
  useEffect(() => {
    // The web font loader requires the font files, so it's only pulled in on
    // web — Metro drops the dead branch (and its assets) from native bundles.
    const fonts: Promise<void> | null =
      Platform.OS === 'web'
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        ? (require('@/lib/web-fonts') as typeof import('@/lib/web-fonts')).loadWebFonts()
        : null;
    Promise.all([init(), loadSettings(), fonts]).finally(() => {
      SplashScreen.hideAsync();
    });
  }, []);

  useEffect(() => {
    if (settingsLoaded && !crashReportingPromptSeen) {
      router.push('/crash-reporting-consent');
    }
  }, [settingsLoaded, crashReportingPromptSeen]);

  useEffect(() => {
    // Wait for the crash-reporting prompt to be answered first so the two
    // consent screens don't stack on a fresh install.
    if (PUSH_SUPPORTED && settingsLoaded && crashReportingPromptSeen && authToken && !pushNotificationsPromptSeen) {
      router.push('/push-notifications-consent');
    }
  }, [settingsLoaded, crashReportingPromptSeen, authToken, pushNotificationsPromptSeen]);

  useEffect(() => {
    if (!PUSH_SUPPORTED) return;
    function handleResponse(response: Notifications.NotificationResponse) {
      const data = response.notification.request.content.data as {
        boardId?: string;
        expenseId?: string;
      };
      if (!data?.expenseId) return;
      (async () => {
        // A tap that cold-starts the app arrives before the stored session has
        // been read, so wait for auth init rather than dropping the tap.
        if (!useAuthStore.getState().initialized) {
          await new Promise<void>((resolve) => {
            const unsubscribe = useAuthStore.subscribe((s) => {
              if (s.initialized) {
                unsubscribe();
                resolve();
              }
            });
          });
        }
        if (!useAuthStore.getState().token) return;
        if (data.boardId) {
          try {
            await useBoardStore.getState().switchBoard(data.boardId);
          } catch (err) {
            console.warn('[push-notifications] failed to switch board from tap', err);
          }
        }
        router.push(`/expense/${data.expenseId}` as never);
      })();
    }

    const lastNotifResp = Notifications.getLastNotificationResponse();
    if (lastNotifResp) { handleResponse(lastNotifResp); }

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => subscription.remove();
  }, []);

  // react-native-screens drops a formSheet's React content when an iPad rotates —
  // the native header survives, the screen below it comes back empty. pageSheet
  // renders the same on iPad and relayouts correctly, so the sheets use it there.
  const isTablet = useIsTablet();
  const sheetPresentation =
    Platform.OS === 'ios' && isTablet ? ('pageSheet' as const) : ('card' as const);

  const effectiveScheme =
    themeMode === 'system' ? systemScheme : themeMode === 'dark' ? 'dark' : 'light';

  useEffect(() => {
    // react-native-web's Appearance has no setter (and react-native-css's
    // colorScheme.set calls it); on web the theme reaches the page through
    // ThemeVariablesProvider's CSS variables instead.
    if (Platform.OS === 'web') return;
    colorScheme.set(effectiveScheme ?? 'light');
    Appearance.setColorScheme(themeMode === 'system' ? 'unspecified' : effectiveScheme);
  }, [effectiveScheme, themeMode, systemScheme]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
      {/* Above SheetHostProvider: the host renders sheets as its own siblings, so anything
          below it would leave sheet content outside the accent-tinted CSS variables and
          falling back to the neutral ones in global.css. */}
      <ThemeVariablesProvider>
      <SheetHostProvider>
      <KeyboardHeightProvider>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider value={effectiveScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <ToastProvider>
          <ReceiptShareProvider>
            <Stack screenOptions={{ title: "Echoes", headerShown: false, headerTitleAlign: 'center', headerTitleStyle: {
              fontFamily: "Basteleur-Bold",
            }, headerBackButtonMenuEnabled: false, ...headerBackgroundOptions(theme) }}>
              <Stack.Screen name="index" options={{ animation: 'none' }} />
              <Stack.Screen name="login" options={{ animation: 'none' }} />
              <Stack.Screen name="(main)" options={{ animation: 'none' }} />
              <Stack.Screen
                name="add-expense"
                options={{
                  presentation: sheetPresentation,
                  headerShown: true,
                  headerTransparent: HEADER_TRANSPARENT,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="create-board"
                options={{
                  presentation: sheetPresentation,
                  headerShown: true,
                  headerTransparent: HEADER_TRANSPARENT,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="board-invite"
                options={{
                  presentation: sheetPresentation,
                  headerShown: true,
                  headerTransparent: HEADER_TRANSPARENT,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="join"
                options={{
                  presentation: sheetPresentation,
                  headerShown: true,
                  headerTransparent: HEADER_TRANSPARENT,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="board-settings"
                options={{
                  headerShown: true,
                  ...(Platform.OS === 'ios'
                    ? {
                        presentation: 'card',
                        headerTransparent: HEADER_TRANSPARENT,
                        headerBlurEffect: undefined,
                        headerShadowVisible: true,
                        headerBackVisible: true,
                      }
                    : {}),
                }}
              />
              <Stack.Screen
                name="expense/[id]"
                options={{
                  presentation: 'modal',
                  headerShown: true,
                  headerTransparent: HEADER_TRANSPARENT,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: true,
                }}
              />
              <Stack.Screen
                name="receipt/[id]"
                options={{
                  presentation: 'card',
                  // The screen dresses this header as the printer itself: the
                  // chassis is the header background and the slot sits on its
                  // bottom edge (see `PrinterHeader` in receipt/[id]). Kept
                  // transparent and hairline-free here so nothing of the
                  // default bar shows through around it, and the back button
                  // stays the platform's own — swipe-back and its long-press
                  // history menu come with it.
                  headerShown: true,
                  headerTransparent: true,
                  headerBlurEffect: undefined,
                  headerShadowVisible: false,
                  headerBackVisible: true,
                  headerBackButtonDisplayMode: 'minimal',
                }}
              />
              <Stack.Screen
                name="crash-reporting-consent"
                options={{
                  presentation: 'modal',
                  headerShown: false,
                  headerTransparent: HEADER_TRANSPARENT,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: false,
                  gestureEnabled: false,
                }}
              />
              <Stack.Screen
                name="push-notifications-consent"
                options={{
                  presentation: 'modal',
                  headerShown: false,
                  headerTransparent: HEADER_TRANSPARENT,
                  headerBlurEffect: undefined,
                  headerShadowVisible: true,
                  headerBackVisible: false,
                  gestureEnabled: false,
                }}
              />
            </Stack>
            <StatusBar style="auto" />
            <NavigationBarFade />
            {/* Renders `Alert.alert` in-app on Android; a no-op on iOS and web. */}
            <AlertHost />
          </ReceiptShareProvider>
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
      </KeyboardHeightProvider>
      </SheetHostProvider>
      </ThemeVariablesProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
