import { app, auth, db, deleteDoc, doc, getDoc, serverTimestamp, setDoc } from './firebase';

let registration: Promise<ServiceWorkerRegistration> | undefined;

const notificationPrefKey = (uid: string) => `chat120_notifications_${uid}`;

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export function registerBrowserApp() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.reject(new Error('Service worker is unavailable.'));
  }
  registration ??= navigator.serviceWorker.register('/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .catch(error => {
      registration = undefined;
      throw error;
    });
  return registration;
}

export function readNotificationPreference(uid: string): boolean {
  try {
    return localStorage.getItem(notificationPrefKey(uid)) === 'true';
  } catch {
    return false;
  }
}

export function notificationsSince(uid: string, fallback: number) {
  try {
    return Number(localStorage.getItem(notificationPrefKey(uid) + '_since')) || fallback;
  } catch {
    return fallback;
  }
}

function writeNotificationPreference(uid: string, enabled: boolean) {
  try {
    if (enabled) {
      if (!readNotificationPreference(uid) || !notificationsSince(uid, 0)) {
        localStorage.setItem(notificationPrefKey(uid) + '_since', String(Date.now()));
      }
      localStorage.setItem(notificationPrefKey(uid), 'true');
    } else {
      localStorage.removeItem(notificationPrefKey(uid));
      localStorage.removeItem(notificationPrefKey(uid) + '_since');
    }
  } catch {
    // Ignore storage restrictions.
  }
}

let backgroundDevice: { authUid: string; uid: string } | undefined;

export function hasBackgroundNotifications(uid: string) {
  return backgroundDevice?.uid === uid && backgroundDevice.authUid === auth.currentUser?.uid;
}

export async function setMessageNotifications(uid: string, enabled: boolean, interactive = true): Promise<boolean> {
  const authUid = auth.currentUser?.uid;
  if (!authUid) return false;
  const device = doc(db, 'pushDevices', authUid);

  const vapidKey = (import.meta as any).env.VITE_FIREBASE_VAPID_KEY?.trim();
  const pushConfigured = vapidKey && (import.meta as any).env.VITE_CHAT120_USE_EMULATORS !== 'true';
  if (!enabled) {
    if (pushConfigured) await deleteDoc(device);
    backgroundDevice = undefined;
    writeNotificationPreference(uid, false);
    return false;
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    if (interactive) throw new Error('Browser notifications are unavailable in this browser.');
    return false;
  }

  if (!interactive) {
    if (Notification.permission !== 'granted') return false;
    if (!readNotificationPreference(uid)) {
      if (!pushConfigured) return false;
      const saved = await getDoc(device).catch(() => undefined);
      if (saved?.get('uid') !== uid) return false;
    }
  }

  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();
  if (permission !== 'granted') {
    writeNotificationPreference(uid, false);
    return false;
  }

  backgroundDevice = undefined;
  writeNotificationPreference(uid, true);

  // Register FCM Web Push when VAPID key is configured so closed-tab push also works.
  if (pushConfigured && 'serviceWorker' in navigator) {
    try {
      const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
      if (await isSupported()) {
        const swReg = await registerBrowserApp();
        const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: swReg });
        if (token && auth.currentUser?.uid === authUid) {
          if (!readNotificationPreference(uid)) return false;
          await setDoc(device, { uid, token, updatedAt: serverTimestamp() });
          backgroundDevice = { uid, authUid };
        }
      }
    } catch (error) {
      console.warn('FCM push registration skipped; using active browser notifications:', error);
    }
  }

  return true;
}

// Chrome releases the shared lock on tab close, even if the page crashes.
const viewingLock = (chatId: string) => 'chat120-viewing/' + chatId;

export function trackVisibleChat(chatId: string) {
  if (!navigator.locks) return;
  let release: (() => void) | undefined;
  const stop = () => {
    release?.();
    release = undefined;
  };
  const sync = () => {
    if (document.visibilityState !== 'visible') return stop();
    if (release) return;
    const held = new Promise<void>(resolve => { release = resolve; });
    void navigator.locks.request(viewingLock(chatId), { mode: 'shared' }, () => held).catch(stop);
  };
  sync();
  window.addEventListener('pageshow', sync);
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', sync);
  return () => {
    stop();
    window.removeEventListener('pageshow', sync);
    window.removeEventListener('pagehide', stop);
    document.removeEventListener('visibilitychange', sync);
  };
}

export async function showBrowserNotification({
  title,
  body,
  chatId,
  tag,
  sentAt,
  isViewing,
}: {
  title: string;
  body: string;
  chatId?: string;
  tag?: string;
  sentAt?: number;
  isViewing?: () => boolean;
}) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }
  // Registration can finish after the recipient has returned to this conversation.
  const suppress = async () => {
    if (isViewing?.()) return true;
    if (!chatId || !navigator.locks?.query) return false;
    const locks = await navigator.locks.query().catch(() => undefined);
    return locks?.held?.some(lock => lock.name === viewingLock(chatId));
  };
  const notificationTag = tag || `chat120-${chatId || 'alert'}`;
  const options: NotificationOptions = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: notificationTag,
    data: { chatId, sentAt },
  };

  if ('serviceWorker' in navigator) {
    try {
      const swReg = await registerBrowserApp();
      if (await suppress() || isViewing?.()) return true;
      await swReg.showNotification(title, options);
      return true;
    } catch {
      // Fall back to direct Notification API below.
    }
  }

  try {
    if (await suppress() || isViewing?.()) return true;
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      if (chatId) {
        window.dispatchEvent(new CustomEvent('chat120-open-chat', { detail: { chatId } }));
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function closeReadNotifications(chatId: string, through: number) {
  if (!('serviceWorker' in navigator)) return;
  try {
    const sw = await registerBrowserApp();
    for (const item of await sw.getNotifications()) {
      if (item.data?.chatId === chatId && item.data.sentAt <= through) item.close();
    }
  } catch {
    // Browser support for enumerating notifications varies.
  }
}
