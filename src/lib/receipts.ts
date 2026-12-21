import { useEffect, useRef } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { collection, db, doc, where, onSnapshot, orderBy, query, runTransaction } from './firebase';
import { trackVisibleChat, closeReadNotifications, notificationsSince, readNotificationPreference, showBrowserNotification } from './browserApp';

export type MessageReceipt = 'Sending' | 'Sent' | 'Delivered' | 'Read';

async function advanceReceipt(chatId: string, uid: string, through: Timestamp, read: boolean) {
  const chatRef = doc(db, 'chats', chatId);
  await runTransaction(db, async transaction => {
    const current = await transaction.get(chatRef);
    const chat = current.data();
    if (!chat?.participants?.includes(uid) || chat.archived) return;
    const updates: Record<string, Timestamp> = {};
    if ((chat.deliveredThrough?.[uid]?.toMillis() ?? 0) < through.toMillis()) {
      updates[`deliveredThrough.${uid}`] = through;
    }
    if (read && (chat.readThrough?.[uid]?.toMillis() ?? 0) < through.toMillis()) {
      updates[`readThrough.${uid}`] = through;
    }
    if (Object.keys(updates).length) transaction.update(chatRef, updates);
  });
}

export function receiptStatus(
  sentAt: Timestamp | undefined,
  recipients: string[],
  delivered: Record<string, Timestamp> = {},
  read: Record<string, Timestamp> = {},
): MessageReceipt {
  if (!sentAt?.toMillis) return 'Sending';
  if (!recipients.length) return 'Read';
  const everyoneReached = (receipts: Record<string, Timestamp>) =>
    recipients.every(uid => (receipts[uid]?.toMillis() ?? 0) >= sentAt.toMillis());
  if (everyoneReached(read)) return 'Read';
  if (everyoneReached(delivered)) return 'Delivered';
  return 'Sent';
}

export function useChatReceipts({
  uid,
  chatIds,
  seenThrough,
  activeChatId,
  visibleThrough,
  notificationsEnabled,
  onNotificationFailure,
  blockedUsers,
  chatLabels,
}: {
  uid: string | undefined;
  chatIds: string[];
  seenThrough: Record<string, number>;
  activeChatId: string | undefined;
  visibleThrough: Timestamp | undefined;
  notificationsEnabled: boolean;
  onNotificationFailure: () => void;
  blockedUsers?: string[];
  chatLabels?: Record<string, string>;
}) {
  const idsKey = JSON.stringify(chatIds);
  const startedAtRef = useRef(Date.now());
  const latestTimes = useRef(new Map<string, number>());
  const notifiedIdsRef = useRef(new Set<string>());
  const activeChatRef = useRef(activeChatId);
  const notificationsRef = useRef(notificationsEnabled);
  const blockedRef = useRef(blockedUsers);
  const seenRef = useRef(seenThrough);
  seenRef.current = seenThrough;
  const failureRef = useRef(onNotificationFailure);
  failureRef.current = onNotificationFailure;
  const labelsRef = useRef(chatLabels);

  activeChatRef.current = activeChatId;
  notificationsRef.current = notificationsEnabled;
  blockedRef.current = blockedUsers;
  labelsRef.current = chatLabels;

  useEffect(() => {
    startedAtRef.current = Date.now();
    latestTimes.current.clear();
    notifiedIdsRef.current.clear();
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const ids: string[] = JSON.parse(idsKey);
    const activeSet = new Set(ids);
    for (const known of Array.from(latestTimes.current.keys())) {
      if (!activeSet.has(known)) latestTimes.current.delete(known);
    }

    const listeners = ids.map(id => {
      // Listen from the last confirmed receipt. A limit(1) query drops bursts.
      const cursor = Math.max(seenRef.current[id] ?? 0, latestTimes.current.get(id) ?? 0);
      const messages = query(collection(db, 'chats', id, 'messages'),
        where('createdAt', '>', new Date(Math.floor(cursor))), orderBy('createdAt', 'asc'));
      let initial = true;
      return onSnapshot(messages, { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
          initial = true;
          return;
        }
        // The first server snapshot may follow cached and pending snapshots.
        const docs = initial ? snapshot.docs : snapshot.docChanges({ includeMetadataChanges: true })
          .filter(change => change.type !== 'removed').map(change => change.doc);
        const firstSnapshot = !latestTimes.current.has(id);
        initial = false;
        if (firstSnapshot) latestTimes.current.set(id, 0);
        const since = notificationsSince(uid, startedAtRef.current);
        let newest: Timestamp | undefined;
        for (const message of docs) {
          const sent = message.get('createdAt') as Timestamp | undefined;
          if (!sent?.toMillis) continue;
          const time = sent.toMillis();
          const key = id + '/' + message.id;
          if (notifiedIdsRef.current.has(key)) continue;
          notifiedIdsRef.current.add(key);
          if (!newest || time > newest.toMillis()) newest = sent;
          const sender = message.get('senderId') as string | undefined;
          if (!sender || sender === uid || blockedRef.current?.includes(sender) ||
              message.get('deletedForEveryone') || message.get('deletedFor')?.includes(uid) ||
              (firstSnapshot && time < since) || time <= (seenRef.current[id] ?? 0)) continue;
          if (!notificationsRef.current && !readNotificationPreference(uid)) continue;
          const isViewing = () => document.visibilityState === 'visible' && activeChatRef.current === id;
          if (isViewing()) continue;
          const chat = labelsRef.current?.[id];
          const name = message.get('senderName') as string | undefined;
          void showBrowserNotification({
            title: chat && name && chat !== name ? name + ' · ' + chat : name || chat || 'Chat120',
            body: 'Sent you a message',
            chatId: id,
            isViewing,
            sentAt: time,
            tag: 'chat120-' + id + '/' + message.id,
          }).then(sent => { if (!sent) failureRef.current(); });
        }
        if (newest && newest.toMillis() > Math.max(latestTimes.current.get(id) ?? 0, seenRef.current[id] ?? 0)) {
          latestTimes.current.set(id, newest.toMillis());
          void advanceReceipt(id, uid, newest, false).catch(() => {});
        }
      }, error => console.warn('Could not track delivery:', error.code));
    });

    return () => listeners.forEach(stop => stop());
  }, [uid, idsKey]);

  useEffect(() => {
    if (uid && activeChatId) return trackVisibleChat(activeChatId);
  }, [uid, activeChatId]);

  useEffect(() => {
    if (!uid || !activeChatId || !visibleThrough?.toMillis) return;
    const readWhenFocused = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) {
        void closeReadNotifications(activeChatId, visibleThrough.toMillis());
        void advanceReceipt(activeChatId, uid, visibleThrough, true).catch(() => {});
      }
    };
    readWhenFocused();
    window.addEventListener('focus', readWhenFocused);
    document.addEventListener('visibilitychange', readWhenFocused);
    return () => {
      window.removeEventListener('focus', readWhenFocused);
      document.removeEventListener('visibilitychange', readWhenFocused);
    };
  }, [uid, activeChatId, visibleThrough?.toMillis?.()]);
}
