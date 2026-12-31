import test from 'node:test';
import assert from 'node:assert/strict';
import { describe, matches, summarize } from '../src/licenses.js';

const now = Date.parse('2027-01-01T00:00:00Z');
const row = overrides => describe({ username: 'Test User', key: 'Test-Key', is_active: 1, expires_at: 'LIFETIME', ...overrides }, now);

test('counts active, online and HWID independently with no placeholder totals', () => {
  assert.deepEqual(summarize([]), { active: 0, online: 0, bound: 0 });
  const rows = [row({ hwid: 'device', last_seen: new Date(now - 74999).toISOString() }),
    row({ last_seen: new Date(now - 75000).toISOString(), hwid: '   ' }), row({ is_active: 0 }),
    row({ expires_at: new Date(now).toISOString() })];
  assert.deepEqual(summarize(rows), { active: 2, online: 1, bound: 1 });
});

test('expired, invalid and revoked records are not active', () => {
  assert.equal(row({ expires_at: 'bad' }).status, 'Expired');
  assert.equal(row({ expires_at: '2026-12-31T23:59:59+00:00' }).status, 'Expired');
  assert.equal(row({ expires_at: '2027-01-01T00:01:00Z' }).status, 'Active');
  assert.equal(row({ is_active: 0, expires_at: '2020-01-01' }).status, 'Banned');
});

test('search combines with status and product filters', () => {
  const license = row({ hwid: 'Device42', product: 'optimizer' });
  for (const term of ['test user', 'test-key', 'optimizer', 'device42']) assert.ok(matches(license, term, 'active'));
  assert.ok(matches(license, '', 'bound'));
  assert.ok(matches(license, '', 'optimizer'));
  for (const filter of ['all', 'unbound', 'banned', 'expired', 'emulator']) assert.ok(!matches(license, '', filter));
  assert.ok(matches(row({ product: 'all' }), 'vip', 'all'));
  assert.ok(matches(row({ product: null }), 'emulator', 'any'));
  assert.ok(!matches(license, 'no match', 'any'));
});
