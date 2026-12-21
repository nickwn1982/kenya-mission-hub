// 約拿三語音檔檔名分類測試：node scripts/jonah-audio.test.mjs
import assert from 'node:assert';
import { classifyJonahAudio, fmtTime } from '../src/lib/jonahAudioMeta.js';

assert.equal(classifyJonahAudio('約拿與大魚_中文.mp3'), 'zh');
assert.equal(classifyJonahAudio('約拿與大魚_English.mp3'), 'en');
assert.equal(classifyJonahAudio('約拿與大魚_Kiswahili.mp3'), 'sw');
assert.equal(classifyJonahAudio('約拿與大魚_史瓦希里語.mp3'), 'sw');
assert.equal(classifyJonahAudio('Jonah_English_v2.m4a'), 'en');
assert.equal(classifyJonahAudio('約拿與大魚_舞台動作腳本.docx'), null);
assert.equal(classifyJonahAudio('大衛與歌利亞_中文.mp3'), null);
assert.equal(fmtTime(407), '6:47');
assert.equal(fmtTime(0), '0:00');
console.log('jonah-audio.test.mjs OK');
