import type { ExternalMailSessionInfo } from '../types/sora';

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

export function setImapSession(info: ExternalMailSessionInfo): void {
  const key = normalizeKey(info.email);
  imapSessionsByEmail.set(key, {
    ...info,
    email: info.email.trim().toLowerCase(),
  });
  notifyGmailSessionListeners();
}

export function getImapSession(email: string): ExternalMailSessionInfo | null {
  return imapSessionsByEmail.get(normalizeKey(email)) ?? null;
}

export function getAllImapSessions(): ExternalMailSessionInfo[] {
  return Array.from(imapSessionsByEmail.values());
}

export function getImapSessionsMap(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [email, info] of imapSessionsByEmail.entries()) {
    out[email] = info.sessionId;
  }
  return out;
}

export function removeImapSession(email: string): void {
  imapSessionsByEmail.delete(normalizeKey(email));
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
  }
  if (gmailTokensByEmail.size > 0) {
    headers['X-Gmail-Tokens'] = JSON.stringify(getGmailTokensMap());
  }
  if (imapSessionsByEmail.size > 0) {
    headers['X-Imap-Sessions'] = JSON.stringify(getImapSessionsMap());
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
  notifyGmailSessionListeners();
  for (const listener of unauthorizedListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}
