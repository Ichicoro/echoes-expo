import { useToast } from '@/components/ToastProvider';
import { Alert } from '@/lib/alert';
import { HeaderCloseButton, useNeedsSheetCloseButton } from '@/components/ui/HeaderCloseButton';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { APP_NAME, DEFAULT_BASE_URL, SHOW_QR_CODE_LOGO } from '@/constants/app';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import { router, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Share } from 'react-native';
import QRCode from 'react-native-qrcode-styled';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BoardInviteScreen() {
  const { t } = useTranslation('board');
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const { show: showToast } = useToast();
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const resetJoinCode = useBoardStore((s) => s.resetJoinCode);
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  const [isResetting, setIsResetting] = useState(false);

  const inviteUrl = currentBoard ? `${DEFAULT_BASE_URL}/join?code=${currentBoard.join_code}` : null;

  const needsCloseButton = useNeedsSheetCloseButton();

  useEffect(() => {
    navigation.setOptions({
      title: t('invite.title'),
      // Undefined on iPhone, where this is a push: the native back button takes over.
      headerLeft: needsCloseButton ? () => <HeaderCloseButton onPress={() => router.back()} /> : undefined,
      ...headerStyle,
      ...scrollHeaderOptions,
    });
  }, [navigation, headerStyle, scrollHeaderOptions, t, needsCloseButton]);

  function handleReset() {
    Alert.alert(
      t('invite.resetTitle'),
      t('invite.resetMessage'),
      [
        { text: t('common:cancel'), style: 'cancel' },
        {
          text: t('invite.resetConfirm'),
          style: 'destructive',
          onPress: async () => {
            setIsResetting(true);
            try {
              await resetJoinCode();
              haptics.success();
              showToast(t('invite.resetDone'), 'success');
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
      message: t('invite.shareMessage', {
        boardName: currentBoard.name,
        appName: APP_NAME,
        code: currentBoard.join_code,
        url: inviteUrl,
      }),
    });
  }

  if (!currentBoard) return null;

  return (
    <FrostedHeaderFrame scrollOffset={scrollOffset}>
    <ScrollView
      ref={scrollRef}
      onLayout={onTabletLayout}
      className="flex-1 bg-background"
      contentContainerStyle={{
        padding: 16,
        paddingTop: contentInsetTop + 16,
        paddingBottom: insets.bottom + 32,
        ...tabletContentStyle
      }}
      contentInsetAdjustmentBehavior="automatic"
    >
      {/* <SectionTitle first>Join code</SectionTitle> */}
      <SegmentedList className="mb-3">
        <SegmentedRow centerContent>
          <View className="items-center pt-3 pb-2">
            <Text className="text-4xl tracking-[6px] text-foreground font-basteleur-bold" selectable>
              {currentBoard.join_code.slice(0, 3)}–{currentBoard.join_code.slice(3, 6)}–{currentBoard.join_code.slice(6, 9)}
            </Text>
            <Text className="text-xs text-foreground-secondary mt-2">
              {t('invite.shareHint', { boardName: currentBoard.name })}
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
              {t('invite.qrHint', { boardName: currentBoard.name, appName: APP_NAME })}
            </Text>
          </View>
        </SegmentedRow>
      </SegmentedList>}

      <SegmentedList className="mb-3">
        <SegmentedRow onPress={handleShare} centerContent>
          <Text className="font-medium" style={{ color: theme.accent }}>{t('invite.share')}</Text>
        </SegmentedRow>
        <SegmentedRow onPress={handleReset} destructive centerContent>
          {isResetting ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <Text className="text-red-500 font-medium">{t('invite.reset')}</Text>
          )}
        </SegmentedRow>
      </SegmentedList>
      <Text className="text-xs text-foreground-secondary text-center mt-2">
        {t('invite.resetHint')}
      </Text>
    </ScrollView>
    </FrostedHeaderFrame>
  );
}
