import crypto from 'node:crypto';

// Precomputed salted scrypt verifier for the default admin passcode.
// No plaintext passcode is stored in source code.
const DEFAULT_PASSCODE_SALT = 'd3ba168a0872e117093eea8334c75838';
const DEFAULT_PASSCODE_HASH =
  '6b88168ae68cc887d8f63727a877fe626c5685d83eddd9c820b1e8ffb596538fe0ce4e92d6fa99737eed2fef680ab7e90a918fc586e9da20b01f6d1f220a4f2f';

const SCRYPT_KEY_LEN = 64;
const DEFAULT_SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

function constantTimeHashCompare(candidate: string, expectedSalt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(candidate, expectedSalt, SCRYPT_KEY_LEN);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Verifies an admin passcode candidate in constant time.
 * If `overridePasscode` (from server env) is non-empty, it overrides the default verifier.
 */
export function verifyAdminPasscode(candidate: unknown, overridePasscode?: string): boolean {
  if (typeof candidate !== 'string' || candidate.length === 0 || candidate.length > 256) {
    return false;
  }

  const trimmedOverride = overridePasscode?.trim();
  if (trimmedOverride && trimmedOverride.length > 0) {
    const ephemeralSalt = crypto.randomBytes(16).toString('hex');
    const candidateDigest = crypto.scryptSync(candidate, ephemeralSalt, SCRYPT_KEY_LEN);
    const expectedDigest = crypto.scryptSync(trimmedOverride, ephemeralSalt, SCRYPT_KEY_LEN);
    return crypto.timingSafeEqual(candidateDigest, expectedDigest);
  }

  return constantTimeHashCompare(candidate, DEFAULT_PASSCODE_SALT, DEFAULT_PASSCODE_HASH);
}

export interface AdminSessionRecord {
  createdAt: number;
  expiresAt: number;
}

interface AttemptWindow {
  count: number;
  windowStart: number;
}

export class AdminAuthStore {
  private readonly sessions = new Map<string, AdminSessionRecord>();
  private readonly failedAttempts = new Map<string, AttemptWindow>();
  private readonly sessionTtlMs: number;

  constructor(sessionTtlMs = DEFAULT_SESSION_TTL_MS) {
    this.sessionTtlMs = sessionTtlMs;
  }

  checkRateLimit(clientKey: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const entry = this.failedAttempts.get(clientKey);
    if (!entry) {
      return { allowed: true, retryAfterSec: 0 };
    }
    if (now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
      this.failedAttempts.delete(clientKey);
      return { allowed: true, retryAfterSec: 0 };
    }
    if (entry.count >= MAX_FAILED_ATTEMPTS) {
      const remainingMs = RATE_LIMIT_WINDOW_MS - (now - entry.windowStart);
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)) };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  recordFailedAttempt(clientKey: string, now = Date.now()): void {
    const entry = this.failedAttempts.get(clientKey);
    if (!entry || now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
      this.failedAttempts.set(clientKey, { count: 1, windowStart: now });
      return;
    }
    entry.count += 1;
  }

  resetFailedAttempts(clientKey: string): void {
    this.failedAttempts.delete(clientKey);
  }

  createSession(now = Date.now()): string {
    this.pruneExpired(now);
    const token = crypto.randomBytes(32).toString('hex');
    this.sessions.set(token, {
      createdAt: now,
      expiresAt: now + this.sessionTtlMs,
    });
    return token;
  }

  verifySession(token: unknown, now = Date.now()): boolean {
    if (typeof token !== 'string' || token.length < 32) {
      return false;
    }
    const record = this.sessions.get(token);
    if (!record) {
      return false;
    }
    if (now >= record.expiresAt) {
      this.sessions.delete(token);
      return false;
    }
    return true;
  }

  revokeSession(token: unknown): boolean {
    if (typeof token !== 'string') {
      return false;
    }
    return this.sessions.delete(token);
  }

  private pruneExpired(now: number): void {
    for (const [token, record] of this.sessions.entries()) {
      if (now >= record.expiresAt) {
        this.sessions.delete(token);
      }
    }
  }
}

export function extractBearerToken(authHeader: unknown): string | null {
  if (typeof authHeader !== 'string') {
    return null;
  }
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  return match ? match[1] : null;
}
