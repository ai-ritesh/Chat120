import { app, auth, db, deleteDoc, doc, getDoc, serverTimestamp, setDoc } from './firebase';

let registration: Promise<ServiceWorkerRegistration> | undefined;

export function registerBrowserApp() {
  registration ??= navigator.serviceWorker.register('/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .catch(error => {
      registration = undefined;
      throw error;
    });
  return registration;
}

export async function setMessageNotifications(uid: string, enabled: boolean, interactive = true) {
  const authUid = auth.currentUser?.uid;
  if (!authUid) return false;
  const device = doc(db, 'pushDevices', authUid);
  if (!enabled) {
    await deleteDoc(device);
    return false;
  }
  if (!('Notification' in window) || !('serviceWorker' in navigator)) throw new Error('Browser notifications are unavailable.');
  if (!interactive && !(await getDoc(device)).exists()) return false;
  const vapidKey = (import.meta as ImportMeta & { env: { VITE_FIREBASE_VAPID_KEY?: string } }).env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) throw new Error('Browser notifications need to be configured for this site.');
  const permission = interactive ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') return false;
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
  if (!(await isSupported())) throw new Error('Browser notifications are unavailable.');
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: await registerBrowserApp() });
  if (!token) throw new Error('Could not register this browser for notifications.');
  if (auth.currentUser?.uid !== authUid) return false;
  await setDoc(device, { uid, token, updatedAt: serverTimestamp() });
  return true;
}
