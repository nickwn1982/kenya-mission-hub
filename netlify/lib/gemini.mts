// Netlify Functions 共用：CORS、隊員 Token 驗證、Gemini 呼叫（自 worker/src/index.js 移植）
// 金鑰只從 process.env.GEMINI_API_KEY 讀取，不會進前端 bundle。

export const MAX_BODY = 3 * 1024 * 1024;
const GEMINI_TIMEOUT_MS = 9000; // Netlify 同步函式預設 10 秒上限，留 1 秒回應錯誤

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const env = (k: string): string => (process.env[k] || '').trim();

function allowedOrigins(): string[] {
  const list = env('ALLOWED_ORIGINS').split(',').map((s) => s.trim()).filter(Boolean);
  // Netlify 內建：正式網址、該次部署網址（含 deploy preview）
  for (const k of ['URL', 'DEPLOY_PRIME_URL', 'DEPLOY_URL']) if (env(k)) list.push(env(k));
  return list;
}

/** 同源請求（瀏覽器可能不帶 Origin）一律放行；跨來源需在白名單 */
export function corsHeaders(req: Request): { headers: Record<string, string>; ok: boolean } {
  const origin = req.headers.get('Origin') || '';
  const selfOrigin = new URL(req.url).origin;
  const ok = !origin || origin === selfOrigin || allowedOrigins().includes(origin);
  return {
    ok,
    headers: {
      'Access-Control-Allow-Origin': ok && origin ? origin : selfOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  };
}

export function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** 方法、來源、大小、隊員身分、JSON 格式檢查；通過回傳 body */
export async function guard(req: Request): Promise<{ body: Record<string, unknown>; headers: Record<string, string> } | Response> {
  const { headers, ok } = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers });
  if (!ok) return json({ error: 'origin not allowed' }, 403, headers);
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405, { ...headers, Allow: 'POST, OPTIONS' });
  if (!(req.headers.get('Content-Type') || '').includes('application/json')) return json({ error: 'content-type must be application/json' }, 415, headers);
  if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'payload too large' }, 413, headers);

  // 只允許隊員：驗證前端帶來的 Google Access Token（ALLOWED_EMAILS 未設定時略過，僅供本機開發）
  if (env('ALLOWED_EMAILS')) {
    const who = await verifyGoogle(req.headers.get('Authorization'));
    if (!who) return json({ error: 'unauthorized' }, 401, headers);
  }

  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'payload too large' }, 413, headers);
    body = JSON.parse(text);
  } catch { return json({ error: 'bad json' }, 400, headers); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'body must be a JSON object' }, 400, headers);
  return { body: body as Record<string, unknown>, headers };
}

const tokenCache = new Map<string, { email: string; exp: number }>();

async function verifyGoogle(auth: string | null): Promise<string | null> {
  const t = (auth || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const hit = tokenCache.get(t);
  if (hit && hit.exp > Date.now()) return hit.email;
  const r = await fetch(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(t)}`, { signal: AbortSignal.timeout(4000) }).catch(() => null);
  if (!r || !r.ok) return null;
  const info = await r.json() as { aud?: string; email?: string; email_verified?: string; expires_in?: string };
  const emails = env('ALLOWED_EMAILS').split(',').map((s) => s.trim().toLowerCase());
  if (env('GOOGLE_CLIENT_ID') && info.aud !== env('GOOGLE_CLIENT_ID')) return null;
  if (info.email_verified !== 'true' || !emails.includes(String(info.email).toLowerCase())) return null;
  if (tokenCache.size > 200) tokenCache.clear();
  tokenCache.set(t, { email: String(info.email), exp: Date.now() + Math.min(Number(info.expires_in || 300), 600) * 1000 });
  return String(info.email);
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

export async function gemini<T = Record<string, unknown>>(parts: Part[], schema: unknown, temperature = 0.1): Promise<T> {
  const key = env('GEMINI_API_KEY');
  if (!key) throw new HttpError(500, 'GEMINI_API_KEY 未設定（Netlify → Site configuration → Environment variables）');
  const model = env('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  let r: Response;
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature, responseMimeType: 'application/json', ...(schema ? { responseSchema: schema } : {}) },
      }),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === 'TimeoutError' || name === 'AbortError') throw new HttpError(504, 'Gemini 回應逾時，請稍後再試');
    throw new HttpError(502, 'Gemini 連線失敗');
  }
  if (!r.ok) {
    const detail = (await r.text().catch(() => '')).slice(0, 200);
    if (r.status === 429) throw new HttpError(429, 'Gemini 使用量已達上限，請稍後再試');
    if (r.status === 400 || r.status === 403) throw new HttpError(502, `Gemini 拒絕請求（${r.status}）：${detail}`);
    throw new HttpError(502, `Gemini ${r.status}：${detail}`);
  }
  const data = await r.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '{}';
  try { return JSON.parse(text) as T; } catch { throw new HttpError(502, 'Gemini 回傳格式錯誤'); }
}

/** 統一錯誤出口 */
export function fail(e: unknown, headers: Record<string, string>): Response {
  if (e instanceof HttpError) return json({ error: e.message }, e.status, headers);
  console.error(e);
  return json({ error: String((e as Error)?.message || e).slice(0, 300) }, 500, headers);
}
