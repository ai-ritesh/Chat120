import { useEffect } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { collection, db, doc, limit, onSnapshot, orderBy, query, runTransaction } from './firebase';

async function advanceReceipt(chatId: string, uid: string, through: Timestamp, read: boolean) {
  const ref = doc(db, 'chats', chatId);
  await runTransaction(db, async transaction => {
    const current = await transaction.get(ref);
    const chat = current.data();
    if (!chat?.participants?.includes(uid)) return;
    const updates: Record<string, Timestamp> = {};
    if ((chat.deliveredThrough?.[uid]?.toMillis() ?? 0) < through.toMillis()) updates[`deliveredThrough.${uid}`] = through;
    if (read && (chat.readThrough?.[uid]?.toMillis() ?? 0) < through.toMillis()) updates[`readThrough.${uid}`] = through;
    if (Object.keys(updates).length) transaction.update(ref, updates);
  });
}

export function receiptStatus(sentAt: Timestamp, recipients: string[], delivered: Record<string, Timestamp> = {}, read: Record<string, Timestamp> = {}) {
  if (!sentAt?.toMillis || !recipients.length) return 'Sent';
  const everyoneReached = (receipts: Record<string, Timestamp>) => recipients.every(uid =>
    (receipts[uid]?.toMillis() ?? 0) >= sentAt.toMillis());
  return everyoneReached(read) ? 'Read' : everyoneReached(delivered) ? 'Delivered' : 'Sent';
}

export function useChatReceipts(uid: string | undefined, chatIds: string[], activeChatId: string | undefined, visibleThrough: Timestamp | undefined) {
  const idsKey = JSON.stringify(chatIds);
  useEffect(() => {
    if (!uid) return;
    const ids: string[] = JSON.parse(idsKey);
    const listeners = ids.map(id => onSnapshot(
      query(collection(db, 'chats', id, 'messages'), orderBy('createdAt', 'desc'), limit(1)),
      { includeMetadataChanges: true },
      snapshot => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const through = snapshot.docs[0]?.get('createdAt');
        if (through?.toMillis) void advanceReceipt(id, uid, through, false).catch(() => {});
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
