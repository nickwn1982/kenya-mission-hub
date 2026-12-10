// 分帳結算：純函式（顯示分類、金額格式、LINE 群組用文字），方便單元測試

/** 淨額絕對值小於 1 元視為已結清（避免匯率換算的小數尾差） */
export const SETTLE_EPSILON = 1;

export const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** 正數＝應退款、負數＝需補繳 */
export function classify(net) {
  const n = num(net);
  if (Math.abs(n) < SETTLE_EPSILON) return 'settled';
  return n > 0 ? 'refund' : 'owe';
}

export const LABEL = { refund: '應退', owe: '需補', settled: '已結清' };

/** NT$ 整數千分位（結算只看到元） */
export function fmtTWD(v, { sign = false } = {}) {
  const n = Math.round(num(v));
  const s = Math.abs(n).toLocaleString('en-US');
  if (!sign || n === 0) return `${n < 0 ? '-' : ''}NT$${s}`;
  return `${n > 0 ? '+' : '-'}NT$${s}`;
}

/** 排序：需補（欠最多在前）→ 應退（退最多在前）→ 已結清；停用者排最後 */
export function sortSettlement(rows) {
  const rank = { owe: 0, refund: 1, settled: 2 };
  return [...rows].sort((a, b) => {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
    const ca = classify(a.net_balance_twd); const cb = classify(b.net_balance_twd);
    if (ca !== cb) return rank[ca] - rank[cb];
    return Math.abs(num(b.net_balance_twd)) - Math.abs(num(a.net_balance_twd));
  });
}

export function totals(rows) {
  let refund = 0; let owe = 0;
  for (const r of rows) {
    const n = num(r.net_balance_twd);
    const c = classify(n);
    if (c === 'refund') refund += n;
    if (c === 'owe') owe += -n;
  }
  return { refund, owe };
}

/** 一鍵複製到 LINE 群組的結算文字 */
export function buildSettlementText(rows, pool, now = new Date()) {
  const d = `${now.getMonth() + 1}/${now.getDate()}`;
  const pending = num(pool?.pending_count);
  const lines = [`【2027 肯亞短宣・分帳結算】截至 ${d}${pending ? `（含待核銷 ${pending} 筆，數字可能再變動）` : ''}`];
  if (pool) lines.push(`公費池：預繳 ${fmtTWD(pool.total_deposited_twd)}／支出 ${fmtTWD(pool.total_pool_spent_twd)}／剩餘 ${fmtTWD(pool.pool_balance_twd)}`);
  const group = { owe: [], refund: [], settled: [] };
  for (const r of sortSettlement(rows.filter((x) => x.is_active))) group[classify(r.net_balance_twd)].push(r);
  if (group.owe.length) lines.push(`需補繳：${group.owe.map((r) => `${r.display_name} ${fmtTWD(-num(r.net_balance_twd))}`).join('、')}`);
  if (group.refund.length) lines.push(`應退款：${group.refund.map((r) => `${r.display_name} ${fmtTWD(r.net_balance_twd)}`).join('、')}`);
  if (group.settled.length) lines.push(`已結清：${group.settled.map((r) => r.display_name).join('、')}`);
  return lines.join('\n');
}

/** 未設定 Supabase 時（展示模式）用的假資料 */
export const DEMO_SETTLEMENT = [
  { member_id: 'm1', display_name: '劉乃一', role: 'member', is_active: true, total_deposited_twd: 30000, total_personal_paid_twd: 1200, total_share_twd: 28650, net_balance_twd: 2550 },
  { member_id: 'm2', display_name: '翁玲芝', role: 'member', is_active: true, total_deposited_twd: 30000, total_personal_paid_twd: 0, total_share_twd: 31800, net_balance_twd: -1800 },
  { member_id: 'm3', display_name: '李玉雯', role: 'finance', is_active: true, total_deposited_twd: 30000, total_personal_paid_twd: 0, total_share_twd: 30000, net_balance_twd: 0 },
  { member_id: 'm4', display_name: '温國政', role: 'treasurer', is_active: true, total_deposited_twd: 30000, total_personal_paid_twd: 3500, total_share_twd: 29900, net_balance_twd: 3600 },
  { member_id: 'm5', display_name: '吳雨儂', role: 'member', is_active: true, total_deposited_twd: 25000, total_personal_paid_twd: 0, total_share_twd: 29350, net_balance_twd: -4350 },
  { member_id: 'm6', display_name: '羅紫琳', role: 'member', is_active: true, total_deposited_twd: 30000, total_personal_paid_twd: 0, total_share_twd: 30000, net_balance_twd: 0 },
];
export const DEMO_POOL = { total_deposited_twd: 175000, total_pool_spent_twd: 175000, pool_balance_twd: 0, pending_count: 2 };
export const DEMO_PENDING = [
  { id: 'p1', expense_date: '2026-12-08', stage: '行前籌備', category: '教材', description: 'VBS 美勞材料', vendor: '大創', currency: 'TWD', amount: 1200, twd_amount: 1200, funding_source: 'personal', paid_by_member_id: 'm1', pay_method: '現金', note: null, drive_url: null, created_at: '2026-12-08T10:00:00Z', created_by: 'm1' },
  { id: 'p2', expense_date: '2026-12-09', stage: '行前籌備', category: '交通', description: '機場接駁訂金', vendor: null, currency: 'USD', amount: 50, twd_amount: 1625, funding_source: 'pool', paid_by_member_id: null, pay_method: '轉帳', note: null, drive_url: null, created_at: '2026-12-09T10:00:00Z', created_by: 'm4' },
];
