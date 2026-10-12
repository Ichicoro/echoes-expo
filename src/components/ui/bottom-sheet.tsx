// iOS/web default. Android gets bottom-sheet.android.tsx instead — @expo/ui's
// native Android bottom sheet has a known touch-registration bug (only
// reproduces on real devices, not emulators) that gorhom's pure-JS
// implementation doesn't share.
export { default, BottomSheetView } from '@expo/ui/community/bottom-sheet';
// Android's sheet needs its scrollable body to report its offset so dragging
// anywhere can dismiss it; here a plain (className-aware) ScrollView does.
export { ScrollView as BottomSheetScrollView } from '@/tw';
export type { BottomSheetMethods, BottomSheetProps } from '@expo/ui/community/bottom-sheet';
