// 「快拍單據」表單 → Supabase 記帳佇列輸入
import { receiptFileName } from './offline.js';
import { normName } from './config.js';
import type { EnqueueInput } from './offlineSyncQueue';
import type { Currency, TeamMember } from '../types/finance';

export interface ReceiptForm {
  target: 'pre' | 'local';
  ledger: 'expense' | 'fund';
  date: string;
  item: string;
  currency: Currency;
  amount: number;
  rate: number | '';
  category?: string;
  payMethod?: string;
  receiptType?: string;
  handler: string;
}

export const TEAM_CACHE_KEY = 'supabase.team';

/** 經手人姓名 → team_members.id（離線時用快取；對不到就交給 RPC 預設為登入者） */
export function memberIdByName(team: TeamMember[] | null | undefined, name: string): string | null {
  const n = normName(name || '');
  if (!n || !team?.length) return null;
  const hit = team.find((m) => normName(m.display_name) === n)
    || team.find((m) => normName(m.display_name).includes(n) || n.includes(normName(m.display_name)));
  return hit?.id ?? null;
}

export function receiptToExpenseInput(f: ReceiptForm, blob: Blob | null, team?: TeamMember[] | null): EnqueueInput {
  const pool = f.payMethod === '公積金萬用罐';
  const folder = f.target === 'pre' ? '5-2' : '5-3';
  return {
    expense: {
      p_expense_date: f.date,
      p_stage: f.target === 'pre' ? '行前籌備' : '肯亞現地',
      p_category: f.category || null,
      p_description: f.item.trim(),
      p_currency: f.currency,
      p_amount: Number(f.amount),
      p_fx_rate_to_twd: f.currency === 'TWD' ? 1 : Number(f.rate) || null,
      p_funding_source: pool ? 'pool' : 'personal',
      p_paid_by_member_id: pool ? null : memberIdByName(team, f.handler),
      p_pay_method: f.payMethod || null,
      p_note: [f.receiptType, `經手人：${f.handler}`, 'App 快拍上傳'].filter(Boolean).join('｜'),
      p_receipt_folder: folder,
      p_split_mode: 'equal_all',
      p_remainder_to: 'payer',
    },
    receipt: blob ? { blob, folder, fileName: receiptFileName(f) } : null,
    sheetRecord: { ...f },
  };
}
