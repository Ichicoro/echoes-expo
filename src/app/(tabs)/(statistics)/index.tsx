import { BoardPickerHeader } from '@/components/BoardPickerHeader';
import { ANDROID_HEADER_HEIGHT } from '@/constants/app';
import { useTheme } from '@/hooks/use-theme';
import { Text, View } from "@/tw";
import { Host, Icon } from "@expo/ui";
import { Stack } from "expo-router";
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function StatisticsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = insets.top + ANDROID_HEADER_HEIGHT;
  const theme = useTheme();

  const barChartIcon = Icon.select({
    android: require('@expo/material-symbols/bar_chart.xml'),
    ios: 'chart.bar.fill'
  })

  return <>
    <Stack.Screen
      options={{
        headerTitle: () => <BoardPickerHeader title="Statistics" />,
      }}
    />
    <View
      className="flex-1 bg-background flex items-center justify-center"
      style={{ paddingTop: Platform.OS === 'android' ? headerHeight : 0 }}
    >
      <Host style={{ width: 64, height: 64 }}>
        <Icon name={barChartIcon} size={64} color={theme.text} />
      </Host>
      <Text className="text-foreground text-xl mt-6">
        Statistics will be available in a future update.
      </Text>
      <Text className="text-foreground text-xl">
        Stay tuned!
      </Text>
    </View>
  </>;
}
