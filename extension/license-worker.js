/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* Online single-device licensing (12-char NC-XXXX-XXXX-XXXX) for NightCampExt v1.0.9 */
importScripts('license-config.js');

const config = globalThis.nightCampLicenseConfig;
const keyStore = 'nightcamp-license-key-v1';
const deviceStore = 'nightcamp-device-id-v1';
const usedKeysStore = 'nightcamp-used-keys-v1';
const cacheStore = 'nightcamp-license-cache-v1';
const offlineGraceMs = 5 * 60 * 1000;

void chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });

function normalizeKey(key) {
  const cleaned = String(key || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const raw = cleaned.startsWith('NC') ? cleaned.slice(2) : cleaned;
  if (raw.length !== 12) return null;
  return `NC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

async function deviceId() {
  const { [deviceStore]: existing } = await chrome.storage.local.get(deviceStore);
  if (typeof existing === 'string' && /^[a-f0-9]{16}$/.test(existing)) return existing;
  const id = [...crypto.getRandomValues(new Uint8Array(8))]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
  await chrome.storage.local.set({ [deviceStore]: id });
  return id;
}

async function getUsedKeys() {
  const { [usedKeysStore]: list } = await chrome.storage.local.get(usedKeysStore);
  return Array.isArray(list) ? list : [];
}

async function markKeyUsed(formattedKey) {
  if (!formattedKey) return;
  const list = await getUsedKeys();
  if (!list.includes(formattedKey)) {
    list.push(formattedKey);
    await chrome.storage.local.set({ [usedKeysStore]: list.slice(-200) });
  }
}

async function callLicenseServer(endpoint, payload) {
  const baseUrl = String(config?.apiUrl || '').replace(/\/+$/, '');
  if (!baseUrl) return { active: false, code: 'service_unconfigured' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: controller.signal
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') return { active: false, code: 'network_error', httpStatus: res.status, transient: true };
    return { httpStatus: res.status, ...data };
  } catch {
    return { active: false, code: 'network_error', transient: true };
  } finally {
    clearTimeout(timer);
  }
}

function buildSnapshot(remote, fallbackKey) {
  const now = Date.now();
  return {
    active: true,
    key: remote.key || fallbackKey,
    kind: remote.kind,
    expires: remote.expires,
    deadline: remote.deadline,
    deadlineCode: 'expired',
    checkedAt: now,
    updatedAt: now
  };
}

async function status() {
  if (!config || typeof config.apiUrl !== 'string' || !config.apiUrl) {
    return { active: false, code: 'service_unconfigured' };
  }
  const { [keyStore]: savedKey, [cacheStore]: cached } = await chrome.storage.local.get([keyStore, cacheStore]);
  if (!savedKey) return { active: false, code: 'key_required' };

  const dev = await deviceId();
  const remote = await callLicenseServer('/status', { key: savedKey, device: dev });

  if (remote.active === true) {
    const snapshot = buildSnapshot(remote, savedKey);
    await chrome.storage.local.set({ [cacheStore]: snapshot });
    return snapshot;
  }

  if (remote.transient && cached?.active && cached.deadline > Date.now() && (Date.now() - cached.checkedAt) < offlineGraceMs) {
    return { ...cached, key: cached.key || savedKey };
  }

  if (['expired', 'revoked', 'key_already_used', 'invalid_key', 'key_not_activated'].includes(remote.code)) {
    await markKeyUsed(savedKey);
    await chrome.storage.local.remove([keyStore, cacheStore]);
  }

  return {
    active: false,
    code: remote.code || 'invalid_key',
    deadlineCode: 'expired'
  };
}

async function activate(rawKey) {
  if (!config || typeof config.apiUrl !== 'string' || !config.apiUrl) {
    return { active: false, code: 'service_unconfigured' };
  }
  const formatted = normalizeKey(rawKey);
  if (!formatted) return { active: false, code: 'invalid_key' };

  const { [keyStore]: currentKey } = await chrome.storage.local.get(keyStore);
  const used = await getUsedKeys();
  if (used.includes(formatted) && formatted !== currentKey) {
    return { active: false, code: 'key_already_used' };
  }

  const dev = await deviceId();
  const remote = await callLicenseServer('/activate', { key: formatted, device: dev });

  if (remote.active === true) {
    if (currentKey && currentKey !== formatted) {
      await markKeyUsed(currentKey);
    }
    const updatedAt = Date.now();
    const snapshot = {
      ...buildSnapshot(remote, formatted),
      checkedAt: updatedAt,
      updatedAt
    };
    await chrome.storage.local.set({
      [keyStore]: formatted,
      [cacheStore]: snapshot,
      'nightcamp-license-updated-at': updatedAt
    });
    void notifyGameTabs(snapshot);
    return snapshot;
  }

  if (['expired', 'revoked', 'key_already_used'].includes(remote.code)) {
    await markKeyUsed(formatted);
  }
  return { active: false, code: remote.code || 'invalid_key', httpStatus: remote.httpStatus };
}

async function handle(message) {
  if (message.type === 'nightcamp:status') return status();
  if (message.type === 'nightcamp:device') return { device: await deviceId() };
  if (message.type === 'nightcamp:activate') return activate(message.key);
  return { active: false, code: 'invalid_key' };
}

async function notifyGameTabs(snapshot) {
  try {
    const tabs = await chrome.tabs.query({ url: 'https://play.nightcamp.app/*' });
    const payload = { type: 'nightcamp:license-updated', snapshot, updatedAt: snapshot.updatedAt || Date.now() };
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        void chrome.tabs.sendMessage(tab.id, payload).catch(() => {});
      }
    }
  } catch {}
}

let pending = Promise.resolve();
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  const popupBaseUrl = chrome.runtime.getURL('license.html');
  const ownPopup = typeof sender.url === 'string' && sender.url.startsWith(popupBaseUrl);
  const gameTab = sender.frameId === 0 && sender.url?.startsWith('https://play.nightcamp.app/');
  const type = message?.type;
  if (type === 'nightcamp:status') {
    if (!gameTab && !ownPopup) return;
  } else if (!ownPopup || !['nightcamp:activate', 'nightcamp:device'].includes(type)) {
    return;
  }
  pending = pending
    .then(() => handle(message))
    .then(respond, () => respond({ active: false, code: 'invalid_key' }));
  return true;
});
