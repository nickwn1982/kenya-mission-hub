// POST /.netlify/functions/ocr-receipt
// body: { imageBase64, mimeType } → { date, vendor, items, item, currency, amount }
import { guard, gemini, json, fail, HttpError, MAX_BODY } from '../lib/gemini.mts';

const MIME_OK = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

export default async (req: Request): Promise<Response> => {
  const g = await guard(req);
  if (g instanceof Response) return g;
  const { body, headers } = g;
  try {
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = typeof body.mimeType === 'string' && MIME_OK.includes(body.mimeType) ? body.mimeType : 'image/jpeg';
    if (!imageBase64 || imageBase64.length > MAX_BODY || !/^[A-Za-z0-9+/=]+$/.test(imageBase64.slice(0, 200))) {
      throw new HttpError(400, 'imageBase64 無效或超過 3MB');
    }
    const r = await gemini([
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
    return json(r, 200, headers);
  } catch (e) { return fail(e, headers); }
};
