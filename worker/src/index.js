/**
 * Kenya Mission Hub — AI Proxy (Cloudflare Worker)
 * 端點：POST /api/nl-search（action: parse | summarize）、POST /api/ocr-receipt
 * 機密（wrangler secret put）：GEMINI_API_KEY、ALLOWED_EMAILS（逗號分隔隊員 Gmail）
 * 變數（wrangler.toml [vars]）：ALLOWED_ORIGINS、GOOGLE_CLIENT_ID、GEMINI_MODEL
 */
const MAX_BODY = 3 * 1024 * 1024;
const tokenCache = new Map(); // access_token -> { email, exp }

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : 'null',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: okOrigin ? 204 : 403, headers: cors });
    if (!okOrigin) return json({ error: 'origin not allowed' }, 403);
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
    if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'payload too large' }, 413);

    // 只允許隊員：驗證前端帶來的 Google Access Token（ALLOWED_EMAILS 未設定時略過，僅供開發）
    if (env.ALLOWED_EMAILS) {
      const who = await verifyGoogle(req.headers.get('Authorization'), env);
      if (!who) return json({ error: 'unauthorized' }, 401);
    }

    const url = new URL(req.url);
    let body;
    try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
    try {
      if (url.pathname === '/api/nl-search') {
        if (body.action === 'summarize') return json(await summarize(body, env));
        return json(await parse(body, env));
      }
      if (url.pathname === '/api/ocr-receipt') return json(await ocr(body, env));
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: String(e.message || e).slice(0, 300) }, 502);
    }
  },
};

async function verifyGoogle(auth, env) {
  const t = (auth || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const hit = tokenCache.get(t);
  if (hit && hit.exp > Date.now()) return hit.email;
  const r = await fetch(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(t)}`);
  if (!r.ok) return null;
  const info = await r.json();
  const emails = env.ALLOWED_EMAILS.split(',').map((s) => s.trim().toLowerCase());
  if (env.GOOGLE_CLIENT_ID && info.aud !== env.GOOGLE_CLIENT_ID) return null;
  if (info.email_verified !== 'true' || !emails.includes(String(info.email).toLowerCase())) return null;
  tokenCache.set(t, { email: info.email, exp: Date.now() + Math.min(Number(info.expires_in || 300), 600) * 1000 });
  return info.email;
}

async function gemini(env, parts, schema, temperature = 0.1) {
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY not set');
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature, responseMimeType: 'application/json', ...(schema ? { responseSchema: schema } : {}) },
    }),
  });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const data = await r.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '{}';
  return JSON.parse(text);
}

async function parse({ query, today, folders = [] }, env) {
  if (!query || query.length > 200) throw new Error('invalid query');
  const prompt = `你是 2027 巴拿巴肯亞短宣隊 Google Drive 搜尋助理。今天是 ${today}（Asia/Taipei）。
把使用者的自然語言查詢轉成 Drive 搜尋條件：
- dateFrom/dateTo：YYYY-MM-DD，相對日期（昨天、上週、12/7）要換算；沒有日期就給空字串。
- keywords：最多 4 個檔名/內文關鍵字，去掉「肯亞」「短宣」「資料」「檔案」等泛用詞與日期詞。
- folder：從 [${folders.map((f) => `${f.key}=${f.label}`).join('; ')}; receiptPre=5-2 行前收據; receiptLocal=5-3 肯亞當地單據] 擇一 key，無法判斷給空字串。
- explain：一句繁體中文說明你的解析。
查詢：「${query}」`;
  const r = await gemini(env, [{ text: prompt }], {
    type: 'OBJECT',
    properties: { dateFrom: { type: 'STRING' }, dateTo: { type: 'STRING' }, keywords: { type: 'ARRAY', items: { type: 'STRING' } }, folder: { type: 'STRING' }, explain: { type: 'STRING' } },
    required: ['keywords'],
  });
  const d = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : null);
  return { dateFrom: d(r.dateFrom), dateTo: d(r.dateTo) || d(r.dateFrom), keywords: (r.keywords || []).slice(0, 4), folder: r.folder || null, explain: r.explain || '' };
}

async function summarize({ query, docs = [] }, env) {
  const material = docs.slice(0, 3).map((d, i) => `【文件${i + 1}】${d.name}\n${String(d.text || '').slice(0, 4000)}`).join('\n\n');
  const r = await gemini(env, [{ text: `使用者查詢：「${query}」。請以繁體中文、條列 3–6 點（每點 30 字內）整理以下文件中與查詢最相關的重點（決議、待辦、負責人、日期）。只根據文件內容，不要杜撰。\n\n${material}` }],
    { type: 'OBJECT', properties: { summary: { type: 'STRING' } }, required: ['summary'] }, 0.2);
  return { summary: r.summary || '' };
}

async function ocr({ imageBase64, mimeType = 'image/jpeg' }, env) {
  if (!imageBase64 || imageBase64.length > MAX_BODY) throw new Error('invalid image');
  const r = await gemini(env, [
    { inlineData: { mimeType, data: imageBase64 } },
    { text: `這是一張在台灣或肯亞的收據／發票照片，請辨識後回傳 JSON：
- date：交易日期 YYYY-MM-DD（民國年 +1911 換算西元；看不到給空字串）
- vendor：店家名稱（通常印在最上方，例如「大龍五金食品大賣場」「嘉義肉飯」）
- items：購買品名陣列（照片上有明細才填，最多 5 個；沒有明細給空陣列）
- item：品項摘要，繁體中文 20 字內。規則：有品名就概括品名（例「色紙、膠水等文具」）；沒有品名就寫「店家名稱＋推測用途」（例「嘉義肉飯 餐費」「大龍五金 五金/日用品」）。絕對不要填「電子發票證明聯」「收據」「發票」這類單據標題。
- currency：TWD、KES、USD 三選一（Ksh/KSh/KES→KES；NT$/元/台幣/總計$ 於台灣發票→TWD）
- amount：應付總額數字（不含千分位）` },
  ], {
    type: 'OBJECT',
    properties: {
      date: { type: 'STRING' }, vendor: { type: 'STRING' }, items: { type: 'ARRAY', items: { type: 'STRING' } },
      item: { type: 'STRING' }, currency: { type: 'STRING', enum: ['TWD', 'KES', 'USD'] }, amount: { type: 'NUMBER' },
    },
    required: ['item', 'currency', 'amount'],
  });
  return r;
}
