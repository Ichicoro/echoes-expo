import { Redirect } from 'expo-router';
import { ActivityIndicator } from 'react-native';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/auth';
import { View } from '@/tw';

export default function Index() {
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);
  const theme = useTheme();

  if (!initialized) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  return <Redirect href={token ? '/(main)' : '/login'} />;
}
