import { initializeApp } from 'firebase/app';
import {
  deleteUser,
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

/** Permanently deletes the signed-in Firebase Auth account after cloud data removal. */
export async function deleteCurrentUser(): Promise<void> {
  const current = auth.currentUser;
  if (!current) return;
  try {
    await deleteUser(current);
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    if (code === 'auth/requires-recent-login') {
      throw new Error(
        'For security, please sign out, sign back in with Google, and tap Delete account again.',
        { cause: err },
      );
    }
    throw new Error('Could not delete your Google login record. Please try again.', { cause: err });
  }
}

/** Returns a Firebase ID token for Verba's API, or null when signed out. */
export async function getAuthIdToken(forceRefresh = false): Promise<string | null> {
  try {
    return (await auth.currentUser?.getIdToken(forceRefresh)) ?? null;
  } catch {
    return null;
  }
}

let appCheckInstancePromise: Promise<{ getToken: (forceRefresh?: boolean) => Promise<{ token: string }> } | null> | null =
  null;

/**
 * Lazily initializes Firebase App Check (reCAPTCHA Enterprise) ONLY when
 * `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` is configured at build time.
 */
export async function getAppCheckToken(forceRefresh = false): Promise<string | null> {
  const siteKey = (import.meta.env?.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY as string | undefined)?.trim();
  if (!siteKey) return null;

  if (!appCheckInstancePromise) {
    appCheckInstancePromise = import('firebase/app-check')
      .then(({ getToken: fetchAppCheckToken, initializeAppCheck, ReCaptchaEnterpriseProvider }) => {
        const instance = initializeAppCheck(firebaseApp, {
          provider: new ReCaptchaEnterpriseProvider(siteKey),
          isTokenAutoRefreshEnabled: true,
        });
        return {
          getToken: (force: boolean = false): Promise<{ token: string }> =>
            fetchAppCheckToken(instance, force),
        };
      })
      .catch(() => null);
  }

  try {
    const appCheck = await appCheckInstancePromise;
    if (!appCheck) return null;
    const result = await appCheck.getToken(forceRefresh);
    return result.token || null;
  } catch {
    return null;
  }
}
