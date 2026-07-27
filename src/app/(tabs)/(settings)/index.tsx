import { AccentColorSwatches } from '@/components/ui/AccentColorSwatches';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { Colors } from '@/constants/theme';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ScrollView, Text, View } from '@/tw';
import { userName } from '@/types';
import { Icon } from '@expo/ui';
import { MenuView } from '@expo/ui/community/menu';
import Constants from "expo-constants";
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { openBrowserAsync } from 'expo-web-browser';
import { Image, Platform, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const baseUrl = useAuthStore((s) => s.baseUrl);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const oledDarkMode = useSettingsStore((s) => s.oledDarkMode);
  const accentColor = useSettingsStore((s) => s.accentColor);
  const crashReportingEnabled = useSettingsStore((s) => s.crashReportingEnabled);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const setOledDarkMode = useSettingsStore((s) => s.setOledDarkMode);
  const setAccentColor = useSettingsStore((s) => s.setAccentColor);
  const setCrashReportingEnabled = useSettingsStore((s) => s.setCrashReportingEnabled);
  const theme = useTheme();
  const resolvedScheme = useResolvedThemeMode();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();

  function handlePrivacyPolicy() {
    openBrowserAsync(`${baseUrl.replace(/\/+$/, '')}/privacy`);
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: 'Settings', ...headerStyle }} />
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
        </SegmentedList>

        {__DEV__ && (
          <View className="mt-3">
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
        </View>
      </ScrollView>
    </View>
  );
}
