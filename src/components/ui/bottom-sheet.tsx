// iOS/web default. Android gets bottom-sheet.android.tsx instead — @expo/ui's
// native Android bottom sheet has a known touch-registration bug (only
// reproduces on real devices, not emulators) that gorhom's pure-JS
// implementation doesn't share.
export { default, BottomSheetView } from '@expo/ui/community/bottom-sheet';
export type { BottomSheetMethods, BottomSheetProps } from '@expo/ui/community/bottom-sheet';
