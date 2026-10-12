import { useToast } from '@/components/ToastProvider';
import BottomSheet, { BottomSheetScrollView, BottomSheetView } from '@/components/ui/bottom-sheet';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { Pressable, Text, TextInput, View } from '@/tw';
import type { ExpenseCategory } from '@/types';
import { EmojiKeyboard, type EmojiType } from '@softwhere-uz/react-native-emoji-keyboard';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  type ScrollView as RNScrollView,
  type TextInput as RNTextInput,
} from 'react-native';

const QUICK_EMOJIS = [
  '🍔', '🛒', '🚗', '🏠', '💡', '🎉',
  '🎬', '👕', '💊', '✈️', '🎓', '🐾',
  '🎁', '📱', '💇', '🏋️', '⚽', '🍺',
  '☕', '🚕', '🧾', '💰', '🛠️', '📚',
];

interface CreateCategorySheetProps {
  visible: boolean;
  onClose: () => void;
  onCreated?: (category: ExpenseCategory) => void;
  /** When set, the sheet edits this category in place instead of creating a new one. */
  category?: ExpenseCategory;
}

/**
 * Reusable bottom sheet for creating or editing an expense category (emoji + name)
 * scoped to the current board.
 */
export function CreateCategorySheet({ visible, onClose, onCreated, category }: CreateCategorySheetProps) {
  const { t } = useTranslation('board');
  const theme = useTheme();
  const colorScheme = useResolvedThemeMode();
  const { show: showToast } = useToast();
  const createExpenseCategory = useBoardStore((s) => s.createExpenseCategory);
  const updateExpenseCategory = useBoardStore((s) => s.updateExpenseCategory);

  const scrollRef = useRef<RNScrollView>(null);
  const nameInputRef = useRef<RNTextInput>(null);

  const [name, setName] = useState(category?.name ?? '');
  const [emoji, setEmoji] = useState(category?.emoji ?? '💰');
  const [isSaving, setIsSaving] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [showEmojiKeyboard, setShowEmojiKeyboard] = useState(false);
  // Mirrors `category`, but only while the sheet is open — the caller clears
  // `category` as soon as it closes the sheet, which would otherwise flash
  // the title/button back to "create" mode during the close animation.
  const [activeCategory, setActiveCategory] = useState(category);

  // Reset the form whenever the sheet opens (adjusting state during render
  // instead of an effect, so there's no stale-form flash).
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setName(category?.name ?? '');
      setEmoji(category?.emoji ?? '💰');
      setActiveCategory(category);
    }
  }

  const isEditing = !!activeCategory;

  const isValid = name.trim().length > 0 && emoji.trim().length > 0;

  function handleClose() {
    if (isSaving) return;
    Keyboard.dismiss();
    onClose();
  }

  async function handleSave() {
    if (isSaving || !isValid) return;
    setIsSaving(true);
    haptics.medium();
    try {
      const saved = activeCategory
        ? await updateExpenseCategory(activeCategory.id, { name: name.trim(), emoji: emoji.trim() })
        : await createExpenseCategory({ name: name.trim(), emoji: emoji.trim() });
      haptics.success();
      showToast(isEditing ? t('category.updated') : t('category.created'), 'success');
      onCreated?.(saved);
      onClose();
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsSaving(false);
    }
  }

  function toggleEmojiKeyboard() {
    if (isSaving) return;
    const opening = !showEmojiKeyboard;
    if (opening) {
      // The name field autoFocuses on open, so the OS keyboard is likely still up —
      // without dismissing it, KeyboardAvoidingView's own push stacks with our
      // manual scroll below and shoves everything off-screen.
      Keyboard.dismiss();
    }
    setShowEmojiKeyboard(opening);
    if (opening) {
      // Wait a frame for the keyboard to actually lay out before scrolling to it.
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }

  function handleEmojiSelected(selected: EmojiType) {
    haptics.light();
    setEmoji(selected.emoji);
    setShowEmojiKeyboard(false);
    nameInputRef.current?.focus();
  }

  const inputKey = visible ? 'open' : 'closed';

  return (
    <BottomSheet
      index={visible ? 0 : -1}
      onClose={handleClose}
      enablePanDownToClose={!isSaving}
      backgroundStyle={{ backgroundColor: theme.background }}
      handleComponent={null}
    >
      <BottomSheetView>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <BottomSheetScrollView
            ref={scrollRef}
            className={Platform.select({ ios: 'px-4 pt-5 pb-8', default: 'px-4 pb-6 pt-4' })}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="flex-row items-center mb-4">
              <View className="flex-1">
                <Pressable onPress={handleClose} disabled={isSaving} hitSlop={8}>
                  <Text className={`text-[17px] ${isSaving ? 'text-foreground-secondary' : 'text-foreground'}`}>
                    {t('common:cancel')}
                  </Text>
                </Pressable>
              </View>
              <Text className="text-[17px] font-semibold text-foreground text-center">
                {isEditing ? t('category.editTitle') : t('category.newTitle')}
              </Text>
              <View className="flex-1">
                <Pressable
                  onPress={handleSave}
                  disabled={isSaving || !isValid}
                  hitSlop={8}
                  className="flex items-end"
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color={theme.accent} />
                  ) : (
                    <Text
                      className={`text-[17px] font-semibold ${
                        isValid ? 'text-foreground' : 'text-foreground-secondary'
                      }`}
                    >
                      {t('common:save')}
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>

            <View className="items-center mb-4">
              <Pressable
                onPress={toggleEmojiKeyboard}
                disabled={isSaving}
                className="w-16 h-16 rounded-full bg-background-selected items-center justify-center overflow-hidden"
              >
                <Text style={{ fontSize: 32 }}>{emoji}</Text>
              </Pressable>
              <Text className="text-sm text-foreground-secondary mt-2">{t('category.emojiHint')}</Text>
            </View>

            <View className="flex-row flex-wrap justify-center gap-2 mb-5">
              {QUICK_EMOJIS.map((e) => (
                <Pressable
                  key={e}
                  onPress={() => {
                    haptics.light();
                    setEmoji(e);
                    nameInputRef.current?.focus()
                  }}
                  disabled={isSaving}
                  className={`w-11 h-11 rounded-full items-center justify-center`}
                  style={emoji === e ? { backgroundColor: `${theme.accent}33` } : { backgroundColor: theme.backgroundElement }}
                >
                  <Text style={{ fontSize: 22 }}>{e}</Text>
                </Pressable>
              ))}
            </View>

            {showEmojiKeyboard && (
              <View className="mb-5 rounded-2xl overflow-hidden" style={{ height: 320 }}>
                <EmojiKeyboard
                  onEmojiSelected={handleEmojiSelected}
                  colorScheme={colorScheme}
                  defaultHeight="100%"
                  disableSafeArea
                  theme={{
                    container: theme.background,
                    header: theme.text,
                    category: {
                      icon: theme.textSecondary,
                      iconActive: theme.accent,
                      container: theme.background,
                      containerActive: `${theme.accent}22`,
                    },
                    search: {
                      background: theme.backgroundElement,
                      text: theme.text,
                      placeholder: theme.textSecondary,
                      icon: theme.textSecondary,
                    },
                    emoji: {
                      selected: theme.accentContainer,
                    },
                  }}
                />
              </View>
            )}

            <SegmentedList>
              <SegmentedRow>
                <TextInput
                  ref={nameInputRef}
                  key={`name-${inputKey}`}
                  autoFocus={visible}
                  // No background of its own — the row is the surface. Painting one here
                  // draws a second box inside the row, offset by the row's padding.
                  style={{
                    color: theme.text,
                    includeFontPadding: false,
                    paddingVertical: 0,
                    textAlignVertical: 'center',
                  }}
                  placeholder={t('category.namePlaceholder')}
                  placeholderTextColor="#999"
                  value={name}
                  minimumFontSize={17}
                  onChangeText={setName}
                  onFocus={() => setShowEmojiKeyboard(false)}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleSave}
                  editable={!isSaving}
                  maxLength={255}
                />
              </SegmentedRow>
            </SegmentedList>
          </BottomSheetScrollView>
        </KeyboardAvoidingView>
      </BottomSheetView>
    </BottomSheet>
  );
}
