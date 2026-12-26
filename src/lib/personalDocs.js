import { google } from './google.js';
import { PERSONAL_FOLDERS, groupPersonalDocs } from './personalDocsCore.js';

/**
 * 以登入者自己的 Token 逐一查個人子資料夾。
 * 上層資料夾團員無權開啟，以 parents 查詢會查不到自己的子資料夾，
 * 改以子資料夾 ID 查詢；沒有權限的會被 Drive 拒絕並略過，
 * 因此團員只看得到自己的，擁有者看得到全部。
 */
export async function loadPersonalDocs() {
  const results = await Promise.all(PERSONAL_FOLDERS.map(async (known) => {
    try {
      const f = await google.getFile(known.id);
      return { ...f, name: known.name, parents: [known.parentId] };
    } catch {
      return null;
    }
  }));
  const folders = results.filter(Boolean);
  const childrenById = {};
  await Promise.all(folders.map(async (f) => {
    childrenById[f.id] = await google.children(f.id).catch(() => []);
  }));
  return groupPersonalDocs(folders, childrenById);
}
