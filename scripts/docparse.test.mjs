// 以真實瀏覽器 DOMParser 測試 Google Docs 匯出 HTML → 區塊/角色解析
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const src = readFileSync('src/lib/docparse.js', 'utf8').replaceAll('export function', 'function') + '\nwindow.__dp = { htmlToBlocks, rolesOf };';
const html = `<html><head><style>.c1{color:red}</style></head><body class="doc-content">
<p class="title"><span>約拿與大魚</span></p><h2><span>第一幕</span></h2>
<p><span>約拿：我不要去尼尼微！</span></p><p><span>船長</span><span>:</span><span> 起大風了！</span></p>
<p><span>道具：小船、藍布</span></p><p><span>（約拿上船）</span></p>
<table><tr><td><p>水手</p></td><td><p>船快沉了！</p></td></tr><tr><td><p>約拿</p></td><td><p>把我丟進海裡。</p></td></tr></table>
<ul><li><span>【旁白】：神安排大魚。</span></li></ul><script>alert(1)</script></body></html>`;
const b = await chromium.launch(); const p = await b.newPage();
await p.setContent('<html><body></body></html>'); await p.addScriptTag({ content: src });
const { blocks, roles } = await p.evaluate((h) => { const bl = window.__dp.htmlToBlocks(h); return { blocks: bl, roles: window.__dp.rolesOf(bl) }; }, html);
await b.close();
const lines = blocks.filter((x) => x.type === 'line');
assert.deepEqual(lines.map((l) => l.speaker), ['約拿', '船長', '水手', '約拿', '旁白']);
assert.equal(roles[0], '約拿');
assert.ok(blocks.some((x) => x.type === 'p' && x.text.startsWith('道具')), '道具不應被當角色');
assert.ok(!JSON.stringify(blocks).includes('alert'), 'script 應被略過');
console.log('docparse tests passed:', roles.join('、'));
