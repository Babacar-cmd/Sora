import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_ACTIVE_SESSIONS = 200;
const MAX_FAILED_ATTEMPTS = 8;
const MAX_RATE_LIMIT_IPS = 2000;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const TOKEN_HEX_RE = /^[a-f0-9]{64}$/i;
const LOCK_FILENAME = 'sora-access-lock.json';

interface StoredPasswordLock {
  version: 1;
  algorithm: 'scrypt';
  salt: string;
  hash: string;
  createdAt: string;
}

interface SessionRecord {
  createdAt: number;
  expiresAt: number;
}

interface RateLimitEntry {
  failures: number;
  windowStart: number;
}

function resolveWritableAuthDir(): string {
  const candidates = [
    process.env.SORA_DATA_DIR
      ? path.resolve(process.env.SORA_DATA_DIR)
      : path.resolve(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'sora-data'),
  ];

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next writable directory
    }
  }
  return path.resolve(process.cwd(), 'data');
}

const AUTH_DIR = resolveWritableAuthDir();
const LOCK_FILE_PATH = path.resolve(AUTH_DIR, LOCK_FILENAME);

// Verify LOCK_FILE_PATH stays strictly inside AUTH_DIR
if (!LOCK_FILE_PATH.startsWith(AUTH_DIR + path.sep)) {
  throw new Error('Chemin de verrouillage invalide.');
}

const activeSessions = new Map<string, SessionRecord>();
const failedAttemptsByIp = new Map<string, RateLimitEntry>();

