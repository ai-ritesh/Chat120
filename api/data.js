import { createRemoteJWKSet, jwtVerify } from 'jose';
import { transaction } from '../server/database.js';
import { request } from '../server/store.js';
const keys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);
// Supplement platform limits with a bounded per-instance burst guard.
const buckets = new Map();
function withinBudget(uid, write) {
  const minute = Math.floor(Date.now() / 60000);
  const key = uid + (write ? '/write' : '/read');
  const prior = buckets.get(key);
  const count = prior?.minute === minute ? prior.count + 1 : 1;
  if (buckets.size >= 8192 && !prior) buckets.delete(buckets.keys().next().value);
  buckets.set(key, { minute, count });
  return count <= (write ? 480 : 3600);
}
export async function POST(req) {
  const send = (body, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
  const project = process.env.FIREBASE_PROJECT_ID;
  if (!project || !process.env.DATABASE_URL) return send({ code: 'setup-required' }, 503);
  let user;
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['RS256'],
      issuer: 'https://securetoken.google.com/' + project,
      audience: project,
      requiredClaims: ['sub', 'exp', 'iat', 'auth_time'],
    });
    if (
      !payload.sub ||
      payload.iat > Date.now() / 1000 + 60 ||
      payload.auth_time > Date.now() / 1000 + 60
    )
      throw Error();
    user = payload.sub;
  } catch {
    return send({ code: 'unauthenticated' }, 401);
  }
  try {
    if (Number(req.headers.get('content-length')) > 3500000) return send({ code: 'too-large' }, 413);
    const input = await req.json();
    if (!['read', 'commit'].includes(input?.action)) return send({ code: 'invalid-request' }, 400);
    if (!withinBudget(user, input.action === 'commit')) return send({ code: 'rate-limited' }, 429);
    return send(await transaction((sql) => request(sql, user, input), input.action !== 'read'));
  } catch (e) {
    if (e.reason)
      return send(
        { code: e.reason },
        e.reason === 'aborted' ? 409 : e.reason === 'storage-full' ? 507 : 403,
      );
    console.error('Neon request failed', e.code ?? 'invalid input');
    return send({ code: 'unavailable' }, 503);
  }
}
