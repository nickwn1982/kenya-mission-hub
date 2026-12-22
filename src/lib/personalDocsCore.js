// 個人機敏資料（護照／簽證／機票）純邏輯：不含任何個人 email 或子資料夾連結。
// 兩個上層資料夾已移出共用樹、僅擁有者可開啟；每位團員只被分享自己的子資料夾。
// APP 以登入者自己的 Google Token 查詢，Drive 只會回傳他有權限的子資料夾，
// 因此一般團員只看得到自己，擁有者（國政）看得到全部。
export const PERSONAL_PARENTS = [
  { id: '1INctdMBdaLXw2CijFs2zZoELGqYv25iA', label: '護照・簽證・疫苗', folderName: '3-1_團員護照與簽證疫苗資料' },
  { id: '1MdyASxzZBc6EkUmv_gYWpZpueyTzft9b', label: '機票・航班', folderName: '3-2_航班機票與當地交通住宿' },
];

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const PEOPLE_ORDER = ['吳雨儂', '李玉雯', '翁玲芝', '温國政', '劉乃一', '羅紫琳'];

/**
 * 把 Drive 回傳的個人子資料夾依姓名分組。
 * folders: [{ id, name, parents, webViewLink }]
 * childrenById: { [folderId]: [{ id, name, mimeType, webViewLink }] }
 * 回傳 [{ name, sections: [{ label, folderName, folderLink, items: [{ name, link, isFolder }] }] }]
 */
export function groupPersonalDocs(folders, childrenById = {}) {
  const byName = new Map();
  for (const parent of PERSONAL_PARENTS) {
    const mine = (folders || []).filter((f) => (f.parents || []).includes(parent.id));
    for (const f of mine) {
      if (!byName.has(f.name)) byName.set(f.name, { name: f.name, sections: [] });
      const items = (childrenById[f.id] || [])
        .map((c) => ({ name: c.name, link: c.webViewLink || '', isFolder: c.mimeType === FOLDER_MIME }))
        .sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name, 'zh-Hant'));
      byName.get(f.name).sections.push({
        label: parent.label,
        folderName: parent.folderName,
        folderLink: f.webViewLink || '',
        items,
      });
    }
  }
  return [...byName.values()].sort((a, b) => {
    const ia = PEOPLE_ORDER.indexOf(a.name);
    const ib = PEOPLE_ORDER.indexOf(b.name);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.name.localeCompare(b.name, 'zh-Hant');
  });
}