function getEnvOverridePassword(): string | null {
  const raw = process.env.SORA_ACCESS_PASSWORD;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readStoredLock(): StoredPasswordLock | null {
  try {
    if (!fs.existsSync(LOCK_FILE_PATH)) return null;
    const raw = fs.readFileSync(LOCK_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredPasswordLock>;
    if (
      parsed &&
      parsed.algorithm === 'scrypt' &&
      typeof parsed.salt === 'string' &&
      parsed.salt.length >= 16 &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length >= 64
    ) {
      return {
        version: 1,
        algorithm: 'scrypt',
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt:
          typeof parsed.createdAt === 'string'
            ? parsed.createdAt
            : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore corrupted read and treat as unset only if file is absent
  }
  return null;
}

export function hasConfiguredPassword(): boolean {
  if (getEnvOverridePassword() !== null) return true;
  return readStoredLock() !== null;
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (session.expiresAt <= now) {
      activeSessions.delete(token);
    }
  }
  while (activeSessions.size >= MAX_ACTIVE_SESSIONS) {
    const oldestToken = activeSessions.keys().next().value;
    if (!oldestToken) break;
    activeSessions.delete(oldestToken);
  }
}

function createSessionToken(): string {
  pruneExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  activeSessions.set(token, {
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

export function verifyAuthToken(token: string | null | undefined): boolean {
  if (!hasConfiguredPassword()) return false;
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim().toLowerCase();
  if (!TOKEN_HEX_RE.test(trimmed)) return false;
  const session = activeSessions.get(trimmed);
  if (!session) return false;
  if (session.expiresAt <= Date.now()) {
    activeSessions.delete(trimmed);
    return false;
  }
  return true;
}

export function revokeAuthToken(token: string | null | undefined): void {
  if (!token || typeof token !== 'string') return;
  activeSessions.delete(token.trim().toLowerCase());
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([a-f0-9]{64})$/i);
  return match ? match[1].toLowerCase() : null;
}

export function getAuthStatus(req: Request): {
  hasPassword: boolean;
  authenticated: boolean;
} {
  const configured = hasConfiguredPassword();
  const token = extractBearerToken(req);
  const authenticated = configured && verifyAuthToken(token);
  return { hasPassword: configured, authenticated };
}

export function setupInitialPassword(
  password: unknown,
  confirmPassword: unknown,
  clientIp = 'unknown'
):
  | { ok: true; token: string }
  | { ok: false; status: number; error: string } {
  const ipKey = clientIp || 'unknown';
  if (isRateLimited(ipKey)) {
    return {
      ok: false,
      status: 429,
      error:
        'Trop de tentatives incorrectes. Patientez quelques minutes avant de réessayer.',
    };
  }

  if (hasConfiguredPassword()) {
    recordFailedAttempt(ipKey);
    return {
      ok: false,
      status: 403,
      error:
        'Le mot de passe de Babacar a déjà été défini. Personne ne peut en créer un nouveau.',
    };
  }

  if (typeof password !== 'string' || typeof confirmPassword !== 'string') {
    recordFailedAttempt(ipKey);
    return {
      ok: false,
      status: 400,
      error: 'Veuillez saisir et confirmer votre mot de passe.',
    };
  }

  if (password.trim().length < 6) {
    recordFailedAttempt(ipKey);
    return {
      ok: false,
      status: 400,
      error: 'Le mot de passe doit contenir au moins 6 caractères.',
    };
  }

  if (password.length > 128) {
    recordFailedAttempt(ipKey);
    return {
      ok: false,
      status: 400,
      error: 'Le mot de passe ne peut pas dépasser 128 caractères.',
    };
  }

  if (password !== confirmPassword) {
    recordFailedAttempt(ipKey);
    return {
      ok: false,
      status: 400,
      error: 'Les deux mots de passe ne correspondent pas.',
    };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS)
    .toString('hex');

  const payload: StoredPasswordLock = {
    version: 1,
    algorithm: 'scrypt',
    salt,
    hash: derived,
    createdAt: new Date().toISOString(),
  };

  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    // Atomic exclusive creation: guarantees no concurrent request or second visitor
    // can ever overwrite or recreate Babacar's password once saved.
    fs.writeFileSync(LOCK_FILE_PATH, JSON.stringify(payload, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
      flag: 'wx',
    });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EEXIST') {
      return {
        ok: false,
        status: 403,
        error:
          'Le mot de passe de Babacar a déjà été défini. Personne ne peut en créer un nouveau.',
      };
    }
    return {
      ok: false,
      status: 500,
      error: 'Impossible d’enregistrer le mot de passe sur le serveur.',
    };
  }

  clearFailedAttempts(ipKey);
  const token = createSessionToken();
  return { ok: true, token };
}

function pruneRateLimits(): void {
  const now = Date.now();
  for (const [ip, entry] of failedAttemptsByIp.entries()) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
      failedAttemptsByIp.delete(ip);
    }
  }
  while (failedAttemptsByIp.size >= MAX_RATE_LIMIT_IPS) {
    const oldestIp = failedAttemptsByIp.keys().next().value;
    if (!oldestIp) break;
    failedAttemptsByIp.delete(oldestIp);
  }
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) return false;
  if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    failedAttemptsByIp.delete(ip);
    return false;
  }
  return entry.failures >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = failedAttemptsByIp.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    pruneRateLimits();
    failedAttemptsByIp.set(ip, { failures: 1, windowStart: now });
  } else {
    entry.failures += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  failedAttemptsByIp.delete(ip);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyPasswordAndLogin(
  password: unknown,
  clientIp: string
):
  | { ok: true; token: string }
  | { ok: false; status: number; error: string } {
  const ipKey = clientIp || 'unknown';
  if (isRateLimited(ipKey)) {
    return {
      ok: false,
      status: 429,
      error:
        'Trop de tentatives incorrectes. Patientez quelques minutes avant de réessayer.',
    };
  }

  if (!hasConfiguredPassword()) {
    return {
      ok: false,
      status: 409,
      error: 'Aucun mot de passe n’a encore été créé par Babacar.',
    };
  }

  if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
    recordFailedAttempt(ipKey);
    return {
      ok: false,
      status: 401,
      error: 'Mot de passe incorrect.',
    };
  }

  const envOverride = getEnvOverridePassword();
  let matched = false;

  if (envOverride !== null) {
    matched = timingSafeTextEqual(password, envOverride);
  } else {
    const lock = readStoredLock();
    if (!lock) {
      return {
        ok: false,
        status: 409,
        error: 'Aucun mot de passe n’a encore été créé par Babacar.',
      };
    }
    const candidateBuf = crypto.scryptSync(
      password,
      lock.salt,
      SCRYPT_KEYLEN,
      SCRYPT_OPTIONS
    );
    const storedBuf = Buffer.from(lock.hash, 'hex');
    if (candidateBuf.length === storedBuf.length) {
      matched = crypto.timingSafeEqual(candidateBuf, storedBuf);
    }
  }

  if (!matched) {
    recordFailedAttempt(ipKey);
    return {
      ok: false,
      status: 401,
      error: 'Mot de passe incorrect. Accès refusé.',
    };
  }

  clearFailedAttempts(ipKey);
  const token = createSessionToken();
  return { ok: true, token };
}

export function requireSoraAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!hasConfiguredPassword() || !verifyAuthToken(token)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(401).json({
      error: 'Accès verrouillé. Saisissez le mot de passe défini par Babacar.',
      code: 'UNAUTHORIZED',
    });
    return;
  }
  next();
}
