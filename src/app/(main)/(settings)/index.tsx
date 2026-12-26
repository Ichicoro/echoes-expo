import { ExternalLink } from '@/components/external-link';
import { AccentColorSwatches, DYNAMIC_ACCENT, type AccentChoice } from '@/components/ui/AccentColorSwatches';
import { ConnectionIndicator } from '@/components/ui/ConnectionIndicator';
import { MenuView } from '@/components/ui/MenuView';
import { NativeSwitch } from '@/components/ui/NativeSwitch';
import { Chevron, MenuIndicator, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { SymbolView } from '@/components/ui/SymbolView';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { APP_NAME } from '@/constants/app';
import { DEFAULT_ACCENT } from '@/constants/theme';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useSystemAccentPalette } from '@/hooks/use-system-accent';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, type Language } from '@/i18n';
import { GRAMMATICAL_GENDERS, type GrammaticalGenderSetting } from '@/i18n/gender';
import { Alert } from '@/lib/alert';
import { haptics } from '@/lib/haptics';
import { registerForPushNotifications } from '@/lib/push-notifications';
import { useAuthStore } from '@/store/auth';
import { BACKGROUND_TINTS, SUPPORTS_BACKGROUND_TINT, useSettingsStore, type BackgroundTint } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ScrollView, Text, View } from '@/tw';
import { userName } from '@/types';
import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { Asset } from 'expo-asset';
import Constants from "expo-constants";
import { router, Stack } from 'expo-router';
import { openBrowserAsync, WebBrowserPresentationStyle } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgFromUri } from 'react-native-svg';

type ThemeMode = 'system' | 'light' | 'dark';
const THEME_MODES: ThemeMode[] = ['system', 'light', 'dark'];

/** Sentinel for "follow the device locale" in the language menu. */
const SYSTEM_LANGUAGE = 'system';

