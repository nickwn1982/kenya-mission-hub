// Supabase 記帳資料表型別（對應 supabase/migrations/001_kenya_vbs_finance.sql）

export type Currency = 'TWD' | 'USD' | 'KES';
export type MemberRole = 'finance' | 'treasurer' | 'member';
export type FundingSource = 'pool' | 'personal';
export type ExpenseStatus = 'pending' | 'approved' | 'rejected';
export type ReceiptFolder = '5-2' | '5-3';
export type Stage = '行前籌備' | '肯亞現地';
export type SplitMode = 'equal_all' | 'equal_selected' | 'custom';

export interface TeamMember {
  id: string;
  email: string;
  display_name: string;
  role: MemberRole;
  is_active: boolean;
  /** 002：備用登入信箱（同一人兩個 Google 帳號） */
  alt_emails?: string[];
  created_at: string;
}

export interface ExchangeRate {
  currency: Currency;
  rate_to_twd: number;
  note: string | null;
  updated_at: string;
}

export interface PoolDeposit {
  id: string;
  member_id: string;
  currency: Extract<Currency, 'TWD' | 'USD'>;
  amount: number;
  fx_rate_to_twd: number;
  readonly twd_amount: number;
  deposited_on: string;
  received_by: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  client_tx_id: string;
  expense_date: string;
  stage: Stage | null;
  category: string | null;
  description: string;
  vendor: string | null;
  currency: Currency;
  amount: number;
  fx_rate_to_twd: number;
  readonly twd_amount: number;
  funding_source: FundingSource;
  paid_by_member_id: string | null;
  pay_method: string | null;
  note: string | null;
  receipt_folder: ReceiptFolder | null;
  drive_file_id: string | null;
  drive_file_name: string | null;
  drive_url: string | null;
  status: ExpenseStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  member_id: string;
  share_amount: number;
  share_twd: number;
  created_at: string;
}

export interface MemberSettlement {
  member_id: string;
  display_name: string;
  role: MemberRole;
  is_active: boolean;
  total_deposited_twd: number;
  total_personal_paid_twd: number;
  total_share_twd: number;
  /** 正數＝應退款；負數＝需補繳 */
  net_balance_twd: number;
}

export interface PoolSummary {
  total_deposited_twd: number;
  total_pool_spent_twd: number;
  pool_balance_twd: number;
  pending_count: number;
}

/** 結算頁待核銷清單用的欄位子集 */
export type PendingExpense = Pick<Expense,
  'id' | 'expense_date' | 'stage' | 'category' | 'description' | 'vendor' | 'currency' | 'amount' | 'twd_amount'
  | 'funding_source' | 'paid_by_member_id' | 'pay_method' | 'note' | 'drive_url' | 'created_at' | 'created_by'>;

export interface CustomSplit {
  member_id: string;
  share_amount: number;
}

/** create_expense_with_splits 的參數（帳務欄位；Drive 欄位由同步佇列在上傳後補上） */
export interface CreateExpenseParams {
  p_client_tx_id: string;
  p_description: string;
  p_currency: Currency;
  p_amount: number;
  p_funding_source: FundingSource;
  p_expense_date?: string;
  p_paid_by_member_id?: string | null;
  p_fx_rate_to_twd?: number | null;
  p_category?: string | null;
  p_vendor?: string | null;
  p_stage?: Stage | null;
  p_pay_method?: string | null;
  p_note?: string | null;
  p_receipt_folder?: ReceiptFolder | null;
  p_drive_file_id?: string | null;
  p_drive_file_name?: string | null;
  p_drive_url?: string | null;
  p_split_mode?: SplitMode;
  p_split_member_ids?: string[] | null;
  p_custom_splits?: CustomSplit[] | null;
  p_remainder_to?: 'payer' | 'first';
}

export interface CreateExpenseResult {
  expense_id: string;
  already_existed: boolean;
}

// ---------------- 離線佇列 ----------------

export type SyncStatus =
  | 'queued'
  | 'uploading_drive'
  | 'syncing_supabase'
  | 'synced'
  | 'failed'
  | 'auth_required';

export interface QueuedReceipt {
  /** 壓縮後的收據圖檔；同步成功後清除以釋放空間 */
  blob: Blob | null;
  folder: ReceiptFolder;
  file_name: string;
  bytes: number;
}

export interface DriveResult {
  file_id: string;
  url: string;
  file_name: string;
}

/** 同步成功後順手寫進既有 Google 試算表（可選；失敗不影響入帳） */
export interface SheetMirror {
  /** offline.js buildSheetRow() 需要的原始表單資料 */
  record: Record<string, unknown>;
  done: boolean;
  error?: string | null;
}

export interface ExpenseQueueItem {
  client_tx_id: string;
  status: SyncStatus;
  /** 進入 auth_required／failed 前最後一個可續傳狀態 */
  resume_status?: SyncStatus | null;
  created_at: string;
  updated_at: string;
  attempts: number;
  last_error: string | null;
  /** auth_required 時是哪一邊過期 */
  auth_provider?: 'google' | 'supabase' | null;
  expense: Omit<CreateExpenseParams, 'p_client_tx_id' | 'p_drive_file_id' | 'p_drive_url' | 'p_drive_file_name'>;
  receipt: QueuedReceipt | null;
  drive: DriveResult | null;
  expense_id: string | null;
  synced_at: string | null;
  sheet?: SheetMirror | null;
}

export interface QueueState {
  pending: number;
  failed: number;
  authRequired: boolean;
  authProvider: 'google' | 'supabase' | null;
  syncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}
