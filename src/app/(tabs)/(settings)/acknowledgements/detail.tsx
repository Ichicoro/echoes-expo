import { fontAcknowledgements, packageAcknowledgements } from '@/data/acknowledgements';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { Text, View } from '@/tw';
import { BlurTargetView } from 'expo-blur';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef } from 'react';
import { Platform, ScrollView, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AcknowledgementDetailScreen() {
  const { name, source } = useLocalSearchParams<{ name: string; source?: string }>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);

  const list = source === 'fonts' ? fontAcknowledgements : packageAcknowledgements;
  const item = list.find((entry) => entry.name === name);

  return (
    <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: item?.name ?? 'License',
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
              {item.text ?? 'License text unavailable.'}
            </Text>
          </>
        ) : (
          <Text className="text-foreground-secondary">Not found.</Text>
        )}
      </ScrollView>
    </BlurTargetView>
  );
}
