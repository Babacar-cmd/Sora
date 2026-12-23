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

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

export const GMAIL_SCOPES = GOOGLE_WORKSPACE_SCOPES;

const viteEnv =
  (import.meta as { env?: Record<string, string | undefined> }).env ?? {};

const effectiveFirebaseConfig = {
  ...firebaseConfig,
  ...(viteEnv.VITE_FIREBASE_API_KEY
    ? { apiKey: String(viteEnv.VITE_FIREBASE_API_KEY) }
    : {}),
  ...(viteEnv.VITE_FIREBASE_AUTH_DOMAIN
    ? { authDomain: String(viteEnv.VITE_FIREBASE_AUTH_DOMAIN) }
    : {}),
  ...(viteEnv.VITE_FIREBASE_PROJECT_ID
    ? { projectId: String(viteEnv.VITE_FIREBASE_PROJECT_ID) }
    : {}),
  ...(viteEnv.VITE_FIREBASE_APP_ID
    ? { appId: String(viteEnv.VITE_FIREBASE_APP_ID) }
    : {}),
};

export interface FirebaseAuthorizedDomainsInfo {
  hostname: string;
  projectId: string;
  settingsUrl: string;
  oauthTestUsersUrl: string;
}

export function getFirebaseAuthorizedDomainsInfo(): FirebaseAuthorizedDomainsInfo {
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'votre-domaine';
  const projectId = effectiveFirebaseConfig.projectId || 'gen-lang-client-0008548551';
  return {
    hostname,
    projectId,
    settingsUrl: `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/authentication/settings`,
    oauthTestUsersUrl: `https://console.cloud.google.com/auth/audience?project=${encodeURIComponent(projectId)}`,
  };
}

export class GmailPopupAuthError extends Error {
  readonly code: string;
  readonly hostname: string;
  readonly firebaseProjectId: string;
  readonly authorizedDomainsUrl: string;
  readonly oauthTestUsersUrl: string;
  readonly canUseImapFallback: boolean;

  constructor(opts: {
    code: string;
    message: string;
    hostname: string;
    firebaseProjectId: string;
    authorizedDomainsUrl: string;
    oauthTestUsersUrl: string;
    canUseImapFallback?: boolean;
  }) {
    super(opts.message);
    this.name = 'GmailPopupAuthError';
    this.code = opts.code;
    this.hostname = opts.hostname;
    this.firebaseProjectId = opts.firebaseProjectId;
    this.authorizedDomainsUrl = opts.authorizedDomainsUrl;
    this.oauthTestUsersUrl = opts.oauthTestUsersUrl;
    this.canUseImapFallback = Boolean(opts.canUseImapFallback);
  }
}

