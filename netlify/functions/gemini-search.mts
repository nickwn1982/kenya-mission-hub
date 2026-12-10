// POST /.netlify/functions/gemini-search
// body: { action: 'parse', query, today, folders } → { dateFrom, dateTo, keywords, folder, explain }
//       { action: 'summarize', query, docs: [{ name, text }] } → { summary }
import { guard, gemini, json, fail, HttpError } from '../lib/gemini.mts';

interface Folder { key: string; label: string }
interface Doc { name?: string; text?: string }

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

export default async (req: Request): Promise<Response> => {
  const g = await guard(req);
  if (g instanceof Response) return g;
  const { body, headers } = g;
  try {
    const action = body.action ?? 'parse';
    if (action === 'parse') return json(await parse(body), 200, headers);
    if (action === 'summarize') return json(await summarize(body), 200, headers);
    throw new HttpError(400, 'action 必須是 parse 或 summarize');
  } catch (e) { return fail(e, headers); }
};

async function parse(body: Record<string, unknown>) {
  const query = str(body.query, 1000).trim();
  if (!query || query.length > 200) throw new HttpError(400, 'query 需為 1–200 字');
  const today = /^\d{4}-\d{2}-\d{2}$/.test(str(body.today, 10)) ? str(body.today, 10) : new Date().toISOString().slice(0, 10);
  const folders: Folder[] = Array.isArray(body.folders)
    ? (body.folders as Folder[]).filter((f) => f && typeof f.key === 'string').slice(0, 20).map((f) => ({ key: str(f.key, 40), label: str(f.label, 60) }))
    : [];
  const prompt = `你是 2027 巴拿巴肯亞短宣隊 Google Drive 搜尋助理。今天是 ${today}（Asia/Taipei）。
把使用者的自然語言查詢轉成 Drive 搜尋條件：
- dateFrom/dateTo：YYYY-MM-DD，相對日期（昨天、上週、12/7）要換算；沒有日期就給空字串。
- keywords：最多 4 個檔名/內文關鍵字，去掉「肯亞」「短宣」「資料」「檔案」等泛用詞與日期詞。
- folder：從 [${folders.map((f) => `${f.key}=${f.label}`).join('; ')}; receiptPre=5-2 行前收據; receiptLocal=5-3 肯亞當地單據] 擇一 key，無法判斷給空字串。
- explain：一句繁體中文說明你的解析。
查詢：「${query}」`;
  const r = await gemini<{ dateFrom?: string; dateTo?: string; keywords?: string[]; folder?: string; explain?: string }>([{ text: prompt }], {
    type: 'OBJECT',
    properties: { dateFrom: { type: 'STRING' }, dateTo: { type: 'STRING' }, keywords: { type: 'ARRAY', items: { type: 'STRING' } }, folder: { type: 'STRING' }, explain: { type: 'STRING' } },
    required: ['keywords'],
  });
  const d = (s?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s! : null);
  return {
    dateFrom: d(r.dateFrom),
    dateTo: d(r.dateTo) || d(r.dateFrom),
    keywords: (Array.isArray(r.keywords) ? r.keywords : []).filter((k) => typeof k === 'string').slice(0, 4),
    folder: r.folder || null,
    explain: r.explain || '',
  };
}

async function summarize(body: Record<string, unknown>) {
  const query = str(body.query, 200).trim();
  if (!query) throw new HttpError(400, 'query 必填');
  const docs: Doc[] = Array.isArray(body.docs) ? (body.docs as Doc[]).slice(0, 3) : [];
  if (!docs.length) return { summary: '' };
  const material = docs.map((doc, i) => `【文件${i + 1}】${str(doc.name, 200)}\n${str(doc.text, 4000)}`).join('\n\n');
  const r = await gemini<{ summary?: string }>([{ text: `使用者查詢：「${query}」。請以繁體中文、條列 3–6 點（每點 30 字內）整理以下文件中與查詢最相關的重點（決議、待辦、負責人、日期）。只根據文件內容，不要杜撰。\n\n${material}` }],
    { type: 'OBJECT', properties: { summary: { type: 'STRING' } }, required: ['summary'] }, 0.2);
  return { summary: r.summary || '' };
}
