// 《約拿與大魚》三語旁白音檔：語言定義與檔名分類（純函式，可單元測試）
// Drive 命名慣例（放在 1-4_戲劇素材／約拿與大魚Jonah_and_the_Fish）：
//   約拿與大魚_中文.mp3、約拿與大魚_English.mp3、約拿與大魚_Kiswahili.mp3
// 之後要換新版音檔，只要用同名檔案取代 Drive 上的舊檔，APP 下次下載就會抓到新版。
export const JONAH_LANGS = [
  { key: 'zh', label: '中文', sub: '中文旁白', fileHint: '約拿與大魚_中文', duration: 420 },
  { key: 'en', label: 'English', sub: '英文旁白', fileHint: '約拿與大魚_English', duration: 407 },
  { key: 'sw', label: 'Kiswahili', sub: '史瓦希里語', fileHint: '約拿與大魚_Kiswahili', duration: 407 },
];

const LANG_PATTERNS = [
  ['sw', /kiswahili|swahili|史瓦希里|斯瓦希里/i],
  ['en', /english|英文|英語/i],
  ['zh', /中文|國語|華語|mandarin|chinese/i],
];

/** 依檔名判斷語言；不是約拿音檔或判不出語言回傳 null */
export function classifyJonahAudio(name = '') {
  if (!/約拿|jonah|yona/i.test(name)) return null;
  for (const [key, re] of LANG_PATTERNS) if (re.test(name)) return key;
  return null;
}

export const fmtTime = (s) => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};
