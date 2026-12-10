// Netlify Functions 單元測試（Node 22.18+／23.6+ 內建 TypeScript type stripping，可直接 import .mts）
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'test-key';
process.env.URL = 'https://kenya.example.netlify.app';
delete process.env.ALLOWED_EMAILS;

const realFetch = globalThis.fetch;
let geminiCalls = [];
let geminiMode = 'ok';
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('generativelanguage.googleapis.com')) {
    geminiCalls.push({ url: u, headers: opts.headers, body: JSON.parse(opts.body) });
    if (geminiMode === 'timeout') { const e = new Error('timeout'); e.name = 'TimeoutError'; throw e; }
    if (geminiMode === '429') return new Response('quota', { status: 429 });
    const reqText = JSON.stringify(JSON.parse(opts.body));
    const out = reqText.includes('inlineData')
      ? { date: '2027-01-18', vendor: 'Naivas', items: ['Bread'], item: 'Naivas 食品', currency: 'KES', amount: 1200 }
      : reqText.includes('條列') ? { summary: '- 重點一' }
        : { dateFrom: '2026-12-09', dateTo: '', keywords: ['會議', 1, '紀錄'], folder: 'meeting', explain: '昨天的會議' };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }), { status: 200 });
  }
  if (u.includes('oauth2/v3/tokeninfo')) {
    const ok = u.includes('good-token');
    return new Response(JSON.stringify({ aud: 'cid', email: 'member@x.com', email_verified: 'true', expires_in: '3000' }), { status: ok ? 200 : 400 });
  }
  return realFetch(url, opts);
};

const { default: search } = await import('../netlify/functions/gemini-search.mts');
const { default: ocr } = await import('../netlify/functions/ocr-receipt.mts');

const req = (body, { method = 'POST', origin, auth, type = 'application/json' } = {}) => new Request('https://kenya.example.netlify.app/.netlify/functions/gemini-search', {
  method,
  headers: { 'Content-Type': type, ...(origin ? { Origin: origin } : {}), ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
  body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
});
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null), headers: r.headers });

// 方法、格式
assert.equal((await search(req(null, { method: 'GET' }))).status, 405);
assert.equal((await j(await search(req('{oops')))).status, 400);
assert.equal((await search(req([1, 2]))).status, 400);
assert.equal((await search(req({ query: 'x' }, { type: 'text/plain' }))).status, 415);
assert.equal((await search(req({ action: 'nope', query: 'x' }))).status, 400);
assert.equal((await search(req({ action: 'parse', query: '' }))).status, 400);

// CORS
assert.equal((await search(req({ query: 'x' }, { origin: 'https://evil.example' }))).status, 403);
const pre = await search(new Request('https://kenya.example.netlify.app/.netlify/functions/gemini-search', { method: 'OPTIONS', headers: { Origin: 'https://kenya.example.netlify.app' } }));
assert.equal(pre.status, 204);
assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://kenya.example.netlify.app');

// parse 成功：清理型別、金鑰走 header 不在 URL
let r = await j(await search(req({ action: 'parse', query: '昨天肯亞短宣開會資料', today: '2026-12-10', folders: [{ key: 'meeting', label: '4-1' }] })));
assert.equal(r.status, 200);
assert.deepEqual(r.body, { dateFrom: '2026-12-09', dateTo: '2026-12-09', keywords: ['會議', '紀錄'], folder: 'meeting', explain: '昨天的會議' });
assert.equal(geminiCalls.at(-1).headers['x-goog-api-key'], 'test-key');
assert.ok(!geminiCalls.at(-1).url.includes('test-key'));
assert.equal(r.headers.get('Cache-Control'), 'no-store');

// summarize
r = await j(await search(req({ action: 'summarize', query: '會議', docs: [{ name: 'a', text: 'b' }] })));
assert.deepEqual(r.body, { summary: '- 重點一' });

// OCR
r = await j(await ocr(req({ imageBase64: 'QUJD', mimeType: 'image/jpeg' })));
assert.equal(r.status, 200);
assert.equal(r.body.currency, 'KES');
assert.equal((await ocr(req({ imageBase64: '' }))).status, 400);

// 錯誤狀態
geminiMode = 'timeout';
r = await j(await search(req({ action: 'parse', query: 'x' })));
assert.equal(r.status, 504); assert.match(r.body.error, /逾時/);
geminiMode = '429';
r = await j(await search(req({ action: 'parse', query: 'x' })));
assert.equal(r.status, 429);
geminiMode = 'ok';

// 隊員驗證
process.env.ALLOWED_EMAILS = 'member@x.com';
process.env.GOOGLE_CLIENT_ID = 'cid';
assert.equal((await search(req({ action: 'parse', query: 'x' }))).status, 401);
assert.equal((await search(req({ action: 'parse', query: 'x' }, { auth: 'bad-token' }))).status, 401);
assert.equal((await search(req({ action: 'parse', query: 'x' }, { auth: 'good-token' }))).status, 200);

// 金鑰缺漏
delete process.env.GEMINI_API_KEY;
r = await j(await search(req({ action: 'parse', query: 'x' }, { auth: 'good-token' })));
assert.equal(r.status, 500); assert.match(r.body.error, /GEMINI_API_KEY/);

console.log('netlify functions: all tests passed');
