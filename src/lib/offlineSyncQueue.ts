// =============================================================================
// Supabase 記帳離線同步佇列（馬賽 3 天無網路情境）
//
// 狀態機：queued → uploading_drive → syncing_supabase → synced
//                      │                   │
//                      ├──→ auth_required ←┤   （Google 或 Supabase 登入過期：暫停整個佇列，不刪資料）
//                      └──→ failed       ←─┘   （資料驗證錯誤：重試無效，等人修正／手動重試）
//   網路中斷 → 保持在可續傳狀態，下次 online 自動接續
//
// 斷點續傳：
//   * Drive 上傳成功後立即把 drive_file_id / drive_url 寫回 IndexedDB；之後重試一律跳過 Drive
//   * Drive 上傳時帶 appProperties.client_tx_id；若上傳成功但回應在半路斷掉，下次先用它找回檔案，避免重複上傳
//   * Supabase 端以 client_tx_id 冪等：重送只會拿回既有 expense_id
// =============================================================================
import { db, emitDbChange } from './db.js';
import { google, hasValidToken } from './google.js';
import { CONFIG } from './config.js';
import { buildSheetRow } from './offline.js';
import {
  createExpenseWithSplits, getValidSession, isSupabaseAuthError, isSupabaseConfigured, isSupabaseValidationError,
  SupabaseAuthError,
} from './supabase';
import type {
  CreateExpenseParams, ExpenseQueueItem, QueueState, ReceiptFolder, SyncStatus,
} from '../types/finance';

const STORE = 'expenseQueue';
const KV_PAUSE = 'expenseQueue.pause';
const KV_LAST_SYNC = 'expenseQueue.lastSyncAt';
const LOCK_NAME = 'kmh-expense-sync';
const SYNCED_RETENTION_DAYS = 14;
const STORAGE_HEADROOM_BYTES = 5 * 1024 * 1024;

const FOLDER_KEY: Record<ReceiptFolder, 'receiptPre' | 'receiptLocal'> = { '5-2': 'receiptPre', '5-3': 'receiptLocal' };
const ACTIVE: SyncStatus[] = ['queued', 'uploading_drive', 'syncing_supabase'];

export class StorageFullError extends Error {
  constructor(m = '手機儲存空間不足，請先同步或清出空間後再存單據') { super(m); this.name = 'StorageFullError'; }
}
class AuthRequired extends Error {
  provider: 'google' | 'supabase';
  constructor(provider: 'google' | 'supabase', m: string) { super(m); this.name = 'AuthRequired'; this.provider = provider; }
}
class NetworkInterrupted extends Error {
  constructor(m = '網路中斷，恢復連線後會自動續傳') { super(m); this.name = 'NetworkInterrupted'; }
}

// ---------------- 小工具 ----------------
const now = () => new Date().toISOString();
const errMsg = (e: unknown) => String((e as Error)?.message || e || '未知錯誤').slice(0, 300);

function isNetworkError(e: unknown): boolean {
  if (!navigator.onLine) return true;
  const msg = errMsg(e);
  return (e as Error)?.name === 'TypeError' || /failed to fetch|load failed|network|networkerror|fetch failed|timeout|ERR_INTERNET/i.test(msg);
}
function isGoogleAuthError(e: unknown): boolean {
  return (e as Error)?.name === 'AuthError' || /登入已過期/.test(errMsg(e));
}

const listeners = new Set<(s: QueueState) => void>();
let syncing = false;
let lastError: string | null = null;

async function put(item: ExpenseQueueItem) {
  item.updated_at = now();
  await db.put(STORE, item);
  emitDbChange();
  void notify();
}

async function notify() {
  if (!listeners.size) return;
  const s = await getQueueState();
  listeners.forEach((fn) => fn(s));
}

// ---------------- 儲存空間 ----------------
export async function ensurePersistentStorage(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}

export async function storageEstimate(): Promise<{ usage: number; quota: number; free: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e || !e.quota) return null;
    return { usage: e.usage || 0, quota: e.quota, free: e.quota - (e.usage || 0) };
  } catch { return null; }
}

// ---------------- 對外 API ----------------
export interface EnqueueInput {
  expense: ExpenseQueueItem['expense'];
  receipt?: { blob: Blob; folder: ReceiptFolder; fileName: string } | null;
  /** 入帳後順手寫進既有 Google 試算表（offline.js buildSheetRow 的 record） */
  sheetRecord?: Record<string, unknown> | null;
}

