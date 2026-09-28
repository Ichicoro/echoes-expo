import { useTheme } from '@/hooks/use-theme';
import { apiClient } from '@/lib/api';
import { Pressable, Text, View } from '@/tw';
import type { User } from '@/types';
import { userName } from '@/types';
import { Image } from 'expo-image';

interface UserAvatarProps {
  user: User | null | undefined;
  size?: number;
  onPress?: () => void;
}

function resolveImageUri(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${apiClient.defaults.baseURL}${path}`;
}

export function UserAvatar({ user, size = 36, onPress }: UserAvatarProps) {
  const initials = user ? userName(user)[0]?.toUpperCase() ?? '?' : '?';
  const hasImage = Boolean(user?.profile_picture);
  const theme = useTheme();

  const avatar = (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.accent }}
      className="items-center justify-center overflow-hidden"
    >
      {hasImage ? (
        <Image
          source={{ uri: resolveImageUri(user!.profile_picture!) }}
          style={{ width: size, height: size }}
          contentFit="cover"
        />
      ) : (
        <Text
          style={{ fontSize: size * 0.45, fontWeight: '600', color: theme.onAccent }}
        >
          {initials}
        </Text>
      )}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        {avatar}
      </Pressable>
    );
  }
  return avatar;
}
