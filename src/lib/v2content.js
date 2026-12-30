// PWA v2：12/7 會議定案內容（敬拜歌單、排練、馬賽 3 天品格營、行前檢核清單、延伸事工）
// 全部為靜態資料，隨 bundle 進入 Workbox precache → 無網路也能讀。
// 內部連結（Meet、排練地點、物資表）只在隊員登入驗證後由元件渲染，請勿在未登入畫面引用。

const env = import.meta.env;

// ---------- 敬拜歌單 ----------
// One Way 已併入兒童營敬拜影片播放器，不再重複列出
export const WORSHIP_SETS = [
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
  { date: '2026-12-31', time: '', title: '手冊最終確認送印', note: '16 頁定版後匯出印刷 PDF（A4 設計、印刷店縮印 A5 騎馬釘）；1/6 取件', venue: false },
  { date: '2027-01-05', time: '19:00', title: '實體練習', note: '確認孩子確切人數（約 120 位）；帶球類／團康教案與道具、已募物資分配行李', venue: true },
  { date: '2027-01-06', time: '課前', title: '提早到教室演練＋手冊取件', note: '集合時間待確認；比照戶外：用充電藍牙喇叭；財務奉獻請於 1/6 前交給隊員', venue: false },
  { date: '2027-01-10', time: '15:00', title: '出發前實體演練', note: '帶球類／團康教案紙本與道具（記號盤、泡棉球、哨子、沙包、紙杯、眼罩）、已募物資分配行李，勿等 1/15 機場才分', venue: true },
  { date: '2027-01-12', time: '晚上', title: '平板離線資料下載', note: '下載手冊／行程／教案／劇本／敬拜譜等離線參考，飛航模式抽查 APP 與平板可離線開啟；隊員重新同步離線包移除舊劇本', venue: false },
  { date: '2027-01-14', time: '晚上', title: '充電與打包', note: '平板、手機、相機全部充電；平板與證件放隨身行李，eTA 紙本夾護照', venue: false },
  { date: '2027-01-15', time: '08:45', title: '桃園機場集合出發', note: '第二航廈 3 樓香港航空 25 號報到櫃檯前集合（最晚 09:00）；HX253 11:45 起飛', venue: false },
];

// ---------- 9 日總行程 ----------
export const ITINERARY = [
  { date: '2027-01-15', title: '台灣出發', note: '08:45 桃園機場第二航廈 3 樓香港航空 25 號報到櫃檯前集合（最晚 09:00），HX253 11:45 起飛；物資行李事先分配好，勿留到機場才分；電子簽證紙本夾護照' },
  { date: '2027-01-16', title: '抵達奈洛比', note: '過海關兩兩分開、迅速通關；買 SIM（牧師帶買）、市場採買、下午教會排練' },
  { date: '2027-01-17', title: '主日＋赴馬賽', note: '主日 10:00–12:00＋小組 12:00–12:40，下午赴馬賽；見證僅乃一＋雨儂' },
  { date: '2027-01-18', title: '馬賽品格營 Day 1 愛神', note: '名字傳球 God loves you｜團康：背背相傳／默契傳球王', offline: true, camp: 0 },
  { date: '2027-01-19', title: '馬賽品格營 Day 2 愛自己', note: '擊倒歌利亞 You are brave｜團康：蒙眼尋寶／信任導航王｜下午戲劇《約拿與大魚》（僅此一齣）', offline: true, camp: 1 },
  { date: '2027-01-20', title: '馬賽品格營 Day 3 愛人', note: '救援球（只能打腳 Legs；分享射門加碼）｜成果發表頒獎，不排團康', offline: true, camp: 2 },
  { date: '2027-01-21', title: 'Amboseli＋返回奈洛比', note: '上午 Amboseli National Park，下午返回奈洛比；補傳離線單據、整理照片' },
  { date: '2027-01-22', title: '家庭探訪＋難民桌遊', note: '上午華人家庭探訪、衣索比亞餐；16:00 前自由時間／購物或長頸鹿中心；16:00–18:00 難民桌遊《穿越邊界》' },
  { date: '2027-01-23', title: '回顧分享＋啟程返台', note: '上午回顧分享、買紀念品，午餐後赴機場' },
  { date: '2027-01-24', title: '抵達台灣', note: 'HX260 18:20 抵桃園第二航廈' },
];

