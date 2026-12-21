import { doc, writeBatch, type Firestore } from './neon';

// The server checks the session owner and removes all linked records atomically.
export async function removeAccount(db: Firestore, uid: string, authUid: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'accountSessions', authUid));
  batch.delete(doc(db, 'users', uid));
  await batch.commit();
}
