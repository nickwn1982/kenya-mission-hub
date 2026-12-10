// 離線記帳佇列 E2E：Vite dev server + Playwright，攔截 Google Drive／Supabase 網路請求模擬各種斷線情境
// 執行：node scripts/offline-sync.e2e.mjs
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const PORT = 5199;
const ORIGIN = `http://localhost:${PORT}`;
const SB = 'https://fake-project.supabase.co';
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], {
  env: { ...process.env, VITE_USE_MOCK: 'true', VITE_SUPABASE_URL: SB, VITE_SUPABASE_ANON_KEY: 'anon-test', VITE_FOLDER_RECEIPT_LOCAL: 'folder-53', VITE_FOLDER_RECEIPT_PRE: 'folder-52' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('vite start timeout')), 30000);
  vite.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); res(); } });
});

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('pageerror', e));

// ---- 網路模擬 ----
const state = { driveUploads: 0, rpcCalls: [], rpcMode: 'ok', driveMode: 'ok', existing: null };
await page.route('https://www.googleapis.com/**', async (route) => {
  const url = route.request().url();
  if (state.driveMode === 'expired') return route.fulfill({ status: 401, body: '{}' });
  if (url.includes('/upload/drive/v3/files')) {
    state.driveUploads++;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: `drv-${state.driveUploads}`, webViewLink: `https://drive.google.com/file/d/drv-${state.driveUploads}/view` }) });
  }
  if (url.includes('/drive/v3/files?')) {
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ files: state.existing ? [state.existing] : [] }) });
  }
  return route.fulfill({ status: 404, body: '{}' });
});
await page.route(`${SB}/**`, async (route) => {
  const url = route.request().url();
  if (url.includes('/rest/v1/rpc/create_expense_with_splits')) {
    const body = JSON.parse(route.request().postData());
    state.rpcCalls.push(body);
    if (state.rpcMode === 'network') return route.abort('internetdisconnected');
    if (state.rpcMode === 'jwt') return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST301', message: 'JWT expired' }) });
    if (state.rpcMode === 'invalid') return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: '22023', message: 'split_sum_mismatch' }) });
    const seen = state.rpcCalls.filter((c) => c.p_client_tx_id === body.p_client_tx_id).length > 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ expense_id: `exp-${body.p_client_tx_id.slice(0, 4)}`, already_existed: seen }) });
  }
  return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
});

