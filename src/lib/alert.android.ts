import { Alert as RNAlert, type AlertButton } from 'react-native';

import { enqueueAlert, hasAlertHost } from './alert-queue';

// Android's stock AlertDialog is the one piece of the app that ignores the theme entirely —
// no accent tint, no Google Sans Flex Rounded, its own corner radius. This routes the same `Alert.alert` calls
// to the in-app dialog rendered by `AlertHost` instead. iOS and web keep their platform
// dialogs (see `alert.ts`), which already look native there.
function androidAlert(title: string, message?: string, buttons?: AlertButton[]) {
  // The host mounts with the root layout. Anything fired before that — or if it ever fails to
  // mount — falls back to the system dialog rather than silently dropping the prompt.
  if (!hasAlertHost()) {
    RNAlert.alert(title, message, buttons);
    return;
  }
  enqueueAlert(title, message, buttons);
}

export const Alert = { alert: androidAlert };
