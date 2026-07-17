import { Redirect } from 'expo-router';
import { ActivityIndicator } from 'react-native';
import { useAuthStore } from '@/store/auth';
import { View } from '@/tw';

export default function Index() {
  const token = useAuthStore((s) => s.token);
  const initialized = useAuthStore((s) => s.initialized);

  if (!initialized) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Redirect href={token ? '/(tabs)/(expenses)' : '/login'} />;
}
