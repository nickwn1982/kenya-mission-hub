// PWA v2 驗證（手機 390×844）：敬拜歌單、排練導航、營會輪站篩選、檢核清單離線保留、《穿越邊界》
// 用法：npm run build && node scripts/v2.e2e.mjs            （展示模式：視為已登入隊員）
//      E2E_LOCKED=1 node scripts/v2.e2e.mjs                 （真實模式未登入：確認內部連結不渲染）
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_URL || 'http://localhost:4174/';
const LOCKED = !!process.env.E2E_LOCKED;
mkdirSync('screenshots', { recursive: true });
let server;
if (!process.env.E2E_URL) {
  server = spawn('npx', ['vite', 'preview', '--port', '4174', '--strictPort'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2500));
}
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(`✅ ${name}`); } catch (e) { results.push(`❌ ${name}：${e.message.split('\n')[0]}`); }
};
const shot = (page, n) => page.screenshot({ path: `screenshots/v2-${LOCKED ? 'locked-' : ''}${n}.png`, fullPage: true });

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  await page.evaluate(() => navigator.serviceWorker?.ready);

  if (LOCKED) {
    await step('未登入：排練時間可見、地點與 Meet 不渲染', async () => {
      await page.getByTestId('home-overview').click();
      await page.getByTestId('mode-prep').click();
      await page.getByTestId('rehearsals').waitFor();
      assert.equal(await page.getByTestId('venue').count(), 0);
      await page.getByTestId('venue-locked').waitFor();
      const html = await page.content();
      assert.ok(!html.includes('木柵路二段'), '頁面不應出現地址');
      assert.ok(!html.includes('meet.google.com'), '頁面不應出現 Meet 連結');
      await shot(page, '01-home');
    });
    await step('未登入：物資清單連結不渲染', async () => {
      await page.getByTestId('home-checklist').click();
      assert.equal(await page.getByTestId('supply-link').count(), 0);
      assert.ok(!(await page.content()).includes('docs.google.com/spreadsheets'));
    });
  } else {
    await step('首頁行前排練：3 場＋木柵聚會導航＋複製地址', async () => {
      await page.getByTestId('home-overview').click();
      await page.getByTestId('mode-prep').click();
      const card = page.getByTestId('rehearsals');
      await card.waitFor();
      const t = await card.innerText();
      for (const s of ['19:00', '敬拜練團', '場地待確認', '14:00–18:00', '巴拿巴學院課堂試演', '藍牙喇叭']) assert.ok(t.includes(s), `缺 ${s}`);
      assert.match(await page.getByTestId('nav-google').getAttribute('href'), /google\.com\/maps\/search\/\?api=1&query=/);
      assert.match(await page.getByTestId('nav-apple').getAttribute('href'), /^https:\/\/maps\.apple\.com\/\?q=/);
      await page.getByTestId('copy-address').click();
      await page.getByText('已複製').waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '臺北市文山區木柵路二段57號B1');
      await shot(page, '01-home');
    });
  }

  await step('敬拜歌單：播放清單／單曲連結', async () => {
    await page.getByTestId('nav-scripts').click();
    await page.getByTestId('sub-worship').click();
    const box = page.getByTestId('worship-links');
    await box.waitFor();
    const maasai = page.getByTestId('songs-maasai').locator('a');
    assert.equal(await maasai.count(), 1, '帶動唱只要一首');
    assert.equal(await maasai.first().getAttribute('href'), 'https://youtu.be/j6lrgIITgIk');
    const sunday = page.getByTestId('songs-sunday');
    const hrefs = await sunday.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    assert.deepEqual(hrefs, ['https://youtu.be/W2RFCVru338', 'https://youtu.be/W2RFCVru338?t=195', 'https://youtu.be/MEHMGqHh9ZY', 'https://youtu.be/wEyGaadFADU', 'https://youtu.be/fUijjKO3lYU', 'https://youtu.be/0Q444bzsehU']);
    const t = await box.innerText();
    for (const s of ['內羅畢靈糧堂', '更深呼求', '3:15', '能不能／一生愛你', '奉獻歌：恩典之路', '加拉太書 5:22–24']) assert.ok(t.includes(s), `缺 ${s}`);
    for (const s of ['Hakuna Mungu', '泥土的禱告', '恩典的記號']) assert.ok(!t.includes(s), `舊歌單應移除 ${s}`);
    assert.equal(await page.getByTestId('worship-offline').count(), 0);
    await shot(page, '02-worship');
  });

  await step('敬拜離線提示', async () => {
    await ctx.setOffline(true);
    await page.getByTestId('worship-offline').waitFor();
    assert.ok((await page.getByTestId('worship-offline').innerText()).includes('目前離線，請直接檢視下方已快取之和弦／歌詞卡'));
    await shot(page, '03-worship-offline');
    await ctx.setOffline(false);
  });

  await step('9 日總行程＋馬賽 3 天架構條與四時段', async () => {
    await page.getByTestId('nav-home').click();
    await page.getByTestId('home-schedule').click();
    await page.getByTestId('sched-trip').click();
    assert.equal(await page.getByTestId('trip').locator('li').count(), 9);
    await shot(page, '04-trip');
    await page.getByTestId('sched-camp').click();
    assert.equal(await page.getByTestId('camp-frame').innerText(), '零電力｜4 色小隊｜2 主控（小蜜蜂＋哨子）＋4 隊輔｜上下午各 2.5 小時');
    for (const k of ['am', 'noon', 'pm', 'night']) await page.getByTestId(`slot-${k}`).waitFor();
    assert.ok((await page.getByTestId('slot-noon').innerText()).includes('隊員用餐請避開孩子'));
    assert.ok((await page.getByTestId('slot-pm').innerText()).includes('約拿與大魚'));
  });

  await step('輪站表依姓名篩選高亮', async () => {
    await page.getByTestId('camp-filter').getByRole('button', { name: '國政' }).click();
    await page.getByTestId('camp-day-2').click();
    const mine = page.locator('[data-mine=true]');
    assert.equal(await mine.count(), 1);
    assert.ok((await mine.innerText()).includes('擊倒歌利亞'));
    await page.getByTestId('camp-filter').getByRole('button', { name: '乃一' }).click();
    assert.ok((await page.locator('[data-mine=true]').innerText()).includes('貝氏刷牙法'));
    assert.ok((await page.getByTestId('slot-pm').innerText()).includes('我負責'));
    await page.getByTestId('camp-day-3').click();
    assert.ok((await page.getByTestId('slot-pm').innerText()).includes('餵飽五千人'));
    await shot(page, '05-camp');
  });

  await step('檢核清單：勾選→斷網重整仍保留', async () => {
    await page.getByTestId('home-checklist').click();
    await page.getByTestId('visa-warn').waitFor();
    assert.equal(await page.getByTestId('checklist-pct').innerText(), '0%');
    await page.getByTestId('chk-visa-tourism').click();
    await page.getByTestId('chk-money-usd').click();
    await page.getByTestId('chk-disc-social').click();
    const pct = await page.getByTestId('checklist-pct').innerText();
    const total = await page.locator('[data-testid^=chk-]').count();
    assert.equal(pct, `${Math.round((3 / total) * 100)}%`);
    if (!LOCKED) assert.match(await page.getByTestId('supply-link').getAttribute('href'), /docs\.google\.com\/spreadsheets/);
    await ctx.setOffline(true);
    await page.reload();
    await page.getByTestId('checklist').waitFor();
    assert.equal(await page.getByTestId('checklist-pct').innerText(), pct);
    assert.equal(await page.getByTestId('chk-money-usd').getAttribute('aria-pressed'), 'true');
    await page.getByTestId('home-schedule').click();
    await page.getByTestId('camp').waitFor(); // 營會頁離線也能開
    await page.getByTestId('home-checklist').click();
    await shot(page, '06-checklist-offline');
    await ctx.setOffline(false);
  });

  await step('工具箱《穿越邊界》入口', async () => {
    await page.getByTestId('nav-tools').click();
    const a = page.getByTestId('borderlines');
    await a.waitFor();
    assert.equal(await a.getAttribute('href'), 'https://nickwn1982.github.io/borderlines-app/');
    assert.ok((await a.innerText()).includes('1/22'));
    await shot(page, '07-tools');
  });

  await step('無 JS 錯誤', async () => assert.deepEqual(errors, []));
} finally {
  await browser.close();
  server?.kill();
}
console.log(results.join('\n'));
if (results.some((r) => r.startsWith('❌'))) process.exit(1);
