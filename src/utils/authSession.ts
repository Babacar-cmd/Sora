import type {
  ExternalMailSessionInfo,
  PhoneBackupSessionInfo,
} from '../types/sora';

/**
 * In-memory Bearer session store for Sora's private discussion space.
 * Kept strictly in JS memory (never written to localStorage or sessionStorage).
 */
let currentAuthToken: string | null = null;
let currentGithubSessionId: string | null = null;
let currentGmailAccessToken: string | null = null;
let currentGmailUserEmail: string | null = null;
const gmailTokensByEmail = new Map<string, string>();
const imapSessionsByEmail = new Map<string, ExternalMailSessionInfo>();
const microsoftSessionsByEmail = new Map<string, ExternalMailSessionInfo>();
const archiveSessionsByEmail = new Map<string, ExternalMailSessionInfo>();
const jmapSessionsByEmail = new Map<string, ExternalMailSessionInfo>();
const phoneSessionsById = new Map<string, PhoneBackupSessionInfo>();
const unauthorizedListeners = new Set<() => void>();
const gmailSessionListeners = new Set<() => void>();

function normalizeKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@googlemail\.com$/i, '@gmail.com');
}

function notifyGmailSessionListeners(): void {
  for (const listener of gmailSessionListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export function getAuthToken(): string | null {
  return currentAuthToken;
}

export function setAuthToken(token: string | null): void {
  currentAuthToken = token && token.trim() ? token.trim() : null;
}

export function getGithubSessionId(): string | null {
  return currentGithubSessionId;
}

export function setGithubSessionId(sessionId: string | null): void {
  currentGithubSessionId =
    sessionId && sessionId.trim() ? sessionId.trim() : null;
}

export function getGmailAccessToken(email?: string): string | null {
  if (email && email.trim()) {
    const specific = gmailTokensByEmail.get(normalizeKey(email));
    if (specific) return specific;
  }
  return currentGmailAccessToken;
}

export function getGmailUserEmail(): string | null {
  return currentGmailUserEmail;
}

export function getGmailTokensMap(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of gmailTokensByEmail.entries()) {
    out[k] = v;
  }
  return out;
}

export function getConnectedGmailEmails(): string[] {
  return Array.from(gmailTokensByEmail.keys());
}

export function setGmailSession(
  accessToken: string | null,
  email: string | null
): void {
  const cleanToken =
    accessToken && accessToken.trim() ? accessToken.trim() : null;
  const cleanEmail = email && email.trim() ? email.trim().toLowerCase() : null;
  currentGmailAccessToken = cleanToken;
  currentGmailUserEmail = cleanEmail;
  if (cleanToken && cleanEmail) {
    gmailTokensByEmail.set(normalizeKey(cleanEmail), cleanToken);
  }
  notifyGmailSessionListeners();
}

export function clearGmailSession(): void {
  currentGmailAccessToken = null;
  currentGmailUserEmail = null;
  gmailTokensByEmail.clear();
  notifyGmailSessionListeners();
}

function getTargetExternalMap(
  authMethod?: ExternalMailSessionInfo['authMethod']
): Map<string, ExternalMailSessionInfo> {
  if (authMethod === 'microsoft_oauth') return microsoftSessionsByEmail;
  if (authMethod === 'archive') return archiveSessionsByEmail;
  if (authMethod === 'jmap_token') return jmapSessionsByEmail;
  return imapSessionsByEmail;
}

export function setImapSession(info: ExternalMailSessionInfo): void {
  const key = normalizeKey(info.email);
  const targetMap = getTargetExternalMap(info.authMethod);
  targetMap.set(key, {
    ...info,
    authMethod: info.authMethod ?? 'imap',
    email: info.email.trim().toLowerCase(),
  });
  notifyGmailSessionListeners();
}

export function getImapSession(email: string): ExternalMailSessionInfo | null {
  const key = normalizeKey(email);
  return (
    archiveSessionsByEmail.get(key) ??
    microsoftSessionsByEmail.get(key) ??
    jmapSessionsByEmail.get(key) ??
    imapSessionsByEmail.get(key) ??
    null
  );
}

export function getAllImapSessions(): ExternalMailSessionInfo[] {
  return [
    ...Array.from(microsoftSessionsByEmail.values()),
    ...Array.from(archiveSessionsByEmail.values()),
    ...Array.from(jmapSessionsByEmail.values()),
    ...Array.from(imapSessionsByEmail.values()),
  ];
}

function mapToSessionIdRecord(
  source: Map<string, ExternalMailSessionInfo>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [email, info] of source.entries()) {
    out[email] = info.sessionId;
  }
  return out;
}

