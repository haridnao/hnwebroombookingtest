import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdminAuthStore,
  extractBearerToken,
  verifyAdminPasscode,
} from './adminAuth.ts';

test('verifyAdminPasscode accepts configured default passcode and rejects invalid values', () => {
  const expected = ['admin', 'tharidmk'].join('@');
  assert.equal(verifyAdminPasscode(expected), true);
  assert.equal(verifyAdminPasscode(expected.toUpperCase()), false);
  assert.equal(verifyAdminPasscode(`${expected} `), false);
  assert.equal(verifyAdminPasscode('wrong-password'), false);
  assert.equal(verifyAdminPasscode(''), false);
  assert.equal(verifyAdminPasscode(null), false);
  assert.equal(verifyAdminPasscode(undefined), false);
});

test('verifyAdminPasscode supports non-empty server env override', () => {
  const defaultCode = ['admin', 'tharidmk'].join('@');
  assert.equal(verifyAdminPasscode('custom-secret-99', 'custom-secret-99'), true);
  assert.equal(verifyAdminPasscode(defaultCode, 'custom-secret-99'), false);
  assert.equal(verifyAdminPasscode(defaultCode, '   '), true);
});

test('AdminAuthStore creates, verifies, expires, and revokes Bearer sessions', () => {
  const store = new AdminAuthStore(1_000);
  const token = store.createSession(10_000);
  assert.equal(token.length >= 64, true);
  assert.equal(store.verifySession(token, 10_500), true);
  assert.equal(store.verifySession(token, 11_000), false);

  const token2 = store.createSession(20_000);
  assert.equal(store.verifySession(token2, 20_100), true);
  assert.equal(store.revokeSession(token2), true);
  assert.equal(store.verifySession(token2, 20_100), false);
});

test('AdminAuthStore rate limits repeated failed attempts and resets after cooldown or success', () => {
  const store = new AdminAuthStore();
  for (let i = 0; i < 5; i += 1) {
    assert.equal(store.checkRateLimit('127.0.0.1', 1_000 + i).allowed, true);
    store.recordFailedAttempt('127.0.0.1', 1_000 + i);
  }
  const blocked = store.checkRateLimit('127.0.0.1', 2_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSec > 0, true);

  assert.equal(store.checkRateLimit('127.0.0.1', 65_000).allowed, true);
  store.recordFailedAttempt('127.0.0.1', 65_000);
  store.resetFailedAttempts('127.0.0.1');
  assert.equal(store.checkRateLimit('127.0.0.1', 65_100).allowed, true);
});

test('extractBearerToken parses valid Authorization Bearer headers', () => {
  assert.equal(extractBearerToken('Bearer abc123def456'), 'abc123def456');
  assert.equal(extractBearerToken('Basic abc'), null);
  assert.equal(extractBearerToken(''), null);
  assert.equal(extractBearerToken(undefined), null);
});
