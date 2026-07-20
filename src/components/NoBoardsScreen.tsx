import { APP_NAME } from '@/constants/app';
import { useAuthStore } from '@/store/auth';
import { Pressable, Text, View } from '@/tw';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function NoBoardsScreen() {
  const insets = useSafeAreaInsets();
  const logout = useAuthStore((s) => s.logout);

  return (
    <View
      className="flex-1 bg-background items-center justify-center px-6"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <Text className="text-2xl font-basteleur-bold text-foreground text-center mb-2">
        Welcome to {APP_NAME}
      </Text>
      <Text className="text-foreground-secondary text-center mb-10">
        Create a board to start tracking expenses, or join one with an invite code.
      </Text>

      <View className="w-full gap-3">
        <Pressable
          onPress={() => router.push('/create-board')}
          className="rounded-xl py-4 items-center justify-center bg-accent-500 active:bg-accent-600"
        >
          <Text className="text-white font-semibold">Create a board</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/join-board')}
          className="rounded-xl py-4 items-center justify-center bg-background-element active:opacity-80"
        >
          <Text className="text-foreground font-semibold">Join with a code</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => logout()} className="mt-8">
        <Text className="text-foreground-secondary">Log out</Text>
      </Pressable>
    </View>
  );
}
