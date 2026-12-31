import test from 'node:test';
import assert from 'node:assert/strict';
import { inHub, online, formatExpiry, licenseStatus, matches } from '../src/licenses.js';

const now = Date.parse('2026-10-01T07:00:00Z');
const key = {
  key: 'KEY-A1', username: 'Sample', hwid: 'device-123', product: 'optimizer',
  expires_at: 'LIFETIME', is_active: 1, last_seen: new Date(now - 74000).toISOString()
};

test('hub totals isolate products but include shared licenses', () => {
  for (const hub of ['emulator', 'optimizer', 'injector']) {
    assert.equal(inHub(key, hub), hub === 'optimizer');
    assert.ok(inHub({ product: 'all' }, hub));
    assert.ok(inHub({ product: 'VIP' }, hub));
  }
  assert.ok(inHub({}, 'emulator'));
  assert.ok(inHub(key, 'overview'));
});

test('only current, active sessions are online', () => {
  assert.ok(online(key, now));
  assert.equal(online(key, now + 1000), false);
  for (const changes of [{is_active:0}, {force_logout:1}, {expires_at:'2026-09-01'}, {last_seen:null}]) {
    assert.equal(online({...key, ...changes}, now), false);
  }
});

test('the expiry boundary, lifetime and banned states are distinct', () => {
  assert.equal(licenseStatus(key, now), 'Active');
  assert.equal(licenseStatus({...key, expires_at:new Date(now).toISOString()}, now), 'Expired');
  assert.equal(licenseStatus({...key, is_active:0}, now), 'Banned');
  assert.equal(formatExpiry('LIFETIME'), 'Lifetime');
});

test('search works together with device, product and activity filters', () => {
  for (const term of [' SAMPLE ', 'DeVice', 'key-a1', 'opti']) assert.ok(matches(key, term, 'Bound', now));
  for (const filter of ['All','Active','Online','Optimizer']) assert.ok(matches(key, '', filter, now));
  for (const filter of ['Unbound','Emulator','Banned','Expired','VIP']) assert.equal(matches(key, '', filter, now), false);
  assert.ok(matches({...key, product:'all'}, '', 'VIP', now));
});
