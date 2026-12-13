mountNightCampHelper();

function mountNightCampHelper() {
  'use strict';

  // Settings profiles keep each game ID's configuration separate in the same browser.
  const activeProfileKey = 'nightcamp-farm-helper-active-profile';
  const profileCount = 3;
  let activeProfile = 1;
  try {
    const saved = Number(localStorage.getItem(activeProfileKey));
    if (Number.isInteger(saved) && saved >= 1 && saved <= profileCount) activeProfile = saved;
  } catch {
    // Default to profile 1 when storage is unavailable.
  }
  const profileSuffix = activeProfile === 1 ? '' : '::p' + activeProfile;
  const preferencesKey = 'nightcamp-farm-helper-settings-v1' + profileSuffix;
  const farmAreasKey = 'nightcamp-farm-areas-v1' + profileSuffix;
  const farmHistoryKey = 'nightcamp-farm-helper-history-v1' + profileSuffix;
  const farmHistoryLimit = 20;
  const farmLootKey = 'nightcamp-farm-helper-loot-v1' + profileSuffix;
  const farmLootLimit = 100;
  let sessionStats = {
    active: false,
    hasRun: false,
    startedAt: 0,
    accumulatedMs: 0,
    coinsEarned: 0,
    cardsCount: 0,
    boxesCount: 0,
    campSalesCount: 0,
    downCount: 0
  };

  function resetSessionStats() {
    sessionStats = {
      active: true,
      hasRun: true,
      startedAt: Date.now(),
      accumulatedMs: 0,
      coinsEarned: 0,
      cardsCount: 0,
      boxesCount: 0,
      campSalesCount: 0,
      downCount: 0
    };
    renderSessionSummary();
  }

  function pauseSessionTimer() {
    if (!sessionStats.active) return;
    if (sessionStats.startedAt > 0) {
      sessionStats.accumulatedMs += Math.max(0, Date.now() - sessionStats.startedAt);
      sessionStats.startedAt = 0;
    }
    sessionStats.active = false;
    renderSessionSummary();
  }

  function currentSessionDurationMs() {
    const runningMs = sessionStats.active && sessionStats.startedAt > 0
      ? Math.max(0, Date.now() - sessionStats.startedAt)
      : 0;
    return sessionStats.accumulatedMs + runningMs;
  }

  function formatSessionDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hours = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const minutes = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const seconds = String(totalSec % 60).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }

  function addSessionCoins(amount) {
    if (!sessionStats.hasRun || !Number.isSafeInteger(amount) || amount <= 0) return;
    sessionStats.coinsEarned += amount;
    renderSessionSummary();
  }

  function addSessionCampSale(count = 1) {
    if (!sessionStats.hasRun || !Number.isSafeInteger(count) || count <= 0) return;
    sessionStats.campSalesCount += count;
    renderSessionSummary();
  }

  function addSessionDownCount(count = 1) {
    if (!sessionStats.hasRun || !Number.isSafeInteger(count) || count <= 0) return;
    sessionStats.downCount += count;
    renderSessionSummary();
  }

  function addSessionLoot(entry) {
    if (!sessionStats.hasRun || !entry) return;
    const qty = Number.isSafeInteger(entry.quantity) && entry.quantity > 0 ? entry.quantity : 1;
    if (/^random_box/i.test(entry.id || '')) {
      sessionStats.boxesCount += qty;
    } else if (/^bl_card_/i.test(entry.id || '')) {
      sessionStats.cardsCount += qty;
    }
    renderSessionSummary();
  }

  function renderSessionSummary() {
    const box = root.querySelector('[data-session-summary]');
    if (!box) return;
    if (!sessionStats.hasRun) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const coinsEl = box.querySelector('[data-stat-coins]');
    const cardsEl = box.querySelector('[data-stat-cards]');
    const boxesEl = box.querySelector('[data-stat-boxes]');
    const timeEl = box.querySelector('[data-stat-time]');
    const campEl = box.querySelector('[data-stat-camp]');
    const downEl = box.querySelector('[data-stat-down]');
    if (coinsEl) coinsEl.textContent = sessionStats.coinsEarned.toLocaleString('en-US') + ' เหรียญ';
    if (cardsEl) cardsEl.textContent = sessionStats.cardsCount.toLocaleString('en-US') + ' ใบ';
    if (boxesEl) boxesEl.textContent = sessionStats.boxesCount.toLocaleString('en-US') + ' กล่อง';
    if (timeEl) timeEl.textContent = formatSessionDuration(currentSessionDurationMs());
    if (campEl) campEl.textContent = sessionStats.campSalesCount.toLocaleString('en-US') + ' ครั้ง';
    if (downEl) downEl.textContent = sessionStats.downCount.toLocaleString('en-US') + ' ครั้ง';
  }
  // ใช้ไอคอนที่ส่งมาจากตัวเกมโดยตรงก่อน และมี fallback แยกตามประเภทไอเทมหากไม่มีรูปแนบมา
  const wikiLootIcons = {
    rune: 'https://play.nightcamp.app/wiki/assets/s2/cg_rune.webp',
    card: 'https://play.nightcamp.app/wiki/assets/s2/cg_card.webp',
    box: 'https://play.nightcamp.app/wiki/assets/s2/cg_box.webp'
  };
  const mapCatalogVersion = 6;
  const mapSortModes = {
    'level-asc': { field: 'level', direction: 1 },
    'level-desc': { field: 'level', direction: -1 },
    'exp-asc': { field: 'exp', direction: 1 },
    'exp-desc': { field: 'exp', direction: -1 }
  };
  const mapFitStates = {
    fit: { text: 'เหมาะกับเลเวล', pattern: /^(?:Level fits you right now|เลเวลเหมาะกับเราตอนนี้)$/i },
    hard: { text: 'ยังยาก', pattern: /^(?:Monsters still outclass you|มอนยังเก่งกว่าเราไป)$/i },
    easy: { text: 'ง่ายไป EXP น้อย', pattern: /^(?:Too easy, low EXP|ง่ายไปแล้ว EXP น้อย)$/i }
  };
  const starterMaps = [
    { name: 'Pumpkin Patch', region: 'woods' },
    { name: 'Ant Mine B1', region: 'woods', path: ['farm', 'antmine1'] },
    ...['Brook Source', 'Clearbrook Frog Marsh', 'Logjam Creek',
      'Spring Cave', 'Head-High Grassland', 'Moonlit Meadow']
      .map(name => ({ name, region: 'woods' }))
  ];
  const farmSubzones = new Map([
    ['Giant Pumpkin Patch', 'Pumpkin Patch'],
    ['Cornfield', 'Pumpkin Patch'],
    ['Abandoned Logging Camp', 'Logjam Creek'],
    ['Waterfall Rock Yard', 'Stepped Falls'],
    ['Rope Bridge End', 'Cliff Rope Bridge']
  ]);
  const learnedFarmAreas = readFarmAreas();
  const forestCampZone = /^(Forest Camp|Campfire Yard|Market Square|Guild Yard|Training Yard|Meeting Yard|Stargazing Hill|ค่ายกลางป่า|ลานตลาด|ลานกองไฟ)$/i;
  const farmPotions = ['ยาแดง', 'ยาฟ้า'];
  const potionColors = ['Red', 'Blue'];
  const potionSettingsOrder = [0, 1];
  const brewAmounts = [10, 50, 100];
  const shopQuantityLimit = 9999;
  const shopRetryDelayMs = 2000;
  const brewPauseMs = 1000;
  const brewRetryAfterMs = 45000;
  const brewConfirmTimeoutMs = 65000;
  const farmRetryDelayMs = 1500;
  const farmRetryLimit = 5;
  const farmRecoveryDelayMs = 2000;
  const postReviveWarpSettleMs = 1500;
  const helperWarpCooldownMs = 1550; // The game ignores another warp within 1,500 ms.
  const runOnce = action => action();
  const switchToShop = Symbol('switch to shop');
  const licenseLocked = Symbol('license locked');
  const userStop = Symbol('user stop');
  let run;
  let runDone;
  let licenseStop;
  let autoHandoff;
  let shopTripPending = false;
  let activeCampTripController = null;
  let scanning = false;
  let catalogScan;
  let startedAuto = false;
  let recording;
  let walkingToDestination = false;
  let lastHelperWarpAt = -Infinity;
  let nextReportCloseAt = 0;
  let tryReportCross = false;
  let trackingFarm = false;
  let farmHistory = [];
  let farmLoot = [];
  let stopVoice;
  let lastStatusMessage = '';
  let lastStatusChangeAt = performance.now();
  let watchdogAlerted = false;
  let activeCharacterName = '';
  class ReconnectRequested extends Error {}
  let preferences = {};
  try {
    preferences = JSON.parse(localStorage.getItem(preferencesKey)) || {};
  } catch {
    // The helper still works when browser storage is unavailable.
  }
  try {
    localStorage.removeItem(farmHistoryKey);
  } catch {
    // Ignore storage removal errors.
  }
  farmHistory = [];
  try {
    localStorage.removeItem(farmLootKey);
  } catch {
    // Ignore storage removal errors.
  }
  farmLoot = [];
  let restockEnabled = preferences.restockEnabled === true;
  let restockMethod = preferences.restockMethod === 'buy' ? 'buy' : 'brew';
  const savedMinimumPotionsBeforeSale = preferences.minimumPotionsBeforeSale;
  let minimumPotionsBeforeSale = Number.isSafeInteger(savedMinimumPotionsBeforeSale) &&
    savedMinimumPotionsBeforeSale >= 0 ? savedMinimumPotionsBeforeSale : 300;
  let restockSettings = potionColors.map((_, index) => {
    const saved = preferences.restockSettings?.[index];
    return {
      size: ['off', 'S', 'M', 'L'].includes(saved?.size) ? saved.size : 'S',
      threshold: Number.isSafeInteger(saved?.threshold) && saved.threshold >= 0 ? saved.threshold : 10,
      quantity: brewAmounts.includes(saved?.quantity) ? saved.quantity : 50,
      times: Number.isSafeInteger(saved?.times) && saved.times > 0 ? saved.times : 1
    };
  });
  let purchaseSettings = potionColors.map((_, index) => {
    const saved = preferences.purchaseSettings?.[index];
    return {
      size: ['off', 'S', 'M', 'L'].includes(saved?.size) ? saved.size : restockSettings[index].size,
      threshold: Number.isSafeInteger(saved?.threshold) && saved.threshold >= 0 ? saved.threshold : restockSettings[index].threshold,
      quantity: Number.isSafeInteger(saved?.quantity) && saved.quantity > 0 ? saved.quantity : 100
    };
  });
  const potionSizeOptions = '<option value="off">ข้ามยาชนิดนี้</option><option>S</option><option>M</option><option>L</option>';

  const panel = document.createElement('aside');
  panel.style.cssText = 'position:fixed;top:166px;left:12px;z-index:2147483647;max-width:calc(100vw - 12px)';
  const version = '1.0.20';
  const logo = chrome.runtime.getURL('nightcamp-logo.png');
  const root = panel.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { font: 14px/1.45 system-ui, sans-serif; color: #f4f6fc }
      details { width: max-content; max-width: calc(100vw - 12px) }
      summary { display: grid; place-content: center; width: 78px; height: 64px;
        border: 1px solid #61749a; border-radius: 12px; background: #101a30ed;
        box-shadow: 0 4px 12px #0008; cursor: grab; touch-action: none; user-select: none; overflow: hidden }
      summary::-webkit-details-marker { display: none }
      summary:active { cursor: grabbing }
      summary img { display: block; max-width: 72px; max-height: 58px; width: auto; height: auto; object-fit: contain; pointer-events: none }
      .settings { display: flex; flex-direction: column; width: 268px; max-width: calc(100vw - 34px); max-height: min(640px, calc(100vh - 80px));
        overflow: hidden; margin-top: 5px; border: 1px solid #61749a; border-radius: 9px;
        background: #172841; box-shadow: 0 5px 16px #0007; font-size: 12px }
      .settings-fixed { flex: none; padding: 6px 8px 5px; background: #172841; border-bottom: 1px solid #2f456a; z-index: 2 }
      .settings-scroll { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: hidden; padding: 4px 8px 6px }
      .farm-scroll-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-right: 2px }
      .farm-tabs { flex: none; display: grid; grid-template-columns: auto auto auto; gap: 3px; margin: 5px 0 6px; padding: 3px;
        border: 1px solid #2f456a; border-radius: 7px; background: #0f1d33 }
      .farm-tab-btn { margin: 0 !important; padding: 4px 5px !important; font-size: 10px; line-height: 1.2;
        border-radius: 5px; background: transparent; color: #bed0e8; font-weight: 700; text-align: center }
      .farm-tab-btn:hover { background: #1e3352; color: #f4f6fc }
      .farm-tab-btn.active { background: #ffcc55; color: #14233a }
      .farm-tab-panel { margin-top: 2px }
      .settings [hidden], dialog [hidden] { display: none }
      header { display: flex; flex-direction: column; gap: 2px; color: #ffda82; font-weight: 700 }
      .header-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px }
      .header-title { flex: 1; min-width: 72px; line-height: 1.2; word-break: keep-all }
      .header-version { display: block; margin-top: 2px; font-size: 11px; color: #bed0e8; font-weight: 600 }
      .header-right { display: flex; flex-direction: column; align-items: stretch; gap: 3px; flex: none; min-width: 118px }
      .header-badges { display: flex; align-items: center; justify-content: flex-end; gap: 4px }
      .header-start-btn { width: 100%; margin: 0 !important; padding: 4px 8px !important; font-size: 12px;
        line-height: 1.2; border-radius: 5px; background: #ffcc55; color: #14233a; font-weight: 800;
        box-shadow: 0 1px 3px #0005 }
      .header-start-btn.running { background: #ef5350; color: #fff }
      .header-start-btn:disabled { opacity: .6; cursor: default }
      .status-timer-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 2px }
      .header-status { flex: 1; min-width: 0; margin: 0; font-size: 11px; line-height: 1.3; color: #9fd3ff; font-weight: 600;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
      .header-sub { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 16px }
      .key-tier-badge { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 4px;
        font-size: 10px; font-weight: 700; line-height: 1.3; white-space: nowrap;
        border: 1px solid #4e89c9; background: #162e4d; color: #9fd3ff }
      .key-tier-badge.permanent { border-color: #3ca36a; background: #123b27; color: #8ff5b5 }
      .key-tier-badge.expired { border-color: #b85656; background: #3b171b; color: #ff9b9b }
      .hotkey-hint { color: #bed0e8; font-size: 10px; font-weight: 400; white-space: nowrap }
      button.header-history-btn { width: auto; margin: 0; padding: 2px 7px; font-size: 10.5px; line-height: 1.25;
        border-radius: 5px; background: #283f60; color: #f4f6fc; border: 1px solid #61749a; font-weight: 700 }
      button.header-history-btn:hover { background: #365173 }
      .license-bar { display: flex; align-items: center; justify-content: space-between; gap: 6px;
        margin: 4px 0 2px; padding: 3px 6px; border-radius: 6px; border: 1px solid #2f456a;
        background: #0f1d33; font-size: 10.5px }
      .license-status { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        color: #9fd3ff; font-weight: 600 }
      .license-status.expired, .license-status.missing { color: #ff9b9b }
      .license-status.expiring { color: #ffd479 }
      .license-status.ok { color: #8ff5b5 }
      button.license-pill-btn { width: auto; flex: none; margin: 0; padding: 2px 7px; font-size: 10.5px;
        line-height: 1.25; border-radius: 4px; background: #ffcc55; color: #14233a; font-weight: 700 }

      /* ขยับโปรไฟล์เข้ามาซ้าย ลดความกว้างโหมดลงให้พอดีไม่ตกขอบ */
      .mode-profile-row { display: grid; grid-template-columns: minmax(0, 1fr) 64px; gap: 6px; align-items: end; margin-top: 2px }
      .mode-profile-field { display: flex; flex-direction: column; min-width: 0; margin-top: 0 !important }
      .mode-profile-label { display: block; line-height: 1.25; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
      .mode-profile-row select { margin: 0 !important; padding: 4px 5px !important; min-width: 0 }

      .license-timer { display: inline-flex; align-items: center; gap: 2px; flex: none; font-size: 10.5px; color: #bed0e8; white-space: nowrap }
      .license-timer b { color: #8ff5b5; font-weight: 700 }
      .license-timer.expiring b { color: #ffd479 }
      .license-timer.expired b { color: #ff9b9b }
      .bot-badge { flex: none; padding: 2px 6px; border-radius: 5px; font-size: 10.5px; font-weight: 700;
        line-height: 1.25; border: 1px solid #61749a; background: #243854; color: #ffd479; white-space: nowrap }
      .bot-badge.running { border-color: #46b874; background: #16442d; color: #8ff5b5 }
      small { color: #bed0e8; font-weight: 400 }
      select, button, input[type="search"], dialog input[type="number"] { box-sizing: border-box; width: 100%; margin: 6px 0;
        padding: 6px 8px; border-radius: 5px; font: inherit }
      button { background: #ffcc55; color: #14233a; border: 0; font-weight: 700; cursor: pointer }
      button[data-record] { background: #253d5b; color: #f4f6fc }
      .settings select, .settings button, .settings input[type="search"] { margin: 3px 0; padding: 4px 6px }
      .settings label { margin-top: 3px }
      .settings input[type="checkbox"] { margin: 0 5px 0 0; vertical-align: -2px }

      /* จัดแนวฟอร์มให้ตรงกัน (|) และผลักกล่องตัวเลข + หน่วยไปชิดขวาในคอลัมน์เดียวกัน */
      .group label:not(.sell-threshold-row label):not(.inline-threshold-row label):not(.grade-grid label) {
        display: flex; align-items: flex-start; gap: 5px; margin-top: 4px; line-height: 1.3; text-align: left
      }
      .group label:not(.sell-threshold-row label):not(.inline-threshold-row label):not(.grade-grid label) > input[type="checkbox"] {
        flex: none; margin: 2px 0 0 0
      }
      .sell-threshold-row, .inline-threshold-row { display: flex; align-items: center; gap: 4px; margin-top: 4px; line-height: 1.3 }
      .sell-threshold-row label, .inline-threshold-row label { display: flex; align-items: center; gap: 5px; flex: 1 1 auto; min-width: 0; margin-top: 0; line-height: 1.25; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
      .sell-threshold-row input[type="checkbox"], .inline-threshold-row input[type="checkbox"] { flex: none; margin: 0 }
      .sell-threshold-row select, .inline-threshold-row select, .inline-threshold-row input[type="number"] { flex: none; display: inline-block; width: 48px; margin-left: auto; padding: 1px 4px; font-size: 11px; border: 0; border-radius: 5px; background: #f4f6fc; color: #14233a; font-weight: 600; text-align: center; box-sizing: border-box }
      .sell-threshold-row > span:last-child, .inline-threshold-row > span:last-child { flex: none; width: 26px; white-space: nowrap; font-size: 11px; color: #dce8f8; font-weight: 600; text-align: left }

      .group { margin-top: 8px; padding: 6px 9px 8px; border: 1px solid #2f456a;
        border-radius: 8px; background: #0f1d33 }
      .group-title { color: #ffda82; font-weight: 700; font-size: 10.5px; letter-spacing: .4px;
        text-transform: uppercase; opacity: .8; margin-bottom: 1px }
      .group > label:first-of-type { margin-top: 2px }
      .sellgear { margin-top: 5px }
      .sellgear > span { display: block; color: #bed0e8; margin-bottom: 1px }
      .grade-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 8px }
      .grade-grid label { display: flex; align-items: center; gap: 5px; margin-top: 1px; text-align: left }
      .grade-grid input[type="checkbox"] { flex: none; margin: 0 }
      .utility-row { display: flex; gap: 5px; justify-content: flex-end; margin-top: 4px }
      .utility-row button, button[data-load-maps] { width: auto; font-size: 11.5px;
        background: #283f60; color: #f4f6fc }
       .farm-spot-actions { justify-content: flex-start }
      button[data-go-shop]:disabled { opacity: .55; cursor: default }
      button[data-map-picker] { display: flex; align-items: center; justify-content: space-between; gap: 5px;
        text-align: left; background: #f4f6fc; color: #14233a; min-height: 27px; border: 1px solid transparent }
      button[data-map-picker][data-map-fit="fit"] { background: #16442f; color: #a5e6b6; border-color: #3ca36a }
      button[data-map-picker][data-map-fit="hard"] { background: #461b21; color: #ffb0b0; border-color: #c25959 }
      button[data-map-picker][data-map-fit="easy"] { background: #263244; color: #aebbcf; border-color: #556680 }
      button[data-map-picker]::after { content: '▾'; flex: none }
      button[data-map-picker][aria-expanded="true"]::after { content: '▴' }
      .map-picker-menu { padding: 3px; border: 1px solid #61749a; border-radius: 5px }
      .map-caption { display: block; margin-top: 3px }
      input[type="search"] { background: #f4f6fc; color: #14233a; border: 1px solid #8799b3 }
      .map-results { max-height: 176px; overflow-y: auto;
        border-radius: 4px; padding: 2px; background: #101a30 }
      .map-results button { display: flex; flex-direction: column; align-items: flex-start; gap: 1px;
        margin: 0; padding: 6px 8px !important; text-align: left; background: transparent;
        color: #f4f6fc; font-weight: 700; font-size: 12px; line-height: 1.25; overflow-wrap: anywhere }
      .map-results button:hover, .map-results button:focus-visible { background: #365173 }
      .map-result-meta { color: #b8cae2; font-size: 10.5px; font-weight: 500; line-height: 1.2; white-space: nowrap }
      .map-results button[data-map-fit="fit"] { color: #a5e6b6 }
      .map-results button[data-map-fit="hard"] { color: #ffb0b0 }
      .map-results button[data-map-fit="easy"] { color: #aebbcf }
      .map-result-fit { font-size: 10px; font-weight: 400 }
      .map-results small { display: block; padding: 4px 6px }
      .map-picker-actions { display: flex; gap: 5px; align-items: center }
      .map-picker-actions select { flex: 1; min-width: 0; font-size: 11.5px; color: #14233a; background: #f4f6fc }
      .map-picker-actions button { flex: none }
      label { display: block; margin-top: 6px }
      p { margin: 6px 0 0; overflow-wrap: anywhere }
      .ore-info { display: grid; grid-template-columns: 24px 1fr; align-items: center;
        gap: 7px; margin: 6px 0 8px; color: #bed0e8; font-size: 12px }
      .ore-icon { width: 24px; height: 24px; background-repeat: no-repeat }
      .ore-info a { color: #ffda82 }
      .restock-toggle { display: flex; align-items: flex-start; gap: 5px }
      .restock-edit, .restock-cancel { background: #283f60; color: #f4f6fc }
      dialog { box-sizing: border-box; width: 460px; max-width: calc(100vw - 24px); max-height: calc(100dvh - 28px);
        background: #172841; color: #f4f6fc; border: 1px solid #61749a; border-radius: 10px; padding: 14px;
        box-shadow: 0 8px 28px #0009 }
      dialog::backdrop { background: #070e19a8 }
      dialog h2 { color: #ffda82; margin: 0 0 12px; font-size: 17px }
      dialog fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px;
        border: 1px solid #61749a; border-radius: 5px; margin: 0 0 10px; padding: 5px 10px }
      dialog legend { color: #ffda82; padding: 0 5px }
      dialog input[type="number"] { border: 1px solid #8799b3; background: #f4f6fc; color: #14233a }
      .restock-actions { display: flex; gap: 8px }
      [data-license-info] { display: block; margin-top: 2px; color: #9fd3ff }
      [data-license-dialog] iframe { display: block; border: 0; width: 100%; height: 270px }
      .farm-history { list-style: none; margin: 8px 0; padding: 0; max-height: min(45vh, 290px); overflow-y: auto }
      .farm-history li { padding: 5px 4px; border-bottom: 1px solid #61749a55; overflow-wrap: anywhere }
      .farm-history time { display: block; color: #bed0e8; font-size: 11px }
      .history-views { display: flex; gap: 5px }
      .history-views button[aria-pressed="false"] { background: #283f60; color: #f4f6fc }
      .farm-loot li { display: grid; grid-template-columns: 30px minmax(0, 1fr); align-items: center; gap: 8px }
      .farm-loot img { width: 30px; height: 30px; object-fit: contain }
      .session-summary { margin: 8px 0; padding: 10px 11px; border: 1px solid #355078;
        border-radius: 10px; background: #101d32 }
      .session-summary-title { display: flex; align-items: center; gap: 6px; font-size: 13px;
        font-weight: 700; color: #ffda82; margin-bottom: 8px }
      .session-summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; font-size: 12px }
      .session-stat { display: flex; flex-direction: column; justify-content: center; min-height: 62px;
        padding: 8px 10px; border-radius: 8px; background: #1b2c47; border: 1px solid #2e4970 }
      .session-stat-head { display: flex; align-items: center; gap: 6px; color: #e2ecf9; font-size: 11.5px; line-height: 1.25 }
      .session-stat-emoji { flex: none; font-size: 14px; line-height: 1 }
      .session-stat-value { margin-top: 6px; color: #38d996; font-size: 15px; font-weight: 800; line-height: 1.2 }
      .session-stat-value.gold { color: #ffd466 }
      .session-stat-multi { justify-content: space-between; gap: 5px; padding: 8px 10px }
      .session-mini-row { display: flex; align-items: center; justify-content: space-between; gap: 6px;
        font-size: 11px; line-height: 1.3; color: #e2ecf9 }
      .session-mini-label { display: inline-flex; align-items: center; gap: 5px; min-width: 0; color: #d6e4f7 }
      .session-mini-label span:first-child { flex: none; font-size: 12px }
      .session-mini-val { flex: none; font-weight: 700; color: #38d996; white-space: nowrap }
      .session-mini-val.gold { color: #ffd466 }
      .session-mini-val.warn { color: #ff7b7b }
    </style>
    <details>
      <summary aria-label="Night Camp Helper v${version}" title="คลิกเพื่อเปิด · ลากเพื่อย้าย">
        <img src="${logo}" alt="NC Helper" draggable="false" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
        <span style="display:none;align-items:center;justify-content:center;gap:4px;color:#ffda82;font-weight:800;font-size:13px;letter-spacing:.3px">🔥 NC</span>
      </summary>
      <div class="settings">
      <div class="settings-fixed">
        <header>
          <div class="header-top">
            <div class="header-title"><span>Night Camp Helper</span> <small class="header-version">v${version}</small></div>
            <div class="header-right">
              <div class="header-badges"><span class="bot-badge" data-bot-badge title="กดปุ่ม F2 เพื่อเริ่มหรือหยุดบอท">F2 · พร้อมเริ่ม</span><button type="button" class="header-history-btn" data-history-open>ประวัติ</button></div>
              <button type="button" class="header-start-btn" data-start>เริ่ม</button>
            </div>
          </div>
          <div class="header-sub"><span class="key-tier-badge" data-key-tier hidden></span><span class="hotkey-hint">กด F2 เพื่อเริ่ม / หยุดบอท</span></div>
        </header>
        <div class="license-bar"><span class="license-status missing" data-license-info>ยังไม่ได้ใส่ Key</span><button type="button" class="license-pill-btn" data-license-open>เปิดใช้คีย์</button></div>
        <div class="status-timer-row"><p class="header-status" role="status">พร้อม</p></div>
      </div>
      <div class="settings-scroll" data-license-controls inert>
      <div class="mode-profile-row">
        <div class="mode-profile-field">
          <span class="mode-profile-label">โหมด</span>
          <select data-mode aria-label="โหมด">
            <option value="farm">ฟาร์มมอนสเตอร์</option>
            <option value="mine">ขุดแร่</option>
            <option value="quest">ออโต้เควสเนื้อเรื่อง</option>
          </select>
        </div>
        <label class="mode-profile-field" title="แยกการตั้งค่าของแต่ละไอดีเกม เปลี่ยนโปรไฟล์แล้วหน้าเกมจะรีเฟรชหนึ่งครั้ง">
          <span class="mode-profile-label">โปรไฟล์</span>
          <select data-profile aria-label="โปรไฟล์"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select>
        </label>
      </div>
      <section data-farm-settings style="display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden">
        <div class="farm-tabs" role="tablist" aria-label="หมวดตั้งค่าฟาร์ม">
          <button type="button" role="tab" class="farm-tab-btn active" data-farm-tab="map" aria-selected="true">แมพ &amp; ขาย</button>
          <button type="button" role="tab" class="farm-tab-btn" data-farm-tab="heal" aria-selected="false">ยา &amp; ซ่อม</button>
          <button type="button" role="tab" class="farm-tab-btn" data-farm-tab="auto" aria-selected="false">อัตโนมัติ</button>
        </div>
        <div class="farm-scroll-body">
        <div class="farm-tab-panel" data-farm-tab-panel="map">
          <span class="map-caption">แผนที่ฟาร์ม</span>
          <button type="button" data-map-picker aria-expanded="false" aria-controls="nightcamp-map-picker"></button>
          <div id="nightcamp-map-picker" class="map-picker-menu" data-map-menu hidden>
            <input type="search" data-map-search aria-label="ค้นหาแผนที่ฟาร์ม" aria-controls="nightcamp-map-results"
              placeholder="พิมพ์ชื่อแมพ…" autocomplete="off" spellcheck="false">
            <div class="map-results" id="nightcamp-map-results" data-map-results role="group"
              aria-label="ผลการค้นหาแผนที่" hidden></div>
             <div class="map-picker-actions">
               <select data-map-sort aria-label="เรียงผลค้นหาแมพ">
                 <option value="match">ตามคำค้น</option>
                 <option value="level-asc">เลเวลน้อยก่อน</option>
                 <option value="level-desc">เลเวลมากก่อน</option>
                 <option value="exp-desc">EXP มากก่อน</option>
                 <option value="exp-asc">EXP น้อยก่อน</option>
               </select>
               <button type="button" data-load-maps>โหลดแมพจากเกม</button>
             </div>
             <div class="utility-row farm-spot-actions">
               <button type="button" data-hide-farm-map>ลบแมพที่เลือก</button>
               <button type="button" data-restore-farm-maps hidden>คืนแมพที่ลบ</button>
             </div>
          </div>
          <select aria-label="แผนที่ฟาร์ม" hidden></select>
           <div class="utility-row farm-spot-actions">
             <button type="button" data-save-farm-spot>บันทึกจุดฟาร์มตรงนี้</button>
             <button type="button" data-clear-farm-spot hidden>ลบจุด</button>
           </div>
           <small data-farm-spot-label hidden></small>
          <div class="group">
            <div class="group-title">การขาย</div>
            <div class="sell-threshold-row"><label><input type="checkbox" data-sell> ขายวัสดุเมื่อถึง</label> <select data-sell-threshold><option value="50">50</option><option value="70">70</option><option value="90">90</option></select><span>%</span></div>
            <label title="ทุกครั้งที่กลับถึงแคมป์ (เติมยา ซ่อม หรือฟื้นหลังตาย) จะแวะขายของที่ร้านลุงโกโก้ ถ้าไม่มีของขายจะข้ามไป"><input type="checkbox" data-sell-every-camp> ขายของทุกครั้งที่กลับแคมป์</label>
            <div class="sellgear" title="ขายอุปกรณ์ตามระดับที่ติ๊ก ที่ร้านลุงโกโก้ตอนขายของ · เกมกันของที่ใส่อยู่และที่ล็อกไว้ให้อยู่แล้ว · ไม่ติ๊ก = ไม่ขายอุปกรณ์">
              <span>ขายอุปกรณ์ระดับ:</span>
              <div class="grade-grid">
                <label><input type="checkbox" data-sellgear="Common"> Common</label>
                <label><input type="checkbox" data-sellgear="Good"> Good</label>
                <label><input type="checkbox" data-sellgear="Special"> Special</label>
                <label><input type="checkbox" data-sellgear="Perfect"> Perfect</label>
              </div>
            </div>
            <label title="ไม่ขายอุปกรณ์ที่ค่าสเตตัสออกมาระดับ Luck ท็อป (ดีสุด) แม้จะติ๊กระดับนั้นไว้"><input type="checkbox" data-keep-top-luck> เก็บของ Luck ท็อป (ไม่ขายแม้ติ๊กระดับ)</label>
            <label title="เมื่อช่องอุปกรณ์ในกระเป๋าใกล้เต็ม จะกด Store All เก็บอุปกรณ์ที่ไม่ได้ใส่เข้าคลังรวม (ของใส่อยู่/ล็อกไม่ถูกเก็บ)"><input type="checkbox" data-store-gear> เก็บอุปกรณ์เข้าคลังเมื่อกระเป๋าใกล้เต็ม</label>
          </div>
        </div>
        <div class="farm-tab-panel" data-farm-tab-panel="heal" hidden>
          <div class="group">
            <div class="group-title">ยา &amp; ซ่อม</div>
            <div class="inline-threshold-row" title="เมื่อความทนอาวุธที่ใส่อยู่ถึงเกณฑ์ จะวาร์ปกลับค่ายไปซ่อม (และขายของถ้าเปิด 'ขายของทุกครั้งที่กลับแคมป์') แล้วกลับมาฟาร์มจุดเดิม"><label><input type="checkbox" data-auto-repair> ซ่อมเมื่ออาวุธเหลือ</label> <select data-repair-threshold><option value="90">90</option><option value="20">20</option><option value="15">15</option><option value="10">10</option></select><span>%</span></div>
            <label><input type="checkbox" data-travel-heal> ใช้ยาแดงระหว่างทางเมื่อ HP เหลือ 50%</label>
            <label class="restock-toggle"><input type="checkbox" data-restock> วาร์ปกลับค่ายเติมยาอัตโนมัติ</label>
            <div class="utility-row">
              <button type="button" data-restock-edit class="restock-edit" hidden>ตั้งค่าเติมยา</button>
              <button type="button" data-go-shop title="วาร์ปกลับ Forest Camp 20 เหรียญ แล้วเดินไปร้าน Uncle Coco">วาร์ปกลับแคมป์</button>
            </div>
          </div>
        </div>
        <div class="farm-tab-panel" data-farm-tab-panel="auto" hidden>
          <div class="group">
            <div class="group-title">อัตโนมัติ</div>
            <label title="ใช้เหรียญตามราคาที่เกมแสดง ถ้าวาร์ปไม่ได้จะเดิน"><input type="checkbox" data-farm-warp> วาร์ปไปแมพฟาร์มเมื่อทำได้</label>
            <label title="เมื่อถึงคิวกลับแคมป์ (ยาต่ำหรืออาวุธใกล้พัง) จะซ่อม → เติมยา → ขายขยะให้หมด ครบชุดก่อนวาร์ปกลับฟาร์มจุดเดิม ต้องเปิด 'วาร์ปกลับค่ายเติมยาอัตโนมัติ' ด้วย"><input type="checkbox" data-camp-routine> ทำกิจวัตรที่แคมป์ครบชุดก่อนออกฟาร์ม</label>
            <label><input type="checkbox" data-auto-restart> เริ่มใหม่เมื่อบอทหยุดเอง</label>
            <div class="inline-threshold-row" title="เมื่อตัวละครล้มครบตามจำนวนรอบที่กำหนด บอทจะหยุดทำงานอัตโนมัติ"><label><input type="checkbox" data-stop-on-death> หยุดเมื่อตายครบ</label> <input type="number" data-max-deaths min="1" max="999" step="1" value="3"><span>รอบ</span></div>
            <div class="inline-threshold-row" title="ถ้าสถานะในแผงไม่เปลี่ยนนานเกินเวลาที่ตั้ง (อาจค้าง) จะเล่นเสียงเตือนและหยุดบอท เพื่อให้มาตรวจ"><label><input type="checkbox" data-watchdog> เตือนเมื่อค้างเกิน</label> <select data-watchdog-min><option value="3">3</option><option value="5">5</option><option value="10">10</option></select><span>นาที</span></div>
          </div>
        </div>
        </div>
      </section>
      <section data-mine-settings hidden style="overflow-y:auto;flex:1 1 auto;min-height:0">
        <label>แร่ที่ต้องการขุด <select data-ore></select></label>
        <div class="ore-info">
          <span class="ore-icon" data-ore-icon aria-hidden="true"></span>
          <div><span data-ore-details></span>
            <a href="https://play.nightcamp.app/wiki/life.html#mine" target="_blank" rel="noopener">คู่มือขุดแร่</a>
          </div>
        </div>
        <label>จุดขุด <select data-mine-map></select></label>
        <label><input type="checkbox" data-warp> ใช้วาร์ปด้วยเหรียญเกม</label>
        <label><input type="checkbox" data-hop> เปลี่ยนแชนแนลเมื่อหาแร่ไม่เจอ</label>
        <label>เมื่อกระเป๋าถึง 90%
          <select data-mine-materials>
            <option value="keep">เก็บวัสดุไว้</option>
            <option value="sell">ขายวัสดุทั้งหมด</option>
          </select>
        </label>
        <button type="button" data-record hidden>จำรูปสายแร่</button>
        <small data-known-spots>ยังไม่มีจุดแร่ที่จำไว้</small>
        <button type="button" data-clear-spots hidden>ลบจุดแร่ที่จำไว้</button>
      </section>
      <section data-quest-settings hidden style="overflow-y:auto;flex:1 1 auto;min-height:0">
        <p>ใช้ Quest AUTO ของเกม เมื่อเควสให้แจกแต้มจะรีเซ็ต แล้วลง STR ก่อน AGI</p>
      </section>
      </div>
      </div>
    </details>
    <dialog aria-label="ไลเซนส์ Night Camp Helper" data-license-dialog>
      <iframe title="กรอกคีย์ Night Camp Helper" referrerpolicy="no-referrer"></iframe>
      <button type="button" data-license-close>ปิด</button>
    </dialog>
    <dialog aria-labelledby="farm-history-title" data-history-dialog>
      <h2 id="farm-history-title">ประวัติฟาร์มมอนสเตอร์</h2>
      <div class="history-views" role="group" aria-label="เลือกประวัติที่ต้องการดู">
        <button type="button" data-history-loot aria-pressed="true">รูน การ์ด และกล่อง</button>
        <button type="button" data-history-activity aria-pressed="false">สถานะฟาร์ม</button>
      </div>
      <section data-history-loot-view>
        <div class="session-summary" data-session-summary hidden>
          <div class="session-summary-title"><span>📈</span><span>สรุปรอบที่เปิดบอทล่าสุด</span></div>
          <div class="session-summary-grid">
            <div class="session-stat">
              <div class="session-stat-head"><span class="session-stat-emoji">🪙</span><span>เงินที่ได้จากการขาย</span></div>
              <b class="session-stat-value gold" data-stat-coins>0 เหรียญ</b>
            </div>
            <div class="session-stat">
              <div class="session-stat-head"><span class="session-stat-emoji">🃏</span><span>การ์ด</span></div>
              <b class="session-stat-value" data-stat-cards>0 ใบ</b>
            </div>
            <div class="session-stat">
              <div class="session-stat-head"><span class="session-stat-emoji">🎁</span><span>กล่อง (Random Box)</span></div>
              <b class="session-stat-value gold" data-stat-boxes>0 กล่อง</b>
            </div>
            <div class="session-stat session-stat-multi">
              <div class="session-mini-row">
                <span class="session-mini-label"><span>⏱️</span><span>เวลาที่ฟาร์ม</span></span>
                <b class="session-mini-val" data-stat-time>00:00:00</b>
              </div>
              <div class="session-mini-row">
                <span class="session-mini-label"><span>🏕️</span><span>กลับค่าย / ขายของ</span></span>
                <b class="session-mini-val gold" data-stat-camp>0 ครั้ง</b>
              </div>
              <div class="session-mini-row">
                <span class="session-mini-label"><span>💫</span><span>บอทล้ม (ฟื้นตัว)</span></span>
                <b class="session-mini-val warn" data-stat-down>0 ครั้ง</b>
              </div>
            </div>
          </div>
        </div>
        <p data-loot-empty>ยังไม่ได้รับรูน การ์ด หรือ Random box ระหว่างฟาร์ม</p>
        <ul class="farm-history farm-loot" data-loot-list hidden></ul>
      </section>
      <section data-history-activity-view hidden>
        <p data-history-empty>ยังไม่มีประวัติการฟาร์ม</p>
        <ul class="farm-history" data-history-list hidden></ul>
      </section>
      <label><input type="checkbox" data-stop-voice> เปิดเสียงเตือนเมื่อบอทหยุดเอง</label>
      <p data-voice-feedback role="status" hidden></p>
      <div class="restock-actions">
        <button type="button" data-voice-preview class="restock-cancel">ทดสอบเสียง</button>
        <button type="button" data-history-close>ปิด</button>
      </div>
    </dialog>
    <dialog aria-labelledby="restock-title" data-restock-dialog>
      <form data-restock-form>
        <h2 id="restock-title">ตั้งค่าเติมยาอัตโนมัติ</h2>
        <label>วิธีเติมยา <select data-restock-method><option value="brew">แลกยา</option><option value="buy">ซื้อยาจาก Uncle Coco</option></select></label>
        <section data-brew-settings>
        <label>เติมก่อนขายเมื่อเหลือต่ำกว่า (ขวด)
          <input data-minimum-potions-before-sale type="number" min="0" step="1" required
            aria-describedby="restock-before-sale-help">
        </label>
        <small id="restock-before-sale-help">ใช้กับขนาดยาแดงและยาฟ้าที่เลือก ตั้ง 0 เพื่อข้ามการเติมก่อนขาย</small>
        ${potionSettingsOrder.map(index => `
          <fieldset data-restock-potion="${index}">
            <legend>${farmPotions[index]}</legend>
            <label>ขนาดยา <select name="size">${potionSizeOptions}</select></label>
            <label>กลับเมื่อเหลือไม่เกิน <input name="threshold" type="number" min="0" step="1" required></label>
            <label>ขวดต่อครั้ง <select name="quantity">${brewAmounts.map(amount => `<option>${amount}</option>`).join('')}</select></label>
            <label>จำนวนครั้งที่แลก <input name="times" type="number" min="1" step="1" required></label>
          </fieldset>`).join('')}
        </section>
        <section data-purchase-settings hidden>
          <small>ถ้าเปิดขายอัตโนมัติ จะขายวัสดุก่อนซื้อทุกครั้งที่กลับมาเติมยา</small>
          ${potionSettingsOrder.map(index => `
            <fieldset data-purchase-potion="${index}">
              <legend>${farmPotions[index]} (${index === 0 ? 'HP' : 'SP'})</legend>
              <label>ขนาดยา <select name="size">${potionSizeOptions}</select></label>
              <label>กลับเมื่อเหลือไม่เกิน <input name="threshold" type="number" min="0" step="1" required></label>
              <label>ซื้อครั้งละ (ขวด) <input name="quantity" type="number" min="1" max="${shopQuantityLimit}" step="1" required></label>
            </fieldset>`).join('')}
        </section>
        <p role="alert" data-restock-error hidden></p>
        <div class="restock-actions">
          <button type="button" data-restock-cancel class="restock-cancel">ยกเลิก</button>
          <button type="submit">ตกลง</button>
        </div>
      </form>
    </dialog>
  `;

  const disclosure = root.querySelector('details');
  const summary = root.querySelector('summary');
  const title = root.querySelector('header span');
  const licenseControls = root.querySelector('[data-license-controls]');
  const licenseOpen = root.querySelector('[data-license-open]');
  const licenseInfo = root.querySelector('[data-license-info]');
  const keyTierBadge = root.querySelector('[data-key-tier]');
  const licenseTimer = root.querySelector('[data-license-timer]');
  const licenseTimerValue = licenseTimer?.querySelector('b');
  let activeDeadline = null;
  let activePermanent = false;

  function formatRemainingTimeText() {
    if (activePermanent) return 'ใช้งานได้ถาวร';
    if (!Number.isFinite(activeDeadline) || activeDeadline <= 0) return '';
    const diffMs = activeDeadline - Date.now();
    if (diffMs <= 0) return 'คีย์หมดอายุแล้ว';
    const totalMins = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMins / 1440);
    const hours = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    if (days > 0) return `เหลือเวลา ${days} วัน ${hours} ชม.`;
    if (hours > 0) return `เหลือเวลา ${hours} ชม. ${mins} น.`;
    return `เหลือเวลา ${mins} น.`;
  }

  function renderLicenseTimer() {
    if (!licenseInfo || !licenseInfo.classList.contains('ok')) return;
    const text = buildLicenseDisplayText();
    licenseInfo.textContent = text;
    licenseInfo.title = text;
    licenseInfo.classList.toggle(
      'expiring',
      !activePermanent && Number.isFinite(activeDeadline) && activeDeadline > 0 && (activeDeadline - Date.now()) <= 2 * 3600000
    );
  }
  setInterval(renderLicenseTimer, 30000);
  setInterval(() => {
    if (sessionStats.active && historyDialog.open && !historyLootView.hidden) {
      renderSessionSummary();
    }
  }, 1000);

  const licenseDialog = root.querySelector('[data-license-dialog]');
  const licenseFrame = root.querySelector('[data-license-dialog] iframe');
  const licenseClose = root.querySelector('[data-license-close]');
  const botBadge = root.querySelector('[data-bot-badge]');
  function updateBotBadge(running) {
    if (!botBadge) return;
    botBadge.classList.toggle('running', Boolean(running));
    botBadge.textContent = running ? 'F2 · หยุด' : 'F2 · พร้อมเริ่ม';
  }
  const historyDialog = root.querySelector('[data-history-dialog]');
  const historyList = root.querySelector('[data-history-list]');
  const historyEmpty = root.querySelector('[data-history-empty]');
  const historyActivityButton = root.querySelector('[data-history-activity]');
  const historyLootButton = root.querySelector('[data-history-loot]');
  const historyActivityView = root.querySelector('[data-history-activity-view]');
  const historyLootView = root.querySelector('[data-history-loot-view]');
  const lootList = root.querySelector('[data-loot-list]');
  const lootEmpty = root.querySelector('[data-loot-empty]');
  const stopVoiceToggle = root.querySelector('[data-stop-voice]');
  const voiceFeedback = root.querySelector('[data-voice-feedback]');
  stopVoiceToggle.checked = preferences.stopVoice !== false;
  const modeSelect = root.querySelector('[data-mode]');
  const profileSelect = root.querySelector('[data-profile]');
  const farmSettings = root.querySelector('[data-farm-settings]');
  const mineSettings = root.querySelector('[data-mine-settings]');
  const questSettings = root.querySelector('[data-quest-settings]');
  const miningMaterials = root.querySelector('[data-mine-materials]');
  const oreSelect = root.querySelector('[data-ore]');
  const oreIcon = root.querySelector('[data-ore-icon]');
  const oreDetails = root.querySelector('[data-ore-details]');
  const mineMapSelect = root.querySelector('[data-mine-map]');
  const warpToggle = root.querySelector('[data-warp]');
  const hopToggle = root.querySelector('[data-hop]');
  const recordButton = root.querySelector('[data-record]');
  const knownSpotsLabel = root.querySelector('[data-known-spots]');
  const mapSelect = root.querySelector('select[aria-label="แผนที่ฟาร์ม"]');
  const mapPicker = root.querySelector('[data-map-picker]');
  const mapMenu = root.querySelector('[data-map-menu]');
  const mapSearch = root.querySelector('[data-map-search]');
  const mapSort = root.querySelector('[data-map-sort]');
  const mapResults = root.querySelector('[data-map-results]');
  const saveFarmSpotButton = root.querySelector('[data-save-farm-spot]');
  const clearFarmSpotButton = root.querySelector('[data-clear-farm-spot]');
  const farmSpotLabel = root.querySelector('[data-farm-spot-label]');
  const hideFarmMapButton = root.querySelector('[data-hide-farm-map]');
  const restoreFarmMapsButton = root.querySelector('[data-restore-farm-maps]');
  const farmWarpToggle = root.querySelector('[data-farm-warp]');
  const sellToggle = root.querySelector('[data-sell]');
  const sellThresholdSelect = root.querySelector('[data-sell-threshold]');
  const sellThresholdPercent = () => Number(sellThresholdSelect.value) || 90;
  const sellThresholdRatio = () => sellThresholdPercent() / 100;
  const sellEveryCampToggle = root.querySelector('[data-sell-every-camp]');
  const sellGearInputs = [...root.querySelectorAll('[data-sellgear]')];
  const sellGearGrades = () => new Set(sellGearInputs.filter(input => input.checked).map(input => input.dataset.sellgear));
  const keepTopLuckToggle = root.querySelector('[data-keep-top-luck]');
  const storeGearToggle = root.querySelector('[data-store-gear]');
  const watchdogToggle = root.querySelector('[data-watchdog]');
  const watchdogMinSelect = root.querySelector('[data-watchdog-min]');
  const stopOnDeathToggle = root.querySelector('[data-stop-on-death]');
  const maxDeathsInput = root.querySelector('[data-max-deaths]');
  const clearSpotsButton = root.querySelector('[data-clear-spots]');
  const autoRepairToggle = root.querySelector('[data-auto-repair]');
  const repairThresholdSelect = root.querySelector('[data-repair-threshold]');
  const campRoutineToggle = root.querySelector('[data-camp-routine]');
  const travelHealToggle = root.querySelector('[data-travel-heal]');
  const autoRestartToggle = root.querySelector('[data-auto-restart]');
  const restockToggle = root.querySelector('[data-restock]');
  const restockEdit = root.querySelector('[data-restock-edit]');
  const restockDialog = root.querySelector('[data-restock-dialog]');
  const restockForm = root.querySelector('[data-restock-form]');
  const restockMethodSelect = root.querySelector('[data-restock-method]');
  const brewSettingsSection = root.querySelector('[data-brew-settings]');
  const purchaseSettingsSection = root.querySelector('[data-purchase-settings]');
  const restockError = root.querySelector('[data-restock-error]');
  const minimumPotionsBeforeSaleInput = root.querySelector('[data-minimum-potions-before-sale]');
  const restockFields = potionColors.map((_, index) => Object.fromEntries(
    ['size', 'threshold', 'quantity', 'times'].map(name => [name,
      root.querySelector(`[data-restock-potion="${index}"] [name="${name}"]`)])));
  const purchaseFields = potionColors.map((_, index) => Object.fromEntries(
    ['size', 'threshold', 'quantity'].map(name => [name,
      root.querySelector(`[data-purchase-potion="${index}"] [name="${name}"]`)])));
  const startButton = root.querySelector('[data-start]');
  const goShopButton = root.querySelector('[data-go-shop]');
  const loadButton = root.querySelector('[data-load-maps]');
  const status = root.querySelector('[role="status"]');
  const maps = new Map(starterMaps.map(entry => [entry.name, entry]));
  const cachedMaps = Array.isArray(preferences.catalog) ? preferences.catalog : [];
  for (const entry of cachedMaps) {
    if (typeof entry?.name === 'string' && typeof entry.region === 'string' &&
        typeof entry.group === 'string' && Array.isArray(entry.path) &&
        entry.path.length > 0 && entry.path.every(id => typeof id === 'string')) {
      maps.set(entry.name, entry);
    }
  }
  let catalogLoaded = preferences.mapCatalogVersion === mapCatalogVersion && cachedMaps.length > 0;
  let catalogLevel = Number.isSafeInteger(preferences.mapCatalogLevel) ? preferences.mapCatalogLevel : null;
  const farmSpots = new Map((Array.isArray(preferences.farmSpots) ? preferences.farmSpots : [])
    .filter(spot => typeof spot?.map === 'string' && typeof spot.name === 'string' &&
      Number.isFinite(spot.x) && Number.isFinite(spot.y))
    .map(spot => [spot.map, spot]));
  const hiddenFarmMaps = new Set(Array.isArray(preferences.hiddenFarmMaps) ?
    preferences.hiddenFarmMaps.filter(key => typeof key === 'string') : []);
  const ores = nightCampOreCatalog;
  const oreSamples = { ...preferences.oreSamples };
  const builtinOres = new Set(['Copper Ore', 'Quartz']);
  mapMenu.hidden = true;
  mapSort.value = Object.hasOwn(mapSortModes, preferences.mapSort) ? preferences.mapSort : 'match';
  fillMapPicker(preferences.map);
  farmWarpToggle.checked = preferences.farmWarp === true;
  sellToggle.checked = preferences.sell === true;
  sellThresholdSelect.value = [50, 70, 90].includes(preferences.sellThreshold) ? String(preferences.sellThreshold) : '90';
  sellEveryCampToggle.checked = preferences.sellEveryCamp === true;
  for (const input of sellGearInputs) {
    input.checked = Array.isArray(preferences.sellGearGrades) && preferences.sellGearGrades.includes(input.dataset.sellgear);
  }
  keepTopLuckToggle.checked = preferences.keepTopLuck === true;
  storeGearToggle.checked = preferences.storeGear === true;
  watchdogToggle.checked = preferences.watchdog === true;
  watchdogMinSelect.value = [3, 5, 10].includes(preferences.watchdogMin) ? String(preferences.watchdogMin) : '5';
  stopOnDeathToggle.checked = preferences.stopOnDeath === true;
  maxDeathsInput.value = Number.isInteger(preferences.maxDeaths) && preferences.maxDeaths >= 1 ? String(preferences.maxDeaths) : '3';
  autoRepairToggle.checked = preferences.autoRepair === true;
  repairThresholdSelect.value = [10, 15, 20, 90].includes(preferences.repairThreshold) ? String(preferences.repairThreshold) : '20';
  campRoutineToggle.checked = preferences.campRoutine === true;
  travelHealToggle.checked = preferences.travelHeal === true;
  autoRestartToggle.checked = preferences.autoRestart === true;
  restockToggle.checked = restockEnabled;
  restockEdit.hidden = !restockEnabled;
  profileSelect.value = String(activeProfile);
  modeSelect.value = ['mine', 'quest'].includes(preferences.mode) ? preferences.mode : 'farm';
  miningMaterials.value = preferences.miningMaterials === 'sell' ? 'sell' : 'keep';
  oreSelect.append(new Option('ขุดทั้งหมดตามเลเวล', 'all'));
  for (const [name, ore] of ores) oreSelect.append(new Option(name + ' · Lv ' + ore.level, name));
  oreSelect.value = ores.has(preferences.ore) ? preferences.ore : 'all';
  warpToggle.checked = preferences.warp !== false;
  hopToggle.checked = preferences.miningHop !== false;
  fillMiningMaps(nightCampMiningMapAliases.get(preferences.mineMap) || preferences.mineMap);
  const saveSettings = () => {
    try {
      localStorage.setItem(preferencesKey, JSON.stringify({
        map: mapSelect.value, mapSort: mapSort.value, farmWarp: farmWarpToggle.checked,
        stopVoice: stopVoiceToggle.checked,
        farmSpots: [...farmSpots.values()],
        hiddenFarmMaps: [...hiddenFarmMaps],
        sell: sellToggle.checked, sellThreshold: sellThresholdPercent(), sellEveryCamp: sellEveryCampToggle.checked,
        sellGearGrades: sellGearInputs.filter(input => input.checked).map(input => input.dataset.sellgear),
        keepTopLuck: keepTopLuckToggle.checked, storeGear: storeGearToggle.checked,
        watchdog: watchdogToggle.checked, watchdogMin: Number(watchdogMinSelect.value),
        stopOnDeath: stopOnDeathToggle.checked, maxDeaths: Math.max(1, Math.min(999, Math.floor(Number(maxDeathsInput.value) || 3))),
        autoRepair: autoRepairToggle.checked,
        repairThreshold: Number(repairThresholdSelect.value), campRoutine: campRoutineToggle.checked,
        travelHeal: travelHealToggle.checked, autoRestart: autoRestartToggle.checked,
        restockEnabled, restockMethod, restockSettings, purchaseSettings, minimumPotionsBeforeSale,
        mode: modeSelect.value, miningMaterials: miningMaterials.value, ore: oreSelect.value,
        mineMap: mineMapSelect.value, warp: warpToggle.checked, miningHop: hopToggle.checked, oreSamples,
        panelLeft: Number.parseFloat(panel.style.left), panelTop: Number.parseFloat(panel.style.top),
        catalog: [...maps.values()].filter(entry => entry.group),
        mapCatalogVersion: catalogLoaded ? mapCatalogVersion : undefined,
        mapCatalogLevel: catalogLoaded ? catalogLevel : undefined
      }));
    } catch {
      // Keep the current settings for this page.
    }
  };
  mapSelect.addEventListener('change', () => {
    setMapMenu(false);
    saveSettings();
  });
  mapPicker.addEventListener('click', () => {
    if (mapPicker.disabled) return;
    setMapMenu(mapMenu.hidden);
    if (!mapMenu.hidden) {
      mapSearch.focus();
      refreshMapCatalog();
    }
  });
  mapSearch.addEventListener('input', renderMapSearch);
  saveFarmSpotButton.addEventListener('click', () => {
    const zone = currentZone();
    const position = farmSpotGame('capture');
    if (!position || returnToCamp()) {
      say('ยังอ่านตำแหน่งไม่ได้ · ให้เข้าเกมและยืนที่จุดฟาร์มก่อน');
      return;
    }
    const knownMap = [...maps.values()].find(entry => entry.path?.at(-1) === position.map);
    let name = knownMap?.name;
    if (!name) {
      const label = zone && maps.has(zone) && !maps.get(zone).path ? zone : position.name || zone || position.map;
      name = maps.get(label)?.path ? label + ' (' + position.map + ')' : label;
      maps.set(name, {
        name, path: position.path, region: position.region || '',
        group: position.group || 'แมพที่บันทึก'
      });
    }
    hiddenFarmMaps.delete(position.map);
    hiddenFarmMaps.delete(name);
    farmSpots.set(position.map, { map: position.map, name, zone: zone || name, x: position.x, y: position.y });
    setMapMenu(false);
    fillMapPicker(name);
    saveSettings();
    say('บันทึกแมพและจุดฟาร์ม · ' + name);
  });
  clearFarmSpotButton.addEventListener('click', () => {
    const spot = savedFarmSpot(mapSelect.value);
    if (!spot) return;
    farmSpots.delete(spot.map);
    updateFarmSpotLabel();
    saveSettings();
    say('ลบจุดฟาร์มที่บันทึกแล้ว');
  });
  hideFarmMapButton.addEventListener('click', () => {
    const entry = maps.get(mapSelect.value);
    if (!entry) return;
    hiddenFarmMaps.add(entry.path?.at(-1) || entry.name);
    fillMapPicker();
    saveSettings();
    say('นำ ' + entry.name + ' ออกจากรายการแล้ว');
  });
  restoreFarmMapsButton.addEventListener('click', () => {
    if (!hiddenFarmMaps.size) return;
    hiddenFarmMaps.clear();
    fillMapPicker(mapSelect.value);
    saveSettings();
    say('คืนแมพที่ลบเข้ารายการแล้ว');
  });
  mapSort.addEventListener('change', () => {
    renderMapSearch();
    saveSettings();
  });
  mapSort.addEventListener('keydown', event => event.stopPropagation());
  mapSearch.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      setMapMenu(false);
      mapPicker.focus();
    } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault();
      const first = mapResults.querySelector('button');
      if (event.key === 'Enter') first?.click();
      else first?.focus();
    }
  });
  mapResults.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      setMapMenu(false);
      mapPicker.focus();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = event.key === 'ArrowUp'
        ? event.target.previousElementSibling || mapSearch : event.target.nextElementSibling;
      next?.focus();
    }
  });
  for (const control of [mapSearch, mapResults, mapSort]) {
    control.addEventListener('keyup', event => event.stopPropagation());
  }
  farmWarpToggle.addEventListener('change', saveSettings);
  sellToggle.addEventListener('change', saveSettings);
  sellThresholdSelect.addEventListener('change', saveSettings);
  sellEveryCampToggle.addEventListener('change', saveSettings);
  for (const input of sellGearInputs) input.addEventListener('change', saveSettings);
  keepTopLuckToggle.addEventListener('change', saveSettings);
  storeGearToggle.addEventListener('change', saveSettings);
  watchdogToggle.addEventListener('change', saveSettings);
  watchdogMinSelect.addEventListener('change', saveSettings);
  stopOnDeathToggle.addEventListener('change', saveSettings);
  maxDeathsInput.addEventListener('change', () => {
    maxDeathsInput.value = String(Math.max(1, Math.min(999, Math.floor(Number(maxDeathsInput.value) || 3))));
    saveSettings();
  });
  autoRepairToggle.addEventListener('change', saveSettings);
  repairThresholdSelect.addEventListener('change', saveSettings);
  campRoutineToggle.addEventListener('change', saveSettings);
  travelHealToggle.addEventListener('change', saveSettings);
  autoRestartToggle.addEventListener('change', saveSettings);
  function showRestockMethod() {
    const buying = restockMethodSelect.value === 'buy';
    brewSettingsSection.hidden = buying;
    purchaseSettingsSection.hidden = !buying;
    minimumPotionsBeforeSaleInput.disabled = buying;
    for (const fields of restockFields) for (const field of Object.values(fields)) field.disabled = buying;
    for (const fields of purchaseFields) for (const field of Object.values(fields)) field.disabled = !buying;
    restockError.hidden = true;
  }
  function showRestockSettings() {
    restockMethodSelect.value = restockMethod;
    minimumPotionsBeforeSaleInput.value = String(minimumPotionsBeforeSale);
    for (const [index, fields] of restockFields.entries()) {
      for (const [name, field] of Object.entries(fields)) field.value = String(restockSettings[index][name]);
    }
    for (const [index, fields] of purchaseFields.entries()) {
      for (const [name, field] of Object.entries(fields)) field.value = String(purchaseSettings[index][name]);
    }
    showRestockMethod();
    restockDialog.showModal();
  }
  restockMethodSelect.addEventListener('change', showRestockMethod);
  restockToggle.addEventListener('change', () => {
    if (restockToggle.checked) showRestockSettings();
    else {
      restockEnabled = false;
      restockEdit.hidden = true;
      saveSettings();
    }
  });
  restockEdit.addEventListener('click', showRestockSettings);
  restockDialog.addEventListener('close', () => {
    restockToggle.checked = restockEnabled;
    restockEdit.hidden = !restockEnabled;
  });
  for (const type of ['keydown', 'keyup']) {
    restockDialog.addEventListener(type, event => event.stopPropagation());
  }
  root.querySelector('[data-restock-cancel]').addEventListener('click', () => restockDialog.close());
  restockForm.addEventListener('submit', event => {
    event.preventDefault();
    const buying = restockMethodSelect.value === 'buy';
    const minimum = buying ? minimumPotionsBeforeSale : minimumPotionsBeforeSaleInput.valueAsNumber;
    if (!Number.isSafeInteger(minimum) || minimum < 0) {
      restockError.textContent = 'ใส่จำนวนขวดก่อนขายเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป';
      restockError.hidden = false;
      return;
    }
    const settings = (buying ? purchaseFields : restockFields).map(fields => ({
      size: fields.size.value, threshold: Number(fields.threshold.value), quantity: Number(fields.quantity.value),
      ...(buying ? {} : { times: Number(fields.times.value) })
    }));
    const valid = settings.some(potion => potion.size !== 'off') && settings.every(({ size, threshold, quantity, times }) =>
      ['off', 'S', 'M', 'L'].includes(size) && Number.isSafeInteger(threshold) && threshold >= 0 &&
      (buying ? Number.isSafeInteger(quantity) && quantity > 0 && quantity <= shopQuantityLimit : brewAmounts.includes(quantity) &&
        Number.isSafeInteger(quantity * times) && times > 0 && Number.isInteger(times)));
    if (!valid) {
      restockError.textContent = 'เลือกขนาดยาอย่างน้อยหนึ่งชนิดและตรวจจำนวนที่ตั้งไว้';
      restockError.hidden = false;
      return;
    }
    minimumPotionsBeforeSale = minimum;
    restockMethod = buying ? 'buy' : 'brew';
    if (buying) purchaseSettings = settings;
    else restockSettings = settings;
    restockEnabled = true;
    saveSettings();
    restockDialog.close();
  });
  warpToggle.addEventListener('change', saveSettings);
  hopToggle.addEventListener('change', saveSettings);
  mineMapSelect.addEventListener('change', () => {
    showOreDetails();
    showKnownSpots();
    saveSettings();
  });
  miningMaterials.addEventListener('change', saveSettings);
  oreSelect.addEventListener('change', () => {
    fillMiningMaps(mineMapSelect.value);
    showKnownSpots();
    saveSettings();
  });
  profileSelect.addEventListener('change', () => {
    if (run || scanning || recording) {
      profileSelect.value = String(activeProfile);
      return;
    }
    const chosen = Number(profileSelect.value);
    if (!Number.isInteger(chosen) || chosen === activeProfile) return;
    try {
      localStorage.setItem(activeProfileKey, String(chosen));
    } catch {
      say('บันทึกโปรไฟล์ไม่ได้ · เบราว์เซอร์ปิดการเก็บข้อมูล');
      profileSelect.value = String(activeProfile);
      return;
    }
    say('สลับไปโปรไฟล์ไอดี ' + chosen + ' · กำลังรีเฟรชหน้าเกม');
    location.reload();
  });
  modeSelect.addEventListener('change', () => {
    setMapMenu(false);
    updateMode();
    if (modeSelect.value === 'mine') showKnownSpots();
    saveSettings();
    say('พร้อม');
    if (modeSelect.value === 'farm' && !catalogLoaded && hudAuto()) void loadMaps();
  });
  updateMode();
  function readExtensionLicenseSnapshot() {
    const lic = typeof nightCampLicense !== 'undefined' ? nightCampLicense : null;
    if (!lic) return null;
    const expiryInfo = typeof lic.expiry === 'function' ? lic.expiry() : null;
    const allowed = typeof lic.allowed === 'function' ? Boolean(lic.allowed()) : Boolean(lic.allowed);
    const detail = typeof lic.detail === 'function'
      ? lic.detail()
      : (lic.detail || (expiryInfo?.permanent ? 'ถาวร' : (expiryInfo?.active ? 'เปิดใช้คีย์แล้ว' : '')));
    const expiresAt = typeof lic.expiresAt === 'function'
      ? lic.expiresAt()
      : (lic.expiresAt ?? expiryInfo?.deadline ?? null);
    const isPermanent = Boolean(
      expiryInfo?.permanent ||
      (typeof lic.kind === 'string' && /permanent|lifetime/i.test(lic.kind)) ||
      /ถาวร|permanent|lifetime/i.test(String(detail || ''))
    );
    return { allowed, detail, expiresAt, isPermanent };
  }

  function syncLicenseFromExtension(stopAction = null) {
    const snap = readExtensionLicenseSnapshot();
    if (!snap) return false;
    if (snap.allowed) {
      applyLicenseState(true, snap.detail, null, snap.expiresAt, snap.isPermanent);
      return true;
    } else if (stopAction) {
      applyLicenseState(false, snap.detail, stopAction, snap.expiresAt, snap.isPermanent);
    }
    return false;
  }

  function closeLicenseModal() {
    if (licenseDialog.open) licenseDialog.close();
    licenseFrame.removeAttribute('src');
    syncLicenseFromExtension();
  }

  licenseOpen.addEventListener('click', () => {
    const isChanging = licenseOpen.textContent.trim() === 'เปลี่ยนคีย์';
    if (isChanging) {
      const ok = window.confirm('ต้องการเปลี่ยนคีย์ใช่หรือไม่?');
      if (!ok) return;
    }
    const baseUrl = chrome.runtime.getURL('license.html');
    licenseFrame.src = isChanging ? `${baseUrl}?change=1` : baseUrl;
    licenseDialog.showModal();
  });

  licenseClose.addEventListener('click', closeLicenseModal);
  licenseDialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeLicenseModal();
  });
  for (const type of ['keydown', 'keyup']) {
    licenseDialog.addEventListener(type, event => {
      event.stopPropagation();
      if (type === 'keydown' && event.key === 'Escape') {
        event.preventDefault();
        closeLicenseModal();
      }
    });
  }
  window.addEventListener('message', event => {
    const extensionOrigin = new URL(chrome.runtime.getURL('')).origin;
    if (event.origin !== extensionOrigin || event.source !== licenseFrame.contentWindow) return;
    const data = event.data;
    if (typeof data?.key === 'string' && /^NC-/i.test(data.key.trim())) {
      try { localStorage.setItem('nightcamp-active-key-cache', data.key.trim()); } catch {}
    }
    if (data === 'nightcamp-license:close' || data?.type === 'nightcamp-license:close' || data?.action === 'close' || data?.type === 'nightcamp:close-license-dialog') {
      closeLicenseModal();
    }
  });
  // Classify a gear button by the colour of its grade bar (span.g): none=Common, blue=Good, purple=Special, gold=Perfect.
  function gradeOf(button) {
    const bar = button.querySelector('span.g');
    if (!bar) return { grade: 'Common', colour: '' };
    const colour = getComputedStyle(bar).backgroundColor;
    const m = colour.match(/(\d+)\D+(\d+)\D+(\d+)/);
    if (!m) return { grade: 'Common', colour };
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const grade = b >= 200 && r < 150 ? 'Good' : b >= 200 && r >= 150 ? 'Special' : 'Perfect';
    return { grade, colour };
  }
  const historyOpenButton = root.querySelector('[data-history-open]');
  historyOpenButton?.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    if (!nightCampLicense.allowed()) return;
    showFarmHistory(true);
    if (!historyDialog.open) {
      try {
        historyDialog.showModal();
      } catch {
        historyDialog.setAttribute('open', '');
      }
    }
  });
  historyActivityButton.addEventListener('click', () => showFarmHistory(false));
  historyLootButton.addEventListener('click', () => showFarmHistory(true));
  root.querySelector('[data-history-close]').addEventListener('click', () => {
    if (historyDialog.open) historyDialog.close();
    historyDialog.removeAttribute('open');
  });
  for (const type of ['keydown', 'keyup']) {
    historyDialog.addEventListener(type, event => event.stopPropagation());
  }
  stopVoiceToggle.addEventListener('change', saveSettings);
  root.querySelector('[data-voice-preview]').addEventListener('click', async () => {
    voiceFeedback.hidden = true;
    if (await playStopVoice()) return;
    voiceFeedback.textContent = 'เล่นเสียงไม่ได้ · ลองรีเฟรชเกมแล้วทดสอบอีกครั้ง';
    voiceFeedback.hidden = false;
  });
  if (document.body) {
    document.body.append(panel);
  } else {
    window.addEventListener('DOMContentLoaded', () => document.body.append(panel), { once: true });
  }
  positionPanel(preferences.panelLeft, preferences.panelTop);
  disclosure.addEventListener('toggle', () => positionPanel());
  window.addEventListener('resize', () => positionPanel());
  let drag;
  let movedPanel = false;
  summary.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    movedPanel = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      left: panel.offsetLeft, top: panel.offsetTop };
    summary.setPointerCapture(event.pointerId);
  });
  summary.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (!movedPanel && Math.hypot(x, y) < 5) return;
    movedPanel = true;
    positionPanel(drag.left + x, drag.top + y);
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    if (movedPanel) saveSettings();
  }
  summary.addEventListener('pointerup', endDrag);
  summary.addEventListener('pointercancel', event => {
    endDrag(event);
    movedPanel = false;
  });
  summary.addEventListener('click', event => {
    if (!movedPanel) return;
    event.preventDefault();
    movedPanel = false;
  });

  function positionPanel(left = panel.offsetLeft, top = panel.offsetTop) {
    if (!Number.isFinite(left)) left = 12;
    if (!Number.isFinite(top)) top = 166;
    panel.style.left = Math.max(6, Math.min(left, window.innerWidth - panel.offsetWidth - 6)) + 'px';
    panel.style.top = Math.max(6, Math.min(top, window.innerHeight - panel.offsetHeight - 6)) + 'px';
  }

  function fillMiningMaps(selected) {
    const available = oreSelect.value === 'all'
      ? [...new Set([...ores.values()].flatMap(ore => ore.maps))]
      : ores.get(oreSelect.value).maps;
    mineMapSelect.replaceChildren(new Option('แผนที่ที่อยู่ตอนนี้', 'here'));
    for (const name of available) mineMapSelect.append(new Option(name, name));
    mineMapSelect.value = selected === 'here' || available.includes(selected) ? selected : available[0];
    recordButton.hidden = oreSelect.value === 'all';
    recordButton.textContent = oreSamples[oreSelect.value] ? 'บันทึกรูปสายแร่ใหม่' : 'จำรูปสายแร่';
    showOreDetails();
  }

  function showOreDetails() {
    const ore = ores.get(oreSelect.value);
    const floorLevel = nightCampMiningFloors.get(mineMapSelect.value) || 0;
    if (ore) {
      // Native 24×24 preview tiles from the Wiki's material atlas.
      oreIcon.style.backgroundImage = 'url("https://play.nightcamp.app/wiki/data/wiki_mats.webp?v=20261121070657180")';
      oreIcon.style.backgroundSize = '2040px 408px';
      oreIcon.style.backgroundPosition = `-${24 * ore.iconColumn}px -96px`;
      oreDetails.textContent = `Mining Lv ${Math.max(ore.level, floorLevel)} · พลั่ว ${ore.pickaxe}+ · ${ore.hits} ครั้ง · `;
    } else {
      oreIcon.style.backgroundImage = 'url("https://play.nightcamp.app/wiki/assets/p/l_ore.webp")';
      oreIcon.style.backgroundSize = 'contain';
      oreIcon.style.backgroundPosition = 'center';
      oreDetails.textContent = floorLevel ? 'ชั้นนี้ต้อง Mining Lv ' + floorLevel + '+ · ' : '';
    }
  }

  const farmTabButtons = [...root.querySelectorAll('[data-farm-tab]')];
  const farmTabPanels = [...root.querySelectorAll('[data-farm-tab-panel]')];
  const farmScrollBody = root.querySelector('.farm-scroll-body');
  let activeFarmTab = 'map';
  function setFarmTab(tabName) {
    activeFarmTab = tabName;
    for (const btn of farmTabButtons) {
      const isSelected = btn.dataset.farmTab === tabName;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    }
    for (const panel of farmTabPanels) {
      panel.hidden = panel.dataset.farmTabPanel !== tabName;
    }
    if (tabName !== 'map') setMapMenu(false);
    if (farmScrollBody) farmScrollBody.scrollTop = 0;
  }
  for (const btn of farmTabButtons) {
    btn.addEventListener('click', () => setFarmTab(btn.dataset.farmTab));
  }

  function updateMode() {
    farmSettings.hidden = modeSelect.value !== 'farm';
    mineSettings.hidden = modeSelect.value !== 'mine';
    questSettings.hidden = modeSelect.value !== 'quest';
  }

  const mapSelector = '#sq [data-sq="map"]';
  const shopWindowKeys = ['shop', 'shopbag', 'store'];
  const gameWindow = key => visible(`#sq [data-sq="${key}"]`);
  const mapWindow = () => visible(mapSelector);
  const shopWindow = () => gameWindow('shop');
  const autoWindow = () => visible('#sq [data-sq="auto"]');
  const craftWindow = () => visible('#sq [data-sq="craft"]');
  const lifeWindow = () => visible('#sq [data-sq="life"]');
  const channelWindow = () => visible('#sq [data-sq="chan"]');
  const weightPrompt = () => visible('#sq [data-sq="premstop"] button[data-pjs="walk"]');
  const hudAuto = () => visible('#sq button[data-a="autoT"]');
  const currentZone = () => visible('#sq [data-f="zone"]')?.textContent.trim();
  const genericZone = zone => /\b(?:entrance|exit)\b|ทางเข้า|ทางออก/i.test(zone || '');

  function readFarmAreas() {
    try {
      const saved = JSON.parse(localStorage.getItem(farmAreasKey));
      if (Array.isArray(saved)) return new Map(saved.filter(entry => Array.isArray(entry) &&
        typeof entry[0] === 'string' && (typeof entry[1] === 'string' || entry[1] === null)));
    } catch {
      // The current session can still learn when storage is unavailable.
    }
    return new Map();
  }

  function rememberFarmArea(zone, area) {
    if (!zone || !area || maps.has(zone) || genericZone(zone) || forestCampZone.test(zone) || mapMatches(zone, area)) return;
    const saved = readFarmAreas();
    const prior = saved.has(zone) ? saved.get(zone) : learnedFarmAreas.get(zone);
    const learned = prior === undefined || mapMatches(prior, area) ? area : null;
    learnedFarmAreas.set(zone, learned);
    if (saved.get(zone) === learned) return;
    saved.set(zone, learned);
    try { localStorage.setItem(farmAreasKey, JSON.stringify([...saved])); } catch {}
  }

  function atDestination(destination, departure) {
    const zone = currentZone();
    if (mapMatches(zone, destination) || mapMatches(farmSubzones.get(zone), destination)) return true;
    // The map can still show the last farming area just after returning to camp.
    if (!zone || forestCampZone.test(zone)) return false;

    const visibleArea = mapArea(mapWindow());
    if (visibleArea) return mapMatches(visibleArea, destination);

    if (departure?.zone && zone !== departure.zone && !genericZone(zone) &&
        mapMatches(learnedFarmAreas.get(zone), destination)) return true;

    // Only trust an unknown subzone if we actually started walking or moved away from a known map,
    // and only when the game's HUD/spot data hasn't explicitly placed us in a different map.
    const posMap = farmSpotGame('read')?.map;
    const targetMapId = maps.get(destination)?.path?.at(-1);
    if (posMap && targetMapId && posMap !== targetMapId) return false;

    if (departure?.zone && zone !== departure.zone && !genericZone(zone) && !maps.has(zone) &&
        !forestCampZone.test(zone) && !mapWindow() && !maps.has(departure.zone)) {
      return true;
    }
    return false;
  }
  const autoOn = () => {
    const button = hudAuto();
    if (!button) return false;
    const label = button.querySelector('[data-f="afon"]');
    if (label && !label.hidden && label.getClientRects().length) return true;
    const text = (button.innerText || button.textContent || '').trim();
    if (/\bAUTO\s*ON\b/i.test(text)) return true;
    const cls = button.className || '';
    const state = (button.getAttribute('aria-pressed') || button.dataset.on || button.dataset.active || '').toLowerCase();
    if (state === 'true' || state === '1' || state === 'on' || /\b(?:on|active|running|enabled)\b/i.test(cls)) {
      return true;
    }
    return false;
  };

  let clearSpotsArmed = false;
  let clearSpotsTimer;
  function resetClearSpots() {
    clearSpotsArmed = false;
    clearTimeout(clearSpotsTimer);
    clearSpotsButton.textContent = 'ลบจุดแร่ที่จำไว้';
  }
  function showKnownSpots(zone = mineMapSelect.value === 'here' ? currentZone() : mineMapSelect.value) {
    const types = oreSelect.value === 'all' ? [...ores.keys()] : [oreSelect.value];
    const count = zone ? nightCampMiningSpots.inZone(zone, types).length : 0;
    knownSpotsLabel.textContent = count ? `จำจุดแร่แล้ว ${count} จุด · ${zone}` : 'ยังไม่มีจุดแร่ที่จำไว้';
    clearSpotsButton.hidden = !count || modeSelect.value !== 'mine';
    resetClearSpots();
  }
  clearSpotsButton.addEventListener('click', () => {
    if (run || scanning || recording) return;
    const zone = mineMapSelect.value === 'here' ? currentZone() : mineMapSelect.value;
    if (!zone) return;
    if (!clearSpotsArmed) {
      clearSpotsArmed = true;
      clearSpotsButton.textContent = 'กดอีกครั้งเพื่อลบ';
      clearTimeout(clearSpotsTimer);
      clearSpotsTimer = setTimeout(resetClearSpots, 3000);
      return;
    }
    resetClearSpots();
    const types = oreSelect.value === 'all' ? [...ores.keys()] : [oreSelect.value];
    const removed = nightCampMiningSpots.clear(zone, types);
    showKnownSpots();
    say(removed ? `ลบจุดแร่ที่จำไว้แล้ว ${removed} จุด · ${zone}` : 'ไม่มีจุดแร่ให้ลบ');
  });

  function visible(selector, scope = document) {
    return [...scope.querySelectorAll(selector)].find(element =>
      element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
  }

  function gameButton(pattern, scope = document, { includeDisabled = false } = {}) {
    return [...scope.querySelectorAll('button')].find(button =>
      (includeDisabled || !button.disabled) && button.getClientRects().length &&
      getComputedStyle(button).visibility === 'visible' &&
      pattern.test(button.innerText.trim()));
  }

  function fillMapPicker(selected) {
    mapSelect.replaceChildren();
    const groups = new Map();
    const available = [];
    for (const entry of maps.values()) {
      if (isHiddenFarmMap(entry)) continue;
      available.push(entry.name);
      let group = groups.get(entry.region);
      if (!group) {
        group = document.createElement('optgroup');
        group.label = entry.group || 'Campfire Forest';
        groups.set(entry.region, group);
        mapSelect.append(group);
      }
      group.append(new Option(entry.name, entry.name));
    }
    mapSelect.value = available.includes(selected) ? selected :
      available.includes('Pumpkin Patch') ? 'Pumpkin Patch' : available[0] || '';
    renderMapSearch();
  }

  function isHiddenFarmMap(entry) {
    return hiddenFarmMaps.has(entry.name) || hiddenFarmMaps.has(entry.path?.at(-1));
  }

  function setMapMenu(open) {
    mapMenu.hidden = !open;
    mapPicker.setAttribute('aria-expanded', String(open));
    mapSearch.value = '';
    renderMapSearch();
  }

  function normalizeMapName(value) {
    return value.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  }

  function farmCharacterLevel() {
    const raw = visible('#sq [data-f="lvs"]')?.textContent ||
      visible('#sq')?.innerText || '';
    const level = raw.match(/\b(?:Lv\.?|เลเวล)\s*(\d+)\b/i)?.[1];
    return level ? Number(level) : null;
  }

  function computeFallbackMapFit(levelText, charLevel) {
    if (!Number.isFinite(charLevel) || !levelText) return undefined;
    const match = /^Lv\s*(\d+)(?:[-–—](\d+)|(\+))?$/i.exec(String(levelText).trim());
    if (!match) return undefined;
    const minLv = Number(match[1]);
    const maxLv = match[3] ? minLv + 15 : Number(match[2] ?? minLv);
    if (charLevel < minLv - 5) return 'hard';
    if (charLevel > maxLv + 8) return 'easy';
    return 'fit';
  }

  function savedFarmSpot(name) {
    const id = maps.get(name)?.path?.at(-1);
    return id ? farmSpots.get(id) : [...farmSpots.values()].find(spot => spot.name === name);
  }

  function updateFarmSpotLabel() {
    const spot = savedFarmSpot(mapSelect.value);
    clearFarmSpotButton.hidden = farmSpotLabel.hidden = !spot;
    farmSpotLabel.textContent = spot ? 'จุดที่บันทึก · ' + (spot.zone || spot.name) : '';
  }

  function farmSpotGame(action, spot) {
    let response;
    const receive = event => { response = JSON.parse(event.detail); };
    document.addEventListener('nightcamp-helper:farm-spot-result', receive, { once: true });
    try {
      document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-spot', { detail: JSON.stringify({
        action, map: spot?.map, x: spot?.x, y: spot?.y
      }) }));
    } finally {
      document.removeEventListener('nightcamp-helper:farm-spot-result', receive);
    }
    return response;
  }

  function atSavedFarmSpot(spot, position = farmSpotGame('read', spot)) {
    return position?.map === spot.map && !position.walking && position.near;
  }

  async function walkToSavedFarmSpot(signal, spot, onPoll) {
    const position = await waitFor(signal, () => {
      const current = farmSpotGame('read', spot);
      return current?.map === spot.map && current;
    }, 8000, 'ยังยืนยันว่าเข้าแมพหรือชั้นของจุดฟาร์มไม่ได้', 150, false, onPoll);
    if (atSavedFarmSpot(spot, position)) return;
    const error = 'เดินไม่ถึงจุดฟาร์มที่บันทึกไว้';
    say('กำลังเดินไปจุดที่บันทึก · ' + (spot.zone || spot.name));
    if (!farmSpotGame('walk', spot)) throw new Error(error + ' · เกมหาเส้นทางเข้าจุดไม่ได้');
    try {
      let bestDistance = Infinity;
      let lastProgressAt = performance.now();
      let reissueAt = 0;
      await waitFor(signal, () => {
        const current = farmSpotGame('read', spot);
        if (!current) return false;
        if (atSavedFarmSpot(spot, current)) return true;
        if (current.map !== spot.map) throw new Error(error + ' · ตัวละครเปลี่ยนแมพ');
        if (Number.isFinite(current.distance) && current.distance < bestDistance - 20) {
          bestDistance = current.distance;
          lastProgressAt = performance.now();
        }
        if (!current.walking) {
          // The game's route can stop short; keep re-issuing the walk while still getting closer.
          if (performance.now() - lastProgressAt >= 8000) {
            throw new Error(error + ' · ยังห่าง ' + Math.round(current.distance) + ' หน่วย');
          }
          if (performance.now() >= reissueAt) {
            farmSpotGame('walk', spot);
            reissueAt = performance.now() + 1500;
          }
        }
      }, 120000, error, 150, false, onPoll);
    } catch (failure) {
      if (failure instanceof GameWaitTimeout) throw new Error(error);
      throw failure;
    } finally {
      farmSpotGame('stop');
    }
  }

  function renderMapSearch() {
    const query = normalizeMapName(mapSearch.value);
    const selectedEntry = mapSelect.value ? maps.get(mapSelect.value) : null;
    const selectedFit = selectedEntry?.fit;
    if (selectedFit && Object.hasOwn(mapFitStates, selectedFit)) {
      mapPicker.setAttribute('data-map-fit', selectedFit);
    } else {
      mapPicker.removeAttribute('data-map-fit');
    }
    mapPicker.textContent = mapSelect.value || 'เลือกแมพฟาร์ม';
    mapPicker.setAttribute('aria-label', mapSelect.value ? 'เลือกแมพฟาร์ม · ' + mapSelect.value : 'เลือกแมพฟาร์ม');
    hideFarmMapButton.disabled = !mapSelect.value;
    restoreFarmMapsButton.hidden = !hiddenFarmMaps.size;
    updateFarmSpotLabel();
    mapResults.replaceChildren();
    mapResults.hidden = mapMenu.hidden;
    if (mapMenu.hidden) return;

    const words = query.split(' ');
    const hasCurrentStats = catalogLevel !== null && catalogLevel === farmCharacterLevel();
    const sort = mapSortModes[mapSort.value];
    const results = [];
    for (const entry of maps.values()) {
      if (isHiddenFarmMap(entry)) continue;
      const { name, level, exp } = entry;
      const key = normalizeMapName(name);
      if (words.every(word => key.includes(word))) {
        const rank = query ? (key === query ? 0 : key.startsWith(query) ? 1 : 2) : Number(name !== mapSelect.value);
        const range = sort?.field === 'level' ? /^Lv (\d+)(?:–(\d+)|(\+))?$/.exec(level) : null;
        const value = sort?.field === 'level' ? Number(range?.[1]) :
          hasCurrentStats && sort?.field === 'exp' ? exp : undefined;
        const rangeEnd = range?.[3] ? Infinity : Number(range?.[2] ?? range?.[1]);
        results.push({ entry, rank, value, rangeEnd });
      }
    }
    results.sort((a, b) => {
      if (sort) {
        const hasA = Number.isFinite(a.value);
        const hasB = Number.isFinite(b.value);
        if (hasA !== hasB) return hasA ? -1 : 1;
        if (hasA && a.value !== b.value) return sort.direction * (a.value - b.value);
        if (hasA && sort.field === 'level' && a.rangeEnd !== b.rangeEnd) {
          return sort.direction * (a.rangeEnd - b.rangeEnd);
        }
      }
      return a.rank - b.rank;
    });
    for (const { entry: { name, level, exp, fit } } of results) {
      const result = document.createElement('button');
      result.type = 'button';
      result.textContent = name;
      const expLabel = hasCurrentStats && Number.isFinite(exp) ? 'EXP ' + exp + '%' : '';
      if (level || expLabel) {
        const metadata = document.createElement('span');
        metadata.className = 'map-result-meta';
        metadata.textContent = [level, expLabel].filter(Boolean).join(' · ');
        if (expLabel) metadata.title = 'EXP here ' + exp + '%';
        result.append(metadata);
      }
      if (fit && Object.hasOwn(mapFitStates, fit)) {
        result.setAttribute('data-map-fit', fit);
        const suitability = document.createElement('span');
        suitability.className = 'map-result-fit';
        suitability.textContent = mapFitStates[fit].text;
        result.append(suitability);
      }
      result.addEventListener('click', () => {
        if (mapSelect.disabled || !maps.has(name) || isHiddenFarmMap(maps.get(name))) return;
        mapSelect.value = name;
        setMapMenu(false);
        saveSettings();
        mapPicker.focus();
      });
      mapResults.append(result);
    }
    if (!results.length) {
      const message = document.createElement('small');
      message.textContent = 'ไม่พบชื่อแผนที่';
      mapResults.append(message);
    }
  }

  function weight() {
    const match = visible('#sq [data-f="wt"]')?.textContent
      .replaceAll(',', '').match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    return match && Number(match[2]) > 0 ? Number(match[1]) / Number(match[2]) : null;
  }

  function renderFarmHistory() {
    historyEmpty.hidden = farmHistory.length > 0;
    historyList.hidden = !farmHistory.length;
    historyList.replaceChildren(...farmHistory.map(({ at, message }) => {
      const item = document.createElement('li');
      const detail = document.createElement('span');
      detail.textContent = message;
      item.append(historyTime(at), detail);
      return item;
    }));
  }

  function historyTime(at) {
    const time = document.createElement('time');
    const date = new Date(at);
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'medium' });
    return time;
  }

  function showFarmHistory(showLoot) {
    historyActivityView.hidden = showLoot;
    historyLootView.hidden = !showLoot;
    historyActivityButton.setAttribute('aria-pressed', String(!showLoot));
    historyLootButton.setAttribute('aria-pressed', String(showLoot));
    if (showLoot) {
      renderSessionSummary();
      renderFarmLoot();
      lootList.scrollTop = 0;
    } else {
      renderFarmHistory();
      historyList.scrollTop = 0;
    }
  }

  function farmLootIcon(icon) {
    if (typeof icon !== 'string' || !icon.trim() || icon.length > 350) return '';
    const trimmed = icon.trim();
    if (/^(?:\.?\/|assets\/|wiki\/|data\/)/i.test(trimmed) && !trimmed.startsWith('//')) {
      try {
        const resolved = new URL(trimmed, location.origin);
        if (resolved.origin === location.origin && /\.(?:png|webp|avif|jpe?g)$/i.test(resolved.pathname)) {
          return resolved.href;
        }
      } catch {
        return '';
      }
    }
    try {
      const url = new URL(trimmed);
      if ((url.origin === location.origin || url.origin === 'https://play.nightcamp.app') &&
          !url.username && !url.password && /\.(?:png|webp|avif|jpe?g)$/i.test(url.pathname)) {
        return url.href;
      }
    } catch {
      // Older entries may have no image.
    }
    return '';
  }

  function normalizeFarmLoot(entry) {
    if (typeof entry?.id !== 'string' || !/^(?:bl_(?:rune|card)_[a-z0-9_]{1,95}|random_box[a-z0-9_]{0,95})$/i.test(entry.id) ||
        typeof entry.name !== 'string' || !entry.name.trim() || typeof entry.map !== 'string' ||
        !Number.isSafeInteger(entry.quantity) || entry.quantity < 1 || !Number.isSafeInteger(entry.at) ||
        entry.at < 0 || entry.at > 8640000000000000) return null;
    return { id: entry.id, name: entry.name.trim().slice(0, 120), quantity: entry.quantity,
      map: entry.map.trim().slice(0, 120), at: entry.at, icon: farmLootIcon(entry.icon) };
  }

  function renderFarmLoot() {
    lootEmpty.hidden = farmLoot.length > 0;
    lootList.hidden = !farmLoot.length;
    lootList.replaceChildren(...farmLoot.map(({ id, name, quantity, map, at, icon }) => {
      const item = document.createElement('li');
      const image = document.createElement('img');
      const fallback = wikiLootIcons[id.startsWith('bl_rune_') ? 'rune' : id.startsWith('random_box') ? 'box' : 'card'];
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      if (icon) image.addEventListener('error', () => { image.src = fallback; }, { once: true });
      image.src = icon || fallback;
      const detail = document.createElement('span');
      const title = document.createElement('b');
      title.textContent = `${name} +${quantity.toLocaleString('en-US')}`;
      const time = historyTime(at);
      if (map) time.textContent += ' · ' + map;
      detail.append(title, time);
      item.append(image, detail);
      return item;
    }));
  }

  function recordFarmLoot(event, signal, destination) {
    if (event.target !== document || signal.aborted || !nightCampLicense.allowed() || !autoOn() ||
        typeof event.detail !== 'string') return;
    let detail;
    try {
      detail = JSON.parse(event.detail);
    } catch {
      return;
    }
    if (!detail || typeof detail !== 'object') return;
    const entry = normalizeFarmLoot({ ...detail, map: currentZone() || destination, at: Date.now() });
    if (!entry) return;
    addSessionLoot(entry);
    farmLoot.unshift(entry);
    if (farmLoot.length > farmLootLimit) farmLoot.length = farmLootLimit;
    try {
      localStorage.setItem(farmLootKey, JSON.stringify(farmLoot));
    } catch {
      // Keep the current tab's history when storage is unavailable.
    }
    if (historyDialog.open && !historyLootView.hidden) renderFarmLoot();
  }

  function recordFarmEvent(message) {
    if (typeof message !== 'string' || !message.trim()) return;
    const entry = message.trim().slice(0, 300);
    if (farmHistory[0]?.message === entry) return;
    farmHistory.unshift({ at: Date.now(), message: entry });
    if (farmHistory.length > farmHistoryLimit) farmHistory.length = farmHistoryLimit;
    try {
      localStorage.setItem(farmHistoryKey, JSON.stringify(farmHistory));
    } catch {
      // History remains viewable while the game tab is open.
    }
    if (historyDialog.open && !historyActivityView.hidden) renderFarmHistory();
  }

  async function playStopVoice(onEnded) {
    try {
      stopVoice ??= new Audio(chrome.runtime.getURL('farm-stopped-th.wav'));
      if (onEnded) stopVoice.addEventListener('ended', onEnded, { once: true });
      if (!stopVoice.paused) return true;
      stopVoice.currentTime = 0;
      await stopVoice.play();
      return true;
    } catch {
      onEnded?.();
      return false;
    }
  }

  // Speak a short reason aloud with the browser's Thai voice, after the stop chime.
  function speakReason(text) {
    try {
      const synth = window.speechSynthesis;
      const reason = String(text || '').trim();
      if (!synth || !reason) return;
      const utterance = new SpeechSynthesisUtterance(reason.slice(0, 200));
      utterance.lang = 'th-TH';
      const thai = synth.getVoices().find(voice => /th[-_]?th|thai|ไทย/i.test((voice.lang || '') + ' ' + (voice.name || '')));
      if (thai) utterance.voice = thai;
      synth.speak(utterance);
    } catch {
      // Speaking the reason is best-effort; the stop chime already alerted the player.
    }
  }

  function say(message) {
    if (message !== lastStatusMessage) {
      lastStatusMessage = message;
      lastStatusChangeAt = performance.now();
      watchdogAlerted = false;
    }
    status.textContent = message;
    status.title = message;
    title.textContent = run ? 'Night Camp · ทำงาน' : 'Night Camp Helper';
    updateBotBadge(Boolean(run));
    if (trackingFarm) recordFarmEvent(message);
  }

  // Watchdog: if the panel status stops changing while running, the bot may be stuck — alert and stop.
  setInterval(() => {
    if (!run || !watchdogToggle.checked) {
      watchdogAlerted = false;
      return;
    }
    // While the game's AUTO is farming, the bot is intentionally idle (not stuck) — don't count that time.
    if (autoOn()) {
      lastStatusChangeAt = performance.now();
      watchdogAlerted = false;
      return;
    }
    const limitMs = Number(watchdogMinSelect.value) * 60000;
    if (!watchdogAlerted && performance.now() - lastStatusChangeAt > limitMs) {
      watchdogAlerted = true;
      recordFarmEvent('สงสัยบอทค้าง · ไม่ขยับเกิน ' + watchdogMinSelect.value + ' นาที · หยุดให้ตรวจ');
      if (stopVoiceToggle.checked) void playStopVoice(() => speakReason('สงสัยบอทค้าง ไม่ขยับเกิน ' + watchdogMinSelect.value + ' นาที'));
      run?.abort();
    }
  }, 15000);

  class CharacterDown extends Error {}
  class GameWaitTimeout extends Error {}
  class PotionsEmpty extends Error {}
  class RepairRequested extends Error {}
  class RestockRequested extends Error {
    constructor(potions, shortage) {
      super('ยาถึงเกณฑ์เติม');
      this.potions = potions;
      this.shortage = shortage;
    }
  }
  // Full camp routine: repair, restock potions, then sell leftover junk before heading back out.
  class CampRoutineRequested extends Error {}
  const returnToCampPattern = /(?:^|[\s\W])(?:Return to Camp|กลับค่าย|กลับไปที่ค่าย)(?=$|[\s(\d])/i;
  const isShown = element => element.getClientRects().length &&
    getComputedStyle(element).visibility !== 'hidden' && getComputedStyle(element).display !== 'none';
  function returnToCamp() {
    // Precise: the faint screen's own Return-to-Camp button.
    const faint = document.querySelector('[data-sq="fallen"]')?.querySelector('button[data-a="go"]');
    if (faint && isShown(faint)) return faint;
    // Fast path: any real <button> labelled Return to Camp.
    const button = [...document.querySelectorAll('button')].find(element => {
      const text = (element.innerText || '').trim();
      return text.length <= 40 && isShown(element) && returnToCampPattern.test(text);
    });
    if (button) return button;
    // Fallback: the control may be rendered as a styled non-button element (span/div/role=button).
    return [...document.querySelectorAll('[role="button"], a, [class*="bt"], [data-a], [data-sqb]')].find(element => {
      const text = (element.innerText || '').trim();
      return text.length <= 40 && returnToCampPattern.test(text) && isShown(element) &&
        ![...element.children].some(child => returnToCampPattern.test((child.innerText || '').trim()));
    });
  }

  function readActiveCharacterName() {
    const candidates = [
      '#sq [data-f="cname"]',
      '#sq [data-f="charName"]',
      '#sq [data-f="name"]'
    ];
    for (const sel of candidates) {
      const text = visible(sel)?.textContent?.trim();
      if (text && text.length <= 40) return text;
    }
    return '';
  }

  function characterSelectPlayButton() {
    if (hudAuto() || weight() !== null) return null;
    const buttons = [...document.querySelectorAll('button')].filter(isShown);
    return buttons.find(btn => /^Play$/i.test((btn.innerText || btn.textContent || '').trim())) || null;
  }

  function hasIdleKickBanner() {
    const text = document.body?.innerText || '';
    return /stood idle in the camp for over \d+ minutes|pick your hero to enter again/i.test(text);
  }

  function hasCharacterSelectLobby() {
    if (characterSelectPlayButton()) return true;
    if (hudAuto() || weight() !== null) return false;
    const text = document.body?.innerText || '';
    return hasIdleKickBanner() ||
      (/\bLog Out\b/i.test(text) && /\bCH\b/i.test(text) &&
        (/\bCharacter\s+\d+\s*\/\s*\d+\b/i.test(text) || /\bCreate Character\b/i.test(text)));
  }

  function hasDisconnectBlock() {
    const text = document.body?.innerText || '';
    return /Connection lost,\s*reconnecting|Entry is closed for now|server maintenance/i.test(text);
  }

  function selectExpectedCharacterIfNeeded(expectedName) {
    if (!expectedName) return;
    const targetNorm = expectedName.trim().toLowerCase();
    const cards = [...document.querySelectorAll('button, [role="button"], [class*="char"], [class*="slot"], div')].filter(isShown);
    const match = cards.find(el => {
      if (el.children.length > 6) return false;
      const lines = (el.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
      return lines.some(line => line.toLowerCase() === targetNorm);
    });
    if (match && typeof match.click === 'function') {
      match.click();
    }
  }

  async function reconnectFromCharacterSelect(signal) {
    startedAuto = false;
    walkingToDestination = false;
    let nextPlayAt = 0;
    const startedAt = performance.now();
    const maxWaitMs = 180000;
    const idleNotice = hasIdleKickBanner();

    say(idleNotice
      ? 'ถูกเตะออกเพราะยืนนิ่งเกิน 15 นาที · กำลังกดกลับเข้าเกม'
      : 'หลุดไปหน้าเลือกตัวละคร · กำลังรอเชื่อมต่อและเข้าเกมใหม่');
    while (!signal.aborted && performance.now() - startedAt < maxWaitMs) {
      checkRunning(signal);
      if (!hasCharacterSelectLobby() && hudAuto() && weight() !== null &&
          Boolean(currentZone() || farmSpotGame('read')?.map)) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        say('กลับเข้าเกมแล้ว · กำลังเริ่มทำงานต่อ');
        return;
      }

      const now = performance.now();
      if (!hasDisconnectBlock() && now >= nextPlayAt) {
        selectExpectedCharacterIfNeeded(activeCharacterName);
        const playBtn = characterSelectPlayButton();
        if (playBtn && !playBtn.disabled && playBtn.getAttribute('aria-disabled') !== 'true') {
          playBtn.click();
          nextPlayAt = now + 5000;
          say('กำลังกด Play เพื่อกลับเข้าเกม...');
        } else {
          const canvas = visible('canvas#view');
          if (canvas) {
            canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
            nextPlayAt = now + 5000;
          }
        }
      } else if (hasDisconnectBlock()) {
        say('การเชื่อมต่อยังไม่พร้อม · กำลังรอเชื่อมต่อใหม่');
      }

      await new Promise(resolve => setTimeout(resolve, 400));
    }

    throw new Error('เข้าเกมจากหน้าเลือกตัวละครไม่สำเร็จ · กรุณาตรวจการเชื่อมต่อ');
  }

  function checkAlive(signal) {
    if (signal && run?.signal === signal && hasCharacterSelectLobby()) {
      throw new ReconnectRequested('หลุดไปหน้าเลือกตัวละคร');
    }
    if (returnToCamp()) throw new CharacterDown('ตัวละครล้ม');
  }

  function checkRunning(signal) {
    if (signal.aborted || ((run?.signal === signal || autoHandoff?.signal === signal) &&
      false)) throw new Error('หยุดแล้ว');
  }

  async function waitFor(signal, read, timeoutMs, error, intervalMs = 250, recovering = false, onPoll) {
    const deadline = performance.now() + timeoutMs;
    do {
      checkRunning(signal);
      if (run?.signal === signal && modeSelect.value === 'farm') dismissFarmReport(signal);
      if (!recovering) checkAlive(signal);
      onPoll?.();
      const result = read();
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    } while (performance.now() < deadline);
    throw new GameWaitTimeout(error);
  }

  function farmStepRunner(signal) {
    if (!autoRestartToggle.checked) return runOnce;
    return async function runStep(action, { allowDefeated = false, confirmationOnly = false } = {}) {
      for (let retry = 0; ; retry++) {
        try {
          return await action();
        } catch (error) {
          if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
          const recovering = retry >= farmRetryLimit;
          if (recovering && confirmationOnly) {
            throw new Error(error.message + ` · ลองใหม่ครบ ${farmRetryLimit} ครั้งแล้ว`);
          }
          const delay = recovering ? farmRecoveryDelayMs : farmRetryDelayMs;
          const retryMessage = recovering ? 'รอกู้การทำงานต่อ' : `ลองใหม่ ${retry + 1}/${farmRetryLimit}`;
          say(`${error.message} · ${retryMessage} ใน ${delay / 1000} วินาที`);
          const retryAt = performance.now() + delay;
          let nextPotionAt = 0;
          await waitFor(signal, () => {
            const now = performance.now();
            if (now >= retryAt) return true;
            if (!allowDefeated && travelHealToggle.checked && now >= nextPotionAt &&
                !forestCampZone.test(currentZone() || '') && useTravelPotion(signal)) {
              nextPotionAt = now + 1000;
            }
            return false;
          }, delay + 1000, error.message, 250, allowDefeated);
        }
      }
    };
  }

  async function verifyGameAction(signal, runStep, read, timeoutMs, message, intervalMs,
    { protectFromDeath = runStep !== runOnce, onPoll } = {}) {
    try {
      return await runStep(() => waitFor(signal, read, timeoutMs, message, intervalMs, false, onPoll),
        { confirmationOnly: true });
    } catch (error) {
      // A defeat during confirmation must not send the same transaction again.
      if (protectFromDeath && error instanceof CharacterDown) throw new Error(message);
      throw error;
    }
  }

  async function respawn(signal, resumeMessage, runStep = runOnce, { retryClick = false } = {}) {
    startedAuto = false;
    walkingToDestination = false;
    addSessionDownCount(1);
    const maxDeathsLimit = Math.max(1, Math.floor(Number(maxDeathsInput.value) || 3));
    if (stopOnDeathToggle.checked && sessionStats.downCount >= maxDeathsLimit) {
      const stopReason = `ตัวละครล้มครบ ${sessionStats.downCount}/${maxDeathsLimit} รอบ · หยุดบอทอัตโนมัติ`;
      say(stopReason);
      recordFarmEvent(stopReason);
      if (stopVoiceToggle.checked) void playStopVoice(() => speakReason(`ตัวละครล้มครบ ${sessionStats.downCount} รอบ หยุดบอทอัตโนมัติ`));
      run?.abort();
      throw new Error(stopReason);
    }
    say('ตัวละครล้ม · กำลังกลับค่าย');
    dismissFarmReport(signal);
    const characterReady = () => {
      const zoneReady = Boolean(currentZone() || farmSpotGame('read')?.map === 'camp');
      return Boolean(hudAuto() && zoneReady && weight() !== null && healthRatio({ hudOnly: true }) !== 0);
    };
    const canReturn = action => action && !action.disabled && action.getAttribute('aria-disabled') !== 'true';
    let nextClickAt = 0;
    const requestReturn = action => {
      press(signal, action, 'กดกลับค่ายไม่ได้');
      nextClickAt = performance.now() + 5000;
    };
    await runStep(async () => {
      const button = await waitFor(signal, () => {
        const action = returnToCamp();
        if (!action) return characterReady();
        return canReturn(action) && action;
      }, 20000, 'เกมยังไม่เปิดให้กด Return to Camp', 250, true);
      if (button === true) return;
      requestReturn(button);
      await waitFor(signal, () => {
        const action = returnToCamp();
        if (!action) return characterReady();
        if (retryClick && canReturn(action) && performance.now() >= nextClickAt) requestReturn(action);
        return false;
      }, retryClick ? 60000 : 20000, 'ยังฟื้นตัวละครไม่สำเร็จ กรุณาตรวจหน้าจอเกม', 250, true);
    }, { allowDefeated: true });
    say('ฟื้นแล้ว · ' + resumeMessage);
  }

  function press(signal, button, error) {
    checkRunning(signal);
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') {
      throw new GameWaitTimeout(error);
    }
    button.click();
  }

  function pressWarp(signal, button, error) {
    press(signal, button, error);
    lastHelperWarpAt = performance.now();
  }

  function closeWindow(signal, key) {
    const window = gameWindow(key);
    if (window) press(signal, visible('[data-sqb="close"]', window), 'ปิดหน้าต่างเกมไม่ได้');
  }

  async function openWindow(signal, action, getWindow, onPoll) {
    if (getWindow()) return getWindow();
    const interval = onPoll ? 100 : 250;
    if (action === 'auto') {
      const autoGear = await waitFor(signal, () => visible('#sq button[data-a="autoS"]'),
        2500, 'ไม่พบปุ่มตั้งค่า Auto Farm', interval, false, onPoll);
      press(signal, autoGear, 'เปิดหน้าต่าง Auto Farm ไม่ได้');
      return waitFor(signal, getWindow, 3000, 'หน้าต่าง Auto Farm ไม่เปิด', interval, false, onPoll);
    }
    const selector = `#sq button[data-a="${action}"]`;
    let menuItem = visible(selector);
    if (!menuItem) {
      const menuBtn = visible('#sq button[data-a="menu"]');
      if (menuBtn) {
        press(signal, menuBtn, 'ไม่พบเมนูเกม กรุณาเข้าเล่นก่อน');
        try {
          menuItem = await waitFor(signal, () => visible(selector), 1500, 'ไม่พบปุ่มในเมนูเกม', interval, false, onPoll);
        } catch (err) {
          if (action !== 'M') throw err;
        }
      }
      if (!menuItem && action === 'M') {
        const canvas = visible('canvas#view');
        if (canvas && typeof nightCampMining?.holdKeys === 'function') {
          await nightCampMining.holdKeys(canvas, ['m'], 55, signal).catch(() => {});
        }
        const opened = await waitFor(signal, () => getWindow() || visible(selector),
          2500, 'ไม่พบปุ่มเปิดแผนที่ในเกม', interval, false, onPoll);
        if (getWindow()) return getWindow();
        menuItem = opened;
      }
    }
    if (!menuItem) {
      menuItem = await waitFor(signal, () => visible(selector), 2500, 'ไม่พบปุ่มในเมนูเกม', interval, false, onPoll);
    }
    press(signal, menuItem, 'เปิดเมนูเกมไม่ได้');
    return waitFor(signal, getWindow, 3000, 'หน้าต่างเกมไม่เปิด', interval, false, onPoll);
  }

  function mapLabelName(label) {
    return label.replace(/(?:\s*·\s*|\s+)(?:No monsters|ไม่มีมอนสเตอร์)\s*$/iu, '')
      .replace(/\s*·\s*(?:Lv\b|Safe\b).*|\s+Lv\s*\d+.*$/is, '').trim();
  }

  function mapName(button) {
    const label = button.querySelector('.mw-tag b')?.textContent ||
      button.getAttribute('aria-label') || button.title || button.textContent;
    return mapLabelName(label);
  }

  function readMapDetailHeading(map) {
    const info = map?.querySelector('[data-f="info"]');
    if (!info) return '';
    const heading = info.querySelector(':first-child > .th') || info.querySelector('.th');
    if (heading) {
      const textNodes = mapLabelName([...heading.childNodes]
        .filter(node => node.nodeType === 3)
        .map(node => node.textContent).join(''));
      if (textNodes) return textNodes;
      const fullHeading = mapLabelName(heading.textContent || '');
      if (fullHeading) return fullHeading;
    }
    const firstLine = (info.innerText || '').split('\n').map(s => s.trim()).find(Boolean) || '';
    return mapLabelName(firstLine);
  }

  function mapDetailMatches(map, targetId, expected) {
    if (!map) return null;
    const info = map.querySelector('[data-f="info"]');
    const container = info || map;
    const normalized = normalizeMapName(expected || '');
    if (targetId) {
      const activeBtn = container.querySelector(`button[data-warp="${CSS.escape(targetId)}"], button[data-mdmap="${CSS.escape(targetId)}"]`);
      if (activeBtn) return expected || readMapDetailHeading(map) || targetId;
      if (targetId === 'camp') {
        const panelText = container.innerText || '';
        const hasWarp20 = [...container.querySelectorAll('button')].some(
          btn => isShown(btn) && /^(?:Warp|วาร์ป)\s*·?\s*20$/i.test((btn.innerText || '').trim())
        );
        if (hasWarp20 && (/Forest Camp/i.test(panelText) || /safe zone/i.test(panelText))) {
          return expected || 'Forest Camp';
        }
      }
    }
    const name = readMapDetailHeading(map);
    if (name && normalized) {
      const normActual = normalizeMapName(name);
      if (normActual === normalized || normActual.includes(normalized) || normalized.includes(normActual)) {
        return expected || name;
      }
    }
    return null;
  }

  async function openMapDetails(signal, map, button, onPoll) {
    const expected = mapName(button);
    const targetId = button.dataset?.map || '';
    const alreadyShown = mapDetailMatches(map, targetId, expected);
    if (alreadyShown) return alreadyShown;
    const prevInfo = (map?.querySelector('[data-f="info"]')?.innerText || '').trim();
    press(signal, button, 'เลือกแผนที่ไม่ได้');
    let nextClickAt = performance.now() + 220;
    return waitFor(signal, () => {
      if (mapWindow() !== map) throw new Error('แผนที่ถูกปิด');
      const matched = mapDetailMatches(map, targetId, expected);
      if (matched) return matched;
      const info = map?.querySelector('[data-f="info"]');
      const curInfo = (info?.innerText || '').trim();
      if (curInfo && curInfo !== prevInfo) {
        return expected || readMapDetailHeading(map) || targetId;
      }
      if (targetId === 'camp') {
        const warpBtn = findWarpButton(map, 'camp');
        if (warpBtn) return expected || 'Forest Camp';
      }
      if (performance.now() >= nextClickAt && button.isConnected && !button.disabled) {
        button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, buttons: 1 }));
        button.click();
        nextClickAt = performance.now() + 220;
      }
      return null;
    }, 1400, 'รายละเอียดแผนที่ยังไม่ขึ้น · ' + expected, 16, false, onPoll);
  }

  function readFarmMapStats(map) {
    const info = map.querySelector('[data-f="info"]');
    if (!info) return {};
    const texts = [...info.querySelectorAll('.tag, span, div, b, small')]
      .filter(el => el.children.length === 0)
      .map(el => el.textContent.trim())
      .filter(Boolean);
    const fullLines = (info.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
    const labels = [...new Set([...texts, ...fullLines])];

    const range = labels
      .map(label => label.match(/(?:^|\b)(?:Lv\.?|เลเวล)\s*(\d+(?:\s*[-–—]\s*\d+|\+)?)/i)?.[1])
      .find(Boolean);
    const percent = labels
      .map(label => label.match(/EXP\s+(?:here|ที่นี่)\s*(\d+(?:\.\d+)?)\s*%/i)?.[1])
      .find(Boolean);
    const fit = Object.keys(mapFitStates).find(state =>
      labels.some(label => mapFitStates[state].pattern.test(label))
    );

    return {
      level: range ? 'Lv ' + range.replace(/\s*[-–—]\s*/, '–') : undefined,
      exp: percent === undefined ? undefined : Number(percent),
      fit
    };
  }

  function regionTab(map, id) {
    return [...map.querySelectorAll('button.tab[data-r]')]
      .find(button => button.dataset.r === id && button.getClientRects().length);
  }

  function mapPins(map) {
    return [...map.querySelectorAll('button.mw-pin[data-map]')]
      .filter(button => !button.disabled && button.getClientRects().length);
  }

  function dungeonButtons(map) {
    return [...map.querySelectorAll('[data-f="info"] button[data-map]')]
      .filter(button => button.getClientRects().length && !button.disabled);
  }

  async function loadMaps(request) {
    const duringRun = typeof request?.throwIfAborted === 'function';
    if (false || scanning || (run && !duringRun)) return;
    scanning = true;
    loadButton.disabled = true;
    if (!duringRun) startButton.disabled = true;
    catalogScan = duringRun ? null : new AbortController();
    const signal = duringRun ? request : catalogScan.signal;
    const characterLevel = farmCharacterLevel();
    const wasOpen = Boolean(mapWindow());
    let originalRegion;
    let map;
    try {
      say('กำลังอ่านแผนที่จากเกม…');
      if (mapWindow()) {
        closeFarmMap(signal);
        await waitFor(signal, () => !mapWindow(), 1500, 'ปิดหน้าต่างแผนที่เดิมไม่ได้', 60);
      }
      map = await openWindow(signal, 'M', mapWindow);
      originalRegion = visible('button.tab.on[data-r]', map)?.dataset.r;
      const regions = [...map.querySelectorAll('button.tab[data-r]')]
        .filter(button => button.getClientRects().length)
        .map(button => ({ region: button.dataset.r, group: button.innerText.trim() }));
      if (!regions.length) throw new Error('ไม่พบแท็บภูมิภาค');
      const found = new Map();
      for (const region of regions) {
        if (mapWindow() !== map) throw new Error('แผนที่ปิดระหว่างโหลดรายชื่อ');
        const tabEl = regionTab(map, region.region);
        if (tabEl && !tabEl.classList.contains('on')) {
          press(signal, tabEl, 'เปิดภูมิภาคไม่ได้');
        }
        const pins = await waitFor(signal, () => {
          if (regionTab(map, region.region) && !regionTab(map, region.region)?.classList.contains('on')) return null;
          const currentPins = mapPins(map);
          return currentPins.length && currentPins;
        }, 900, 'อ่านแผนที่ในภูมิภาคไม่ได้', 15);
        const visited = new Set();
        for (const { dataset: { map: id } } of pins) {
          if (visited.has(id)) continue;
          const pin = mapPins(map).find(button => button.dataset.map === id);
          if (!pin) continue;
          try {
            await readBranch(pin, []);
          } catch (pinError) {
            if (signal.aborted || !(pinError instanceof GameWaitTimeout)) throw pinError;
            visited.add(id);
          }
        }

        async function readBranch(button, parents) {
          const id = button.dataset.map;
          const name = await openMapDetails(signal, map, button);
          visited.add(id);
          const path = [...parents, id];
          if (visible('button[data-go="drops"]', map)) {
            const stats = readFarmMapStats(map);
            const fit = stats.fit || computeFallbackMapFit(stats.level, characterLevel ?? farmCharacterLevel());
            found.set(name, { name, ...region, path, ...stats, fit });
            if (found.size % 3 === 1) {
              say(`กำลังอ่านแผนที่ (${found.size}) · ${name}`);
            }
          }
          const children = dungeonButtons(map).map(child => child.dataset.map);
          let parentOpen = true;
          for (const childId of children) {
            if (visited.has(childId)) continue;
            // Selecting a floor replaces the buttons in its parent's details.
            if (!parentOpen) await selectMap(signal, map, name, { ...region, path });
            const child = dungeonButtons(map).find(candidate => candidate.dataset.map === childId);
            if (!child) continue;
            await readBranch(child, path);
            parentOpen = false;
          }
          if (visited.size % 25 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      if (!found.size) throw new Error('ไม่พบแผนที่ที่มีมอนสเตอร์');
      const selected = mapSelect.value;
      const selectedId = maps.get(selected)?.path?.at(-1);
      const namesById = new Map([...found.values()].map(entry => [entry.path.at(-1), entry.name]));
      for (const [name, entry] of maps) {
        const entryId = entry.path?.at(-1);
        const currentName = namesById.get(entryId);
        if ((currentName && currentName !== name) || (entryId && !namesById.has(entryId) && entry.group !== 'แมพที่บันทึก')) {
          maps.delete(name);
        } else if (!found.has(name)) {
          delete entry.exp;
        }
      }
      for (const entry of found.values()) maps.set(entry.name, entry);
      catalogLoaded = true;
      catalogLevel = characterLevel ?? farmCharacterLevel();
      fillMapPicker(namesById.get(selectedId) || selected);
      saveSettings();
      say('พบแผนที่ฟาร์ม ' + maps.size + ' แห่ง');
    } catch (error) {
      say(error.message);
    } finally {
      try {
        if (!signal.aborted && map && mapWindow() === map) {
          if (wasOpen) regionTab(map, originalRegion)?.click();
          else closeFarmMap(signal);
        }
      } finally {
        scanning = false;
        catalogScan = null;
        if (!duringRun) loadButton.disabled = startButton.disabled = false;
      }
    }
  }

  function refreshMapCatalog() {
    if (modeSelect.value !== 'farm' || !hudAuto()) return;
    const level = farmCharacterLevel();
    if (!catalogLoaded || (level !== null && level !== catalogLevel)) void loadMaps();
  }

  disclosure.addEventListener('toggle', () => {
    if (disclosure.open && modeSelect.value === 'mine') showKnownSpots();
    if (disclosure.open) refreshMapCatalog();
  });
  loadButton.addEventListener('click', loadMaps);

  async function waitForPostReviveWarp(signal, revivedAt, onPoll) {
    const readyAt = Math.max(revivedAt + postReviveWarpSettleMs, lastHelperWarpAt + helperWarpCooldownMs);
    const ready = () => performance.now() >= readyAt && farmSpotGame('warp-ready') !== false;
    if (ready()) return;
    say('ฟื้นแล้ว · กำลังรอเกมพร้อมวาร์ป');
    await waitFor(signal, ready, 6000, 'เกมยังไม่พร้อมวาร์ปหลังฟื้นตัวละคร', 100, false, onPoll);
  }

  async function confirmFarmWarp(signal, destination, departure, arrived, spot, onPoll, afterRevive, watching) {
    const checkAfter = performance.now() + 8000;
    const outcome = await waitFor(signal, () => {
      if (arrived(departure)) return 'arrived';
      if (watching) {
        const state = farmSpotGame('warp-state');
        if (state === 'not-queued' || state === 'temporary-refusal' || state === 'refused') return state;
      }
      // A different subzone inside camp is not evidence of arrival after reviving.
      const zone = currentZone();
      if (performance.now() >= checkAfter && (spot ? farmSpotGame('read') : zone)) return 'unconfirmed';
      if (!afterRevive && !spot && zone && zone !== departure.zone) return 'unconfirmed';
    }, 10000, 'เกมยังโหลดหลังสั่งวาร์ปไป ' + destination, 150, false, onPoll);
    if (outcome !== 'unconfirmed' || spot) return outcome;
    await openWindow(signal, 'M', mapWindow, onPoll);
    const readUntil = performance.now() + 1500;
    await waitFor(signal, () => arrived(departure) || performance.now() >= readUntil,
      1800, 'ยังอ่านตำแหน่งหลังวาร์ปไม่ได้', 100, false, onPoll);
    return arrived(departure) ? 'arrived' : 'unconfirmed';
  }

  async function travel(signal, destination, assistBeforeAuto, warpPlan, spot) {
    // Saved points use the game world's map ID. The map header can still show the previous world.
    const preferWarp = warpPlan && !warpPlan.sent;
    const afterRevive = warpPlan && warpPlan.revivedAt !== null;
    const entry = maps.get(destination);
    let targetMap = spot?.map || entry?.path?.at(-1);
    const arrived = departure => {
      const actualMap = (spot || afterRevive) && farmSpotGame('read')?.map;
      if (spot || (actualMap && targetMap)) return actualMap === targetMap;
      if (actualMap === 'camp' && !forestCampZone.test(destination)) return false;
      return atDestination(destination, departure);
    };
    if (preferWarp && afterRevive && !arrived()) await waitForPostReviveWarp(signal, warpPlan.revivedAt, assistBeforeAuto);
    if (spot) {
      await waitFor(signal, () => farmSpotGame('read'), 8000,
        'ยังอ่านตำแหน่งตัวละครก่อนเดินทางไม่ได้', 150, false, assistBeforeAuto);
    }
    if (!arrived()) {
      let map = await openWindow(signal, 'M', mapWindow);
      if (arrived()) {
        if (mapMatches(mapArea(map), destination)) rememberFarmArea(currentZone(), destination);
      } else {
        let id = await selectMap(signal, map, destination, entry);
        if (spot && id !== spot.map) throw new Error('แผนที่หรือชั้นที่เลือกไม่ตรงกับจุดฟาร์มที่บันทึกไว้');
        if (afterRevive) targetMap = id;
        const warpButton = () => findWarpButton(mapWindow(), id);
        const warpOffer = () => {
          const button = warpButton();
          const price = button?.innerText.trim();
          return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
            /^(?:Warp|วาร์ป)\s*·\s*(?:\d+(?:,\d{3})*|Free|ฟรี)$/i.test(price.replace(/\s+/g, ' ')) && { button, price };
        };
        const readWarpOffer = async () => {
          const offer = warpOffer();
          if (offer || !afterRevive || !warpButton()) return offer;
          say('กำลังรอราคาและปุ่มวาร์ปไป ' + destination);
          try {
            return await waitFor(signal, warpOffer, 1800, 'ปุ่มวาร์ปยังใช้งานไม่ได้', 100, false, assistBeforeAuto);
          } catch (error) {
            if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
            return null;
          }
        };
        let offer = preferWarp && await readWarpOffer();
        if (preferWarp && afterRevive && !offer) {
          say(warpButton() ? 'ปุ่มวาร์ปยังใช้งานไม่ได้ · เดินต่อ' : 'ไม่พบปุ่มวาร์ปไป ' + destination + ' · เดินต่อ');
        }
        for (let attempt = 0; offer; attempt++) {
          const departure = { zone: currentZone(), area: mapArea(map) };
          say('กำลังวาร์ปไป ' + destination + ' · ' + offer.price.replace(/\s+/g, ' '));
          const watching = afterRevive && farmSpotGame('warp-watch', { map: id }) === true;
          let outcome;
          try {
            pressWarp(signal, offer.button, 'กดวาร์ปไป ' + destination + ' ไม่ได้');
            warpPlan.sent = true; // Recovering an unconfirmed route must never resubmit a paid warp.
            if (watching) farmSpotGame('warp-state'); // Restore the native send function immediately after the click.
            outcome = await confirmFarmWarp(signal, destination, departure, arrived, spot,
              assistBeforeAuto, afterRevive, watching);
          } finally {
            if (watching) farmSpotGame('warp-unwatch');
          }
          if (outcome === 'arrived') {
            if (mapMatches(mapArea(mapWindow()), destination)) rememberFarmArea(currentZone(), destination);
            await dismissFarmMap(signal);
            return;
          }
          const retry = attempt === 0 && (outcome === 'not-queued' || outcome === 'temporary-refusal');
          if (retry) {
            say('เกมยังไม่รับวาร์ป · กำลังรอลองอีกครั้ง');
            await waitForPostReviveWarp(signal, warpPlan.revivedAt, assistBeforeAuto);
          } else if (afterRevive) {
            say(outcome === 'unconfirmed' ? 'เกมยังไม่ยืนยันว่าถึงแมพหลังวาร์ป · เดินต่อ' : 'เกมไม่รับวาร์ป · เดินต่อ');
          }
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          if (arrived(departure)) {
            await dismissFarmMap(signal);
            return;
          }
          id = await selectMap(signal, map, destination, entry);
          offer = retry && await readWarpOffer();
        }
        if (afterRevive && mapWindow() !== map) {
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          id = await selectMap(signal, map, destination, entry);
        }
        say('กำลังเดินไป ' + destination);
        const departure = { zone: currentZone(), area: mapArea(map) };
        await beginMapWalk(signal, map, id);
        walkingToDestination = true;
        await dismissFarmMap(signal);
        await waitForFarmArrival(signal, destination, departure, assistBeforeAuto, spot);
        walkingToDestination = false;
      }
    }
    await dismissFarmMap(signal);
  }

  async function waitForFarmArrival(signal, destination, departure, assistBeforeAuto, spot) {
    const nextAreaCheck = new Map();
    const closeTravelMap = watchFarmMap(signal);
    const deadline = performance.now() + 180000;
    const timeout = spot ? 'ยังยืนยันว่าเดินถึงแมพหรือชั้นของจุดฟาร์มไม่ได้' : 'ยังยืนยันว่าเดินถึง ' + destination + ' ไม่ได้';
    const targetMapId = spot?.map || maps.get(destination)?.path?.at(-1);
    const reachedByWalk = () => {
      if (atDestination(destination, departure)) return true;
      if (targetMapId && farmSpotGame('read')?.map === targetMapId) return true;
      return false;
    };
    if (spot) {
      await waitFor(signal, () => {
        if (farmSpotGame('read')?.map === spot.map) return true;
        closeTravelMap();
      }, 180000, timeout, 300, false, assistBeforeAuto);
      return;
    }
    while (performance.now() < deadline) {
      const result = await waitFor(signal, () => {
        if (reachedByWalk()) return true;
        const zone = currentZone();
        if (zone && zone !== departure.zone && performance.now() >= (nextAreaCheck.get(zone) ?? 0) &&
            !forestCampZone.test(zone) && !maps.has(zone) && !farmSubzones.has(zone)) return zone;
        closeTravelMap();
      }, Math.max(1, deadline - performance.now()), timeout, 300, false, assistBeforeAuto);
      if (result === true) {
        if (currentZone() && !forestCampZone.test(currentZone())) rememberFarmArea(currentZone(), destination);
        return;
      }

      // The world-map header can lag the HUD when a new subzone first appears.
      nextAreaCheck.set(result, performance.now() + 5000);
      let arrived = false;
      try {
        await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
        const refreshUntil = performance.now() + 1500;
        const outcome = await waitFor(signal, () => {
          if (currentZone() !== result || !mapWindow()) return 'changed';
          if (reachedByWalk() || mapMatches(mapArea(mapWindow()), destination)) return 'arrived';
          return performance.now() >= refreshUntil && 'pending';
        }, 1750, timeout, 100, false, assistBeforeAuto);
        if (outcome === 'changed' && currentZone() === result && !mapWindow()) {
          nextAreaCheck.set(result, Infinity);
        }
        if (outcome === 'arrived') {
          rememberFarmArea(result, destination);
          arrived = true;
        }
      } catch (error) {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      } finally {
        if (!signal.aborted) await dismissFarmMap(signal);
      }
      if (arrived && currentZone() === result) return;
      if (reachedByWalk()) return;
    }
    throw new GameWaitTimeout(timeout);
  }

  function triggerPotionHotkey1(signal) {
    const keyInit = {
      key: '1',
      code: 'Digit1',
      keyCode: 49,
      which: 49,
      bubbles: true,
      cancelable: true
    };
    const targets = [visible('canvas#view'), document.activeElement, document, window].filter(Boolean);
    const seen = new Set();
    for (const target of targets) {
      if (seen.has(target)) continue;
      seen.add(target);
      try {
        target.dispatchEvent(new KeyboardEvent('keydown', keyInit));
        target.dispatchEvent(new KeyboardEvent('keypress', keyInit));
        target.dispatchEvent(new KeyboardEvent('keyup', keyInit));
      } catch {}
    }
    const canvas = visible('canvas#view');
    if (canvas && typeof nightCampMining?.holdKeys === 'function') {
      void nightCampMining.holdKeys(canvas, ['1'], 45, signal).catch(() => {});
    }
  }

  function useTravelPotion(signal, { allowDuringAuto = false } = {}) {
    if (!allowDuringAuto && autoOn() && !walkingToDestination) return false;
    const hp = healthRatio({ hudOnly: true }) ?? healthRatio();
    if (!(hp !== null && hp > 0 && hp <= 0.5)) return false;
    const potion = visible('#sq button[data-a="pot1"]');
    if (potion) {
      const countText = (visible('[data-f="n"]', potion)?.textContent || potion.textContent || '').trim();
      const qtyMatch = countText.match(/(\d+(?:,\d{3})*)/);
      if (qtyMatch && Number(qtyMatch[1].replaceAll(',', '')) <= 0) return false;
      try {
        potion.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, buttons: 1 }));
        potion.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, buttons: 1 }));
        potion.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, buttons: 0 }));
        potion.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0, buttons: 0 }));
        potion.click();
      } catch {}
    }
    triggerPotionHotkey1(signal);
    return true;
  }

  function closeFarmMap(signal) {
    if (signal.aborted) return false;
    const map = mapWindow();
    const close = map && (visible('button[data-sqb="close"][aria-label="Close"]', map) ||
      visible('button[data-sqb="close"]', map));
    if (!close || close.disabled || close.getAttribute('aria-disabled') === 'true') return false;
    // The game's window frame handles the cross on mousedown, before click.
    const handled = !close.dispatchEvent(new MouseEvent('mousedown', {
      bubbles: true, cancelable: true, button: 0, buttons: 1
    }));
    if (!handled && mapWindow() === map && close.isConnected) press(signal, close, 'ปิด World Map ไม่ได้');
    return true;
  }

  function watchFarmMap(signal, duration = Infinity) {
    const deadline = performance.now() + duration;
    let nextCloseAt = 0;
    return () => {
      const now = performance.now();
      if (now < deadline && now >= nextCloseAt && closeFarmMap(signal)) nextCloseAt = now + 500;
    };
  }

  async function dismissFarmMap(signal) {
    if (!closeFarmMap(signal)) return;
    await new Promise(resolve => setTimeout(resolve, 180));
    closeFarmMap(signal);
  }

  async function selectMap(signal, map, destination, entry, onPoll) {
    const region = regionTab(map, entry.region);
    if (region && !region.classList.contains('on')) {
      press(signal, region, 'เปิดภูมิภาคของแผนที่ไม่ได้');
    }
    const path = entry.path || [];
    const pin = await waitFor(signal, () => mapPins(map).find(pin =>
      path.length ? pin.dataset.map === path[0] : mapName(pin) === destination),
    3000, 'ไม่พบแผนที่ ' + destination, 250, false, onPoll);
    await openMapDetails(signal, map, pin, onPoll);
    for (const id of path.slice(1)) {
      const dungeon = await waitFor(signal, () =>
        dungeonButtons(map).find(button => button.dataset.map === id),
      1000, 'ไม่พบทางเข้าดันเจี้ยน ' + destination, 30, false, onPoll);
      await openMapDetails(signal, map, dungeon, onPoll);
    }
    return path.at(-1) || pin.dataset.map;
  }

  async function beginMapWalk(signal, map, id) {
    const autoWalk = gameButton(/^Auto-walk$/i, map);
    if (autoWalk) {
      press(signal, autoWalk, 'เริ่มเดินทางไม่ได้');
      return;
    }
    // Fallback for older/alternate map detail view: "Navigate here" -> "Go there".
    const viewDrops = await waitFor(signal, () =>
      visible('button[data-go="drops"]', map),
    3000, 'แผนที่นี้ไม่มีรายการมอนสเตอร์สำหรับสั่งเดิน');
    press(signal, viewDrops, 'เปิดรายการมอนสเตอร์ไม่ได้');
    const walk = await waitFor(signal, () => {
      const selected = visible('button[data-mdmap].on', map);
      if (selected?.dataset.mdmap !== id) return null;
      return gameButton(/^Go there$/i, map);
    }, 3500, 'ไม่พบปุ่มเดินอัตโนมัติไปแผนที่ที่เลือก');
    press(signal, walk, 'เริ่มเดินทางไม่ได้');
  }

  function dismissFarmReport(signal) {
    if (signal?.aborted) return;
    const now = performance.now();
    if (now < nextReportCloseAt) return;
    const summaryHeading = [...document.querySelectorAll('h1, h2, h3, h4, div, span, b')]
      .find(el => isShown(el) && /^(?:Last Night's Summary|สรุปการฟาร์ม)/i.test((el.innerText || '').trim()));
    if (!summaryHeading) {
      tryReportCross = false;
      return;
    }
    const modal = summaryHeading.closest('[role="dialog"], .modal, .window, .panel, [class*="modal"], [class*="popup"], [class*="summary"]')
      || summaryHeading.parentElement?.parentElement;
    if (!modal) return;
    nextReportCloseAt = now + 450;
    const continueBtn = [...modal.querySelectorAll('button')]
      .find(btn => isShown(btn) && !btn.disabled && /^(?:Great!\s*Continue|Continue|ตกลง|ปิด)$/i.test((btn.innerText || '').trim()));
    if (continueBtn) {
      continueBtn.click();
      return;
    }
    const closeBtn = [...modal.querySelectorAll('button, [role="button"]')]
      .find(btn => isShown(btn) && !btn.disabled && /^(?:×|✕|x|close)$/i.test((btn.innerText || btn.getAttribute('aria-label') || '').trim()));
    if (closeBtn) {
      closeBtn.click();
      return;
    }
    if (!tryReportCross) {
      tryReportCross = true;
      modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    }
  }

  function closeShopWindows(signal) {
    for (const key of shopWindowKeys) {
      const panel = gameWindow(key);
      if (!panel) continue;
      const close = visible('button[data-sqb="close"][aria-label="Close"]', panel) ||
        visible('button[data-sqb="close"]', panel);
      if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
        press(signal, close, 'กดปิดหน้าต่างร้านค้าไม่ได้');
      }
    }
  }

  async function dismissSaleWindows(signal) {
    const deadline = performance.now() + 6000;
    let closedSince;
    let triedShopCross = false;
    let triedShopKey = false;
    while (!signal.aborted && performance.now() < deadline) {
      checkAlive(signal);
      const now = performance.now();
      if (shopWindowKeys.some(gameWindow)) {
        closedSince = undefined;
        const shop = shopWindow();
        const canvas = shop && triedShopCross && !triedShopKey && modeSelect.value === 'farm' && visible('canvas#view');
        if (canvas) {
          triedShopKey = true;
          await nightCampMining.holdKeys(canvas, ['b'], 55, signal).catch(() => {});
        } else {
          closeShopWindows(signal);
          if (shop) triedShopCross = true;
        }
      } else {
        closedSince ??= now;
        if (now - closedSince >= 750) return;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
  }

  const walkToCocoButton = shop => gameButton(/^Walk to Uncle Coco$|^พาไป.*ลุงโกโก้/i,
    shop, { includeDisabled: true });

  async function openUncleCocoShop(signal, selectSell = false, onTravelPoll) {
    const shop = await openWindow(signal, 'B', shopWindow, onTravelPoll);
    if (selectSell) {
      const tab = visible('button[data-tab="sell"]', shop);
      if (tab && !tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บขายไม่ได้');
    }
    const walk = walkToCocoButton(shop);
    if (walk) {
      press(signal, walk, 'เดินไปหาลุงโกโก้ไม่ได้');
      walkingToDestination = true;
    }
    await waitFor(signal, () => {
      const current = shopWindow();
      return current && !walkToCocoButton(current);
    }, 150000, 'ยังเดินไปไม่ถึงร้านลุงโกโก้', 400, false, onTravelPoll);
    walkingToDestination = false;
  }

  async function returnToShop(signal) {
    try {
      checkAlive();
      dismissFarmReport(signal);
      if (!forestCampZone.test(currentZone() || '')) {
        say('กำลังวาร์ปกลับค่าย 20 เหรียญ');
        await warpToForestCamp(signal);
      }
    } catch (error) {
      if (signal.aborted || !(error instanceof CharacterDown)) throw error;
      await respawn(signal, 'ฟื้นแล้ว · กำลังไปหาลุงโกโก้');
    }
    if (autoOn()) press(signal, hudAuto(), 'ปิด AUTO ในค่ายไม่ได้');
    say('กำลังเดินไปร้านลุงโกโก้');
    await openUncleCocoShop(signal);
    addSessionCampSale(1);
    return 'ถึงร้านลุงโกโก้แล้ว';
  }

  // Sell unworn, unlocked gear of the ticked grades at Uncle Coco. The game's Sell tab already hides worn/locked gear.
  async function sellEquipmentByGrade(signal, runStep = runOnce) {
    const grades = sellGearGrades();
    if (!grades.size) return;
    const shop = shopWindow();
    if (!shop) return;
    const sellTab = visible('button[data-tab="sell"]', shop);
    if (sellTab && !sellTab.classList.contains('on')) {
      press(signal, sellTab, 'เปิดแท็บขายอุปกรณ์ไม่ได้');
      await waitFor(signal, () => visible('button[data-tab="sell"]', shopWindow())?.classList.contains('on'),
        2500, 'เปิดแท็บขายอุปกรณ์ไม่ได้', 100);
    }
    const gearFilter = visible('[data-filt="gear"]', shopWindow());
    if (gearFilter && !gearFilter.classList.contains('on')) press(signal, gearFilter, 'กรองอุปกรณ์ไม่ได้');
    // The sell row shows no grade bar, so read each item's grade from the bag grid.
    const gearButton = () => document.querySelector('button[data-k^="c:"]');
    if (!gearButton()) {
      try {
        await openWindow(signal, 'I', gearButton);
      } catch {
        say('เปิดกระเป๋าเพื่ออ่านระดับอุปกรณ์ไม่ได้ · ข้ามการขายอุปกรณ์');
        return;
      }
    }
    const gradeFor = id => {
      const button = document.querySelector(`button[data-k="c:${id}"]`);
      return button ? gradeOf(button).grade : null;
    };
    const keepTopLuck = keepTopLuckToggle.checked;
    let sold = 0;
    for (let safety = 0; safety < 120 && !signal.aborted; safety++) {
      checkAlive();
      const current = shopWindow();
      if (!current) break;
      const target = [...current.querySelectorAll('button[data-sellg]')].find(button => {
        if (button.disabled || button.getAttribute('aria-disabled') === 'true') return false;
        const grade = gradeFor(button.getAttribute('data-sellg'));
        if (!grade || !grades.has(grade)) return false;
        // Keep the best rolls when asked, read from the sell row's description.
        if (keepTopLuck && /Luck\s*(?:ท็อป|top)/i.test(button.closest('.it')?.querySelector('.w')?.textContent || '')) return false;
        return true;
      });
      if (!target) break;
      const id = target.getAttribute('data-sellg');
      const coinsBeforeGear = shopCoins();
      say('กำลังขายอุปกรณ์ที่เลือก · ชิ้นที่ ' + (sold + 1));
      press(signal, target, 'ขายอุปกรณ์ไม่ได้');
      await waitFor(signal, () => !shopWindow()?.querySelector(`button[data-sellg="${CSS.escape(id)}"]`),
        6000, 'ยังยืนยันการขายอุปกรณ์ไม่ได้', 150);
      const coinsAfterGear = shopCoins();
      if (coinsBeforeGear !== null && coinsAfterGear !== null && coinsAfterGear > coinsBeforeGear) {
        addSessionCoins(coinsAfterGear - coinsBeforeGear);
      }
      sold++;
    }
    // Restore the "All" view so the material Sell All step behaves exactly as before.
    const allFilter = visible('[data-filt="all"]', shopWindow());
    if (allFilter && !allFilter.classList.contains('on')) {
      try { press(signal, allFilter, 'คืนตัวกรองร้านไม่ได้'); } catch { /* the view filter is cosmetic */ }
    }
    if (sold) say('ขายอุปกรณ์ที่เลือกแล้ว ' + sold + ' ชิ้น');
  }

  // When the gear bag is nearly full, deposit unworn gear into shared storage so AUTO can keep picking up loot.
  function gearRoom() {
    const bag = gameWindow('shopbag') || gameWindow('bag');
    const text = bag ? [...bag.querySelectorAll('[data-f="room"], [data-f="sub"]')].map(el => el.textContent).join(' ') : '';
    const match = text.match(/Gear\s+([\d,]+)\s*\/\s*([\d,]+)/i);
    return match ? { used: readNumber(match[1]), max: readNumber(match[2]) } : null;
  }

  async function storeGearIfFull(signal) {
    if (!storeGearToggle.checked) return;
    const room = gearRoom();
    if (!room || room.used === null || room.max === null || room.used < room.max - 15) return;
    const store = gameWindow('store');
    const deposit = store && visible('button[data-f="dep"]', store);
    if (!deposit || deposit.disabled || deposit.getAttribute('aria-disabled') === 'true') return;
    say('กระเป๋าใกล้เต็ม · เก็บอุปกรณ์ที่ไม่ได้ใส่เข้าคลัง');
    press(signal, deposit, 'เก็บอุปกรณ์เข้าคลังไม่ได้');
    try {
      await waitFor(signal, () => (gearRoom()?.used ?? Infinity) < room.used, 5000,
        'ยังยืนยันการเก็บอุปกรณ์เข้าคลังไม่ได้', 200);
    } catch (error) {
      if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      // Non-fatal: keep farming even if the deposit could not be confirmed.
    }
  }

  async function sellMaterials(signal, runStep = runOnce, { forPurchase = false, warpBeforeSale = false, opportunistic = false, onTravelPoll } = {}) {
    say('กำลังไปหาลุงโกโก้');
    dismissFarmReport(signal);
    if (warpBeforeSale) {
      await stopAutoBeforeAction(signal, runStep, 'ก่อนขาย', onTravelPoll);
      if (!forestCampZone.test(currentZone() || '')) say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อขาย');
      await warpToForestCamp(signal, { runStep, onPoll: onTravelPoll });
      say('กำลังเดินไปร้านลุงโกโก้เพื่อขาย');
    } else if (!forPurchase) {
      const heavyWalk = weightPrompt();
      if (heavyWalk) {
        press(signal, heavyWalk, 'เริ่มเดินไปขายไม่ได้');
        walkingToDestination = true;
        await runStep(() => waitFor(signal, () => shopWindow() || forestCampZone.test(currentZone() || ''),
          180000, 'เดินกลับค่ายไม่สำเร็จ', 650));
      }
    }
    await runStep(() => openUncleCocoShop(signal, true, onTravelPoll));
    // Sell ticked-grade gear first (the game keeps worn/locked gear out of this list), then tidy the bag.
    if (!forPurchase) {
      await sellEquipmentByGrade(signal, runStep);
      await storeGearIfFull(signal);
    }
    const sellAll = () => {
      const shop = shopWindow();
      return shop && visible('button[data-sellall]', shop);
    };
    const saleAmount = button => readNumber(button?.innerText.match(/([\d,]+)\s*$/)?.[1]);
    const ready = () => {
      const button = sellAll();
      return button && (!button.disabled || forPurchase && saleAmount(button) === 0) && button;
    };
    let sale;
    if (opportunistic) {
      // Nothing to sell leaves Sell All disabled; skip in a few seconds instead of waiting out the long timeout.
      try {
        sale = await waitFor(signal, ready, 8000, 'ไม่มีวัสดุให้ขาย', 300);
      } catch (error) {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
        await dismissSaleWindows(signal);
        return;
      }
    } else {
      sale = await runStep(() => waitFor(signal, ready, 150000, 'ยังขายวัสดุไม่ได้ที่ร้านลุงโกโก้', 400));
    }
    const amount = saleAmount(sale);
    if (forPurchase && amount === 0) return;
    // An opportunistic camp-trip sale skips quietly when there is nothing to sell.
    if (opportunistic && !amount) {
      await dismissSaleWindows(signal);
      return;
    }
    if (!amount) throw new Error('ร้านแสดงยอดขายเป็น 0 กรุณาตรวจวัสดุหรือนำของไปฝากคลัง');
    const before = weight();
    const trackedCoinsBefore = shopCoins();
    const coinsBefore = forPurchase ? trackedCoinsBefore : null;
    if (forPurchase && coinsBefore === null) throw new Error('อ่านยอดเหรียญก่อนขายวัสดุไม่ได้');
    say('กำลังขายวัสดุทั้งหมด ' + amount + ' เหรียญ');
    press(signal, sale, 'เปิดยืนยันการขายไม่ได้');
    const confirm = await waitFor(signal, () => {
      const button = sellAll();
      return button && !button.disabled && /Press again|กดอีกครั้ง|กดซ้ำ/i.test(button.innerText) &&
        saleAmount(button) === amount &&
        button;
    }, 1600, 'เกมไม่แสดงยอดยืนยันเดิม จึงหยุดรอบขาย', 60);
    press(signal, confirm, 'ยืนยันการขายไม่ได้');
    await verifyGameAction(signal, runStep, () => {
      const load = weight();
      return load !== null && load < before && (!forPurchase || (shopCoins() ?? 0) > coinsBefore);
    }, 7000, 'ยังยืนยันไม่ได้ว่าน้ำหนักลดหลังขาย');
    addSessionCampSale(1);
    const trackedCoinsAfter = shopCoins();
    if (trackedCoinsBefore !== null && trackedCoinsAfter !== null && trackedCoinsAfter > trackedCoinsBefore) {
      addSessionCoins(trackedCoinsAfter - trackedCoinsBefore);
    } else if (Number.isSafeInteger(amount) && amount > 0) {
      addSessionCoins(amount);
    }
    if (!forPurchase) await dismissSaleWindows(signal);
    if ((weight() ?? 0) >= sellThresholdRatio()) throw new Error(`ขายแล้วแต่น้ำหนักยังถึง ${sellThresholdPercent()}% กรุณาฝากของในคลัง`);
  }

  async function startFarming(signal, assistBeforeAuto, spot) {
    const waitForAuto = (read, timeout, error) => waitFor(signal, read, timeout, error, 100, false, assistBeforeAuto);
    const panel = await openWindow(signal, 'auto', autoWindow, assistBeforeAuto);
    if (panel.querySelector('[data-f="cols"]') && !visible('[data-f="cols"]', panel)) {
      press(signal, visible('button[data-sqb="fold"]', panel), 'ขยายหน้าต่าง Auto Farm ไม่ได้');
    }
    const control = selector => {
      const window = autoWindow();
      return window && visible(selector, window);
    };

    const range = spot ? 'Radius Around You' : 'Whole Map';
    const rangeSelector = `[data-af][data-range="${spot ? 'near' : 'map'}"]`;
    const rangeButton = await waitForAuto(() => control(rangeSelector),
      3500, 'ไม่พบตัวเลือก ' + range + ' ในหน้าต่าง Auto Farm');
    if (!control(rangeSelector + '.on')) press(signal, rangeButton, 'เลือก ' + range + ' ไม่ได้');
    await waitForAuto(() => control(rangeSelector + '.on'), 2500, 'เกมยังไม่เลือก ' + range);

    const all = await waitForAuto(() => control('[data-mon]') &&
      control('button[data-af][data-all="on"]:enabled'), 3500, 'เกมยังไม่แสดงรายการมอนสเตอร์');
    press(signal, all, 'เลือกมอนสเตอร์ทั้งหมดไม่ได้');
    await waitForAuto(() => {
      const monsters = [...(autoWindow()?.querySelectorAll('[data-mon]') || [])];
      return monsters.length && monsters.every(monster => monster.querySelector('.ck.on'));
    }, 2500, 'เกมยังเลือกมอนสเตอร์ไม่ครบ');

    const start = await waitForAuto(() => control('button[data-p3="go"]:enabled'),
      3500, 'ปุ่ม Start Farming ยังใช้งานไม่ได้');
    if (spot && !atSavedFarmSpot(spot)) throw new Error('ตัวละครออกจากจุดที่บันทึกก่อนเริ่ม AUTO · กดเริ่มใหม่');
    press(signal, start, 'กด Start Farming ไม่ได้');
    startedAuto = true;
    try {
      await waitForAuto(autoOn, 2500, 'เกมไม่ได้เริ่ม AUTO หลังจากกด Start Farming');
    } catch (err) {
      if (signal.aborted || !(err instanceof GameWaitTimeout)) throw err;
      const toggleBtn = hudAuto();
      if (toggleBtn && !toggleBtn.disabled && toggleBtn.getAttribute('aria-disabled') !== 'true' && !autoOn()) {
        toggleBtn.click();
      }
      await waitForAuto(autoOn, 2500, 'เกมไม่ได้เริ่ม AUTO หลังจากกด Start Farming');
    }
    if (spot && !farmSpotGame('anchor', spot)) {
      press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
      closeWindow(signal, 'auto');
      throw new Error('เกมยังล็อกรัศมีที่จุดฟาร์มไม่ได้');
    }

    closeWindow(signal, 'auto');
    await waitFor(signal, () => !autoWindow(), 2500, 'ปิดหน้าต่าง Auto Farm ไม่สำเร็จ');
  }

  async function stopAutoOnLicenseLoss(mayBeStarting) {
    const deadline = performance.now() + 3500;
    do {
      if (autoOn()) {
        const button = hudAuto();
        if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') {
          button.click();
          return;
        }
      } else if (!mayBeStarting) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (performance.now() < deadline);
  }

  async function keepMonsterAutoAfterStop(spot, signal) {
    if (!autoOn()) {
      if (returnToCamp()) return;
      try {
        await waitFor(signal, () => hudAuto() && currentZone() && weight() !== null,
          3500, 'เกมยังเปลี่ยนพื้นที่อยู่ เปิด AUTO ไม่ได้', 100);
        if (forestCampZone.test(currentZone()) || (weight() ?? 0) >= sellThresholdRatio() || weightPrompt()) return;
        if (spot && !atSavedFarmSpot(spot)) return;
        await dismissFarmMap(signal);
        if (!autoOn()) await startFarming(signal, undefined, spot);
      } catch (error) {
        if (signal.aborted) return;
        if (!autoOn()) {
          say('หยุด Helper แล้ว · ' + error.message);
          return;
        }
      }
    }
    say('หยุด Helper แล้ว · AUTO ของเกมยังทำงาน');
  }

  async function stopAutoBeforeAction(signal, runStep, reasonLabel, onPoll) {
    if (!autoOn()) return;
    startedAuto = true;
    await runStep(async () => {
      if (!autoOn()) return;
      let nextClickAt = 0;
      await waitFor(signal, () => {
        if (!autoOn()) return true;
        const now = performance.now();
        if (now >= nextClickAt) {
          const button = hudAuto();
          if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') {
            button.click();
          }
          nextClickAt = now + 1000;
        }
        return false;
      }, 8000, 'เกมยังไม่หยุด AUTO ' + reasonLabel, 120, false, onPoll);
    });
  }

  async function escapeToCamp(signal, shortage, revive) {
    try {
      checkAlive();
      if (autoOn()) {
        startedAuto = true;
        press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
      }
      if (!forestCampZone.test(currentZone() || '')) say(shortage + ' · กำลังวาร์ปกลับค่าย');
      const warped = await warpToForestCamp(signal);
      return shortage + (warped ? ' · วาร์ปถึง Forest Camp และหยุดแล้ว' : ' · หยุดที่ Forest Camp');
    } catch (error) {
      if (error instanceof CharacterDown) {
        await revive('ยาหมด · หยุดที่ค่าย');
        return shortage + ' · หยุดที่ Forest Camp';
      }
      throw new Error(shortage + ' · ' + error.message);
    }
  }

  function findWarpButton(panel, id) {
    if (!panel) return null;
    if (id) {
      const exact = visible(`button[data-warp="${CSS.escape(id)}"]`, panel);
      if (exact) return exact;
    }
    const detailWarp = [...panel.querySelectorAll('[data-f="info"] button[data-warp], [data-f="info"] button')]
      .find(btn => isShown(btn) && /^(?:Warp|วาร์ป)\b/i.test((btn.innerText || '').trim()));
    if (detailWarp) return detailWarp;
    return visible('button[data-warp]', panel);
  }

  async function findCampWarp(signal, onPoll) {
    if (forestCampZone.test(currentZone() || '')) return false;
    onPoll?.();
    if (!mapWindow()) {
      const canvas = visible('canvas#view');
      if (canvas) await nightCampMining.holdKeys(canvas, ['m'], 55, signal);
    }
    const map = await openWindow(signal, 'M', mapWindow, onPoll);
    if (mapMatches(mapArea(map), 'Forest Camp')) {
      await dismissFarmMap(signal);
      return false;
    }
    if (mapDetailMatches(map, 'camp', 'Forest Camp')) {
      const readyWarp = findWarpButton(map, 'camp');
      if (readyWarp) return readyWarp;
    }
    await selectMap(signal, map, 'Forest Camp', { region: 'woods', path: ['camp'] }, onPoll);
    return waitFor(signal, () => findWarpButton(mapWindow(), 'camp'),
      3500, 'ไม่พบปุ่มวาร์ป Forest Camp', 100, false, onPoll);
  }

  async function warpToForestCamp(signal, { stillRequested = () => true, runStep = runOnce, onPoll } = {}) {
    const campZoneRe = /^(Forest Camp|Campfire Yard|Market Square|Guild Yard|Training Yard|Meeting Yard|Stargazing Hill|ค่ายกลางป่า|ลานตลาด|ลานกองไฟ)/i;
    const atCamp = () => {
      const z = currentZone() || '';
      if (campZoneRe.test(z) || /camp/i.test(z)) return true;
      const area = mapArea(mapWindow()) || '';
      if (campZoneRe.test(area) || mapMatches(area, 'Forest Camp') || /camp/i.test(area)) return true;
      const posMap = farmSpotGame('read')?.map;
      if (posMap === 'camp' || posMap === 'forestcamp' || posMap === 'campfire_yard' || (typeof posMap === 'string' && posMap.includes('camp'))) return true;
      return false;
    };
    if (atCamp()) {
      walkingToDestination = false;
      await dismissFarmMap(signal);
      return true;
    }
    const warp = await runStep(() => findCampWarp(signal, onPoll));
    if (!warp) return false;
    if (warp.disabled || warp.getAttribute('aria-disabled') === 'true' ||
        !/^(?:Warp|วาร์ป)\s*·?\s*20$/i.test(warp.innerText.trim())) {
      throw new Error('ปุ่มวาร์ป 20 เหรียญใช้งานไม่ได้');
    }

    if (!stillRequested()) return false;
    pressWarp(signal, warp, 'กดวาร์ป Forest Camp ไม่ได้');
    await verifyGameAction(signal, runStep, atCamp, 18000, 'ยังยืนยันว่ากลับถึงค่ายไม่ได้', 150, { onPoll });
    walkingToDestination = false;
    await dismissFarmMap(signal);
    return true;
  }

  function readWeaponDurabilityPercent() {
    const isVisibleEl = el => {
      if (!el || !el.getClientRects().length) return false;
      const style = getComputedStyle(el);
      return style.visibility !== 'hidden' && style.display !== 'none';
    };

    // 1. Check floating "Weapon durability XX%" banner / toast / card above HUD
    const allEls = [...document.querySelectorAll('div, span, p, b, small, section')].filter(isVisibleEl);
    for (const el of allEls) {
      if (el.children.length > 5) continue;
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 260) continue;
      const m = txt.match(/(?:Weapon\s+durability|durability|ความทนทาน(?:อาวุธ|อุปกรณ์)?)[^\d]{0,18}(\d{1,3})\s*%/i);
      if (m) {
        const val = Number(m[1]);
        if (val >= 0 && val <= 100) return val;
      }
    }

    // 2. Check #sq / HUD / equipment / durability elements
    const hudDurEls = [...document.querySelectorAll('#sq [data-f*="dur"], #sq [data-a*="repair"], [data-dur], [class*="durability"]')].filter(isVisibleEl);
    for (const el of hudDurEls) {
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      const m = txt.match(/(\d{1,3})\s*%/);
      if (m) {
        const val = Number(m[1]);
        if (val >= 0 && val <= 100) return val;
      }
    }

    return null;
  }

  function hasVisibleRepairPrompt() {
    const repairButtons = [...document.querySelectorAll('button, [role="button"]')].filter(el => {
      if (!isVisibleEl(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      const txt = (el.innerText || el.textContent || '').trim();
      return /^(?:Repair|ซ่อม)$/i.test(txt);
    });
    return repairButtons.some(btn => {
      let cur = btn.parentElement;
      for (let i = 0; i < 4 && cur; i++, cur = cur.parentElement) {
        const ctxText = (cur.innerText || cur.textContent || '').replace(/\s+/g, ' ').trim();
        if (/durability|ความทนทาน|Papa Muri/i.test(ctxText)) return true;
      }
      return false;
    });
  }

  function isVisibleEl(el) {
    if (!el || !el.getClientRects().length) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  }

  function weaponRepairWarning() {
    if (!autoRepairToggle.checked) return false;
    const threshold = Number(repairThresholdSelect.value) || 20;
    const currentDur = readWeaponDurabilityPercent();
    if (currentDur !== null && currentDur <= threshold) {
      return true;
    }
    if (hasVisibleRepairPrompt()) {
      if (currentDur === null) return true;
      return currentDur <= threshold;
    }
    return false;
  }

  const craftControl = selector => {
    const panel = craftWindow();
    return panel && visible(selector, panel);
  };
  const repairAll = () => craftControl('button[data-durfix="1"]');
  const walkToSmith = () => craftControl('button[data-durwalk="1"]');
  const nothingToRepair = button => /^Nothing to repair$/i.test(button?.innerText.trim() || '');

  async function openCrafting(signal) {
    if (!craftWindow()) {
      const canvas = visible('canvas#view');
      if (canvas) await nightCampMining.holdKeys(canvas, ['y'], 55, signal);
    }
    return openWindow(signal, 'Y', craftWindow);
  }

  const dismissRepairWindow = signal => dismissCraftingWindow({
    signal, quietMs: 700, failure: 'ปิดหน้า Repair ไม่สำเร็จ · หยุดก่อนเดินกลับแมพฟาร์ม'
  });

  async function repairAtCamp(signal, runStep, onPoll) {
    checkAlive();
    if (autoOn()) {
      startedAuto = true;
      const btn = hudAuto();
      if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') btn.click();
    }
    dismissFarmReport(signal);
    say('กำลังวาร์ปกลับ Forest Camp ทันทีเพื่อซ่อมอุปกรณ์');
    await warpToForestCamp(signal, { runStep, onPoll });
    await stopAutoBeforeAction(signal, runStep, 'ก่อนซ่อมอุปกรณ์', onPoll);
    if (walkingToDestination) {
      const canvas = visible('canvas#view');
      if (canvas) await nightCampMining.holdKeys(canvas, ['a'], 55, signal);
      walkingToDestination = false;
    }

    let button = await runStep(async () => {
      const panel = await openCrafting(signal);
      if (!repairAll()) {
        const repairTab = () => craftControl('button[data-cgo="repair"]');
        const pages = visible('button[data-crail="1"]', panel);
        if (!repairTab() && pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
        const tab = await waitFor(signal, repairTab, 2500, 'ไม่พบแท็บ Repair', 100);
        press(signal, tab, 'เปิดแท็บ Repair ไม่ได้');
      }
      return waitFor(signal, repairAll, 2500, 'เกมยังไม่แสดงรายการซ่อม', 100);
    });
    const walk = walkToSmith();
    if (walk && !nothingToRepair(button)) {
      say('กำลังเดินไปหา Papa Muri');
      press(signal, walk, 'กดเดินไปหา Papa Muri ไม่ได้');
      walkingToDestination = true;
      button = await runStep(() => waitFor(signal, () => !walkToSmith() && repairAll(), 25000,
        'ยังเดินไปไม่ถึง Papa Muri', 150));
      walkingToDestination = false;
    }

    if (!nothingToRepair(button)) {
      const text = button.innerText.trim().replace(/\s+/g, ' ');
      const quoteWithItems = text.match(/^Repair all\s*·\s*(\d+)\s+items?\s*·\s*([\d,]+)\s+coins?$/i);
      const quoteAboutCoins = text.match(/^Repair all\s*·\s*(?:about\s+)?([\d,]+)\s+coins?$/i);
      const priceStr = quoteWithItems?.[2] || quoteAboutCoins?.[1];
      if (!priceStr) throw new Error('อ่านจำนวนอุปกรณ์หรือราคาซ่อมไม่ได้');
      const price = Number(priceStr.replaceAll(',', ''));
      if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
        throw new Error('กดซ่อมไม่ได้ · ราคาที่เกมแสดง ' + price + ' เหรียญ');
      }
      say(quoteWithItems
        ? 'กำลังซ่อม ' + quoteWithItems[1] + ' ชิ้น · ' + price + ' เหรียญ'
        : 'กำลังซ่อมอุปกรณ์ · ประมาณ ' + price + ' เหรียญ');
      const repairBtnRef = button;
      const beforeRepairText = text;
      const durTextBefore = craftWindow()?.innerText || '';
      const durMatchBefore = durTextBefore.match(/Weapon\s+(\d+)%/i);
      const beforeWeapDur = durMatchBefore ? Number(durMatchBefore[1]) : null;
      const triggerRepairClick = () => {
        const cur = repairAll() || (repairBtnRef?.isConnected ? repairBtnRef : null);
        if (!cur) return;
        for (const evType of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          try {
            cur.dispatchEvent(new MouseEvent(evType, { bubbles: true, cancelable: true, view: window }));
          } catch {}
        }
        try { cur.click(); } catch {}
      };
      triggerRepairClick();
      let lastClickAt = performance.now();
      await verifyGameAction(signal, runStep, () => {
        const curBtn = repairAll();
        if (!curBtn || nothingToRepair(curBtn)) return true;
        const curText = (curBtn.innerText || '').trim().replace(/\s+/g, ' ');
        if (curText !== beforeRepairText) return true;
        const nowText = craftWindow()?.innerText || '';
        const mNow = nowText.match(/Weapon\s+(\d+)%/i);
        if (beforeWeapDur !== null && mNow && Number(mNow[1]) > beforeWeapDur) return true;
        if (performance.now() - lastClickAt >= 1800) {
          lastClickAt = performance.now();
          triggerRepairClick();
        }
        return false;
      }, 9000, 'ยังยืนยันว่าซ่อมครบไม่ได้ · ตรวจหน้า Repair', 150);
    }
    await runStep(() => dismissRepairWindow(signal));
  }

  const readNumber = text => /^\d+(?:,\d{3})*$/.test(text || '') ? Number(text.replaceAll(',', '')) : null;
  const potionShopKey = ({ index, size }) => potionColors[index].toLowerCase() +
    (size === 'S' ? '' : '_' + size.toLowerCase());
  const shopCoins = () => {
    const shop = shopWindow();
    const value = shop && visible('[data-f="coins"]', shop);
    return readNumber((value || visible('#sq [data-a="I"] [data-f="coins"]'))?.textContent.trim());
  };

  function potionStock(potion) {
    let stock;
    const receive = event => { stock = event.detail; };
    document.addEventListener('nightcamp-helper:potion-stock-result', receive, { once: true });
    try {
      document.dispatchEvent(new CustomEvent('nightcamp-helper:potion-stock', { detail: potionShopKey(potion) }));
    } finally {
      document.removeEventListener('nightcamp-helper:potion-stock-result', receive);
    }
    if (Number.isSafeInteger(stock) && stock >= 0) return stock;
    const { index, size } = potion;
    const slot = visible(`#sq button[data-a="pot${index + 1}"]`);
    const entry = slot?.getAttribute('title')?.split('·').find(text =>
      text.trim().startsWith(`${potionColors[index]} Potion ${size} `));
    return readNumber(entry?.trim().split(/\s+/).at(-1));
  }

  function brewRow(panel, { index, size }) {
    const name = `${potionColors[index]} Potion ${size}`;
    return [...panel.querySelectorAll('.it')].find(row => row.innerText.trim().startsWith(name + ' ×10') ||
      row.innerText.trim().startsWith(name + ' x10'));
  }

  async function withBrewWindow(signal, potion, action, runStep) {
    let brewError;
    try {
      await runStep(async () => {
        const panel = await openCrafting(signal);
        if (!visible('[data-f="sub"]', panel) || !brewRow(panel, potion)?.getClientRects().length) {
          const fold = visible('button[data-sqb="fold"][aria-label="Unfold"]', panel);
          if (fold) press(signal, fold, 'ขยายหน้า Crafting ไม่ได้');
          if (!craftControl('button[data-cgo="brew"]')) {
            const pages = craftControl('button[data-crail="1"]');
            if (pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
          }
          const tab = await waitFor(signal, () => craftControl('button[data-cgo="brew"]'),
            2500, 'ไม่พบแท็บ Brew', 100);
          press(signal, tab, 'เปิดแท็บ Brew ไม่ได้');
        }
        await waitFor(signal, () => {
          const current = craftWindow();
          return current && brewRow(current, potion)?.getClientRects().length;
        }, 3000, 'เกมยังไม่แสดงสูตรยาในหน้า Brew', 100);
      });
      return await action();
    } catch (error) {
      brewError = error;
      throw error;
    } finally {
      try {
        if (brewError || signal.aborted) await dismissCraftingWindow();
        else await runStep(() => dismissCraftingWindow());
      } catch (closeError) {
        if (!brewError) throw closeError;
        brewError.message += ' · ' + closeError.message;
      }
    }
  }

  // Brew closes its panel on cancellation as well. Repair shares the same close mechanics during its active run.
  async function dismissCraftingWindow({ signal = new AbortController().signal, quietMs = 350,
    failure = 'ปิดหน้าต่าง Crafting ไม่สำเร็จ' } = {}) {
    if (!craftWindow()) return;
    const closeDeadline = performance.now() + 10000;
    const verifyDeadline = closeDeadline + quietMs + 250;
    let closedSince;
    let nextCloseAt = 0;
    let clickedClose = false;
    let triedShortcut = false;
    while (performance.now() < verifyDeadline) {
      if (signal.aborted) throw new Error('หยุดแล้ว');
      const panel = craftWindow();
      const now = performance.now();
      if (!panel) {
        closedSince ??= now;
        if (now - closedSince >= quietMs) return;
      } else {
        closedSince = undefined;
        if (now >= nextCloseAt && now < closeDeadline) {
          const canvas = clickedClose && !triedShortcut && visible('canvas#view');
          if (canvas) {
            triedShortcut = true;
            await nightCampMining.holdKeys(canvas, ['y'], 55, signal);
            nextCloseAt = performance.now() + 700;
          } else {
            const close = visible('button[data-sqb="close"]', panel);
            if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
              press(signal, close, 'กดปิดหน้า Crafting ไม่ได้');
              clickedClose = true;
              nextCloseAt = now + 700;
            }
          }
        }
      }
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    throw new GameWaitTimeout(failure);
  }

  function brewBalance(panel = craftWindow()) {
    const available = panel && visible('[data-f="sub"]', panel)?.textContent.trim()
      .match(/^You have\s+([\d,]+)\s+monster materials?$/i);
    const materials = readNumber(available?.[1]);
    const coins = readNumber(visible('#sq [data-a="I"] [data-f="coins"]')?.textContent.trim());
    return { materials, coins };
  }

  // Cost of one 10-bottle batch of a potion: { materials, coins }, or null if unreadable.
  function brewCost(panel, potion) {
    const text = brewRow(panel, potion)?.innerText || '';
    const coins = readNumber(text.match(/([\d,]+)\s*Coins?\b/i)?.[1]);
    // Old layout "N pcs + M Coins"; newer layout "Monster materials N · M Coins" (number after or before the word).
    let materials = readNumber(text.match(/([\d,]+)\s+pcs?\b/i)?.[1]);
    if (materials === null) materials = readNumber(text.match(/materials?\D{0,4}?([\d,]+)/i)?.[1]);
    if (materials === null) materials = readNumber(text.match(/([\d,]+)\s+(?:monster\s+)?materials?\b/i)?.[1]);
    return materials === null || coins === null ? null : { materials, coins };
  }

  function brewButtonEnabled(panel, potion, denom) {
    const button = visible(`[data-brewn="${potionShopKey(potion)}:${denom / 10}"]`, panel);
    return Boolean(button && button.innerText.trim() === `Brew ${denom}` &&
      !button.disabled && button.getAttribute('aria-disabled') !== 'true');
  }

  function brewProgress(potion, before) {
    const stock = potionStock(potion);
    if (stock !== null && stock >= before.stock + potion.quantity) return 'confirmed';
    const { materials, coins } = brewBalance();
    if (stock === before.stock && materials === before.materials && coins === before.coins) return 'unchanged';
    return 'pending';
  }

  async function waitForBrewResult(signal, potion, before, allowRetry, label) {
    const startedAt = performance.now();
    const retryAt = startedAt + brewRetryAfterMs;
    const deadline = startedAt + brewConfirmTimeoutMs;
    let canRetry = allowRetry;
    let announcedWait = false;
    const potionName = `${farmPotions[potion.index]} ${potion.size}`;
    const message = `เกมยังไม่ยืนยันจำนวนยาที่แลก · ${potionName} ${potion.quantity} ขวด · หยุดที่ค่าย`;
    try {
      for (;;) {
        if (signal.aborted) throw new Error('หยุดแล้ว');
        checkAlive();
        const progress = brewProgress(potion, before);
        if (progress === 'confirmed') return progress;
        // A debit or an unreadable balance means the first exchange may still be settling.
        if (progress !== 'unchanged') canRetry = false;
        const now = performance.now();
        if (now >= deadline) throw new GameWaitTimeout(message);
        if (canRetry && now >= retryAt) return 'retry';
        if (!announcedWait && now - startedAt >= 8000) {
          say(`${label} · รอยืนยัน ${potion.quantity} ขวด`);
          announcedWait = true;
        }
        // Check the latest stock before timing out when a background timer wakes up late.
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    } catch (error) {
      if (autoRestartToggle.checked && error instanceof CharacterDown) throw new Error(message);
      throw error;
    }
  }

  // Press one Brew button of the given size once and wait for the bottles to land.
  async function pressBrewOnce(signal, potion, denom, pacer, label) {
    const shaped = { ...potion, quantity: denom };
    const selector = `[data-brewn="${potionShopKey(shaped)}:${denom / 10}"]`;
    let before;
    for (let attempt = 0; attempt < 2; attempt++) {
      let ready;
      try {
        ready = await waitFor(signal, () => {
          if (before && brewProgress(shaped, before) !== 'unchanged') return { settling: true };
          const panel = craftWindow();
          if (!panel) throw new Error('หน้า Crafting ปิดระหว่างเติมยา');
          if (performance.now() < pacer.nextAt || /(?:^|\n)\s*Combat\s*·/i.test(panel.innerText)) return null;
          const button = visible(selector, panel);
          if (!button || button.innerText.trim() !== `Brew ${denom}`) return null;
          if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
            return { disabledBtn: true };
          }
          return { button };
        }, 4500, 'เกมยังไม่เปิดให้แลกยา · ตรวจสถานะ Combat', 200);
      } catch (err) {
        if (signal.aborted) throw err;
        // If Brew button stayed disabled (e.g., missing materials/coins or not unlocked), fall back cleanly instead of halting.
        if (err instanceof GameWaitTimeout) return 'skip-to-buy';
        throw err;
      }
      if (ready?.disabledBtn) return 'skip-to-buy';
      if (ready.settling) {
        await waitForBrewResult(signal, shaped, before, false, label);
        return 'confirmed';
      }
      const stock = potionStock(shaped);
      if (stock === null) return 'skip-to-buy';
      before ??= { ...brewBalance(), stock };
      say(attempt ? label + ' · ลองกดอีกครั้ง' : label);
      press(signal, ready.button, 'กด Brew ไม่ได้');
      pacer.nextAt = performance.now() + brewPauseMs;
      const brewRes = await waitForBrewResult(signal, shaped, before, attempt === 0, label);
      if (brewRes === 'confirmed') return 'confirmed';
    }
    return 'skip-to-buy';
  }

  // Brew as many bottles of one potion as the junk (and coins) on hand allow, up to the plan.
  async function brewPotionAsMuch(signal, potion, pacer, baseLabel, targetOverride = null) {
    const targetBottles = Number.isSafeInteger(targetOverride) && targetOverride > 0
      ? targetOverride
      : potion.quantity * potion.times;
    let brewed = 0;
    for (let safety = 0; brewed < targetBottles && safety < 80; safety++) {
      if (signal.aborted) throw new Error('หยุดแล้ว');
      const panel = craftWindow();
      if (!panel) return { brewed, fallbackToBuy: true };
      const cost = brewCost(panel, potion);
      const { materials, coins } = brewBalance(panel);
      if (!cost || materials === null) {
        return { brewed, fallbackToBuy: true };
      }
      const affordableTens = Math.min(
        Math.floor(materials / cost.materials),
        cost.coins > 0 ? Math.floor((coins ?? Infinity) / cost.coins) : Infinity
      );
      const tens = Math.min(affordableTens, (targetBottles - brewed) / 10);
      if (tens < 1) {
        return { brewed, fallbackToBuy: true };
      }
      const denom = [100, 50, 10].find(d => d <= tens * 10 && brewButtonEnabled(panel, potion, d));
      if (!denom) {
        return { brewed, fallbackToBuy: true };
      }
      const label = `${baseLabel} · ${Math.min(brewed + denom, targetBottles)}/${targetBottles} ขวด`;
      const res = await pressBrewOnce(signal, potion, denom, pacer, label);
      if (res !== 'confirmed') {
        return { brewed, fallbackToBuy: res === 'skip-to-buy' };
      }
      brewed += denom;
    }
    return { brewed, fallbackToBuy: brewed < targetBottles };
  }

  async function restockAtCamp(signal, request, potionShortage, runStep, onPoll) {
    const { potions } = request;
    await stopAutoBeforeAction(signal, runStep, 'ก่อนเติมยา');

    dismissFarmReport(signal);
    if (autoRepairToggle.checked && weaponRepairWarning()) {
      say('กำลังเช็กและซ่อมอุปกรณ์ก่อนเติมยา');
      await repairAtCamp(signal, runStep, onPoll);
    }
    say('กำลังวาร์ปกลับ Forest Camp เพื่อไปจุดคราฟยา');
    await warpToForestCamp(signal, { runStep });
    const fallbackPotions = [];
    try {
      await withBrewWindow(signal, potions[0], async () => {
        const pacer = { nextAt: performance.now() + brewPauseMs };
        for (const potion of potions) {
          const buyConfig = purchaseSettings[potion.index];
          const hasBuyConfig = Boolean(buyConfig && buyConfig.size !== 'off' && buyConfig.quantity > 0);
          const targetBottles = hasBuyConfig ? buyConfig.quantity : (potion.quantity * potion.times);
          const baseLabel = `กำลังเติม${farmPotions[potion.index]} ${potion.size}`;
          const { brewed, fallbackToBuy } = await brewPotionAsMuch(signal, potion, pacer, baseLabel, targetBottles);
          const remaining = Math.max(0, targetBottles - brewed);
          if (remaining > 0 && fallbackToBuy) {
            say(brewed > 0
              ? `แลก${farmPotions[potion.index]}ได้ ${brewed} ขวด · ไปซื้อเพิ่มอีก ${remaining} ขวดให้ครบ ${targetBottles}`
              : `ไม่มีวัตถุดิบแลก${farmPotions[potion.index]} · ไปซื้อ ${remaining} ขวดแทน`);
            const buySize = hasBuyConfig ? buyConfig.size : potion.size;
            fallbackPotions.push({
              index: potion.index,
              size: buySize,
              threshold: buyConfig?.threshold ?? potion.threshold,
              quantity: remaining
            });
          } else if (remaining > 0) {
            say(`ข้ามการแลก${farmPotions[potion.index]} ${potion.size} · ไปขั้นตอนถัดไป`);
          }
        }
      }, runStep);
    } catch (brewErr) {
      if (signal.aborted || brewErr instanceof CharacterDown) throw brewErr;
      say('แลกยาไม่สำเร็จหรือไม่มีวัตถุดิบ · ไปซื้อยาตามที่ตั้งค่าไว้');
      for (const potion of potions) {
        const buyConfig = purchaseSettings[potion.index];
        if (buyConfig && buyConfig.size !== 'off' && buyConfig.quantity > 0) {
          fallbackPotions.push({
            index: potion.index,
            size: buyConfig.size,
            threshold: buyConfig.threshold ?? potion.threshold,
            quantity: buyConfig.quantity
          });
        }
      }
    }
    if (fallbackPotions.length) {
      await buyPotionsAtCamp(signal, { potions: fallbackPotions }, getShouldSell(), runStep);
      const stillEmpty = potionShortage();
      if (stillEmpty) return stillEmpty + 'ในช่องลัด · หยุดที่ค่าย';
      say('เติมยาแล้ว');
      return;
    }
    const stillEmpty = potionShortage();
    if (stillEmpty) return stillEmpty + 'ในช่องลัด · หยุดที่ค่าย';
    say('เติมยาแล้ว');
  }

  function shopPurchaseButton() {
    const shop = shopWindow();
    const button = shop && visible('button[data-cgo="1"]', shop);
    // The game labels this button "Confirm" (empty cart) or "Confirm Purchase" (with items).
    return /^Confirm(?:\s+Purchase)?$/i.test(button?.innerText.trim() || '') ? button : null;
  }

  // Empty carts render the purchase footer without a cart list or item rows.
  const shopCart = () => shopPurchaseButton()?.parentElement;

  function openPotionCart(signal, runStep) {
    return runStep(async () => {
      const tab = await waitFor(signal, () => {
        const shop = shopWindow();
        return shop && visible('button[data-tab="buy"]', shop);
      }, 3000, 'ไม่พบแท็บ Buy ของลุงโกโก้', 150);
      if (!tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บ Buy ไม่ได้');
      return waitFor(signal, shopCart, 3000, 'ร้านยังไม่แสดงตะกร้าซื้อยา', 150);
    });
  }

  function shopCartMatches(order) {
    const cart = shopCart();
    if (!cart) return false;
    const rows = [...cart.querySelectorAll('[data-cid]')];
    return rows.length === order.length && order.every(potion => rows.some(row =>
      row.getAttribute('data-cid') === potion.key &&
      Number(row.querySelector('input')?.value) === potion.quantity &&
      readNumber(row.querySelector('.pr')?.textContent.trim()) === potion.quantity * potion.price));
  }

  const purchaseRejected = toast => /^Purchase failed\.\s*Please try again[.!]?$/i.test(toast?.textContent.trim() || '');

  function cartAlreadyPrepared(order) {
    if (shopCartMatches([])) return false;
    if (purchaseRejected(document.querySelector('#toast')) && shopCartMatches(order)) return true;
    throw new Error('ตะกร้าร้านไม่ว่างหรือยังอ่านไม่ได้ · ตรวจตะกร้าก่อนซื้อยา');
  }

  async function fillPotionCart(signal, order) {
    for (const { key, quantity, price } of order) {
      const shop = shopWindow();
      const add = shop && visible(`button[data-cart="${key}"]`, shop);
      if (!add || add.disabled || add.getAttribute('aria-disabled') === 'true') {
        throw new Error('ร้านยังไม่เปิดให้ใส่ยาในตะกร้า');
      }
      press(signal, add, 'ใส่ยาในตะกร้าไม่ได้');
      const numberField = () => {
        const cart = shopCart();
        return cart && visible(`input[data-inp="cart:${key}"]`, cart);
      };
      const input = await waitFor(signal, numberField, 3000, 'ไม่พบช่องจำนวนยาในตะกร้า', 100);
      if (Number(input.value) !== quantity) {
        input.focus({ preventScroll: true });
        input.value = String(quantity);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (input.isConnected) input.dispatchEvent(new Event('change', { bubbles: true }));
        if (input.isConnected) input.blur();
      }
      await waitFor(signal, () => {
        const current = numberField();
        const row = current?.closest(`[data-cid="${key}"]`);
        return Number(current?.value) === quantity &&
          readNumber(row?.querySelector('.pr')?.textContent.trim()) === price * quantity;
      }, 3000, 'จำนวนหรือราคายาในตะกร้าไม่ตรง · ตรวจตะกร้าก่อนซื้อ', 100);
    }
  }

  async function confirmPotionOrder(signal, order, totalCost, runStep) {
    const beforeCoins = shopCoins();
    const beforeStock = order.map(potionStock);
    if (beforeCoins === null || beforeStock.some(stock => stock === null)) {
      throw new Error('อ่านยอดยาและเหรียญก่อนยืนยันซื้อไม่ได้');
    }
    if (beforeCoins < totalCost) {
      say(`เหรียญไม่พอซื้อยา · ข้ามการซื้อยา`);
      return;
    }

    const totalQuantity = order.reduce((sum, potion) => sum + potion.quantity, 0);
    const message = 'เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า';
    const attemptLimit = autoRestartToggle.checked ? farmRetryLimit : 1;
    const toast = document.querySelector('#toast');
    let retryAt = null;
    let sent = 0;
    let received = 0;
    const observer = toast && new MutationObserver(() => {
      if (!purchaseRejected(toast)) {
        if (/^Bought\s/i.test(toast.textContent.trim())) retryAt = null;
        return;
      }
      retryAt = performance.now() + shopRetryDelayMs;
      say('เกมปฏิเสธการซื้อยา · กำลังตรวจยอดกับตะกร้า');
    });
    observer?.observe(toast, { childList: true, characterData: true, subtree: true });
    const send = pending => {
      const confirm = shopPurchaseButton();
      if (!confirm || confirm.disabled || confirm.getAttribute('aria-disabled') === 'true') {
        throw new Error('ร้านยังไม่ให้ยืนยันซื้อยา · ตรวจกระเป๋าและตะกร้า');
      }
      if (!shopCartMatches(pending)) throw new Error('สินค้าในตะกร้าเปลี่ยน · ตรวจตะกร้าก่อนซื้อยา');
      observer?.takeRecords();
      retryAt = null;
      sent++;
      press(signal, confirm, 'กดยืนยันซื้อยาไม่ได้');
    };

    try {
      say(`กำลังซื้อยา ${totalQuantity} ขวด · ${totalCost} เหรียญ`);
      send(order);
      while (true) {
        const result = await verifyGameAction(signal, runStep, () => {
          const balance = shopCoins();
          const stocks = order.map(potionStock);
          const delivered = stocks.map((stock, index) => stock === null ? null : stock - beforeStock[index]);
          const current = delivered.reduce((sum, value, index) =>
            sum + Math.min(order[index].quantity, Math.max(0, value ?? 0)), 0);
          if (current === totalQuantity && balance !== null && balance <= beforeCoins - totalCost &&
              shopCartMatches([])) return 'done';

          // Retry only after a fresh rejection and only for quantities still in the cart.
          if (retryAt !== null && performance.now() >= retryAt &&
              delivered.every((value, index) => value !== null && value >= 0 && value <= order[index].quantity)) {
            const pending = order.map((potion, index) => ({ ...potion, quantity: potion.quantity - delivered[index] }))
              .filter(potion => potion.quantity > 0);
            const spent = delivered.reduce((sum, count, index) => sum + count * order[index].price, 0);
            const confirm = shopPurchaseButton();
            if (balance === beforeCoins - spent && pending.length && shopCartMatches(pending) &&
                confirm && !confirm.disabled && confirm.getAttribute('aria-disabled') !== 'true') {
              return { pending, balance, stocks };
            }
          }
          if (current <= received) return false;
          received = current;
          say(`กำลังรับยา ${received}/${totalQuantity} ขวด`);
          return 'progress';
        }, 8000, message, 150, { protectFromDeath: true });
        if (result === 'done') return;
        if (result === 'progress') continue;
        if (shopCoins() !== result.balance || order.some((potion, index) => potionStock(potion) !== result.stocks[index])) continue;
        if (sent === attemptLimit) throw new Error('เกมปฏิเสธการซื้อยา · รายการที่ยังไม่สำเร็จอยู่ในตะกร้า');
        say(`เกมปฏิเสธรายการก่อนหน้า · ลองซื้อยอดค้าง ${sent + 1}/${attemptLimit}`);
        send(result.pending);
      }
    } catch (error) {
      if (retryAt !== null && error.message.startsWith(message)) {
        throw new Error('เกมปฏิเสธการซื้อยา · ยอดยา เหรียญ หรือตะกร้ายังยืนยันไม่ได้');
      }
      throw error;
    } finally {
      observer?.disconnect();
    }
  }

  async function buyPotionsAtCamp(signal, { potions }, shouldSell, runStep) {
    checkAlive();
    if (potions.some(potion => potion.quantity > shopQuantityLimit)) {
      throw new Error('ร้านรับจำนวนซื้อได้ไม่เกิน ' + shopQuantityLimit + ' ขวดต่อชนิด · ตรวจการตั้งค่าเติมยา');
    }
    dismissFarmReport(signal);
    say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อซื้อยา');
    await warpToForestCamp(signal, { runStep });
    await stopAutoBeforeAction(signal, runStep, 'ก่อนซื้อยา');
    say('กำลังเดินไปร้านลุงโกโก้เพื่อซื้อยา');
    await runStep(() => openUncleCocoShop(signal));
    await openPotionCart(signal, runStep);
    const shop = shopWindow();
    const order = potions.map(potion => {
      const key = potionShopKey(potion);
      const price = readNumber(shop?.querySelector(`[data-row="${key}"] .pr`)?.textContent.trim());
      if (!price) throw new Error(`อ่านราคาซื้อ${farmPotions[potion.index]} ${potion.size} ไม่ได้`);
      return { ...potion, key, price };
    });
    if (shouldSell) {
      cartAlreadyPrepared(order);
      await sellMaterials(signal, runStep, { forPurchase: true });
      await openPotionCart(signal, runStep);
    }
    const prepared = cartAlreadyPrepared(order);
    const totalCost = order.reduce((sum, potion) => sum + potion.price * potion.quantity, 0);
    const coins = shopCoins();
    if (coins === null) throw new Error('อ่านยอดเหรียญหลังเข้าร้านไม่ได้');
    if (!Number.isSafeInteger(totalCost) || totalCost > coins) {
      say(`เหรียญไม่พอซื้อยา (${coins}/${totalCost}) · ข้ามการซื้อยาแล้วไปขั้นตอนถัดไป`);
      await dismissSaleWindows(signal);
      return;
    }

    if (!prepared) await fillPotionCart(signal, order);
    await confirmPotionOrder(signal, order, totalCost, runStep);

    await dismissSaleWindows(signal);
    if ((weight() ?? 0) >= sellThresholdRatio()) return `ซื้อยาแล้ว · กระเป๋าถึง ${sellThresholdPercent()}% กรุณาจัดการของ`;
    const low = potions.find(potion => (potionStock(potion) ?? -1) <= potion.threshold);
    if (low) return `ซื้อแล้วแต่${farmPotions[low.index]} ${low.size} ยังไม่เกินเกณฑ์ · หยุดที่ค่าย`;
    say('ซื้อยาแล้ว');
  }

  async function farm(signal, initialDestination, initialShouldSell) {
    const getDestination = () => mapSelect.value || initialDestination;
    const getSpot = () => savedFarmSpot(getDestination());
    const getShouldSell = () => sellToggle.checked;
    const runStep = farmStepRunner(signal);
    let revivedAt = null;
    const revive = async message => {
      await respawn(signal, message, runStep, { retryClick: true });
      revivedAt = performance.now();
    };
    const isBuyingPotions = () => restockMethod === 'buy';
    const counts = farmPotions.map(() => ({ badge: null, text: '' }));
    // A potion the player set to "ข้ามยาชนิดนี้" is ignored, so running out never forces a camp trip.
    const potionSkipped = index => restockEnabled &&
      (isBuyingPotions() ? purchaseSettings : restockSettings)[index]?.size === 'off';
    const potionShortage = () => {
      const empty = farmPotions.filter((_, index) => {
        if (potionSkipped(index)) return false;
        const entry = counts[index];
        const badge = visible(`#sq button[data-a="pot${index + 1}"] [data-f="n"]`);
        if (badge) entry.badge = badge;
        const text = entry.badge?.textContent.trim();
        if (/^\d+(?:,\d{3})*$/.test(text || '')) entry.text = text;
        return entry.text === '0';
      });
      return empty.length ? empty.join('และ') + 'หมด' : '';
    };
    let handledWarning = false;
    let retryRepair = false;
    let salePending = false;
    let opportunisticSale = false;
    let restockedForSale = false;
    let recheckShopOnReturn = false;
    let reopenAutoPanel = false;
    let initialCampRoutineDone = false;
    let nextTravelPotionAt = 0;
    const checkFarmNeeds = () => {
      if (run?.signal === signal && hasCharacterSelectLobby()) throw new ReconnectRequested('หลุดไปหน้าเลือกตัวละคร');
      if (healthRatio({ hudOnly: true }) === 0) throw new CharacterDown('ตัวละครล้ม');
      checkAlive(signal);
      salePending ||= getShouldSell() && ((weight() ?? 0) >= sellThresholdRatio() || Boolean(weightPrompt()));
      const campRoutineOn = campRoutineToggle.checked;
      const shortage = potionShortage();
      if (restockEnabled) {
        const checkBeforeSale = !isBuyingPotions() && salePending && !restockedForSale;
        const settings = isBuyingPotions() ? purchaseSettings : restockSettings;
        const potions = settings.map((potion, index) => ({ ...potion, index })).filter(potion => {
          if (potion.size === 'off') return false;
          const stock = potionStock(potion);
          const buyThreshold = purchaseSettings[potion.index]?.threshold;
          const effectiveThreshold = !isBuyingPotions() && Number.isSafeInteger(buyThreshold)
            ? Math.max(potion.threshold, buyThreshold)
            : potion.threshold;
          return stock !== null && (stock <= effectiveThreshold ||
            (checkBeforeSale && stock < minimumPotionsBeforeSale));
        });
        if (potions.length) throw campRoutineOn ? new CampRoutineRequested() : new RestockRequested(potions, shortage);
      }
      if (shortage) throw new PotionsEmpty(shortage);
      const warning = weaponRepairWarning();
      if (!warning) handledWarning = false;
      if (retryRepair || (warning && !handledWarning)) {
        handledWarning = true;
        if (autoOn()) {
          startedAuto = true;
          const btn = hudAuto();
          if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
            btn.click();
          }
        }
        throw campRoutineOn ? new CampRoutineRequested() : new RepairRequested();
      }
    };
    const healBeforeAuto = (opts) => {
      if (travelHealToggle.checked && performance.now() >= nextTravelPotionAt &&
          (walkingToDestination || !forestCampZone.test(currentZone() || '')) && useTravelPotion(signal, opts)) {
        nextTravelPotionAt = performance.now() + 1000;
      }
    };
    const assistBeforeAuto = () => {
      checkFarmNeeds();
      healBeforeAuto();
    };

    // Service everything at camp in order: repair → restock/brew+buy potions → sell items.
    async function campRoutine(signal, runStep) {
      if (campRoutineToggle.checked || (autoRepairToggle.checked && weaponRepairWarning())) {
        await repairAtCamp(signal, runStep, healBeforeAuto);
      }
      if (restockEnabled) {
        const checkBeforeSale = !isBuyingPotions() && salePending && !restockedForSale;
        const settings = isBuyingPotions() ? purchaseSettings : restockSettings;
        const potions = settings.map((potion, index) => ({ ...potion, index })).filter(potion => {
          if (potion.size === 'off') return false;
          const stock = potionStock(potion);
          const buyThreshold = purchaseSettings[potion.index]?.threshold;
          const effectiveThreshold = !isBuyingPotions() && Number.isSafeInteger(buyThreshold)
            ? Math.max(potion.threshold, buyThreshold)
            : potion.threshold;
          return stock !== null && (stock <= effectiveThreshold ||
            (checkBeforeSale && stock < minimumPotionsBeforeSale));
        });
        if (potions.length) {
          const result = isBuyingPotions()
            ? await buyPotionsAtCamp(signal, { potions }, getShouldSell(), runStep)
            : await restockAtCamp(signal, { potions }, potionShortage, runStep, healBeforeAuto);
          if (result && typeof result === 'object' && result.fallbackPotions) {
            const buyStopped = await buyPotionsAtCamp(signal, { potions: result.fallbackPotions }, getShouldSell(), runStep);
            if (buyStopped) return buyStopped;
          } else if (result) {
            return result;
          }
        }
      }
      await sellMaterials(signal, runStep, { opportunistic: true, onTravelPoll: healBeforeAuto });
      return null;
    }

    // Run the camp routine and settle its bookkeeping; returns { stop } to end the run, or null to carry on.
    async function serviceCamp() {
      try {
        const stopped = await campRoutine(signal, runStep);
        if (stopped) return { stop: stopped };
        salePending = opportunisticSale = restockedForSale = false;
        recheckShopOnReturn = true;
        const stillEmpty = potionShortage();
        if (stillEmpty) return { stop: stillEmpty + 'ในช่องลัด · หยุดที่ค่าย' };
      } catch (routineError) {
        if (!(routineError instanceof CharacterDown) || signal.aborted) throw routineError;
        await revive('กำลังกลับไปทำกิจวัตรที่แคมป์');
      }
      return null;
    }

    async function ensureFarmAuto(arrivalZone, onPoll = assistBeforeAuto) {
      checkFarmNeeds();
      const zone = currentZone();
      const targetMapId = getSpot()?.map || maps.get(getDestination())?.path?.at(-1);
      const actualMap = farmSpotGame('read')?.map;
      const mapMismatch = Boolean(targetMapId && actualMap && actualMap !== targetMapId);
      const reachedDestination = !mapMismatch && (
        atDestination(getDestination(), { zone: arrivalZone }) ||
        Boolean(targetMapId && actualMap === targetMapId) ||
        Boolean(zone && !forestCampZone.test(zone) && mapMatches(learnedFarmAreas.get(zone), getDestination()))
      );
      if (!reachedDestination) return false;

      await dismissFarmMap(signal);
      if (autoOn() || reopenAutoPanel) {
        closeWindow(signal, 'auto');
        await waitFor(signal, () => !autoWindow(), 2500, 'ปิดหน้าต่าง Auto Farm ไม่สำเร็จ');
      }
      if (getSpot() && autoOn()) {
        press(signal, hudAuto(), 'หยุด AUTO เพื่อกลับจุดฟาร์มไม่ได้');
        await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO ก่อนเดินเข้าจุด', 150, false, onPoll);
      }
      if (!autoOn()) {
        reopenAutoPanel = autoRestartToggle.checked;
        if (getSpot()) await walkToSavedFarmSpot(signal, getSpot(), onPoll);
        say('ถึง ' + getDestination() + ' แล้ว · กำลังเปิด AUTO');
        await startFarming(signal, onPoll, getSpot());
        say('กำลังฟาร์มที่ ' + getDestination() + (getSpot() ? ' · จุดที่บันทึก' : ''));
      }
      reopenAutoPanel = false;
      return true;
    }

    while (!signal.aborted) {
      try {
        checkFarmNeeds();
        await runStep(() => waitFor(signal, () => hudAuto() && weight() !== null &&
          Boolean(currentZone() || farmSpotGame('read')?.map), 5000,
          'กรุณาเข้าเล่นด้วยตัวละครและใช้หน้าจอเกมแบบเดิม'));
        checkFarmNeeds();
        // Only trigger an initial camp routine before farming if already at camp.
        if (campRoutineToggle.checked && !initialCampRoutineDone) {
          initialCampRoutineDone = true;
          if (forestCampZone.test(currentZone() || '')) {
            salePending = opportunisticSale = true;
          }
        }
        // Sell on every camp visit (restock, repair, or revive) when the character is already at camp.
        if (sellEveryCampToggle.checked && !salePending && forestCampZone.test(currentZone() || '')) {
          salePending = opportunisticSale = true;
        }
        if (salePending || (weight() ?? 0) >= sellThresholdRatio() || weightPrompt()) {
          if (!getShouldSell() && !opportunisticSale) throw new Error(`กระเป๋าถึง ${sellThresholdPercent()}% ระบบรอให้คุณจัดการของ`);
          if (campRoutineToggle.checked) {
            initialCampRoutineDone = true;
            const routineResult = await serviceCamp();
            if (routineResult?.stop) return routineResult.stop;
          } else {
            await sellMaterials(signal, runStep, {
              warpBeforeSale: !opportunisticSale, opportunistic: opportunisticSale, onTravelPoll: healBeforeAuto
            });
            salePending = restockedForSale = opportunisticSale = false;
            recheckShopOnReturn = true;
          }
        } else {
          closeShopWindows(signal);
        }
        if (repairAll()) await runStep(() => dismissRepairWindow(signal));
        const warpPlan = farmWarpToggle.checked ? { revivedAt, sent: false } : null;
        await runStep(() => travel(signal, getDestination(), assistBeforeAuto, warpPlan, getSpot()));
        revivedAt = null;
        checkFarmNeeds();
        if (repairAll()) await runStep(() => dismissRepairWindow(signal));
        const arrivalZone = currentZone();
        // Loading a new area can reopen the game map even after AUTO is on.
        const closeArrivalMap = watchFarmMap(signal, 10000);
        closeArrivalMap();
        if (!await runStep(() => ensureFarmAuto(arrivalZone, () => {
          assistBeforeAuto();
          closeArrivalMap();
        }))) continue;
        closeArrivalMap();
        if (recheckShopOnReturn) {
          recheckShopOnReturn = false;
          if (shopWindowKeys.some(gameWindow)) await dismissSaleWindows(signal);
        }
        say('กำลังฟาร์มที่ ' + getDestination() + (getSpot() ? ' · จุดที่บันทึก' : ''));
        const recordLoot = event => recordFarmLoot(event, signal, getDestination());
        document.addEventListener('nightcamp-helper:farm-loot', recordLoot);
        document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-loot-listen', { detail: true }));
        try {
          await farmUntilHeavy(
            signal,
            checkFarmNeeds,
            ensureFarmAuto,
            healBeforeAuto,
            closeArrivalMap,
            getDestination,
            getSpot,
            assistBeforeAuto
          );
        } finally {
          document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-loot-listen', { detail: false }));
          document.removeEventListener('nightcamp-helper:farm-loot', recordLoot);
        }
      } catch (error) {
        if (signal.aborted) throw error;
        if (error instanceof ReconnectRequested) {
          await reconnectFromCharacterSelect(signal);
          continue;
        }
        if (error instanceof CampRoutineRequested) {
          const result = await serviceCamp();
          if (result?.stop) return result.stop;
          continue;
        }
        if (error instanceof RestockRequested) {
          try {
            const result = isBuyingPotions()
              ? await buyPotionsAtCamp(signal, error, getShouldSell(), runStep)
              : await restockAtCamp(signal, error, potionShortage, runStep, healBeforeAuto);
            const fellBackToBuy = Boolean(result && typeof result === 'object' && result.fallbackPotions);
            const stopped = fellBackToBuy
              ? await buyPotionsAtCamp(signal, { potions: result.fallbackPotions }, getShouldSell(), runStep)
              : result;
            if (stopped) return stopped;
            if (isBuyingPotions() || fellBackToBuy) {
              salePending = restockedForSale = false;
              recheckShopOnReturn = true;
              const stillEmpty = potionShortage();
              if (stillEmpty) return stillEmpty + 'ในช่องลัด · หยุดที่ค่าย';
            } else {
              restockedForSale = salePending;
            }
          } catch (restockError) {
            if (!(restockError instanceof CharacterDown) || signal.aborted) throw restockError;
            await revive('กำลังกลับค่ายเพื่อเติมยา');
          }
          continue;
        }
        if (error instanceof PotionsEmpty) return escapeToCamp(signal, error.message, revive);
        if (error instanceof RepairRequested) {
          retryRepair = false;
          try {
            await repairAtCamp(signal, runStep, healBeforeAuto);
          } catch (repairError) {
            if (!(repairError instanceof CharacterDown) || signal.aborted) throw repairError;
            await revive('กำลังกลับไปซ่อมก่อนฟาร์มต่อ');
            retryRepair = true;
          }
          continue;
        }
        if (!(error instanceof CharacterDown)) throw error;
        // Revive at camp, then run the full camp routine before heading back out, when enabled.
        await revive(campRoutineToggle.checked ? 'กำลังทำกิจวัตรที่แคมป์' : 'กำลังกลับไปฟาร์มที่ ' + getDestination());
        if (campRoutineToggle.checked) {
          const result = await serviceCamp();
          if (result?.stop) return result.stop;
        }
      }
    }
    return 'หยุดแล้ว';
  }

  async function farmUntilHeavy(
    signal,
    checkFarmNeeds,
    ensureFarmAuto,
    healBeforeAuto,
    closeArrivalMap,
    getDestination,
    getSpot,
    assistBeforeAuto
  ) {
    let lastFarmZone = currentZone();
    let resumeAt;
    let lastRetryAt = -Infinity;
    while (!signal.aborted) {
      await new Promise(resolve => setTimeout(resolve, 200));
      if (signal.aborted) return;
      dismissFarmReport(signal);
      checkFarmNeeds();
      closeArrivalMap();
      if (mapWindow() && !autoOn()) closeFarmMap(signal);
      if ((weight() ?? 0) >= sellThresholdRatio() || weightPrompt()) {
        if (autoOn()) press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
        startedAuto = false;
        return;
      }
      // The HUD zone may change while AUTO stays within the selected map.
      if (autoOn()) {
        lastFarmZone = currentZone() || lastFarmZone;
        resumeAt = undefined;
        healBeforeAuto({ allowDuringAuto: true });
        continue;
      }

      const now = performance.now();
      if (resumeAt === undefined) {
        resumeAt = Math.max(now + 600, lastRetryAt + 2000);
        say('เกมหยุด AUTO · กำลังวาร์ป/กู้การทำงาน');
      }
      healBeforeAuto();
      const zone = currentZone();
      // The defeat screen can appear after the HUD has already reached zero HP.
      if (now < resumeAt || !hudAuto() || !zone || weight() === null || healthRatio({ hudOnly: true }) === 0) continue;

      dismissFarmReport(signal);
      lastRetryAt = now;
      resumeAt = now + 2000;
      try {
        const ensured = await ensureFarmAuto(lastFarmZone);
        if (!ensured && atDestination(getDestination(), { zone: lastFarmZone })) {
          await startFarming(signal, assistBeforeAuto, getSpot());
          say('กำลังฟาร์มที่ ' + getDestination() + (getSpot() ? ' · จุดที่บันทึก' : ''));
        } else if (!ensured) {
          return;
        }
      } catch (error) {
        if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
        say('เกมหยุด AUTO · ' + error.message + ' · กำลังรอลองใหม่');
      }
    }
  }

  const questTracker = () => visible('#sq [data-f="wk"]');
  const storySceneWindow = () => visible('#sq [data-sq="story"]');
  const questRewardWindow = () => visible('#sq [data-sq="questdone"]');
  const questRewardButton = () => {
    const panel = questRewardWindow();
    return panel && gameButton(/^Claim Reward$/i, panel);
  };
  const questInterruption = () => storySceneWindow() || questRewardButton();
  const questEvent = () => questInterruption() || storyStep();
  const nativeStoryAuto = () => autoOn() &&
    /^Quest AUTO\b/i.test(visible('#sq [data-f="afs"]')?.innerText.trim() || '');
  const statusWindow = () => visible('#sq [data-sq="status"]');
  const statObjective = /\b(?:spend|allocate|assign)\s+(?:\d+\s+)?(?:stat|attribute)\s+points?\b|(?:แจก|ลง|ใช้|อัป|อัพ)\s*(?:\d+\s*)?(?:แต้มสเตตัส|แต้มค่าสถานะ|สเตตัส)/i;
  const campWarpObjective = /^(?:Step\s*\d+\s*:\s*)?Warp\s+(?:back\s+)?to\s+(?:Forest\s+)?Camp\b|วาร์ปกลับค่าย/i;

  function storyStep() {
    const tracker = questTracker();
    const row = tracker && visible('div[data-a="w-step"]', tracker);
    if (!row) return null;
    const badge = visible('span[data-a="w-step"]', row);
    const [heading, ...body] = row.innerText.trim().split('\n');
    const action = badge?.innerText.trim() || '';
    const name = heading.startsWith(action) ? heading.slice(action.length).trim() : heading.trim();
    const objective = body.join(' ').trim();
    return { button: badge || row, name, objective, key: `${name}\n${objective}` };
  }

  async function advanceStoryScene(signal) {
    const scenePage = panel => {
      const count = panel.querySelector('[data-f="count"]')?.textContent.trim();
      const title = panel.querySelector('[data-f="title"]')?.textContent.trim();
      return count ? `${title}\n${count}` : panel.innerText.trim();
    };
    const ready = await waitFor(signal, () => {
      const panel = storySceneWindow();
      if (!panel) return true;
      const next = visible('button[data-c="next"]:enabled', panel);
      return next && /^(Next|Continue)$/i.test(next.innerText.trim()) && { panel, next };
    }, 4000, 'ฉากเนื้อเรื่องรอปุ่ม Next หรือ Continue', 100);
    if (ready === true) return;
    const page = scenePage(ready.panel);
    const title = ready.panel.querySelector('[data-f="title"]')?.textContent.trim();
    say('กำลังผ่านฉากเนื้อเรื่อง' + (title ? ' · ' + title : ''));
    press(signal, ready.next, 'กดไปหน้าถัดไปของฉากไม่ได้');
    await waitFor(signal, () => {
      const panel = storySceneWindow();
      return !panel || scenePage(panel) !== page;
    }, 4500, 'ฉากเนื้อเรื่องยังไม่เปลี่ยนหน้า' + (title ? ' · ' + title : ''), 100);
  }

  function readQuestStats() {
    const panel = statusWindow();
    if (!panel) return null;
    const fields = ['[data-f="left"]', '[data-k="str"] .v', '[data-k="agi"] .v'];
    const values = fields.map(selector => visible(selector, panel)?.textContent.trim());
    if (!values.every(value => /^\d+$/.test(value || ''))) return null;
    const [left, str, agi] = values.map(Number);
    return { left, str, agi };
  }

  async function assignQuestStats(signal, step) {
    if (autoOn()) {
      press(signal, hudAuto(), 'หยุด Quest AUTO ก่อนแจกแต้มไม่ได้');
      await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด Quest AUTO');
    }
    say(step.name + ' · กำลังรีเซ็ตและแจกแต้ม STR ก่อน AGI');

    if (!statusWindow()) press(signal, visible('#sq [data-a="C"]'), 'ไม่พบปุ่ม Status (C)');
    const panel = await waitFor(signal, statusWindow, 2500, 'เปิด Status ไม่สำเร็จ');
    if (!visible('button[data-tab="stats"]', panel)) {
      press(signal, visible('button[data-sqb="fold"]', panel), 'ขยายหน้าต่าง Status ไม่ได้');
    }
    if (!readQuestStats()) {
      press(signal, visible('button[data-tab="stats"]', panel), 'เปิดแท็บ Stat ไม่ได้');
    }
    const beforeReset = await waitFor(signal, readQuestStats, 2500, 'อ่าน STR, AGI หรือ Points Left ไม่ได้');
    if (storyStep()?.key !== step.key) return;

    const reset = gameButton(/^Reset Stats$/i, statusWindow());
    press(signal, reset, 'ไม่พบปุ่ม Reset Stats ที่ใช้งานได้');
    let stats = await waitFor(signal, () => {
      const current = readQuestStats();
      return current && (current.left > beforeReset.left || current.str < beforeReset.str ||
        current.agi < beforeReset.agi) && current;
    }, 8000, 'ยังยืนยันการรีเซ็ตไม่ได้ · ตรวจหน้า Status', 100);
    let spent = false;
    for (const stat of ['str', 'agi']) {
      while (stats.left > 0) {
        const currentPanel = statusWindow();
        const plus = currentPanel && visible(`button[data-plus="${stat}"]`, currentPanel);
        if (!plus) throw new Error('ไม่พบปุ่มเพิ่ม ' + stat.toUpperCase());
        if (plus.disabled || plus.getAttribute('aria-disabled') === 'true') break;
        press(signal, plus, 'เพิ่ม ' + stat.toUpperCase() + ' ไม่ได้');
        stats = await waitFor(signal, () => {
          const next = readQuestStats();
          return next && next[stat] === stats[stat] + 1 && next.left < stats.left && next;
        }, 2500, 'เกมยังไม่ยืนยันการเพิ่ม ' + stat.toUpperCase(), 75);
        spent = true;
      }
    }
    if (!spent) throw new Error('แต้มยังไม่พอเพิ่ม STR หรือ AGI');
    closeWindow(signal, 'status');
    say('ลง STR ' + stats.str + ' · AGI ' + stats.agi + ' · เหลือ ' + stats.left + ' แต้ม');
  }

  async function followStoryQuests(signal) {
    while (!signal.aborted) {
      try {
        return await runStoryQuestSteps(signal);
      } catch (error) {
        if (signal.aborted) throw error;
        if (error instanceof ReconnectRequested) {
          await reconnectFromCharacterSelect(signal);
          continue;
        }
        if (!(error instanceof CharacterDown)) throw error;
        await respawn(signal, 'กำลังกลับไปทำเควสเดิม');
      }
    }
    return 'หยุดแล้ว';
  }

  async function runStoryQuestSteps(signal) {
    if (nativeStoryAuto()) startedAuto = true;
    while (storySceneWindow()) await advanceStoryScene(signal);
    const tracker = await waitFor(signal, questTracker, 3500, 'ไม่พบเมนู Quests ในเกม');
    if (!visible('[data-f="work"]', tracker)) {
      press(signal, visible('[data-a="w-fold"]', tracker), 'เปิดตัวติดตาม Quests ไม่ได้');
    }
    const toggle = visible('span[data-a="w-back"]', tracker);
    if (/^Go on$/i.test(toggle?.innerText.trim() || '')) press(signal, toggle, 'เปิดเควสเนื้อเรื่องไม่ได้');

    let lastWalk;
    let step = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงขั้นตอนเควสเนื้อเรื่อง');
    while (!signal.aborted) {
      if (nativeStoryAuto()) startedAuto = true;
      if (storySceneWindow()) {
        await advanceStoryScene(signal);
        step = await waitFor(signal, questEvent, 4000, 'จบฉากแล้ว · เกมยังไม่แสดงเควสถัดไป');
        continue;
      }
      const reward = questRewardButton();
      if (reward) {
        const rewardText = questRewardWindow()?.innerText;
        press(signal, reward, 'กดรับรางวัลเควสไม่ได้');
        await waitFor(signal, () => !questRewardButton() || questRewardWindow()?.innerText !== rewardText,
          3000, 'เกมยังไม่ยืนยันการรับรางวัลเควส');
        step = await waitFor(signal, questEvent, 4000,
          'รับรางวัลแล้ว · เกมยังไม่แสดงเควสถัดไป');
        continue;
      }
      if (!step.key) {
        step = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงเควสถัดไป');
        continue;
      }

      const isStatStep = statObjective.test(step.objective);
      const isCampWarp = campWarpObjective.test(step.objective);
      if (isStatStep || isCampWarp) {
        if (isStatStep) await assignQuestStats(signal, step);
        else {
          say(step.name + ' · วาร์ป Forest Camp 20 เหรียญ');
          await warpToForestCamp(signal, { stillRequested: () => storyStep()?.key === step.key });
        }
        step = await waitFor(signal, () => {
          const next = storyStep();
          return questInterruption() || (next && next.key !== step.key && next);
        }, 6500, 'เกมยังแสดงขั้นตอนเดิม · ' + step.name + ' · ' + step.objective);
        continue;
      }

      if (!autoOn() || !startedAuto) {
        if (lastWalk === step.key) {
          return 'Quest AUTO รอที่ ' + step.name + (step.objective ? ' · ' + step.objective : '');
        }
        if (autoOn()) {
          press(signal, hudAuto(), 'หยุด AUTO รอบเดิมไม่ได้');
          await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO รอบเดิม');
        }
        say('กำลังเริ่มเควส ' + step.name);
        const current = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงขั้นตอนเควสถัดไป');
        if (current.key !== step.key) {
          step = current;
          continue;
        }
        press(signal, current.button, 'กดเดินเควสไม่ได้');
        lastWalk = step.key;
        startedAuto = true;
        await waitFor(signal, () => autoOn() || questInterruption() || (storyStep()?.key || step.key) !== step.key,
          4500, 'เกมยังไม่เริ่ม Quest AUTO · ' + step.name);
      } else {
        startedAuto = true;
      }

      say(step.name + (step.objective ? ' · ' + step.objective : ''));
      let autoStoppedAt;
      const result = await waitFor(signal, () => {
        if (questInterruption()) return true;
        const next = storyStep();
        if (next && next.key !== step.key) return next;
        if (autoOn()) {
          autoStoppedAt = undefined;
          return false;
        }
        // AUTO can turn off before the death screen appears.
        autoStoppedAt ??= performance.now();
        return performance.now() - autoStoppedAt >= 1200;
      }, 180000, 'เควสยังไม่เปลี่ยน · ' + step.name + (step.objective ? ' · ' + step.objective : ''), 400);
      if (result !== true) step = result;
    }
    return 'หยุดแล้ว';
  }

  function mapArea(map) {
    return map?.querySelector('[data-f="where"]')?.textContent
      .replace(/^Currently at\s*/i, '').trim();
  }

  function miningMapEntry(name) {
    const known = {
      'Firefly Farm': { region: 'woods', path: ['homefarm'] },
      'Fieldside Quarry F1': { region: 'woods', path: ['homefarm', 'quarry1'] },
      'Red Rock Cliffs': { region: 'south', path: ['canyon'] },
      'Sleeping Volcano': { region: 'south', path: ['volcano'] }
    };
    const id = nightCampMiningMapIds.get(name);
    return known[name] || maps.get(name) || [...maps.values()].find(entry =>
      (id && entry.path?.at(-1) === id) || mapMatches(entry.name, name));
  }

  function mapMatches(actual, requested) {
    const base = name => name?.split(' · ', 1)[0].trim().toLowerCase();
    return Boolean(actual) && base(actual) === base(requested);
  }

  async function miningStatus(signal) {
    const life = await openWindow(signal, 'H', lifeWindow);
    try {
      const tab = await waitFor(signal, () => gameButton(/^Mining\s+Lv\s+\d+/i, life),
        2000, 'อ่าน Mining Lv ไม่ได้ กรุณาใช้ภาษา English ในเกม');
      const level = Number(tab.innerText.match(/Lv\s+(\d+)/i)?.[1]);
      press(signal, tab, 'เปิดแท็บ Mining ไม่ได้');
      const pickaxe = await waitFor(signal, () =>
        life.innerText.match(/\b(Iron|Steel|Moonsilver|Meteor)\s+Pickaxe\b/i)?.[1],
      2200, 'อ่านพลั่วที่ใส่อยู่ไม่ได้ กรุณาตรวจที่ Life Skill → Mining');
      const tier = nightCampPickaxes.findIndex(name => name.toLowerCase() === pickaxe.toLowerCase());
      return { level, tier };
    } finally {
      await dismissLifeSkill(signal);
    }
  }

  async function dismissLifeSkill(signal) {
    for (const attempt of [1, 2, 3]) {
      const life = lifeWindow();
      if (life) {
        const close = visible('[data-sqb="close"]', life);
        if (close) close.click();
      }
      if (signal.aborted) return;
      // The game can redraw the window after the Mining tab refreshes.
      await new Promise(resolve => setTimeout(resolve, 160));
      if (!lifeWindow()) {
        await new Promise(resolve => setTimeout(resolve, 170));
        if (!lifeWindow() || signal.aborted) return;
      }
      if (attempt === 2 && !signal.aborted && lifeWindow()) {
        const canvas = visible('canvas#view');
        if (canvas) await nightCampMining.holdKeys(canvas, ['h'], 55, signal);
      }
    }
    if (lifeWindow()) throw new Error('หน้าต่าง Life Skill ยังเปิดอยู่ · หยุดก่อนเริ่มเดิน');
  }

  function healthRatio({ hudOnly = false } = {}) {
    const hp = visible('#sq [data-f="hpt"]');
    if (hudOnly && !hp) return null;
    const candidates = hp ? [hp] : document.querySelectorAll('#sq [data-f]');
    for (const element of candidates) {
      if (!hp && element.children.length) continue;
      const match = element.textContent.trim().match(/^(\d[\d,]*)\s*\/\s*(\d[\d,]*)$/);
      if (!match) continue;
      if (!hp) {
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.top < 0 || rect.top > 95 || rect.left > 340) continue;
      }
      const max = Number(match[2].replaceAll(',', ''));
      if (max > 0) return Number(match[1].replaceAll(',', '')) / max;
    }
    return null;
  }

  function channelNumber(text) {
    const match = text?.match(/\bCH\s*(\d+)\b/i);
    return match ? Number(match[1]) : null;
  }

  const currentChannel = () => channelNumber(visible('#sq [data-f="ch"]')?.textContent);

  async function nextMiningChannel(signal, visited) {
    const current = currentChannel();
    if (!current) throw new Error('อ่านแชนแนลปัจจุบันไม่ได้');
    visited.add(current);
    const openedHere = !channelWindow();
    try {
      if (openedHere) {
        press(signal, visible('#sq [data-a="ch"]'), 'ไม่พบปุ่มแชนแนลในเกม');
      }
      const channelPanel = await waitFor(signal, channelWindow, 3000, 'เปิดหน้าต่างแชนแนลไม่ได้');
      const choices = await waitFor(signal, () => {
        const rows = [...channelPanel.querySelectorAll('[data-f="grid"] [data-chn]')]
          .filter(tile => tile.getClientRects().length)
          .map(tile => {
            const count = tile.innerText.match(/(\d+)\s*\/\s*(\d+)/);
            return count && { tile, id: Number(tile.dataset.chn), players: Number(count[1]), capacity: Number(count[2]) };
          }).filter(Boolean);
        return rows.length ? rows : null;
      }, 4000, 'เกมยังไม่แสดงจำนวนผู้เล่นของแต่ละแชนแนล');
      const choice = choices.filter(row => row.id > 0 && !visited.has(row.id) && row.players < row.capacity)
        .sort((a, b) => a.players - b.players || a.id - b.id)[0];
      if (!choice) return false;
      press(signal, choice.tile, 'เลือกแชนแนลไม่ได้');
      const switchButton = await waitFor(signal, () => {
        const destination = visible('[data-f="to"]', channelPanel)?.textContent;
        if (channelNumber(destination) !== choice.id || currentChannel() !== current) return null;
        const button = visible('button[data-a="go"]', channelPanel);
        return button && !button.disabled && button;
      }, 2200, 'เกมไม่ยืนยันแชนแนลปลายทาง CH ' + choice.id, 100);
      say('ไม่เจอแร่ · กำลังย้าย CH ' + current + ' → CH ' + choice.id);
      press(signal, switchButton, 'กดสลับแชนแนลไม่ได้');
      await waitFor(signal, () => currentChannel() === choice.id && hudAuto() && weight() !== null,
        16000, 'ยังยืนยันการเข้า CH ' + choice.id + ' ไม่ได้', 200);
      say('เข้า CH ' + choice.id + ' แล้ว · ค้นหาสายแร่ต่อ');
      return true;
    } finally {
      const remaining = channelWindow();
      if (openedHere && remaining) {
        visible('[data-sqb="close"]', remaining)?.click();
      }
    }
  }

  async function miningTravel(signal, destination, useWarp) {
    if (destination === 'here' || mapMatches(currentZone(), destination)) return;
    const yard = destination === 'Little Stone Yard';
    const name = yard ? 'Firefly Farm' : destination;
    const entry = miningMapEntry(name);
    if (!entry) throw new Error('ไม่พบ ' + name + ' ในเกม · ลองเลือกแผนที่ที่อยู่ตอนนี้');
    let map = await openWindow(signal, 'M', mapWindow);
    const origin = mapArea(map);
    if (mapMatches(origin, name) && !yard) {
      closeWindow(signal, 'map');
      return;
    }
    if (!mapMatches(origin, name) && useWarp) {
      const id = await selectMap(signal, map, name, entry);
      const warp = findWarpButton(map, id);
      if (warp && !warp.disabled) {
        const zone = currentZone();
        const requestedAt = performance.now();
        say('กำลังวาร์ปไป ' + name + ' · ' + warp.innerText.trim());
        press(signal, warp, 'กดวาร์ปไม่ได้');
        await waitFor(signal, () => currentZone() !== zone || mapMatches(mapArea(map), name) ||
          performance.now() - requestedAt >= 4500, 6000, 'เกมยังไม่ตอบสนองหลังสั่งวาร์ป', 150);
        map = await openWindow(signal, 'M', mapWindow);
        if (!mapMatches(mapArea(map), name) && !mapMatches(currentZone(), name)) {
          throw new Error('วาร์ปแล้วแต่ยังไม่ถึง ' + name);
        }
        if (!yard) {
          closeWindow(signal, 'map');
          return;
        }
      }
    }
    const walkName = yard ? 'Fieldside Quarry F1' : name;
    const route = await selectMap(signal, map, walkName, miningMapEntry(walkName));
    say('กำลังเดินไป ' + destination);
    await beginMapWalk(signal, map, route);
    walkingToDestination = true;
    closeWindow(signal, 'map');
    const beforeWalk = currentZone();
    if (yard) {
      await waitFor(signal, () => currentZone() === destination, 150000,
        'ยังเดินไม่ถึง Little Stone Yard', 55);
      const canvas = visible('canvas#view');
      if (!canvas) throw new Error('ไม่พบภาพเกมสำหรับหยุดเดิน');
      await nightCampMining.holdKeys(canvas, ['a'], 85, signal);
      walkingToDestination = false;
      return;
    }
    const deadline = performance.now() + 160000;
    let leftOrigin = false;
    while (performance.now() < deadline) {
      await waitFor(signal, () => {
        const zone = currentZone();
        if (zone && zone !== beforeWalk) leftOrigin = true;
        return mapMatches(zone, name) || (leftOrigin && /^Entrance$/i.test(zone || ''));
      },
      Math.max(100, deadline - performance.now()), 'เดินไม่ถึง ' + name, 240);
      if (mapMatches(currentZone(), name)) {
        walkingToDestination = false;
        return;
      }
      map = await openWindow(signal, 'M', mapWindow);
      const area = mapArea(map);
      closeWindow(signal, 'map');
      if (mapMatches(area, name)) {
        walkingToDestination = false;
        return;
      }
      await waitFor(signal, () => !/^Entrance$/i.test(currentZone() || ''), 22000,
        'เกมหยุดที่ทางเข้า ' + area, 390);
    }
    throw new Error('เดินไม่ถึง ' + name);
  }

  async function mine(signal, shouldSell) {
    while (!signal.aborted) {
      try {
        return await runMineSession(signal, shouldSell);
      } catch (error) {
        if (signal.aborted) throw error;
        if (error instanceof ReconnectRequested) {
          await reconnectFromCharacterSelect(signal);
          continue;
        }
        throw error;
      }
    }
    return 'หยุดแล้ว';
  }

  async function runMineSession(signal, shouldSell) {
    checkAlive(signal);
    const initialWeight = weight();
    if (initialWeight === null || !hudAuto()) throw new Error('กรุณาเข้าเล่นด้วยตัวละครก่อน');
    if (autoOn()) throw new Error('ปิด AUTO ของเกมก่อนเริ่มขุดแร่');
    if (initialWeight >= 0.9 || weightPrompt()) {
      if (!shouldSell) return 'กระเป๋าถึง 90% · เก็บวัสดุไว้แล้ว';
      await sellMaterials(signal);
      if (mineMapSelect.value === 'here') {
        return 'ขายวัสดุแล้ว · เลือกจุดขุดจากเมนูเพื่อเดินทางกลับ';
      }
    }
    const destination = mineMapSelect.value;
    const { level, tier } = await miningStatus(signal);
    const floorLevel = nightCampMiningFloors.get(destination) || 0;
    if (floorLevel > level) return destination + ' ต้องมี Mining Lv ' + floorLevel + ' · ตอนนี้ Lv ' + level;
    const selected = oreSelect.value;
    const names = selected === 'all' ? [...ores.keys()] : [selected];
    const byLevel = names.filter(name => ores.get(name).level <= level &&
      (destination === 'here' || ores.get(name).maps.includes(destination)));
    if (!byLevel.length) {
      if (selected !== 'all') return selected + ' ต้องมี Mining Lv ' + ores.get(selected).level + ' · ตอนนี้ Lv ' + level;
      return 'Mining Lv ' + level + ' ยังขุดแร่ในจุดที่เลือกไม่ได้';
    }
    const eligible = byLevel.filter(name => nightCampPickaxes.indexOf(ores.get(name).pickaxe) <= tier);
    if (!eligible.length) {
      if (selected !== 'all') return selected + ' ต้องใช้พลั่ว ' + ores.get(selected).pickaxe + ' ขึ้นไป';
      return 'พลั่วปัจจุบันยังขุดแร่ในจุดที่เลือกไม่ได้';
    }
    const types = eligible.filter(name => builtinOres.has(name) || oreSamples[name]);
    if (!types.length) return 'เลือกชนิดแร่แล้วกด “จำรูปสายแร่” เพื่อสอนโปรแกรมครั้งแรก';
    const unrecorded = eligible.length - types.length;
    if (destination !== 'here' && destination !== 'Little Stone Yard' && !miningMapEntry(destination)) {
      await loadMaps(signal);
    }
    const visitedChannels = new Set();
    let travelNeeded = true;
    while (!signal.aborted) {
      if (destination !== 'Little Stone Yard' && destination !== 'here' && (healthRatio() ?? 1) < 0.55) {
        return 'HP ต่ำกว่า 55% · หยุดก่อนเข้าเหมือง';
      }
      if (travelNeeded) {
        await miningTravel(signal, destination, warpToggle.checked);
        travelNeeded = false;
      }
      const zone = currentZone() || destination;
      if (destination !== 'here' && !mapMatches(zone, destination)) {
        travelNeeded = true;
        continue;
      }
      showKnownSpots(zone);
      say('กำลังค้นหาสายแร่ · ' + types.join(', ') +
        (unrecorded ? ` (ข้ามอีก ${unrecorded} ชนิดที่ยังไม่จำรูป)` : ''));
      let statusAt = 0;
      const result = await nightCampMining.mineLoop({
        signal, types, samples: oreSamples, zone, say: message => {
          if (performance.now() - statusAt < 650) return;
          statusAt = performance.now();
          say(message);
        },
        stopWhen: () => {
          if (returnToCamp()) return 'defeated';
          if (destination !== 'Little Stone Yard' && (healthRatio() ?? 1) < 0.4) return 'lowHp';
          if ((weight() ?? 0) >= 0.9 || weightPrompt()) return 'full';
          return null;
        }
      });
      showKnownSpots(zone);
      if (result === 'defeated') return 'ตัวละครล้มระหว่างขุดแร่ · หยุดแล้ว';
      if (result === 'lowHp') return 'HP ต่ำกว่า 40% · หยุดก่อนตัวละครล้ม';
      if (result === 'noOre') {
        if (hopToggle.checked && await nextMiningChannel(signal, visitedChannels)) continue;
        return hopToggle.checked
          ? 'ไม่พบสายแร่ครบทุกแชนแนลที่ว่างใน ' + zone
          : 'ไม่พบสายแร่ใน ' + zone;
      }
      if (result === 'full') {
        if (!shouldSell) return 'กระเป๋าถึง 90% · เก็บวัสดุไว้แล้ว';
        await sellMaterials(signal);
        if (destination === 'here') return 'ขายวัสดุแล้ว · เลือกจุดขุดจากเมนูเพื่อเดินทางกลับ';
        visitedChannels.clear();
        travelNeeded = true;
      }
    }
    return 'หยุดแล้ว';
  }

  recordButton.addEventListener('click', async () => {
    if (run || recording || scanning) return;
    const target = oreSelect.value;
    if (target === 'all') return;
    recording = new AbortController();
    recordButton.textContent = 'คลิกขุด ' + target + ' ในเกม…';
    startButton.disabled = true;
    try {
      const sample = await nightCampMining.recordOreSample(recording.signal, say);
      oreSamples[target] = sample;
      saveSettings();
      recordButton.textContent = 'บันทึกรูปสายแร่ใหม่';
      say('จำรูป ' + target + ' แล้ว · กดเริ่มเพื่อขุด');
    } catch (error) {
      recordButton.textContent = oreSamples[target] ? 'บันทึกรูปสายแร่ใหม่' : 'จำรูปสายแร่';
      say(error.message);
    } finally {
      recording = null;
      startButton.disabled = false;
    }
  });

  function setBusy(busy) {
    for (const control of [modeSelect, profileSelect, mapSelect, mapPicker, mapSearch, mapSort,
      saveFarmSpotButton, clearFarmSpotButton, hideFarmMapButton, restoreFarmMapsButton,
      farmWarpToggle, sellToggle, sellThresholdSelect, sellEveryCampToggle, ...sellGearInputs, keepTopLuckToggle, storeGearToggle,
      watchdogToggle, watchdogMinSelect, stopOnDeathToggle, maxDeathsInput, autoRepairToggle, repairThresholdSelect, campRoutineToggle,
      travelHealToggle, autoRestartToggle, restockToggle, restockEdit, loadButton, oreSelect,
      mineMapSelect, warpToggle, hopToggle, miningMaterials, recordButton, clearSpotsButton]) {
      control.disabled = busy;
    }
    goShopButton.disabled = false;
    if (busy) setMapMenu(false);
    startButton.textContent = busy ? 'หยุด' : 'เริ่ม';
    startButton.classList.toggle('running', busy);
    updateBotBadge(busy);
    title.textContent = busy ? 'Night Camp · ทำงาน' : 'Night Camp Helper';
  }

  goShopButton.addEventListener('click', async () => {
    if (scanning || recording) return;
    if (activeCampTripController) {
      activeCampTripController.abort();
      activeCampTripController = null;
    }
    const trip = new AbortController();
    activeCampTripController = trip;
    shopTripPending = true;
    goShopButton.disabled = false;

    const pauseMainBotForCampTrip = async () => {
      if (!run) return;
      const mode = modeSelect.value;
      const spot = mode === 'farm' ? savedFarmSpot(mapSelect.value) : null;
      run.abort();
      if (runDone) {
        try { await runDone; } catch {}
      }
      if (mode === 'farm') {
        autoHandoff?.abort();
        const handoff = new AbortController();
        autoHandoff = handoff;
        void keepMonsterAutoAfterStop(spot, handoff.signal)
          .finally(() => { if (autoHandoff === handoff) autoHandoff = null; });
      }
    };

    const abortTrip = () => trip.abort();
    const waitForTrip = (read, timeout, message, interval = 100) => waitFor(trip.signal, read, timeout, message, interval);
    window.addEventListener('pagehide', abortTrip, { once: true });
    let lastStage = 'กำลังกลับแคมป์';
    const setStage = stage => {
      lastStage = stage;
      say(stage);
    };
    try {
      await pauseMainBotForCampTrip();
      if (trip.signal.aborted) return;
      setStage('กำลังตรวจสถานะตัวละคร');
      if (returnToCamp()) {
        setStage('ตัวละครล้ม · กำลังฟื้นตัวกลับแคมป์');
        await respawn(trip.signal, 'ฟื้นแล้ว · กำลังตรวจสถานที่ในแคมป์');
      } else {
        await waitForTrip(() => hudAuto() && Boolean(currentZone() || farmSpotGame('read')?.map), 5000,
          'กรุณาเข้าเล่นด้วยตัวละครก่อน');
      }
      if (autoOn()) {
        setStage('กำลังหยุด AUTO ก่อนกลับแคมป์');
        press(trip.signal, hudAuto(), 'หยุด AUTO ไม่ได้');
        await waitForTrip(() => !autoOn(), 3000, 'เกมยังไม่หยุด AUTO');
      }
      if (!forestCampZone.test(currentZone() || '')) {
        setStage('กำลังวาร์ปกลับ Forest Camp (20 เหรียญ)');
        await warpToForestCamp(trip.signal);
      }
      if (!shopWindow()) {
        setStage('ถึง Forest Camp แล้ว · กำลังเปิดหน้าต่างร้านค้า');
        await openWindow(trip.signal, 'B', shopWindow);
      }
      const shop = shopWindow();
      if (shop && walkToCocoButton(shop)) {
        setStage('กำลังเดินไปหาร้าน Uncle Coco');
        await openUncleCocoShop(trip.signal, false);
      }
      say('ถึงร้าน Uncle Coco ในแคมป์แล้ว');
    } catch (error) {
      if (!trip.signal.aborted) {
        say(lastStage + 'ไม่สำเร็จ · ' + error.message);
      }
    } finally {
      window.removeEventListener('pagehide', abortTrip);
      if (activeCampTripController === trip) {
        activeCampTripController = null;
      }
      shopTripPending = false;
      goShopButton.disabled = false;
    }
  });

  function stopHelper(reason = userStop) {
    if (!run) return;
    if (reason === licenseLocked) licenseStop = true;
    if (reason === switchToShop) {
      run.abort();
      return;
    }
    const mode = modeSelect.value;
    const spot = mode === 'farm' ? savedFarmSpot(mapSelect.value) : null;
    run.abort();
    if (reason === userStop && mode === 'farm') {
      autoHandoff?.abort();
      const handoff = new AbortController();
      autoHandoff = handoff;
      void keepMonsterAutoAfterStop(spot, handoff.signal)
        .finally(() => { if (autoHandoff === handoff) autoHandoff = null; });
    }
  }

  function startHelper() {
    if (run) {
      stopHelper(userStop);
      return;
    }
    if (!syncLicenseFromExtension(stopAutoOnLicenseLoss)) {
      if (!licenseDialog.open) licenseOpen.click();
      return;
    }
    if (recording) {
      recording.abort();
      return;
    }
    if (scanning) {
      catalogScan?.abort();
      return;
    }
    saveSettings();
    autoHandoff?.abort();
    const controller = new AbortController();
    run = controller;
    startedAuto = false;
    licenseStop = false;
    const mode = modeSelect.value;
    activeCharacterName = readActiveCharacterName();
    trackingFarm = mode === 'farm';
    resetSessionStats();
    let keepMonsterAuto = false;
    setBusy(true);
    let stoppedMessage;
    runDone = (async () => {
      try {
        stoppedMessage = mode === 'mine'
          ? await mine(controller.signal, miningMaterials.value === 'sell')
          : mode === 'quest'
            ? await followStoryQuests(controller.signal)
            : await farm(controller.signal, mapSelect.value, sellToggle.checked);
        say(stoppedMessage);
      } catch (error) {
        const message = controller.signal.aborted
          ? (licenseStop ? 'ไลเซนส์หมดอายุ · หยุดทำงานแล้ว' : 'หยุดแล้ว')
          : error.message;
        stoppedMessage = message;
        say(message);
      } finally {
        pauseSessionTimer();
        // Keep game AUTO running when stopping manually during monster farming; stop it in other modes or on license lock.
        if (startedAuto && autoOn() && (licenseStop || mode !== 'farm')) hudAuto()?.click();
        keepMonsterAuto = mode === 'farm' && !licenseStop &&
          (controller.signal.aborted || !autoRestartToggle.checked);
        if (!controller.signal.aborted && stopVoiceToggle.checked && !licenseStop &&
            (mode === 'mine' || !autoRestartToggle.checked)) {
          void playStopVoice(() => speakReason(stoppedMessage));
        }
        trackingFarm = false;
        run = null;
        runDone = null;
        setBusy(false);
        if (keepMonsterAuto && !controller.signal.aborted) {
          autoHandoff?.abort();
          const handoff = new AbortController();
          autoHandoff = handoff;
          void keepMonsterAutoAfterStop(savedFarmSpot(mapSelect.value), handoff.signal)
            .finally(() => { if (autoHandoff === handoff) autoHandoff = null; });
        }
      }
    })();
  }

  startButton.addEventListener('click', startHelper);

  document.addEventListener('keydown', event => {
    if (event.key === 'F2' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      event.stopPropagation();
      startHelper();
      return;
    }
    if (event.key === 'Escape' && !mapMenu.hidden) {
      event.stopPropagation();
      setMapMenu(false);
    }
  }, true);

  document.addEventListener('pointerdown', event => {
    if (!mapMenu.hidden && !event.composedPath().includes(mapMenu) &&
        !event.composedPath().includes(mapPicker)) setMapMenu(false);
  }, true);

  function parseLicenseDetails(detailText = '', deadlineMs = null) {
    const raw = String(detailText || '').trim();
    const isPermanent = /ถาวร|permanent|lifetime|no\s*expir/i.test(raw);
    const tierMatch = raw.match(/(รายวัน|รายสัปดาห์|รายเดือน|รายปี|ถาวร|ทดลอง(?:ใช้)?|1\s*วัน|3\s*วัน|7\s*วัน|15\s*วัน|30\s*วัน|daily|weekly|monthly|yearly|lifetime|trial)/i);
    let tierLabel = tierMatch ? tierMatch[1].replace(/\s+/g, ' ').trim() : '';
    if (tierLabel && !/^(คีย์|แพ็กเกจ|ราย|ถาวร|ทดลอง)/i.test(tierLabel)) {
      tierLabel = 'คีย์ ' + tierLabel;
    }
    if (!tierLabel && !isPermanent && Number.isFinite(deadlineMs) && deadlineMs > Date.now()) {
      const remHours = (deadlineMs - Date.now()) / 3600000;
      if (remHours <= 36) tierLabel = 'คีย์รายวัน';
      else if (remHours <= 8 * 24) tierLabel = 'คีย์รายสัปดาห์';
      else tierLabel = 'คีย์รายเดือน';
    }
    const cleanText = raw
      .replace(/^[•·\-–—\s]+|[•·\-–—\s]+$/g, '')
      .replace(/(?:สถานะ|status)\s*[:：]\s*/i, '')
      .trim();
    return { isPermanent, tierLabel, cleanText };
  }

  function buildLicenseDisplayText() {
    if (activePermanent) return '🕒 ใช้งานได้ถาวร';
    const remaining = formatRemainingTimeText();
    if (remaining) return `🕒 ${remaining}`;
    const { cleanText } = parseLicenseDetails(lastLicenseDetail, activeDeadline);
    if (cleanText && !/^(?:active|ok|valid|เปิดใช้คีย์แล้ว)$/i.test(cleanText)) {
      return cleanText.startsWith('🕒') ? cleanText : `🕒 ${cleanText}`;
    }
    return '🕒 เปิดใช้คีย์แล้ว';
  }

  let lastLicenseDetail = '';

  function resolveDeadlineFromInput(detail, expiresAt) {
    if (typeof expiresAt === 'number' && Number.isFinite(expiresAt) && expiresAt > 0) {
      return expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
    }
    if (typeof expiresAt === 'string' && expiresAt.trim()) {
      const parsedDate = Date.parse(expiresAt);
      if (Number.isFinite(parsedDate)) return parsedDate;
    }
    const m = String(detail || '').match(/(?:หมดอายุ|expires?|valid\s*until|ถึง)[:\s]*([0-9]{4}-[0-9]{2}-[0-9]{2}[T\s][0-9]{2}:[0-9]{2}(?::[0-9]{2})?Z?)/i);
    if (m) {
      const d = Date.parse(m[1].replace(' ', 'T'));
      if (Number.isFinite(d)) return d;
    }
    const rel = String(detail || '').match(/(?:เหลือ(?:เวลา)?|remaining)\s*(?:(\d+)\s*(?:วัน|d))?\s*(?:(\d+)\s*(?:ชั่วโมง|ชม\.?|h))?\s*(?:(\d+)\s*(?:นาที|น\.?|m))?/i);
    if (rel && (rel[1] || rel[2] || rel[3])) {
      const ms = ((Number(rel[1] || 0) * 1440) + (Number(rel[2] || 0) * 60) + Number(rel[3] || 0)) * 60000;
      return Date.now() + ms;
    }
    return null;
  }

  function applyLicenseState(allowed, detail, stopAction, expiresAt, forcePermanent = false) {
    const snap = readExtensionLicenseSnapshot();
    const finalAllowed = Boolean(allowed);
    const effectiveDetail = detail || snap?.detail || 'เปิดใช้คีย์แล้ว';
    const effectiveExpires = expiresAt ?? snap?.expiresAt ?? null;
    const deadline = resolveDeadlineFromInput(effectiveDetail, effectiveExpires);
    const parsed = parseLicenseDetails(effectiveDetail, deadline);
    const isPermanent = finalAllowed && Boolean(
      forcePermanent || snap?.isPermanent || parsed.isPermanent
    );

    lastLicenseDetail = effectiveDetail;
    activePermanent = isPermanent;
    activeDeadline = isPermanent ? null : deadline;

    licenseControls.inert = !finalAllowed;
    licenseOpen.textContent = finalAllowed ? 'เปลี่ยนคีย์' : 'เปิดใช้คีย์';

    if (!finalAllowed) {
      if (keyTierBadge) {
        keyTierBadge.hidden = true;
        keyTierBadge.textContent = '';
        keyTierBadge.className = 'key-tier-badge';
      }
      const rawReason = String(effectiveDetail || '');
      const reason = /expired|หมดอายุ/i.test(rawReason)
        ? 'คีย์หมดอายุแล้ว'
        : (/revoked|ยกเลิก/i.test(rawReason)
          ? 'คีย์ถูกยกเลิก'
          : (/key_required|invalid_key|key_not_activated|ยังไม่ได้เปิดใช้/i.test(rawReason)
            ? 'ยังไม่ได้เปิดใช้คีย์'
            : (effectiveDetail || 'ไม่สามารถยืนยันสิทธิ์ใช้งานได้')));
      licenseInfo.textContent = reason;
      licenseInfo.title = reason;
      licenseInfo.className = 'license-status missing';
      if (run) stopHelper(licenseLocked);
      if (typeof stopAction === 'function') {
        void Promise.resolve(stopAction(Boolean(run))).catch(() => {});
      }
      return;
    }

    if (keyTierBadge) {
      keyTierBadge.hidden = false;
      keyTierBadge.textContent = isPermanent
        ? 'คีย์ถาวร'
        : (parsed.tierLabel || 'คีย์มีวันหมดอายุ');
      keyTierBadge.className = isPermanent
        ? 'key-tier-badge permanent'
        : 'key-tier-badge';
    }

    const displayText = buildLicenseDisplayText();
    licenseInfo.textContent = displayText;
    licenseInfo.title = [keyTierBadge?.textContent, displayText.replace(/^🕒\s*/, '')]
      .filter(Boolean).join(' · ');
    licenseInfo.className = 'license-status ok';
    renderLicenseTimer();
  }

  nightCampLicense.watch((allowed, detail, stopAction, expiresAt) => {
    const snap = readExtensionLicenseSnapshot();
    applyLicenseState(
      Boolean(allowed),
      detail || snap?.detail || 'เปิดใช้คีย์แล้ว',
      stopAction,
      expiresAt ?? snap?.expiresAt ?? null,
      Boolean(snap?.isPermanent)
    );
  });

  const initialLicense = readExtensionLicenseSnapshot();
  if (initialLicense) {
    applyLicenseState(
      initialLicense.allowed,
      initialLicense.detail,
      stopAutoOnLicenseLoss,
      initialLicense.expiresAt,
      initialLicense.isPermanent
    );
  } else {
    applyLicenseState(false, 'ยังไม่ได้เปิดใช้คีย์', stopAutoOnLicenseLoss, null, false);
  }
}