export default function SettingsScreen() {
  const { t } = useTranslation('settings');
  const currentUser = useUserStore((s) => s.currentUser);
  // const currentBoard = useBoardStore((s) => s.currentBoard);
  const baseUrl = useAuthStore((s) => s.baseUrl);
  const themeMode = useSettingsStore((s) => s.themeMode);
  // const oledDarkMode = useSettingsStore((s) => s.oledDarkMode);
  const accentColor = useSettingsStore((s) => s.accentColor);
  const dynamicAccent = useSettingsStore((s) => s.dynamicAccent);
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const crashReportingEnabled = useSettingsStore((s) => s.crashReportingEnabled);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const grammaticalGender = useSettingsStore((s) => s.grammaticalGender);
  const setGrammaticalGender = useSettingsStore((s) => s.setGrammaticalGender);
  // const setOledDarkMode = useSettingsStore((s) => s.setOledDarkMode);
  const setAccentColor = useSettingsStore((s) => s.setAccentColor);
  const setDynamicAccent = useSettingsStore((s) => s.setDynamicAccent);
  const setBackgroundTint = useSettingsStore((s) => s.setBackgroundTint);
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);
  const setUseSystemFont = useSettingsStore((s) => s.setUseSystemFont);
  const leftHanded = useSettingsStore((s) => s.leftHanded);
  const setLeftHanded = useSettingsStore((s) => s.setLeftHanded);
  const setCrashReportingEnabled = useSettingsStore((s) => s.setCrashReportingEnabled);
  const setPushNotificationsEnabled = useUserStore((s) => s.setPushNotificationsEnabled);
  const theme = useTheme();
  const resolvedScheme = useResolvedThemeMode();
  // const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const [registeringDevice, setRegisteringDevice] = useState(false);
  // Null wherever Material You doesn't exist, which is what hides the swatch for it.
  const systemAccent = useSystemAccentPalette();
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  const insets = useSafeAreaInsets();

  // The two settings are one choice in the UI: picking a fixed color has to release the
  // system palette, or the swatch would appear selected while the accent ignored it.
  async function handleAccentChange(choice: AccentChoice) {
    if (choice === DYNAMIC_ACCENT) {
      await setDynamicAccent(true);
      return;
    }
    await Promise.all([setDynamicAccent(false), setAccentColor(choice)]);
  }

  const iconColor = `${theme.text}${parseInt("24", 16)}`;

  const genderText: Record<GrammaticalGenderSetting, string> = {
    system: t('grammaticalGender.system'),
    neutral: t('grammaticalGender.neutral'),
    feminine: t('grammaticalGender.feminine'),
    masculine: t('grammaticalGender.masculine'),
  };

  const backgroundTintText: Record<BackgroundTint, string> = {
    off: t('backgroundTint.off'),
    subtle: t('backgroundTint.subtle'),
    medium: t('backgroundTint.medium'),
    strong: t('backgroundTint.strong'),
  };

  const themeText: Record<ThemeMode, string> = {
    system: t('theme.system'),
    light: t('theme.light'),
    dark: t('theme.dark'),
  };

  async function handleRegisterThisDevice() {
    if (registeringDevice) return;
    setRegisteringDevice(true);
    try {
      const result = await registerForPushNotifications({ allowPrompt: true });
      if (result === 'registered') {
        haptics.success();
        Alert.alert(t('push.registeredTitle'), t('push.registeredMessage'));
      } else {
        haptics.error();
        Alert.alert(
          t('push.failedTitle'),
          result === 'permission-denied'
            ? t('push.permissionDenied', { appName: APP_NAME })
            : result === 'not-a-device'
              ? t('push.notADevice')
              : t('common:genericError'),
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
    <View className="flex-1">
      {/* No background on this root: a view with a background stays in the native tree as an
          empty sibling in front of the content, which ends UIKit's first-subview search for the
          content scroll view — and with none found, the iOS 27 header never minimizes on scroll.
          The scroll view paints the background instead. */}
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: t('title'),
          ...headerStyle,
          ...scrollHeaderOptions,
        }}
      />
      {/* Presented as a fullScreenModal, which has no swipe-to-dismiss — the
          close button is the only way out. */}
      {/* <Stack.Toolbar placement='left'>
        <Stack.Toolbar.Button
          icon={Icon.select({
            android: require("@/assets/arrow_back_rounded_fill.xml"),
            ios: 'xmark'
          })}
          accessibilityLabel={t('common:close')}
          onPress={() => router.back()}
        />
      </Stack.Toolbar> */}
      <FrostedHeaderFrame scrollOffset={scrollOffset}>
      <ScrollView
        ref={scrollRef}
        onLayout={onTabletLayout}
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingTop: contentInsetTop + 16,
          paddingBottom: 16 + insets.bottom,
          ...tabletContentStyle,
        }}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle first>{t('preferences')}</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={
              <View className="flex-row items-center gap-3">
                <UserAvatar user={currentUser} size={32} />
                <Text className="text-foreground font-medium">
                  {currentUser ? userName(currentUser) : t('common:loading')}
                </Text>
              </View>
            }
            trailing={<Chevron />}
            onPress={() => router.push('/user-settings' as never)}
          />
          <SegmentedRow
            leading={<Text className="text-foreground">{t('theme.label')}</Text>}
            trailing={
              <MenuView
                onPressAction={(e) => setThemeMode(e.nativeEvent.event as ThemeMode)}
                actions={THEME_MODES.map((key) => ({
                  title: themeText[key],
                  id: key,
                  state: key === themeMode ? 'on' : 'off',
                }))}
              >
                <View className="flex-row items-center justify-end gap-1 min-w-[100px]">
                  <Text className="text-foreground-secondary text-right">{themeText[themeMode]}</Text>
                  <MenuIndicator />
                </View>
              </MenuView>
            }
          />
          <SegmentedRow
            leading={<Text className="text-foreground">{t('language.label')}</Text>}
            trailing={
              <MenuView
                onPressAction={(e) => {
                  const id = e.nativeEvent.event;
                  setLanguage(id === SYSTEM_LANGUAGE ? null : (id as Language));
                }}
                actions={[
                  {
                    title: t('language.system'),
                    id: SYSTEM_LANGUAGE,
                    state: language === null ? 'on' : 'off',
                  },
                  ...SUPPORTED_LANGUAGES.map((code) => ({
                    title: LANGUAGE_LABELS[code],
                    id: code,
                    state: (language === code ? 'on' : 'off') as 'on' | 'off',
                  })),
                ]}
              >
                <View className="flex-row items-center justify-end gap-1 min-w-[100px]">
                  <Text className="text-foreground-secondary text-right">
                    {language ? LANGUAGE_LABELS[language] : t('language.system')}
                  </Text>
                  <MenuIndicator />
                </View>
              </MenuView>
            }
          />
          <SegmentedRow
            leading={
              <View className="flex-1 pr-3">
                <Text className="text-foreground">{t('grammaticalGender.label')}</Text>
                <Text className="text-foreground-secondary text-xs mt-0.5">
                  {t('grammaticalGender.hint')}
                </Text>
              </View>
            }
            trailing={
              <MenuView
                onPressAction={(e) =>
                  setGrammaticalGender(e.nativeEvent.event as GrammaticalGenderSetting)
                }
                actions={(['system', ...GRAMMATICAL_GENDERS] as GrammaticalGenderSetting[]).map(
                  (key) => ({
                    title: genderText[key],
                    id: key,
                    state: (key === grammaticalGender ? 'on' : 'off') as 'on' | 'off',
                  }),
                )}
              >
                <View className="flex-row items-center justify-end gap-1">
                  <Text className="text-foreground-secondary text-right">
                    {genderText[grammaticalGender]}
                  </Text>
                  <MenuIndicator />
                </View>
              </MenuView>
            }
          />
          <SegmentedRow>
            <View className="flex-col items-start justify-between w-full">
              <Text className="text-foreground mb-3">{t('accentColor')}</Text>
              <AccentColorSwatches
                value={dynamicAccent ? DYNAMIC_ACCENT : accentColor}
                onChange={handleAccentChange}
                defaultColor={DEFAULT_ACCENT}
                dynamicColor={systemAccent?.[resolvedScheme]}
                dynamicLabel={t('dynamicAccent.label')}
              />
              </View>
          </SegmentedRow>
          {SUPPORTS_BACKGROUND_TINT && <SegmentedRow
            leading={
              <View className="flex-1 pr-3">
                <Text className="text-foreground">{t('backgroundTint.label')}</Text>
                <Text className="text-foreground-secondary text-xs mt-0.5">
                  {t('backgroundTint.hint')}
                </Text>
              </View>
            }
            trailing={
              <MenuView
                onPressAction={(e) => setBackgroundTint(e.nativeEvent.event as BackgroundTint)}
                actions={BACKGROUND_TINTS.map((key) => ({
                  title: backgroundTintText[key],
                  id: key,
                  state: key === backgroundTint ? 'on' : 'off',
                }))}
              >
                <View className="flex-row items-center justify-end gap-1 min-w-[100px]">
                  <Text className="text-foreground-secondary text-right">
                    {backgroundTintText[backgroundTint]}
                  </Text>
                  <MenuIndicator />
                </View>
              </MenuView>
            }
          />}
          <SegmentedRow
            leading={<Text className="text-foreground">{t('useSystemFont')}</Text>}
            trailing={
              <NativeSwitch
                value={useSystemFont}
                onValueChange={async (value) => {
                  await setUseSystemFont(value);
                }}
              />
            }
          />
          {/* Only Android puts the expenses actions in a corner; iOS centers its glass bar. */}
          {Platform.OS === 'android' && <SegmentedRow
            leading={
              <View className="flex-1 pr-3">
                <Text className="text-foreground">{t('leftHanded.label')}</Text>
                <Text className="text-foreground-secondary text-xs mt-0.5">
                  {t('leftHanded.hint')}
                </Text>
              </View>
            }
            trailing={
              <NativeSwitch
                value={leftHanded}
                onValueChange={async (value) => {
                  await setLeftHanded(value);
                }}
              />
            }
          />}
        </SegmentedList>

        <SectionTitle>{t('notifications')}</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={<Text className="text-foreground">{t('pushNotifications')}</Text>}
            trailing={
              <NativeSwitch
                value={currentUser?.push_notifications_enabled ?? true}
                onValueChange={async (value) => {
                  await setPushNotificationsEnabled(value);
                  if (value) await registerForPushNotifications({ allowPrompt: true });
                }}
              />
            }
          />
          {/* Registering needs a device push token, which a browser can't produce. */}
          {Platform.OS !== 'web' && <SegmentedRow
            leading={
              <View className="flex-1 pr-3">
                <Text className="text-foreground">{t('useThisDevice')}</Text>
                <Text className="text-foreground-secondary text-xs mt-0.5">
                  {t('useThisDeviceHint')}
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
          />}
        </SegmentedList>

        <SectionTitle>{t('sync')}</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={<Text className="text-foreground">{t('realtimeUpdates')}</Text>}
            trailing={<ConnectionIndicator />}
          />
        </SegmentedList>

        <SectionTitle>{t('privacy')}</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={<Text className="text-foreground">{t('shareCrashReports')}</Text>}
            trailing={
              <NativeSwitch value={crashReportingEnabled} onValueChange={setCrashReportingEnabled} />
            }
          />
        </SegmentedList>

        {(__DEV__ || currentUser?.is_staff) && (
          <View>
            <SectionTitle>{t('developer')}</SectionTitle>
            <SegmentedList>
              <SegmentedRow
                leading={<Text className="text-foreground">{t('developerOptions')}</Text>}
                trailing={<Chevron />}
                onPress={() => router.push('/developer-options' as never)}
              />
            </SegmentedList>
          </View>
        )}

        <SectionTitle>{t('about')}</SectionTitle>
        <SegmentedList>
          <SegmentedRow
            leading={<Text className="text-foreground">{t('privacyPolicy')}</Text>}
            trailing={<Chevron />}
            onPress={handlePrivacyPolicy}
          />
          <SegmentedRow
            leading={<Text className="text-foreground">{t('acknowledgements')}</Text>}
            trailing={<Chevron />}
            onPress={() => router.push('/acknowledgements' as never)}
          />
          <SegmentedRow
            leading={
              <View className="flex-row items-center gap-0.5">
                <Text className="text-foreground">{t('donateOn')}&nbsp;</Text>
                <SvgFromUri
                  uri={Asset.fromModule(require('@/assets/kofi_logo.svg')).uri}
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
            uri={Asset.fromModule(require('@/assets/echoes/echoes.svg')).uri}
            width={72}
            height={72}
            color={`${theme.text}${parseInt("16", 16)}`}
          />
          <Text className="font-basteleur-bold text-3xl text-foreground/16">{APP_NAME}</Text>
          <Text className="text-foreground/16 text-sm mt-1">
            {t('version', {
              version: Constants.expoConfig?.version,
              build: Platform.select({
                ios: Constants.platform?.ios?.buildNumber,
                android: Constants.expoConfig?.android?.versionCode || "",
              }),
            })}
          </Text>
          <Text className="text-foreground/16 text-sm mt-3 font-basteleur-bold">
            {t('craftedBy', { author: 'Zelda' })}
          </Text>
          <View className="flex-row items-center justify-center gap-3 mt-3">
            {Platform.OS === 'ios' ?
              <ExternalLink href="https://zelda.sh" style={{ justifyContent: "flex-end", height: 20, transform: [{ translateY: 1.5 }] }} asChild>
                <Pressable>{({ pressed }) => (
                  <SymbolView style={{ justifyContent: "flex-end", height: 22, opacity: pressed ? 0.75 : 1.0 }} name={{ ios: "safari", android: "public" }} size={20} tintColor={iconColor} />
                )}</Pressable>
                </ExternalLink>
              : <ExternalLink href="https://zelda.sh" style={{ justifyContent: "flex-end" }} asChild>
                <Pressable>{({ pressed }) => (
                  <FontAwesome6 name="globe" size={17} color={iconColor} />
                )}</Pressable>
              </ExternalLink>
            }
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
      </FrostedHeaderFrame>
    </View>
  );
}
