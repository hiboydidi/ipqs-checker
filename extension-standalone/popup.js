'use strict';

const elements = {
  apiKey: document.querySelector('#apiKey'),
  saveKey: document.querySelector('#saveKey'),
  usage: document.querySelector('#usage'),
  keyState: document.querySelector('#keyState'),
  ipAddress: document.querySelector('#ipAddress'),
  check: document.querySelector('#check'),
  refresh: document.querySelector('#refresh'),
  status: document.querySelector('#status'),
  result: document.querySelector('#result'),
  fraudScore: document.querySelector('#fraudScore'),
  riskLevel: document.querySelector('#riskLevel'),
  details: document.querySelector('#details'),
};

function sendMessage(message) {
  return chrome.runtime.sendMessage(message).then((response) => {
    if (!response || response.ok !== true) throw new Error(response && response.error ? response.error : 'Extension request failed');
    return response.data;
  });
}

function setBusy(isBusy) {
  elements.saveKey.disabled = isBusy;
  elements.usage.disabled = isBusy;
  elements.check.disabled = isBusy;
  elements.refresh.disabled = isBusy;
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('error', isError);
}

function addDetail(label, value) {
  const term = document.createElement('dt');
  const detail = document.createElement('dd');
  term.textContent = label;
  detail.textContent = value === undefined || value === null || value === '' ? '-' : String(value);
  elements.details.append(term, detail);
}

function renderResult(result) {
  elements.result.hidden = false;
  elements.fraudScore.textContent = result.fraudScore === null ? '-' : String(result.fraudScore);
  elements.riskLevel.textContent = result.riskLevel || 'unknown';
  elements.riskLevel.className = `badge ${result.riskLevel || 'unknown'}`;
  elements.details.replaceChildren();
  addDetail('IP', result.ip);
  addDetail('国家/地区', [result.countryCode, result.region, result.city].filter(Boolean).join(' / '));
  addDetail('ASN', result.asn ? `AS${result.asn}` : '');
  addDetail('ISP', result.isp);
  addDetail('Organization', result.organization);
  addDetail('Proxy', result.proxy);
  addDetail('VPN / Tor', `${result.vpn} / ${result.tor}`);
  addDetail('Active VPN / Tor', `${result.activeVpn} / ${result.activeTor}`);
  addDetail('Recent Abuse', result.recentAbuse);
  addDetail('Bot Status', result.botStatus);
  addDetail('Mobile', result.mobile);
  addDetail('缓存', result.cached ? '是' : '否');
  addDetail('检查时间', result.checkedAt);
}

async function runAction(action) {
  setBusy(true);
  setStatus('处理中...');
  try {
    await action();
  } catch (error) {
    setStatus(error && error.message ? error.message : String(error), true);
  } finally {
    setBusy(false);
  }
}

elements.saveKey.addEventListener('click', () => runAction(async () => {
  const apiKey = elements.apiKey.value.trim();
  if (!apiKey) throw new Error('请输入 IPQS API Key');
  const result = await sendMessage({ type: 'ipqs-settings-save', apiKey });
  elements.apiKey.value = '';
  elements.keyState.textContent = `已保存 ${result.apiKeyMasked}`;
  setStatus('API Key 已仅保存在本机扩展存储中。');
}));

elements.usage.addEventListener('click', () => runAction(async () => {
  const result = await sendMessage({ type: 'ipqs-account-usage' });
  setStatus(`Key ${result.apiKeyMasked}\n剩余额度：${result.credits}\n已使用：${result.usage}\nIP查询使用：${result.proxyUsage}`);
}));

async function checkIp(forceRefresh) {
  const result = await sendMessage({
    type: 'ipqs-check',
    ip: elements.ipAddress.value.trim(),
    forceRefresh,
  });
  renderResult(result);
  setStatus(result.cached ? '已读取本地缓存，不消耗新额度。' : 'IPQS 查询完成，本次通常消耗 1 个额度。');
}

elements.check.addEventListener('click', () => runAction(() => checkIp(false)));
elements.refresh.addEventListener('click', () => runAction(() => checkIp(true)));
elements.ipAddress.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') runAction(() => checkIp(false));
});

runAction(async () => {
  const settings = await sendMessage({ type: 'ipqs-settings-load' });
  elements.keyState.textContent = settings.hasApiKey ? `已保存 ${settings.apiKeyMasked}` : '尚未保存 API Key';
  setStatus('留空 IP 地址即可检查当前代理出口。');
});
