import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface PublicAccountProfile {
  displayName: string;
  identifier: string;
  createdAt: number;
}

interface StoredAccountRecord {
  id: string;
  displayName: string;
  identifier: string;
  identifierNormalized: string;
  saltHex: string;
  hashHex: string;
  createdAt: number;
  updatedAt: number;
}

export interface SessionPayload {
  sub: string;
  identifier: string;
  displayName: string;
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
const ACCOUNT_FILE = AUTH_DIR ? path.join(AUTH_DIR, 'account.json') : null;

let inMemoryAccount: StoredAccountRecord | null = null;

function readStoredAccount(): StoredAccountRecord | null {
  if (ACCOUNT_FILE) {
    try {
      if (!fs.existsSync(ACCOUNT_FILE)) {
        inMemoryAccount = null;
        return null;
      }
      const raw = fs.readFileSync(ACCOUNT_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredAccountRecord>;
      if (
        typeof parsed.id === 'string' &&
        typeof parsed.displayName === 'string' &&
        typeof parsed.identifier === 'string' &&
        typeof parsed.identifierNormalized === 'string' &&
        typeof parsed.saltHex === 'string' &&
        typeof parsed.hashHex === 'string' &&
        parsed.saltHex.length >= 32 &&
        parsed.hashHex.length >= 64
      ) {
        inMemoryAccount = {
          id: parsed.id,
          displayName: parsed.displayName,
          identifier: parsed.identifier,
          identifierNormalized: parsed.identifierNormalized,
          saltHex: parsed.saltHex,
          hashHex: parsed.hashHex,
          createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        };
        return inMemoryAccount;
      }
    } catch {
      // ignore corrupt account file
    }
  }
  return inMemoryAccount;
}

function writeStoredAccount(record: StoredAccountRecord): void {
  inMemoryAccount = record;
  if (!ACCOUNT_FILE || !AUTH_DIR) return;
  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(ACCOUNT_FILE, JSON.stringify(record, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Could not persist Babacar account file:', err);
  }
}

function hashPasswordScrypt(password: string): { saltHex: string; hashHex: string } {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return {
    saltHex: salt.toString('hex'),
    hashHex: derived.toString('hex'),
  };
}

function verifyPasswordScrypt(password: string, saltHex: string, hashHex: string): boolean {
  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function toPublicProfile(record: StoredAccountRecord): PublicAccountProfile {
  return {
    displayName: record.displayName,
    identifier: record.identifier,
    createdAt: record.createdAt,
  };
}

function normalizeIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

export function hasRegisteredAccount(): boolean {
  return readStoredAccount() !== null;
}

export function getPublicAccountProfile(): PublicAccountProfile | null {
  const record = readStoredAccount();
  return record ? toPublicProfile(record) : null;
}

export function registerBabacarAccount(input: {
  displayName: string;
  identifier: string;
  password: string;
}): {
  ok: boolean;
  code?: 'ALREADY_EXISTS' | 'INVALID_INPUT';
  error?: string;
  account?: PublicAccountProfile;
  accountId?: string;
} {
  if (hasRegisteredAccount()) {
    return {
      ok: false,
      code: 'ALREADY_EXISTS',
      error:
        'Le compte privé de Babacar existe déjà. Connectez-vous avec votre identifiant et votre mot de passe.',
    };
  }

  const displayName = input.displayName.trim().replace(/\s+/g, ' ');
  const identifier = input.identifier.trim();
  const password = input.password;

  if (displayName.length < 2 || displayName.length > 60) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      error: 'Le nom du compte doit contenir entre 2 et 60 caractères.',
    };
  }

  if (
    identifier.length < 3 ||
    identifier.length > 100 ||
    /\s/.test(identifier) ||
    !/^[a-zA-Z0-9._@+-]+$/.test(identifier)
  ) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      error:
        'Choisissez un identifiant ou une adresse e-mail valide (3 à 100 caractères, sans espace).',
    };
  }

  if (password.trim().length < 6 || password.length > 128) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      error: 'Le mot de passe doit contenir entre 6 et 128 caractères.',
    };
  }

  const now = Date.now();
  const { saltHex, hashHex } = hashPasswordScrypt(password);
  const record: StoredAccountRecord = {
    id: crypto.randomUUID(),
    displayName,
    identifier,
    identifierNormalized: normalizeIdentifier(identifier),
    saltHex,
    hashHex,
    createdAt: now,
    updatedAt: now,
  };

  writeStoredAccount(record);
  return {
    ok: true,
    account: toPublicProfile(record),
    accountId: record.id,
  };
}

export function verifyAccountLogin(
  identifier: string,
  password: string
): {
  ok: boolean;
  account?: PublicAccountProfile;
  accountId?: string;
} {
  const stored = readStoredAccount();
  if (!stored) return { ok: false };
  if (
    typeof identifier !== 'string' ||
    typeof password !== 'string' ||
    identifier.trim().length === 0 ||
    identifier.length > 120 ||
    password.length === 0 ||
    password.length > 128
  ) {
    return { ok: false };
  }

  const expectedIdDigest = crypto
    .createHash('sha256')
    .update(stored.identifierNormalized, 'utf8')
    .digest();
  const providedIdDigest = crypto
    .createHash('sha256')
    .update(normalizeIdentifier(identifier), 'utf8')
    .digest();

  const idMatches = crypto.timingSafeEqual(expectedIdDigest, providedIdDigest);
  const passwordMatches = verifyPasswordScrypt(password, stored.saltHex, stored.hashHex);

  if (!idMatches || !passwordMatches) {
    return { ok: false };
  }

  return {
    ok: true,
    account: toPublicProfile(stored),
    accountId: stored.id,
  };
}

export function changeAccountPassword(
  currentPassword: string,
  newPassword: string
): { ok: boolean; error?: string } {
  const stored = readStoredAccount();
  if (!stored) {
    return { ok: false, error: 'Aucun compte n’est encore créé.' };
  }
  if (!verifyPasswordScrypt(currentPassword, stored.saltHex, stored.hashHex)) {
    return { ok: false, error: 'Le mot de passe actuel est incorrect.' };
  }
  if (newPassword.trim().length < 6 || newPassword.length > 128) {
    return {
      ok: false,
      error: 'Le nouveau mot de passe doit contenir entre 6 et 128 caractères.',
    };
  }
  const { saltHex, hashHex } = hashPasswordScrypt(newPassword);
  writeStoredAccount({
    ...stored,
    saltHex,
    hashHex,
    updatedAt: Date.now(),
  });
  return { ok: true };
}

function pruneRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) {
      revokedJtis.delete(jti);
    }
  }
}

export function issueSessionToken(account: {
  id: string;
  identifier: string;
  displayName: string;
}): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: account.id,
    identifier: account.identifier,
    displayName: account.displayName,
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

    const stored = readStoredAccount();
    if (
      !stored ||
      decoded.sub !== stored.id ||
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
