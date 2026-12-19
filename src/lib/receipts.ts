import { useEffect, useRef } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { collection, db, doc, limit, onSnapshot, orderBy, query, runTransaction } from './firebase';
import { notificationsSince, readNotificationPreference, showBrowserNotification } from './browserApp';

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

    const listeners = ids.map(id => onSnapshot(
      query(collection(db, 'chats', id, 'messages'), orderBy('createdAt', 'desc'), limit(1)),
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const latestDoc = snapshot.docs[0];
        const firstSnapshot = !latestTimes.current.has(id);
        if (!latestDoc) {
          if (firstSnapshot) latestTimes.current.set(id, 0);
          return;
        }
        const through = latestDoc.get('createdAt') as Timestamp | undefined;
        if (!through?.toMillis || through.toMillis() < (latestTimes.current.get(id) ?? 0)) return;
        latestTimes.current.set(id, through.toMillis());
        void advanceReceipt(id, uid, through, false).catch(() => {});

        const senderId = latestDoc.get('senderId') as string | undefined;
        const senderName = latestDoc.get('senderName') as string | undefined;
        const deletedForEveryone = Boolean(latestDoc.get('deletedForEveryone'));
        const key = id + '/' + latestDoc.id;

        if (!senderId || senderId === uid || deletedForEveryone || latestDoc.get('deletedFor')?.includes(uid)) {
          notifiedIdsRef.current.add(key);
          return;
        }
        if (blockedRef.current?.includes(senderId)) {
          notifiedIdsRef.current.add(key);
          return;
        }

        // Use the last confirmed delivery from before this snapshot on Chrome restart.
        const since = notificationsSince(uid, startedAtRef.current);
        const isFreshMessage = (!firstSnapshot || through.toMillis() >= since) && through.toMillis() > (seenRef.current[id] ?? 0);
        if (notifiedIdsRef.current.has(key)) return;
        notifiedIdsRef.current.add(key);

        if (
          isFreshMessage &&
          (notificationsRef.current || readNotificationPreference(uid)) &&
          (document.visibilityState !== 'visible' || !document.hasFocus() || activeChatRef.current !== id)
        ) {
          const chatTitle = labelsRef.current?.[id];
          const title = chatTitle && senderName && chatTitle !== senderName
            ? `${senderName} · ${chatTitle}`
            : (senderName || chatTitle || 'Chat120');
          void showBrowserNotification({
            title,
            body: through.toMillis() < startedAtRef.current ? 'You have unread messages' : 'Sent you a message',
            chatId: id,
            tag: `chat120-${id}`,
          }).then(sent => { if (!sent) failureRef.current(); });
        }
      },
      error => console.warn('Could not track delivery:', error.code),
    ));

    return () => listeners.forEach(stop => stop());
  }, [uid, idsKey]);

  useEffect(() => {
    if (!uid || !activeChatId || !visibleThrough?.toMillis) return;
    const readWhenFocused = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) {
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
  }, [uid, activeChatId, visibleThrough]);
}
