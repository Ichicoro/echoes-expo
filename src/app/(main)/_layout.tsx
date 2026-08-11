import { BoardPicker } from '@/components/BoardPicker';
import { NoBoardsScreen } from '@/components/NoBoardsScreen';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { useBoardPickerStore } from '@/store/boardPicker';
import { Pressable, Text, View } from '@/tw';
import { Redirect, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

export default function MainLayout() {
  const { t } = useTranslation('common');
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const logout = useAuthStore((s) => s.logout);
  const boards = useBoardStore((s) => s.boards);
  const boardsError = useBoardStore((s) => s.boardsError);
  const fetchData = useBoardStore((s) => s.fetchData);
  const boardPickerVisible = useBoardPickerStore((s) => s.visible);
  const closeBoardPicker = useBoardPickerStore((s) => s.close);

  const [checkedBoards, setCheckedBoards] = useState(false);

  const load = useCallback((opts?: { force?: boolean }) => {
    fetchData(opts).catch(() => {}).finally(() => setCheckedBoards(true));
  }, [fetchData]);

  useEffect(() => {
    if (!token) return;
    load();
  }, [token, load]);

  if (!initialized) return null;
  if (!token) return <Redirect href="/login" />;

  if (!checkedBoards) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  // A failed fetch must not be treated as "user has no boards" — that would
  // silently hide boards the user actually belongs to (e.g. on a network blip).
  if (boardsError && boards.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-6 gap-3">
        <Text className="text-foreground text-center mb-4">
          {t('boardsLoadFailed', { error: boardsError })}
        </Text>
        <Pressable
          onPress={() => {
            setCheckedBoards(false);
            load({ force: true });
          }}
          className="rounded-xl py-3 px-6 bg-background-element active:opacity-80"
        >
          <Text className="text-foreground font-semibold">{t('retry')}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            logout();
          }}
          className="rounded-xl py-3 px-6 bg-red-600 active:opacity-80"
        >
          <Text className="text-foreground font-semibold">{t('logout')}</Text>
        </Pressable>
      </View>
    );
  }

  if (boards.length === 0) {
    return <NoBoardsScreen />;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerTransparent: true,
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          headerBackVisible: true,
        }}
      >
        {/* Expenses is the app — everything else covers it. */}
        <Stack.Screen name="index" />
        {/* Groups, not screens: each keeps its own nested Stack so pushes
            (settings → acknowledgements → detail) stay inside the modal.
            headerShown is off here because that inner Stack draws the header. */}
        <Stack.Screen
          name="(statistics)"
          options={{ presentation: 'fullScreenModal', headerShown: false }}
        />
        <Stack.Screen
          name="(settings)"
          options={{ presentation: 'fullScreenModal', headerShown: false, headerBackButtonDisplayMode: 'minimal', headerBackVisible: true }}
        />
      </Stack>

      <BoardPicker visible={boardPickerVisible} onClose={closeBoardPicker} />
    </>
  );
}
