import { Alert as RNAlert, Platform, type AlertButton } from 'react-native';

// react-native-web's Alert is a silent no-op, so on web the same call goes
// through window.confirm/alert. Same signature as RN's Alert.alert.
function webAlert(title: string, message?: string, buttons?: AlertButton[]) {
  const text = message ? `${title}\n\n${message}` : title;
  const actionable = buttons?.filter((b) => b.style !== 'cancel') ?? [];
  const cancel = buttons?.find((b) => b.style === 'cancel');

  // No button, or a single dismiss button: nothing to decide.
  if (actionable.length === 0) {
    window.alert(text);
    (buttons?.[0] ?? cancel)?.onPress?.();
    return;
  }

  // Native alerts can carry several actions; the browser only has OK/Cancel.
  // Every call site in the app is cancel + one action, so the first
  // non-cancel button is the OK. Its label goes into the prompt text since
  // the browser button can't be renamed.
  const [primary] = actionable;
  const ok = window.confirm(`${text}\n\n[OK] ${primary.text ?? 'OK'}`);
  if (ok) primary.onPress?.();
  else cancel?.onPress?.();
}

export const Alert = { alert: Platform.OS === 'web' ? webAlert : RNAlert.alert };
