import { EditFieldSheet } from '@/components/EditFieldSheet';
import { useToast } from '@/components/ToastProvider';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { HeaderCloseButton, useNeedsSheetCloseButton } from '@/components/ui/HeaderCloseButton';
import { useHasVerticalBar, VerticalBarHeaderActions } from '@/components/ui/VerticalBarHeaderActions';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import { router, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type EditingSheet = 'name' | 'description' | null;

export default function CreateBoardScreen() {
  const { t } = useTranslation('board');
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const theme = useTheme();
  const { show: showToast } = useToast();
  const createBoard = useBoardStore((s) => s.createBoard);
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [editingSheet, setEditingSheet] = useState<EditingSheet>(null);

  const isValid = name.trim().length > 0;

  async function handleSubmit() {
    if (!isValid) return;
    setIsLoading(true);
    haptics.medium();
    try {
      await createBoard({
        name: name.trim(),
        description: description.trim() || undefined,
      });
      haptics.success();
      showToast(t('create.created'), 'success');
      router.back();
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsLoading(false);
    }
  }

  const needsCloseButton = useNeedsSheetCloseButton();
  const hasVerticalBar = useHasVerticalBar();

  useEffect(() => {
    navigation.setOptions({
      title: t('create.title'),
      // Undefined on iPhone, where this is a push: the native back button takes over.
      headerLeft: needsCloseButton ? () => <HeaderCloseButton onPress={() => router.back()} /> : undefined,
      // With a vertical bar this is a native item instead (VerticalBarHeaderActions below).
      headerRight: hasVerticalBar ? undefined : () =>
        isLoading ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : (
          <HeaderButton onPress={handleSubmit} disabled={!isValid} tone="emphasized">
            {t('common:save')}
          </HeaderButton>
        ),
      ...headerStyle,
      ...scrollHeaderOptions,
    });
  }, [navigation, isValid, isLoading, name, description, headerStyle, scrollHeaderOptions, t, handleSubmit, needsCloseButton, hasVerticalBar]);

  return (
    <View className="flex-1">
      {hasVerticalBar && (
        <VerticalBarHeaderActions
          submit={{ label: t('common:save'), onPress: handleSubmit, disabled: !isValid, loading: isLoading }}
        />
      )}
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
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle first>{t('create.details')}</SectionTitle>
        <SegmentedList>
          <SegmentedRow
            leading={<Text className="text-foreground">{t('create.name')}</Text>}
            trailing={
              <View className="flex-row items-center gap-2">
                <Text className="text-foreground-secondary max-w-40" numberOfLines={1}>
                  {name.trim()}
                </Text>
                <Chevron />
              </View>
            }
            onPress={() => setEditingSheet('name')}
          />
          <SegmentedRow
            leading={<Text className="text-foreground">{t('create.description')}</Text>}
            trailing={
              <View className="flex-row items-center gap-2">
                <Text className="text-foreground-secondary max-w-40" numberOfLines={1}>
                  {description.trim()}
                </Text>
                <Chevron />
              </View>
            }
            onPress={() => setEditingSheet('description')}
          />
        </SegmentedList>
      </ScrollView>
      </FrostedHeaderFrame>

      <EditFieldSheet
        visible={editingSheet === 'name'}
        onClose={() => setEditingSheet(null)}
        title={t('create.name')}
        placeholder={t('create.namePlaceholder')}
        value={name}
        onSave={setName}
        successMessage={null}
      />

      <EditFieldSheet
        visible={editingSheet === 'description'}
        onClose={() => setEditingSheet(null)}
        title={t('create.description')}
        placeholder={t('create.descriptionPlaceholder')}
        value={description}
        multiline
        autoCorrect
        autoCapitalize="sentences"
        onSave={setDescription}
        successMessage={null}
      />
    </View>
  );
}
