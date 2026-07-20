import { BoardPickerHeader } from '@/components/BoardPickerHeader';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { Text, View } from "@/tw";
import { Host, Icon } from "@expo/ui";
import { BlurTargetView } from 'expo-blur';
import { Stack } from "expo-router";
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef } from 'react';
import { Platform, View as RNView } from 'react-native';

export default function StatisticsScreen() {
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);

  const barChartIcon = Icon.select({
    android: require('@expo/material-symbols/bar_chart.xml'),
    ios: 'chart.bar.fill'
  })

  return <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
    <Stack.Screen
      options={{
        headerTitle: () => <BoardPickerHeader title="Statistics" />,
        ...headerStyle,
      }}
    />
    <View
      className="flex-1 bg-background flex items-center justify-center"
      style={{ paddingTop: Platform.OS === 'android' ? headerHeight : 0 }}
    >
      <Host style={{ width: 64, height: 64 }}>
        <Icon name={barChartIcon} size={64} color={theme.text} />
      </Host>
      <Text className="text-foreground text-xl mt-6 px-6 text-center">
        Statistics will be available in a future update.
      </Text>
      <Text className="text-foreground text-xl">
        Stay tuned!
      </Text>
    </View>
  </BlurTargetView>;
}
