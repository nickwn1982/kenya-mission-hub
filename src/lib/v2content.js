// PWA v2：12/7 會議定案內容（敬拜歌單、排練、馬賽 3 天品格營、行前檢核清單、延伸事工）
// 全部為靜態資料，隨 bundle 進入 Workbox precache → 無網路也能讀。
// 內部連結（Meet、排練地點、物資表）只在隊員登入驗證後由元件渲染，請勿在未登入畫面引用。

const env = import.meta.env;

// ---------- 敬拜歌單 ----------
export const WORSHIP_SETS = [
  {
    key: 'maasai',
    title: '馬賽兒童營帶動唱',
    sub: '只唱一首',
    songs: [
      { title: 'One Way（Hillsong Kids 歌詞版）', url: 'https://youtu.be/j6lrgIITgIk' },
    ],
    note: '12/10 群組定案：帶動唱只要〈One Way〉一首。',
  },
  {
    key: 'sunday',
    title: '1/17 內羅畢靈糧堂主日敬拜',
    sub: '12/10 最後定案 5 首',
    songs: [
      { title: '1. 更深呼求', url: 'https://youtu.be/W2RFCVru338', note: '往左走往右走動作請看 3:15', jump: { label: '跳到 3:15 看動作', url: 'https://youtu.be/W2RFCVru338?t=195' } },
      { title: '2. 主的喜樂是我力量', url: 'https://youtu.be/MEHMGqHh9ZY' },
      { title: '3. 能不能／一生愛你', url: 'https://youtu.be/wEyGaadFADU' },
      { title: '4. 我們愛', url: 'https://youtu.be/fUijjKO3lYU' },
      { title: '5. 奉獻歌：恩典之路', url: 'https://youtu.be/0Q444bzsehU' },
    ],
    note: '講道主題《真正高品質的人生》（加拉太書 5:22–24）。練團前請大家先多聽多唱。',
  },
];

// ---------- 行前排練（台北基督之家・幸福里） ----------
export const VENUE = {
  name: '台北基督之家・幸福里',
  address: '100 臺北市中正區幸福里青島東路51號',
  google: 'https://maps.app.goo.gl/SAtXJRR7y7AUA5BK8',
  apple: 'https://maps.apple.com/?q=' + encodeURIComponent('台北市中正區青島東路51號 台北基督之家'),
};

// 12/16 會議決議：不再線上開會，改每週實體實作／彩排；各負責人先備妥材料道具
export const REHEARSALS = [
  { date: '2026-12-27', time: '15:00', title: '實體練習', note: '帶已購買／捐贈物資來分配行李（牙刷120支、假牙5套、鉛筆390支、橡皮擦390個、足球7顆）；後續收到的物資陸續帶來分配，勿等1/15到機場才分（乃一提醒）', venue: true },
  { date: '2027-01-05', time: '19:00', title: '實體練習', venue: true },
  { date: '2027-01-06', time: '課前', title: '提早到教室演練', note: '集合時間待確認；比照戶外：用充電藍牙喇叭', venue: false },
  { date: '2027-01-10', time: '15:00', title: '出發前實體演練', venue: true },
];

// ---------- 9 日總行程 ----------
export const ITINERARY = [
  { date: '2027-01-15', title: '台灣出發', note: '機場集合（時間依機票）；物資行李請事先分配好，勿留到機場才分；電子簽證紙本夾護照' },
  { date: '2027-01-16', title: '抵達奈洛比', note: '過海關兩兩分開、迅速通關；換匯、調時差' },
  { date: '2027-01-17', title: '內羅畢靈糧堂主日', note: '主日敬拜 5 首＋講道《真正高品質的人生》' },
  { date: '2027-01-18', title: '馬賽品格營 Day 1', note: '約拿與大魚｜無電無網', offline: true, camp: 0 },
  { date: '2027-01-19', title: '馬賽品格營 Day 2', note: '大衛與歌利亞｜無電無網', offline: true, camp: 1 },
  { date: '2027-01-20', title: '馬賽品格營 Day 3', note: '好撒瑪利亞人｜無電無網', offline: true, camp: 2 },
  { date: '2027-01-21', title: '返回奈洛比', note: '補傳離線單據、整理照片' },
  { date: '2027-01-22', title: '奈洛比家庭探訪', note: '家庭探訪＋難民桌遊《穿越邊界》；司庫結帳' },
  { date: '2027-01-23', title: '返抵台灣', note: '' },
];