// ---------- 馬賽 3 天品格營 ----------
export const CAMP_FRAME = [
  '約 120 位 5–8 歲孩子（確切人數 1/5 確認，可能僅 2 位當地老師）',
  '五隊 Red／Green／Pink／Light（螢光綠）／Blue',
  '馬賽戶外教室，距住宿約 1.5 小時；營會開始／出發時間待牧師回覆',
  '全日版 10:00–15:00 為主，半日版 9:00–12:00 備案',
  '早餐 08:00–09:00、晚餐 18:30–19:30、檢討 19:30–21:00；住宿含三餐',
  'No sweeties：營會期間不吃東西，不直接給孩子糖果或錢',
];

// 篩選用短名（對應 CONFIG.team 的全名：包含即可）
export const CAMP_PEOPLE = ['國政', '玲芝', '玉雯', '紫琳', '乃一', '雨儂', '博涵'];

// 球類教案三天主題版（12/30 定案：You are brave、合力運球移除、救援球只能打腳）與團康教案連結
export const LESSON_LINKS = [
  { title: '球類教案修訂版 PDF', url: 'https://drive.google.com/file/d/1RmTzyR2_dVv8v_CdtViEE-dPnkkIljfT/view?usp=drivesdk', note: 'Day1 愛神名字傳球／Day2 愛自己擊倒歌利亞／Day3 愛人救援球' },
  { title: '球類教案可編輯 Word', url: 'https://docs.google.com/document/d/1yB7wgaiWvVgJJpp5eN3wp7gPs-tg2Wtk/edit?usp=drivesdk', note: 'Drive「1-1_2027正式教案與流程表」' },
  { title: '球類教案三天主題版－修訂版動畫講解（13 幕・4:55）', url: 'https://drive.google.com/file/d/1qmnRF24-xJzdMtP522rK5ZeTlJj6o8i7/view?usp=drivesdk', note: '定案版：You are brave、合力運球移除、救援球只能打腳、隊輔、Light 螢光綠；也可在「劇本敬拜→教案」內嵌播放' },
  { title: 'YouTube 不公開播放清單「2027肯亞短宣-行前預備」', url: 'https://www.youtube.com/playlist?list=PLZegsVJZSU2U', note: '教案練習影片集中於此清單' },
  { title: '第一天球類教案-愛神，名字傳球（7:01）', url: 'https://youtu.be/ybALRTxupeg', note: 'God loves you；繁體中文字幕軌可在播放器開啟' },
  { title: '第二天球類教案-愛自己，擊倒歌利亞（6:15）', url: 'https://youtu.be/2c7JJB3_ZDE', note: '口號定案 You are brave；繁體中文字幕軌可在播放器開啟' },
  { title: '第三天球類教案-愛人，救援球＋加碼射門（6:29）', url: 'https://youtu.be/CXIaGjYzFm4', note: '救援球只能打腳 Legs、合力運球已移除；繁體中文字幕軌可在播放器開啟' },
  { title: '團康教案（11:11）', url: 'https://youtu.be/MJ6G-jJfMPw', note: 'Day1 背背相傳／Day2 蒙眼尋寶／Day3 成果發表不排團康；繁體中文字幕軌可在播放器開啟' },
];

const BALL = [
  '球類站 Day1 愛神：名字傳球（God loves you）',
  '球類站 Day2 愛自己：擊倒歌利亞（You are brave）——紙杯塔（寶特瓶備案），只丟塔不丟人；大衛故事於遊戲前簡短介紹',
  '球類站 Day3 愛人：救援球（只能打腳 Legs；分享射門為加碼遊戲）',
];
const GROUP = [
  '團康：背背相傳／默契傳球王',
  '團康：蒙眼尋寶／信任導航王（共用眼罩可，須無砂眼／紅眼）',
  '成果發表頒獎，不排團康（立水瓶為備案）',
];
// 手冊日程表時間軸（Gina 12/29 更新，整天版 10:00–15:00）；待確認事項保留標記
const HEALTH = [
  '11:30–12:00 衛教：洗手，發放物資依分配',
  null,
  '11:30–12:00 衛教：貝氏刷牙，發放牙刷等物資',
];
const CRAFT = [
  '13:30–14:00 手作：Tower（負責人待紫琳確認）',
  null,
  '13:30–14:00 手作：十字架吊飾（負責人待紫琳確認）',
];

