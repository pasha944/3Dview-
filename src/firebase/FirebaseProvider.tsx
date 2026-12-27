import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebaseClient';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const syncedProfileUids = new Set<string>();
const inflightProfileSync = new Map<string, Promise<void>>();

async function ensureUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  if (syncedProfileUids.has(user.uid)) return;

  const existingTask = inflightProfileSync.get(user.uid);
  if (existingTask) return existingTask;

  const path = `users/${user.uid}`;
  const task = (async () => {
    try {
      const ref = doc(db, 'users', user.uid);
      // Always check server directly so persistent cache misses never trigger a duplicate create
      const snap = await getDocFromServer(ref);
      if (!snap.exists()) {
        const rawName = (user.displayName || user.email?.split('@')[0] || 'Guest').trim();
        const displayName = rawName.slice(0, 80) || 'Guest';
        await setDoc(ref, {
          uid: user.uid,
          displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      syncedProfileUids.add(user.uid);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      // If another tab or concurrent call already created the profile, mark synced without noisy error
      if (code === 'permission-denied' || code === 'already-exists') {
        try {
          const check = await getDocFromServer(doc(db, 'users', user.uid));
          if (check.exists()) {
            syncedProfileUids.add(user.uid);
            return;
          }
        } catch {
          // Fall through to structured handler below
        }
      }
      if (code === 'unavailable') {
        // Offline right now — retry on next auth event
        return;
      }
      try {
        handleFirestoreError(err, OperationType.WRITE, path);
      } catch {
        // Profile sync failure must never block sign-in
      }
    } finally {
      inflightProfileSync.delete(user.uid);
    }
  })();

  inflightProfileSync.set(user.uid, task);
  return task;
}

function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return 'The Google sign-in window was closed before finishing. Click Sign in with Google to try again.';
  }
  if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
    return 'Another sign-in popup was already open. Please try again.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return 'Your browser blocked the sign-in popup. Allow popups for this site or open the app in a new tab, then try again.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return `This preview domain (${window.location.hostname}) is not yet authorized in Firebase Authentication. Add it under Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return 'Network connection interrupted while reaching Google sign-in. Check your connection and retry.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google sign-in is not enabled yet in your Firebase Console (Authentication → Sign-in method).';
  }
  return `Sign-in could not complete (${code || 'unknown error'}). Please try again or open the app in a new browser tab.`;
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    // Run startup connectivity probe slightly deferred so it never stalls initial render
    const probeTimer = window.setTimeout(() => {
      void testConnection();
    }, 600);

    // Guarantee authReady resolves even if third-party iframe cookies delay listener
    const readyFallback = window.setTimeout(() => {
      setAuthReady(true);
    }, 3000);

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      window.clearTimeout(readyFallback);
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void ensureUserProfile(nextUser);
      }
    });

    return () => {
      window.clearTimeout(probeTimer);
      window.clearTimeout(readyFallback);
      unsub();
    };
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      // Do NOT await profile creation — let sign-in finish instantly!
      void ensureUserProfile(result.user);
      return result.user;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo(
    () => ({
      user,
      authReady,
      authBusy,
      authError,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    }),
    [user, authReady, authBusy, authError, signInWithGoogle, signOutUser, clearAuthError],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside <FirebaseProvider>.');
  }
  return ctx;
}
