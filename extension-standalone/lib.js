(function attachIpqsStandaloneLib(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IPQSStandalone = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createIpqsStandaloneLib() {
  'use strict';

  const IPQS_API_BASE = 'https://ipqualityscore.com/api/json/ip';
  const IPQS_ACCOUNT_API_BASE = 'https://www.ipqualityscore.com/api/json/account';
  const DEFAULT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const MAX_CACHE_ENTRIES = 500;

  function normalizeIpAddress(value) {
    const input = String(value || '').trim();
    if (!input) return '';
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(input)) {
      const octets = input.split('.').map(Number);
      return octets.every((octet) => octet >= 0 && octet <= 255) ? input : '';
    }
    if (/^[0-9a-f:]+$/i.test(input) && input.includes(':')) return input.toLowerCase();
    return '';
  }

  function buildIpqsLookupUrl(apiKey, ipAddress, options = {}) {
    const key = String(apiKey || '').trim();
    const ip = normalizeIpAddress(ipAddress);
    if (!key) throw new Error('Missing IPQS API key');
    if (!ip) throw new Error('Invalid IP address');
    const params = new URLSearchParams({
      strictness: String(options.strictness ?? 0),
      allow_public_access_points: String(options.allowPublicAccessPoints ?? true),
      lighter_penalties: String(options.lighterPenalties ?? true),
      mobile: String(options.mobile ?? false),
    });
    return `${IPQS_API_BASE}/${encodeURIComponent(key)}/${encodeURIComponent(ip)}?${params}`;
  }

  function buildIpqsAccountUrl(apiKey) {
    const key = String(apiKey || '').trim();
    if (!key) throw new Error('Missing IPQS API key');
    return `${IPQS_ACCOUNT_API_BASE}/${encodeURIComponent(key)}`;
  }

  function normalizeIpqsResponse(payload, requestedIp = '') {
    const body = payload && typeof payload === 'object' ? payload : {};
    const fraudScore = Number(body.fraud_score);
    return {
      success: body.success === true,
      message: String(body.message || ''),
      ip: normalizeIpAddress(body.request_id || requestedIp) || normalizeIpAddress(requestedIp),
      fraudScore: Number.isFinite(fraudScore) ? fraudScore : null,
      countryCode: String(body.country_code || ''),
      region: String(body.region || ''),
      city: String(body.city || ''),
      isp: String(body.ISP || ''),
      organization: String(body.organization || ''),
      asn: body.ASN === undefined || body.ASN === null ? null : Number(body.ASN),
      host: String(body.host || ''),
      proxy: Boolean(body.proxy),
      vpn: Boolean(body.vpn),
      tor: Boolean(body.tor),
      activeVpn: Boolean(body.active_vpn),
      activeTor: Boolean(body.active_tor),
      recentAbuse: Boolean(body.recent_abuse),
      botStatus: Boolean(body.bot_status),
      mobile: Boolean(body.mobile),
      abuseVelocity: String(body.abuse_velocity || ''),
      connectionType: String(body.connection_type || ''),
      checkedAt: new Date().toISOString(),
    };
  }

  function isCacheEntryFresh(entry, now = Date.now(), ttlMs = DEFAULT_CACHE_TTL_MS) {
    const checkedAt = Date.parse(entry && entry.checkedAt ? entry.checkedAt : '');
    return Number.isFinite(checkedAt) && now - checkedAt >= 0 && now - checkedAt < ttlMs;
  }

  function pruneCache(cache, maxEntries = MAX_CACHE_ENTRIES) {
    const entries = Object.entries(cache && typeof cache === 'object' ? cache : {});
    entries.sort((left, right) => Date.parse(right[1].checkedAt || '') - Date.parse(left[1].checkedAt || ''));
    return Object.fromEntries(entries.slice(0, Math.max(1, maxEntries)));
  }

  function classifyRisk(result) {
    if (!result || result.success !== true || result.fraudScore === null) return 'unknown';
    if (result.fraudScore >= 90 || result.recentAbuse || result.botStatus || result.activeTor) return 'critical';
    if (result.fraudScore >= 75 || result.activeVpn) return 'high';
    if (result.fraudScore >= 50) return 'medium';
    return 'low';
  }

  return {
    DEFAULT_CACHE_TTL_MS,
    MAX_CACHE_ENTRIES,
    normalizeIpAddress,
    buildIpqsLookupUrl,
    buildIpqsAccountUrl,
    normalizeIpqsResponse,
    isCacheEntryFresh,
    pruneCache,
    classifyRisk,
  };
});
