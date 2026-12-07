/* NightCampExt v1.0.9 Online License Config */
/* ย้าย HMAC Secret ไปเก็บใน Cloudflare Worker Secret แล้ว เพื่อป้องกันการแกะโค้ดสร้างคีย์เอง */
globalThis.nightCampLicenseConfig = {
  apiUrl: 'https://nightcamp-license.akiminecmtc.workers.dev'
};