// ---------- 馬賽 3 天品格營 ----------
export const CAMP_FRAME = ['零電力', '5 色小隊（紅黃藍綠紫）', '每日 100–130 人・每隊 20–26 人（帶隊待確認）', '上下午各 2.5 小時'];

// 篩選用短名（對應 CONFIG.team 的全名：包含即可）
export const CAMP_PEOPLE = ['國政', '玲芝', '玉雯', '紫琳', '乃一', '雨儂', '博涵'];

const BALL = [
  ['名字傳球', 'God loves you'],
  ['擊倒歌利亞', 'You are special'],
  ['合力運球', 'Love your neighbor'],
];
const DRAMA = [
  { title: '約拿與大魚', detail: '正常速度音檔（錄音已放慢）＋前後互動，共 30 分鐘；雨儂導演、玲芝大魚造型' },
  { title: '大衛與歌利亞', detail: '導演及彩排時間待確認' },
  { title: '好撒瑪利亞人', detail: '玉雯負責，彩排時間待確認' },
];

export const CAMP_DAYS = [0, 1, 2].map((i) => ({
  day: i + 1,
  date: ['2027-01-18', '2027-01-19', '2027-01-20'][i],
  slots: [
    {
      key: 'am', label: '上午',
      tasks: [
        { text: '破冰帶動唱〈One Way〉（雨儂簡化動作帶領）', who: ['雨儂'] },
        { text: `球類站：${BALL[i][0]}（${BALL[i][1]}）`, who: ['國政'] },
        { text: '團隊合作／團康遊戲站', who: ['玲芝'] },
        { text: '猜拳貪食蛇／橡皮筋跳繩', who: ['紫琳'] },
        { text: 'Tower 高塔遊戲', who: ['玉雯'] },
        { text: '手作站：十字架吊飾（約 20 分鐘）', who: ['玉雯'] },
      ],
      note: '5 小隊分組輪站（帶隊人員及識別方式待確認）',
    },
    {
      key: 'noon', label: '中午',
      tasks: [{ text: '發放點心（麵包／切半香蕉；份數依每日 100–130 人上限待確認）', who: [] }],
      alert: '隊員用餐請避開孩子（大樹下或車上）',
    },
    {
      key: 'pm', label: '下午',
      tasks: [
        { text: `樹蔭下聖經默劇：${DRAMA[i].title}${DRAMA[i].detail ? `（${DRAMA[i].detail}）` : ''}`, who: [] },
        { text: '口腔衛生（刷牙）＋洗手衛教，發放牙刷／鉛筆／橡皮擦／貼紙', who: ['乃一'] },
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
      { id: 'visa-print', text: '電子簽證印下來放在護照裡', warn: '紫琳提醒：出發前務必完成，勿只存手機' },
      { id: 'visa-customs', text: '1/16 過海關：兩兩分開、迅速通關' },
    ],
  },
  {
    key: 'money', title: '財務與物資（12/7 定案）',
    items: [
      { id: 'money-usd', text: '備妥新版 100 美元大鈔（勿帶舊版）' },
      { id: 'money-prepay', text: '預繳美金現金交財務（李玉雯）統一支付當地費用' },
      { id: 'money-sheet', text: '在共編《2027肯亞短宣需求物資清單》填自己的頁籤（不另開新檔）', link: 'supply' },
      { id: 'money-luggage', text: '捐贈物資陸續收到就帶到練習分配行李', sub: '12/27先帶：牙刷120支、假牙5套、鉛筆390支、橡皮擦390個、足球7顆；勿等1/15機場分配' },
      { id: 'money-ball', text: '足球為4號球（7顆，已募得，勿打氣攜帶）', sub: '球針／打氣筒為通用規格，4號球可用；到肯亞再打氣' },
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
      { id: 'health-plug', text: '英規（G 型）轉接頭，建議帶 2 個', sub: '肯亞 230V・50Hz，台灣插頭不能直接用（博涵牧師提醒）', plug: true },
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
