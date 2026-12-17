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
  let brewBeforeBuy = typeof preferences.brewBeforeBuy === 'boolean'
    ? preferences.brewBeforeBuy
    : preferences.restockMethod === 'brew';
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
  panel.style.cssText = 'position:fixed;top:8px;left:18px;z-index:2147483647;max-width:calc(100vw - 20px)';
  const version = '1.0.22';
  const logo = 'data:image/webp;base64,UklGRrwfAABXRUJQVlA4ILAfAAAwaACdASrWAGUAPkkcikOioaEYfWYAKASEtgBebwCrvzn/Nfk97G1X/sn9s/TP9c/b/5XdvfU/lZ8wf7T/Bfk/8HvVJ+f/+l7gn6nf8Lqp/uT6if2q/a73Z/95+wvue/t3+S/4X+P+AX+Z/3j/zeuB7Gf7k+wx+2npn/tz/6PlL/sH/E/bL4Gf2T//HWAarHyj/SeE/419K/hf7p+2v989wDLv2T6iny77x/if7R/gf+X/Zv3S+b/934n/JH+99Q78j/ln+F/LL+/fuLzHAB/zr+s/5//BfuF/hPTx/wfR77B/7X3Av5r/TP9T+bf+E6F30D2Bf51/cf+b/k/Yk/3v9J/p/3K92H6L/mv+z/jv8t8hP8z/rH+9/un72/5v/////yl/ul7UP7mKC/2igzuZ1YqywUOtcVH+3pNXr9PDBQexwz2vTlfkd7bEn9zedtMFkNGs2DHyq7un9kdYjdsy/3W738IaSH0vKok24nk+lQ+dacSJrdn9RikdtY3dMNM5RLCw79zFgKUeQhwa2bqkEZ/OxsHpYkIja5ZaBEZn0miW07j6L9uA737n2abG6Kc561jZ1/L9ryLxVsOK+WZo3mPgcqD4ExbLgIl7ztkIq83FmE36t/GtarJUGNrqkK31Sl4bzj2fzLqcVg5Emd++okbgW7nusAaNV3aRgyk6H++yKr9n0lNH0j/B/A7boTm0hmGqwuame6xvrNLdELDMAoz1/fTGQdMOblxv/HeND+DwBAuAwFyf1EA2JRF17PHCcmWcdjU5myb7nOZhnYvwSqOEz9X9a8ZgU3FsqhrN5NIa8IXyRaPmn8zoMwMYqw1OpTGpdYlICvBMKAk115nv8v06Ykx+mxxbKvryVyIu6iAsnzRD/viJOTRRkYpe6CTJAeGmOmRfwsH84drTKPDbVYMKRUrxQQ2nKlWqPZDuSj+y7q2BKLtdPNBS7zocH4ingVG2N7bYCUw0Js0cYjIYYoJs4/9dWqp6zT1E0hnYqZasvx2Kt1+mfPZFH9vVUlGwkT0LPJkEm0LfRTyQcEBjDvPk2D53WxOHG4kwg0zw7qZ73TBQbCERv9/mNqbWweyCX4nA1iSNwQS3aiMmd+SfXqnV9vY/Pl1GvAD+/w9+AYLNx19GO+gAOPV+C9euYyWNpIbRCKlGCJIBM5K5N2MX3rw1sTv/maiYhn6d3+O7Hb8SrZtOBXMoHfSLh0/th5Lvf3Hs0OhvUOIZJyuAkntnV1L2Mc+20lto/RufPNSet6JT+JwCkSd0wPbjt+ncjmUQxUYCp+jW88dcvUqkxSB7H+kyNyTKWA5Mc0vAzbOXg0urmdxulH6HTKNwz319okKYkiodvfumvbjsHDfhuh42yMwn2gTfXADH7LqzCrmgZpyQe3HOWAkJiscSLLm1svfIjoREGioL9sYxMFkcMFTAzRz5KSmju046m/T+hZZQm0JQYH7NzmPp0slJFl/A59bVk4O+0eua/U1Wz2oQTQBJvlCAD1N7Ku3NYbEN/RO4sVzxHjgpTOWnuvNlqb1CF54QIGogbdX2Cu892jiRp0e79Qpy8xaNeEjLpCqbqHo61sA4uKGnokhjJapw7FuB4nDuQf5tKDKoffROPrFjDQH60tGNn/1AR1NpR7oNmexV8+fuJYu9ec9iqtQ6SXOMMAFnq6+S/2d3auuZagqHVPMaqk2u+ObaY3vjsV/1nQk9uFxFbkYGrI8F5o2sTjzVAbgubiPLaIX18qzx0cXnWQtSDMY6eF9pD3RmHklHRzu9f8M4c3hBG4lZ7Mmnp9gevUIOh9hhUp/rA7eWZZi3wdcQOSZ6mypm3iTFMLJV4oU2B7mufX4gdk62QvI/Ai26kSEVJT2X9lPpBxSG/y4v9d2hQfGh/TtdGknt0mc7VOsSqFzdUfWEx77Yzjc5JpOnBRFpk1Nn/WKlSejwPwmdB+TXLOrjEokkcRJJo6wTEgHmdTDrGLrJfWKcrpT8k6YvAbmkBwsHeRjz5WACBdTagUrLhP5UCQcrEq8EuTmYg1OBTuR/DU45rRXw9nd/5Pe/aHidgweSdEqR0wai91oLBiGWQdH+6wy/lINIaUCJPEmYK9xzwvUYVVSf7Ylb9SH+1REzHRldzMoaha3olNpQKZOkLd2AdjW//tCM97iSaWHPnoZYaZI6vUnomIJx5s3Ww261/7hLKnoD+KDUv/4w59+cT2D7RHm3oq+/LNwYEUTLz8IJq1aU/keSynvdayiMEgTFwrQMm1lnOVjeZnhEQR7LQApicEIdugptTsKhTrRroWqU7uNVEG/WPt6v9vE5i/rFpF+PD+P3kah+/aX/ItWqifgCuV+PzGgJqjKk6zRTBdGVuzC4cgthIejCDGIJ1CvcZfBEgiRcXh9B+ak8n3viAO40haKlikUiz3/bkeAOZZuti+ml3lXPmOuxxyYgBD7Z7yj9fAFSykbtS/Yfw9mPOaPc4yjFrn1YWsh5Cqkoi8wAuxARaeHlk4sV3xrOSnG1pwkzZKGGR4Ou1SXakdEKDbsb2m/TGclT5d2kxIMi/PxkC3juxKVsC7vX2M9RGtExQNOlXeevyTBK8B14Ef6xxvi3jQ531jWGvgN2Ew1V5gIBYPMPZF+Kn+4XxJ0Wuo62dahlF3DxDGCf2fUTNcVfDeQ7Sdc/8pwIF0O37HfTYFdms2Bx3r/6EnLvm6K7x7bjwRs5RKfMGHeuRrEh3oaI6twTGGLZYyHyr9s6MS05vS+4Y0Y7tE0kFMjLb3iOLr7J066snf8jwoHJq1n0LjQ1DJ2TeEhJ0gW2Oq/E2d7vTg0OixSXVcWLXHnKgmFhS90poKX5ZYH8sa6ZppCF/X9ev6SZqwacZBBOvC2lZQL0VKtJg0TCATgSEim8fOGurwfiApzr6W/4fRcIm5m1nLbvqpWVowi+jDFMKcNaNn/LZDbmIQMKUQxZAQE9X3oq/SjKlv8i3dn6ErspgzI3TA7vZRfa8iPIvQjguFxsHwgOyPCSPKv61R8b1FCxctA8pBCMkIW1NrxKtHrxti0/Y8+bnRrI9GbvcQgh5qBjQvyk7I0lv3JNheaoRALVx9E17tmOmTCYkVy3jtJES9xCGMrwTTst5i2weK2b2xvX4Xfz+1bzlMSvPYns6o/e+1JsyINNbKE36YGK+wdegHB3mZF1oTMkSXrK2Bk27jL8TSQwBm5tdzQRHpIe/8PjDWGvNNjB9oWqgoZBgGNxnoGRUqNLL81ZXgLQc3gCLLY003gNrwElqS8BboLOsVtjvjZYunG8GvdXXxiRF31RL8+i81d25pBNm9Sw1JZ2Lku3Qnb5ctVi5DsjDNTuoeVGr9DWRdQP/89vbRD9l1lcpEJ+17Ezl1axtqnNl3fnaZ4d8z9mdIpt14Mrwc54xBejCflnTzAKonSlTkMeAYBfzLEHz7tYAsV61Zpf+IYxir6PjTZTaea2NDAhQw5qrd8VGAnZ8fo53/S/q91hg5/Ev1qGWIpI4bX6hs7aswwhsdLIcxXR/ivDlQWnmDcgs6bwFYOba2G7cEWKG0ryS92Yx25I/rSs5EHzhqxY4SkqopXOTnCHU+dMFek8cum8JioGIHgV0Rbfp7cX6+D3w/aEDGDyjt5jwNoKLmh8L3lJDQSmjKjbfoR5egRCYvTzskqxuEtqE/Qau/GQdhdHCCYEueXtPcJcLj0YaNy0gb7RxhvEafrpmSfFS8ThMPy74uD88G+PssLTkif+UxDb/zPJHf8pxn8Dgi5votfKqlqyB/c6y1t1EGU8rSAIVhO+73XYErF90utcomte2F+mIsTKDqaj6fGD806CYajV93V2HMpKg4vdrc5xaEitAO6MahtWifKAoWQAyz+WA6eUll4ocePNYJaNbq2IvzKbUECIN1f0oF7E+bpQN3tccFKWyazhKvOXwZYlx4ykMHszafafQqLeNNbO/J6LeTAUvZt/Aigqa4Tn1VncmqTgjCrjzYUdiX/1fOjfFFxTbrI7KDSjW09THXcZFCLJxu9xvc7dGVCat6Ms3xALTs5K2yDxm9Ax2B0SoqyZOb00AdGzdgNr/+WfGF4r+YL2ZQyycM0FXn4QWMtnLibzQs3KUYS6aGPO6Rxj92Lv7hzUAHOP3qO+uIpCigUItSXMqvk3aEBhJN0anN6gzWU02hK5lqytFt00pk3raJPSgmad9AbsWsxEIcd7c8OlEqj413RzrEJ11AufeKItKFUaLLD5vHa59bOlrCRZZiZBhSFQXJ2lBvifoNR32XRYe6qHic6HgHwu2LCIps6n880hF6vks2hAYsT3PSzapIXdERqf0xGtVCxL5vKwyEBBIdEn8wczVywWnhg0Zi5vWorVGLe1UTQ9nH5bDvi6AAIQvsLemRfGSZJmyCKUgniQokmpWVcxj8dnWFgJF3lGOqADonkJK3+EW7JHJBiL6Lpti6LHF7xpJZ2OABxNmK6cF36dBwZUnl0vC0R1XiYq0JmCOPWo+6J2oTT8MONlkpMSVj0yu9kY2+lpVKSQSzw5uY75gNfi88vxUeab5RngSfcHkxXMOYHuWQ2cchoOl6H0FAqbQyDWYcTTMtNnkSQJwd2eS3rvMyGPdYc05H8H8pWnGV4ZAN084fIHfJVEEyNj7phNbo7kXDyLZXDbOFWT7r5+iNKy02YHqrnhRbLsrxiJBL6ZN4KYFp5o9g6Qg2mRHlz4U9lXzAVjJDTUUrujdxhmca9WGCludGisHsYmFJhR6QCgyoWXtLeqzhgA++gmJa/Jk3RKgUALccbSyRzR7h/hRtY3Y/Q2oNNUGmnP6n2lwvOQSEngGNPVbFlP9guQIdIIcn8lUscgG2B+Nq5+wqg4uuXUaQ3UelVFzFeQkj0GXSGoJY2koJbSPYWHx4gUG3DIe0LAthkFyeodveWn4ndANk1qopvnr7Dl5mhvB+qAoUh2TIxQJlceCKWzQO7VpmQKDmE89az1v/YFyg9AmrSPRJPOhLNDQ5gY2DN8XtqT/KuosempHVKMCGRYoDJpqLECUXowwiNXjka0i2Cb/NSN0897Wff8itiuwXAszw1j4TIpcM6hVyxn6UOOROkUQ4gVRy4oNVlxWgm2jvoBBlsdYfZI0sTA3UcBQbpqY767viAciW2Hw+X53whuszjX6bpRMiM8RYi/ubSCrNTHoybCWNyz/WWr2pZ/jEH4+ZF/7Bq051QjHxzr0CQ64y8wzX1oUXXa/4ws0f+MLRFXCFKS4hGTnQUsE8jmvgwmrpaxU1xRX6R5f/nYCZHcn78lDaPPQkgmiFeVvJufd00oAUwxj6yxsG1kD4OubprTKe+7YfnwJBzal2kWxjECxRFMYW30VkfAhHPyZv9j7vPTiwAaCm6xu3Vrp+ToOtm376X9S9rD4/HTyETRghmq9UUW318P/OAnnKnCXzbhTgqy7sf8ZseHKMvFWCxw3Ld6ivjw0gG8Xv44KfLKACkWy6j2u2VzgzqfNktlWAAD2xM+710iqhIeGSLgQdUIgo6nc6it4sqVdNA4Mac5OwhC282riWYSAw7ZUogbXq0627igkJwz9vRHBynW+AOMObc4HS//HnITCoPXWjO0AE+ky/tSLTnTGq7DLAl0vXVQ6wB26/My4IK8SiAwuwiLOZItQm9pMNhT2/+DVEQt26snNRbAwPzHsdYxpLiQmLky+XEwX8ta8KHC5mF1ctyfVQW/r/c88gD8Im9FYdx2VrquWuRg0SIUAfxprdLwCbHllxsh/gwcrAsDFfw6C4twzqoXAL69VDlAiF9gQtUhMs/u8brY5k88gZwEHWpVVVpHVGQJzBiwm4X/OO/ic1zMFfsZaAOMVCPw1N+Vv/NQ8wTMA4bZIZecHk8R+DJslsEy8x13it9oWbk/uV1fb9JvyUXZ3vslcPmuuxUArUCDTi8x/K+v4y8pMtBk5ZJRhdMud5XaJJqLJA8Q0PJLORAlWRx6FwyID7hugNUa+iG+yx+ms9eA2Ght5Ji3Qs9TH/KostG0wuxI5E+HYGG55/8A0VB2b8kmMArHXfOzSGt1sTrMoxSmKzAqZ0aKjY+tiPk0eTXM2Z3eegpaj+sXwoc69OTqUWnhCaQPMnZ3+utDb2JA4DNdMK01WWjxJCBt1X2sfVG3zFMDGosUIiGCZfOT1QviBfjl/lpKrggdf7xyRvob69Yzh+TFpfj4/TEoNSaWwZLe8Ucah2rNc3tanQ87hH2AhdQW6V6p3InKtZsstoKQK4skL7EwOswZ2PCoqoWWGbgog9NltWgHTMMO4hLchfPow/Q5JPn2pUOde1gg5jhu6Jyt9v4flQkv8nliAEZxCHlfTyQp0bVM09PBemTFOcNNLzZmZszvKitoGfIjUBzzJzlrZDpgmeXxs9cgMMRgXMTtn5qYZbbqji6XxEgO3J77XhgCc6KcfObchlPx0nZJG2kuv1cwJ3Zb/dXqiF00L3VtFZBpsySwJF7BTw67DpmcecoTVu/toBl5nfPyVd3cOcdwZRYMP94jKFy2BzpVhT0HWxv0MPgg4aHpNlCHc7/S0sdLcQk9dZ+jT9PAs5ko9jwTWbc4molJ86L7Ndgm529sJ6Em3waUK4POQZQV2dQCKWgPv8vg7av8vtrODClGGIBi/1/GABoeD/FtKJcENAcNukd57nuHWCdpaIKWWoDZLriEq1WhTpCCpwqkFeMB5ywS3bnp8bMXz3BclUUDA/REhwlH2T6BO0vSNcgN3hRmFRIjMOrr/VObzLfi9wDm7QF872brmwTapwX51AzFUA4jbDfO+1RTe3+Vyp9hgW3uH/HIIcyMDWNSIO6tYP4Gh5P0UU0cybTt1YgQzuuWui+lLdcd39lEzSH/sM/B7Ml9MQUk3WHwKlxYnN/3a1l5tALs9BU24flSNRC07ZeJzU7Xav5dF5s79NYiqgRS9LhA/i0MViYOpsEI5cnmLFvrwMgN8HQ/70VrT2HHoPlJ/+orehH50qsJFcU/ZUcHMbAWtr/xcFbP8aZoPwNtDQdidEvujdWrhYAz5JwbvtQfLFbxNd0TG/xF2+VHQmYp341LDJmf3vv2DgqXyHnBsI+d8MQQHB87Qy7tJ8Pyy8Z1wP6GaCV55wVAChjoMlRDzZ4Z8EAvIBdSyPSQKKUSNy1i5vxZeiu6UyChy626WlV1sCYO7/RjTumSzLfdPouWd/fkAGDqd61QtJIWXiClvo0CHqkUe9fzkXQJChSiytMHSsg/tDXpDe7P2IezEoYAlQSYsKa/r53Y4xjz1j/M7lXae5aD+tEhmmUKQ1/67LudQ54gVO6FCEQjOT40DkDGkw2J4LIpF+l0C+cxY2Fk5BpCxC5ofh2SIo6DRa2xviarbG8P9mjT7PqqkbNJGzkW1/Yd4tMX8LlYfeUhj09kd9BF3Nv3qCmA7qfgp6t1IiUb4W/xtB7qfhiPUmh0OoHUOpMO5S8mIDAB3lmGbSI2ijXQX+G/QW0mpo/DSILwueU2dGYX0VQ+6XsrFomJObR7DT/G9DuPrgH2liV9EBVyYqoTe4id1oJZyH25Ez+j4LXnr21Z6aDWvU8N7d12TH5HuQmnhf8t4cP3yUnMtiVPphpQBUVVETJKxG9H1a/4+W+yKYlGg/LWcFll/q2mxS3LQN9PR8wD5LQnIjSnDLvjU+pNX+WFEsyUa1Gh3HlJXwEZjbITAGQiuvpB879Pu0RzuSU+qocoEFkEjT60myKsrZxxbHTVEZRNFiJcv1kh4cMc1arbfcwqr6BaGXWmEHVBRnDEM96MlED2BbZbKKpXhdeoygHO/ZlkASPxWHTB1bxBLl6Y3j0rOQ04+inirOGESMHMIRQ7NQ6X3uqurvYXjcgavAFkuXVxMz1OZbvDMnaVwvKV3Ulz6AkuRq58fUMlryzy/EBeqFbSJLNo4MburYibvWjTeCCiN8HXVn17wQ/6/iJH/ZW6gN5uqyqWnUIk+/zkSwUy+agGUKsiczOU49bNmmfxEroaAg06azbfIy+CW11nlsKEXYs+CwjPSzdMi2N7iC2lPcch9YINJ0z8g+Rap9DhAm5rZHAVA25MH2jLTYhfbEPMlhiVPXG/iTQODK9zQyFyUjZSbrbJI7sJdBuRGwbMGjyGfaDGHStPcg5Mr4s5/JL/92+j+g/NXdPy6b/YsZMWQgqcyw8twQmboXJi6bqunjo67SLsG6E4xGnoYbiCyBIX9yZs/JLiRvIrOun1M2bjuG4msHpxxxaNySKVVKZ9W5qsD5FjbEQy6zcYqrsz78J30MuGU5GvNizZop9ieZmxCMvuxRvNZZjIayQIv7r/ND7zulf0OxECTZiJxJJUYz0EeENvve8UrZoGwYykeROImPrxalXQI0qdtL3BIZAsjON8NUEYn26f8jXW4c+OCROcZy6/xUlqnC/naty/+pwyvGoDoIiCp5MFjvV6Ke7zryWBm9S+RNNxDeCrovbxPLTBVhvnslsmEkbwViM2QCmhePZPb191w7dTR5fCYC6QFyOzYB+C3ymVPfRsaTxIY72M9cSuecPUIAf/HOIK3YGEaV8cxRUfkyggmglRAtgjxK1nzaX7B2dBXU/wK7pwfi1lQHPJLSjqbKsc4v8qAQeFohByP21TWxz/CW/qP8NVj3mxJbttgmZ2XJSlpfV9iloiAqMScDTkx3VUlx+orAe7uxZ2j5WXn/mzl79bGuVisf5A7m0W33DVsDV9YPG4Y2JjVJUfxK6BqbDOYN3LWU//jQsvXP0csXSUWwyTI4Fp7gPwzzKcD7eOZhUCisw20QQr9B+o77bao2gEUgl/X+7zQOW4e5KVqea7ufuu2FK8Si3GJ9P1tRh0ws/rPOkSfxhxINbznOS0opFpL2tlZQMOxAfCAExaWI5rdb6nC6ZfvEQM69PIvzwI6mDXazLWUXlyls8buLb65+YMFp9JjpL++9LJXmdQCC7XvNJWbWlkscXx29lGYLWXadMP9YyyhFoiIG3TicNdDwonlsv67dAJL0p3we2RfW5cBjPjUHc3Tu9DQ9pyo5h8QmlSlvZ1Sy/s4teact8gLwzkqnCp3uWvCDZi+vnGNCeLWp83v/2/U/23pGF3JVm7fa03Qdo76RvS4WZY6Id/HiwHj/0lBqFZonquZfUlhCLO6D+JaFXow4wF5yetPKfBOdQOpcpYZ/pO2UwQpUi7p3lWHYgPtdi/Mdc8hRuny27eRaU1Oiq5fysNMGHkO/I86XYp8qSvgdHQPkwyVT99AJJ/DVQxMLJewQ/FLm5kvj+yN7/BvJZdLc+L4CXtzuQjURZaXyRoC0kHxZmyt4G69U50j9/TqkJgIl6de14X2+8wYIZ7cBJTN0RVXxV0WTjNTuIZfy7lwF0Fj6E9XsmimLt+W2iQgf9AfAGvMcRtR4fpJHaajO9CgxzArkZo/LaG3gI8KG4QH3h4tbauDKGL8JYCjIDdV1sgrZG6S+Qp/EpyFOMVS+c0MgWjgC79zI/Kns3pUtuNnUj3MH2gGH/wsCDxY1qmJ6qm4AeE9Yu6jDu9l3sWdtI3Q91OztH9tvCnrU52ajjczU2W18VoGZtHFcdMkfow1knvmN+bXkAooPCDBY2mo47Hb1HJ70Lm9YFGOjkMbvh4fBGCh7YMpC94Q/Isy/jXjAoXg7Jc1x3t9YiRgM5OBqJR5TWN8e7rSZ5t17t5i267R8PDaOjKRW279RDM2g/M6GSyH7ZQOZ13rELm2KOChBbJCZxTEtjnNNaEFlwRE2whFCMj41IjCLWHr2H7wtjBU8mHMZEdzVaHMdkb0EYbLv3GCCSDmS08/3iQjadF2mZHhvW0YN9S6cjZImUr1nt8fosX/BcjqY6RECRpgTXuTjW7C+thAiIAeErJbhCnmYs05RaS1/Po//0PmeKmUf2nuoo+2nRQdhTfonKwSmt132VDkPnb/e49RDdjgsf5qLqmbqC+W0Ae4mltUF7qumg+ssTPJVvkW4mNvbJnTyLV4scjiuRw3EOEo6X2BX7zgbI2gvMIqrtQY8yD6uMEevEztDKRWG6C6B+HmnUIq5WLA/iI/mgze2rseTsGjXh5lSWSN/4oP8tLBVkBidGJP9O+sM58TGw745dxVG5VRJMtnXyLet2WkhxrMYYShBz/YTpt3aX/9cn+e5Cdv9EZ6J7Kg/HCfNSDBlHDgAKTbQZ49j2jUqcKLW7atR0m4T1VP621cmJ6i2jbbaQK0cxDtgx1W4mA8u34B8R+I5LGmRj1qvfnMxzIP2GFwUlwenTN6PmJcFMmIweDSBV70nl80EzlgLFkovyWGT++IjHRLvBi1rNdBoe/d1fM3uXU82ZbkoU4xlzIK/dBN5qJ/aZj+CKfh9X9lg6U1jIyzMYhR0VZUMB5ZvNA8ydXKcGm9QhPvMJHYIFKY9pBYmESrANW1aIxJQm8sJju7uZeGeHri/aI5TOO7vKPEr7B9aHK9iMQBl7QMKABlE53XRsODPHw5G4/OLh0Fbb4e+FvGj8dA+7vVQ7oo6KtmnFY2Vs1UiEzkw7yZtrLNj1Slc4K6gvwhuVqHtYE/NAWyoRzlSU9gVF8qhWSoINKFqzW9HCr1ozA0rD/CB0p8ELGLN101EVOeGU04sIElfp8HPNa9RuSUZjV7CWwyxHK4mf/3O+0jgCzzs6gxuO9sfM4Nz5k7RJ+zueKuI8yCDQvQV77AVKBbo6XkZyEcMH2SdZ+0foNnuQZY7dXCyRx23PXoe57rXkFyeM85x7nn2LXUdMhafrUAQO36eN0rx7SxuomPqdmr6VkLlwfiOmoCJ0UX6PI0VNHjeHsL12tggZrt3p6B/Eohbd76Yg8d9dwqhBE40KlRoN3fBl1GhQdEBGArg2QQmwtYg8CoKwpIpA8IsOajxCFO64AAAA=';
  const bannerCampfireArt = 'data:image/webp;base64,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';
  const mapPreviewArt = 'data:image/webp;base64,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';
  const boyAvatarArt = 'data:image/webp;base64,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';
  const root = panel.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { font: 13px/1.4 system-ui, -apple-system, sans-serif; color: #f4f7ff }
      * { box-sizing: border-box }
      details { width: max-content; max-width: calc(100vw - 12px) }
      summary {
        position: relative;
        display: grid; place-content: center; width: 76px; height: 64px;
        border: 2px solid #f4be58; border-radius: 14px;
        background: radial-gradient(circle at 50% 25%, #2a4a88, #0c1733 78%);
        box-shadow: 0 6px 18px #000a, 0 0 14px #f5b94555;
        cursor: grab; touch-action: none; user-select: none; overflow: hidden;
      }
      summary::-webkit-details-marker { display: none }
      summary:active { cursor: grabbing }
      summary img { display: block; width: 100%; height: 100%; object-fit: cover; pointer-events: none }
      .nc-mini-run-indicator {
        position: absolute; top: 4px; right: 4px; z-index: 4;
        width: 12px; height: 12px; border-radius: 50%;
        background: #ff5252; border: 2px solid #101a35;
        box-shadow: 0 0 7px #ff5252aa;
        pointer-events: none;
      }
      .nc-mini-run-indicator.running {
        background: #35df7b; box-shadow: 0 0 8px #35df7bcc;
      }

      .settings [hidden], dialog [hidden] { display: none !important }

      /* Main Fantasy Frame */
      .settings {
        display: flex; flex-direction: column;
        width: 400px; max-width: min(400px, calc(100vw - 18px));
        height: min(780px, calc(100dvh - 82px)); max-height: calc(100dvh - 82px); min-height: 0;
        margin-top: 6px; overflow: hidden;
        border: 2px solid #eab34d; border-radius: 20px;
        background:
          radial-gradient(ellipse at 50% 0%, #244586 0%, transparent 46%),
          linear-gradient(175deg, #0e2046 0%, #08132d 55%, #0e183a 100%);
        box-shadow:
          0 20px 55px #000c,
          0 0 26px #ffb83c38,
          inset 0 0 0 2px #132852,
          inset 0 0 0 3px #f6ca6e55;
        font-size: 12px;
      }

      /* Top Scenic Banner */
      .settings-fixed {
        flex: 0 0 auto; min-height: 0;
        padding: 0 11px 7px;
        background: transparent;
        border-bottom: 1px solid #4a6ca844;
      }
      .nc-banner {
        position: relative;
        height: 108px; flex: 0 0 108px;
        margin: 0 -11px 7px;
        padding: 8px 12px;
        display: flex; align-items: center; justify-content: center;
        overflow: hidden;
        background:
          radial-gradient(circle at 74% 22%, #a8d4ff 0 14px, #6ea6ff44 15px 26px, transparent 34px),
          linear-gradient(180deg, #0b1c42 0%, #17336b 58%, #0c1a38 100%);
        border-bottom: 1.5px solid #e9b14b99;
        box-shadow: inset 0 -14px 22px #071024cc;
      }
      .nc-banner-bg {
        position: absolute; inset: 0; width: 100%; height: 100%;
        object-fit: cover; object-position: center 43%;
        opacity: 1; filter: saturate(1.04) contrast(1.06);
        pointer-events: none;
      }
      .nc-banner-win {
        position: absolute; top: 8px; right: 9px; z-index: 3;
        display: flex; align-items: center; gap: 6px;
      }
      .nc-power-pill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 3px 9px; border-radius: 999px;
        background: #1a1528dd; border: 1px solid #75608a;
        color: #ff9e9e; font-size: 10px; font-weight: 800; letter-spacing: .4px;
      }
      .nc-power-pill.running {
        background: #103826dd; border-color: #49c97e; color: #8ff5b5;
      }
      .nc-power-dot {
        width: 7px; height: 7px; border-radius: 50%;
        background: #ff5c5c; box-shadow: 0 0 6px #ff5c5c;
      }
      .nc-power-pill.running .nc-power-dot {
        background: #36d478; box-shadow: 0 0 6px #36d478;
      }
      .nc-win-btn {
        width: 24px !important; height: 24px !important; margin: 0 !important; padding: 0 !important;
        display: grid; place-content: center;
        border-radius: 50% !important;
        border: 1.5px solid #8fb1eb !important;
        background: radial-gradient(circle at 35% 30%, #2c4a84, #101e40) !important;
        color: #eef5ff !important; font-size: 13px !important; font-weight: 800; line-height: 1;
        box-shadow: 0 2px 6px #0008;
      }
      .nc-win-btn:hover { border-color: #ffd36e !important; color: #ffe396 !important }
/* Hero Status Card */
      .nc-hero-card {
        display: flex; align-items: center; gap: 9px;
        padding: 8px 9px; margin-bottom: 6px;
        border: 1.5px solid #d49f4399; border-radius: 14px;
        background: linear-gradient(145deg, #132956ee, #0b1838f5);
        box-shadow: inset 0 1px 0 #ffffff1a, 0 5px 14px #0006;
      }
      .nc-avatar-box {
        flex: 0 0 58px; width: 58px; height: 58px;
        border: 2px solid #f2ba52; border-radius: 12px; overflow: hidden;
        background: #0d1c3d;
        box-shadow: 0 0 12px #ffb63655;
      }
      .nc-avatar-box img { width: 100%; height: 100%; object-fit: cover; display: block }
      .nc-hero-mid {
        flex: 1 1 0; min-width: 0;
        display: flex; flex-direction: column; gap: 2px;
      }
      .nc-hero-name {
        color: #ffd978; font-size: 12.5px; font-weight: 800; line-height: 1.15;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .nc-hero-ver { color: #b7cbed; font-size: 10px; font-weight: 600; line-height: 1.1 }
      .nc-ready-pill {
        display: inline-flex; align-items: center; gap: 5px; align-self: flex-start;
        margin-top: 3px; padding: 2px 9px 2px 6px;
        border: 1px solid #49c97e; border-radius: 999px;
        background: linear-gradient(180deg, #154e35, #0e3625);
        color: #b7ffd3; font-size: 10px; font-weight: 700; line-height: 1.25;
        max-width: 100%;
      }
      .nc-ready-dot {
        flex: none; width: 13px; height: 13px; border-radius: 50%;
        display: grid; place-content: center;
        background: #36d478; color: #072615; font-size: 9px; font-weight: 900;
      }
      .header-status {
        margin: 0; min-width: 0;
        color: #c8ffde; font-size: 10px; font-weight: 700; line-height: 1.25;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .nc-hero-right {
        flex: 0 0 132px; width: 132px;
        display: flex; flex-direction: column; align-items: center; gap: 4px;
      }
      .nc-mini-top { display: flex; width: 100%; gap: 4px; align-items: center }
      .bot-badge {
        flex: 1 1 auto; min-width: 0; text-align: center;
        padding: 3px 5px; border-radius: 7px;
        border: 1px solid #6b89c4; background: #182b52;
        color: #e6f0ff; font-size: 9.5px; font-weight: 700; line-height: 1.2;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .bot-badge.running { border-color: #f06565; background: #4a1924; color: #ffb3b3 }
      button.header-history-btn {
        flex: none; width: auto; margin: 0; padding: 3px 7px;
        border-radius: 7px; border: 1px solid #6b89c4;
        background: linear-gradient(180deg, #274174, #16284d);
        color: #f0f6ff; font-size: 9.5px; font-weight: 700; line-height: 1.2;
      }
      button.header-history-btn:hover { border-color: #ffd36e; color: #ffe396 }
      .header-start-btn {
        width: 100%; margin: 0 !important; padding: 7px 8px !important;
        border-radius: 10px !important;
        border: 1.5px solid #fff2a8 !important;
        background: linear-gradient(180deg, #ffe787 0%, #ffbe34 55%, #e59315 100%) !important;
        color: #2c1603 !important; font-size: 13px !important; font-weight: 900 !important;
        line-height: 1.15;
        box-shadow: 0 3px 12px #ffb52b55, inset 0 1px 0 #fffc !important;
      }
      .header-start-btn.running {
        border-color: #ffb3b3 !important;
        background: linear-gradient(180deg, #ff7b7b 0%, #d9384e 100%) !important;
        color: #fff !important;
      }
      .header-start-btn:disabled { opacity: .6; cursor: default }
      .nc-hotkey-hint { color: #b5c8e8; font-size: 9px; white-space: nowrap; text-align: center }

      /* License Strip */
      .license-bar {
        display: flex; align-items: center; gap: 6px;
        margin: 0; padding: 5px 9px;
        border: 1px solid #4869a688; border-radius: 9px;
        background: linear-gradient(90deg, #0b1c3d, #11254d);
        font-size: 10.5px;
      }
      .license-status {
        min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        color: #9fd3ff; font-weight: 700;
      }
      .license-status.ok { color: #dce8ff }
      .license-status.expiring { color: #ffd479 }
      .license-status.expired, .license-status.missing { color: #ff9b9b }
      .key-tier-badge {
        display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 999px;
        font-size: 9.5px; font-weight: 700; line-height: 1.25; white-space: nowrap;
        border: 1px solid #4e89c9; background: #162e4d; color: #9fd3ff;
      }
      .key-tier-badge.permanent { border-color: #3ca36a; background: #123b27; color: #8ff5b5 }
      .key-tier-badge.expired { border-color: #b85656; background: #3b171b; color: #ff9b9b }
      button.license-pill-btn {
        width: auto; flex: none; margin: 0 0 0 auto; padding: 3px 9px;
        border-radius: 7px; border: 1px solid #ffd87a;
        background: linear-gradient(180deg, #ffd76b, #e89f24);
        color: #241303; font-size: 9.5px; font-weight: 800; line-height: 1.25;
      }

      /* Fixed controls + independent scrolling content viewport */
      .settings-area {
        display: flex; flex: 1 1 0; flex-direction: column;
        min-height: 0; overflow: hidden;
      }
      .settings-area > section[data-farm-settings] {
        display: flex; flex: 0 0 auto; flex-direction: column;
        min-height: 0; overflow: visible;
      }

      /* Scrollable Body: all setting panels scroll inside this viewport. */
      .settings-scroll {
        display: block; flex: 1 1 0; min-height: 0; max-height: 100%;
        overflow-x: hidden; overflow-y: auto;
        overscroll-behavior: contain;
        padding: 8px 11px 6px;
        position: relative;
        isolation: isolate;
      }
      .settings-scroll::-webkit-scrollbar { width: 7px }
      .settings-scroll::-webkit-scrollbar-thumb {
        background: linear-gradient(#ffd36c, #b97828);
        border: 1px solid #102040; border-radius: 9px;
      }
      .settings-scroll::-webkit-scrollbar-track { background: #0a1630; border-radius: 9px }

      /* 3 Fantasy Feature Tab Cards */
      .farm-tabs {
        display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px; margin: 0 0 8px; padding: 0;
        border: 0; background: transparent;
        /* Tabs are outside the scroll viewport and remain fixed in the layout. */
        position: relative; z-index: 1;
        background: #0b1838; border-radius: 12px;
      }
      .farm-tabs::before {
        content: ""; position: absolute; inset: -5px -2px -3px;
        z-index: -1; pointer-events: none;
        background: #0b1838;
        border-radius: 10px;
      }
      .farm-tab-btn {
        position: relative; min-height: 66px;
        display: flex !important; flex-direction: column; align-items: center; justify-content: center;
        gap: 2px; margin: 0 !important; padding: 5px 4px 6px !important;
        border-radius: 13px !important;
        border: 1.5px solid #5374ba !important;
        background:
          radial-gradient(circle at 50% 24%, #2d55a366, transparent 62%),
          linear-gradient(165deg, #163066, #0d1b3f) !important;
        color: #eef4ff !important; text-align: center;
        box-shadow: inset 0 1px 0 #ffffff1f, 0 5px 12px #0005 !important;
      }
      .farm-tab-btn:nth-child(1) {
        background:
          radial-gradient(circle at 50% 24%, #a86b2444, transparent 64%),
          linear-gradient(165deg, #1b335c, #0f1c3a) !important;
      }
      .farm-tab-btn:nth-child(2) {
        background:
          radial-gradient(circle at 50% 24%, #2c6be055, transparent 64%),
          linear-gradient(165deg, #163775, #0e1c42) !important;
        border-color: #5682db !important;
      }
      .farm-tab-btn:nth-child(3) {
        background:
          radial-gradient(circle at 50% 24%, #8d42d655, transparent 64%),
          linear-gradient(165deg, #3a2066, #141942) !important;
        border-color: #8b5ed1 !important;
      }
      .farm-tab-btn.active {
        border: 2px solid #ffc64c !important;
        box-shadow:
          0 0 0 1px #ffe58f66,
          0 0 18px #ffae2b77,
          inset 0 0 18px #ffbe3826 !important;
      }
       .tab-icon { font-size: 20px; line-height: 1; filter: drop-shadow(0 3px 5px #0009) }
      .farm-tab-btn b { font-size: 10px; font-weight: 800; line-height: 1.1; color: #ffe08a }
      .farm-tab-btn:not(.active) b { color: #f2f6ff }
      .farm-tab-btn small {
        display: block; padding-right: 14px;
        font-size: 7px; line-height: 1.15; color: #b9cbe9;
      }
      .tab-chevron {
        position: absolute; right: 6px; bottom: 6px;
        width: 15px; height: 15px; border-radius: 50%;
        display: grid; place-content: center;
        border: 1px solid #8ea8dc; background: #0f1d3e;
        color: #f4f7ff; font-size: 10px; font-weight: 900; line-height: 1;
      }
      .farm-tab-btn.active .tab-chevron {
        border-color: #ffd36b; background: #3b2810; color: #ffe18c;
      }

      /* Profile Pills & Mode Card */
      .mode-profile-row {
        display: grid; grid-template-columns: max-content minmax(0, 1fr);
        gap: 7px; margin: 0 0 8px;
        padding: 7px 9px;
        border: 1px solid #4565a388; border-radius: 13px;
        background: linear-gradient(160deg, #10234b, #0b1734);
        box-shadow: inset 0 1px 0 #ffffff12;
        /* Profile and mode controls are outside the scroll viewport. */
        position: relative; z-index: 1;
      }
      .nc-profile-box {
        display: flex; align-items: center; gap: 6px; min-width: 0;
        width: max-content; max-width: 100%;
        padding-right: 7px; border-right: 1px solid #3f5d9666;
      }
      .nc-compass-icon {
        flex: none; width: 22px; height: 22px; border-radius: 50%;
        display: grid; place-content: center;
        border: 1px solid #e6b350; background: #1e2d52;
        color: #ffd773; font-size: 12px;
      }
      .nc-profile-label { color: #f2f6ff; font-size: 11px; font-weight: 700; white-space: nowrap }
      .nc-profile-select {
        flex: 0 0 70px; width: 70px; min-width: 70px; max-width: 70px;
        margin: 0 !important; padding: 5px 19px 5px 7px !important;
        border-radius: 8px !important; text-align: center !important;
        text-align-last: center !important;
        border: 1px solid #d9a943 !important;
        background: linear-gradient(180deg, #203b6c, #14264b) !important;
        color: #ffe08a !important; font-size: 11px !important; font-weight: 800 !important;
      }
      /* Keep the opened native profile list readable and consistent with the navy UI. */
      .nc-profile-select option {
        background: #14264b !important;
        color: #f2f6ff !important;
      }
      .nc-profile-select option:checked {
        background: #24518d !important;
        color: #ffe08a !important;
      }
      .mode-profile-field { display: flex; flex-direction: column; min-width: 0; gap: 3px }
      .mode-profile-label {
        display: flex; align-items: center; gap: 4px;
        color: #ffd978; font-size: 10.5px; font-weight: 800; line-height: 1.1;
      }
      .mode-profile-field select {
        margin: 0 !important; padding: 4px 26px 4px 8px !important;
        border-radius: 8px !important; border: 1px solid #6b89c4 !important;
        background: #152954 !important; color: #f4f7ff !important;
        font-size: 11px !important; font-weight: 700;
        text-align: center !important; text-align-last: center !important;
      }

      /* Map Banner Picker */
      .nc-map-banner {
        display: flex; align-items: center; gap: 9px;
        width: 100%; margin: 0 0 6px !important; padding: 6px 10px 6px 6px !important;
        border: 1.5px solid #eab34d !important; border-radius: 13px !important;
        background:
          radial-gradient(circle at 85% 50%, #ffb93822, transparent 55%),
          linear-gradient(100deg, #132852, #0d1b3b 65%, #1c284f) !important;
        box-shadow: 0 0 14px #ffb43233, inset 0 1px 0 #ffffff1a !important;
        text-align: left; cursor: pointer;
      }
      .nc-map-banner[data-map-fit="fit"] { border-color: #54d188 !important }
      .nc-map-banner[data-map-fit="hard"] { border-color: #e36868 !important }
      .nc-map-thumb {
        position: relative; flex: 0 0 66px; width: 66px; height: 48px;
        border: 1px solid #f0be59; border-radius: 9px; overflow: hidden;
        background:
          radial-gradient(circle at 72% 28%, #cce6ff 0 5px, transparent 9px),
          linear-gradient(180deg, #143269, #0b2239 65%, #163d2c 100%);
      }
      .nc-map-thumb img { width: 100%; height: 100%; object-fit: cover; object-position: center 58%; display: block }
      .nc-map-info { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 1px }
      .nc-map-caption { color: #ffd978; font-size: 10px; font-weight: 800; line-height: 1.15 }
      .nc-map-name {
        color: #fff4c8; font-size: 13px; font-weight: 800; line-height: 1.2;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .nc-map-arrow {
        flex: none; color: #ffe08a; font-size: 13px; font-weight: 900;
        transition: transform .15s ease;
      }
      .nc-map-banner[aria-expanded="true"] .nc-map-arrow { transform: rotate(180deg) }

      .map-picker-menu {
        margin-bottom: 6px; padding: 6px;
        border: 1px solid #5b7bb8; border-radius: 11px;
        background: #0c1936;
      }
      input[type="search"] {
        width: 100%; margin: 0 0 5px; padding: 6px 9px;
        border-radius: 8px; border: 1px solid #7594cf;
        background: #142750; color: #f4f7ff; font-size: 11.5px;
      }
      input[type="search"]::placeholder { color: #9ab2de }
      .map-results {
        max-height: 165px; overflow-y: auto;
        border-radius: 8px; padding: 2px; background: #091329;
      }
      .map-results button {
        display: flex; flex-direction: column; align-items: flex-start; gap: 1px;
        width: 100%; margin: 0; padding: 6px 8px !important; text-align: left;
        background: transparent; color: #f4f6fc; font-weight: 700; font-size: 11.5px;
        border-radius: 6px;
      }
      .map-results button:hover, .map-results button:focus-visible { background: #233f75 }
      .map-result-meta { color: #b8cae2; font-size: 10px; font-weight: 500 }
      .map-results button[data-map-fit="fit"] { color: #9bf5b8 }
      .map-results button[data-map-fit="hard"] { color: #ffa6a6 }
      .map-results button[data-map-fit="easy"] { color: #b5c3d9 }
      .map-result-fit { font-size: 9.5px; font-weight: 400 }
      .map-results small { display: block; padding: 5px 6px; color: #b8cae2 }
      .map-picker-actions { display: flex; gap: 5px; align-items: center; margin-top: 5px }
      .map-picker-actions select {
        flex: 1; min-width: 0; margin: 0; padding: 5px 7px;
        border-radius: 7px; border: 1px solid #6b89c4;
        background: #142750; color: #f4f7ff; font-size: 11px;
      }

      .utility-row { display: flex; gap: 6px; justify-content: flex-end; margin-top: 5px }
      .farm-spot-actions { justify-content: flex-start }
      .utility-row button, button[data-load-maps] {
        width: auto; margin: 0; padding: 5px 9px;
        border-radius: 8px; border: 1px solid #5d7cb8;
        background: linear-gradient(180deg, #213a6e, #14254a);
        color: #eef4ff; font-size: 10.5px; font-weight: 700;
      }
      .utility-row button:hover, button[data-load-maps]:hover { border-color: #ffd36e; color: #ffe396 }
      button[data-go-shop]:disabled { opacity: .55; cursor: default }
      [data-farm-spot-label] { display: block; margin-top: 4px; color: #8ff5b5; font-size: 10.5px; font-weight: 600 }

      /* Fantasy Settings Cards */
      .group {
        margin: 7px 0 4px; padding: 10px 11px;
        border: 1.5px solid #4c6da8aa; border-radius: 14px;
        background: linear-gradient(160deg, #11244ce8, #0b1633f2);
        box-shadow: inset 0 1px 0 #ffffff12, 0 5px 14px #0004;
      }
      .group-title {
        display: flex; align-items: center; gap: 6px;
        margin-bottom: 8px; padding-bottom: 5px;
        border-bottom: 1px solid #3f5d9666;
        color: #ffd978; font-size: 12px; font-weight: 800; letter-spacing: .2px;
      }
      .group label:not(.sell-threshold-row label):not(.inline-threshold-row label):not(.grade-grid label) {
        display: flex; align-items: flex-start; gap: 7px;
        margin-top: 6px; color: #eef4ff; font-size: 11.5px; line-height: 1.35; text-align: left;
      }
      .group label:not(.sell-threshold-row label):not(.inline-threshold-row label):not(.grade-grid label) > input[type="checkbox"] {
        flex: none; margin: 1px 0 0 0;
      }
      .sell-threshold-row, .inline-threshold-row {
        display: flex; align-items: center; gap: 5px; margin-top: 6px; line-height: 1.3;
      }
      .sell-threshold-row label, .inline-threshold-row label {
        display: flex; align-items: center; gap: 7px;
        flex: 1 1 auto; min-width: 0; margin-top: 0;
        color: #eef4ff; font-size: 11.5px; line-height: 1.25;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .sell-threshold-row input[type="checkbox"], .inline-threshold-row input[type="checkbox"] { flex: none; margin: 0 }
      .sell-threshold-row select, .inline-threshold-row select, .inline-threshold-row input[type="number"] {
        flex: none; width: 52px; margin: 0 0 0 auto; padding: 3px 5px;
        border-radius: 7px; border: 1px solid #6b89c4;
        background: #162b56; color: #fff;
        font-size: 11px; font-weight: 700; text-align: center;
      }
      .sell-threshold-row > span:last-child, .inline-threshold-row > span:last-child {
        flex: none; width: 26px; white-space: nowrap;
        font-size: 11px; color: #dce8ff; font-weight: 700; text-align: left;
      }

      /* Custom Blue-Glow Checkboxes */
      .settings input[type="checkbox"] {
        appearance: none; -webkit-appearance: none;
        width: 16px; height: 16px; border-radius: 5px;
        border: 1.5px solid #6b8bc7; background: #14264d;
        display: inline-grid; place-content: center; cursor: pointer;
        vertical-align: -3px;
      }
      .settings input[type="checkbox"]:checked {
        border-color: #7cc4ff;
        background: linear-gradient(180deg, #4da6ff, #226ad6);
        box-shadow: 0 0 8px #4da6ff66;
      }
      .settings input[type="checkbox"]:checked::after {
        content: "✓"; color: #fff; font-size: 11px; font-weight: 900; line-height: 1;
      }

      .sellgear { margin-top: 7px }
      .sellgear > span { display: block; color: #bed0e8; font-size: 11px; margin-bottom: 4px }
      .grade-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 10px }
      .grade-grid label {
        display: flex; align-items: center; gap: 6px; margin-top: 0;
        color: #eef4ff; font-size: 11.5px;
      }
      .grade-grid input[type="checkbox"] { flex: none; margin: 0 }

      /* Mine & Quest sections */
      section[data-mine-settings], section[data-quest-settings] {
        padding: 4px 2px; color: #eef4ff;
      }
      section[data-mine-settings] label { display: block; margin-top: 7px; font-size: 11.5px }
      section[data-mine-settings] select {
        width: 100%; margin-top: 4px; padding: 6px 8px;
        border-radius: 8px; border: 1px solid #6b89c4;
        background: #152954; color: #f4f7ff; font-size: 11.5px;
      }
      .ore-info {
        display: grid; grid-template-columns: 24px 1fr; align-items: center;
        gap: 7px; margin: 7px 0; color: #bed0e8; font-size: 11px;
      }
      .ore-icon { width: 24px; height: 24px; background-repeat: no-repeat }
      .ore-info a { color: #ffda82 }

      /* Bottom Cozy Campfire Footer */
      .nc-footer {
        flex: 0 0 auto;
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin: 4px 11px 10px; padding: 6px 10px;
        border: 1.5px solid #d49f4399; border-radius: 13px;
        background:
          radial-gradient(circle at 14% 60%, #ff8c2433, transparent 42%),
          linear-gradient(100deg, #132852, #0b1736 60%, #1b2750);
        box-shadow: inset 0 1px 0 #ffffff14, 0 4px 12px #0006;
      }
      .nc-footer-left { display: flex; align-items: center; gap: 6px; min-width: 0 }
      .nc-campfire { font-size: 18px; line-height: 1; filter: drop-shadow(0 0 8px #ff9d2e) }
      .nc-footer-msg {
        color: #ffd978; font-size: 11px; font-weight: 800;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .nc-footer-right { display: flex; align-items: center; gap: 6px; flex: none }
      .nc-footer-chibi {
        width: 26px; height: 26px; border-radius: 50%;
        border: 1.5px solid #f2ba52; object-fit: cover;
        box-shadow: 0 0 8px #ffb63655;
      }
      .nc-footer-pill {
        padding: 4px 10px; border-radius: 999px;
        border: 1px solid #6b89c4; background: #13254d;
        color: #f4f7ff; font-size: 10.5px; font-weight: 700; white-space: nowrap;
      }

      /* Dialogs */
      dialog {
        width: 460px; max-width: calc(100vw - 24px); max-height: calc(100dvh - 28px);
        background: linear-gradient(165deg, #132854, #0a1633);
        color: #f4f6fc; border: 1.5px solid #eab34d; border-radius: 14px; padding: 14px;
        box-shadow: 0 12px 34px #000b;
      }
      dialog::backdrop { background: #050b18b8 }
      dialog h2 { color: #ffd978; margin: 0 0 12px; font-size: 16px }
      dialog fieldset {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px;
        border: 1px solid #5979b8; border-radius: 8px; margin: 0 0 10px; padding: 6px 10px;
      }
      dialog legend { color: #ffd978; padding: 0 5px; font-weight: 700 }
      dialog input[type="number"], dialog select {
        width: 100%; margin: 4px 0; padding: 5px 8px;
        border-radius: 6px; border: 1px solid #7594cf;
        background: #152954; color: #f4f7ff; font: inherit;
      }
      dialog button {
        width: 100%; margin: 6px 0; padding: 7px 10px; border-radius: 8px; border: 0;
        background: linear-gradient(180deg, #ffe27c, #eba021);
        color: #2b1502; font: inherit; font-weight: 800; cursor: pointer;
      }
      .restock-edit, .restock-cancel {
        background: linear-gradient(180deg, #274174, #16284d) !important;
        color: #f4f6fc !important; border: 1px solid #6b89c4 !important;
      }
      .restock-exchange-box {
        margin: 0 0 10px; padding: 8px 10px; border: 1px solid #4869a6;
        border-radius: 9px; background: #0c1936;
      }
      .restock-exchange-toggle { display: flex; align-items: center; gap: 6px; margin: 0; font-weight: 700; color: #ffd978; cursor: pointer }
      .restock-exchange-help { display: block; margin-top: 3px; color: #bed0e8; font-size: 11px; line-height: 1.35 }
      .restock-actions { display: flex; gap: 8px }
      [data-license-dialog] iframe { display: block; border: 0; width: 100%; height: 270px }
      .farm-history { list-style: none; margin: 8px 0; padding: 0; max-height: min(45vh, 290px); overflow-y: auto }
      .farm-history li { padding: 5px 4px; border-bottom: 1px solid #61749a55; overflow-wrap: anywhere }
      .farm-history time { display: block; color: #bed0e8; font-size: 11px }
      .history-views { display: flex; gap: 5px }
      .history-views button[aria-pressed="false"] {
        background: #1a2f5c; color: #dce8ff; border: 1px solid #5979b8;
      }
      .farm-loot li { display: grid; grid-template-columns: 30px minmax(0, 1fr); align-items: center; gap: 8px }
      .farm-loot img { width: 30px; height: 30px; object-fit: contain }
      .session-summary {
        margin: 8px 0; padding: 10px 11px; border: 1px solid #4869a6;
        border-radius: 10px; background: #0c1936;
      }
      .session-summary-title { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 700; color: #ffd978; margin-bottom: 8px }
      .session-summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; font-size: 12px }
      .session-stat {
        display: flex; flex-direction: column; justify-content: center; min-height: 62px;
        padding: 8px 10px; border-radius: 8px; background: #142750; border: 1px solid #3f5d96;
      }
      .session-stat-head { display: flex; align-items: center; gap: 6px; color: #e2ecf9; font-size: 11.5px; line-height: 1.25 }
      .session-stat-emoji { flex: none; font-size: 14px; line-height: 1 }
      .session-stat-value { margin-top: 6px; color: #38d996; font-size: 15px; font-weight: 800; line-height: 1.2 }
      .session-stat-value.gold { color: #ffd466 }
      .session-stat-multi { justify-content: space-between; gap: 5px; padding: 8px 10px }
      .session-mini-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11px; line-height: 1.3; color: #e2ecf9 }
      .session-mini-label { display: inline-flex; align-items: center; gap: 5px; min-width: 0; color: #d6e4f7 }
      .session-mini-val { flex: none; font-weight: 700; color: #38d996; white-space: nowrap }
      .session-mini-val.gold { color: #ffd466 }
      .session-mini-val.warn { color: #ff7b7b }

      @media (max-width: 460px) {
        .settings { width: calc(100vw - 14px); max-width: calc(100vw - 14px); height: min(780px, calc(100dvh - 82px)); max-height: calc(100dvh - 82px) }
        .nc-banner { height: 100px; flex-basis: 100px }
        .nc-banner-title { font-size: 13px }
        .nc-hero-right { flex-basis: 118px; width: 118px }
        .farm-tab-btn { min-height: 64px; padding: 5px 4px 6px !important; gap: 2px }
      }

      /* Compact tab-aware frame: let Heal/Auto fit their content instead of
         reserving the full 780px frame. Long Map content still scrolls. */
      .settings {
        height: auto;
        max-height: calc(100dvh - 82px);
      }
      .settings-area {
        flex: 0 1 auto;
      }
      .settings-scroll {
        flex: 0 1 auto;
        max-height: min(420px, max(120px, calc(100dvh - 520px)));
      }
    </style>
    <details>
      <summary aria-label="Night Camp Helper v${version}" title="คลิกเพื่อเปิด · ลากเพื่อย้าย">
        <img src="${logo}" alt="NC Helper" draggable="false" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
        <span style="display:none;align-items:center;justify-content:center;gap:4px;color:#ffda82;font-weight:800;font-size:13px;letter-spacing:.3px">🔥 NC</span>
        <span class="nc-mini-run-indicator" data-mini-run-indicator title="บอทหยุดทำงาน" aria-label="บอทหยุดทำงาน"></span>
      </summary>
      <div class="settings">
        <div class="settings-fixed">
          <div class="nc-banner">
            <img class="nc-banner-bg" src="${bannerCampfireArt}" alt="" draggable="false">
            <div class="nc-banner-win">
              <span class="nc-power-pill" data-power-pill><span class="nc-power-dot"></span><span data-power-text>OFF</span></span>
              <button type="button" class="nc-win-btn" data-panel-collapse title="ย่อหน้าต่าง">−</button>
            </div>
</div>

          <header class="nc-hero-card">
            <div class="nc-avatar-box"><img src="${boyAvatarArt}" alt="Night Camp adventurer" draggable="false"></div>
            <div class="nc-hero-mid">
              <span class="nc-hero-name">Night Camp Helper</span>
              <span class="nc-hero-ver">v${version}</span>
              <div class="nc-ready-pill">
                <span class="nc-ready-dot">✓</span>
                <p class="header-status" role="status">พร้อม</p>
              </div>
            </div>
            <div class="nc-hero-right">
              <div class="nc-mini-top">
                <span class="bot-badge" data-bot-badge title="กดปุ่ม F2 เพื่อเริ่มหรือหยุดบอท">F2 · พร้อมเริ่ม</span>
                <button type="button" class="header-history-btn" data-history-open>◷ ประวัติ</button>
              </div>
              <button type="button" class="header-start-btn" data-start>▶ เริ่มฟาร์ม</button>
              <span class="nc-hotkey-hint">กด F2 เพื่อเริ่ม / หยุดบอท</span>
            </div>
          </header>

          <div class="license-bar">
            <span class="license-status ok" data-license-info>🕒 ใช้งานได้ถาวร</span>
            <span class="key-tier-badge permanent" data-key-tier>คีย์ถาวร</span>
            <button type="button" class="license-pill-btn" data-license-open>เปลี่ยนคีย์</button>
          </div>
        </div>

        <div class="settings-area" data-license-controls inert>
          <section data-farm-settings>
            <div class="farm-tabs" role="tablist" aria-label="หมวดตั้งค่าฟาร์ม">
              <button type="button" role="tab" class="farm-tab-btn active" data-farm-tab="map" aria-selected="true">
                <span class="tab-icon">🗺️</span>
                <b>แผนที่ &amp; ขาย</b>
                <small>เลือกแผนที่และขายของ</small>
                <span class="tab-chevron">›</span>
              </button>
              <button type="button" role="tab" class="farm-tab-btn" data-farm-tab="heal" aria-selected="false">
                <span class="tab-icon">🧪</span>
                <b>ยา &amp; ซ่อม</b>
                <small>ตั้งค่ายาและซ่อมอุปกรณ์</small>
                <span class="tab-chevron">›</span>
              </button>
              <button type="button" role="tab" class="farm-tab-btn" data-farm-tab="auto" aria-selected="false">
                <span class="tab-icon">⚙️</span>
                <b>อัตโนมัติ</b>
                <small>ตั้งค่าการทำงานอัตโนมัติ</small>
                <span class="tab-chevron">›</span>
              </button>
            </div>

            <div class="mode-profile-row">
              <div class="nc-profile-box" title="แยกการตั้งค่าของแต่ละไอดีเกม เปลี่ยนโปรไฟล์แล้วหน้าเกมจะรีเฟรชหนึ่งครั้ง">
                <span class="nc-compass-icon">👑</span>
                <span class="nc-profile-label">โปรไฟล์</span>
                <select data-profile class="nc-profile-select" aria-label="เลือกโปรไฟล์">
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </div>
              <div class="mode-profile-field">
                <span class="mode-profile-label">📍 โหมด</span>
                <select data-mode aria-label="โหมด">
                  <option value="farm">ฟาร์มมอนสเตอร์</option>
                  <option value="mine">ขุดแร่</option>
                  <option value="quest">ออโต้เควสเนื้อเรื่อง</option>
                </select>
              </div>
            </div>
          </section>

          <div class="settings-scroll">
            <div class="farm-scroll-body">
              <div class="farm-tab-panel" data-farm-tab-panel="map">
                <button type="button" class="nc-map-banner" data-map-picker aria-expanded="false" aria-controls="nightcamp-map-picker">
                  <span class="nc-map-thumb">
                    <img src="${mapPreviewArt}" alt="" draggable="false">
                  </span>
                  <span class="nc-map-info">
                    <span class="nc-map-caption">แผนที่ฟาร์ม</span>
                    <span class="nc-map-name" data-map-picker-name>เลือกแมพฟาร์ม</span>
                  </span>
                  <span class="nc-map-arrow">⌄</span>
                </button>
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
                  <button type="button" data-go-shop title="วาร์ปกลับ Forest Camp 20 เหรียญ แล้วเดินไปร้าน Uncle Coco">วาร์ปกลับแคมป์</button>
                  <button type="button" data-clear-farm-spot hidden>ลบจุด</button>
                </div>
                <small data-farm-spot-label hidden></small>
                <div class="group">
                  <div class="group-title">💰 การขาย</div>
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
                  <div class="group-title">🧪 ยา &amp; ซ่อม</div>
                  <div class="inline-threshold-row" title="เมื่อความทนอาวุธที่ใส่อยู่ถึงเกณฑ์ จะวาร์ปกลับค่ายไปซ่อม (และขายของถ้าเปิด 'ขายของทุกครั้งที่กลับแคมป์') แล้วกลับมาฟาร์มจุดเดิม"><label><input type="checkbox" data-auto-repair> ซ่อมเมื่ออาวุธเหลือ</label> <select data-repair-threshold><option value="90">90</option><option value="20">20</option><option value="15">15</option><option value="10">10</option></select><span>%</span></div>
                  <label><input type="checkbox" data-travel-heal> ใช้ยาแดงระหว่างทางเมื่อ HP เหลือ 50%</label>
                  <label class="restock-toggle"><input type="checkbox" data-restock> วาร์ปกลับค่ายเติมยาอัตโนมัติ</label>
                  <div class="utility-row">
                    <button type="button" data-restock-edit class="restock-edit">⚗️ ตั้งค่าเติมยา</button>
                  </div>
                </div>
              </div>

              <div class="farm-tab-panel" data-farm-tab-panel="auto" hidden>
                <div class="group">
                  <div class="group-title">🔧 ตั้งค่าการทำงาน</div>
                  <label title="ใช้เหรียญตามราคาที่เกมแสดง ถ้าวาร์ปไม่ได้จะเดิน"><input type="checkbox" data-farm-warp> วาร์ปไปแมพฟาร์มเมื่อทำได้</label>
                  <label title="เมื่อถึงคิวกลับแคมป์ (ยาต่ำหรืออาวุธใกล้พัง) จะซ่อม → เติมยา → ขายขยะให้หมด ครบชุดก่อนวาร์ปกลับฟาร์มจุดเดิม ต้องเปิด 'วาร์ปกลับค่ายเติมยาอัตโนมัติ' ด้วย"><input type="checkbox" data-camp-routine> ทำกิจวัตรที่แคมป์ครบชุดก่อนออกฟาร์ม</label>
                  <label><input type="checkbox" data-auto-restart> เริ่มใหม่เมื่อบอทหยุดเอง</label>
                  <div class="inline-threshold-row" title="เมื่อตัวละครล้มครบตามจำนวนรอบที่กำหนด บอทจะหยุดทำงานอัตโนมัติ"><label><input type="checkbox" data-stop-on-death> หยุดเมื่อตายครบ</label> <input type="number" data-max-deaths min="1" max="999" step="1" value="3"><span>รอบ</span></div>
                  <div class="inline-threshold-row" title="ถ้าสถานะในแผงไม่เปลี่ยนนานเกินเวลาที่ตั้ง (อาจค้าง) จะเล่นเสียงเตือนและหยุดบอท เพื่อให้มาตรวจ"><label><input type="checkbox" data-watchdog> เตือนเมื่อค้างเกิน</label> <select data-watchdog-min><option value="3">3</option><option value="5">5</option><option value="10">10</option></select><span>นาที</span></div>
                </div>
              </div>
            </div>

          <section data-mine-settings hidden>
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

          <section data-quest-settings hidden>
            <p>ใช้ Quest AUTO ของเกม เมื่อเควสให้แจกแต้มจะรีเซ็ต แล้วลง STR ก่อน AGI</p>
          </section>
          </div>
        </div>

        <footer class="nc-footer">
          <div class="nc-footer-left">
            <span class="nc-campfire" aria-hidden="true">🔥</span>
            <span class="nc-footer-msg">สนุกกับการผจญภัยนะครับ!</span>
          </div>
          <div class="nc-footer-right">
            <img class="nc-footer-chibi" src="${boyAvatarArt}" alt="" draggable="false">
            <span class="nc-footer-pill">Night Camp Helper 🧡</span>
          </div>
        </footer>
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
        <h2 id="restock-title">ตั้งค่าเติมยาอัตโนมัติ (ซื้อจาก Uncle Coco)</h2>
        <div class="restock-exchange-box">
          <label class="restock-exchange-toggle">
            <input type="checkbox" data-brew-before-buy>
            <span>แลกยาก่อนซื้อ (ถ้ามีวัตถุดิบพอ)</span>
          </label>
          <small class="restock-exchange-help">ไม่ติ๊ก = ซื้อยาจาก Uncle Coco ตามปกติ · ติ๊ก = แลกยาให้ครบตามจำนวนก่อน ถ้าวัตถุดิบไม่พอจะซื้อเพิ่มให้ครบ</small>
        </div>
        <section data-purchase-settings>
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
  const brewBeforeBuyToggle = root.querySelector('[data-brew-before-buy]');
  const purchaseSettingsSection = root.querySelector('[data-purchase-settings]');
  const restockError = root.querySelector('[data-restock-error]');
  const purchaseFields = potionColors.map((_, index) => Object.fromEntries(
    ['size', 'threshold', 'quantity'].map(name => [name,
      root.querySelector(`[data-purchase-potion="${index}"] [name="${name}"]`)])));
  const startButton = root.querySelector('[data-start]');

  // Keep the banner power indicator in sync after both controls are initialized.
  const powerPill = root.querySelector('[data-power-pill]');
  const powerText = root.querySelector('[data-power-text]');
  const miniRunIndicator = root.querySelector('[data-mini-run-indicator]');
  const syncPowerPill = () => {
    const isRunning = Boolean(
      startButton?.classList.contains('running') || botBadge?.classList.contains('running')
    );
    if (powerPill) powerPill.classList.toggle('running', isRunning);
    if (powerText) powerText.textContent = isRunning ? 'ON' : 'OFF';
    if (miniRunIndicator) {
      miniRunIndicator.classList.toggle('running', isRunning);
      const label = isRunning ? 'บอทกำลังทำงาน' : 'บอทหยุดทำงาน';
      miniRunIndicator.title = label;
      miniRunIndicator.setAttribute('aria-label', label);
    }
  };
  if (botBadge && typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncPowerPill).observe(botBadge, {
      attributes: true,
      attributeFilter: ['class']
    });
  }
  if (startButton && typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncPowerPill).observe(startButton, {
      attributes: true,
      attributeFilter: ['class']
    });
  }
  syncPowerPill();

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
  restockEdit.hidden = false;
  profileSelect.value = String(activeProfile);
  const collapseBtn = root.querySelector('[data-panel-collapse]');
  const closeBtn = root.querySelector('[data-panel-close]');
  for (const btn of [collapseBtn, closeBtn]) {
    btn?.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      disclosure.open = false;
    });
  }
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
        restockEnabled, brewBeforeBuy, restockMethod: brewBeforeBuy ? 'brew' : 'buy',
        restockSettings, purchaseSettings, minimumPotionsBeforeSale,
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
  function showRestockSettings() {
    brewBeforeBuyToggle.checked = brewBeforeBuy;
    for (const [index, fields] of purchaseFields.entries()) {
      for (const [name, field] of Object.entries(fields)) field.value = String(purchaseSettings[index][name]);
    }
    restockError.hidden = true;
    restockDialog.showModal();
  }
  restockToggle.addEventListener('change', () => {
    if (restockToggle.checked) showRestockSettings();
    else {
      restockEnabled = false;
      restockEdit.hidden = false;
      saveSettings();
    }
  });
  restockEdit.addEventListener('click', showRestockSettings);
  restockDialog.addEventListener('close', () => {
    restockToggle.checked = restockEnabled;
    restockEdit.hidden = false;
  });
  for (const type of ['keydown', 'keyup']) {
    restockDialog.addEventListener(type, event => event.stopPropagation());
  }
  root.querySelector('[data-restock-cancel]').addEventListener('click', () => restockDialog.close());
  restockForm.addEventListener('submit', event => {
    event.preventDefault();
    const settings = purchaseFields.map(fields => ({
      size: fields.size.value,
      threshold: Number(fields.threshold.value),
      quantity: Number(fields.quantity.value)
    }));
    const valid = settings.some(potion => potion.size !== 'off') && settings.every(({ size, threshold, quantity }) =>
      ['off', 'S', 'M', 'L'].includes(size) &&
      Number.isSafeInteger(threshold) && threshold >= 0 &&
      Number.isSafeInteger(quantity) && quantity > 0 && quantity <= shopQuantityLimit);
    if (!valid) {
      restockError.textContent = 'เลือกขนาดยาอย่างน้อยหนึ่งชนิดและตรวจจำนวนที่ตั้งไว้';
      restockError.hidden = false;
      return;
    }
    brewBeforeBuy = brewBeforeBuyToggle.checked;
    purchaseSettings = settings;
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
    // Keep the profile/mode selector visible in every mode. Only hide the
    // farm-specific tabs and their content when mining or quest mode is active.
    const isFarmMode = modeSelect.value === 'farm';
    farmSettings.hidden = false;
    const farmTabs = root.querySelector('.farm-tabs');
    const farmScrollBody = root.querySelector('.farm-scroll-body');
    if (farmTabs) farmTabs.hidden = !isFarmMode;
    if (farmScrollBody) farmScrollBody.hidden = !isFarmMode;
    mineSettings.hidden = modeSelect.value !== 'mine';
    questSettings.hidden = modeSelect.value !== 'quest';
  }

  const mapSelector = '#sq [data-sq="map"]';
  const shopWindowKeys = ['shop', 'shopbag', 'store', 'bag', 'equip'];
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
    const mapPickerNameEl = mapPicker.querySelector('[data-map-picker-name]');
    if (mapPickerNameEl) mapPickerNameEl.textContent = mapSelect.value || 'เลือกแมพฟาร์ม';
    else mapPicker.textContent = mapSelect.value || 'เลือกแมพฟาร์ม';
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

    let openedBagForGrade = false;
    try {
      // The sell row shows no grade bar, so read each item's grade from the bag grid.
      const gearButton = () => document.querySelector('button[data-k^="c:"]');
      if (!gearButton()) {
        try {
          await openWindow(signal, 'I', gearButton);
          openedBagForGrade = true;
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
    } finally {
      if (openedBagForGrade || gameWindow('bag') || gameWindow('equip')) {
        try { closeWindow(signal, 'bag'); } catch {}
        try { closeWindow(signal, 'equip'); } catch {}
      }
    }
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
    signal, quietMs: 700, shortcutIfCloseMissing: true,
    failure: 'ปิดหน้า Repair ไม่สำเร็จ · หยุดก่อนเดินกลับแมพฟาร์ม'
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
    shortcutIfCloseMissing = false, failure = 'ปิดหน้าต่าง Crafting ไม่สำเร็จ' } = {}) {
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
          const close = visible('button[data-sqb="close"]', panel);
          const canvas = visible('canvas#view');
          // Repair can occasionally render without a usable X button. In that
          // case, use the game's Y shortcut once, then keep verifying closure.
          const shouldUseShortcut = canvas && !triedShortcut &&
            (clickedClose || (shortcutIfCloseMissing && !close));
          if (shouldUseShortcut) {
            triedShortcut = true;
            await nightCampMining.holdKeys(canvas, ['y'], 55, signal);
            nextCloseAt = performance.now() + 700;
          } else if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
            press(signal, close, 'กดปิดหน้า Crafting ไม่ได้');
            clickedClose = true;
            nextCloseAt = performance.now() + 700;
          } else {
            // Do not spin or assume success when the close control is absent/disabled.
            nextCloseAt = now + 300;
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
      await buyPotionsAtCamp(signal, { potions: fallbackPotions }, sellToggle.checked, runStep);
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
    const isBuyingPotions = () => !brewBeforeBuy;
    const counts = farmPotions.map(() => ({ badge: null, text: '' }));
    // A potion the player set to "ข้ามยาชนิดนี้" is ignored, so running out never forces a camp trip.
    const potionSkipped = index => restockEnabled && purchaseSettings[index]?.size === 'off';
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
    const getLowPotions = () => purchaseSettings
      .map((potion, index) => ({
        ...potion,
        index,
        times: restockSettings[index]?.times || 1
      }))
      .filter(potion => {
        if (potion.size === 'off') return false;
        const stock = potionStock(potion);
        return stock !== null && stock <= potion.threshold;
      });
    const checkFarmNeeds = () => {
      if (run?.signal === signal && hasCharacterSelectLobby()) throw new ReconnectRequested('หลุดไปหน้าเลือกตัวละคร');
      if (healthRatio({ hudOnly: true }) === 0) throw new CharacterDown('ตัวละครล้ม');
      checkAlive(signal);
      salePending ||= getShouldSell() && ((weight() ?? 0) >= sellThresholdRatio() || Boolean(weightPrompt()));
      const campRoutineOn = campRoutineToggle.checked;
      const shortage = potionShortage();
      if (restockEnabled) {
        const potions = getLowPotions();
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
        const potions = getLowPotions();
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
    startButton.textContent = busy ? '■ หยุดฟาร์ม' : '▶ เริ่มฟาร์ม';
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
