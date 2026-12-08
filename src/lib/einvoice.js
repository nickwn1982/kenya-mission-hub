// 台灣電子發票證明聯 QR Code 解析（財政部規格）：在手機端解碼，離線可用、比 AI 讀圖精準
// 左 QR：發票號碼(10)＋民國日期(7)＋隨機碼(4)＋銷售額(8,hex)＋總計(8,hex)＋買方(8)＋賣方(8)＋加密(24)
//        ＋":"營業人自訂(10):QR內品項數:總品項數:編碼(0=Big5,1=UTF-8,2=Base64):品名:數量:單價…
// 右 QR："**" 開頭，接續品名:數量:單價…
import jsQR from 'jsqr';

const LEFT_RE = /^([A-Z]{2}\d{8})(\d{7})(\d{4})([0-9A-Fa-f]{8})([0-9A-Fa-f]{8})(\d{8})(\d{8})(.{24})/;

function decodeText(code, encoding) {
  const bytes = Uint8Array.from(code.binaryData || []);
  try {
    if (encoding === '0') return new TextDecoder('big5').decode(bytes);
    if (bytes.length) return new TextDecoder('utf-8').decode(bytes);
  } catch { /* fallthrough */ }
  return code.data;
}

function b64(s) {
  try { return new TextDecoder('utf-8').decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))); } catch { return s; }
}

function parseItems(parts, encoding) {
  const items = [];
  for (let i = 0; i + 2 < parts.length; i += 3) {
    const name = (encoding === '2' ? b64(parts[i]) : parts[i]).trim();
    if (name) items.push({ name, qty: Number(parts[i + 1]) || 1, price: Number(parts[i + 2]) || 0 });
  }
  return items;
}

/** 從圖片解出所有 QR（分區掃描：一張發票有左右兩個 QR，jsQR 一次只認一個） */
async function scanCodes(blob) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale); const h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const regions = [
    [0, 0, w, h], [0, 0, w * 0.6, h], [w * 0.4, 0, w * 0.6, h],
    [0, h * 0.4, w * 0.6, h * 0.6], [w * 0.4, h * 0.4, w * 0.6, h * 0.6],
  ];
  const found = new Map();
  for (const [x, y, rw, rh] of regions) {
    const img = ctx.getImageData(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
    const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    if (code?.data && !found.has(code.data)) found.set(code.data, code);
    if (found.size >= 2) break;
  }
  return [...found.values()];
}

export function parseEInvoice(codes) {
  const left = codes.find((c) => LEFT_RE.test(c.data));
  if (!left) return null;
  const m = left.data.match(LEFT_RE);
  const head = left.data.split(':');
  const encoding = head[4];
  const leftText = decodeText(left, encoding);
  const leftParts = leftText.slice(77).split(':').slice(5);
  const right = codes.find((c) => c.data.startsWith('**'));
  const rightParts = right ? decodeText(right, encoding).slice(2).replace(/^:/, '').split(':') : [];
  const roc = m[2];
  return {
    invoiceNo: m[1],
    date: `${Number(roc.slice(0, 3)) + 1911}-${roc.slice(3, 5)}-${roc.slice(5, 7)}`,
    amount: parseInt(m[5], 16),
    sellerId: m[7],
    items: parseItems([...leftParts, ...rightParts], encoding),
  };
}

export async function scanEInvoice(blob) {
  try { return parseEInvoice(await scanCodes(blob)); } catch { return null; }
}

/** 組成品項說明：「店家：品名1、品名2 等 N 項」 */
export function composeItem({ vendor, items = [], fallback = '' }) {
  const names = [...new Set(items.map((i) => i.name))];
  const list = names.slice(0, 3).join('、') + (names.length > 3 ? ` 等${names.length}項` : '');
  const v = (vendor || '').replace(/(股份)?有限公司|門市|分店$/g, '').trim();
  if (v && list) return `${v}：${list}`.slice(0, 40);
  return (list || v || fallback).slice(0, 40);
}
