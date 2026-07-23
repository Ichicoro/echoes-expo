import { useToast } from '@/components/Toast';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { haptics } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { Text, View } from '@/tw';
import * as Sentry from '@sentry/react-native';
import { BlurTargetView } from 'expo-blur';
import { Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef } from 'react';
import { Platform, ScrollView, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function DeveloperOptionsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);
  const { show: showToast } = useToast();
  const resetCrashReportingPrompt = useSettingsStore((s) => s.resetCrashReportingPrompt);

  function handleResetCrashReportingPrompt() {
    resetCrashReportingPrompt();
    haptics.success();
    showToast('Crash reporting prompt reset.', 'success');
  }

  function handleCaptureMessage() {
    Sentry.captureMessage('Sentry test message (mobile, developer options)');
    haptics.success();
    showToast('Sent a test message to Sentry.', 'success');
  }

  function handleThrowError() {
    haptics.error();
    throw new Error('Sentry test error (mobile, developer options)');
  }

  return (
    <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            headerLargeTitleEnabled: false,
            headerTitleAlign: 'center',
            title: 'Developer Options',
            ...headerStyle,
          }}
        />
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            padding: 16,
            paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
            paddingBottom: insets.bottom + 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-foreground-secondary text-xs mb-2 px-1">
            Sentry environment: {__DEV__ ? 'development' : 'production'}
          </Text>
          <SegmentedList>
            <SegmentedRow onPress={handleCaptureMessage}>
              <Text className="text-foreground">Send Test Message to Sentry</Text>
            </SegmentedRow>
            <SegmentedRow onPress={handleThrowError} destructive>
              <Text className="text-red-500 font-medium">Throw Test Error (crashes app)</Text>
            </SegmentedRow>
            <SegmentedRow onPress={handleResetCrashReportingPrompt}>
              <Text className="text-foreground">Reset Crash/Diagnostics Prompt</Text>
            </SegmentedRow>
          </SegmentedList>
        </ScrollView>
      </View>
    </BlurTargetView>
  );
}
