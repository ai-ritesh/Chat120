import assert from 'node:assert/strict';
import { sessionErrorMessage } from '../src/lib/sessionStorage.ts';

for (const code of ['setup-required']) {
  const message = sessionErrorMessage({ code });
  assert.match(message, /Neon database/);
  assert.doesNotMatch(message, /sign-in requests/);
}
assert.match(sessionErrorMessage({ code: 'auth/too-many-requests' }), /sign-in requests/);
assert.match(sessionErrorMessage({ code: 'permission-denied' }), /Neon profile/);
console.log('Passed database setup, sign-in limit and permission error checks.');
