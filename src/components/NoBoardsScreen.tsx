import { APP_NAME } from '@/constants/app';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { Pressable, Text, View } from '@/tw';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable as RNPressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function NoBoardsScreen() {
  const { t } = useTranslation('board');
  const insets = useSafeAreaInsets();
  const logout = useAuthStore((s) => s.logout);
  const theme = useTheme();

  return (
    <View
      className="flex-1 bg-background items-center justify-center px-6"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <Text className="text-2xl font-basteleur-bold text-foreground text-center mb-2">
        {t('empty.welcome', { appName: APP_NAME })}
      </Text>
      <Text className="text-foreground-secondary text-center mb-10">
        {t('empty.body')}
      </Text>

      <View className="w-full gap-3">
        <RNPressable
          onPress={() => router.push('/create-board')}
          style={({ pressed }) => ({
            borderRadius: 12,
            paddingVertical: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? theme.accentPressed : theme.accent,
          })}
        >
          <Text className="font-semibold" style={{ color: theme.onAccent }}>
            {t('empty.create')}
          </Text>
        </RNPressable>
        <Pressable
          onPress={() => router.push('/join')}
          className="rounded-xl py-4 items-center justify-center bg-background-element active:opacity-80"
        >
          <Text className="text-foreground font-semibold">{t('empty.join')}</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => logout()} className="mt-8">
        <Text className="text-foreground-secondary">{t('common:logout')}</Text>
      </Pressable>
    </View>
  );
}
