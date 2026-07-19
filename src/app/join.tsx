import { useToast } from '@/components/Toast';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { View } from '@/tw';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert } from 'react-native';

export default function JoinDeepLinkScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { show: showToast } = useToast();
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const joinBoard = useBoardStore((s) => s.joinBoard);
  const handled = useRef(false);

  useEffect(() => {
    if (!initialized || handled.current) return;
    handled.current = true;

    if (!token) {
      showToast('Log in first to use an invite link.', 'warning');
      router.replace('/login');
      return;
    }

    const trimmed = (code ?? '').replace(/\D/g, '');
    if (trimmed.length !== 9) {
      showToast('That invite link looks invalid.', 'error');
      router.replace('/(tabs)/(expenses)');
      return;
    }

    Alert.alert(
      'Join board?',
      `Join the board for invite code ${trimmed}?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => router.replace('/(tabs)/(expenses)'),
        },
        {
          text: 'Join',
          onPress: async () => {
            haptics.medium();
            try {
              const board = await joinBoard(trimmed);
              haptics.success();
              showToast(`Joined "${board.name}"!`, 'success');
            } catch (err) {
              haptics.error();
              showToast(parseDjangoError(err), 'error');
            } finally {
              router.replace('/(tabs)/(expenses)');
            }
          },
        },
      ],
      { cancelable: false },
    );
  }, [initialized, token, code]);

  return (
    <View className="flex-1 items-center justify-center bg-background">
      <ActivityIndicator size="large" />
    </View>
  );
}
