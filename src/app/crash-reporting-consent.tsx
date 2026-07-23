import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { useSettingsStore } from '@/store/settings';
import { Pressable, ScrollView, Text, View } from '@/tw';
import { BlurTargetView } from 'expo-blur';
import { router, useNavigation } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef } from 'react';
import { BackHandler, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function CrashReportingConsentScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);
  const theme = useTheme();
  const answerCrashReportingPrompt = useSettingsStore((s) => s.answerCrashReportingPrompt);

  useEffect(() => {
    navigation.setOptions({
      title: 'Help Improve Echoes',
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

  function handleAnswer(enabled: boolean) {
    answerCrashReportingPrompt(enabled);
    router.back();
  }

  return (
    <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
      <ScrollView
        className="bg-background"
        contentContainerStyle={{
          paddingHorizontal: 16,
          // paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
          // paddingBottom: insets.bottom + 32,
          flexGrow: 1,
          justifyContent: 'center',
        }}
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
      >
        <View className="items-center mb-6">
          <SymbolView
            name={{
              ios: "person.badge.key.fill",
              android: "lock_person",
            }}
            size={128}
            tintColor={theme.accent}
          />
        </View>
        <Text className="text-foreground text-2xl font-basteleur-bold text-center mb-6">
          Help Improve Echoes
        </Text>
        <Text className="text-foreground-secondary text-center mb-8 px-2">
          Echoes can automatically send crash reports and diagnostic logs to help fix bugs and
          improve reliability. <Text className="font-bold">This never includes your financial data.</Text> You can change this
          anytime in Settings.
        </Text>
        <View className="gap-3">
          <Pressable
            className="rounded-[20px] min-h-[44px] py-3 items-center justify-center"
            style={{ backgroundColor: theme.accent }}
            onPress={() => handleAnswer(true)}
          >
            <Text className="text-white font-medium">Share crash data</Text>
          </Pressable>
          <Pressable
            className="rounded-[20px] min-h-[44px] py-3 items-center justify-center bg-foreground/10"
            onPress={() => handleAnswer(false)}
          >
            <Text className="text-foreground font-medium">Don&apos;t share crash data</Text>
          </Pressable>
        </View>
      </ScrollView>
    </BlurTargetView>
  );
}
