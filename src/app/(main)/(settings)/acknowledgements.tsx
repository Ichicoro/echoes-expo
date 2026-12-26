import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { fontAcknowledgements, packageAcknowledgements } from '@/data/acknowledgements';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { Text, View } from '@/tw';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AcknowledgementsScreen() {
  const { t } = useTranslation('settings');
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const theme = useTheme();
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: t('acknowledgements'),
          ...headerStyle,
          ...scrollHeaderOptions,
        }}
      />
      <FrostedHeaderFrame scrollOffset={scrollOffset}>
      <ScrollView
        ref={scrollRef}
        onLayout={onTabletLayout}
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: theme.pageBackground }}
        contentContainerStyle={{
          padding: 16,
          paddingTop: contentInsetTop + 16,
          paddingBottom: insets.bottom + 32,
          ...tabletContentStyle
        }}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle first>{t('fonts')}</SectionTitle>
        <SegmentedList className="mb-1">
          {fontAcknowledgements.map((item) => (
            <SegmentedRow
              key={item.name}
              leading={
                <Text className="text-foreground" numberOfLines={1}>
                  {item.name}
                </Text>
              }
              trailing={
                <View className="flex-row items-center gap-1">
                  <Text className="text-zinc-500 dark:text-zinc-400" numberOfLines={1}>
                    {item.license}
                  </Text>
                  <Chevron />
                </View>
              }
              onPress={() =>
                router.push(
                  `/acknowledgements/detail?name=${encodeURIComponent(item.name)}&source=fonts` as never
                )
              }
            />
          ))}
        </SegmentedList>

        <SectionTitle>{t('openSourceLibraries')}</SectionTitle>
        <SegmentedList>
          {packageAcknowledgements.map((item) => (
            <SegmentedRow
              key={item.name}
              leading={
                <Text className="text-foreground" numberOfLines={1}>
                  {item.name}
                </Text>
              }
              trailing={<Chevron />}
              onPress={() =>
                router.push(
                  `/acknowledgements/detail?name=${encodeURIComponent(item.name)}&source=packages` as never
                )
              }
            />
          ))}
        </SegmentedList>
      </ScrollView>
      </FrostedHeaderFrame>
    </View>
  );
}
