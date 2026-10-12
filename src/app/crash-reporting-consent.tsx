import { Button } from '@/components/ui/Button';
import { APP_NAME } from '@/constants/app';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { useSettingsStore } from '@/store/settings';
import { ScrollView, Text, View } from '@/tw';
import { router, useNavigation } from 'expo-router';
import { SymbolView } from '@/components/ui/SymbolView';
import { useEffect } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';

export default function CrashReportingConsentScreen() {
  const { t } = useTranslation('consent');
  const navigation = useNavigation();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const theme = useTheme();
  const answerCrashReportingPrompt = useSettingsStore((s) => s.answerCrashReportingPrompt);

  useEffect(() => {
    navigation.setOptions({
      title: t('crash.title', { appName: APP_NAME }),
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

  function handleAnswer(enabled: boolean) {
    answerCrashReportingPrompt(enabled);
    router.back();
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
          {t('crash.title', { appName: APP_NAME })}
        </Text>
        <Text className="text-foreground-secondary text-center mb-8 px-2">
          <Trans
            i18nKey="crash.body"
            ns="consent"
            values={{ appName: APP_NAME }}
            components={{ strong: <Text className="font-bold" /> }}
          />
        </Text>
        <View className="gap-3">
          <Button variant="primary" onPress={() => handleAnswer(true)}>
            {t('crash.accept')}
          </Button>
          <Button variant="secondary" onPress={() => handleAnswer(false)}>
            {t('crash.decline')}
          </Button>
        </View>
      </ScrollView>
      </FrostedHeaderFrame>
    </View>
  );
}
