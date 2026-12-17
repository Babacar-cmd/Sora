/**
 * In-memory Bearer session store for Sora's private discussion space.
 * Kept strictly in JS memory (never written to localStorage or sessionStorage).
 */
let currentAuthToken: string | null = null;
let currentGithubSessionId: string | null = null;
const unauthorizedListeners = new Set<() => void>();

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
  for (const listener of unauthorizedListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}
