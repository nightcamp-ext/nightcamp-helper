# NightCampExt

## Structure
- `extension/` — Chrome extension files (`Night Camp Helper`) loaded via `chrome://extensions` (`Load unpacked`).
- `server-and-keygen/` — Cloudflare Worker (`worker.js`) and key generator (`keygen.html`). Keep `HMAC_SECRET` in Cloudflare Worker Secrets, not in public code.

## Setup
1. Set `HMAC_SECRET` in Cloudflare Worker (`Settings -> Variables and Secrets`) and deploy `worker.js`.
2. Verify `apiUrl` in `extension/license-config.js`.
3. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `extension` folder.