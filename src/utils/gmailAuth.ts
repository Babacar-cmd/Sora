import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  clearGmailSession,
  getGmailAccessToken,
  getGmailUserEmail,
  setGmailSession,
} from './authSession';

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.readonly'];

let firebaseAppInstance: FirebaseApp | null = null;
let firebaseAuthInstance: Auth | null = null;
let currentFirebaseUser: User | null = null;

function ensureFirebaseAuth(): Auth {
  if (!firebaseAppInstance) {
    firebaseAppInstance =
      getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!firebaseAuthInstance) {
    firebaseAuthInstance = getAuth(firebaseAppInstance);
  }
  return firebaseAuthInstance;
}

export interface GmailSignedInInfo {
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  accessToken: string;
}

export function initGmailAuth(
  onUserChanged?: (user: User | null) => void
): () => void {
  const auth = ensureFirebaseAuth();
  return onAuthStateChanged(auth, (user) => {
    currentFirebaseUser = user;
    if (!user) {
      clearGmailSession();
    }
    onUserChanged?.(user);
  });
}

export function getFirebaseGmailUser(): User | null {
  return currentFirebaseUser;
}

export async function googleSignInForGmail(
  loginHint?: string
): Promise<GmailSignedInInfo> {
  const auth = ensureFirebaseAuth();
  const provider = new GoogleAuthProvider();
  for (const scope of GMAIL_SCOPES) {
    provider.addScope(scope);
  }

  const customParams: Record<string, string> = {
    prompt: 'select_account',
  };
  if (loginHint && loginHint.trim().includes('@')) {
    customParams.login_hint = loginHint.trim().toLowerCase();
  }
  provider.setCustomParameters(customParams);

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? '';
  const email = (result.user.email ?? '').trim().toLowerCase();

  if (!accessToken || !email) {
    throw new Error(
      'Autorisation Gmail incomplète : aucun jeton d’accès lecture seule reçu.'
    );
  }

  currentFirebaseUser = result.user;
  setGmailSession(accessToken, email);

  return {
    email,
    displayName: result.user.displayName ?? null,
    photoUrl: result.user.photoURL ?? null,
    accessToken,
  };
}

export async function logoutGmail(): Promise<void> {
  clearGmailSession();
  currentFirebaseUser = null;
  try {
    const auth = ensureFirebaseAuth();
    await signOut(auth);
  } catch {
    // ignore signOut errors when clearing in-memory token
  }
}

export function getCachedGmailAuthState(): {
  connected: boolean;
  email: string | null;
  hasToken: boolean;
} {
  const token = getGmailAccessToken();
  const email = getGmailUserEmail();
  return {
    connected: Boolean(token && email),
    email,
    hasToken: Boolean(token),
  };
}
