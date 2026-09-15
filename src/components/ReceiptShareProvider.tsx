import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View as RNView } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useToast } from '@/components/ToastProvider';
import { Receipt } from '@/components/ui/Receipt';
import { haptics } from '@/lib/haptics';
import { receiptSeed, registerLabels } from '@/lib/receipt';
import type { Expense } from '@/types';

/** Same width the printer used, so the shared picture looks the same. */
const PAPER_WIDTH = 320;

const ReceiptShareContext = createContext<(expense: Expense) => Promise<void>>(async () => {});

/** Shares an expense's receipt as a picture, straight from wherever it's called. */
export function useShareReceipt() {
  return useContext(ReceiptShareContext);
}

/**
 * Renders the receipt for the expense being shared underneath the whole app —
 * the screens paint over it, so it's never seen — then photographs it and
 * opens the share sheet.
 */
export function ReceiptShareProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation('receipt');
  const { show: showToast } = useToast();
  const [expense, setExpense] = useState<Expense | null>(null);
  // A plain RN view: the capture host has to hold a ref, which the CSS `View`
  // wrapper doesn't forward.
  const paperRef = useRef<RNView>(null);
  const laidOut = useRef<(() => void) | null>(null);
  const busy = useRef(false);

  const share = useCallback(
    async (next: Expense) => {
      if (busy.current) return;
      busy.current = true;
      haptics.light();

      let uri: string | null = null;
      try {
        await new Promise<void>((resolve) => {
          laidOut.current = resolve;
          setExpense(next);
        });
        // Two frames because the capture reads the native view, which is a
        // commit behind the layout event.
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);

        const captured = await captureRef(paperRef, { format: 'png', quality: 1, result: 'tmpfile' });
        // The capture lands under a UUID; give it the receipt's own number so it
        // arrives in someone's chat as a receipt rather than as a hex string.
        const { receiptNumber } = registerLabels(receiptSeed(next.id));
        const named = new File(Paths.cache, `receipt-${receiptNumber}.png`);
        if (named.exists) named.delete();
        new File(captured).copy(named);
        uri = named.uri;
      } catch {
        showToast(t('shareFailed'), 'error');
      } finally {
        laidOut.current = null;
        setExpense(null);
      }

      try {
        if (!uri) return;
        if (!(await Sharing.isAvailableAsync())) throw new Error('sharing unavailable');
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: t('shareTitle'),
        });
      } catch {
        showToast(t('shareFailed'), 'error');
      } finally {
        busy.current = false;
      }
    },
    [showToast, t]
  );

  return (
    <ReceiptShareContext.Provider value={share}>
      {expense && (
        <RNView
          key={expense.id}
          ref={paperRef}
          collapsable={false}
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, width: PAPER_WIDTH }}
          onLayout={() => laidOut.current?.()}
        >
          <Receipt expense={expense} width={PAPER_WIDTH} showTopEdge topEdgeTorn />
        </RNView>
      )}
      {children}
    </ReceiptShareContext.Provider>
  );
}
