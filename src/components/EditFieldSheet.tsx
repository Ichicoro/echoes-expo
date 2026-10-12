import { useToast } from '@/components/ToastProvider';
import BottomSheet, { BottomSheetScrollView, BottomSheetView } from '@/components/ui/bottom-sheet';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { Pressable, Text, TextInput, View } from '@/tw';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { KeyboardTypeOptions, StyleProp, TextStyle } from 'react-native';
import { ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';

const VALIDATE_DEBOUNCE_MS = 400;

interface EditFieldSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  value: string;
  placeholder?: string;
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  /**
   * Rendered before/after the input (single-line only), e.g. a currency
   * symbol or unit. Strings get the default secondary text style.
   */
  prefix?: ReactNode;
  /** Extra className/style for the input text, merged over the defaults. */
  textClassName?: string;
  textStyle?: StyleProp<TextStyle>;
  suffix?: ReactNode;
  /** Blocks saving while the trimmed value is empty. */
  required?: boolean;
  onSave: (value: string) => Promise<void> | void;
  /**
   * Defaults to a generic "Saved!" from the common namespace. Pass null to
   * skip the toast entirely (e.g. when the edit only updates local draft
   * state and nothing has actually been persisted yet).
   */
  successMessage?: string | null;
  /**
   * Debounced async check run against the trimmed value whenever it differs
   * from `value`. Return an error message to block saving, or null if fine.
   * Errors thrown here (e.g. network failure) are swallowed so validation
   * fails open — the real check still happens server-side on save.
   */
  onValidate?: (value: string) => Promise<string | null>;
}

/**
 * Reusable bottom sheet for editing a single text field (username, name,
 * board title/description, etc). Handles its own save-in-flight state,
 * toasts, and haptics so callers only need to supply the field and a save
 * function that hits the API.
 */
export function EditFieldSheet({
  visible,
  onClose,
  title,
  value,
  placeholder,
  multiline,
  autoCapitalize,
  autoCorrect,
  keyboardType,
  maxLength,
  prefix,
  suffix,
  textClassName,
  textStyle,
  required,
  onSave,
  successMessage,
  onValidate,
}: EditFieldSheetProps) {
  const { t } = useTranslation('common');
  const theme = useTheme();
  const { show: showToast } = useToast();
  const [text, setText] = useState(value);
  const [isSaving, setIsSaving] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  // Result of the most recently completed async validation, keyed by the
  // exact text it was run against (so a stale result for old text is never
  // mistaken for a fresh one).
  const [lastChecked, setLastChecked] = useState<{ text: string; error: string | null } | null>(
    null,
  );

  // Snapshot the current value whenever the sheet opens (adjusting state
  // during render instead of an effect, so there's no stale-text flash).
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) setText(value);
  }

  const trimmedText = text.trim();
  const hasChanges = trimmedText !== (value ?? '').trim() && !(required && !trimmedText);
  const shouldValidate = !!onValidate && hasChanges && !!trimmedText;

  // isValidating/validationError are derived from lastChecked rather than
  // tracked as their own state, so the effect below only ever calls
  // setState from inside the debounced async callback (not synchronously in
  // the effect body).
  const isValidating = shouldValidate && lastChecked?.text !== trimmedText;
  const validationError = shouldValidate && lastChecked?.text === trimmedText ? lastChecked.error : null;

  useEffect(() => {
    if (!shouldValidate) return;
    const trimmed = trimmedText;
    const handle = setTimeout(async () => {
      try {
        const error = await onValidate!(trimmed);
        setLastChecked({ text: trimmed, error });
      } catch {
        setLastChecked({ text: trimmed, error: null });
      }
    }, VALIDATE_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [trimmedText, shouldValidate, onValidate]);

  function handleClose() {
    if (isSaving) return;
    onClose();
  }

  async function handleSave() {
    if (isSaving || !hasChanges || isValidating || validationError) return;
    setIsSaving(true);
    try {
      await onSave(text.trim());
      haptics.success();
      if (successMessage !== null) showToast(successMessage ?? t('saved'), 'success');
      onClose();
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsSaving(false);
    }
  }

  // Keying the input on `visible` forces a remount each time the sheet
  // opens, so `autoFocus` fires and the keyboard comes up automatically
  // (there's no ref forwarded through the @/tw TextInput wrapper to focus
  // imperatively).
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
            className={Platform.select({ ios: 'px-4 pt-5 pb-8', default: 'px-4 pb-6 pt-4' })}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="flex-row items-center mb-4 mx-1">
              <View className="flex-1">
                <Pressable onPress={handleClose} disabled={isSaving} hitSlop={8}>
                  <Text className={`text-[17px] ${isSaving ? 'text-foreground-secondary' : 'text-foreground'}`}>
                    {t('cancel')}
                  </Text>
                </Pressable>
              </View>
              <Text className="text-[17px] font-semibold text-foreground text-center">{title}</Text>
              <View className="flex-1">
              <Pressable
                onPress={handleSave}
                disabled={isSaving || !hasChanges || isValidating || !!validationError}
                hitSlop={8}
                className="flex items-end"
              >
                {isSaving || isValidating ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : (
                  <Text
                    className={`text-[17px] font-semibold ${
                      hasChanges && !validationError ? 'text-foreground' : 'text-foreground-secondary'
                    }`}
                  >
                    {t('save')}
                  </Text>
                )}
              </Pressable>
              </View>
            </View>

            {multiline ? (
              <View
                className="rounded-[20px] overflow-hidden bg-background-element px-4 py-3"
                style={{ borderCurve: 'continuous' }}
              >
                <TextInput
                  key={inputKey}
                  autoFocus={visible}
                  className={`text-foreground min-h-24 ${textClassName ?? ''}`}
                  style={[{ textAlignVertical: 'top' }, textStyle]}
                  placeholder={placeholder}
                  placeholderTextColor="#999"
                  value={text}
                  onChangeText={setText}
                  autoCapitalize={autoCapitalize}
                  autoCorrect={autoCorrect ?? false}
                  maxLength={maxLength}
                  editable={!isSaving}
                  multiline
                />
              </View>
            ) : (
              <SegmentedList>
                <SegmentedRow>
                  <View className="flex-row items-center gap-1">
                    {renderAffix(prefix)}
                    <TextInput
                      key={inputKey}
                      autoFocus={visible}
                      className={`text-foreground flex-1 ${textClassName ?? ''}`}
                      style={textStyle}
                      placeholder={placeholder}
                      placeholderTextColor="#999"
                      value={text}
                      onChangeText={setText}
                      autoCapitalize={autoCapitalize}
                      autoCorrect={autoCorrect ?? false}
                      keyboardType={keyboardType}
                      maxLength={maxLength}
                      editable={!isSaving}
                    />
                    {renderAffix(suffix)}
                  </View>
                </SegmentedRow>
              </SegmentedList>
            )}

            {validationError ? (
              <Text className="text-red-500 text-sm mt-2 px-1">{validationError}</Text>
            ) : null}
          </BottomSheetScrollView>
        </KeyboardAvoidingView>
      </BottomSheetView>
    </BottomSheet>
  );
}

function renderAffix(affix: ReactNode) {
  if (affix == null || affix === false) return null;
  if (typeof affix === 'string' || typeof affix === 'number') {
    return <Text className="text-foreground-secondary">{affix}</Text>;
  }
  return affix;
}
