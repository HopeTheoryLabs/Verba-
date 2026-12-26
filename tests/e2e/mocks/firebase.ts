import type { User } from 'firebase/auth';

const STORAGE_KEY = 'verba_e2e_user';

const listeners = new Set<(user: User | null) => void>();

function readStoredUser(): User | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { uid: string; email: string; displayName: string };
    return {
      uid: parsed.uid,
      email: parsed.email,
      displayName: parsed.displayName,
      emailVerified: true,
      getIdToken: async () => 'e2e.test.token',
    } as unknown as User;
  } catch {
    return null;
  }
}

let currentUser: User | null = typeof window !== 'undefined' ? readStoredUser() : null;

function notify(): void {
  for (const listener of listeners) {
    listener(currentUser);
  }
}

export const firebaseApp = {} as never;
export const firestoreDatabaseId = 'e2e-db';
export const auth = {
  get currentUser() {
    return currentUser;
  },
} as never;

export function subscribeToAuth(listener: (user: User | null) => void): () => void {
  listeners.add(listener);
  queueMicrotask(() => listener(currentUser));
  return () => {
    listeners.delete(listener);
  };
}

export async function signInWithGoogle(): Promise<boolean> {
  const fake = {
    uid: 'e2e-user-1',
    email: 'tester@verba.test',
    displayName: 'Verba Tester',
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fake));
  currentUser = {
    ...fake,
    emailVerified: true,
    getIdToken: async () => 'e2e.test.token',
  } as unknown as User;
  notify();
  return true;
}

export async function signOutUser(): Promise<void> {
  window.localStorage.removeItem(STORAGE_KEY);
  currentUser = null;
  notify();
}

export async function deleteCurrentUser(): Promise<void> {
  window.localStorage.removeItem(STORAGE_KEY);
  currentUser = null;
  notify();
}

export async function getAuthIdToken(): Promise<string | null> {
  return currentUser ? 'e2e.test.token' : null;
}

export async function getAppCheckToken(): Promise<string | null> {
  return null;
}
