import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/** The edge the system's vertical bar sits on, in the layout direction's terms. */
export type VerticalBarEdge = 'leading' | 'trailing';

interface ExpoVerticalBarModule {
  /** The last value `readEdge` saw — synchronous, but possibly stale or not yet read. */
  getEdge(): VerticalBarEdge | null;
  /** Reads the trait on the main thread (and refreshes the cache `getEdge` returns). */
  readEdge(): Promise<VerticalBarEdge | null>;
}

// Optional so the bundle still runs on a dev build that predates this module, and on
// Android/web where there is no native side.
const native =
  Platform.OS === 'ios' ? requireOptionalNativeModule<ExpoVerticalBarModule>('ExpoVerticalBar') : null;

/**
 * Where the system's vertical bar (iPhone Duo's side bar) is, or null if there is none.
 *
 * Starts from the module's cached value, so anything mounting after the first read lays out right
 * on its first render, then re-reads whenever the window dimensions change — folding and rotating,
 * the only things that move or remove the bar, both resize the window.
 */
export function useVerticalBarEdge(): VerticalBarEdge | null {
  const { width, height } = useWindowDimensions();
  const [edge, setEdge] = useState<VerticalBarEdge | null>(() => native?.getEdge() ?? null);

  useEffect(() => {
    if (!native) return;
    let cancelled = false;
    native.readEdge().then((next) => {
      if (!cancelled) setEdge(next);
    });
    return () => {
      cancelled = true;
    };
  }, [width, height]);

  return edge;
}
