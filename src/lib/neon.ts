import { Timestamp } from 'firebase/firestore';
import type { Auth } from 'firebase/auth';

type Filter = {
  field?: string;
  op?: string;
  value?: any;
  order?: string;
  direction?: string;
  limit?: number;
};
type Ref = { path: string; id: string; auth: Auth; filters?: Filter[] };
export type Firestore = Ref;
export const database = (auth: Auth): Ref => ({ auth, path: '', id: '' });
export const doc = (base: Ref, ...parts: string[]): Ref => {
  if (!parts.length) parts.push(crypto.randomUUID().replaceAll('-', '').slice(0, 20));
  return { path: [base.path, ...parts].filter(Boolean).join('/'), id: parts.at(-1)!, auth: base.auth };
};
export const collection = doc;
export const query = (ref: Ref, ...filters: Filter[]) => ({ ...ref, filters });
export const where = (field: string, op: string, value: any) => ({
  field,
  op,
  value: value instanceof Date ? value.getTime() : value,
});
export const orderBy = (order: string, direction = 'asc') => ({ order, direction });
export const limit = (limit: number) => ({ limit });
export const serverTimestamp = (): any => ({ $op: 'now' });
export const arrayUnion = (...values: any[]) => ({ $op: 'union', values });
export const arrayRemove = (...values: any[]) => ({ $op: 'remove', values });
export const deleteField = () => ({ $op: 'delete' });

async function rpc(ref: Ref, input: any) {
  const user = ref.auth.currentUser;
  if (!user) throw Object.assign(Error('Signed out'), { code: 'unauthenticated' });
  const token = await user.getIdToken();
  const response = await fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(input, function (key, value) {
      const original = this[key];
      return original instanceof Timestamp ? { $time: original.toMillis() } : value;
    }),
  });
  const data = JSON.parse(await response.text(), (_, v) =>
    Number.isSafeInteger(v?.$time) ? Timestamp.fromMillis(v.$time) : v,
  );
  if (!response.ok) {
    const message =
      data.code === 'storage-full'
        ? 'Storage is nearly full. Try a smaller file or wait for expired files to be cleared.'
        : data.code;
    throw Object.assign(Error(message), { code: data.code });
  }
  return data;
}
const snap = (ref: Ref, row?: any) => ({
  id: ref.id,
  ref,
  version: row?.version,
  exists: () => !!row,
  data: (): any => row?.body,
  get: (key: string): any => row?.body[key],
});
export async function getDoc(ref: Ref) {
  return snap(ref, (await rpc(ref, { action: 'read', path: ref.path })).rows[0]);
}
export const getDocFromServer = getDoc;
async function fetchPageSet(ref: Ref, fingerprint?: string) {
  const docs: ReturnType<typeof snap>[] = [];
  let after;
  do {
    const page = await rpc(ref, {
      action: 'read',
      path: ref.path,
      filters: ref.filters,
      after,
      fingerprint,
    });
    if (page.unchanged) return null;
    if (!after) fingerprint = page.fingerprint;
    for (const row of page.rows) docs.push(snap(doc(ref, row.path.split('/').at(-1)), row));
    after = page.next;
  } while (after);
  for (const f of ref.filters ?? []) {
    if (f.order) {
      const val = (d: any) => d.get(f.order)?.toMillis?.() ?? d.get(f.order);
      docs.sort((a, b) => (val(a) - val(b)) * (f.direction === 'desc' ? -1 : 1));
    }
    if (f.limit) docs.splice(f.limit);
  }
  return {
    docs,
    fingerprint,
    size: docs.length,
    empty: !docs.length,
    forEach: docs.forEach.bind(docs),
    metadata: { fromCache: false, hasPendingWrites: false },
    docChanges: (_options?: any) => docs.map((doc) => ({ type: 'added', doc })),
  };
}
export async function getDocs(ref: Ref) {
  return (await fetchPageSet(ref))!;
}
export const getDocsFromServer = getDocs;
export function writeBatch(db: Ref) {
  const writes: any[] = [],
    versions: Record<string, string | null> = {};
  return {
    async get(ref: Ref) {
      const s = await getDoc(ref);
      versions[ref.path] = s.version ?? null;
      return s;
    },
    set: (ref: Ref, data: any) => {
      writes.push({ mode: 'set', path: ref.path, data });
    },
    update: (ref: Ref, data: any) => {
      writes.push({ mode: 'update', path: ref.path, data });
    },
    delete: (ref: Ref) => {
      writes.push({ mode: 'delete', path: ref.path });
    },
    commit: async () => {
      if (writes.length) await rpc(db, { action: 'commit', writes, versions });
    },
  };
}
export async function runTransaction<T>(db: Ref, fn: (tx: ReturnType<typeof writeBatch>) => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    const tx = writeBatch(db),
      result = await fn(tx);
    try {
      await tx.commit();
      return result;
    } catch (e) {
      if (e.code !== 'aborted' || attempt >= 3) throw e;
    }
  }
}
export async function setDoc(ref: Ref, data: any) {
  const b = writeBatch(ref);
  b.set(ref, data);
  await b.commit();
}
export async function updateDoc(ref: Ref, data: any) {
  const b = writeBatch(ref);
  b.update(ref, data);
  await b.commit();
}
export async function deleteDoc(ref: Ref) {
  const b = writeBatch(ref);
  b.delete(ref);
  await b.commit();
}
export async function addDoc(base: Ref, data: any) {
  const ref = doc(base);
  await setDoc(ref, data);
  return ref;
}

export function onSnapshot(ref: Ref, ...args: any[]) {
  const [emit, fail] = typeof args[0] === 'function' ? args : args.slice(1);
  let fingerprint: string | undefined;
  let closed = false,
    timer: number,
    previous = '',
    delay = 2500;
  const list = ref.path.split('/').length % 2 === 1;
  const poll = async () => {
    try {
      const data = list ? await fetchPageSet(ref, fingerprint) : await getDoc(ref);
      if (data) {
        if ('docs' in data) fingerprint = data.fingerprint;
        const key =
          'docs' in data
            ? JSON.stringify(data.docs.map((d) => [d.id, d.version]))
            : String(data.version);
        if (!closed && key !== previous) {
          previous = key;
          emit(data);
        }
      }
      delay = document.hidden ? 10000 : 2500;
    } catch (e) {
      if (!closed) fail?.(e);
      delay = Math.min(60000, delay * 2);
    }
    if (!closed) timer = window.setTimeout(poll, delay);
  };
  void poll();
  return () => {
    closed = true;
    clearTimeout(timer);
  };
}
