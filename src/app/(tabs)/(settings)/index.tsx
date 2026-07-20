import { useToast } from '@/components/Toast';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ScrollView, Text, View } from '@/tw';
import { userName } from '@/types';
import { Icon } from '@expo/ui';
import { MenuView } from '@expo/ui/community/menu';
import { BlurTargetView } from 'expo-blur';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, View as RNView } from 'react-native';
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
  const currentUser = useUserStore((s) => s.currentUser);
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const boardCount = useBoardStore((s) => s.boards.length);
  const leaveBoard = useBoardStore((s) => s.leaveBoard);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const oledDarkMode = useSettingsStore((s) => s.oledDarkMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const setOledDarkMode = useSettingsStore((s) => s.setOledDarkMode);
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);
  const headerHeight = useHeaderHeight();
  const { show: showToast } = useToast();
  const [isLeaving, setIsLeaving] = useState(false);

  function handleLeave() {
    if (!currentBoard) return;
    Alert.alert(
      'Leave Board',
      `You'll lose access to "${currentBoard.name}" and its expenses until someone invites you back.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            setIsLeaving(true);
            try {
              await leaveBoard();
              haptics.success();
            } catch (err) {
              haptics.error();
              showToast(parseDjangoError(err), 'error');
            } finally {
              setIsLeaving(false);
            }
          },
        },
      ],
    );
  }

  return (
    <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: 'Settings', ...headerStyle }} />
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
                <Text className="text-foreground font-medium">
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
                trackColor={{ true: theme.accent }}
                // style={{ transform: [{ scale: 0.85 }] }}
              />
            }
          /> */}
        </SegmentedList>

        {currentBoard && (
          <>
            <SectionTitle>Active Board</SectionTitle>
            <SegmentedList>
              <SegmentedRow
                leading={<Text className="text-foreground">Name</Text>}
                trailing={
                  <Text className="text-foreground-secondary">
                    {currentBoard.name}
                  </Text>
                }
              />
              <SegmentedRow
                leading={
                  <Text className="text-foreground">Description</Text>
                }
                trailing={
                  <Text
                    className="text-foreground-secondary max-w-[160px]"
                    numberOfLines={1}
                  >
                    {currentBoard.description ?? 'n/a'}
                  </Text>
                }
              />
              <SegmentedRow
                leading={
                  <Text className="text-foreground">Members</Text>
                }
                trailing={
                  <Text className="text-foreground-secondary">
                    {currentBoard.users.length}
                  </Text>
                }
              />
              <SegmentedRow
                leading={
                  <Text className="text-foreground">Invite Users</Text>
                }
                trailing={<Chevron />}
                onPress={() => router.push('/board-invite' as never)}
              />
            </SegmentedList>

            {boardCount > 1 && (
              <SegmentedList className="mt-3">
                <SegmentedRow onPress={handleLeave} destructive centerContent disabled={isLeaving}>
                  {isLeaving ? (
                    <ActivityIndicator size="small" />
                  ) : (
                    <Text className="text-red-500 font-medium">Leave board</Text>
                  )}
                </SegmentedRow>
              </SegmentedList>
            )}
          </>
        )}
      </ScrollView>
    </BlurTargetView>
  );
}
