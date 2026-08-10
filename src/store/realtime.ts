import { create } from 'zustand';

// 'connecting' covers both the first attempt and every backoff wait, so the
// indicator reads as "trying" rather than flickering between states on each
// retry. 'offline' means nothing is being attempted right now: logged out,
// backgrounded, or we exhausted the retry budget and are waiting for the next
// foreground.
export type RealtimeStatus = 'connected' | 'connecting' | 'offline';

interface RealtimeState {
  status: RealtimeStatus;
  setStatus: (status: RealtimeStatus) => void;
}

// Kept out of lib/realtime.ts so the socket module stays free of React
// concerns, and separate from the board store because this is diagnostics -
// nothing in the app's data flow may branch on it. The socket is an
// optimisation; the UI must behave identically whatever this says.
export const useRealtimeStore = create<RealtimeState>((set) => ({
  status: 'offline',
  setStatus: (status) => set({ status }),
}));