/**
 * 建立一筆離線記帳：立即產生 client_tx_id，連同壓縮後的收據 Blob 存進 IndexedDB。
 * 連線中會在背景立刻嘗試同步（不阻塞呼叫端）。
 */
export async function enqueueExpense(input: EnqueueInput): Promise<ExpenseQueueItem> {
  const bytes = input.receipt?.blob.size || 0;
  const est = await storageEstimate();
  if (est && est.free < bytes + STORAGE_HEADROOM_BYTES) throw new StorageFullError();
  void ensurePersistentStorage();

  const item: ExpenseQueueItem = {
    client_tx_id: crypto.randomUUID(),
    status: 'queued',
    resume_status: null,
    created_at: now(),
    updated_at: now(),
    attempts: 0,
    last_error: null,
    auth_provider: null,
    expense: input.expense,
    receipt: input.receipt
      ? { blob: input.receipt.blob, folder: input.receipt.folder, file_name: input.receipt.fileName, bytes }
      : null,
    drive: null,
    expense_id: null,
    synced_at: null,
    sheet: input.sheetRecord ? { record: input.sheetRecord, done: false, error: null } : null,
  };
  try {
    await put(item);
  } catch (e) {
    if ((e as DOMException)?.name === 'QuotaExceededError') throw new StorageFullError();
    throw e;
  }
  if (navigator.onLine) void syncNow();
  return item;
}

export async function listQueue(): Promise<ExpenseQueueItem[]> {
  const items = (await db.all(STORE)) as ExpenseQueueItem[];
  return items.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** 待同步筆數（不含 synced） */
export async function getPendingCount(): Promise<number> {
  return (await listQueue()).filter((i) => i.status !== 'synced').length;
}

export async function getQueueState(): Promise<QueueState> {
  const items = await listQueue();
  const pause = (await db.get('kv', KV_PAUSE)) as { provider: 'google' | 'supabase'; at: string } | undefined;
  return {
    pending: items.filter((i) => i.status !== 'synced').length,
    failed: items.filter((i) => i.status === 'failed').length,
    authRequired: !!pause,
    authProvider: pause?.provider ?? null,
    syncing,
    lastSyncAt: ((await db.get('kv', KV_LAST_SYNC)) as string | undefined) ?? null,
    lastError,
  };
}

export function subscribeQueue(fn: (s: QueueState) => void): () => void {
  listeners.add(fn);
  void getQueueState().then(fn);
  return () => { listeners.delete(fn); };
}

/** 使用者重新登入後呼叫：解除暫停並立刻同步 */
export async function resumeAfterAuth(): Promise<SyncResult> {
  await db.del('kv', KV_PAUSE);
  const items = await listQueue();
  for (const it of items.filter((i) => i.status === 'auth_required')) {
    it.status = it.resume_status || (it.drive ? 'syncing_supabase' : 'queued');
    it.auth_provider = null;
    await put(it);
  }
  return syncNow();
}

/** 失敗的單筆改回可續傳狀態後重試 */
export async function retryItem(clientTxId: string): Promise<SyncResult> {
  const it = (await db.get(STORE, clientTxId)) as ExpenseQueueItem | undefined;
  if (it && it.status === 'failed') {
    it.status = it.drive ? 'syncing_supabase' : 'queued';
    it.last_error = null;
    await put(it);
  }
  return syncNow();
}

/** 修正帳務欄位（例如金額打錯被驗證擋下）後重試；已入帳的不可改 */
export async function updateQueuedExpense(clientTxId: string, patch: Partial<ExpenseQueueItem['expense']>): Promise<void> {
  const it = (await db.get(STORE, clientTxId)) as ExpenseQueueItem | undefined;
  if (!it || it.status === 'synced' || it.expense_id) throw new Error('已入帳的紀錄請到記帳系統修改');
  it.expense = { ...it.expense, ...patch };
  if (it.status === 'failed') it.status = it.drive ? 'syncing_supabase' : 'queued';
  await put(it);
}

/**
 * 使用者手動刪除（UI 必須先跳確認）。同步流程本身絕不刪除未同步資料。
 * 注意：若收據已上傳 Drive，Drive 上的檔案會保留。
 */
export async function discardItem(clientTxId: string, opts: { confirmed: boolean }): Promise<void> {
  if (!opts?.confirmed) throw new Error('刪除未同步記帳需要使用者確認');
  await db.del(STORE, clientTxId);
  emitDbChange();
  void notify();
}

/** 清掉超過保留天數的已同步紀錄（收據 Blob 在同步成功當下就已釋放） */
export async function pruneSynced(days = SYNCED_RETENTION_DAYS): Promise<number> {
  const cutoff = Date.now() - days * 86400_000;
  let n = 0;
  for (const it of await listQueue()) {
    if (it.status === 'synced' && it.synced_at && Date.parse(it.synced_at) < cutoff && (!it.sheet || it.sheet.done)) {
      await db.del(STORE, it.client_tx_id); n++;
    }
  }
  if (n) { emitDbChange(); void notify(); }
  return n;
}

export interface SyncResult {
  synced: number;
  failed: number;
  remaining: number;
  paused: 'google' | 'supabase' | null;
  interrupted: boolean;
  skipped?: 'offline' | 'busy' | 'not_configured' | 'paused';
}

/**
 * 立即同步（「手動立即同步」按鈕、online 事件都呼叫這個）。
 * 同一時間只跑一個（跨分頁用 Web Locks）。
 */
export async function syncNow(): Promise<SyncResult> {
  const empty = (skipped: SyncResult['skipped']): SyncResult => ({ synced: 0, failed: 0, remaining: -1, paused: null, interrupted: false, skipped });
  if (!isSupabaseConfigured) return empty('not_configured');
  if (!navigator.onLine) return empty('offline');
  if (syncing) return empty('busy');
  const pause = (await db.get('kv', KV_PAUSE)) as { provider: 'google' | 'supabase' } | undefined;
  if (pause) return { ...empty('paused'), paused: pause.provider };

  const run = async (): Promise<SyncResult> => {
    syncing = true; lastError = null; void notify();
    const result: SyncResult = { synced: 0, failed: 0, remaining: 0, paused: null, interrupted: false };
    try {
      const items = await listQueue();
      for (const it of items) {
        if (ACTIVE.includes(it.status)) {
          const outcome = await processItem(it);
          if (outcome === 'synced') result.synced++;
          else if (outcome === 'failed') result.failed++;
          else if (outcome === 'auth') { result.paused = it.auth_provider ?? null; break; }
          else if (outcome === 'network') { result.interrupted = true; break; }
        } else if (it.status === 'synced' && it.sheet && !it.sheet.done) {
          await mirrorToSheet(it).catch(() => {});
        }
      }
      await db.put('kv', now(), KV_LAST_SYNC);
      void pruneSynced();
    } finally {
      syncing = false;
      result.remaining = await getPendingCount();
      void notify();
    }
    return result;
  };

  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (locks?.request) {
    const r = await locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => (lock ? run() : null));
    return r ?? empty('busy');
  }
  return run();
}

