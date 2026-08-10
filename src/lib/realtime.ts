import * as Sentry from '@sentry/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useBoardStore, type RemoteChangeKind } from '@/store/board';
import { useRealtimeStore, type RealtimeStatus } from '@/store/realtime';

// The socket is a nudge channel: the server only ever says "board X changed,
// kind Y" and we refetch over the REST API. Nothing here is authoritative, so
// a socket that never connects (older backend, REALTIME_ENABLED off, captive
// wifi, proxy that won't upgrade) leaves the app exactly as it behaves without
// realtime - refetch on mount plus pull-to-refresh. Never gate UI on it.

const PING_INTERVAL_MS = 30_000;
const PONG_TIMEOUT_MS = 10_000;
const BASE_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
// Against a backend with no websocket route, connections fail instantly, so an
// uncapped retry loop is a battery drain. Give up after this many tries and
// wait for the next foreground to start over.
const MAX_ATTEMPTS = 8;

interface BoardChangedMessage {
  type: 'board.changed';
  // Null when the server is telling us our board *membership* changed, which
  // isn't scoped to any one board.
  board_id: string | null;
  kind: RemoteChangeKind;
}

let socket: WebSocket | null = null;
let authToken: string | null = null;
let apiBaseUrl: string | null = null;
// Whether realtime *should* be running (i.e. the user is logged in), as opposed
// to whether a socket happens to be open right now.
let enabled = false;
let attempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let pongTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSub: { remove: () => void } | null = null;

function setStatus(status: RealtimeStatus) {
  useRealtimeStore.getState().setStatus(status);
}

function breadcrumb(message: string, data?: Record<string, unknown>) {
  // Breadcrumbs, never captureException: against an older backend every single
  // connect fails, and reporting those as errors would bury real ones.
  Sentry.addBreadcrumb({ category: 'realtime', level: 'info', message, data });
}

function socketUrl(): string | null {
  if (!apiBaseUrl || !authToken) return null;
  const root = apiBaseUrl.replace(/\/+$/, '');
  const wsRoot = root.startsWith('https')
    ? `wss${root.slice(5)}`
    : root.startsWith('http')
      ? `ws${root.slice(4)}`
      : root;
  // The token goes in the query string because a websocket handshake can't
  // carry an Authorization header in every environment. The server rejects the
  // handshake outright when it's missing or invalid.
  return `${wsRoot}/ws/boards/?token=${encodeURIComponent(authToken)}`;
}

function clearTimers() {
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
  if (pongTimer) { clearTimeout(pongTimer); pongTimer = null; }
}

function closeSocket() {
  if (!socket) return;
  // Drop the handlers first: closing triggers onclose, which would otherwise
  // schedule a reconnect for a socket we're deliberately tearing down.
  socket.onopen = null;
  socket.onmessage = null;
  socket.onerror = null;
  socket.onclose = null;
  try {
    socket.close();
  } catch {
    // Already closing/closed - nothing to do.
  }
  socket = null;
}

function scheduleReconnect() {
  if (!enabled || reconnectTimer) return;
  if (attempts >= MAX_ATTEMPTS) {
    breadcrumb('giving up until next foreground', { attempts });
    setStatus('offline');
    return;
  }
  // Backoff waits still read as "connecting" - the indicator shouldn't flicker
  // to offline and back on every retry.
  setStatus('connecting');
  const delay = Math.min(BASE_BACKOFF_MS * 2 ** attempts, MAX_BACKOFF_MS);
  attempts += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    openSocket();
  }, delay);
}

function startHeartbeat() {
  if (pingTimer) clearInterval(pingTimer);
  pingTimer = setInterval(() => {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    // A TCP connection can stay "open" long after it stopped carrying traffic
    // (dozed radio, silently dropped NAT entry). Without this the app would
    // look connected while receiving nothing.
    try {
      socket.send(JSON.stringify({ action: 'ping' }));
    } catch {
      return;
    }
    if (pongTimer) clearTimeout(pongTimer);
    pongTimer = setTimeout(() => {
      breadcrumb('pong timeout, reconnecting');
      closeSocket();
      scheduleReconnect();
    }, PONG_TIMEOUT_MS);
  }, PING_INTERVAL_MS);
}

function handleMessage(raw: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  const message = parsed as { type?: string };
  if (message.type === 'pong') {
    if (pongTimer) { clearTimeout(pongTimer); pongTimer = null; }
    return;
  }
  if (message.type === 'board.changed') {
    const { board_id, kind } = parsed as BoardChangedMessage;
    useBoardStore.getState().applyRemoteChange(kind, board_id);
  }
}

function openSocket() {
  if (!enabled || socket) return;
  // Don't hold a socket open in the background: iOS suspends the app anyway and
  // the reconnect on foreground does a full refetch, which is what actually
  // repairs any state we missed.
  if (AppState.currentState !== 'active') {
    setStatus('offline');
    return;
  }

  const url = socketUrl();
  if (!url) {
    setStatus('offline');
    return;
  }

  setStatus('connecting');
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch (err) {
    breadcrumb('constructor threw', { err: String(err) });
    scheduleReconnect();
    return;
  }
  socket = ws;

  ws.onopen = () => {
    attempts = 0;
    setStatus('connected');
    breadcrumb('connected');
    // Full refetch on every connect. This is what makes missed messages a
    // non-issue - anything that changed while we were disconnected is picked up
    // here, so the socket never needs to replay history.
    useBoardStore.getState().applyRemoteChange('members', null);
    startHeartbeat();
  };

  ws.onmessage = (event) => {
    if (typeof event.data === 'string') handleMessage(event.data);
  };

  ws.onerror = () => {
    // RN surfaces connection failures here with no useful detail; onclose
    // follows and drives the retry.
    breadcrumb('socket error');
  };

  ws.onclose = (event) => {
    breadcrumb('closed', { code: event?.code });
    clearTimers();
    socket = null;
    scheduleReconnect();
  };
}

function handleAppStateChange(state: AppStateStatus) {
  if (state === 'active') {
    // Foreground is the only place the attempt counter resets, so a backend
    // that's genuinely down doesn't get hammered while the app sits idle.
    attempts = 0;
    openSocket();
    return;
  }
  clearTimers();
  closeSocket();
  setStatus('offline');
}

/** Start realtime for a logged-in user. Safe to call repeatedly. */
export function connectRealtime(token: string, baseUrl: string) {
  if (enabled && authToken === token && apiBaseUrl === baseUrl && socket) return;
  authToken = token;
  apiBaseUrl = baseUrl;
  enabled = true;
  attempts = 0;
  clearTimers();
  closeSocket();
  if (!appStateSub) {
    appStateSub = AppState.addEventListener('change', handleAppStateChange);
  }
  openSocket();
}

/** Tear everything down - called on logout, including the 401-driven one. */
export function disconnectRealtime() {
  enabled = false;
  authToken = null;
  apiBaseUrl = null;
  attempts = 0;
  clearTimers();
  closeSocket();
  setStatus('offline');
  if (appStateSub) {
    appStateSub.remove();
    appStateSub = null;
  }
}
