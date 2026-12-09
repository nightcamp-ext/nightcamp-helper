/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
globalThis.nightCampLicense = (() => {
  let unlocked = false;
  let deadline = 0;
  let deadlineCode;
  let kind;
  let currentKey = '';
  let deadlineTimer;
  let pollTimer;
  let updateControls;
  let invalidated = false;
  const now = () => performance.timeOrigin + performance.now();

  function isContextValid() {
    if (invalidated) return false;
    try {
      if (!chrome?.runtime?.id) {
        invalidated = true;
        return false;
      }
      return true;
    } catch {
      invalidated = true;
      return false;
    }
  }

  function isInvalidatedError(err) {
    const msg = String(err?.message || err || '');
    return msg.includes('Extension context invalidated');
  }

  function stopTimers() {
    clearTimeout(deadlineTimer);
    clearTimeout(pollTimer);
    deadlineTimer = undefined;
    pollTimer = undefined;
  }

  function markInvalidated() {
    invalidated = true;
    stopTimers();
  }

  function applyState(active, code, nextDeadline, nextKind, nextDeadlineCode, forceNotify = false, nextKey = '') {
    const prevDeadline = deadline;
    const prevKind = kind;
    const prevKey = currentKey;
    deadline = Number.isFinite(nextDeadline) ? nextDeadline : 0;
    deadlineCode = nextDeadlineCode;
    kind = nextKind;
    currentKey = active ? String(nextKey || currentKey || '').trim() : '';

    const changed =
      active !== unlocked ||
      deadline !== prevDeadline ||
      kind !== prevKind ||
      currentKey !== prevKey ||
      forceNotify;

    unlocked = active;
    if (typeof updateControls === 'function' && changed) {
      updateControls(active, code);
    }
  }

  function setUnlocked(active, code) {
    if (active === unlocked) return;
    unlocked = active;
    if (typeof updateControls === 'function') {
      updateControls(active, code);
    }
  }

  function allowed() {
    if (!isContextValid()) return false;
    if (unlocked && now() >= deadline) setUnlocked(false, deadlineCode);
    return unlocked;
  }

  function checkDeadline() {
    clearTimeout(deadlineTimer);
    if (!isContextValid()) return;
    if (allowed()) {
      deadlineTimer = setTimeout(checkDeadline, Math.max(0, Math.ceil(deadline - now())));
    }
  }

  function ingestResult(result, forceNotify = false) {
    if (!result || typeof result !== 'object') return;
    clearTimeout(deadlineTimer);
    const nextDeadline = Number.isFinite(result.deadline)
      ? result.deadline
      : (Number.isFinite(result.expires) ? result.expires * 1000 : 0);
    const nextDeadlineCode = result.deadlineCode;
    const nextKind = result.kind;
    const nextKey = typeof result.key === 'string' ? result.key.trim() : '';
    const active = result.active === true && nextDeadline > now();
    applyState(
      active,
      result.code || nextDeadlineCode || 'network_error',
      nextDeadline,
      nextKind,
      nextDeadlineCode,
      forceNotify,
      nextKey
    );
    if (active && isContextValid()) checkDeadline();
  }

  return {
    allowed,
    key() { return currentKey; },
    expiry() { return { active: unlocked, deadline, permanent: kind === 'permanent', key: currentKey }; },
    watch(callback) {
      updateControls = callback;
      async function poll() {
        clearTimeout(pollTimer);
        if (!isContextValid()) {
          markInvalidated();
          return;
        }

        let result = null;
        try {
          result = await chrome.runtime.sendMessage({ type: 'nightcamp:status' });
        } catch (err) {
          if (isInvalidatedError(err)) {
            markInvalidated();
            return;
          }
          result = null;
        }

        if (!isContextValid()) {
          markInvalidated();
          return;
        }

        if (result) {
          ingestResult(result, false);
        }

        if (isContextValid()) {
          pollTimer = setTimeout(poll, unlocked ? 12_000 : 3000);
        }
      }

      try {
        if (isContextValid()) {
          chrome.runtime.onMessage.addListener((message) => {
            if (!isContextValid()) {
              markInvalidated();
              return;
            }
            if (message?.type === 'nightcamp:license-updated' && message.snapshot) {
              ingestResult(message.snapshot, true);
              void poll();
            }
          });
        }
      } catch (err) {
        if (isInvalidatedError(err)) markInvalidated();
      }

      try {
        if (isContextValid()) {
          chrome.storage?.onChanged?.addListener((changes, area) => {
            if (!isContextValid()) {
              markInvalidated();
              return;
            }
            if (area !== 'local') return;
            const cachedChange = changes['nightcamp-license-cache-v1'];
            const updatedAtChange = changes['nightcamp-license-updated-at'];
            if (cachedChange?.newValue) {
              ingestResult(cachedChange.newValue, true);
            } else if (updatedAtChange?.newValue) {
              void poll();
            }
          });
        }
      } catch (err) {
        if (isInvalidatedError(err)) markInvalidated();
      }

      document.addEventListener('visibilitychange', () => {
        if (!isContextValid()) {
          markInvalidated();
          return;
        }
        allowed();
      });
      void poll();
    }
  };
})();