// ---------------- 單筆處理 ----------------
type Outcome = 'synced' | 'failed' | 'auth' | 'network';

async function processItem(it: ExpenseQueueItem): Promise<Outcome> {
  it.attempts += 1;
  try {
    // 階段一：Google Drive（已有 drive_file_id 就跳過 → 斷點續傳）
    if (it.receipt && !it.drive) {
      it.status = 'uploading_drive';
      await put(it);
      await uploadReceipt(it);
    }

    // 階段二：Supabase 原子性入帳（client_tx_id 冪等）
    it.status = 'syncing_supabase';
    await put(it);
    const session = await getValidSession();
    if (!session) throw new SupabaseAuthError();

    const params: CreateExpenseParams = {
      ...it.expense,
      p_client_tx_id: it.client_tx_id,
      p_receipt_folder: it.receipt?.folder ?? it.expense.p_receipt_folder ?? null,
      p_drive_file_id: it.drive?.file_id ?? null,
      p_drive_file_name: it.drive?.file_name ?? null,
      p_drive_url: it.drive?.url ?? null,
    };
    const res = await createExpenseWithSplits(params);

    it.expense_id = res.expense_id;
    it.status = 'synced';
    it.synced_at = now();
    it.last_error = null;
    it.resume_status = null;
    if (it.receipt) it.receipt.blob = null; // 原檔已在 Drive，釋放本機空間
    await put(it);

    if (it.sheet && !it.sheet.done) await mirrorToSheet(it).catch(() => {});
    return 'synced';
  } catch (e) {
    return handleError(it, e);
  }
}

