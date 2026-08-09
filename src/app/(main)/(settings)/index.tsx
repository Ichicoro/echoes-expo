import { ExternalLink } from '@/components/external-link';
import { AccentColorSwatches } from '@/components/ui/AccentColorSwatches';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { Colors } from '@/constants/theme';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { haptics } from '@/lib/haptics';
import { registerForPushNotifications } from '@/lib/push-notifications';
import { useAuthStore } from '@/store/auth';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ScrollView, Text, View } from '@/tw';
import { userName } from '@/types';
import { Icon } from '@expo/ui';
import { MenuView } from '@expo/ui/community/menu';
import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import Constants from "expo-constants";
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { openBrowserAsync, WebBrowserPresentationStyle } from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, Switch } from 'react-native';
import { SvgFromUri } from 'react-native-svg';

type ThemeMode = 'system' | 'light' | 'dark';
let themeText = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
}

const selectionIcon = Icon.select({
  ios: "checkmark",
  android: import('@expo/material-symbols/check.xml'),
})

export default function SettingsScreen() {
  const currentUser = useUserStore((s) => s.currentUser);
  // const currentBoard = useBoardStore((s) => s.currentBoard);
  const baseUrl = useAuthStore((s) => s.baseUrl);
  const themeMode = useSettingsStore((s) => s.themeMode);
  // const oledDarkMode = useSettingsStore((s) => s.oledDarkMode);
  const accentColor = useSettingsStore((s) => s.accentColor);
  const crashReportingEnabled = useSettingsStore((s) => s.crashReportingEnabled);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  // const setOledDarkMode = useSettingsStore((s) => s.setOledDarkMode);
  const setAccentColor = useSettingsStore((s) => s.setAccentColor);
  const setCrashReportingEnabled = useSettingsStore((s) => s.setCrashReportingEnabled);
  const setPushNotificationsEnabled = useUserStore((s) => s.setPushNotificationsEnabled);
  const theme = useTheme();
  const resolvedScheme = useResolvedThemeMode();
  // const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const [registeringDevice, setRegisteringDevice] = useState(false);

  const iconColor = `${theme.text}${parseInt("24", 16)}`;

  async function handleRegisterThisDevice() {
    if (registeringDevice) return;
    setRegisteringDevice(true);
    try {
      const result = await registerForPushNotifications({ allowPrompt: true });
      if (result === 'registered') {
        haptics.success();
        Alert.alert(
          'Device Registered',
          'This device will now receive push notifications for your account.',
        );
      } else {
        haptics.error();
        Alert.alert(
          'Could Not Register',
          result === 'permission-denied'
            ? 'Notification permissions are turned off for Echoes. Enable them in your device settings and try again.'
            : result === 'not-a-device'
              ? 'Push notifications only work on a physical device.'
              : 'Something went wrong. Please try again.',
        );
      }
    } finally {
      setRegisteringDevice(false);
    }
  }

  function handlePrivacyPolicy() {
    openBrowserAsync(`${baseUrl.replace(/\/+$/, '')}/privacy`);
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: 'Settings', ...headerStyle }} />
      {/* Presented as a fullScreenModal, which has no swipe-to-dismiss — the
          close button is the only way out. */}
      <Stack.Toolbar placement='left'>
        <Stack.Toolbar.Button
          icon={Icon.select({
            android: require("@/assets/arrow_back_rounded_fill.xml"),
            ios: 'xmark'
          })}
          accessibilityLabel="Close"
          onPress={() => router.back()}
        />
      </Stack.Toolbar>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle first>Preferences</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={
              <View className="flex-row items-center gap-3">
                <UserAvatar user={currentUser} size={32} />
                <Text className="text-foreground font-medium">
                  {currentUser ? userName(currentUser) : 'Loading…'}
                </Text>
              </View>
            }
            trailing={<Chevron />}
            onPress={() => router.push('/user-settings' as never)}
          />
          <SegmentedRow
            leading={<Text className="text-foreground">Theme</Text>}
            trailing={
              <MenuView
                onPressAction={(e) => setThemeMode(e.nativeEvent.event as ThemeMode)}
                actions={
                  Object.keys(themeText).map((key) => ({
                    title: themeText[key as ThemeMode],
                    id: key,
                    state: key === themeMode ? 'on' : 'off',
                  }))
                }
              >
                <View className="flex-row items-center justify-end gap-1 min-w-[100px]">
                  <Text className="text-foreground-secondary text-right">{themeText[themeMode]}</Text>
                  <SymbolView name={{ios: "chevron.down", android: "arrow_downward" }} size={14} tintColor={theme.textSecondary} />
                </View>
              </MenuView>
            }
          />
          {/* <SegmentedRow
            leading={
              <Text className="text-foreground">OLED Dark Mode</Text>
            }
            trailing={
              <Switch
                value={oledDarkMode}
                onValueChange={setOledDarkMode}
                trackColor={{ false: theme.backgroundSelected, true: theme.accent }}
                thumbColor={Platform.OS === 'android' ? (oledDarkMode ? theme.accentLight : theme.backgroundElement) : undefined}
                // style={{ transform: [{ scale: 0.85 }] }}
              />
            }
          /> */}
          <SegmentedRow>
            <View className="flex-col items-start justify-between w-full">
              <Text className="text-foreground mb-3">Accent Color</Text>
              <AccentColorSwatches
                value={accentColor}
                onChange={setAccentColor}
                defaultColor={Colors[resolvedScheme].accent}
              />
              </View>
          </SegmentedRow>
        </SegmentedList>

        <SectionTitle>Notifications</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={<Text className="text-foreground">Push Notifications</Text>}
            trailing={
              <Switch
                value={currentUser?.push_notifications_enabled ?? true}
                onValueChange={async (value) => {
                  await setPushNotificationsEnabled(value);
                  if (value) await registerForPushNotifications({ allowPrompt: true });
                }}
                trackColor={{ false: theme.backgroundSelected, true: theme.accent }}
                thumbColor={Platform.OS === 'android' ? (currentUser?.push_notifications_enabled ? theme.accentLight : theme.backgroundElement) : undefined}
              />
            }
          />
          <SegmentedRow
            leading={
              <View className="flex-1 pr-3">
                <Text className="text-foreground">Use This Device for Notifications</Text>
                <Text className="text-foreground-secondary text-xs mt-0.5">
                  Re-registers this device and moves its push token to your account.
                </Text>
              </View>
            }
            trailing={
              registeringDevice ? (
                <ActivityIndicator color={theme.textSecondary} />
              ) : (
                <Chevron />
              )
            }
            disabled={registeringDevice || !(currentUser?.push_notifications_enabled ?? true)}
            onPress={handleRegisterThisDevice}
          />
        </SegmentedList>

        <SectionTitle>Privacy</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={<Text className="text-foreground">Share Crash & Diagnostic Reports</Text>}
            trailing={
              <Switch
                value={crashReportingEnabled}
                onValueChange={setCrashReportingEnabled}
                trackColor={{ false: theme.backgroundSelected, true: theme.accent }}
                thumbColor={Platform.OS === 'android' ? (crashReportingEnabled ? theme.accentLight : theme.backgroundElement) : undefined}
              />
            }
          />
        </SegmentedList>

        {__DEV__ && (
          <View>
            <SectionTitle>Developer</SectionTitle>
            <SegmentedList>
              <SegmentedRow
                leading={<Text className="text-foreground">Developer Options</Text>}
                trailing={<Chevron />}
                onPress={() => router.push('/developer-options' as never)}
              />
            </SegmentedList>
          </View>
        )}

        <SectionTitle>About</SectionTitle>
        <SegmentedList>
          <SegmentedRow
            leading={<Text className="text-foreground">Privacy Policy</Text>}
            trailing={<Chevron />}
            onPress={handlePrivacyPolicy}
          />
          <SegmentedRow
            leading={<Text className="text-foreground">Acknowledgements & Licenses</Text>}
            trailing={<Chevron />}
            onPress={() => router.push('/acknowledgements' as never)}
          />
          <SegmentedRow
            leading={
              <View className="flex-row items-center gap-0.5">
                <Text className="text-foreground">Donate on&nbsp;</Text>
                <SvgFromUri
                  uri={Image.resolveAssetSource(require('@/assets/kofi_logo.svg')).uri}
                  width={48}
                  height={20}
                  color={`${theme.text}${parseInt("16", 16)}`}
                />
              </View>
            }
            trailing={<Chevron />}
            onPress={() => openBrowserAsync('https://ko-fi.com/zezelda', { presentationStyle: WebBrowserPresentationStyle.PAGE_SHEET })}
          />
        </SegmentedList>

        <View className="items-center py-6">
          <SvgFromUri
            uri={Image.resolveAssetSource(require('@/assets/echoes/echoes.svg')).uri}
            width={72}
            height={72}
            color={`${theme.text}${parseInt("16", 16)}`}
          />
          <Text className="font-basteleur-bold text-3xl text-foreground/16">Echoes</Text>
          <Text className="text-foreground/16 text-sm mt-1">Version {Constants.expoConfig?.version} ({Platform.select({
            ios: Constants.platform?.ios?.buildNumber,
            android: Constants.expoConfig?.android?.versionCode || ""
          })})</Text>
          <Text className="text-foreground/16 text-sm mt-3 font-basteleur-bold">Crafted with ♥ by Zelda</Text>
          <View className="flex-row items-center justify-center gap-3 mt-3">
            <ExternalLink href="https://zelda.sh" style={{ justifyContent: "flex-end", height: 20, transform: [{ translateY: 1.5}] }} asChild>
              <Pressable>{({pressed}) => (
                <SymbolView style={{ justifyContent: "flex-end", height: 22, opacity: pressed ? 0.75 : 1.0 }} name={{ ios: "safari", android: "public" }} size={20} tintColor={iconColor} />
              )}</Pressable>
            </ExternalLink>
            <ExternalLink href="https://bsky.app/profile/zelda.sh">
              <FontAwesome6 name="bluesky" size={20} color={iconColor} />
            </ExternalLink>
            <ExternalLink href="https://threads.com/zezelda.lol">
              <FontAwesome6 name="threads" size={22} color={iconColor} />
            </ExternalLink>
            <ExternalLink href="https://signal.me/#eu/NtmQaprPsXHHKY9y_u3YxvHOLTOG0X0muEzv36zQUuK0bNJNfFtOy5XhmnLH1v1T">
              <FontAwesome6 name="signal-messenger" size={22} color={iconColor} />
            </ExternalLink>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
