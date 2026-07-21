import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { fontAcknowledgements, packageAcknowledgements } from '@/data/acknowledgements';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { Text, View } from '@/tw';
import { BlurTargetView } from 'expo-blur';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef } from 'react';
import { Platform, View as RNView, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AcknowledgementsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);
  const theme = useTheme();

  return (
    <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: 'Acknowledgements & Licenses',
          ...headerStyle,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={{
          padding: 16,
          paddingTop: Platform.OS === 'android' ? headerHeight : 0,
          paddingBottom: insets.bottom + 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle first>Fonts</SectionTitle>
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

        <SectionTitle>Open Source Libraries</SectionTitle>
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
    </BlurTargetView>
  );
}
