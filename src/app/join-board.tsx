import { useToast } from '@/components/Toast';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { SectionTitle } from '@/components/ui/SegmentedList';
import { ANDROID_HEADER_HEIGHT } from '@/constants/app';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { KeyboardAvoidingView, ScrollView, Text, TextInput, View } from '@/tw';
import { router, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function JoinBoardScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerHeight = insets.top + ANDROID_HEADER_HEIGHT;
  const { show: showToast } = useToast();
  const joinBoard = useBoardStore((s) => s.joinBoard);

  const [rawInput, setRawInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const code = rawInput.replace(/\D/g, '').slice(0, 9);
  const displayCode = code.match(/.{1,3}/g)?.join('–') ?? '';
  const isValid = code.length === 9;

  async function handleSubmit() {
    if (!isValid) return;
    setIsLoading(true);
    haptics.medium();
    try {
      const board = await joinBoard(code);
      haptics.success();
      showToast(`Joined "${board.name}"!`, 'success');
      router.back();
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    navigation.setOptions({
      title: 'Join Board',
      headerLeft: () => <HeaderButton onPress={() => router.back()}>Cancel</HeaderButton>,
      headerRight: () =>
        isLoading ? (
          <ActivityIndicator size="small" />
        ) : (
          <HeaderButton onPress={handleSubmit} disabled={!isValid} tone="emphasized">
            Join
          </HeaderButton>
        ),
    });
  }, [navigation, isValid, isLoading, code]);

  return (
    <View className="flex-1">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          className="flex-1 bg-background"
          contentContainerStyle={{
            padding: 16,
            paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
            paddingBottom: insets.bottom + 32,
          }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <SectionTitle first>Join code</SectionTitle>
          <View className="items-center py-6 bg-background-element rounded-2xl mb-3">
            <TextInput
              className="w-full text-4xl font-bold tracking-[6px] text-foreground font-basteleur-bold text-center"
              placeholder="000–000–000"
              placeholderTextColor="#999"
              value={displayCode}
              onChangeText={setRawInput}
              textAlign='center'
              keyboardType="number-pad"
              autoFocus
              onSubmitEditing={handleSubmit}
            />
            <Text className="text-xs text-foreground-secondary mt-2 text-center px-6">
              Ask a board member for their 9-digit invite code, found under Settings → Invite Users
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
