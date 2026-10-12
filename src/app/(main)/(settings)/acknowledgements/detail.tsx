import { fontAcknowledgements, packageAcknowledgements } from '@/data/acknowledgements';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { Text, View } from '@/tw';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AcknowledgementDetailScreen() {
  const { t } = useTranslation('settings');
  const { name, source } = useLocalSearchParams<{ name: string; source?: string }>();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  const list = source === 'fonts' ? fontAcknowledgements : packageAcknowledgements;
  const item = list.find((entry) => entry.name === name);

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: item?.name ?? t('license'),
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
        {item ? (
          <>
            <View className="mb-4">
              <Text className="text-lg font-semibold text-foreground">{item.name}</Text>
              {item.usedFor && (
                <Text className="text-zinc-500 dark:text-zinc-400 mt-0.5">{item.usedFor}</Text>
              )}
              <Text className="text-zinc-500 dark:text-zinc-400 mt-0.5">{item.license}</Text>
            </View>
            <Text className="text-foreground-secondary text-xs leading-5" selectable>
              {item.text ?? t('licenseUnavailable')}
            </Text>
          </>
        ) : (
          <Text className="text-foreground-secondary">{t('common:notFound')}</Text>
        )}
      </ScrollView>
      </FrostedHeaderFrame>
    </View>
  );
}
