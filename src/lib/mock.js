// 展示模式假資料（VITE_USE_MOCK=true 或未設定 Client ID 時使用）
import { ymd, addDays } from './dates.js';

const today = new Date();
const d = (n) => `${ymd(addDays(today, n))}T10:00:00Z`;

export const MOCK_USER = { name: '展示帳號', email: 'demo@example.com', picture: '' };

export const MOCK_FOLDERS = [
  { id: 'f00', name: '00_兒童營參考資料（唯讀保護）', canEdit: false },
  { id: 'f01', name: '01_肯亞兒童品格營 (Kenya VBS 正式籌備區)', canEdit: true },
  { id: 'f02', name: '02_其他核心事工籌備（華人教會見證分享）', canEdit: true },
  { id: 'f03', name: '03_隊務行政與後勤', canEdit: true },
  { id: 'f04', name: '04_文書手冊與靈修代禱', canEdit: true },
  { id: 'f05', name: '05_財務預算與司庫單據', canEdit: true },
  { id: 'f06', name: '06_影音紀錄與照片素材庫', canEdit: true },
  { id: 'f07', name: '07_敬拜詩歌與樂譜', canEdit: true },
];

const doc = 'application/vnd.google-apps.document';
export const MOCK_FILES = [
  { id: 'm1', name: `${ymd(addDays(today, -1))} 肯亞短宣隊週會記錄`, mimeType: doc, modifiedTime: d(-1), folder: 'meeting', snippet: '討論行李分配、兒童營分組、12/18 敬拜彩排時間。' },
  { id: 'm2', name: `${ymd(addDays(today, -8))} 肯亞短宣隊週會記錄`, mimeType: doc, modifiedTime: d(-8), folder: 'meeting', snippet: '確認簽證進度與疫苗接種。' },
  { id: 's1', name: '劇本_約拿與大魚', mimeType: doc, modifiedTime: d(-3), folder: 'drama', snippet: '角色：約拿、船長、水手、旁白、尼尼微王。' },
  { id: 's2', name: '劇本_大衛與歌利亞', mimeType: doc, modifiedTime: d(-4), folder: 'drama', snippet: '角色：大衛、歌利亞、掃羅王、旁白。' },
  { id: 's3', name: '劇本_好撒瑪利亞人', mimeType: doc, modifiedTime: d(-5), folder: 'drama', snippet: '角色：受傷的人、祭司、利未人、撒瑪利亞人。' },
  { id: 'l1', name: '2027 兒童品格營三日流程表', mimeType: doc, modifiedTime: d(-2), folder: 'lesson', snippet: 'Day1 誠實、Day2 勇敢、Day3 愛鄰舍。' },
  { id: 'r1', name: `${ymd(addDays(today, -2)).replaceAll('-', '')}_勞作材料_TWD1250_温國政.jpg`, mimeType: 'image/jpeg', modifiedTime: d(-2), folder: 'receiptPre', snippet: '5-2 行前採購收據' },
  { id: 'w1', name: '奇異恩典 Amazing Grace（和弦）', mimeType: doc, modifiedTime: d(-6), folder: 'worship', snippet: 'G 調' },
];

