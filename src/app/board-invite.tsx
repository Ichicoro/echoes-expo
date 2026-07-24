import { useToast } from '@/components/Toast';
import { HeaderCloseButton } from '@/components/ui/HeaderCloseButton';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { SHOW_QR_CODE_LOGO } from '@/constants/app';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import { BlurTargetView } from 'expo-blur';
import * as Linking from 'expo-linking';
import { router, useNavigation } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, View as RNView, Share } from 'react-native';
import QRCode from 'react-native-qrcode-styled';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BoardInviteScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);
  const { show: showToast } = useToast();
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const resetJoinCode = useBoardStore((s) => s.resetJoinCode);

  const [isResetting, setIsResetting] = useState(false);

  const inviteUrl = currentBoard
    ? Linking.createURL('join-board', { queryParams: { code: currentBoard.join_code } })
    : null;

  useEffect(() => {
    navigation.setOptions({
      title: 'Invite Users',
      headerLeft: () => <HeaderCloseButton onPress={() => router.back()} />,
      ...headerStyle,
    });
  }, [navigation, headerStyle]);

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
    <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        padding: 16,
        paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
        paddingBottom: insets.bottom + 32,
      }}
      contentInsetAdjustmentBehavior="automatic"
    >
      {/* <SectionTitle first>Join code</SectionTitle> */}
      <SegmentedList className="mb-3">
        <SegmentedRow centerContent>
          <View className="items-center pt-3 pb-2">
            <Text className="text-4xl font-bold tracking-[6px] text-foreground font-basteleur-bold" selectable>
              {currentBoard.join_code.slice(0, 3)}–{currentBoard.join_code.slice(3, 6)}–{currentBoard.join_code.slice(6, 9)}
            </Text>
            <Text className="text-xs text-foreground-secondary mt-2">
              {/* eslint-disable-next-line react/no-unescaped-entities */}
              Share this code so others can join "{currentBoard.name}"
            </Text>
          </View>
        </SegmentedRow>
        </SegmentedList>
        {inviteUrl && <SegmentedList className="mb-3">
        <SegmentedRow centerContent>
          <View className="items-center pt-3 bg-background-element rounded-[20px] mb-3">
            <View className="bg-foreground p-3 rounded-xl">
              <QRCode
                data={inviteUrl}
                size={220}
                logo={SHOW_QR_CODE_LOGO ? {
                  href: require('@/assets/echoes/echoes.png'),
                  scale: 5,
                  padding: 5
                } : undefined}
                isPiecesGlued
                pieceBorderRadius={5}
                outerEyesOptions={{ scale: 1, borderRadius: 5 }}
                color={theme.background}
              />
            </View>
            <Text className="text-xs text-foreground-secondary mt-6 text-center px-6">
              {`Or scan this code — opens Echoes and joins "${currentBoard.name}" directly`}
            </Text>
          </View>
        </SegmentedRow>
      </SegmentedList>}

      <SegmentedList className="mb-3">
        <SegmentedRow onPress={handleShare} centerContent>
          <Text className="text-accent font-medium">Share code</Text>
        </SegmentedRow>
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
    </BlurTargetView>
  );
}
