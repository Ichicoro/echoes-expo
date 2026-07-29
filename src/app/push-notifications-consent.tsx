import { Button } from '@/components/ui/Button';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { registerForPushNotifications } from '@/lib/push-notifications';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ScrollView, Text, View } from '@/tw';
import { router, useNavigation } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function PushNotificationsConsentScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const theme = useTheme();
  const markPushNotificationsPromptSeen = useSettingsStore((s) => s.markPushNotificationsPromptSeen);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    navigation.setOptions({
      title: 'Stay in the Loop',
      headerLeft: () => null,
      headerBackVisible: false,
      gestureEnabled: false,
      ...headerStyle,
    });
  }, [navigation, headerStyle]);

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
      <ScrollView
        className="bg-background"
        contentContainerStyle={{
          paddingHorizontal: 16,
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
          Stay in the Loop
        </Text>
        <Text className="text-foreground-secondary text-center mb-8 px-2">
          Echoes can notify you when someone adds a new expense to one of your boards. You can turn
          this off anytime, for the whole app or per board, in Settings.
        </Text>
        <View className="gap-3">
          <Button variant="primary" onPress={() => handleAnswer(true)} disabled={isSubmitting}>
            Enable notifications
          </Button>
          <Button variant="secondary" onPress={() => handleAnswer(false)} disabled={isSubmitting}>
            Not now
          </Button>
        </View>
      </ScrollView>
    </View>
  );
}
