import { Chevron } from '@/components/ui/SegmentedList';
import { APP_NAME, DEFAULT_BASE_URL } from '@/constants/app';
import { parseDjangoError } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput } from '@/tw';
import { Animated } from '@/tw/animated';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import {
  LinearTransition,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Mode = 'signup' | 'login';

const FADE_DURATION = 180;

// iOS TextInput sizes itself from py-3.5 + font metrics and already matches the intended look.
// Android computes height from its own font metrics (plus default font padding), which renders
// shorter/tighter for the same className — so give Android alone a fixed height/padding via an
// inline style (bypassing the className→stylesheet pipeline, which is cached and can lag behind
// newly-introduced utility classes) and drop its extra font padding to match iOS.
const FIELD_CLASS = 'bg-background-element text-foreground rounded-xl px-4 py-3.5';
const fieldProps =
  Platform.OS === 'android'
    ? {
        placeholderTextColor: '#999',
        textAlignVertical: 'center' as const,
        includeFontPadding: true,
        style: { height: 40, paddingHorizontal: 20, paddingVertical: 10 },
      }
    : { placeholderTextColor: '#999' };

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const login = useAuthStore((s) => s.login);
  const signup = useAuthStore((s) => s.signup);

  const [mode, setMode] = useState<Mode>('signup');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showServerUrl, setShowServerUrl] = useState(false);

  const opacity = useSharedValue(1);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const chevronRotation = useSharedValue(0);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRotation.value}deg` }],
  }));

  function toggleServerUrl() {
    const next = !showServerUrl;
    setShowServerUrl(next);
    chevronRotation.value = withTiming(next ? 90 : 0, { duration: FADE_DURATION });
  }

  function handlePrivacyPolicy() {
    const resolvedBaseUrl = (baseUrl.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
    openBrowserAsync(`${resolvedBaseUrl}/privacy`);
  }

  function switchMode(next: Mode) {
    setError(null);
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    opacity.value = withTiming(0, { duration: FADE_DURATION }, (finished) => {
      if (!finished) return;
      runOnJS(setMode)(next);
      opacity.value = withTiming(1, { duration: FADE_DURATION });
    });
  }

  const isSignup = mode === 'signup';
  const canSubmit =
    username.trim() && password.trim() && (!isSignup || email.trim()) && !isLoading;

  async function handleSubmit() {
    if (!canSubmit) return;
    setIsLoading(true);
    setError(null);
    try {
      if (isSignup) {
        await signup(username.trim(), email.trim(), password, baseUrl.trim() || undefined);
      } else {
        await login(username.trim(), password, baseUrl.trim() || undefined);
      }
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
      behavior="padding"
      // behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: 24,
          paddingBottom: insets.bottom + 24,
          paddingTop: insets.top + 24
        }}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
      >
        <Animated.View layout={LinearTransition.duration(FADE_DURATION)}>
          <Text className="text-4xl font-basteleur-bold text-foreground text-center mb-2">
            {APP_NAME}
          </Text>
          <Text className="text-foreground-secondary text-center mb-10">
            Shared expenses, simplified.
          </Text>
        </Animated.View>

        <Animated.View
          style={fadeStyle}
          layout={LinearTransition.duration(FADE_DURATION)}
          className="gap-3"
        >
          <TextInput
            className={FIELD_CLASS}
            {...fieldProps}
            placeholder="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />
          {isSignup && (
            <TextInput
              className={FIELD_CLASS}
              {...fieldProps}
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
            />
          )}
          <TextInput
            className={FIELD_CLASS}
            {...fieldProps}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            returnKeyType={showServerUrl ? 'next' : 'go'}
            onSubmitEditing={showServerUrl ? undefined : handleSubmit}
          />

          <Pressable
            onPress={toggleServerUrl}
            className="flex-row items-center justify-between rounded-xl"
          >
            <Text className="text-foreground-secondary">Self-hosted server?</Text>
            <Animated.View style={chevronStyle}>
              <Chevron />
            </Animated.View>
          </Pressable>

          {showServerUrl && (
            <TextInput
              className={FIELD_CLASS}
              {...fieldProps}
              placeholder={`Server URL`}
              value={baseUrl}
              onChangeText={setBaseUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={handleSubmit}
            />
          )}
        </Animated.View>

        <Animated.View layout={LinearTransition.duration(FADE_DURATION)}>
          {error && (
            <Text className="text-red-500 text-sm text-center mt-3">{error}</Text>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={!canSubmit}
            className={`mt-6 rounded-xl py-4 items-center justify-center ${
              !canSubmit ? 'bg-accent-400' : 'bg-accent-500 active:bg-accent-600'
            }`}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-white font-semibold">
                {isSignup ? 'Sign Up' : 'Sign In'}
              </Text>
            )}
          </Pressable>

          <Animated.View style={fadeStyle} className="flex-row justify-center mt-6">
            <Text className="text-foreground-secondary">
              {isSignup ? 'Already have an account? ' : "Don't have an account? "}
            </Text>
            <Pressable onPress={() => switchMode(isSignup ? 'login' : 'signup')}>
              <Text className="text-accent-500 font-semibold">
                {isSignup ? 'Login' : 'Sign up'}
              </Text>
            </Pressable>
          </Animated.View>

          <Pressable onPress={handlePrivacyPolicy} className="items-center mt-6">
            <Text className="text-foreground-secondary text-xs underline">Privacy Policy</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
