import {
  collection, deleteDoc, deleteField, doc, getDocsFromServer, limit, query,
  updateDoc, where, writeBatch, type Firestore,
} from 'firebase/firestore';

// Keep the session usable for retries until every authored message is gone.
export async function removeAccount(db: Firestore, uid: string, authUid: string) {
  const profile = doc(db, 'users', uid);
  await updateDoc(profile, { deletingAccount: true });
  const chats = await getDocsFromServer(query(collection(db, 'chats'), where('participants', 'array-contains', uid)));
  for (const chat of chats.docs) {
    const data = chat.data();
    if (data.type === 'dm' && data.participants.length > 1 && data.requestStatus !== 'accepted') {
      if (data.requestStatus === 'pending') await deleteDoc(chat.ref);
      continue;
    }
    const authored = query(collection(chat.ref, 'messages'), where('senderId', '==', uid), limit(25));
    for (;;) {
      const page = await getDocsFromServer(authored);
      if (page.empty) break;
      for (const message of page.docs) {
        if (message.get('isChunked')) {
          const chunks = await getDocsFromServer(collection(message.ref, 'chunks'));
          for (let i = 0; i < chunks.size; i += 10) {
            const batch = writeBatch(db);
            for (const chunk of chunks.docs.slice(i, i + 10)) batch.delete(chunk.ref);
            await batch.commit();
          }
        }
        await deleteDoc(message.ref);
      }
    }
    const changes: Record<string, unknown> = {
      [`participantsDetails.${uid}`]: deleteField(),
      [`clearedAt.${uid}`]: deleteField(),
      [`readThrough.${uid}`]: deleteField(),
      [`deliveredThrough.${uid}`]: deleteField(),
      lastMessage: deleteField(),
    };
    if (data.type === 'dm') changes.name = 'Deleted account';
    await updateDoc(chat.ref, changes);
  }
  // Reserve the ID until the scheduled job finishes shared chat and call cleanup.
  const batch = writeBatch(db);
  batch.set(profile, { uid, expiresAt: 1 });
  batch.delete(doc(db, 'accountSessions', authUid));
  batch.delete(doc(db, 'pushDevices', authUid));
  await batch.commit();
}
