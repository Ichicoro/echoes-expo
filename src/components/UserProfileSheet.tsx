import BottomSheet, { BottomSheetView } from '@/components/ui/bottom-sheet';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserStore } from '@/store/user';
import { Text, View } from '@/tw';
import { userName, type User } from '@/types';
import { setStringAsync } from 'expo-clipboard';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { useToast } from './ToastProvider';

const AVATAR_SIZE = spacing(60);

/** Read-only profile card for another board member. Open it by passing a user; null closes it. */
export function UserProfileSheet({ user, onClose }: { user: User | null; onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { currentUser: selfUser } = useUserStore();
  const { show: showToast } = useToast();
  // Keeps showing the last user while the sheet animates closed, instead of
  // emptying out the moment the caller clears `user`.
  const [shownUser, setShownUser] = useState(user);
  if (user && user !== shownUser) setShownUser(user);

  return (
    <BottomSheet
      index={user ? 0 : -1}
      onClose={onClose}
      enablePanDownToClose
      backgroundStyle={{ backgroundColor: theme.background }}
      handleComponent={null}
    >
      <BottomSheetView>
        {shownUser && (
          <View className={Platform.select({ ios: 'px-4 pt-5 pb-8', default: 'px-4 pb-6 pt-4' })}>
            <SegmentedList>
              <SegmentedRow centerContent>
                <View className="items-center py-3">
                  <UserAvatar user={shownUser} size={AVATAR_SIZE} />
                  <Text className="text-foreground text-xl font-semibold mt-3" numberOfLines={1}>
                    {userName(shownUser)}
                  </Text>
                </View>
              </SegmentedRow>
              <SegmentedRow
                leading={t('user:username')}
                onLongPress={selfUser?.is_staff ? (() => {
                  setStringAsync(shownUser.username);
                  showToast(t('common:copiedToClipboard'), "success");
                }) : undefined}
                trailing={
                  <Text className="text-foreground-secondary" numberOfLines={1}>
                    {shownUser.username}
                  </Text>
                }
              />
              {selfUser?.is_staff && <>
                <SegmentedRow
                  leading={t('common:id')}
                  onLongPress={() => {
                    setStringAsync(shownUser.id);
                    showToast(t('common:copiedToClipboard'), "success");
                  }}
                  trailing={
                    <Text className="text-foreground-secondary" numberOfLines={1}>
                      {shownUser.id}
                    </Text>
                  }
                />
                <SegmentedRow
                  leading={t('user:email')}
                  onLongPress={() => {
                    setStringAsync(shownUser.email);
                    showToast(t('common:copiedToClipboard'), "success");
                  }}
                  trailing={
                    <Text className="text-foreground-secondary" numberOfLines={1}>
                      {shownUser.email}
                    </Text>
                  }
                />
              </>}
            </SegmentedList>
          </View>
        )}
      </BottomSheetView>
    </BottomSheet>
  );
}