export function getImapSessionsMap(): Record<string, string> {
  return mapToSessionIdRecord(imapSessionsByEmail);
}

export function getMicrosoftSessionsMap(): Record<string, string> {
  return mapToSessionIdRecord(microsoftSessionsByEmail);
}

export function getArchiveSessionsMap(): Record<string, string> {
  return mapToSessionIdRecord(archiveSessionsByEmail);
}

export function getJmapSessionsMap(): Record<string, string> {
  return mapToSessionIdRecord(jmapSessionsByEmail);
}

export function removeImapSession(
  email: string,
  authMethod?: ExternalMailSessionInfo['authMethod']
): void {
  const key = normalizeKey(email);
  if (authMethod) {
    getTargetExternalMap(authMethod).delete(key);
  } else {
    imapSessionsByEmail.delete(key);
    microsoftSessionsByEmail.delete(key);
    archiveSessionsByEmail.delete(key);
    jmapSessionsByEmail.delete(key);
  }
  notifyGmailSessionListeners();
}

export function setPhoneSession(info: PhoneBackupSessionInfo): void {
  phoneSessionsById.set(info.sessionId, info);
  notifyGmailSessionListeners();
}

export function getAllPhoneSessions(): PhoneBackupSessionInfo[] {
  return Array.from(phoneSessionsById.values());
}

export function getPhoneSessionIds(): string[] {
  return Array.from(phoneSessionsById.keys());
}

export function removePhoneSession(sessionId: string): void {
  phoneSessionsById.delete(sessionId);
  notifyGmailSessionListeners();
}

export function onGmailSessionChange(listener: () => void): () => void {
  gmailSessionListeners.add(listener);
  return () => {
    gmailSessionListeners.delete(listener);
  };
}

export function getAuthHeaders(
  extra: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (currentAuthToken) {
    headers.Authorization = `Bearer ${currentAuthToken}`;
  }
  if (currentGithubSessionId) {
    headers['X-GitHub-Session'] = currentGithubSessionId;
  }
  if (currentGmailAccessToken) {
    headers['X-Gmail-Token'] = currentGmailAccessToken;
    headers['X-Google-Workspace-Token'] = currentGmailAccessToken;
  }
  if (gmailTokensByEmail.size > 0) {
    headers['X-Gmail-Tokens'] = JSON.stringify(getGmailTokensMap());
  }
  if (imapSessionsByEmail.size > 0) {
    headers['X-Imap-Sessions'] = JSON.stringify(getImapSessionsMap());
  }
  if (microsoftSessionsByEmail.size > 0) {
    headers['X-Microsoft-Sessions'] = JSON.stringify(getMicrosoftSessionsMap());
  }
  if (archiveSessionsByEmail.size > 0) {
    headers['X-Archive-Sessions'] = JSON.stringify(getArchiveSessionsMap());
  }
  if (jmapSessionsByEmail.size > 0) {
    headers['X-Jmap-Sessions'] = JSON.stringify(getJmapSessionsMap());
  }
  if (phoneSessionsById.size > 0) {
    headers['X-Phone-Sessions'] = JSON.stringify(getPhoneSessionIds());
  }
  return headers;
}

export function onAuthUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function notifyAuthUnauthorized(): void {
  currentAuthToken = null;
  currentGithubSessionId = null;
  currentGmailAccessToken = null;
  currentGmailUserEmail = null;
  gmailTokensByEmail.clear();
  imapSessionsByEmail.clear();
  microsoftSessionsByEmail.clear();
  archiveSessionsByEmail.clear();
  jmapSessionsByEmail.clear();
  phoneSessionsById.clear();
  notifyGmailSessionListeners();
  for (const listener of unauthorizedListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}
