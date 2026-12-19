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

function writeNotificationPreference(uid: string, enabled: boolean) {
  try {
    if (enabled) {
      localStorage.setItem(notificationPrefKey(uid), 'true');
    } else {
      localStorage.removeItem(notificationPrefKey(uid));
    }
  } catch {
    // Ignore storage restrictions.
  }
}

export async function setMessageNotifications(uid: string, enabled: boolean, interactive = true): Promise<boolean> {
  const authUid = auth.currentUser?.uid;
  if (!authUid) return false;
  const device = doc(db, 'pushDevices', authUid);

  if (!enabled) {
    writeNotificationPreference(uid, false);
    await deleteDoc(device).catch(() => {});
    return false;
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    if (interactive) throw new Error('Browser notifications are unavailable in this browser.');
    return false;
  }

  if (!interactive) {
    if (Notification.permission !== 'granted') return false;
    if (readNotificationPreference(uid)) return true;
    return await getDoc(device).then(snap => snap.exists()).catch(() => false);
  }

  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();
  if (permission !== 'granted') {
    writeNotificationPreference(uid, false);
    return false;
  }

  writeNotificationPreference(uid, true);

  // Register FCM Web Push when VAPID key is configured so closed-tab push also works.
  const vapidKey = (import.meta as ImportMeta & { env: { VITE_FIREBASE_VAPID_KEY?: string } }).env.VITE_FIREBASE_VAPID_KEY;
  if (vapidKey && 'serviceWorker' in navigator) {
    try {
      const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
      if (await isSupported()) {
        const swReg = await registerBrowserApp();
        const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: swReg });
        if (token && auth.currentUser?.uid === authUid) {
          await setDoc(device, { uid, token, updatedAt: serverTimestamp() });
        }
      }
    } catch (error) {
      console.warn('FCM push registration skipped; using active browser notifications:', error);
    }
  }

  return true;
}

export async function showBrowserNotification({
  title,
  body,
  chatId,
  tag,
}: {
  title: string;
  body: string;
  chatId?: string;
  tag?: string;
}) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  const notificationTag = tag || `chat120-${chatId || 'alert'}`;
  const options: NotificationOptions = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: notificationTag,
    data: { chatId },
  };

  if ('serviceWorker' in navigator) {
    try {
      const swReg = await registerBrowserApp();
      await swReg.showNotification(title, options);
      return;
    } catch {
      // Fall back to direct Notification API below.
    }
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      if (chatId) {
        window.dispatchEvent(new CustomEvent('chat120-open-chat', { detail: { chatId } }));
      }
      notification.close();
    };
  } catch {
    // Ignore environments where direct Notification constructor is disallowed.
  }
}