export const MOCK_SCRIPTS = {
  s1: { title: '劇本｜約拿與大魚', blocks: [
    { type: 'h2', text: '第一幕　逃跑的約拿' },
    { type: 'line', speaker: '旁白', text: '從前有一位先知叫約拿，有一天神對他說話。' },
    { type: 'line', speaker: '神（幕後）', text: '約拿，起來，往尼尼微城去，告訴他們要回轉。' },
    { type: 'line', speaker: '約拿', text: '尼尼微？我才不要去！我要搭船逃到他施去！' },
    { type: 'p', text: '（約拿跑向舞台另一邊，上船）' },
    { type: 'line', speaker: '船長', text: '起大風了！大家快向自己的神禱告！' },
    { type: 'line', speaker: '水手', text: '船快要沉了！是誰惹的禍？' },
    { type: 'line', speaker: '約拿', text: '是我……我在逃避神。把我丟進海裡，海就會平靜。' },
    { type: 'h2', text: '第二幕　大魚的肚子裡' },
    { type: 'line', speaker: '旁白', text: '神安排一條大魚吞了約拿，約拿在魚腹中三天三夜。' },
    { type: 'line', speaker: '約拿', text: '神啊，我錯了！求你救我，我願意聽你的話。' },
    { type: 'line', speaker: '旁白', text: '大魚把約拿吐在岸上，約拿終於前往尼尼微。' },
    { type: 'line', speaker: '尼尼微王', text: '我們都要悔改，離開惡行！' },
    { type: 'line', speaker: '旁白', text: '神看見他們回轉，就憐憫了全城。小朋友，聽話要立刻順服喔！' },
  ] },
  s2: { title: '劇本｜大衛與歌利亞', blocks: [
    { type: 'h2', text: '第一幕　巨人的挑戰' },
    { type: 'line', speaker: '旁白', text: '以色列軍隊和非利士人對陣，非利士有一個巨人叫歌利亞。' },
    { type: 'line', speaker: '歌利亞', text: '哈哈哈！誰敢出來跟我打？你們全是膽小鬼！' },
    { type: 'line', speaker: '掃羅王', text: '誰能打敗這個巨人？大家都嚇得發抖……' },
    { type: 'line', speaker: '大衛', text: '我去！神曾經幫我打敗獅子和熊，祂也會幫助我！' },
    { type: 'line', speaker: '掃羅王', text: '你還是個孩子，穿上我的盔甲吧。' },
    { type: 'line', speaker: '大衛', text: '太重了，我不習慣。我只要我的機弦和五顆石子。' },
    { type: 'h2', text: '第二幕　靠著神得勝' },
    { type: 'line', speaker: '歌利亞', text: '派一個小孩來？我要把你餵給飛鳥！' },
    { type: 'line', speaker: '大衛', text: '你靠刀槍，我靠的是萬軍之耶和華的名！' },
    { type: 'p', text: '（大衛甩動機弦，歌利亞倒地）' },
    { type: 'line', speaker: '旁白', text: '勇敢不是不害怕，而是相信神與我們同在！' },
  ] },
  s3: { title: '劇本｜好撒瑪利亞人', blocks: [
    { type: 'h2', text: '第一幕　路上的強盜' },
    { type: 'line', speaker: '旁白', text: '有一個人從耶路撒冷下耶利哥去，路上遇到強盜。' },
    { type: 'line', speaker: '受傷的人', text: '救命啊……我好痛，誰來幫幫我？' },
    { type: 'line', speaker: '祭司', text: '哎呀，我趕時間，還是從另一邊走過去好了。' },
    { type: 'line', speaker: '利未人', text: '看起來好麻煩，我也不要管。' },
    { type: 'h2', text: '第二幕　真正的鄰舍' },
    { type: 'line', speaker: '撒瑪利亞人', text: '朋友，別怕！我來幫你包紮傷口。' },
    { type: 'line', speaker: '撒瑪利亞人', text: '店主，請好好照顧他，多花的錢我回來再還你。' },
    { type: 'line', speaker: '受傷的人', text: '謝謝你！你是我真正的鄰舍。' },
    { type: 'line', speaker: '旁白', text: '耶穌說：「你去照樣行吧！」我們也要愛身邊的人。' },
  ] },
  l1: { title: '2027 兒童品格營三日流程表', blocks: [
    { type: 'h2', text: 'Day 1（1/18）誠實' },
    { type: 'li', text: '09:00 報到、破冰遊戲' }, { type: 'li', text: '10:00 敬拜與帶動跳' },
    { type: 'li', text: '10:40 戲劇：約拿與大魚' }, { type: 'li', text: '11:20 手作勞作' },
    { type: 'h2', text: 'Day 2（1/19）勇敢' },
    { type: 'li', text: '10:40 戲劇：大衛與歌利亞' },
    { type: 'h2', text: 'Day 3（1/20）愛鄰舍' },
    { type: 'li', text: '10:40 戲劇：好撒瑪利亞人' }, { type: 'li', text: '14:00 結業與禮物發送' },
  ] },
};

// 公領域詩歌（1779 / 1860），示範歌詞與和弦呈現
export const MOCK_WORSHIP = [
  { id: 'w1', title: '奇異恩典 Amazing Grace（G）', text:
`G          G7        C       G
Amazing grace how sweet the sound
G                     D
That saved a wretch like me
G         G7      C       G
I once was lost, but now am found
G        D        G
Was blind but now I see` },
  { id: 'w2', title: '耶穌愛我 Jesus Loves Me（C）', text:
`C                     F      C
Jesus loves me this I know
C                     G
For the Bible tells me so
C                     F      C
Little ones to Him belong
C          G          C
They are weak but He is strong

        C      F    C
Yes, Jesus loves me
        C      G
Yes, Jesus loves me
        C      F    C
Yes, Jesus loves me
     C      G      C
The Bible tells me so` },
];

export const MOCK_EMERGENCY = {
  title: '緊急聯絡資訊（範例）',
  blocks: [
    { type: 'h3', text: '正式版請在 03_隊務行政與後勤 建立標題含「緊急聯絡」的 Google 文件，同步離線包時會自動收錄。' },
    { type: 'li', text: '肯亞報警／救護：999 或 112' },
    { type: 'li', text: '隊長：（請填）' },
    { type: 'li', text: '當地接待同工：（請填）' },
    { type: 'li', text: '駐肯亞代表處緊急聯絡電話：（請填，出發前向外交部確認）' },
  ],
};
