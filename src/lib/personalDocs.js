import { google } from './google.js';
import { PERSONAL_PARENTS, groupPersonalDocs } from './personalDocsCore.js';

/**
 * 以登入者自己的 Token 查個人資料夾。
 * Drive 只回傳登入者有權限的子資料夾：團員只會拿到自己的，擁有者拿到全部。
 */
export async function loadPersonalDocs() {
  const parentQuery = PERSONAL_PARENTS.map((p) => `'${p.id}' in parents`).join(' or ');
  const folders = await google.list(
    `(${parentQuery}) and mimeType='application/vnd.google-apps.folder'`,
    { pageSize: 100, orderBy: 'name' },
  );
  const childrenById = {};
  await Promise.all(folders.map(async (f) => {
    childrenById[f.id] = await google.children(f.id).catch(() => []);
  }));
  return groupPersonalDocs(folders, childrenById);
}
