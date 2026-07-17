import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_NAME, DEFAULT_BASE_URL } from '@/constants/app';
import { parseDjangoError } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { KeyboardAvoidingView, Pressable, Text, TextInput, View } from '@/tw';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const login = useAuthStore((s) => s.login);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    if (!username.trim() || !password.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      await login(username.trim(), password, baseUrl.trim() || undefined);
      router.replace('/(tabs)/(expenses)' as never);
    } catch (err) {
      setError(parseDjangoError(err));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: 24,
          paddingBottom: insets.bottom + 32,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text className="text-4xl font-bold text-foreground text-center mb-2">
          {APP_NAME}
        </Text>
        <Text className="text-base text-zinc-500 dark:text-zinc-400 text-center mb-10">
          Shared expenses, simplified.
        </Text>

        <View className="gap-3">
          <TextInput
            className="bg-background-element text-foreground rounded-xl px-4 py-3.5 text-base"
            placeholder="Username"
            placeholderTextColor="#999"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />
          <TextInput
            className="bg-background-element text-foreground rounded-xl px-4 py-3.5 text-base"
            placeholder="Password"
            placeholderTextColor="#999"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            returnKeyType="next"
          />
          <TextInput
            className="bg-background-element text-foreground rounded-xl px-4 py-3.5 text-base"
            placeholder={`Server URL (default: ${DEFAULT_BASE_URL})`}
            placeholderTextColor="#999"
            value={baseUrl}
            onChangeText={setBaseUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            onSubmitEditing={handleLogin}
          />
        </View>

        {error && (
          <Text className="text-red-500 text-sm text-center mt-3">{error}</Text>
        )}

        <Pressable
          onPress={handleLogin}
          disabled={isLoading || !username.trim() || !password.trim()}
          className={`mt-6 rounded-xl py-4 items-center justify-center ${
            isLoading || !username.trim() || !password.trim()
              ? 'bg-accent-400'
              : 'bg-accent-500 active:bg-accent-600'
          }`}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-white text-base font-semibold">Sign In</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
