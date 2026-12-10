// PWA v2：12/7 會議定案內容（敬拜歌單、排練、馬賽 3 天品格營、行前檢核清單、延伸事工）
// 全部為靜態資料，隨 bundle 進入 Workbox precache → 無網路也能讀。
// 內部連結（Meet、排練地點、物資表）只在隊員登入驗證後由元件渲染，請勿在未登入畫面引用。

const env = import.meta.env;

// ---------- 敬拜歌單 ----------
export const WORSHIP_SETS = [
  {
    key: 'maasai',
    title: '馬賽兒童營詩歌',
    sub: '5 首＋〈One Way〉簡化版',
    playlist: 'https://music.youtube.com/watch?v=rIOTdPgX010&list=QPWc0AotFx9d8D0jnhWGCm1FhCshJOyKnxh',
    songs: [
      { title: 'Jesus Loves Me', url: 'https://www.youtube.com/watch?v=rIOTdPgX010' },
      { title: 'This Little Light of Mine', url: 'https://www.youtube.com/watch?v=Z8d7LJhcRUk' },
      { title: 'My God Is So Big', url: 'https://www.youtube.com/watch?v=xwy__ZpQ2N0' },
      { title: 'Jesus You Are My Superhero', url: 'https://www.youtube.com/watch?v=a_QBlJ4_LYg' },
      { title: 'Hakuna Mungu Kama Wewe', url: 'https://www.youtube.com/watch?v=GY7KTxxk-HI' },
    ],
    note: '12/7 決議：保留〈One Way〉帶動唱（簡化版）。',
  },
  {
    key: 'sunday',
    title: '1/17 華人教會主日敬拜',
    sub: '主選＋奉獻＋備案',
    playlist: 'https://music.youtube.com/watch?v=YaJ5gof0YNQ&list=QPdJBGx0V6JSLcGARKMcarFFaWDKaW8tuCe',
    groups: [
      { label: '主選', songs: ['恩典之路', '我們愛', '泥土的禱告'] },
      { label: '奉獻', songs: ['主我獻上生命給你／我的生命獻給祢'] },
      { label: '備案', songs: ['這一生最美的祝福', '恩典的記號'] },
    ],
    note: '講道主題《真正高品質的人生》（加拉太書 5:22–24）',
  },
];

// ---------- 行前排練（木柵基督徒聚會） ----------
export const VENUE = {
  name: '木柵基督徒聚會',
  address: '臺北市文山區木柵路二段57號B1',
  google: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('台北市文山區木柵路二段57號B1 木柵基督徒聚會'),
  apple: 'https://maps.apple.com/?q=' + encodeURIComponent('台北市文山區木柵路二段57號B1'),
};

export const REHEARSALS = [
  { date: '2026-12-18', time: '18:30–20:30', title: '敬拜彩排', venue: true },
  { date: '2026-12-20', time: '14:00–18:00', title: '戲劇彩排', venue: true },
  { date: '2027-01-06', time: '', title: '巴拿巴學院課堂試演', note: '比照戶外：用充電藍牙喇叭', venue: false },
];

// ---------- 9 日總行程 ----------
export const ITINERARY = [
  { date: '2027-01-15', title: '台灣出發', note: '機場集合（時間依機票）' },
  { date: '2027-01-16', title: '抵達奈洛比', note: '過海關兩兩分開、迅速通關；換匯、調時差' },
  { date: '2027-01-17', title: '華人教會主日', note: '主日敬拜＋講道《真正高品質的人生》' },
  { date: '2027-01-18', title: '馬賽品格營 Day 1', note: '約拿與大魚｜無電無網', offline: true, camp: 0 },
  { date: '2027-01-19', title: '馬賽品格營 Day 2', note: '大衛與歌利亞｜無電無網', offline: true, camp: 1 },
  { date: '2027-01-20', title: '馬賽品格營 Day 3', note: '好撒瑪利亞人｜無電無網', offline: true, camp: 2 },
  { date: '2027-01-21', title: '返回奈洛比', note: '補傳離線單據、整理照片' },
  { date: '2027-01-22', title: '奈洛比家庭探訪', note: '家庭探訪＋難民桌遊《穿越邊界》；司庫結帳' },
  { date: '2027-01-23', title: '返抵台灣', note: '' },
];

// ---------- 馬賽 3 天品格營 ----------
export const CAMP_FRAME = ['零電力', '4 色小隊', '2 主控（小蜜蜂＋哨子）＋4 隊輔', '上下午各 2.5 小時'];

// 篩選用短名（對應 CONFIG.team 的全名：包含即可）
export const CAMP_PEOPLE = ['國政', '玲芝', '玉雯', '紫琳', '乃一', '雨儂', '博涵'];

