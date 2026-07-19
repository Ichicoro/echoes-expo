import { useToast } from '@/components/Toast';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { ANDROID_HEADER_HEIGHT } from '@/constants/app';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import * as Linking from 'expo-linking';
import { router, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Share } from 'react-native';
import QRCode from 'react-native-qrcode-styled';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BoardInviteScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerHeight = insets.top + ANDROID_HEADER_HEIGHT;
  const { show: showToast } = useToast();
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const resetJoinCode = useBoardStore((s) => s.resetJoinCode);

  const [isResetting, setIsResetting] = useState(false);

  const inviteUrl = currentBoard
    ? Linking.createURL('join', { queryParams: { code: currentBoard.join_code } })
    : null;

  useEffect(() => {
    navigation.setOptions({
      title: 'Invite Users',
      headerLeft: () => <HeaderButton onPress={() => router.back()}>Close</HeaderButton>,
    });
  }, [navigation]);

  function handleReset() {
    Alert.alert(
      'Reset Code',
      'The current code will stop working immediately. Anyone you already invited will need the new one.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            setIsResetting(true);
            try {
              await resetJoinCode();
              haptics.success();
              showToast('Code reset!', 'success');
            } catch (err) {
              haptics.error();
              showToast(parseDjangoError(err), 'error');
            } finally {
              setIsResetting(false);
            }
          },
        },
      ],
    );
  }

  function handleShare() {
    if (!currentBoard || !inviteUrl) return;
    Share.share({
      message: `Join my board "${currentBoard.name}" on Echoes with code ${currentBoard.join_code}\n${inviteUrl}`,
    });
  }

  if (!currentBoard) return null;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        padding: 16,
        paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
        paddingBottom: insets.bottom + 32,
      }}
      contentInsetAdjustmentBehavior="automatic"
    >
      <SectionTitle first>Join code</SectionTitle>
      <View className="items-center py-6 bg-background-element rounded-2xl mb-3">
        <Text className="text-4xl font-bold tracking-[6px] text-foreground font-basteleur-bold" selectable>
          {currentBoard.join_code.slice(0, 3)}–{currentBoard.join_code.slice(3, 6)}–{currentBoard.join_code.slice(6, 9)}
        </Text>
        <Text className="text-xs text-foreground-secondary mt-2">
          Share this code so others can join "{currentBoard.name}"
        </Text>
      </View>

      {inviteUrl && (
        <View className="items-center py-6 bg-background-element rounded-2xl mb-3">
          <View className="bg-foreground p-3 rounded-xl">
            <QRCode 
              data={inviteUrl}
              size={220}
              isPiecesGlued
              // pieceScale={0.9}
              pieceBorderRadius={5}
              outerEyesOptions={{ scale: 1, borderRadius: 5 }}
              color={theme.background}
            />
          </View>
          <Text className="text-xs text-foreground-secondary mt-3 text-center px-6">
            {`Or scan this code — opens Echoes and joins "${currentBoard.name}" directly`}
          </Text>
        </View>
      )}

      <SegmentedList className="mb-3">
        <SegmentedRow onPress={handleShare} centerContent>
          <Text className="text-accent-500 font-medium">Share code</Text>
        </SegmentedRow>
      </SegmentedList>

      <SegmentedList>
        <SegmentedRow onPress={handleReset} destructive centerContent>
          {isResetting ? (
            <ActivityIndicator size="small" />
          ) : (
            <Text className="text-red-500 font-medium">Reset code</Text>
          )}
        </SegmentedRow>
      </SegmentedList>
      <Text className="text-xs text-foreground-secondary text-center mt-2">
        Resetting invalidates the code above — anyone with the old one can no longer join.
      </Text>
    </ScrollView>
  );
}
