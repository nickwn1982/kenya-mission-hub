// Word（.docx）與 PDF 轉閱讀區塊；PDF 譜面渲染。函式庫以動態載入，不拖慢首頁（Service Worker 會預先快取，離線可用）
import { htmlToBlocks, textToBlocks } from './docparse.js';

export const MIME = {
  gdoc: 'application/vnd.google-apps.document',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
  text: 'text/plain',
};
export const READABLE_MIMES = [MIME.gdoc, MIME.docx, MIME.pdf];

export async function docxToBlocks(blob) {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default;
  const { value } = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
  return htmlToBlocks(value);
}

let pdfjsPromise;
async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist/build/pdf.min.mjs'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([lib, worker]) => { lib.GlobalWorkerOptions.workerSrc = worker.default; return lib; });
  }
  return pdfjsPromise;
}

export async function openPdf(blob) {
  const lib = await pdfjs();
  return lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
}

/** PDF 文字層 → 依 y 座標重組成行 → 區塊（可做角色高亮） */
export async function pdfToBlocks(blob) {
  const doc = await openPdf(blob);
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const { items } = await page.getTextContent();
    const rows = new Map();
    items.forEach((it) => {
      if (!it.str?.trim()) return;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: it.transform[4], s: it.str });
    });
    [...rows.entries()].sort((a, b) => b[0] - a[0])
      .forEach(([, r]) => lines.push(r.sort((a, b) => a.x - b.x).map((t) => t.s).join(' ').replace(/\s{2,}/g, ' ').trim()));
    if (p < doc.numPages) lines.push('');
  }
  return textToBlocks(lines.join('\n'));
}

export async function fileToBlocks(blob, mimeType) {
  if (mimeType === MIME.docx) return docxToBlocks(blob);
  if (mimeType === MIME.pdf) return pdfToBlocks(blob);
  return textToBlocks(await blob.text());
}
