// 個人機敏資料（護照／簽證／機票）純邏輯：不含任何個人 email 或子資料夾連結。
// 兩個上層資料夾已移出共用樹、僅擁有者可開啟；每位團員只被分享自己的子資料夾。
// APP 以登入者自己的 Google Token 查詢，Drive 只會回傳他有權限的子資料夾，
// 因此一般團員只看得到自己，擁有者（國政）看得到全部。
export const PERSONAL_PARENTS = [
  { id: '1INctdMBdaLXw2CijFs2zZoELGqYv25iA', label: '護照・簽證・疫苗', folderName: '3-1_團員護照與簽證疫苗資料' },
  { id: '1MdyASxzZBc6EkUmv_gYWpZpueyTzft9b', label: '機票・航班', folderName: '3-2_航班機票與當地交通住宿' },
];

// 上層資料夾僅擁有者可開啟，團員查詢時 Drive 不會回傳 parents，
// 因此改以子資料夾 ID 逐一查詢；ID 本身不授權，仍由 Drive 權限把關。
export const PERSONAL_FOLDERS = [
  { id: '1MFiq7E0wusxld2a4ntQ8l1_UQ1TLx3zw', name: '吳雨儂', parentId: PERSONAL_PARENTS[0].id },
  { id: '1nIKnJXfet5qfJr8wi-kxexoHboXPmQcf', name: '李玉雯', parentId: PERSONAL_PARENTS[0].id },
  { id: '1Kstbel5fKZXvNwVEh8MBdHGfrcF1KwI9', name: '翁玲芝', parentId: PERSONAL_PARENTS[0].id },
  { id: '1PF1YtHexPnM4sM_7-AGhO-2q09Kj5SsZ', name: '温國政', parentId: PERSONAL_PARENTS[0].id },
  { id: '1JD3dCRuk5INGguLoE9ATothBOVXuxPbt', name: '劉乃一', parentId: PERSONAL_PARENTS[0].id },
  { id: '1KFBGX8Vjz3yoTeiPD2XUthUgz-urCFtk', name: '羅紫琳', parentId: PERSONAL_PARENTS[0].id },
  { id: '1Fb1Yvb8SZ40pcVsfro8zVyzNrPuqclBE', name: '吳雨儂', parentId: PERSONAL_PARENTS[1].id },
  { id: '1q9y6oBY0Zp1blyUU3nSDHpSEY6d3pfnA', name: '李玉雯', parentId: PERSONAL_PARENTS[1].id },
  { id: '18Ty6HLL3VVgFA3U2U-QICaTsomx_xggM', name: '翁玲芝', parentId: PERSONAL_PARENTS[1].id },
  { id: '15vkAdiyi8QBN-B8lgVykPvoPv8PsWffS', name: '温國政', parentId: PERSONAL_PARENTS[1].id },
  { id: '1fvwdVFN1y9XYQJ9RE3UrI1oUtKfJDF5s', name: '劉乃一', parentId: PERSONAL_PARENTS[1].id },
  { id: '1kC9a3t5gmjz-HqYWaz8d6c1Ccys4CYDI', name: '羅紫琳', parentId: PERSONAL_PARENTS[1].id },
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
