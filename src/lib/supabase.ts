// Supabase 用戶端：只放記帳資料（帳目、分攤、預繳、匯率）。收據原檔仍在 Google Drive。
// 前端只用 anon key（公開值）；資料權限全部由資料庫 RLS 控制。
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CreateExpenseParams, CreateExpenseResult, ExchangeRate, ExpenseStatus, MemberSettlement, PendingExpense, PoolSummary, TeamMember,
} from '../types/finance';

const env = import.meta.env;
const url = (env.VITE_SUPABASE_URL as string | undefined) || '';
const anonKey = (env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,        // localStorage：PWA 重開、離線 3 天後回來仍可用 refresh token 續期
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'kmh.supabase.auth',
    },
  })
  : null;

export class SupabaseAuthError extends Error {
  constructor(message = '記帳系統登入已過期，請重新登入') {
    super(message);
    this.name = 'SupabaseAuthError';
  }
}

function client(): SupabaseClient {
  if (!supabase) throw new Error('Supabase 尚未設定（VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY）');
  return supabase;
}

/** Google 登入 Supabase（整頁導向，回來後 supabase-js 會自動接住 session） */
export async function signInSupabaseWithGoogle(): Promise<void> {
  const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;
  const { error } = await client().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut({ scope: 'local' });
}

/**
 * 取得可用的 session。access token 快過期時嘗試 refresh；
 * 離線或 refresh token 失效則回傳 null（呼叫端改為 auth_required，不刪資料）。
 */
export async function getValidSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const s = data.session;
  if (!s) return null;
  const expMs = (s.expires_at ?? 0) * 1000;
  if (expMs - Date.now() > 60_000) return s;
  if (!navigator.onLine) return null;
  const { data: refreshed, error } = await supabase.auth.refreshSession();
  if (error || !refreshed.session) return null;
  return refreshed.session;
}

export function onSupabaseAuthChange(fn: (session: Session | null) => void): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_evt, session) => fn(session));
  return () => data.subscription.unsubscribe();
}

// ---------------- 錯誤分類 ----------------
interface PgError { code?: string; message?: string; status?: number; details?: string; hint?: string }

/** JWT 過期／未登入／不在白名單 → 需要重新登入 */
export function isSupabaseAuthError(err: unknown): boolean {
  const e = (err || {}) as PgError;
  if (e instanceof SupabaseAuthError) return true;
  if (e.status === 401) return true;
  if (e.code === 'PGRST301' || e.code === 'PGRST302' || e.code === '42501') return true;
  return /jwt|token.*expired|not_team_member|invalid claim/i.test(e.message || '');
}

/** 資料本身有問題（重試也不會成功）→ failed，等人修正 */
export function isSupabaseValidationError(err: unknown): boolean {
  const e = (err || {}) as PgError;
  return ['22023', '22P02', '23502', '23503', '23514', 'P0001', 'PGRST202', 'PGRST204'].includes(e.code || '');
}

// ---------------- 資料存取 ----------------
export async function createExpenseWithSplits(params: CreateExpenseParams): Promise<CreateExpenseResult> {
  const { data, error } = await client().rpc('create_expense_with_splits', params);
  if (error) throw error;
  return data as CreateExpenseResult;
}

export async function fetchTeamMembers(): Promise<TeamMember[]> {
  const { data, error } = await client().from('team_members').select('*').order('created_at');
  if (error) throw error;
  return (data || []) as TeamMember[];
}

export async function fetchMyMember(): Promise<TeamMember | null> {
  const s = await getValidSession();
  const email = s?.user?.email?.toLowerCase();
  if (!email) return null;
  // 由伺服器端 current_member_id() 判斷（含 002 的備用信箱 alt_emails）
  const { data: id, error: rpcErr } = await client().rpc('current_member_id');
  if (rpcErr) throw rpcErr;
  if (!id) return null;
  const { data, error } = await client().from('team_members').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as TeamMember | null) ?? null;
}

export async function fetchExchangeRates(): Promise<ExchangeRate[]> {
  const { data, error } = await client().from('exchange_rates').select('*');
  if (error) throw error;
  return (data || []) as ExchangeRate[];
}

export async function fetchSettlement(): Promise<MemberSettlement[]> {
  const { data, error } = await client().from('v_member_settlement').select('*').order('display_name');
  if (error) throw error;
  return (data || []) as MemberSettlement[];
}

export async function fetchPoolSummary(): Promise<PoolSummary | null> {
  const { data, error } = await client().from('v_pool_summary').select('*').maybeSingle();
  if (error) throw error;
  return (data as PoolSummary | null) ?? null;
}

/** 待核銷清單（含代墊人姓名）；RLS 讓全體團員可讀，核准／駁回由 RLS 限 finance/treasurer */
export async function fetchPendingExpenses(): Promise<PendingExpense[]> {
  const { data, error } = await client()
    .from('expenses')
    .select('id, expense_date, stage, category, description, vendor, currency, amount, twd_amount, funding_source, paid_by_member_id, pay_method, note, drive_url, created_at, created_by')
    .eq('status', 'pending')
    .order('expense_date', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []) as PendingExpense[];
}

/**
 * 核准／駁回一筆帳。只更新仍為 pending 的列，避免兩位財務同時操作時重複核銷；
 * 回傳 false 代表這筆已被別人處理（或沒有權限，RLS 會讓更新 0 列）。
 */
export async function reviewExpense(id: string, status: Exclude<ExpenseStatus, 'pending'>, reviewNote?: string | null): Promise<boolean> {
  const { data, error } = await client()
    .from('expenses')
    .update({ status, review_note: reviewNote?.trim() || null })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id');
  if (error) throw error;
  return (data || []).length > 0;
}
