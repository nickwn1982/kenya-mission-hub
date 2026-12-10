// 隊員驗證閘門：內部連結（Meet、排練地點、物資表）只在通過時渲染
import { USE_MOCK, CONFIG, matchMember } from './config.js';

/**
 * 是否為已驗證隊員。
 * - 展示模式：一律通過（假資料）
 * - 真實模式：已登入 Google，且（有設定隊員 Gmail 名單時）對得到隊員
 * - 離線：沿用本機最後一次驗證成功的紀錄（登出即清除），馬賽無網時仍可用
 */
export function isVerifiedMember(user, remembered) {
  if (USE_MOCK) return true;
  if (user) {
    const hasEmails = CONFIG.team.some((m) => m.email);
    return !hasEmails || !!matchMember(user);
  }
  return !!remembered;
}