async function uploadReceipt(it: ExpenseQueueItem) {
  const r = it.receipt!;
  if (!r.blob) throw Object.assign(new Error('本機收據圖檔遺失，無法上傳 Drive'), { validation: true });
  if (!hasValidToken()) throw new AuthRequired('google', 'Google 登入已過期，請重新登入後繼續同步');
  const parentId = CONFIG.folders[FOLDER_KEY[r.folder]];
  if (!parentId) throw Object.assign(new Error(`未設定 ${r.folder} 資料夾 ID`), { validation: true });

  // 先找回「已上傳但回應遺失」的檔案
  const existing = await google.findByAppProperty('client_tx_id', it.client_tx_id, parentId).catch((e: unknown) => {
    if (isGoogleAuthError(e) || isNetworkError(e)) throw e;
    return [];
  });
  let file = existing[0] as { id: string; webViewLink?: string; name?: string } | undefined;
  if (!file) {
    file = await google.upload(r.blob, r.file_name, parentId, { appProperties: { client_tx_id: it.client_tx_id } });
  }
  it.drive = {
    file_id: file!.id,
    url: file!.webViewLink || `https://drive.google.com/file/d/${file!.id}/view`,
    file_name: file!.name || r.file_name,
  };
  // 立刻落地：之後任何失敗都不會再重傳 Drive
  it.status = 'syncing_supabase';
  await put(it);
}

async function mirrorToSheet(it: ExpenseQueueItem) {
  if (!it.sheet || it.sheet.done) return;
  const rec = it.sheet.record as { ledger?: string };
  const sheet = (CONFIG.sheets as Record<string, { id?: string }>)[rec.ledger === 'fund' ? 'fund' : 'expense'];
  if (!sheet?.id) { it.sheet.done = true; await put(it); return; }
  if (!hasValidToken()) return; // 等下次有 Google 登入再補
  try {
    const spec = buildSheetRow(it.sheet.record, it.drive?.url || '');
    const n = await google.firstEmptyRow(sheet.id, spec.keyCol, spec.startRow);
    await google.batchUpdate(sheet.id, spec.cells(n));
    it.sheet.done = true; it.sheet.error = null;
  } catch (e) {
    it.sheet.error = errMsg(e);
  }
  await put(it);
}

async function handleError(it: ExpenseQueueItem, e: unknown): Promise<Outcome> {
  const msg = errMsg(e);
  it.last_error = msg;
  lastError = msg;

  if (e instanceof AuthRequired || isGoogleAuthError(e) || e instanceof SupabaseAuthError || isSupabaseAuthError(e)) {
    const provider: 'google' | 'supabase' = e instanceof AuthRequired ? e.provider : isGoogleAuthError(e) ? 'google' : 'supabase';
    it.resume_status = it.drive ? 'syncing_supabase' : 'queued';
    it.status = 'auth_required';
    it.auth_provider = provider;
    await put(it);
    await db.put('kv', { provider, at: now() }, KV_PAUSE); // 暫停整個佇列，等使用者重新登入
    return 'auth';
  }

  if (e instanceof NetworkInterrupted || isNetworkError(e)) {
    // 回到可續傳狀態，不算失敗
    it.status = it.drive ? 'syncing_supabase' : 'queued';
    it.last_error = '網路中斷，恢復連線後會自動續傳';
    await put(it);
    return 'network';
  }

  if ((e as { validation?: boolean })?.validation || isSupabaseValidationError(e)) {
    it.resume_status = it.drive ? 'syncing_supabase' : 'queued';
    it.status = 'failed';
    await put(it);
    return 'failed';
  }

  // 其他（5xx、未知）：保留可續傳狀態，停止本輪，下次再試
  it.status = it.drive ? 'syncing_supabase' : 'queued';
  await put(it);
  return 'network';
}

// ---------------- 自動觸發 ----------------
let initialized = false;

/** App 啟動時呼叫一次：監聽 online、切回前景時自動同步 */
export function initOfflineSync(): () => void {
  if (initialized || !isSupabaseConfigured) return () => {};
  initialized = true;
  const onOnline = () => { void syncNow(); };
  const onVisible = () => { if (document.visibilityState === 'visible' && navigator.onLine) void syncNow(); };
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  void ensurePersistentStorage();
  if (navigator.onLine) setTimeout(() => { void syncNow(); }, 1500);
  return () => {
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    initialized = false;
  };
}
