import type { AlertButton } from 'react-native';

/**
 * Backing store for the Android confirmation dialog.
 *
 * `Alert.alert` is imperative and gets called from anywhere (event handlers, catch blocks,
 * other alerts' button handlers), but the replacement dialog is a React component that has to
 * live inside the providers. So calls land in this module-level queue and the mounted
 * `AlertHost` renders the front of it. Two prompts fired back to back — `board-settings`'
 * `confirmTwice` raises the second from the first's `onPress` — queue rather than clobber.
 */
export interface AlertRequest {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
}

type Listener = (queue: AlertRequest[]) => void;

let queue: AlertRequest[] = [];
const listeners = new Set<Listener>();
let nextId = 1;

function emit() {
  for (const listener of listeners) listener(queue);
}

export function subscribeToAlerts(listener: Listener) {
  listeners.add(listener);
  listener(queue);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether an `AlertHost` is mounted to render these — see the fallback in `alert.android.ts`. */
export function hasAlertHost() {
  return listeners.size > 0;
}

export function enqueueAlert(title: string, message?: string, buttons?: AlertButton[]) {
  queue = [
    ...queue,
    // RN's own dialog shows a lone "OK" when a call passes no buttons at all.
    { id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] },
  ];
  emit();
}

export function dequeueAlert(id: number) {
  const next = queue.filter((request) => request.id !== id);
  if (next.length === queue.length) return;
  queue = next;
  emit();
}
