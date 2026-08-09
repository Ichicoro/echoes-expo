import { EditFieldSheet } from '@/components/EditFieldSheet';
import { useToast } from '@/components/Toast';
import { Chevron, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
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
import { ActivityIndicator, Alert, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type EditingSheet = 'username' | 'name' | null;

export default function UserSettingsScreen() {
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { show: showToast } = useToast();
  const currentUser = useUserStore((s) => s.currentUser);
  const uploadProfilePicture = useUserStore((s) => s.uploadProfilePicture);
  const updateProfile = useUserStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);
  const theme = useTheme();
  const [editingSheet, setEditingSheet] = useState<EditingSheet>(null);
  const [isResendingVerification, setIsResendingVerification] = useState(false);

  async function handlePickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast('Permission to access gallery is required.', 'warning');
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
    showToast('Uploading picture…', 'info');
    try {
      const ext = asset.uri.split('.').pop() ?? 'jpg';
      await uploadProfilePicture(asset.uri, `profile.${ext}`, asset.mimeType ?? 'image/jpeg');
      haptics.success();
      showToast('Profile picture updated!', 'success');
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    }
  }

  function handleLogout() {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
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
      showToast('Verification email sent!', 'success');
    } catch (err) {
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsResendingVerification(false);
    }
  }

  async function validateUsername(candidate: string): Promise<string | null> {
    if (candidate.toLowerCase() === (currentUser?.username ?? '').toLowerCase()) return null;
    const res = await api.users.checkUsername(candidate);
    return res.data.available ? null : 'That username is taken.';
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
      'Are you absolutely sure?',
      'There is no undo. Your account will be gone immediately.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete My Account', style: 'destructive', onPress: performDeleteAccount },
      ],
    );
  }

  function confirmDeleteAccountSecond() {
    Alert.alert(
      'This cannot be undone',
      'Habits and expenses you added to shared boards may remain visible to other members, but your account, profile, and login will be permanently gone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', style: 'destructive', onPress: confirmDeleteAccountFinal },
      ],
    );
  }

  function handleDeleteAccount() {
    if (!currentUser) return;
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and profile picture.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', style: 'destructive', onPress: confirmDeleteAccountSecond },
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
          title: 'User Settings',
          ...headerStyle,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Avatar */}
        <View className="items-center py-6">
          <UserAvatar user={currentUser} size={60} onPress={handlePickImage} />
          <Text className="text-xs mt-2" style={{ color: theme.accent }}>Change Photo</Text>
        </View>

        {/* Info */}
        <SegmentedList className="mb-6">
          <SegmentedRow
            leading={<Text className="text-foreground">Username</Text>}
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
            leading={<Text className="text-foreground">Email</Text>}
            trailing={
              <Text className="text-zinc-500 dark:text-zinc-400" numberOfLines={1}>
                {currentUser?.email ?? '—'}
              </Text>
            }
          />
          {currentUser && !currentUser.email_verified && (
            <SegmentedRow
              leading={<Text className="text-amber-500">Email not verified</Text>}
              trailing={
                isResendingVerification ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : (
                  <Text className="text-sm font-medium" style={{ color: theme.accent }}>
                    Resend
                  </Text>
                )
              }
              onPress={handleResendVerification}
              disabled={isResendingVerification}
            />
          )}
          <SegmentedRow
            leading={<Text className="text-foreground">Name</Text>}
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
            <Text className="text-red-500 font-medium">Sign Out</Text>
          </SegmentedRow>
        </SegmentedList>

        <SegmentedList>
          <SegmentedRow onPress={handleDeleteAccount} destructive>
            <Text className="text-red-500 font-medium">Delete Account</Text>
          </SegmentedRow>
        </SegmentedList>
      </ScrollView>

      <EditFieldSheet
        visible={editingSheet === 'username'}
        onClose={() => setEditingSheet(null)}
        title="Username"
        value={currentUser?.username ?? ''}
        autoCapitalize="none"
        onSave={(value) => updateProfile({ username: value })}
        onValidate={validateUsername}
      />

      <EditFieldSheet
        visible={editingSheet === 'name'}
        onClose={() => setEditingSheet(null)}
        title="Name"
        value={currentUser?.first_name ?? ''}
        autoCapitalize="words"
        onSave={(value) => updateProfile({ first_name: value })}
      />
    </View>
  );
}
