import { UserProfileSheet } from '@/components/UserProfileSheet';
import { DoughnutChart } from '@/components/ui/DoughnutChart';
import { Icon } from '@/components/ui/Icon';
import { MoneyText } from '@/components/ui/MoneyText';
import { SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { formatPercent } from '@/lib/number';
import { categoryLegendRows, userLegendRows, type LegendRow } from '@/lib/stats';
import { useBoardStore } from '@/store/board';
import { useStatsStore } from '@/store/stats';
import { useUserStore } from '@/store/user';
import { Text, View } from '@/tw';
import { userName, type BoardStats, type User } from '@/types';
import { Host } from '@expo/ui';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('stats');
  const isSelf = balance.user.id === currentUserId;
  const name = isSelf ? t('you') : userName(balance.user);
  const settled = Math.abs(balance.balance) < SETTLED_THRESHOLD;
  const isOwed = balance.balance >= 0;
  // Four separate keys rather than a composed sentence: the verb agrees with
  // person, which doesn't survive concatenation in other languages.
  const caption = settled
    ? t('settledUp')
    : isOwed
      ? isSelf ? t('youAreOwed') : t('isOwed')
      : isSelf ? t('youOwe') : t('owes');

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

function BalancesSection({
  balances,
  currentUserId,
  onUserPress,
}: {
  balances: BoardStats['balances'];
  currentUserId?: string;
  onUserPress: (user: User) => void;
}) {
 const { t } = useTranslation('stats');
 return (
  <View>
     <SectionTitle>{t('balances')}</SectionTitle>
     <SegmentedList>
       {balances.map((b) => (
         <SegmentedRow key={b.user.id} onPress={() => onUserPress(b.user)}>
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
                  {formatPercent(row.percent)}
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
  const { t } = useTranslation('stats');
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const themeMode = useResolvedThemeMode();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const router = useRouter();
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  const currentBoard = useBoardStore((s) => s.currentBoard);
  const stats = useStatsStore((s) => s.stats);
  const isLoading = useStatsStore((s) => s.isLoading);
  const fetchStats = useStatsStore((s) => s.fetchStats);
  const currentUserId = useUserStore((s) => s.currentUser?.id);
  const fetchCurrentUser = useUserStore((s) => s.fetchCurrentUser);
  const [profileUser, setProfileUser] = useState<User | null>(null);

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
    // Needs its own background (the header is transparent on iOS and the tab navigator that used
    // to paint behind it is gone), but the scroll view below provides it rather than this view.
    <View className="flex-1">
      <Stack.Screen
        options={{
          headerTitle: t('title'),
          ...headerStyle,
          ...scrollHeaderOptions,
          headerTitleAlign: "center",
          // RNS only calls configureWithTransparentBackground when the header's
          // backgroundColor has alpha 0 — otherwise the bar is opaque (black in
          // dark mode). Relying on headerTransparent alone isn't enough here.
          ...(Platform.OS === 'ios'
            ? { headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } }
            : null),
        }}
      />
      {/* Presented as a fullScreenModal, which has no swipe-to-dismiss — the
          close button is the only way out. */}
      {/* No background on the views above the scroll view: a view with a background stays in the
          native tree as an empty sibling in front of the content, which ends UIKit's
          first-subview search for the content scroll view. The scroll view paints it instead. */}
      {/* The scroll view is always mounted, with loading and empty states inside it: UIKit looks
          for the screen's content scroll view once, when it appears, and a header that found none
          never minimizes on scroll (iOS 27). */}
      <View className="flex-1">
          <FrostedHeaderFrame scrollOffset={scrollOffset}>
          <ScrollView
            ref={scrollRef}
            onLayout={onTabletLayout}
            // The background lives here, not on the views above: see the comment on the root.
            style={{ backgroundColor: theme.pageBackground }}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ 
              paddingHorizontal: 16,
              paddingTop: contentInsetTop,
              paddingBottom: insets.bottom,
              flexGrow: 1,
              ...tabletContentStyle
            }}
          >
            {isLoading && !stats ? (
                <View className="flex-1 items-center justify-center">
                  <Text className="text-zinc-400">{t('common:loading')}</Text>
                </View>
            ) : isEmpty ? (
                <View className="flex-1 items-center justify-center">
                  <Host style={{ width: 64, height: 64 }}>
                    <Icon name={barChartIcon} size={64} color={theme.text} />
                  </Host>
                  <Text className="text-foreground text-xl mt-6 px-6 text-center">
                    {t('empty.title')}
                  </Text>
                  <Text className="text-foreground-secondary text-base mt-1 px-6 text-center">
                    {t('empty.body')}
                  </Text>
                </View>
            ) : (
              <>
                <View className="items-center py-2">
                  <Text className="text-foreground-secondary text-lg">{t('totalSpent')}</Text>
                  <MoneyText amount={stats?.total ?? 0} size="xl" />
                </View>

                {stats && stats.balances.length > 0 && (
                  <BalancesSection
                    balances={stats.balances}
                    currentUserId={currentUserId}
                    onUserPress={setProfileUser}
                  />
                )}

                <StatsSection title={t('byPerson')} rows={byUserRows} />
                <StatsSection title={t('byCategory')} rows={byCategoryRows} />
              </>
            )}
          </ScrollView>
          </FrostedHeaderFrame>
      </View>

      <UserProfileSheet user={profileUser} onClose={() => setProfileUser(null)} />
    </View>
  );
}