export function mapFirebasePopupError(
  err: unknown,
  context: 'gmail' | 'workspace' = 'gmail'
): GmailPopupAuthError {
  if (err instanceof GmailPopupAuthError) return err;
  const isWorkspace = context === 'workspace';
  const info = getFirebaseAuthorizedDomainsInfo();
  const rawCode =
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' &&
        err !== null &&
        'message' in err &&
        typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message
      : String(err || '');
  const code =
    rawCode ||
    (rawMsg.includes('auth/unauthorized-domain')
      ? 'auth/unauthorized-domain'
      : rawMsg.includes('access_denied') || rawMsg.includes('403')
      ? 'auth/access-denied'
      : rawMsg.includes('auth/popup-blocked')
      ? 'auth/popup-blocked'
      : rawMsg.includes('auth/popup-closed-by-user')
      ? 'auth/popup-closed-by-user'
      : rawMsg.includes('auth/cancelled-popup-request')
      ? 'auth/cancelled-popup-request'
      : rawMsg.includes('auth/network-request-failed')
      ? 'auth/network-request-failed'
      : 'auth/unknown');

  if (code === 'auth/unauthorized-domain') {
    return new GmailPopupAuthError({
      code,
      hostname: info.hostname,
      firebaseProjectId: info.projectId,
      authorizedDomainsUrl: info.settingsUrl,
      oauthTestUsersUrl: info.oauthTestUsersUrl,
      canUseImapFallback: !isWorkspace,
      message: isWorkspace
        ? `La connexion Google est bloquée sur « ${info.hostname} » car ce domaine n’est pas encore ajouté aux domaines autorisés de Firebase. Ajoute ce domaine dans Firebase Console puis réessaie.`
        : `La connexion Google par pop-up est bloquée sur « ${info.hostname} » car ce domaine n’est pas encore ajouté aux domaines autorisés de Firebase. Ajoutez-le dans Firebase ou connectez votre adresse immédiatement via IMAP.`,
    });
  }
  if (
    code === 'auth/access-denied' ||
    code === 'access_denied' ||
    code === 'auth/admin-restricted-operation'
  ) {
    return new GmailPopupAuthError({
      code: 'auth/access-denied',
      hostname: info.hostname,
      firebaseProjectId: info.projectId,
      authorizedDomainsUrl: info.settingsUrl,
      oauthTestUsersUrl: info.oauthTestUsersUrl,
      canUseImapFallback: !isWorkspace,
      message: isWorkspace
        ? 'Google a bloqué cette adresse (Erreur 403 : application en mode test). Ajoute ton adresse e-mail aux utilisateurs testeurs dans Google Cloud puis réessaie.'
        : 'Google a bloqué cette adresse (Erreur 403 : application en mode test). Ajoutez cette adresse e-mail aux utilisateurs testeurs dans Google Cloud, ou connectez-la directement via IMAP avec un mot de passe d’application.',
    });
  }
  if (code === 'auth/popup-blocked') {
    return new GmailPopupAuthError({
      code,
      hostname: info.hostname,
      firebaseProjectId: info.projectId,
      authorizedDomainsUrl: info.settingsUrl,
      oauthTestUsersUrl: info.oauthTestUsersUrl,
      canUseImapFallback: !isWorkspace,
      message: isWorkspace
        ? 'La fenêtre de connexion Google a été bloquée par ton navigateur. Autorise les fenêtres pop-up pour ce site puis réessaie.'
        : 'La fenêtre de connexion Google a été bloquée par votre navigateur. Autorisez les pop-ups pour ce site ou utilisez la connexion IMAP.',
    });
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return new GmailPopupAuthError({
      code,
      hostname: info.hostname,
      firebaseProjectId: info.projectId,
      authorizedDomainsUrl: info.settingsUrl,
      oauthTestUsersUrl: info.oauthTestUsersUrl,
      canUseImapFallback: !isWorkspace,
      message: isWorkspace
        ? 'La fenêtre Google a été fermée avant la fin. Si Google a affiché « Erreur 403 : access_denied », ajoute ton adresse aux utilisateurs testeurs Google Cloud.'
        : 'La fenêtre Google a été fermée avant la fin. Si Google a affiché « Erreur 403 : access_denied » (compte non testeur), ajoutez cette adresse dans les utilisateurs testeurs Google Cloud ou connectez-la via IMAP.',
    });
  }
  if (code === 'auth/network-request-failed') {
    return new GmailPopupAuthError({
      code,
      hostname: info.hostname,
      firebaseProjectId: info.projectId,
      authorizedDomainsUrl: info.settingsUrl,
      oauthTestUsersUrl: info.oauthTestUsersUrl,
      canUseImapFallback: !isWorkspace,
      message:
        'Erreur réseau lors de la connexion Google. Vérifiez votre accès internet et réessayez.',
    });
  }
  return new GmailPopupAuthError({
    code,
    hostname: info.hostname,
    firebaseProjectId: info.projectId,
    authorizedDomainsUrl: info.settingsUrl,
    oauthTestUsersUrl: info.oauthTestUsersUrl,
    canUseImapFallback: !isWorkspace,
    message:
      rawMsg && !rawMsg.startsWith('Firebase:')
        ? rawMsg
        : isWorkspace
        ? 'Impossible de finaliser la connexion Google. Vérifie que le domaine est autorisé dans Firebase et que ton compte figure parmi les utilisateurs testeurs Google Cloud.'
        : 'Impossible de finaliser la connexion Google. Si Google bloque ce compte en mode test, ajoutez-le aux utilisateurs testeurs ou utilisez la connexion IMAP.',
  });
}

let firebaseAppInstance: FirebaseApp | null = null;
let firebaseAuthInstance: Auth | null = null;
let currentFirebaseUser: User | null = null;

function ensureFirebaseAuth(): Auth {
  if (!firebaseAppInstance) {
    firebaseAppInstance =
      getApps().length > 0 ? getApp() : initializeApp(effectiveFirebaseConfig);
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
  loginHint?: string,
  opts?: { context?: 'gmail' | 'workspace' }
): Promise<GmailSignedInInfo> {
  const context = opts?.context ?? 'gmail';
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

  let result;
  try {
    result = await signInWithPopup(auth, provider);
  } catch (err) {
    throw mapFirebasePopupError(err, context);
  }
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? '';
  const email = (result.user.email ?? '').trim().toLowerCase();

  if (!accessToken || !email) {
    throw new Error(
      context === 'workspace'
        ? 'Autorisation Google incomplète : aucun jeton d’accès reçu pour Meet et Calendar.'
        : 'Autorisation Gmail incomplète : aucun jeton d’accès lecture seule reçu.'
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

export async function googleSignInForWorkspace(
  loginHint?: string
): Promise<GmailSignedInInfo> {
  return googleSignInForGmail(loginHint, { context: 'workspace' });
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
