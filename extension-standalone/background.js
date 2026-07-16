'use strict';

importScripts('lib.js');

const SETTINGS_KEY = 'ipqsStandaloneSettings';
const CACHE_KEY = 'ipqsStandaloneCache';
const CURRENT_IP_URL = 'https://api.ipify.org?format=json';

async function readStorage(keys) {
  return chrome.storage.local.get(keys);
}

async function writeStorage(values) {
  await chrome.storage.local.set(values);
}

async function loadSettings() {
  const stored = await readStorage([SETTINGS_KEY]);
  const settings = stored[SETTINGS_KEY] || {};
  return {
    apiKey: String(settings.apiKey || ''),
    cacheTtlMs: Number(settings.cacheTtlMs) || IPQSStandalone.DEFAULT_CACHE_TTL_MS,
  };
}

async function saveSettings(input = {}) {
  const current = await loadSettings();
  const settings = {
    ...current,
    apiKey: input.apiKey === undefined ? current.apiKey : String(input.apiKey || '').trim(),
  };
  await writeStorage({ [SETTINGS_KEY]: settings });
  return { ...settings, apiKeyMasked: maskApiKey(settings.apiKey), apiKey: undefined };
}

function maskApiKey(apiKey) {
  const value = String(apiKey || '');
  return value ? `***${value.slice(-4)}` : '';
}

async function fetchJson(url) {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`Remote service returned non-JSON data (HTTP ${response.status})`);
  }
  if (!response.ok) throw new Error(body.message || `Remote service failed with HTTP ${response.status}`);
  return body;
}

async function resolveCurrentExitIp() {
  const body = await fetchJson(CURRENT_IP_URL);
  const ip = IPQSStandalone.normalizeIpAddress(body.ip);
  if (!ip) throw new Error('Could not determine the current exit IP');
  return ip;
}

async function loadCache() {
  const stored = await readStorage([CACHE_KEY]);
  return stored[CACHE_KEY] && typeof stored[CACHE_KEY] === 'object' ? stored[CACHE_KEY] : {};
}

async function lookupIp(input = {}) {
  const settings = await loadSettings();
  if (!settings.apiKey) throw new Error('Please save an IPQS API key first');
  const requestedIp = IPQSStandalone.normalizeIpAddress(input.ip) || await resolveCurrentExitIp();
  const cache = await loadCache();
  const cached = cache[requestedIp];
  if (!input.forceRefresh && IPQSStandalone.isCacheEntryFresh(cached, Date.now(), settings.cacheTtlMs)) {
    return { ...cached, cached: true };
  }
  const url = IPQSStandalone.buildIpqsLookupUrl(settings.apiKey, requestedIp);
  const payload = await fetchJson(url);
  const result = IPQSStandalone.normalizeIpqsResponse(payload, requestedIp);
  if (!result.success) throw new Error(result.message || 'IPQS lookup failed');
  result.riskLevel = IPQSStandalone.classifyRisk(result);
  const nextCache = IPQSStandalone.pruneCache({ ...cache, [requestedIp]: result });
  await writeStorage({ [CACHE_KEY]: nextCache });
  return { ...result, cached: false };
}

async function loadAccountUsage() {
  const settings = await loadSettings();
  if (!settings.apiKey) throw new Error('Please save an IPQS API key first');
  const payload = await fetchJson(IPQSStandalone.buildIpqsAccountUrl(settings.apiKey));
  if (payload.success !== true) throw new Error(payload.message || 'Could not load IPQS account usage');
  return {
    success: true,
    credits: Number(payload.credits),
    usage: Number(payload.usage),
    proxyUsage: Number(payload.proxy_usage),
    apiKeyMasked: maskApiKey(settings.apiKey),
  };
}

async function dispatchMessage(message = {}) {
  switch (message.type) {
    case 'ipqs-settings-load': {
      const settings = await loadSettings();
      return { apiKeyMasked: maskApiKey(settings.apiKey), hasApiKey: Boolean(settings.apiKey) };
    }
    case 'ipqs-settings-save':
      return saveSettings({ apiKey: message.apiKey });
    case 'ipqs-check':
      return lookupIp({ ip: message.ip, forceRefresh: Boolean(message.forceRefresh) });
    case 'ipqs-account-usage':
      return loadAccountUsage();
    case 'ipqs-cache-clear':
      await writeStorage({ [CACHE_KEY]: {} });
      return { cleared: true };
    default:
      throw new Error('Unsupported extension request');
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  dispatchMessage(message)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((error) => sendResponse({ ok: false, error: error && error.message ? error.message : String(error) }));
  return true;
});