await page.goto(ORIGIN);
// 假登入：Google Token + Supabase session（1 小時後過期）
await page.evaluate(() => {
  localStorage.setItem('kmh.token', JSON.stringify({ access: 'g-token', expiresAt: Date.now() + 3600_000 }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  localStorage.setItem('kmh.supabase.auth', JSON.stringify({ access_token: 'sb-token', refresh_token: 'r', expires_at: exp, expires_in: 3600, token_type: 'bearer', user: { id: 'u1', email: 'a@x.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' } }));
});
await page.reload();

const Q = () => page.evaluate(async () => {
  const m = await import('/src/lib/offlineSyncQueue.ts');
  return { items: await m.listQueue(), count: await m.getPendingCount(), state: await m.getQueueState() };
});
const call = (fn, arg) => page.evaluate(async ([fn, arg]) => {
  const m = await import('/src/lib/offlineSyncQueue.ts');
  return m[fn](...(arg === undefined ? [] : [arg]));
}, [fn, arg]);
const enqueue = () => page.evaluate(async () => {
  const m = await import('/src/lib/offlineSyncQueue.ts');
  const blob = new Blob([new Uint8Array(1024)], { type: 'image/jpeg' });
  const it = await m.enqueueExpense({
    expense: { p_description: '馬賽午餐', p_currency: 'KES', p_amount: 1000, p_fx_rate_to_twd: 0.25, p_funding_source: 'personal', p_expense_date: '2027-01-18', p_split_mode: 'equal_all' },
    receipt: { blob, folder: '5-3', fileName: '20270118_馬賽午餐_KES1000_劉乃一.jpg' },
  });
  return it.client_tx_id;
});

// 1) 離線建立 → queued，不送任何請求
await ctx.setOffline(true);
const tx = await enqueue();
let s = await Q();
assert.match(tx, /^[0-9a-f-]{36}$/);
assert.equal(s.items[0].status, 'queued');
assert.equal(s.count, 1);
assert.equal(state.driveUploads, 0);
assert.equal((await call('syncNow')).skipped, 'offline');

// 2) 恢復連線：Drive 成功、Supabase 斷線 → 停在 syncing_supabase，Drive 結果已落地
state.rpcMode = 'network';
await ctx.setOffline(false);
await call('syncNow');
s = await Q();
assert.equal(s.items[0].status, 'syncing_supabase');
assert.equal(s.items[0].drive.file_id, 'drv-1');
assert.equal(state.driveUploads, 1);

// 3) 重試：跳過 Drive，直接帶 client_tx_id 入帳
state.rpcMode = 'ok';
const r3 = await call('syncNow');
s = await Q();
assert.equal(r3.synced, 1);
assert.equal(s.items[0].status, 'synced');
assert.equal(s.items[0].receipt.blob, null, '同步後釋放收據 Blob');
assert.equal(state.driveUploads, 1, 'Drive 不可重傳');
const last = state.rpcCalls.at(-1);
assert.equal(last.p_client_tx_id, tx);
assert.equal(last.p_drive_file_id, 'drv-1');
assert.equal(last.p_receipt_folder, '5-3');
assert.equal(s.count, 0);

// 4) Supabase JWT 過期 → auth_required，暫停整個佇列，資料保留
state.rpcMode = 'jwt';
const tx2 = await enqueue(); // 連線中會在背景自動 sync
await page.waitForTimeout(500);
await call('syncNow');
s = await Q();
let it2 = s.items.find((i) => i.client_tx_id === tx2);
assert.equal(it2.status, 'auth_required');
assert.equal(it2.auth_provider, 'supabase');
assert.ok(it2.drive, 'Drive 已上傳的進度要保留');
assert.equal(s.state.authRequired, true);
assert.equal((await call('syncNow')).skipped, 'paused');
const uploadsBefore = state.driveUploads;

// 重新登入後續傳
state.rpcMode = 'ok';
await call('resumeAfterAuth');
s = await Q();
it2 = s.items.find((i) => i.client_tx_id === tx2);
assert.equal(it2.status, 'synced');
assert.equal(state.driveUploads, uploadsBefore);
assert.equal(s.state.authRequired, false);

// 5a) Google 回 401（Token 被撤銷）→ auth_required(google)
state.driveMode = 'expired';
await ctx.setOffline(true);
const tx3a = await enqueue();
await ctx.setOffline(false);
await call('syncNow');
s = await Q();
assert.equal(s.items.find((i) => i.client_tx_id === tx3a).status, 'auth_required');
assert.equal(s.state.authProvider, 'google');
state.driveMode = 'ok';
await page.evaluate(() => localStorage.setItem('kmh.token', JSON.stringify({ access: 'g-token', expiresAt: Date.now() + 3600_000 })));
await call('resumeAfterAuth');
assert.equal((await Q()).items.find((i) => i.client_tx_id === tx3a).status, 'synced');

// 5b) Google Token 時間到期 → 不送 Drive 請求，直接 auth_required(google)，不刪資料
await page.evaluate(() => localStorage.setItem('kmh.token', JSON.stringify({ access: 'g-token', expiresAt: Date.now() - 1000 })));
await page.reload();
await ctx.setOffline(true);
const tx3 = await enqueue();
await ctx.setOffline(false);
await call('syncNow');
s = await Q();
const it3 = s.items.find((i) => i.client_tx_id === tx3);
assert.equal(it3.status, 'auth_required');
assert.equal(it3.auth_provider, 'google');
assert.ok(it3.receipt.blob, '收據 Blob 必須保留');

// 6) 上傳成功但回應遺失：用 appProperties 找回，不重傳
await page.evaluate(() => localStorage.setItem('kmh.token', JSON.stringify({ access: 'g-token', expiresAt: Date.now() + 3600_000 })));
state.existing = { id: 'drv-recovered', webViewLink: 'https://drive.google.com/file/d/drv-recovered/view', name: 'x.jpg' };
const u0 = state.driveUploads;
await call('resumeAfterAuth');
s = await Q();
assert.equal(s.items.find((i) => i.client_tx_id === tx3).drive.file_id, 'drv-recovered');
assert.equal(state.driveUploads, u0);
state.existing = null;

// 7) 驗證錯誤 → failed（不阻塞後面的帳），可手動重試
state.rpcMode = 'invalid';
await ctx.setOffline(true);
const tx4 = await enqueue();
await ctx.setOffline(false);
await call('syncNow');
s = await Q();
assert.equal(s.items.find((i) => i.client_tx_id === tx4).status, 'failed');
state.rpcMode = 'ok';
await call('retryItem', tx4);
s = await Q();
assert.equal(s.items.find((i) => i.client_tx_id === tx4).status, 'synced');

// 8) 刪除需確認
await assert.rejects(() => call('discardItem', tx4));

// 9) online 事件自動觸發同步
await ctx.setOffline(true);
const tx5 = await enqueue();
await page.evaluate(async () => { (await import('/src/lib/offlineSyncQueue.ts')).initOfflineSync(); });
await ctx.setOffline(false);
await page.waitForFunction(async (id) => {
  const m = await import('/src/lib/offlineSyncQueue.ts');
  return (await m.listQueue()).find((i) => i.client_tx_id === id)?.status === 'synced';
}, tx5, { timeout: 5000 });

console.log('offline sync queue e2e: all scenarios passed');
await browser.close();
vite.kill();
