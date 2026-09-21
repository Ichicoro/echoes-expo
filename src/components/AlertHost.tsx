// iOS and web keep their platform dialogs (see `src/lib/alert.ts`), so there is nothing to
// render for them. The Android implementation lives in `AlertHost.android.tsx`.
export function AlertHost() {
  return null;
}