export const CAMP_DAYS = [0, 1, 2].map((i) => ({
  day: i + 1,
  date: ['2027-01-18', '2027-01-19', '2027-01-20'][i],
  slots: [
    {
      key: 'prep', label: '07:00–10:00 出發前',
      tasks: [
        { text: '07:00 起床梳洗；07:30–08:00 晨更；08:00–09:00 早餐', who: [] },
        { text: '09:00–10:00 出發去營地預備（營會開始／出發時間待牧師回覆）', who: [] },
      ],
      note: i === 0 ? '紅背心向木柵基督徒聚會借' : undefined,
    },
    {
      key: 'am1', label: '10:00–11:00 整隊＋敬拜',
      tasks: [
        { text: i === 0 ? '10:00–10:30 整隊及相見歡、選小隊長（所有隊員）' : '10:00–10:30 整隊及互動（所有隊員）', who: [] },
        ...(i === 0 ? [{ text: '猜拳貪食蛇／橡皮筋跳繩（選隊長時）', who: ['紫琳'] }] : []),
        { text: '10:30–11:00 敬拜及讚美《一切歌頌讚美（Shout for Joy）》＋《Jesus Loves Me》', who: ['雨儂'] },
      ],
      note: '五隊 Red／Green／Pink／Light（螢光綠）／Blue 分組；紙杯攻防戰已取消（危險）',
    },
    {
      key: 'am2', label: '11:00–12:00 球類＋衛教／快問快答',
      tasks: [
        { text: `11:00–11:30 ${BALL[i]}`, who: ['國政'] },
        i === 1
          ? { text: '11:30–12:00 聖經快問快答或遊戲（待確認；禮物彩虹筆＋尺各 30，待補買；競賽積分制待團隊定案）', who: [] }
          : { text: HEALTH[i], who: ['乃一'] },
      ],
      note: i === 1 ? 'Day2 上午球類可延長約 1 小時' : undefined,
    },
    {
      key: 'noon', label: '12:00–13:00 午休',
      tasks: [{ text: '兒童營午餐（當地購買，份數依 1/5 確認人數）', who: [] }],
      alert: 'No sweeties：營會期間不吃東西，不直接給孩子糖果或錢；隊員用餐避開孩子',
    },
    {
      key: 'pm1', label: '13:00–14:00 帶動唱＋手作／戲劇',
      tasks: [
        { text: '13:00–13:30 帶動唱 One Way', who: ['雨儂'] },
        i === 1
          ? { text: '13:30–14:00 戲劇《約拿與大魚》（僅此一齣，所有隊員；三語音檔正常速度）', who: [] }
          : { text: CRAFT[i], who: [] },
      ],
    },
    {
      key: 'pm2', label: '14:00–15:00 團康／成果發表＋小隊時間',
      tasks: i === 2
        ? [{ text: '14:00–15:00 各小隊成果發表及頒獎（頒獎點心每隊一袋、當地購買；立水瓶為備案）', who: [] }]
        : [
            { text: `14:00–14:30 ${GROUP[i]}`, who: ['玲芝'] },
            { text: '14:30–15:00 小隊時間：討論成果發表節目（隊輔與隊員一起討論練習）', who: [] },
          ],
    },
    {
      key: 'night', label: '15:00 後回住宿＋晚間',
      tasks: [{ text: '15:00–18:00 整理回飯店休息；晚餐 18:30–19:30；檢討 19:30–21:00；全隊擘餅與靈修回顧（自備個人餅杯）', who: [] }],
      alert: '足球 6 顆、泡棉球 3 顆足夠；沙包已取回',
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
      { id: 'money-luggage', text: '捐贈物資陸續收到就帶到練習分配行李', sub: '牙刷120支、假牙5套、鉛筆390支、橡皮擦390個、足球6顆足夠（另有泡棉球3顆）；勿等1/15機場分配' },
      { id: 'money-ball', text: '足球6顆足夠（勿打氣攜帶）、泡棉球3顆足夠、沙包已取回', sub: '球針／打氣筒為通用規格，到肯亞再打氣；有獎徵答禮物彩虹筆＋尺各30待補買；紅背心向木柵基督徒聚會借' },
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
    key: 'prep', title: '近期行前提醒（12/30 更新）',
    items: [
      { id: 'prep-handbook', text: '12/31 手冊最終確認送印，1/6 取件檢查' },
      { id: 'prep-donation', text: '財務奉獻請於 1/6 前交給隊員' },
      { id: 'prep-rehearsal', text: '1/5 19:00、1/6 課前（集合時間待確認）、1/10 15:00 台北基督之家・幸福里排練', sub: '1/10 帶球類／團康教案紙本與道具、已募物資分配行李' },
      { id: 'prep-offline', text: '重新同步 APP 離線包（移除舊劇本，僅留《約拿與大魚》）', sub: '1/12 晚平板離線下載＋飛航模式抽查；1/14 晚充電、平板放隨身行李' },
      { id: 'prep-meet', text: '1/15 08:45 桃園機場第二航廈 3 樓香港航空 25 號櫃檯集合（最晚 09:00）' },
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
