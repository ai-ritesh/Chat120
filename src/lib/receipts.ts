import { useEffect, useRef } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { collection, db, doc, limit, onSnapshot, orderBy, query, runTransaction } from './firebase';
import { showBrowserNotification } from './browserApp';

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
  activeChatId,
  visibleThrough,
  notificationsEnabled,
  blockedUsers,
  chatLabels,
}: {
  uid: string | undefined;
  chatIds: string[];
  activeChatId: string | undefined;
  visibleThrough: Timestamp | undefined;
  notificationsEnabled: boolean;
  blockedUsers?: string[];
  chatLabels?: Record<string, string>;
}) {
  const idsKey = JSON.stringify(chatIds);
  const startedAtRef = useRef(Date.now());
  const initializedChatsRef = useRef(new Set<string>());
  const notifiedIdsRef = useRef(new Set<string>());
  const activeChatRef = useRef(activeChatId);
  const notificationsRef = useRef(notificationsEnabled);
  const blockedRef = useRef(blockedUsers);
  const labelsRef = useRef(chatLabels);

  activeChatRef.current = activeChatId;
  notificationsRef.current = notificationsEnabled;
  blockedRef.current = blockedUsers;
  labelsRef.current = chatLabels;

  useEffect(() => {
    startedAtRef.current = Date.now();
    initializedChatsRef.current.clear();
    notifiedIdsRef.current.clear();
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const ids: string[] = JSON.parse(idsKey);
    const activeSet = new Set(ids);
    for (const known of Array.from(initializedChatsRef.current)) {
      if (!activeSet.has(known)) initializedChatsRef.current.delete(known);
    }

    const listeners = ids.map(id => onSnapshot(
      query(collection(db, 'chats', id, 'messages'), orderBy('createdAt', 'desc'), limit(1)),
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const latestDoc = snapshot.docs[0];
        const firstLoadForChat = !initializedChatsRef.current.has(id);
        initializedChatsRef.current.add(id);

        if (!latestDoc) return;
        const through = latestDoc.get('createdAt') as Timestamp | undefined;
        if (through?.toMillis) {
          void advanceReceipt(id, uid, through, false).catch(() => {});
        }

        const senderId = latestDoc.get('senderId') as string | undefined;
        const senderName = latestDoc.get('senderName') as string | undefined;
        const deletedForEveryone = Boolean(latestDoc.get('deletedForEveryone'));
        const createdMs = through?.toMillis ? through.toMillis() : 0;

        if (!senderId || senderId === uid || deletedForEveryone) {
          notifiedIdsRef.current.add(latestDoc.id);
          return;
        }
        if (blockedRef.current?.includes(senderId)) {
          notifiedIdsRef.current.add(latestDoc.id);
          return;
        }

        const isFreshMessage = !firstLoadForChat || createdMs >= startedAtRef.current - 3000;
        if (notifiedIdsRef.current.has(latestDoc.id)) return;
        notifiedIdsRef.current.add(latestDoc.id);

        if (
          isFreshMessage &&
          notificationsRef.current &&
          (document.visibilityState !== 'visible' || !document.hasFocus() || activeChatRef.current !== id)
        ) {
          const chatTitle = labelsRef.current?.[id];
          const title = chatTitle && senderName && chatTitle !== senderName
            ? `${senderName} · ${chatTitle}`
            : (senderName || chatTitle || 'Chat120');
          void showBrowserNotification({
            title,
            body: 'Sent you a message',
            chatId: id,
            tag: `chat120-${id}`,
          });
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
