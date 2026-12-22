// 個人資料夾分組：團員只拿到自己的兩區，擁有者拿到全部六人
import assert from 'node:assert/strict';
import { PERSONAL_PARENTS, groupPersonalDocs } from '../src/lib/personalDocsCore.js';

const [P1, P2] = PERSONAL_PARENTS.map((p) => p.id);
const folder = (id, name, parent) => ({ id, name, parents: [parent], webViewLink: `https://drive.example/${id}` });
const file = (name) => ({ id: name, name, mimeType: 'application/pdf', webViewLink: `https://drive.example/${name}` });

// 一般團員：Drive 只回傳自己的 3-1 與 3-2 子資料夾
const member = groupPersonalDocs(
  [folder('a1', '李玉雯', P1), folder('a2', '李玉雯', P2)],
  { a1: [file('Invitation letter.pdf')], a2: [file('李玉雯_護照機票資料.pdf')] },
);
assert.equal(member.length, 1);
assert.equal(member[0].name, '李玉雯');
assert.deepEqual(member[0].sections.map((s) => s.label), ['護照・簽證・疫苗', '機票・航班']);
assert.equal(member[0].sections[1].items[0].name, '李玉雯_護照機票資料.pdf');

// 擁有者：六人都在，依固定順序排列；無關資料夾被忽略
const names = ['羅紫琳', '吳雨儂', '劉乃一', '温國政', '翁玲芝', '李玉雯'];
const owner = groupPersonalDocs([
  ...names.map((n, i) => folder(`f${i}`, n, P1)),
  folder('x', '不相關', 'some-other-parent'),
], {});
assert.deepEqual(owner.map((p) => p.name), ['吳雨儂', '李玉雯', '翁玲芝', '温國政', '劉乃一', '羅紫琳']);

// 空結果與子資料夾排序（資料夾在前）
assert.deepEqual(groupPersonalDocs([], {}), []);
const nested = groupPersonalDocs([folder('n1', '温國政', P1)], {
  n1: [file('a.pdf'), { id: 'd', name: '護照', mimeType: 'application/vnd.google-apps.folder', webViewLink: 'https://drive.example/d' }],
});
assert.deepEqual(nested[0].sections[0].items.map((i) => i.name), ['護照', 'a.pdf']);

console.log('personal-docs.test.mjs OK');
