/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
const status = document.getElementById('status');
const activeKeyBox = document.getElementById('activeKeyBox');
const activeKeyEl = document.getElementById('activeKey');
const form = document.getElementById('activate');
const key = document.getElementById('key');
const retry = document.getElementById('retry');
const cancelChange = document.getElementById('cancelChange');
const deviceBox = document.getElementById('deviceBox');
const deviceEl = document.getElementById('device');
const copyDevice = document.getElementById('copyDevice');
const activate = form.querySelector('button[type="submit"]');
const messages = {
  key_required: 'คีย์ใช้งานไม่ถูกต้อง · กรอกคีย์ที่ได้รับเพื่อเปิดใช้บนเครื่องนี้',
  invalid_key: 'คีย์ใช้งานไม่ถูกต้อง · ตรวจสอบแล้วลองใหม่',
  invalid_format: 'คีย์ใช้งานไม่ถูกต้อง · รูปแบบคีย์ไม่ครบถ้วน',
  invalid_signature: 'คีย์ใช้งานไม่ถูกต้อง · ลายเซ็นคีย์ไม่ตรงกับระบบ',
  invalid_payload: 'คีย์ใช้งานไม่ถูกต้อง · ข้อมูลในคีย์ไม่ถูกต้อง',
  key_already_used: 'คีย์ใช้งานไม่ถูกต้อง · คีย์นี้ถูกใช้งานกับเครื่องอื่นแล้ว',
  device_bound: 'คีย์ใช้งานไม่ถูกต้อง · คีย์นี้ล็อกไว้กับเครื่องอื่น',
  revoked: 'คีย์ใช้งานไม่ถูกต้อง · คีย์นี้ถูกระงับการใช้งาน',
  expired: 'คีย์ใช้งานไม่ถูกต้อง · คีย์หมดอายุแล้ว',
  service_unconfigured: 'รุ่นนี้ยังไม่ได้ตั้งค่ากุญแจตรวจคีย์',
  network_error: 'เกิดข้อผิดพลาดในการเชื่อมต่อ · กรุณาลองอีกครั้ง'
};

const forceChangeMode = new URLSearchParams(location.search).get('change') === '1';

function normalizeDisplayKey(raw) {
  const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.startsWith('NC') && clean.length === 14) {
    const r = clean.slice(2);
    return `NC-${r.slice(0, 4)}-${r.slice(4, 8)}-${r.slice(8, 12)}`;
  }
  return String(raw || '').trim();
}

function setActiveKeyDisplay(k) {
  const formatted = normalizeDisplayKey(k);
  if (formatted && activeKeyBox && activeKeyEl) {
    activeKeyEl.textContent = formatted;
    activeKeyBox.hidden = false;
    try { localStorage.setItem('nightcamp_last_active_key', formatted); } catch {}
  } else if (activeKeyBox) {
    activeKeyBox.hidden = true;
  }
}

function getSavedActiveKey() {
  try {
    return localStorage.getItem('nightcamp_last_active_key') || '';
  } catch {
    return '';
  }
}

function closeParentDialog() {
  try {
    window.parent?.postMessage({ type: 'nightcamp:close-license-dialog' }, '*');
  } catch {}
}

function showInvalidAlert(detailText) {
  const msg = detailText ? `คีย์ใช้งานไม่ถูกต้อง\n${detailText}` : 'คีย์ใช้งานไม่ถูกต้อง';
  try {
    window.alert(msg);
  } catch {}
}

function openChangeForm(customStatusText) {
  form.hidden = false;
  retry.hidden = true;
  if (cancelChange) cancelChange.hidden = false;
  key.disabled = false;
  activate.disabled = false;
  key.value = '';
  key.focus();
  const saved = getSavedActiveKey();
  if (saved) setActiveKeyDisplay(saved);
  status.textContent = customStatusText || 'กรอกคีย์ใหม่เพื่อเปลี่ยนสิทธิ์ใช้งาน';
}

function withTimeout(promise, ms = 4000) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(() => resolve({ ok: false, code: 'network_error', timedOut: true }), ms))
  ]);
}

async function send(type, values = {}) {
  for (const element of [key, activate, retry]) element.disabled = true;
  if (!forceChangeMode || type !== 'nightcamp:status') {
    status.textContent = 'กำลังตรวจสิทธิ์…';
  }
  const result = await withTimeout(
    chrome.runtime.sendMessage({ type, ...values }).catch(() => ({ ok: false, code: 'network_error' }))
  );
  for (const element of [key, activate, retry]) element.disabled = false;

  if (type === 'nightcamp:activate') {
    if (result?.active === true || result?.ok === true) {
      form.hidden = true;
      retry.hidden = true;
      if (cancelChange) cancelChange.hidden = true;
      const usedKey = result.key || values.key || '';
      setActiveKeyDisplay(usedKey);
      key.value = '';
      const until = result.kind === 'permanent' ? 'ถาวร'
        : result.expires
          ? new Date(result.expires * 1000).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })
          : 'ใช้งานได้';
      status.textContent = 'เปิดใช้งานแล้ว · ' + until;
      try {
        window.alert(`เปิดใช้งานคีย์สำเร็จแล้ว\nคีย์ใหม่: ${normalizeDisplayKey(usedKey)}\nหมดอายุ: ${until}`);
      } catch {}
      try {
        window.parent?.postMessage({ type: 'nightcamp:license-updated', payload: result }, '*');
      } catch {}
      closeParentDialog();
      return;
    }

    const code = result?.code || (result?.timedOut ? 'network_error' : 'invalid_key');
    const httpPart = result?.httpStatus ? ` HTTP ${result.httpStatus}` : ' no-http';
    const baseErr = messages[code] || messages.invalid_key;
    const errText = `${baseErr} [${code}${httpPart}]`;
    openChangeForm(errText);
    showInvalidAlert(errText);
    return;
  }

  if (forceChangeMode && type === 'nightcamp:status') {
    openChangeForm();
    return;
  }

  form.hidden = Boolean(result?.active);
  retry.hidden = Boolean(result?.active);
  if (cancelChange) cancelChange.hidden = true;
  activate.disabled = result?.code === 'service_unconfigured';
  if (result?.active) {
    key.value = '';
    const currentKey = result.key || getSavedActiveKey();
    if (currentKey) setActiveKeyDisplay(currentKey);
    const until = result.kind === 'permanent' ? 'ถาวร'
      : new Date(result.expires * 1000).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
    status.textContent = 'เปิดใช้งานแล้ว · ' + until;
  } else {
    setActiveKeyDisplay('');
    status.textContent = messages[result?.code] || messages.network_error;
  }
}

async function loadDevice() {
  const result = await withTimeout(
    chrome.runtime.sendMessage({ type: 'nightcamp:device' }).catch(() => null),
    2000
  );
  if (result && typeof result.device === 'string') {
    deviceEl.textContent = result.device;
    deviceBox.hidden = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  void send('nightcamp:activate', { key: key.value });
});
cancelChange?.addEventListener('click', () => {
  closeParentDialog();
});
retry.addEventListener('click', () => send('nightcamp:status'));
copyDevice.addEventListener('click', () => {
  void navigator.clipboard?.writeText(deviceEl.textContent).catch(() => {});
});

if (forceChangeMode) {
  openChangeForm();
}
void loadDevice();
void send('nightcamp:status');
