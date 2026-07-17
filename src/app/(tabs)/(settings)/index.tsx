import { useToast } from '@/components/Toast';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { ANDROID_HEADER_HEIGHT } from '@/constants/app';
import { useTheme } from '@/hooks/use-theme';
import { useBoardStore } from '@/store/board';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ScrollView, Text, View } from '@/tw';
import { userName } from '@/types';
import { Icon } from '@expo/ui';
import { MenuView } from '@expo/ui/community/menu';
import { router, Stack } from 'expo-router';
import { Platform, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  const { show: showToast } = useToast();
  const currentUser = useUserStore((s) => s.currentUser);
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const oledDarkMode = useSettingsStore((s) => s.oledDarkMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const setOledDarkMode = useSettingsStore((s) => s.setOledDarkMode);
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = insets.top + ANDROID_HEADER_HEIGHT;

  return (
    <>
      <Stack.Screen options={{ title: 'Settings', headerTitleStyle: {
        // fontWeight: 700
        fontSize: 18,
      } }} />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
          paddingBottom: 100,
        }}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle first>Account</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={
              <View className="flex-row items-center gap-3">
                <UserAvatar user={currentUser} size={32} />
                <Text className="text-base text-foreground">
                  {currentUser ? userName(currentUser) : 'Loading…'}
                </Text>
              </View>
            }
            trailing={<Chevron />}
            onPress={() => router.push('/user-settings' as never)}
          />
        </SegmentedList>

        <SectionTitle>Appearance</SectionTitle>
        <SegmentedList className="mb-1">
          <SegmentedRow
            leading={<Text className="text-base text-foreground">Theme</Text>}
            trailing={
              <MenuView
                onPressAction={(e) => setThemeMode(e.nativeEvent.event as ThemeMode)}
                actions={
                  Object.keys(themeText).map((key) => ({
                    title: themeText[key as ThemeMode],
                    id: key,
                    icon: key === themeMode ? selectionIcon : undefined,
                  }))
                }
              >
                <View className="flex-row items-end gap-1">
                  <Text className="text-foreground">{themeText[themeMode]}</Text>
                </View>
              </MenuView>
            }
          />
          <SegmentedRow
            leading={
              <Text className="text-base text-foreground">OLED Dark Mode</Text>
            }
            trailing={
              <Switch
                value={oledDarkMode}
                onValueChange={setOledDarkMode}
                trackColor={{ true: theme.accent }}
              />
            }
          />
        </SegmentedList>

        {currentBoard && (
          <>
            <SectionTitle>Active Board</SectionTitle>
            <SegmentedList>
              <SegmentedRow
                leading={<Text className="text-base text-foreground">Name</Text>}
                trailing={
                  <Text className="text-base text-zinc-500 dark:text-zinc-400">
                    {currentBoard.name}
                  </Text>
                }
              />
              <SegmentedRow
                leading={
                  <Text className="text-base text-foreground">Description</Text>
                }
                trailing={
                  <Text
                    className="text-base text-zinc-500 dark:text-zinc-400 max-w-[160px]"
                    numberOfLines={1}
                  >
                    {currentBoard.description ?? 'n/a'}
                  </Text>
                }
              />
              <SegmentedRow
                leading={
                  <Text className="text-base text-foreground">Members</Text>
                }
                trailing={
                  <Text className="text-base text-zinc-500 dark:text-zinc-400">
                    {currentBoard.users.length}
                  </Text>
                }
              />
              <SegmentedRow
                leading={
                  <Text className="text-base text-foreground">Invite Users</Text>
                }
                trailing={<Chevron />}
                onPress={() => showToast('Coming soon!', 'warning')}
              />
            </SegmentedList>
          </>
        )}
      </ScrollView>
    </>
  );
}
