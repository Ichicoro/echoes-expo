import { EditFieldSheet } from '@/components/EditFieldSheet';
import { Alert } from '@/lib/alert';
import { useToast } from '@/components/ToastProvider';
import { Chevron, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useGenderContext } from '@/hooks/use-gender-context';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { api, parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/store/auth';
import { useUserStore } from '@/store/user';
import { Text, View } from '@/tw';
import { userName } from '@/types';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type EditingSheet = 'username' | 'name' | null;

export default function UserSettingsScreen() {
  const { t } = useTranslation('user');
  const genderContext = useGenderContext();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const { show: showToast } = useToast();
  const currentUser = useUserStore((s) => s.currentUser);
  const uploadProfilePicture = useUserStore((s) => s.uploadProfilePicture);
  const updateProfile = useUserStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);
  const theme = useTheme();
  const [editingSheet, setEditingSheet] = useState<EditingSheet>(null);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  async function handlePickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast(t('galleryPermission'), 'warning');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    showToast(t('uploading'), 'info');
    try {
      const ext = asset.uri.split('.').pop() ?? 'jpg';
      await uploadProfilePicture(asset.uri, `profile.${ext}`, asset.mimeType ?? 'image/jpeg');
      haptics.success();
      showToast(t('pictureUpdated'), 'success');
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    }
  }

  function handleLogout() {
    Alert.alert(t('signOut.title'), t('signOut.message'), [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: t('signOut.confirm'),
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/login');
        },
      },
    ]);
  }

  async function handleResendVerification() {
    setIsResendingVerification(true);
    try {
      await api.users.resendVerification();
      showToast(t('verificationSent'), 'success');
    } catch (err) {
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsResendingVerification(false);
    }
  }

  async function validateUsername(candidate: string): Promise<string | null> {
    if (candidate.toLowerCase() === (currentUser?.username ?? '').toLowerCase()) return null;
    const res = await api.users.checkUsername(candidate);
    return res.data.available ? null : t('usernameTaken');
  }

  async function performDeleteAccount() {
    if (!currentUser) return;
    try {
      await api.users.delete(currentUser.id);
      await logout();
      router.replace('/login');
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    }
  }

  function confirmDeleteAccountFinal() {
    Alert.alert(
      t('deleteAccount.thirdTitle', { context: genderContext }),
      t('deleteAccount.thirdMessage'),
      [
        { text: t('common:cancel'), style: 'cancel' },
        { text: t('deleteAccount.thirdConfirm'), style: 'destructive', onPress: performDeleteAccount },
      ],
    );
  }

  function confirmDeleteAccountSecond() {
    Alert.alert(
      t('deleteAccount.secondTitle'),
      t('deleteAccount.secondMessage'),
      [
        { text: t('common:cancel'), style: 'cancel' },
        { text: t('common:continue'), style: 'destructive', onPress: confirmDeleteAccountFinal },
      ],
    );
  }

  function handleDeleteAccount() {
    if (!currentUser) return;
    Alert.alert(
      t('deleteAccount.title'),
      t('deleteAccount.message'),
      [
        { text: t('common:cancel'), style: 'cancel' },
        { text: t('common:continue'), style: 'destructive', onPress: confirmDeleteAccountSecond },
      ],
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: t('title'),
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
          ...tabletContentStyle,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Avatar */}
        <View className="items-center py-6">
          <UserAvatar user={currentUser} size={60} onPress={handlePickImage} />
          <Text className="text-xs mt-2" style={{ color: theme.accent }}>{t('changePhoto')}</Text>
        </View>

        {/* Info */}
        <SegmentedList className="mb-6">
          <SegmentedRow
            leading={<Text className="text-foreground">{t('username')}</Text>}
            trailing={
              <View className="flex-row items-center gap-2">
                <Text className="text-zinc-500 dark:text-zinc-400">
                  {currentUser?.username ?? '—'}
                </Text>
                <Chevron />
              </View>
            }
            onPress={() => setEditingSheet('username')}
          />
          <SegmentedRow
            leading={<Text className="text-foreground">{t('email')}</Text>}
            trailing={
              <Text className="text-zinc-500 dark:text-zinc-400" numberOfLines={1}>
                {currentUser?.email ?? '—'}
              </Text>
            }
          />
          {currentUser && !currentUser.email_verified && (
            <SegmentedRow
              leading={<Text className="text-amber-500">{t('emailNotVerified')}</Text>}
              trailing={
                isResendingVerification ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : (
                  <Text className="text-sm font-medium" style={{ color: theme.accent }}>
                    {t('resend')}
                  </Text>
                )
              }
              onPress={handleResendVerification}
              disabled={isResendingVerification}
            />
          )}
          <SegmentedRow
            leading={<Text className="text-foreground">{t('name')}</Text>}
            trailing={
              <View className="flex-row items-center gap-2">
                <Text className="text-zinc-500 dark:text-zinc-400">
                  {currentUser ? userName(currentUser) : '—'}
                </Text>
                <Chevron />
              </View>
            }
            onPress={() => setEditingSheet('name')}
          />
        </SegmentedList>

        <SegmentedList className="mb-6">
          <SegmentedRow onPress={handleLogout} destructive>
            <Text className="text-red-500 font-medium">{t('signOut.title')}</Text>
          </SegmentedRow>
        </SegmentedList>

        <SegmentedList>
          <SegmentedRow onPress={handleDeleteAccount} destructive>
            <Text className="text-red-500 font-medium">{t('deleteAccount.title')}</Text>
          </SegmentedRow>
        </SegmentedList>
      </ScrollView>
      </FrostedHeaderFrame>

      <EditFieldSheet
        visible={editingSheet === 'username'}
        onClose={() => setEditingSheet(null)}
        title={t('username')}
        value={currentUser?.username ?? ''}
        autoCapitalize="none"
        onSave={(value) => updateProfile({ username: value })}
        onValidate={validateUsername}
      />

      <EditFieldSheet
        visible={editingSheet === 'name'}
        onClose={() => setEditingSheet(null)}
        title={t('name')}
        value={currentUser?.first_name ?? ''}
        autoCapitalize="words"
        onSave={(value) => updateProfile({ first_name: value })}
      />
    </View>
  );
}
