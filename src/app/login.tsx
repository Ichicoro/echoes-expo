import { Chevron } from '@/components/ui/SegmentedList';
import { APP_NAME, DEFAULT_BASE_URL } from '@/constants/app';
import { useTheme } from '@/hooks/use-theme';
import { api, parseDjangoError } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from '@/tw';
import { Animated } from '@/tw/animated';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { openBrowserAsync } from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable as RNPressable } from 'react-native';
import {
  LinearTransition,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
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
  const { t } = useTranslation('auth');
  const insets = useSafeAreaInsets();
  const login = useAuthStore((s) => s.login);
  const signup = useAuthStore((s) => s.signup);
  const theme = useTheme();

  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showServerUrl, setShowServerUrl] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Result of the most recently completed username/email availability
  // check, keyed by the text it was run against.
  const [usernameCheck, setUsernameCheck] = useState<{ text: string; taken: boolean } | null>(
    null
  );
  const [emailCheck, setEmailCheck] = useState<{ text: string; taken: boolean } | null>(null);

  const opacity = useSharedValue(1);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const chevronRotation = useSharedValue(0);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRotation.value}deg` }],
  }));

  const shakeX = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  function shakeSubmitButton() {
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    shakeX.value = withSequence(
      withTiming(-10, { duration: 22 }),
      withTiming(10, { duration: 44 }),
      withTiming(-8, { duration: 44 }),
      withTiming(8, { duration: 44 }),
      withTiming(0, { duration: 22 })
    );
  }

  function toggleServerUrl() {
    const next = !showServerUrl;
    setShowServerUrl(next);
    chevronRotation.value = withTiming(next ? 90 : 0, { duration: FADE_DURATION });
  }

  function handlePrivacyPolicy() {
    const resolvedBaseUrl = (baseUrl.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
    openBrowserAsync(`${resolvedBaseUrl}/privacy`);
  }

  function handleForgotPassword() {
    const resolvedBaseUrl = (baseUrl.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
    openBrowserAsync(`${resolvedBaseUrl}/reset-password`);
  }

  function switchMode(next: Mode) {
    setError(null);
    setName('');
    setConfirmPassword('');
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    opacity.value = withTiming(0, { duration: FADE_DURATION }, (finished) => {
      if (!finished) return;
      runOnJS(setMode)(next);
      opacity.value = withTiming(1, { duration: FADE_DURATION });
    });
  }

  const isSignup = mode === 'signup';
  const trimmedUsername = username.trim();
  const passwordsMatch = !isSignup || password === confirmPassword;
  const isCheckingUsername =
    isSignup && !!trimmedUsername && usernameCheck?.text !== trimmedUsername;
  const usernameTaken =
    isSignup && usernameCheck?.text === trimmedUsername && usernameCheck.taken;
  const trimmedEmail = email.trim();
  const isValidEmailFormat = /\S+@\S+\.\S+/.test(trimmedEmail);
  const isCheckingEmail =
    isSignup && isValidEmailFormat && emailCheck?.text !== trimmedEmail;
  const emailTaken = isSignup && emailCheck?.text === trimmedEmail && emailCheck.taken;
  const canSubmit =
    trimmedUsername &&
    password.trim() &&
    (!isSignup || (trimmedEmail && confirmPassword.trim())) &&
    passwordsMatch &&
    !isCheckingUsername &&
    !usernameTaken &&
    !isCheckingEmail &&
    !emailTaken &&
    !isLoading;

  useEffect(() => {
    if (!isSignup || !trimmedUsername) return;
    const handle = setTimeout(async () => {
      try {
        const res = await api.users.checkUsername(trimmedUsername);
        setUsernameCheck({ text: trimmedUsername, taken: !res.data.available });
      } catch {
        setUsernameCheck(null);
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [isSignup, trimmedUsername]);

  useEffect(() => {
    if (!isSignup || !isValidEmailFormat) return;
    const handle = setTimeout(async () => {
      try {
        const res = await api.users.checkEmail(trimmedEmail);
        setEmailCheck({ text: trimmedEmail, taken: !res.data.available });
      } catch {
        setEmailCheck(null);
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [isSignup, trimmedEmail, isValidEmailFormat]);

  async function handleSubmit() {
    if (!canSubmit) {
      if (!isLoading) shakeSubmitButton();
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      if (isSignup) {
        await signup(
          username.trim(),
          email.trim(),
          password,
          name.trim() || undefined,
          baseUrl.trim() || undefined
        );
      } else {
        await login(username.trim(), password, baseUrl.trim() || undefined);
      }
      router.replace('/(main)' as never);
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
            {t('tagline')}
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
            placeholder={t('usernamePlaceholder')}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />
          {isSignup && usernameTaken && (
            <Text className="text-red-500 text-sm">{t('usernameTaken')}</Text>
          )}
          {isSignup && (
            <TextInput
              className={FIELD_CLASS}
              {...fieldProps}
              placeholder={t('namePlaceholder')}
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              returnKeyType="next"
            />
          )}
          {isSignup && (
            <TextInput
              className={FIELD_CLASS}
              {...fieldProps}
              placeholder={t('emailPlaceholder')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
            />
          )}
          {isSignup && emailTaken && (
            <Text className="text-red-500 text-sm">{t('emailTaken')}</Text>
          )}
          <View>
            <TextInput
              className={`${FIELD_CLASS} pr-11`}
              {...fieldProps}
              placeholder={t('passwordPlaceholder')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              returnKeyType={isSignup || showServerUrl ? 'next' : 'go'}
              onSubmitEditing={isSignup || showServerUrl ? undefined : handleSubmit}
            />
            <Pressable
              onPress={() => setShowPassword((v) => !v)}
              hitSlop={8}
              className="absolute right-0 top-0 bottom-0 items-center justify-center px-3.5"
            >
              <SymbolView
                name={{ ios: showPassword ? 'eye.slash' : 'eye', android: 'visibility' }}
                size={18}
                tintColor="#999"
                style={{ opacity: 0.7 }}
              />
            </Pressable>
          </View>

          {isSignup && (
            <View>
              <TextInput
                className={`${FIELD_CLASS} pr-11`}
                {...fieldProps}
                placeholder={t('confirmPasswordPlaceholder')}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                returnKeyType={showServerUrl ? 'next' : 'go'}
                onSubmitEditing={showServerUrl ? undefined : handleSubmit}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={8}
                className="absolute right-0 top-0 bottom-0 items-center justify-center px-3.5"
              >
                <SymbolView
                  name={{ ios: showPassword ? 'eye.slash' : 'eye', android: 'visibility' }}
                  size={18}
                  tintColor="#999"
                  style={{ opacity: 0.7 }}
                />
              </Pressable>
            </View>
          )}

          {isSignup && confirmPassword.trim().length > 0 && !passwordsMatch && (
            <Text className="text-red-500 text-sm">{t('passwordsDontMatch')}</Text>
          )}

          <Pressable
            onPress={toggleServerUrl}
            className="flex-row items-center justify-between rounded-xl mt-1"
          >
            <Text className="text-foreground-secondary">{t('selfHosted')}</Text>
            <Animated.View style={chevronStyle}>
              <Chevron />
            </Animated.View>
          </Pressable>

          {showServerUrl && (
            <TextInput
              className={FIELD_CLASS}
              {...fieldProps}
              placeholder={t('serverUrlPlaceholder')}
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

          <Animated.View style={shakeStyle}>
            <RNPressable
              onPress={handleSubmit}
              style={({ pressed }) => ({
                backgroundColor: pressed ? theme.accentDark : theme.accent,
                marginTop: 12,
                borderRadius: 12,
                paddingVertical: 16,
                alignItems: 'center',
                justifyContent: 'center',
              })}
            >
              {/* The label stays mounted (just hidden) while loading so the button keeps
                  its text-derived height on both platforms — swapping it out for the
                  spinner resizes the button and makes the parent layout transition jump. */}
              <Text
                className="text-white font-semibold"
                style={{ opacity: isLoading ? 0 : 1 }}
              >
                {isSignup ? t('signUp') : t('signIn')}
              </Text>
              {isLoading && (
                <View className="absolute inset-0 items-center justify-center">
                  <ActivityIndicator color="#fff" />
                </View>
              )}
            </RNPressable>
          </Animated.View>

          <Animated.View style={fadeStyle} className="flex-row justify-center mt-6 gap-1">
            <Text className="text-foreground-secondary">
              {isSignup ? t('haveAccount') : t('noAccount')}
            </Text>
            <Pressable onPress={() => switchMode(isSignup ? 'login' : 'signup')}>
              <Text className="font-semibold" style={{ color: theme.accent }}>
                {isSignup ? t('loginLink') : t('signupLink')}
              </Text>
            </Pressable>
          </Animated.View>
          <Animated.View style={fadeStyle}>
            {!isSignup && (
              <View className="flex-row justify-center mt-3 gap-1">
                <Text className="text-foreground-secondary">{t('lostPassword')}</Text>
                <Pressable onPress={handleForgotPassword}>
                  <Text className="font-semibold" style={{ color: theme.accent }}>
                    {t('resetIt')}
                  </Text>
                </Pressable>
              </View>
            )}
          </Animated.View>

          <Pressable onPress={handlePrivacyPolicy} className="items-center mt-6">
            <Text className="text-foreground-secondary text-xs underline">{t('privacyPolicy')}</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
