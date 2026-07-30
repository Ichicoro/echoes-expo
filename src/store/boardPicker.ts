import { create } from 'zustand';

interface BoardPickerState {
  visible: boolean;
  open: () => void;
  close: () => void;
}

// Split out of BoardPickerHeader for two reasons:
// 1. The actual <BoardPicker> sheet has to render from a normal screen body,
//    not from inside the native headerTitle slot — react-navigation's
//    native-stack header content on Android appears to live outside the
//    reach of the root-level sheet overlay context, so the sheet never
//    showed when it was rendered from within the header.
// 2. BoardPickerHeader is used from multiple tab screens, and expo-router's
//    tab navigator keeps every tab mounted simultaneously — rendering
//    <BoardPicker> per-screen off a shared boolean opened two sheet
//    instances at once and crashed the app (a native JSI assertion failure
//    in Reanimated's worklets runtime, from two sets of gesture/animation
//    worklets racing each other). <BoardPicker> is now rendered exactly
//    once, in (tabs)/_layout.tsx, above the tab navigator.
export const useBoardPickerStore = create<BoardPickerState>((set) => ({
  visible: false,
  open: () => set({ visible: true }),
  close: () => set({ visible: false }),
}));
