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

  await step('分帳結算（公積金收支表）：KPI、繳費追蹤、明細篩選、新增收支、G2 與核對狀態', async () => {
    const consoleErrs = [];
    const onConsole = (m) => { if (m.type() === 'error') consoleErrs.push(m.text()); };
    page.on('console', onConsole);
    await page.getByTestId('nav-settle').click();
    await page.getByTestId('fund-kpi').waitFor();
    for (const k of ['income', 'expense', 'balance', 'richart', 'diff']) await page.getByTestId(`kpi-${k}`).waitFor();
    assert.equal(await page.getByTestId('payment-row').count(), 6, '應列出 6 位隊員');
    assert.match(await page.getByTestId('fund-perm').innerText(), /可編輯/);
    const total = await page.getByTestId('ledger-row').count();
    assert.ok(total >= 8, `收支明細應有資料：${total}`);
    await page.getByTestId('ledger-type-支出').click();
    assert.equal(await page.getByTestId('ledger-row').count(), 1, '篩選支出');
    await page.getByTestId('ledger-type-全部').click();
    await page.getByTestId('ledger-status').selectOption('待核對');
    assert.equal(await page.getByTestId('ledger-row').count(), 2, '篩選待核對');
    await page.getByTestId('ledger-status').selectOption('');
    await page.screenshot({ path: 'screenshots/09-settlement.png', fullPage: true });

    // 新增一筆支出：未選分類擋下 → 兩段式確認 → 寫入第一個空白列
    await page.getByTestId('entry-open').click();
    await page.getByTestId('entry-summary').fill('機票訂金');
    await page.getByTestId('entry-amount').fill('1000');
    await page.getByTestId('entry-review').click();
    await page.getByTestId('entry-msg').filter({ hasText: '請選擇分類' }).waitFor();
    await page.getByTestId('entry-category').selectOption('機票交通');
    await page.getByTestId('entry-review').click();
    await page.getByTestId('entry-confirm').waitFor();
    await page.screenshot({ path: 'screenshots/09b-settlement-entry.png', fullPage: true });
    await page.getByTestId('entry-submit').click();
    await page.getByTestId('fund-toast').filter({ hasText: '第 15 列' }).waitFor();
    assert.equal(await page.getByTestId('ledger-row').count(), total + 1);
    assert.match(await page.getByTestId('ledger-row').first().innerText(), /機票訂金[\s\S]*-NT\$1,000[\s\S]*結餘 NT\$2,280/);
    assert.match(await page.getByTestId('kpi-balance').innerText(), /NT\$2,280/);
    assert.match(await page.getByTestId('per-person-each').innerText(), /NT\$380/);

    // 更新 Richart 實際餘額 → 對帳差額歸零
    await page.getByTestId('richart-edit').click();
    await page.locator('#richart-input').fill('2280');
    await page.getByTestId('richart-save').click();
    await page.getByTestId('kpi-diff').filter({ hasText: '已對平' }).waitFor();

    // 隊員核對狀態
    await page.getByTestId('payment-row').nth(5).locator('button').first().click();
    await page.getByTestId('payment-status-select').selectOption('已核對');
    await page.getByTestId('payment-save').click();
    await page.getByTestId('fund-toast').filter({ hasText: '羅紫琳' }).waitFor();
    assert.equal(await page.getByTestId('payment-status').nth(5).innerText(), '已核對');

    // 唯讀帳號：不顯示任何寫入入口
    await page.evaluate(() => localStorage.setItem('kmh.fund.mockReadonly', '1'));
    await page.reload();
    await page.getByTestId('fund-kpi').waitFor();
    assert.match(await page.getByTestId('fund-perm').innerText(), /唯讀/);
    assert.equal(await page.getByTestId('entry-open').count(), 0);
    assert.equal(await page.getByTestId('richart-edit').count(), 0);
    await page.getByTestId('payment-row').first().locator('button').first().click();
    assert.equal(await page.getByTestId('payment-form').count(), 0);
    await page.evaluate(() => localStorage.removeItem('kmh.fund.mockReadonly'));
    for (const t of ['sun', 'oled']) {
      await page.evaluate((x) => { document.documentElement.dataset.theme = x; }, t);
      await page.screenshot({ path: `screenshots/09-settlement-${t}.png` });
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = 'warm'; });
    // 390 寬不可出現水平捲動
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '手機版不應水平溢出');
    page.off('console', onConsole);
    assert.deepEqual(consoleErrs, [], 'console 不應有錯誤');
  });

  await step('單據快拍：電子發票 QR 自動辨識＋經手人對應登入者＋送出', async () => {
    await page.getByTestId('nav-receipt').click();
    // 拍照走相機（capture），相簿上傳不帶 capture，手機才選得到既有截圖
    assert.equal(await page.getByTestId('camera-input').getAttribute('capture'), 'environment');
    assert.equal(await page.getByTestId('gallery-input').getAttribute('capture'), null, '相簿上傳不應強制開相機');
    await page.getByTestId('upload').waitFor();
    const catOpts = await page.getByTestId('f-category').locator('option').allInnerTexts();
    assert.ok(catOpts.includes('兒童品格營教材'), `分類應含兒童品格營教材：${catOpts}`);
    assert.ok(!catOpts.includes('團員團費'), '分類不應含收入項目');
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
    await page.getByTestId('f-category').selectOption('兒童品格營教材');
    await page.getByTestId('submit').click();
    await page.getByTestId('next-banner').filter({ hasText: '已上傳' }).waitFor();
  });

  await step('連續作業：從相簿上傳下一張自動辨識（一般收據走 AI）', async () => {
    await page.getByTestId('upload-next').waitFor();
    await page.getByTestId('gallery-input').setInputFiles('scripts/test-receipt.jpg');
    await page.getByTestId('ocr-msg').filter({ hasText: 'AI 已辨識' }).waitFor({ timeout: 15000 });
    assert.ok((await page.getByTestId('f-item').inputValue()).includes('展示文具行'));
    await page.getByTestId('f-category').selectOption('兒童品格營教材');
    await page.getByTestId('submit').click();
    await page.getByTestId('next-banner').filter({ hasText: '已送 2 張' }).waitFor();
  });

  await step('飛航模式拍照 → 進入待同步佇列（橘色徽章）', async () => {
    await ctx.setOffline(true);
    await page.getByTestId('camera-input').setInputFiles('scripts/test-receipt.jpg');
    await page.getByTestId('ocr-msg').filter({ hasText: '離線中' }).waitFor({ timeout: 15000 });
    await page.getByTestId('f-item').fill('離線測試_水');
    await page.getByTestId('f-amount').fill('300');
    await page.getByTestId('f-category').selectOption('兒童品格營教材');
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
  await step('桌面尺寸：分帳結算', async () => {
    const errs = [];
    desk.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    desk.on('pageerror', (e) => errs.push(e.message));
    await desk.getByTestId('nav-settle').click();
    await desk.getByTestId('fund-kpi').waitFor();
    assert.equal(await desk.getByTestId('payment-row').count(), 6);
    await desk.screenshot({ path: 'screenshots/12-desktop-settlement.png', fullPage: true });
    assert.deepEqual(errs, []);
  });
} finally {
  await browser.close();
  server?.kill();
}
console.log(results.join('\n'));
if (results.some((r) => r.startsWith('❌'))) process.exit(1);
