const DEFAULT_SECRET = "f22ca0f926da022cfa3199782251b153";
const EPOCH_2026_MS = 1767225600 * 1000;
const DAY_MS = 86400 * 1000;
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PERMANENT_WINDOW_MS = 3650 * DAY_MS;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function encodeBase32Int(num, length) {
  const chars = new Array(length);
  let v = num >>> 0;
  for (let i = length - 1; i >= 0; i--) {
    chars[i] = ALPHABET[v & 31];
    v >>>= 5;
  }
  return chars.join('');
}

function decodeBase32Int(str) {
  let val = 0;
  for (let i = 0; i < str.length; i++) {
    const idx = ALPHABET.indexOf(str[i]);
    if (idx === -1) return -1;
    val = (val * 32 + idx) >>> 0;
  }
  return val >>> 0;
}

async function computeSig(secret, body) {
  const enc = new TextEncoder();
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const macBuf = await crypto.subtle.sign('HMAC', hmacKey, enc.encode(body));
  const macInt = new DataView(macBuf).getUint32(0, false) >>> 2;
  return encodeBase32Int(macInt, 6);
}

async function verifyAndParseKey(rawKey, secret, nowMs) {
  if (!rawKey || typeof rawKey !== 'string') {
    return { valid: false, code: 'invalid_key' };
  }
  const clean = rawKey.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean.startsWith('NC') || clean.length !== 14) {
    return { valid: false, code: 'invalid_format' };
  }

  const raw12 = clean.slice(2);
  const body = raw12.slice(0, 6);
  const sig = raw12.slice(6, 12);

  const expectedSig = await computeSig(secret, body);
  if (sig !== expectedSig) {
    return { valid: false, code: 'invalid_signature' };
  }

  const packed = decodeBase32Int(body);
  if (packed < 0) {
    return { valid: false, code: 'invalid_payload' };
  }

  const flag = (packed >>> 29) & 1;
  const expDays = (packed >>> 15) & 0x3fff;
  const normalizedKey = `NC-${raw12.slice(0, 4)}-${raw12.slice(4, 8)}-${raw12.slice(8, 12)}`;

  if (flag === 1) {
    return { valid: true, normalizedKey, kind: 'permanent', days: 0 };
  }

  const nowDayIdx = Math.floor((nowMs - EPOCH_2026_MS) / DAY_MS);
  const days = Math.max(1, expDays - nowDayIdx - 1);
  return { valid: true, normalizedKey, kind: 'day', days };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/') {
      return json({ ok: true, service: 'nightcamp-license', cors: 'enabled' });
    }

    if (request.method !== 'POST') {
      return json({ active: false, code: 'method_not_allowed' }, 405);
    }

    if (!env.LICENSES_KV) {
      return json({ active: false, code: 'server_misconfigured' }, 500);
    }

    const secret = env.HMAC_SECRET || DEFAULT_SECRET;

    let bodyData = {};
    try {
      bodyData = await request.json();
    } catch {
      return json({ active: false, code: 'invalid_json' }, 400);
    }

    const rawKey = bodyData.key || bodyData.licenseKey || '';
    const device = String(bodyData.device || bodyData.deviceId || '').trim();

    if (!device) {
      return json({ active: false, code: 'missing_device' }, 400);
    }

    const now = Date.now();
    const parsed = await verifyAndParseKey(rawKey, secret, now);
    if (!parsed.valid) {
      return json({ active: false, code: parsed.code, debug: { key: parsed.normalizedKey || rawKey } }, 400);
    }

    const kvKey = `lic:${parsed.normalizedKey}`;
    const record = await env.LICENSES_KV.get(kvKey, { type: 'json' });

    if (url.pathname === '/activate') {
      if (record) {
        if (record.revoked) {
          return json({ active: false, code: 'revoked' });
        }
        if (record.device !== device) {
          return json({ active: false, code: 'key_already_used' });
        }
        if (record.kind === 'day' && now >= record.expires) {
          return json({ active: false, code: 'expired' });
        }
        const deadline = record.kind === 'permanent' ? now + PERMANENT_WINDOW_MS : record.expires;
        return json({
          active: true,
          key: parsed.normalizedKey,
          kind: record.kind,
          expires: Math.floor(deadline / 1000),
          deadline,
          deadlineCode: 'expired',
        });
      }

      const expires = parsed.kind === 'permanent'
        ? now + PERMANENT_WINDOW_MS
        : now + parsed.days * DAY_MS;

      const newRecord = {
        key: parsed.normalizedKey,
        kind: parsed.kind,
        days: parsed.days,
        device,
        activatedAt: now,
        expires,
        revoked: false,
      };

      await env.LICENSES_KV.put(kvKey, JSON.stringify(newRecord));

      return json({
        active: true,
        key: newRecord.key,
        kind: newRecord.kind,
        expires: Math.floor(expires / 1000),
        deadline: expires,
        deadlineCode: 'expired',
      });
    }

    if (url.pathname === '/status') {
      if (!record) return json({ active: false, code: 'key_not_activated' });
      if (record.revoked) return json({ active: false, code: 'revoked' });
      if (record.device !== device) return json({ active: false, code: 'key_already_used' });
      if (record.kind === 'day' && now >= record.expires) {
        return json({ active: false, code: 'expired' });
      }

      const deadline = record.kind === 'permanent' ? now + PERMANENT_WINDOW_MS : record.expires;
      return json({
        active: true,
        key: parsed.normalizedKey,
        kind: record.kind,
        expires: Math.floor(deadline / 1000),
        deadline,
        deadlineCode: 'expired',
      });
    }

    return json({ active: false, code: 'not_found' }, 404);
  },
};
