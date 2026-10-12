import { useToast } from '@/components/ToastProvider';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { haptics } from '@/lib/haptics';
import { sendTestPushNotification } from '@/lib/push-notifications';
import { useSettingsStore } from '@/store/settings';
import { Text, View } from '@/tw';
import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function DeveloperOptionsScreen() {
  const { t } = useTranslation('developer');
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const { show: showToast } = useToast();
  const resetCrashReportingPrompt = useSettingsStore((s) => s.resetCrashReportingPrompt);
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();
  const [sendingPush, setSendingPush] = useState(false);

  function handleResetCrashReportingPrompt() {
    resetCrashReportingPrompt();
    haptics.success();
    showToast(t('promptReset'), 'success');
  }

  function handleCaptureMessage() {
    Sentry.captureMessage('Sentry test message (mobile, developer options)');
    haptics.success();
    showToast(t('messageSent'), 'success');
  }

  async function handleSendTestNotification() {
    if (sendingPush) return;
    setSendingPush(true);
    const result = await sendTestPushNotification();
    setSendingPush(false);
    if (result === 'sent') {
      haptics.success();
      showToast(t('notificationSent'), 'success');
    } else {
      haptics.error();
      const message = {
        'not-a-device': t('notificationNotADevice'),
        'permission-denied': t('notificationPermissionDenied'),
        error: t('notificationFailed'),
      }[result];
      showToast(message, 'error');
    }
  }

  function handleThrowError() {
    haptics.error();
    throw new Error('Sentry test error (mobile, developer options)');
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: t('title'),
          ...headerStyle,
          ...scrollHeaderOptions,
        }}
      />
      <FrostedHeaderFrame scrollOffset={scrollOffset}>
      <ScrollView
        ref={scrollRef}
        onLayout={onTabletLayout}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingTop: contentInsetTop + 16,
          paddingBottom: insets.bottom + 32,
          ...tabletContentStyle
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text className="text-foreground-secondary text-xs mb-2 px-1">
          {t('sentryEnvironment', { environment: __DEV__ ? 'development' : 'production' })}
        </Text>
        <SegmentedList>
          <SegmentedRow onPress={handleCaptureMessage}>
            <Text className="text-foreground">{t('sendTestMessage')}</Text>
          </SegmentedRow>
          <SegmentedRow onPress={handleThrowError} destructive>
            <Text className="text-red-500 font-medium">{t('throwTestError')}</Text>
          </SegmentedRow>
          <SegmentedRow onPress={handleResetCrashReportingPrompt}>
            <Text className="text-foreground">{t('resetPrompt')}</Text>
          </SegmentedRow>
        </SegmentedList>
        <SegmentedList className="mt-6">
          <SegmentedRow onPress={handleSendTestNotification} disabled={sendingPush}>
            <Text className="text-foreground">{t('sendTestNotification')}</Text>
          </SegmentedRow>
        </SegmentedList>
      </ScrollView>
      </FrostedHeaderFrame>
    </View>
  );
}
