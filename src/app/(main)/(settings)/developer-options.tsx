import { useToast } from '@/components/ToastProvider';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { haptics } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { Text, View } from '@/tw';
import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function DeveloperOptionsScreen() {
  const { t } = useTranslation('developer');
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { show: showToast } = useToast();
  const resetCrashReportingPrompt = useSettingsStore((s) => s.resetCrashReportingPrompt);
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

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
        }}
      />
      <ScrollView
        onLayout={onTabletLayout}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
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
      </ScrollView>
    </View>
  );
}
