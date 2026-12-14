import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface StoredCredential {
  saltHex: string;
  hashHex: string;
  updatedAt: number;
}

interface SessionPayload {
  sub: 'babacar';
  jti: string;
  iat: number;
  exp: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 8;

const SESSION_SIGNING_KEY: Buffer = process.env.AUTH_SESSION_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.AUTH_SESSION_SECRET.trim()).digest()
  : crypto.randomBytes(32);

const revokedJtis = new Map<string, number>();
const loginFailuresByIp = new Map<string, { count: number; resetAt: number }>();

function resolveWritableAuthDir(): string | null {
  const candidates = [
    process.env.SORA_AUTH_DIR
      ? path.resolve(process.env.SORA_AUTH_DIR)
      : path.resolve(process.cwd(), 'data', 'auth'),
    path.join(os.tmpdir(), 'sora-babacar-auth'),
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
  return null;
}

const AUTH_DIR = resolveWritableAuthDir();
const CREDENTIAL_FILE = AUTH_DIR ? path.join(AUTH_DIR, 'credentials.json') : null;

let inMemoryCredential: StoredCredential | null = null;

function readStoredCredential(): StoredCredential | null {
  if (inMemoryCredential) return inMemoryCredential;
  if (!CREDENTIAL_FILE) return null;
  try {
    if (!fs.existsSync(CREDENTIAL_FILE)) return null;
    const raw = fs.readFileSync(CREDENTIAL_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredCredential>;
    if (
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length >= 32 &&
      parsed.hashHex.length >= 64
    ) {
      inMemoryCredential = {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
      return inMemoryCredential;
    }
  } catch {
    // ignore corrupt credential file
  }
  return null;
}

function writeStoredCredential(cred: StoredCredential): void {
  inMemoryCredential = cred;
  if (!CREDENTIAL_FILE || !AUTH_DIR) return;
  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(CREDENTIAL_FILE, JSON.stringify(cred, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Could not persist auth credential file:', err);
  }
}

function hashPasswordScrypt(password: string): StoredCredential {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return {
    saltHex: salt.toString('hex'),
    hashHex: derived.toString('hex'),
    updatedAt: Date.now(),
  };
}

function verifyPasswordScrypt(password: string, cred: StoredCredential): boolean {
  try {
    const salt = Buffer.from(cred.saltHex, 'hex');
    const expected = Buffer.from(cred.hashHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function getEnvPassword(): string | null {
  const raw = process.env.BABACAR_ACCESS_PASSWORD;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isPasswordConfigured(): boolean {
  if (getEnvPassword() !== null) return true;
  return readStoredCredential() !== null;
}

export function isEnvPasswordActive(): boolean {
  return getEnvPassword() !== null;
}

export function setupInitialPassword(password: string): {
  ok: boolean;
  error?: string;
} {
  if (isPasswordConfigured()) {
    return {
      ok: false,
      error: 'L’accès est déjà protégé par un mot de passe configuré.',
    };
  }
  const clean = password.trim();
  if (clean.length < 6 || clean.length > 128) {
    return {
      ok: false,
      error: 'Le mot de passe doit contenir entre 6 et 128 caractères.',
    };
  }
  const hashed = hashPasswordScrypt(clean);
  writeStoredCredential(hashed);
  return { ok: true };
}

export function verifyBabacarPassword(candidate: string): boolean {
  if (typeof candidate !== 'string' || candidate.length === 0 || candidate.length > 128) {
    return false;
  }

  // Configured environment secret always takes precedence over any stored hash
  const envPass = getEnvPassword();
  if (envPass !== null) {
    const expectedDigest = crypto.createHash('sha256').update(envPass, 'utf8').digest();
    const candidateDigest = crypto
      .createHash('sha256')
      .update(candidate, 'utf8')
      .digest();
    return crypto.timingSafeEqual(expectedDigest, candidateDigest);
  }

  const stored = readStoredCredential();
  if (!stored) return false;
  return verifyPasswordScrypt(candidate, stored);
}

function pruneRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) {
      revokedJtis.delete(jti);
    }
  }
}

export function issueSessionToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: 'babacar',
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${payloadB64}.${sig}`,
    expiresAt: payload.exp,
  };
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SIGNING_KEY)
      .update(payloadB64)
      .digest();
    const providedSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;

    if (
      decoded.sub !== 'babacar' ||
      typeof decoded.jti !== 'string' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now()
    ) {
      return null;
    }

    if (revokedJtis.has(decoded.jti)) {
      return null;
    }

    return decoded as SessionPayload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token?: string | null): void {
  const verified = verifySessionToken(token);
  if (!verified) return;
  pruneRevokedTokens();
  revokedJtis.set(verified.jti, verified.exp);
}

export function extractBearerToken(authHeader?: string | string[]): string | null {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
  return match ? match[1] : null;
}

export function checkLoginRateLimit(ipKey: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const entry = loginFailuresByIp.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    if (entry) loginFailuresByIp.delete(ipKey);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(ipKey: string): void {
  const now = Date.now();
  const entry = loginFailuresByIp.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    loginFailuresByIp.set(ipKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(ipKey: string): void {
  loginFailuresByIp.delete(ipKey);
}
