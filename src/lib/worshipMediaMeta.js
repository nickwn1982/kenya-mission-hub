// 兒童營敬拜影片：歌曲定義與英文歌詞（純資料，可單元測試）
// 影片本體不進 repo，放在 Drive「02_兒童營詩歌（品格營用）」，命名慣例：
//   兒童營詩歌_ShoutForJoy.mp4 等（見 fileHint，App 以檔名在 Drive 搜尋）
// 歌詞來源：各 YouTube 影片說明欄（官方／上傳者提供），2026-12-28 整理。
export const WORSHIP_SONGS = [
  {
    key: 'shout',
    title: 'Shout for Joy Hallelujah',
    sub: '一切歌頌讚美・兒童營敬拜',
    fileHint: '兒童營詩歌_ShoutForJoy',
    duration: 206,
    approxMB: 13,
    youtube: 'https://www.youtube.com/watch?v=CDBX2wNAOek',
    lyricsSource: '歌詞來源：YouTube 影片說明欄（中英對照）',
    lyrics: `All our praise and glory
Only unto You, oh Lord
You alone are worthy to be praised
Wo, wo, wo, wo
We have come together
To magnify Your name
Hallelujah

Shout for joy, Hallelujah
Shout for joy, Hallelujah
Hallelujah, wo, wo, wo, wo
Shout for joy, Hallelujah
Shout for joy, Hallelujah
Hallelujah`,
  },
  {
    key: 'jesus',
    title: 'Jesus Loves Me',
    sub: '兒童營敬拜（含動作）',
    fileHint: '兒童營詩歌_JesusLovesMe',
    duration: 171,
    approxMB: 6,
    youtube: 'https://www.youtube.com/watch?v=rIOTdPgX010',
    lyricsSource: '歌詞來源：YouTube 影片說明欄；詞 Anna B. Warner（1859）',
    lyrics: `Jesus loves me, this I know
For the Bible tells me so
Little ones to Him belong
They are weak but He is strong

Yes, Jesus loves me
Yes, Jesus loves me
Yes, Jesus loves me
The Bible tells me so

Jesus loves me, He who died
Heaven's gate to open wide
He will wash away my sin
Let His little child come in

(Chorus)

Jesus loves me, this I know
As He loved so long ago
Taking children on His knee
Saying, "Let them come to Me"

(Chorus)`,
  },
  {
    key: 'oneway',
    title: 'One Way',
    sub: 'Hillsong Kids・馬賽兒童營帶動唱',
    note: '12/10 群組定案：帶動唱只要〈One Way〉一首。',
    fileHint: '兒童營詩歌_OneWay',
    duration: 226,
    approxMB: 13,
    youtube: 'https://www.youtube.com/watch?v=j6lrgIITgIk',
    lyricsSource: '歌詞來源：Hillsong Kids 官方影片說明欄；詞曲 Jonathon Douglass & Joel Houston © 2003 Hillsong Publishing',
    lyrics: `[Verse 1]
I lay my life down at Your feet
You're the only One I need
I turn to You and You are always there
In troubled times it's You I seek
I put You first, that's all I need
I humble all I am, all to You

[Chorus]
One way, Jesus
You're the only One that I could live for
One way, Jesus
You're the only One that I could live for

[Verse 2]
You are always, always there
Every how and everywhere
Your grace abounds so deeply within me
You will never ever change
Yesterday, today, the same
Forever 'til forever meets no end

[Bridge]
You are the Way, the Truth and the Life
We live by faith and not by sight
For You, we're living all for You`,
  },
];

/** 依檔名判斷是哪一首；不是兒童營詩歌影片回傳 null */
export function classifyWorshipVideo(name = '') {
  const n = String(name);
  if (!/兒童營詩歌/.test(n)) return null;
  if (/shout/i.test(n)) return 'shout';
  if (/jesus\s*loves/i.test(n)) return 'jesus';
  if (/one\s*way/i.test(n)) return 'oneway';
  return null;
}
