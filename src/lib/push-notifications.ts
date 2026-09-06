import { api } from '@/lib/api';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Best-effort: push delivery isn't essential to using the app, so any
// failure here (permission denied, no physical device, network error)
// should never block login/signup.
//
// `allowPrompt: false` (used for silent background refreshes, e.g. on app
// launch) only re-registers if the OS permission was already granted - it
// never triggers the system dialog. Only the explicit consent screen and the
// Settings toggle should pass `allowPrompt: true`, since each OS only lets
// you ask once before it's permanently "denied" until the user goes into
// device settings themselves.
export type PushRegistrationResult =
  | 'registered'
  | 'not-a-device'
  | 'permission-denied'
  | 'error';

export async function registerForPushNotifications({
  allowPrompt = true,
} = {}): Promise<PushRegistrationResult> {
  try {
    // No web push: there's no service worker or VAPID setup, so treat the browser
    // the way a simulator is treated.
    if (Platform.OS === 'web' || !Device.isDevice) return 'not-a-device';

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let status = existingStatus;
    if (status !== 'granted' && allowPrompt) {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return 'permission-denied';

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.pushTokens.register(token);
    return 'registered';
  } catch (err) {
    console.warn('[push-notifications] registration failed', err);
    return 'error';
  }
}
