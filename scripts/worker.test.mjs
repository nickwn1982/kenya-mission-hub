// Worker 單元測試：以假 fetch 模擬 Gemini / tokeninfo
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';

const env = { ALLOWED_ORIGINS: 'https://app.test', GEMINI_API_KEY: 'k', ALLOWED_EMAILS: 'a@x.com', GOOGLE_CLIENT_ID: 'cid' };
let lastGemini;
globalThis.fetch = async (url, opts) => {
  url = String(url);
  if (url.includes('tokeninfo')) {
    const ok = url.includes('good');
    return new Response(JSON.stringify(ok ? { aud: 'cid', email: 'a@x.com', email_verified: 'true', expires_in: 3000 } : {}), { status: ok ? 200 : 400 });
  }
  lastGemini = JSON.parse(opts.body);
  const isOcr = lastGemini.contents[0].parts.some((p) => p.inlineData);
  const out = isOcr ? { date: '2026-12-08', item: '色紙', currency: 'TWD', amount: 120 } : { dateFrom: '2026-12-07', dateTo: '', keywords: ['開會'], folder: 'meeting', explain: 'x' };
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }));
};
const call = (path, body, { origin = 'https://app.test', token = 'good' } = {}) => worker.fetch(new Request(`https://w.dev${path}`, {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
}), env);

let r = await call('/api/nl-search', { action: 'parse', query: '昨天開會資料', today: '2026-12-08' });
assert.equal(r.status, 200); let j = await r.json();
assert.equal(j.dateFrom, '2026-12-07'); assert.equal(j.dateTo, '2026-12-07'); assert.equal(j.folder, 'meeting');
assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://app.test');

r = await call('/api/ocr-receipt', { imageBase64: 'AAAA', mimeType: 'image/jpeg' });
j = await r.json(); assert.equal(j.amount, 120); assert.equal(j.currency, 'TWD');

r = await call('/api/nl-search', { query: 'x' }, { origin: 'https://evil.test' }); assert.equal(r.status, 403);
r = await call('/api/nl-search', { query: 'x' }, { token: 'bad' }); assert.equal(r.status, 401);
r = await worker.fetch(new Request('https://w.dev/api/nl-search', { method: 'OPTIONS', headers: { Origin: 'https://app.test' } }), env); assert.equal(r.status, 204);
console.log('worker tests: 6 passed');
