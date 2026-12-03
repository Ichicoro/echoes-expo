import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/Button';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { HeaderCloseButton, useNeedsSheetCloseButton } from '@/components/ui/HeaderCloseButton';
import { useHasVerticalBar, VerticalBarHeaderActions } from '@/components/ui/VerticalBarHeaderActions';
import { SectionTitle } from '@/components/ui/SegmentedList';
import { useGenderContext } from '@/hooks/use-gender-context';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/store/auth';
import { useBoardStore } from '@/store/board';
import { useSettingsStore } from '@/store/settings';
import { KeyboardAvoidingView, ScrollView, Text, TextInput, View } from '@/tw';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PLACEHOLDER_CHAR = 'x';

function maskGroups(code: string): string[] {
  const padded = code.padEnd(9, PLACEHOLDER_CHAR);
  return [padded.slice(0, 3), padded.slice(3, 6), padded.slice(6, 9)];
}

export default function JoinBoardScreen() {
  const { t } = useTranslation('board');
  const genderContext = useGenderContext();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const { show: showToast } = useToast();
  const joinBoard = useBoardStore((s) => s.joinBoard);
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);
  const theme = useTheme();
  const { code: deepLinkCode } = useLocalSearchParams<{ code?: string }>();
  const token = useAuthStore((s) => s.token);
  const authInitialized = useAuthStore((s) => s.initialized);

  const [rawInput, setRawInput] = useState(() => (deepLinkCode ?? '').replace(/\D/g, '').slice(0, 9));
  const [isLoading, setIsLoading] = useState(false);
  const [invalidMessage, setInvalidMessage] = useState<string | null>(null);

  // A tapped invite link can cold-start the app before auth has loaded, or
  // while logged out entirely — bounce to login rather than showing the form.
  useEffect(() => {
    if (!authInitialized || token) return;
    showToast(t('join.loginFirst'), 'warning');
    router.replace('/login');
  }, [authInitialized, token, showToast, t]);

  const code = rawInput.replace(/\D/g, '').slice(0, 9);
  const groups = maskGroups(code);
  const isValid = code.length === 9;

  const shakeX = useSharedValue(0);
  const flash = useSharedValue(0);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));
  const flashStyle = useAnimatedStyle(() => ({
    color: interpolateColor(flash.value, [0, 1], [theme.text, '#FF6467']),
  }));

  const messageOpacity = useSharedValue(0);
  const messageStyle = useAnimatedStyle(() => ({
    opacity: messageOpacity.value,
  }));

  useEffect(() => {
    if (!invalidMessage) return;
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    messageOpacity.value = withSequence(
      withTiming(1, { duration: 150 }),
      withDelay(2000, withTiming(0, { duration: 400 }))
    );
    const timeout = setTimeout(() => setInvalidMessage(null), 2550);
    return () => clearTimeout(timeout);
  }, [invalidMessage, messageOpacity]);

  function handleChangeText(text: string) {
    setRawInput(text);
    setInvalidMessage(null);
  }

  const showError = useCallback(
    (message: string) => {
      haptics.error();
      setInvalidMessage(message);
      // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
      shakeX.value = withSequence(
        withTiming(-8, { duration: 60 }),
        withTiming(8, { duration: 60 }),
        withTiming(-6, { duration: 60 }),
        withTiming(6, { duration: 60 }),
        withTiming(0, { duration: 60 })
      );
      // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
      flash.value = withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 400 }));
    },
    [shakeX, flash]
  );

  async function handlePaste() {
    const text = await Clipboard.getStringAsync();
    const digits = text.replace(/\D/g, '').slice(0, 9);
    if (digits.length !== 9) {
      showError(t('join.clipboardInvalid'));
      return;
    }
    handleChangeText(digits);
  }

  const handleSubmit = useCallback(async () => {
    const code = rawInput.replace(/\D/g, '').slice(0, 9);
    if (code.length !== 9) return;
    setIsLoading(true);
    setInvalidMessage(null);
    haptics.medium();
    try {
      const board = await joinBoard(code);
      haptics.success();
      if (board.already_member) {
        showToast(t('join.alreadyMember'), 'warning');
      } else {
        showToast(t('join.joined', { boardName: board.name, context: genderContext }), 'success');
      }
      router.back();
    } catch (err) {
      showError(parseDjangoError(err));
    } finally {
      setIsLoading(false);
    }
  }, [rawInput, joinBoard, showToast, showError, t, genderContext]);

  const needsCloseButton = useNeedsSheetCloseButton();
  const hasVerticalBar = useHasVerticalBar();
  // Same gutter as the other form screens, which also keeps the content clear of a side bar.
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  useEffect(() => {
    navigation.setOptions({
      title: t('join.title'),
      // Undefined on iPhone, where this is a push: the native back button takes over.
      headerLeft: needsCloseButton ? () => <HeaderCloseButton onPress={() => router.back()} /> : undefined,
      // With a vertical bar this is a native item instead (VerticalBarHeaderActions below).
      headerRight: hasVerticalBar ? undefined : () =>
        isLoading ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : (
          <HeaderButton onPress={handleSubmit} disabled={!isValid} tone="emphasized">
            {t('join.submit')}
          </HeaderButton>
        ),
      ...headerStyle,
      ...scrollHeaderOptions,
    });
  }, [navigation, isValid, isLoading, code, headerStyle, scrollHeaderOptions, handleSubmit, t, theme.accent, needsCloseButton, hasVerticalBar]);

  if (!authInitialized || !token) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  return (
    <View className="flex-1">
      {hasVerticalBar && (
        <VerticalBarHeaderActions
          submit={{ label: t('join.submit'), onPress: handleSubmit, disabled: !isValid, loading: isLoading }}
        />
      )}
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <FrostedHeaderFrame scrollOffset={scrollOffset}>
        <ScrollView
          ref={scrollRef}
          onLayout={onTabletLayout}
          className="flex-1 bg-background"
          contentContainerStyle={{
            padding: 16,
            paddingTop: contentInsetTop + 16,
            paddingBottom: insets.bottom + 32,
            ...tabletContentStyle,
          }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <SectionTitle first>{t('join.codeLabel')}</SectionTitle>
          <View className="items-center py-6 bg-background-element rounded-[20px] mb-3">
            <Animated.View style={[{ position: 'relative' }, shakeStyle]}>
              <Animated.Text
                pointerEvents="none"
                style={[
                  {
                    fontSize: 36,
                    lineHeight: 40,
                    letterSpacing: 6,
                    fontFamily: 'Basteleur-Bold',
                    textAlign: 'center',
                  },
                  flashStyle,
                ]}
              >
                {groups.map((group, gi) => (
                  <Text key={gi} className="font-basteleur-bold will-change-variable">
                    {gi > 0 && (
                      <Text className="font-basteleur-bold will-change-variable text-foreground-secondary">
                        –
                      </Text>
                    )}
                    {group.split('').map((ch, ci) =>
                      ch === PLACEHOLDER_CHAR ? (
                        <Text
                          key={ci}
                          className="font-basteleur-bold will-change-variable text-foreground-secondary opacity-40"
                        >
                          {ch}
                        </Text>
                      ) : (
                        <Text key={ci} className="font-basteleur-bold will-change-variable">
                          {ch}
                        </Text>
                      )
                    )}
                  </Text>
                ))}
              </Animated.Text>
              <TextInput
                className="absolute inset-0 w-full h-full text-4xl tracking-[6px] font-basteleur-bold will-change-variable text-center"
                style={{ color: 'transparent', opacity: 0 }}
                value={code}
                onChangeText={handleChangeText}
                selectionColor="transparent"
                caretHidden
                keyboardType="number-pad"
                autoFocus
                onSubmitEditing={handleSubmit}
              />
            </Animated.View>
            <Text className="text-xs text-foreground-secondary mt-2 text-center px-6">
              {t('join.hint')}
            </Text>
            </View>
            <Button variant="light" onPress={handlePaste}>
              {t('join.paste')}
            </Button>
            {invalidMessage && (
              <Animated.Text
                style={[
                  {
                    color: '#FF6467',
                    fontSize: 16,
                    fontWeight: Platform.OS === 'ios' ? '600' : '500',
                    letterSpacing: useSystemFont ? undefined : 0.5,
                    textAlign: 'center',
                    marginTop: 4,
                    fontFamily: useSystemFont ? undefined : 'Google Sans Flex Rounded',
                  },
                  messageStyle,
                ]}
              >
                {invalidMessage}
              </Animated.Text>
            )}
        </ScrollView>
        </FrostedHeaderFrame>
      </KeyboardAvoidingView>
    </View>
  );
}
