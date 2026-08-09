import { DoughnutChart } from '@/components/ui/DoughnutChart';
import { MoneyText } from '@/components/ui/MoneyText';
import { SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { categoryLegendRows, userLegendRows, type LegendRow } from '@/lib/stats';
import { useBoardStore } from '@/store/board';
import { useStatsStore } from '@/store/stats';
import { useUserStore } from '@/store/user';
import { Text, View } from '@/tw';
import { userName, type BoardStats } from '@/types';
import { Host, Icon } from '@expo/ui';
import { Stack, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SETTLED_THRESHOLD = 0.005;

function BalanceRow({
  balance,
  currentUserId,
}: {
  balance: BoardStats['balances'][number];
  currentUserId?: string;
}) {
  const isSelf = balance.user.id === currentUserId;
  const name = isSelf ? 'You' : userName(balance.user);
  const settled = Math.abs(balance.balance) < SETTLED_THRESHOLD;
  const isOwed = balance.balance >= 0;
  const caption = settled ? 'Settled up' : isOwed ? (isSelf ? "you're owed" : 'is owed') : (isSelf ? 'you owe' : 'owes');

  return (
    <View className="flex-row items-center ">
      <UserAvatar user={balance.user} size={32} />
      <Text className="flex-1 text-foreground ml-3" numberOfLines={1}>
        {name}
      </Text>
      {settled ? (
        <Text className="text-foreground-secondary text-sm">{caption}</Text>
      ) : (
        <View className="items-end">
          <Text className="text-foreground-secondary text-xs mb-0.5">{caption}</Text>
          <MoneyText amount={Math.abs(balance.balance)} size="sm" tone={isOwed ? 'positive' : 'negative'} />
        </View>
      )}
    </View>
  );
}

function BalancesSection({ balances, currentUserId }: { balances: BoardStats['balances']; currentUserId?: string }) {
 return (
  <View>
     <SectionTitle>Balances</SectionTitle>
     <SegmentedList>
       {balances.map((b) => (
         <SegmentedRow key={b.user.id}>
           <BalanceRow balance={b} currentUserId={currentUserId} />
         </SegmentedRow>
       ))}
     </SegmentedList>
  </View>
 )
}

function StatsSection({ title, rows }: { title: string; rows: LegendRow[] }) {
  const theme = useTheme();
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);

  const toggleLabel = useCallback((label: string) => {
    setSelectedLabel((current) => (current === label ? null : label));
  }, []);

  return (
    <View>
      <SectionTitle>{title}</SectionTitle>
      <SegmentedList>
        <SegmentedRow>
          <View className="items-center">
            <DoughnutChart slices={rows} size={200} selectedLabel={selectedLabel} onSlicePress={toggleLabel} />
          </View>
        </SegmentedRow>
        {rows.map((row) => {
          const selected = row.label === selectedLabel;
          return (
            <SegmentedRow
              key={row.key}
              onPress={() => toggleLabel(row.label)}
              selected={selected}
              selectedColor={theme.backgroundSelected}
            >
              <View className="flex-row items-center">
                <View
                  style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: row.color }}
                  className="mr-2.5"
                />
                <Text className="flex-1 text-foreground" style={{
                  verticalAlign: 'middle',
                }} numberOfLines={1}>
                  {row.label}
                </Text>
                <Text className="text-foreground-secondary text-xs mr-2">
                  {Math.round(row.percent * 100)}%
                </Text>
                <MoneyText amount={row.value} size="sm" />
              </View>
            </SegmentedRow>
          );
        })}
      </SegmentedList>
    </View>
  );
}

export default function StatisticsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const themeMode = useResolvedThemeMode();
  const headerStyle = useHeaderGlobalStyle();
  const headerHeight = useHeaderHeight();
  const router = useRouter();

  const currentBoard = useBoardStore((s) => s.currentBoard);
  const stats = useStatsStore((s) => s.stats);
  const isLoading = useStatsStore((s) => s.isLoading);
  const fetchStats = useStatsStore((s) => s.fetchStats);
  const currentUserId = useUserStore((s) => s.currentUser?.id);
  const fetchCurrentUser = useUserStore((s) => s.fetchCurrentUser);

  useEffect(() => {
    if (currentBoard) fetchStats(currentBoard.id);
    fetchCurrentUser();
  }, [currentBoard, currentBoard?.id, fetchCurrentUser, fetchStats]);

  const handleRefresh = useCallback(() => {
    if (currentBoard) fetchStats(currentBoard.id);
  }, [currentBoard, fetchStats]);

  const byUserRows = useMemo(
    () => (stats ? userLegendRows(stats.by_user, themeMode) : []),
    [stats, themeMode],
  );
  const byCategoryRows = useMemo(
    () => (stats ? categoryLegendRows(stats.by_category, themeMode) : []),
    [stats, themeMode],
  );

  const barChartIcon = Icon.select({
    android: require('@expo/material-symbols/bar_chart.xml'),
    ios: 'chart.bar.fill',
  });

  const isEmpty = stats !== null && stats.total === 0;

  return (
    // Needs its own background: the header is transparent on iOS and the tab
    // navigator that used to paint behind it is gone.
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerTitle: "Statistics",
          ...headerStyle,
          // RNS only calls configureWithTransparentBackground when the header's
          // backgroundColor has alpha 0 — otherwise the bar is opaque (black in
          // dark mode). Relying on headerTransparent alone isn't enough here.
          // headerStyle is spread first so Android keeps its opaque header.
          ...(Platform.OS === 'ios'
            ? { headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } }
            : null),
        }}
      />
      {/* Presented as a fullScreenModal, which has no swipe-to-dismiss — the
          close button is the only way out. */}
      <Stack.Toolbar placement='left'>
        <Stack.Toolbar.Button
          icon={Icon.select({
            android: require("@/assets/arrow_back_rounded_fill.xml"),
            ios: 'xmark'
          })}
          accessibilityLabel="Close"
          onPress={() => router.back()}
        />
      </Stack.Toolbar>
      <View className="flex-1 bg-background">
        {isLoading && !stats ? (
          <View className="flex-1 items-center justify-center">
            <Text className="text-zinc-400">Loading…</Text>
          </View>
        ) : isEmpty ? (
          <View className="flex-1 items-center justify-center">
            <Host style={{ width: 64, height: 64 }}>
              <Icon name={barChartIcon} size={64} color={theme.text} />
            </Host>
            <Text className="text-foreground text-xl mt-6 px-6 text-center">
              No expenses yet.
            </Text>
            <Text className="text-foreground-secondary text-base mt-1 px-6 text-center">
              Add an expense to see spending statistics.
            </Text>
          </View>
        ) : (
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom }}
          >
            <View className="items-center py-2">
              <Text className="text-foreground-secondary text-lg">Total spent</Text>
              <MoneyText amount={stats?.total ?? 0} size="xl" />
            </View>

            {stats && stats.balances.length > 0 && (
              <BalancesSection balances={stats.balances} currentUserId={currentUserId} />
            )}

            <StatsSection title="By person" rows={byUserRows} />
            <StatsSection title="By category" rows={byCategoryRows} />
          </ScrollView>
        )}
      </View>
    </View>
  );
}
