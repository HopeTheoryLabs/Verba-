import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// These values identify the project and are public by design. Access is controlled by
// firestore.rules and by token verification on the server.
export const firebaseApp = initializeApp(firebaseConfig);
export const firestoreDatabaseId = firebaseConfig.firestoreDatabaseId;
export const auth = getAuth(firebaseApp);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function subscribeToAuth(listener: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, listener);
}

const SIGN_IN_MESSAGES: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups and try again.',
  'auth/network-request-failed': 'Sign-in needs an internet connection. Check it and try again.',
  'auth/unauthorized-domain': 'Sign-in is not enabled for this web address yet.',
  'auth/too-many-requests': 'Too many sign-in attempts. Please wait a minute and try again.',
};

/** Returns false when the user closed the window; throws an Error with a readable message. */
export async function signInWithGoogle(): Promise<boolean> {
  try {
    await signInWithPopup(auth, googleProvider);
    return true;
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return false;
    }
    throw new Error(SIGN_IN_MESSAGES[code] ?? 'Google sign-in did not finish. Please try again.', {
      cause: err,
    });
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/** Returns a Firebase ID token for Verba's API, or null when signed out. */
export async function getAuthIdToken(forceRefresh = false): Promise<string | null> {
  try {
    return (await auth.currentUser?.getIdToken(forceRefresh)) ?? null;
  } catch {
    return null;
  }
}