const BALL = [
  ['名字傳球', 'God loves you'],
  ['擊倒歌利亞', 'You are special'],
  ['合力運球', 'Love your neighbor'],
];
const DRAMA = [
  { title: '約拿與大魚', detail: '0.75x 英文音檔 7 分鐘＋前後互動，共 30 分鐘' },
  { title: '大衛與歌利亞', detail: '' },
  { title: '好撒瑪利亞人', detail: '備選：餵飽五千人' },
];

export const CAMP_DAYS = [0, 1, 2].map((i) => ({
  day: i + 1,
  date: ['2027-01-18', '2027-01-19', '2027-01-20'][i],
  slots: [
    {
      key: 'am', label: '上午',
      tasks: [
        { text: '破冰帶動唱', who: [] },
        { text: `球類站：${BALL[i][0]}（${BALL[i][1]}）`, who: ['國政'] },
        { text: '競賽大地遊戲站', who: ['玲芝'] },
        { text: '手作站', who: ['玉雯', '紫琳'] },
      ],
      note: '4 小隊分組同時輪站',
    },
    {
      key: 'noon', label: '中午',
      tasks: [{ text: '發放 100 份點心（麵包／切半香蕉）', who: [] }],
      alert: '隊員用餐請避開孩子（大樹下或車上）',
    },
    {
      key: 'pm', label: '下午',
      tasks: [
        { text: `樹蔭下聖經默劇：${DRAMA[i].title}${DRAMA[i].detail ? `（${DRAMA[i].detail}）` : ''}`, who: [] },
        { text: '貝氏刷牙法衛教＋發放牙刷／鉛筆／橡皮擦／貼紙', who: ['乃一'] },
      ],
    },
    {
      key: 'night', label: '晚間',
      tasks: [{ text: '全隊擘餅與靈修回顧', who: [] }],
      alert: '提醒：自備個人餅杯',
    },
  ],
}));

// ---------- 行前必備檢核清單 ----------
export const SUPPLY_SHEET_URL = env.VITE_SUPPLY_SHEET_URL || 'https://docs.google.com/spreadsheets/d/1s3o3n57u55MZXO2ayYrOmTScf8UIIe6su0F9XTzoZYg/edit';

export const CHECKLIST = [
  {
    key: 'visa', title: '簽證與通關',
    items: [
      { id: 'visa-tourism', text: '線上簽證選 Tourism 申請', warn: '系統無法中途存檔，資料備齊再一次填完' },
      { id: 'visa-insurance', text: '加購保險' },
      { id: 'visa-print', text: '簽證彩色列印，夾在護照中' },
      { id: 'visa-customs', text: '1/16 過海關：兩兩分開、迅速通關' },
    ],
  },
  {
    key: 'money', title: '財務與物資（12/7 定案）',
    items: [
      { id: 'money-usd', text: '備妥新版 100 美元大鈔（勿帶舊版）' },
      { id: 'money-prepay', text: '預繳美金現金交財務（李玉雯）統一支付當地費用' },
      { id: 'money-sheet', text: '在共編《2027肯亞短宣需求物資清單》填自己的頁籤（不另開新檔）', link: 'supply' },
    ],
  },
  {
    key: 'health', title: '健康與裝備',
    items: [
      { id: 'health-clinic', text: '旅遊門診：腸胃藥、止痛藥、A 肝諮詢', sub: '博涵牧師建議不吃瘧疾藥' },
      { id: 'health-vaccine', text: '流感／COVID 疫苗' },
      { id: 'health-sun', text: '防曬、防蚊' },
      { id: 'health-cup', text: '個人擘餅杯' },
      { id: 'health-shade', text: '車用遮陽簾' },
      { id: 'health-swim', text: '泳衣（馬賽豪華露營區）' },
      { id: 'health-bag', text: '個人衣物限 1 件（車內空間吃緊）' },
    ],
  },
  {
    key: 'discipline', title: '紀律與守望',
    items: [
      { id: 'disc-social', text: '短宣全程不上社群媒體', sub: '僅於教會聚會分享代禱與募款' },
      { id: 'disc-prayer', text: '確認 9 天代禱者守望名單' },
    ],
  },
];

export const CHECKLIST_IDS = CHECKLIST.flatMap((g) => g.items.map((i) => i.id));

// ---------- 延伸事工 ----------
export const BORDERLINES = {
  title: '《穿越邊界 Borderlines》離線桌遊',
  url: 'https://nickwn1982.github.io/borderlines-app/',
  note: '1/22 回奈洛比家庭探訪＋難民桌遊使用',
};
