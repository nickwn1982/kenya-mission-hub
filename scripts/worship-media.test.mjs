// 兒童營敬拜影片檔名分類與歌詞完整性測試：node scripts/worship-media.test.mjs
import assert from 'node:assert';
import { WORSHIP_SONGS, classifyWorshipVideo } from '../src/lib/worshipMediaMeta.js';

assert.equal(classifyWorshipVideo('兒童營詩歌_ShoutForJoy.mp4'), 'shout');
assert.equal(classifyWorshipVideo('兒童營詩歌_JesusLovesMe.mp4'), 'jesus');
assert.equal(classifyWorshipVideo('兒童營詩歌_OneWay.mp4'), 'oneway');
assert.equal(classifyWorshipVideo('兒童營詩歌_英文歌詞.docx'), null);
assert.equal(classifyWorshipVideo('OneWay.mp4'), null);
assert.equal(WORSHIP_SONGS.length, 3);
for (const s of WORSHIP_SONGS) {
  assert.ok(s.lyrics.length > 100, `${s.key} 歌詞不可為空`);
  assert.ok(s.youtube.startsWith('https://www.youtube.com/watch?v='), `${s.key} 需有 YouTube 連結`);
  assert.equal(classifyWorshipVideo(`${s.fileHint}.mp4`), s.key);
}
console.log('worship-media.test.mjs OK');
