'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const lib = require('./lib.js');

test('normalizeIpAddress validates IPv4 and basic IPv6 input', () => {
  assert.equal(lib.normalizeIpAddress(' 49.130.134.134 '), '49.130.134.134');
  assert.equal(lib.normalizeIpAddress('999.1.1.1'), '');
  assert.equal(lib.normalizeIpAddress('2001:4860:4860::8844'), '2001:4860:4860::8844');
  assert.equal(lib.normalizeIpAddress('example.com'), '');
});

test('buildIpqsLookupUrl encodes the key and expected query options', () => {
  const url = new URL(lib.buildIpqsLookupUrl('key/with space', '49.130.134.134'));
  assert.equal(url.pathname, '/api/json/ip/key%2Fwith%20space/49.130.134.134');
  assert.equal(url.searchParams.get('strictness'), '0');
  assert.equal(url.searchParams.get('allow_public_access_points'), 'true');
  assert.equal(url.searchParams.get('lighter_penalties'), 'true');
  assert.equal(url.searchParams.get('mobile'), 'false');
});

test('normalizeIpqsResponse maps the fields used by the popup', () => {
  const result = lib.normalizeIpqsResponse({
    success: true,
    fraud_score: 73,
    country_code: 'HK',
    ISP: 'SmarTone',
    ASN: 17924,
    proxy: true,
    recent_abuse: false,
    bot_status: false,
  }, '49.130.132.195');
  assert.equal(result.success, true);
  assert.equal(result.ip, '49.130.132.195');
  assert.equal(result.fraudScore, 73);
  assert.equal(result.asn, 17924);
  assert.equal(result.proxy, true);
  assert.equal(lib.classifyRisk(result), 'medium');
});

test('classifyRisk prioritizes critical abuse signals', () => {
  assert.equal(lib.classifyRisk({ success: true, fraudScore: 20, recentAbuse: true }), 'critical');
  assert.equal(lib.classifyRisk({ success: true, fraudScore: 80 }), 'high');
  assert.equal(lib.classifyRisk({ success: true, fraudScore: 22 }), 'low');
});

test('cache helpers enforce TTL and maximum entry count', () => {
  const now = Date.parse('2026-07-16T12:00:00Z');
  assert.equal(lib.isCacheEntryFresh({ checkedAt: '2026-07-16T11:59:00Z' }, now, 120000), true);
  assert.equal(lib.isCacheEntryFresh({ checkedAt: '2026-07-16T11:00:00Z' }, now, 120000), false);
  const pruned = lib.pruneCache({
    a: { checkedAt: '2026-07-16T11:00:00Z' },
    b: { checkedAt: '2026-07-16T12:00:00Z' },
    c: { checkedAt: '2026-07-16T10:00:00Z' },
  }, 2);
  assert.deepEqual(Object.keys(pruned), ['b', 'a']);
});
