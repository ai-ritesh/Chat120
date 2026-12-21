const SESSION_KEY = 'chat120_user_session';
const PREVIOUS_SESSION_KEY = 'chatwave_user_session';

export function readCachedSessionId(authUid: string): string | undefined {
  try {
    const value = localStorage.getItem(SESSION_KEY) || localStorage.getItem(PREVIOUS_SESSION_KEY);
    if (!value) return;
    const profile = JSON.parse(value);
    if (profile?.authUid === authUid && typeof profile.uid === 'string' && profile.uid && !profile.uid.includes('/')) {
      return profile.uid;
    }
  } catch {
    // Firebase Auth and the server session can restore the profile without this cache.
  }
}

export function forgetCachedProfile(authUid: string) {
  try {
    for (const key of [SESSION_KEY, PREVIOUS_SESSION_KEY]) {
      const saved = localStorage.getItem(key);
      if (saved && JSON.parse(saved)?.authUid === authUid) localStorage.removeItem(key);
    }
  } catch {
    // An inaccessible cache cannot restore a profile without server confirmation.
  }
}

export function cacheSessionProfile(profile: { uid: string }) {
  try {
    const value = JSON.stringify(profile);
    localStorage.setItem(SESSION_KEY, value);
    localStorage.setItem(PREVIOUS_SESSION_KEY, value);
  } catch {
    // A browser storage restriction must not turn a completed sign-up into an error.
  }
}

export function sessionErrorMessage(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  switch (code) {
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
    case 'auth/configuration-not-found':
      return 'Guest sign-in is unavailable. Chat120 needs Firebase Anonymous sign-in enabled.';
    case 'auth/api-key-not-valid':
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
    case 'auth/unauthorized-domain':
      return 'This Chat120 site is not authorized by its Firebase sign-in configuration.';
    case 'permission-denied':
      return 'Chat120 could not access this Neon profile.';
    case 'auth/network-request-failed':
    case 'unavailable':
    case 'deadline-exceeded':
      return 'Chat120 could not reach the server. Try again in a moment.';
    case 'auth/too-many-requests':
      return 'Firebase is limiting sign-in requests. Wait a moment before trying again.';
    case 'setup-required':
      return 'Set the Neon database URL and Firebase project ID on the server.';
    default:
      return 'Chat120 could not open your session. Try again in a moment.';
  }
}
