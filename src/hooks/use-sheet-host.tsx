import { createContext, useCallback, useContext, useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';

type SetSheet = (id: string, node: ReactNode | null) => void;

// The context value is the setter function directly, not an object wrapping it —
// `setSheet` itself is stable (useCallback([])), but `{ setSheet }` would be a new
// object every render of SheetHostProvider. Since sheets register/unregister
// through this context on virtually every open/close, a churning value identity
// meant every BottomSheet in the app (every useSheetPortal consumer) re-rendered
// on every OTHER sheet's registration change too — including itself, immediately
// after its own registration effect ran, corrupting its own just-committed state.
const SheetHostContext = createContext<SetSheet | null>(null);

// @gorhom/portal registered our BottomSheet content correctly (confirmed via
// logging — mounted:true, "rendering Portal" fires) but the content never
// actually painted, while Toast's plain-View-no-library overlay renders fine
// in the exact same spots (including above expo-router's experimental
// NativeTabs). That's the second @gorhom package to misbehave on this app's
// New Architecture/Fabric setup (after @gorhom/bottom-sheet), so rather than
// debug a third-party portal implementation further, this replicates Toast's
// own proven-working approach directly: a plain Context-registered overlay,
// no portal library involved.
export function SheetHostProvider({ children }: { children: ReactNode }) {
  const [sheets, setSheets] = useState<Record<string, ReactNode>>({});

  const setSheet = useCallback((id: string, node: ReactNode | null) => {
    setSheets((prev) => {
      if (node === null) {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: node };
    });
  }, []);

  return (
    <SheetHostContext.Provider value={setSheet}>
      {children}
      {Object.entries(sheets).map(([id, node]) => (
        <View key={id} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="box-none">
          {node}
        </View>
      ))}
    </SheetHostContext.Provider>
  );
}

// Registers `node` (or clears it, when null) into the root-level overlay
// under a stable id for the lifetime of the calling component. Runs in an
// effect, not during render — updating an ancestor's state synchronously
// during a descendant's render is what @gorhom/portal's own Portal component
// avoids too, and doing it here would just cascade into a render loop.
export function useSheetPortal(node: ReactNode | null) {
  const setSheet = useContext(SheetHostContext);
  if (!setSheet) {
    throw new Error('useSheetPortal must be used within a SheetHostProvider');
  }
  const id = useId();

  useEffect(() => {
    setSheet(id, node);
  }, [setSheet, id, node]);

  useEffect(() => {
    return () => setSheet(id, null);
  }, [setSheet, id]);
}
