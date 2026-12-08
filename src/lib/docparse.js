// 將 Google Docs 匯出的 HTML 轉為「純文字區塊」：不使用 innerHTML 渲染外部內容，避免 XSS
// block: { type: 'h1'|'h2'|'h3'|'p'|'li'|'line', text, speaker? }

const SPEAKER_RE = /^\s*[【\[]?([一-鿿A-Za-z0-9·．\s（）()／/、&]{1,12}?)[】\]]?\s*[：:]\s*(.+)$/s;
const NOT_SPEAKER = new Set(['備註', '道具', '場景', '時間', '地點', '註', '說明', '目的', '經文', '旁白提示', '音效', '燈光', '材料', '注意']);

// 標題／說明類字樣不是角色（例：錄音觸發點、舞台調度、Scene 1、Run Time、1 Samuel 17）
const NOT_SPEAKER_RE = /(點|提示|方式|調度|規則|場務|方向|安全|轉場|換裝|說明|備註|注意|重點|流程|時間|地點|道具|服裝|造型|角色|演員|旁白提示|動作)$|^(scene|act|run time|theme|props?|costumes?|characters?|cast|time|note)\b|^\d/i;
export function detectSpeaker(text) {
  const m = text.match(SPEAKER_RE);
  if (!m) return null;
  const name = m[1].trim();
  if (!name || NOT_SPEAKER.has(name) || NOT_SPEAKER_RE.test(name)) return null;
  return { speaker: name, line: m[2].trim() };
}

export function htmlToBlocks(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = [];
  const push = (type, raw) => {
    const text = (raw || '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim();
    if (!text) return;
    const sp = type === 'p' || type === 'li' ? detectSpeaker(text) : null;
    out.push(sp ? { type: 'line', speaker: sp.speaker, text: sp.line } : { type, text });
  };
  const walk = (node) => {
    for (const el of node.children) {
      const tag = el.tagName.toLowerCase();
      if (['script', 'style', 'meta', 'link', 'head'].includes(tag)) continue;
      if (/^h[1-6]$/.test(tag)) push(tag === 'h1' ? 'h1' : tag === 'h2' ? 'h2' : 'h3', el.textContent);
      else if (tag === 'p') push('p', el.textContent);
      else if (tag === 'li') push('li', el.textContent);
      else if (tag === 'tr') {
        const cells = [...el.children].map((c) => c.textContent.replace(/ /g, ' ').trim());
        // 劇本常見格式：| 角色 | 台詞 |
        if (cells.length >= 2 && cells[0] && cells[0].length <= 12 && cells[1] && !NOT_SPEAKER.has(cells[0]) && !NOT_SPEAKER_RE.test(cells[0].replace(/[：:]$/, ''))) {
          out.push({ type: 'line', speaker: cells[0].replace(/[：:]$/, ''), text: cells.slice(1).filter(Boolean).join('　') });
        } else push('p', cells.filter(Boolean).join('｜'));
      } else walk(el);
    }
  };
  walk(doc.body);
  return out;
}

export function textToBlocks(text) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const sp = detectSpeaker(l);
    return sp ? { type: 'line', speaker: sp.speaker, text: sp.line } : { type: 'p', text: l };
  });
}

/** 依出現次數排序的角色清單 */
export function rolesOf(blocks) {
  const c = new Map();
  blocks.forEach((b) => b.type === 'line' && c.set(b.speaker, (c.get(b.speaker) || 0) + 1));
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
}
