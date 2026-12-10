// Playwright 端對端驗證（展示模式）：手機 390×844 + 桌面、搜尋、角色高亮、離線佇列、離線重整
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_URL || 'http://localhost:4173/';
mkdirSync('screenshots', { recursive: true });
let server;
if (!process.env.E2E_URL) {
  server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2500));
}
const results = [];
const step = async (name, fn) => {
  console.log("▶", name); try { await fn(); results.push(`✅ ${name}`); console.log("  ✅"); } catch (e) { results.push(`❌ ${name}：${e.message.split("\n")[0]}`); console.log("  ❌", e.message.split("\n")[0]); }
};

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await step('首頁載入＋出發倒數', async () => {
    await page.goto(BASE);
    await page.getByTestId('mode-prep').click();
    await page.getByTestId('countdown').waitFor();
    await page.screenshot({ path: 'screenshots/01-mobile-home.png', fullPage: true });
  });

  await step('manifest 與圖示', async () => {
    const m = await (await page.request.get(new URL('manifest.webmanifest', BASE).href)).json();
    assert.equal(m.display, 'standalone'); assert.equal(m.theme_color, '#B91C1C');
    for (const ic of m.icons) assert.equal((await page.request.get(new URL(ic.src, BASE).href)).status(), 200);
    assert.equal((await page.request.get(new URL('icons/apple-touch-icon.png', BASE).href)).status(), 200);
  });

  await step('自然語言搜尋「昨天肯亞短宣開會資料」', async () => {
    await page.getByTestId('search-input').fill('昨天肯亞短宣開會資料');
    await page.getByTestId('search-input').press('Enter');
    const res = page.getByTestId('search-results');
    await res.waitFor();
    const txt = await res.innerText();
    const y = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
    assert.ok(txt.includes(y), `應解析出昨天 ${y}`);
    assert.ok(txt.includes('週會記錄'), '應找到會議記錄');
    await page.screenshot({ path: 'screenshots/02-mobile-search.png', fullPage: true });
  });

  await step('現地模式切換', async () => {
    await page.getByTestId('mode-field').click();
    await page.getByText('肯亞行程 1/16–1/23').waitFor();
    await page.screenshot({ path: 'screenshots/03-mobile-field.png', fullPage: true });
    await page.getByTestId('mode-auto').click();
  });

  await step('劇本閱讀器：角色高亮＋字體＋主題', async () => {
    await page.getByTestId('nav-scripts').click();
    await page.getByTestId('sub-drama').click();
    await page.getByText('劇本_大衛與歌利亞').click();
    await page.getByTestId('reader').waitFor();
    await page.getByTestId('role-chip').filter({ hasText: /^大衛$/ }).click();
    const hl = await page.locator('[data-hl="1"]').evaluateAll((els) => els.map((e) => ({ sp: e.dataset.speaker, t: e.innerText })));
    assert.ok(hl.filter((h) => h.sp === '大衛').length >= 3, '大衛台詞應高亮');
    assert.ok(hl.every((h) => h.sp === '大衛' || (!h.sp && h.t.includes('大衛'))), `其他角色台詞不應高亮：${JSON.stringify(hl)}`);
    const before = Number(await page.getByTestId('font-size').innerText());
    await page.getByTestId('font-plus').click(); await page.getByTestId('font-plus').click();
    assert.equal(Number(await page.getByTestId('font-size').innerText()), before + 4);
    await page.screenshot({ path: 'screenshots/04-reader-warm.png' });
    await page.getByTestId('reader-theme-sun').click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'sun');
    await page.screenshot({ path: 'screenshots/05-reader-sun.png' });
    await page.getByTestId('reader-theme-oled').click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'oled');
    await page.screenshot({ path: 'screenshots/06-reader-oled.png' });
    await page.getByTestId('reader-theme-warm').click();
    await page.getByLabel('返回').click();
  });

  await step('敬拜譜面展開', async () => {
    await page.getByTestId('sub-worship').click();
    await page.getByTestId('worship-item').first().click();
    await page.getByTestId('chord-sheet').waitFor();
    const before = Number(await page.getByTestId('zoom-value').innerText());
    await page.getByTestId('zoom-plus').click();
    assert.equal(Number(await page.getByTestId('zoom-value').innerText()), before + 1, '字體大小應可調整');
    const fs = await page.getByTestId('chord-sheet').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    assert.equal(fs, before + 1, '譜面實際字級應跟著變');
  });

  await step('一鍵同步離線包', async () => {
    await page.getByTestId('nav-tools').click();
    await page.getByTestId('sync-pack').click();
    await page.getByTestId('pack-meta').waitFor({ timeout: 10000 });
    await page.screenshot({ path: 'screenshots/07-tools.png', fullPage: true });
  });

  await step('分帳結算：每人淨額、複製文字、核准／駁回', async () => {
    await page.getByTestId('nav-settle').click();
    await page.getByTestId('settlement-members').waitFor();
    assert.equal(await page.getByTestId('settlement-row').count(), 6, '應列出 6 位團員');
    assert.match(await page.getByTestId('settlement-me').innerText(), /應退/);
    assert.equal(await page.getByTestId('pending-item').count(), 2);
    await page.getByTestId('pending-approve').first().click();
    await page.waitForFunction(() => document.querySelectorAll('[data-testid=pending-item]').length === 1);
    await page.getByTestId('pending-reject').first().click();
    assert.ok(await page.getByRole('button', { name: '確定駁回' }).isDisabled(), '未填原因不能駁回');
    await page.getByPlaceholder('駁回原因（必填）').fill('缺收據');
    await page.getByRole('button', { name: '確定駁回' }).click();
    await page.getByText('目前沒有待核銷的帳').waitFor();
    await page.screenshot({ path: 'screenshots/09-settlement.png', fullPage: true });
  });

  await step('單據快拍：電子發票 QR 自動辨識＋經手人對應登入者＋送出', async () => {
    await page.getByTestId('nav-receipt').click();
    assert.equal(await page.getByTestId('f-handler').inputValue(), '温國政', '經手人應自動對應登入者（溫→温）');
    const opts = await page.getByTestId('f-handler').locator('option').allInnerTexts();
    assert.ok(opts.includes('羅紫琳'), `經手人清單應含羅紫琳：${opts}`);
    await page.getByTestId('camera-input').setInputFiles('scripts/test-einvoice.jpg');
    await page.getByTestId('ocr-msg').filter({ hasText: '已讀取發票 QR（HR08558485）' }).waitFor({ timeout: 15000 });
    const item = await page.getByTestId('f-item').inputValue();
    assert.ok(item.includes('涼麵') && item.includes('味增湯'), `品項應來自 QR：${item}`);
    assert.equal(await page.getByTestId('f-amount').inputValue(), '180');
    assert.equal(await page.locator('input[type=date]').inputValue(), '2026-11-22');
    // 日期與經手人不重疊
    const d = await page.locator('input[type=date]').boundingBox(); const h = await page.getByTestId('f-handler').boundingBox();
    assert.ok(d.x + d.width <= h.x + 1, `日期欄(${d.x + d.width})不應蓋到經手人(${h.x})`);
    await page.screenshot({ path: 'screenshots/08-receipt.png', fullPage: true });
    await page.getByTestId('submit').click();
    await page.getByTestId('next-banner').filter({ hasText: '已上傳' }).waitFor();
  });

  await step('連續作業：拍下一張自動辨識（一般收據走 AI）', async () => {
    await page.getByTestId('shoot-next').waitFor();
    await page.getByTestId('camera-input').setInputFiles('scripts/test-receipt.jpg');
    await page.getByTestId('ocr-msg').filter({ hasText: 'AI 已辨識' }).waitFor({ timeout: 15000 });
    assert.ok((await page.getByTestId('f-item').inputValue()).includes('展示文具行'));
    await page.getByTestId('submit').click();
    await page.getByTestId('next-banner').filter({ hasText: '本次已送 2 張' }).waitFor();
  });

  await step('飛航模式拍照 → 進入待同步佇列（橘色徽章）', async () => {
    await ctx.setOffline(true);
    await page.getByTestId('camera-input').setInputFiles('scripts/test-receipt.jpg');
    await page.getByTestId('ocr-msg').filter({ hasText: '離線中' }).waitFor({ timeout: 15000 });
    await page.getByTestId('f-item').fill('離線測試_水');
    await page.getByTestId('f-amount').fill('300');
    await page.getByTestId('submit').click();
    await page.getByTestId('next-banner').filter({ hasText: '待同步' }).waitFor();
    assert.equal(await page.getByTestId('queue-badge').innerText(), '1');
    await page.screenshot({ path: 'screenshots/09-offline-queue.png', fullPage: true });
  });

  await step('飛航模式重新整理仍可開啟並閱讀離線包', async () => {
    // 確保 SW 已接管（離線前已安裝），再離線重整
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.getByTestId('nav-scripts').click();
    await page.getByTestId('sub-drama').click();
    await page.getByText('劇本｜約拿與大魚').click();
    await page.getByTestId('role-chip').first().waitFor();
    assert.equal(await page.getByTestId('queue-badge').innerText(), '1');
    await page.screenshot({ path: 'screenshots/10-offline-reload-reader.png' });
    await page.getByLabel('返回').click();
  });

  await step('恢復連線 → 一鍵批次上傳同步', async () => {
    await ctx.setOffline(false);
    await page.getByTestId('nav-receipt').click();
    await page.getByTestId('flush').click();
    await page.getByTestId('flush-result').filter({ hasText: '同步完成' }).waitFor();
    assert.equal(await page.getByTestId('queue-badge').count(), 0);
  });

  await step('無 JS 執行錯誤', async () => { assert.deepEqual(errors, []); });

  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await step('桌面尺寸畫面', async () => {
    await desk.goto(BASE);
    await desk.getByTestId('countdown').waitFor();
    await desk.screenshot({ path: 'screenshots/11-desktop-home.png', fullPage: true });
  });
} finally {
  await browser.close();
  server?.kill();
}
console.log(results.join('\n'));
if (results.some((r) => r.startsWith('❌'))) process.exit(1);
