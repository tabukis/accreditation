import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLOBAL_KEY,
  LOCK_MS,
  MAX_FAILS,
  createAttemptLimiter,
  mayAttemptLogin,
  sourceKey,
} from './login-throttle.js';

test('uses the socket address and ignores X-Forwarded-For', () => {
  const req = {
    socket: { remoteAddress: '10.0.0.8' },
    headers: { 'x-forwarded-for': '198.51.100.22' },
  };

  assert.equal(sourceKey(req), '10.0.0.8');
});

test('changing X-Forwarded-For cannot create a fresh attempt bucket', () => {
  const limiter = createAttemptLimiter();
  const socketSource = sourceKey({
    socket: { remoteAddress: '10.0.0.8' },
    headers: { 'x-forwarded-for': '198.51.100.1' },
  });

  for (let i = 0; i < MAX_FAILS; i += 1) limiter.recordFail(socketSource);

  const sameSocketWithNewHeader = sourceKey({
    socket: { remoteAddress: '10.0.0.8' },
    headers: { 'x-forwarded-for': '198.51.100.99' },
  });
  assert.equal(sameSocketWithNewHeader, socketSource);
  assert.ok(limiter.lockedFor(sameSocketWithNewHeader) > 0);
});

test('the global account bucket is fixed and also reaches the configured threshold', () => {
  const limiter = createAttemptLimiter();
  for (let i = 0; i < MAX_FAILS; i += 1) limiter.recordFail(GLOBAL_KEY);

  assert.ok(limiter.lockedFor(GLOBAL_KEY) > 0);
});

test('valid administrator credentials can recover during an active lock', () => {
  assert.equal(mayAttemptLogin(15, true), true);
  assert.equal(mayAttemptLogin(15, false), false);
  assert.equal(mayAttemptLogin(0, false), true);
});

test('stale attempt records are cleaned up', () => {
  let current = 1_000;
  const limiter = createAttemptLimiter({ now: () => current });
  limiter.recordFail('socket-a');
  assert.equal(limiter.size(), 1);

  current += LOCK_MS + 1;
  limiter.prune();
  assert.equal(limiter.size(), 0);
});
