import { Chevron, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { APP_NAME, DEFAULT_BASE_URL } from '@/constants/app';
import { useIsTablet, useTabletContentStyle } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { api, parseDjangoError } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from '@/tw';
import { Animated } from '@/tw/animated';
import { router } from 'expo-router';
import { SymbolView } from '@/components/ui/SymbolView';
import { openBrowserAsync } from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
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
//
// Only the vertical metrics are Android's to set: the horizontal inset is the row's (SegmentedRow
// pads itself with px-4), so this zeroes its own rather than leaving it unset — an Android
// TextInput carries a default horizontal padding of its own that would otherwise come back.
const ANDROID_FIELD_STYLE = { height: 40, paddingHorizontal: 0, paddingVertical: 10 };

const platformFieldProps =
  Platform.OS === 'android'
    ? {
        textAlignVertical: 'center' as const,
        includeFontPadding: true,
        style: ANDROID_FIELD_STYLE,
      }
    : {};

// Room for the widgets that sit on top of a field (the password eye, the availability
// spinner). This has to ride on the inline `style` rather than a `pr-*` className:
// Android's field props above already set paddingHorizontal inline, and the inline
// style wins over className-derived styles — a class would silently do nothing there.
const OVERLAY_GUTTER = 44;

// Placeholders and the widgets overlaid on a field sit back from the typed value. `#999` used to
// do that by being a mid grey in both themes; `textSecondary` is a real theme color and lands
// heavier — notably in light mode, where it is much darker than `#999` was — so it is muted with
// an alpha suffix instead. RN color strings take `#RRGGBBAA`, and `textSecondary` is always a
// 6-digit hex (it is one of the few surfaces the accent tint never touches), so this concatenates
// safely. `b3` is 0.7 — the opacity the reveal icon already carried in its own style.
const MUTED_SUFFIX = 'b3';

/**
 * Shared props for this screen's fields. A hook rather than a module constant because the
 * placeholder color is a runtime theme value — and the text color has to come from a class:
 * `style` is already spoken for on Android (see above), where an inline color would be the one
 * that wins but only half the platforms would get it. Without either, the typed value falls back
 * to RN's platform default — black on iOS — on a near-black card.
 */
function useFieldProps() {
  const theme = useTheme();

  return useMemo(() => {
    const fieldProps = {
      ...platformFieldProps,
      className: 'text-foreground',
      placeholderTextColor: `${theme.textSecondary}${MUTED_SUFFIX}`,
    };
    return {
      fieldProps,
      overlaidFieldProps: {
        ...fieldProps,
        style: {
          ...(Platform.OS === 'android' ? ANDROID_FIELD_STYLE : null),
          paddingRight: OVERLAY_GUTTER,
        },
      },
    };
  }, [theme.textSecondary]);
}

/** Reveal toggle overlaid on a password field. Android's Material symbols are named
 *  per state, so the icon has to swap there too or the toggle looks inert. */
function PasswordEye({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={8}
      accessibilityRole="button"
      className="absolute right-0 top-0 bottom-0 w-11 items-center justify-center"
    >
      <SymbolView
        name={{
          ios: shown ? 'eye.slash' : 'eye',
          android: shown ? 'visibility_off' : 'visibility',
        }}
        size={18}
        tintColor={`${theme.textSecondary}${MUTED_SUFFIX}`}
      />
    </Pressable>
  );
}

/** Spinner shown inside a field while its availability check is in flight. */
function FieldSpinner() {
  const theme = useTheme();
  return (
    <View className="absolute right-0 top-0 bottom-0 w-11 items-center justify-center">
      <ActivityIndicator size="small" color={`${theme.textSecondary}${MUTED_SUFFIX}`} />
    </View>
  );
}

export default function LoginScreen() {
  const { t } = useTranslation('auth');
  const insets = useSafeAreaInsets();
  const login = useAuthStore((s) => s.login);
  const signup = useAuthStore((s) => s.signup);
  const theme = useTheme();
  const { fieldProps, overlaidFieldProps } = useFieldProps();
  const isTablet = useIsTablet();
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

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

  const resolvedBaseUrl = (baseUrl.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');

  function handlePrivacyPolicy() {
    openBrowserAsync(`${resolvedBaseUrl}/privacy`);
  }

  function handleForgotPassword() {
    openBrowserAsync(`${resolvedBaseUrl}/reset-password`);
  }

  // Clearing the signup-only fields has to wait for the fade-out: doing it up front
  // blanks them while they are still at full opacity, which reads as a glitch.
  function applyMode(next: Mode) {
    setMode(next);
    setName('');
    setConfirmPassword('');
  }

  function switchMode(next: Mode) {
    setError(null);
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    opacity.value = withTiming(0, { duration: FADE_DURATION }, (finished) => {
      if (!finished) return;
      runOnJS(applyMode)(next);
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
        const res = await api.users.checkUsername(trimmedUsername, resolvedBaseUrl);
        setUsernameCheck({ text: trimmedUsername, taken: !res.data.available });
      } catch {
        // The check is an early warning, not a gate. If it can't reach the server
        // (offline, or a self-hosted URL that isn't up yet) record it as "not taken"
        // so submission stays possible and the register call gets the final word —
        // leaving it unresolved would disable the button with nothing explaining why.
        setUsernameCheck({ text: trimmedUsername, taken: false });
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [isSignup, trimmedUsername, resolvedBaseUrl]);

  useEffect(() => {
    if (!isSignup || !isValidEmailFormat) return;
    const handle = setTimeout(async () => {
      try {
        const res = await api.users.checkEmail(trimmedEmail, resolvedBaseUrl);
        setEmailCheck({ text: trimmedEmail, taken: !res.data.available });
      } catch {
        setEmailCheck({ text: trimmedEmail, taken: false });
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [isSignup, trimmedEmail, isValidEmailFormat, resolvedBaseUrl]);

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
      // Android already resizes the window for the keyboard (adjustResize); padding on
      // top of that shrinks the form twice over.
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        onLayout={onTabletLayout}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: 24,
          paddingBottom: insets.bottom + 24,
          paddingTop: insets.top + 24,
          // Only the tablet half of the hook applies here: its phone default is a
          // 16 gutter, and this screen deliberately sits at 24.
          ...(isTablet ? tabletContentStyle : null)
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
          <SegmentedList>
            <SegmentedRow>
              <View className="w-full">
                <TextInput
                  {...(isSignup ? overlaidFieldProps : fieldProps)}
                  placeholder={t('usernamePlaceholder')}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                />
                {isCheckingUsername && <FieldSpinner />}
              </View>
            </SegmentedRow>
          </SegmentedList>
          {isSignup && usernameTaken && (
            <Text className="text-red-500 text-sm -mt-1 text-center">{t('usernameTaken')}</Text>
          )}
          {isSignup && (
            <SegmentedList>
              <SegmentedRow>
                <TextInput
                  {...fieldProps}
                  placeholder={t('namePlaceholder')}
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </SegmentedRow>
            </SegmentedList>
          )}
          {isSignup && (
            <SegmentedList>
              <SegmentedRow>
                <View className="w-full">
                  <TextInput
                    {...overlaidFieldProps}
                    placeholder={t('emailPlaceholder')}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="next"
                  />
                  {isCheckingEmail && <FieldSpinner />}
                </View>
              </SegmentedRow>
            </SegmentedList>
          )}
          {isSignup && emailTaken && (
            <Text className="text-red-500 text-sm text-center -mt-2">{t('emailTaken')}</Text>
          )}
          <SegmentedList>
            <SegmentedRow>
              <View className="w-full">
                <TextInput
                  {...overlaidFieldProps}
                  placeholder={t('passwordPlaceholder')}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  returnKeyType={isSignup || showServerUrl ? 'next' : 'go'}
                  onSubmitEditing={isSignup || showServerUrl ? undefined : handleSubmit}
                />
                <PasswordEye shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />
              </View>
            </SegmentedRow>

          {isSignup && <SegmentedRow>
            <View className="w-full">
              <TextInput
                {...overlaidFieldProps}
                placeholder={t('confirmPasswordPlaceholder')}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                returnKeyType={showServerUrl ? 'next' : 'go'}
                onSubmitEditing={showServerUrl ? undefined : handleSubmit}
              />
              <PasswordEye shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />
            </View>
          </SegmentedRow>}
          </SegmentedList>

          {isSignup && confirmPassword.trim().length > 0 && !passwordsMatch && (
            <Text className="text-red-500 text-sm text-center -mt-2">{t('passwordsDontMatch')}</Text>)}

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
            <SegmentedList>
              <SegmentedRow>
                <TextInput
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
              </SegmentedRow>
            </SegmentedList>
          )}
        </Animated.View>

        <Animated.View layout={LinearTransition.duration(FADE_DURATION)}>
          {error && (
            <Text className="text-red-500 text-sm text-center mt-3">{error}</Text>
          )}

          <Animated.View style={[fadeStyle, shakeStyle]}>
            <RNPressable
              onPress={handleSubmit}
              style={({ pressed }) => ({
                backgroundColor: pressed ? theme.accentPressed : theme.accent,
                marginTop: 12,
                borderRadius: 20,
                paddingVertical: 16,
                alignItems: 'center',
                justifyContent: 'center',
              })}
            >
              {/* The label stays mounted (just hidden) while loading so the button keeps
                  its text-derived height on both platforms — swapping it out for the
                  spinner resizes the button and makes the parent layout transition jump. */}
              <Text
                className="font-semibold"
                style={{ color: theme.onAccent, opacity: isLoading ? 0 : 1 }}
              >
                {isSignup ? t('signUp') : t('signIn')}
              </Text>
              {isLoading && (
                <View className="absolute inset-0 items-center justify-center">
                  <ActivityIndicator color={theme.onAccent} />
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
