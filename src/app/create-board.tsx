import { useToast } from '@/components/Toast';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { ANDROID_HEADER_HEIGHT } from '@/constants/app';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { KeyboardAvoidingView, ScrollView, Text, TextInput, View } from '@/tw';
import { router, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function CreateBoardScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerHeight = insets.top + ANDROID_HEADER_HEIGHT;
  const { show: showToast } = useToast();
  const createBoard = useBoardStore((s) => s.createBoard);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);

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
      showToast('Board created!', 'success');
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
      title: 'New Board',
      headerLeft: () => <HeaderButton onPress={() => router.back()}>Cancel</HeaderButton>,
      headerRight: () =>
        isLoading ? (
          <ActivityIndicator size="small" />
        ) : (
          <HeaderButton onPress={handleSubmit} disabled={!isValid} tone="emphasized">
            Save
          </HeaderButton>
        ),
    });
  }, [navigation, isValid, isLoading, name, description]);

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
          keyboardDismissMode="on-drag"
        >
          <SectionTitle first>Board details</SectionTitle>
          <SegmentedList>
            <SegmentedRow
              trailing={
                <TextInput
                  className="text-foreground min-w-[200px] text-right"
                  placeholder="Name"
                  placeholderTextColor="#999"
                  value={name}
                  onChangeText={setName}
                  returnKeyType="next"
                  autoCorrect={false}
                  autoFocus
                />
              }
            >
              <Text className="text-foreground">Name</Text>
            </SegmentedRow>
            <SegmentedRow
              trailing={
                <TextInput
                  className="text-foreground min-w-[200px] text-right"
                  placeholder="Description (optional)"
                  placeholderTextColor="#999"
                  value={description}
                  onChangeText={setDescription}
                  returnKeyType="done"
                />
              }
            >
              <Text className="text-foreground">Description</Text>
            </SegmentedRow>
          </SegmentedList>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
