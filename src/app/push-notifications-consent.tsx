import { Button } from '@/components/ui/Button';
import { APP_NAME } from '@/constants/app';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { registerForPushNotifications } from '@/lib/push-notifications';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ScrollView, Text, View } from '@/tw';
import { router, useNavigation } from 'expo-router';
import { SymbolView } from '@/components/ui/SymbolView';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';

export default function PushNotificationsConsentScreen() {
  const { t } = useTranslation('consent');
  const navigation = useNavigation();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const theme = useTheme();
  const markPushNotificationsPromptSeen = useSettingsStore((s) => s.markPushNotificationsPromptSeen);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    navigation.setOptions({
      title: t('push.title'),
      headerLeft: () => null,
      headerBackVisible: false,
      gestureEnabled: false,
      ...headerStyle,
      ...scrollHeaderOptions,
    });
  }, [navigation, headerStyle, scrollHeaderOptions, t]);

  // Block the Android hardware back button — this screen isn't dismissable until answered.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  async function handleAnswer(enabled: boolean) {
    setIsSubmitting(true);
    try {
      if (enabled) {
        await registerForPushNotifications();
      } else {
        const { currentUser, fetchCurrentUser, setPushNotificationsEnabled } = useUserStore.getState();
        if (!currentUser) await fetchCurrentUser();
        await setPushNotificationsEnabled(false);
      }
    } catch {
      // Best-effort either way — the prompt is answered regardless of whether
      // the follow-up request succeeded.
    } finally {
      await markPushNotificationsPromptSeen();
      setIsSubmitting(false);
      router.back();
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <FrostedHeaderFrame scrollOffset={scrollOffset}>
      <ScrollView
        ref={scrollRef}
        className="bg-background"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: contentInsetTop,
          flexGrow: 1,
          justifyContent: 'center',
        }}
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
      >
        <View className="items-center mb-6">
          <SymbolView
            name={{
              ios: "bell.badge.fill",
              android: "notifications_active",
            }}
            size={128}
            tintColor={theme.accent}
          />
        </View>
        <Text className="text-foreground text-2xl font-basteleur-bold text-center mb-6">
          {t('push.title')}
        </Text>
        <Text className="text-foreground-secondary text-center mb-8 px-2">
          {t('push.body', { appName: APP_NAME })}
        </Text>
        <View className="gap-3">
          <Button variant="primary" onPress={() => handleAnswer(true)} disabled={isSubmitting}>
            {t('push.accept')}
          </Button>
          <Button variant="secondary" onPress={() => handleAnswer(false)} disabled={isSubmitting}>
            {t('push.decline')}
          </Button>
        </View>
      </ScrollView>
      </FrostedHeaderFrame>
    </View>
  );
}
