// 以 Canvas 壓縮照片至約 800KB（長邊 ≤ 1800px，逐步降低品質）
export async function compressImage(file, targetBytes = 800 * 1024, maxEdge = 1800) {
  const bitmap = await loadBitmap(file);
  let { width, height } = bitmap;
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  width = Math.round(width * scale); height = Math.round(height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  let quality = 0.85; let blob = await toBlob(canvas, quality);
  while (blob.size > targetBytes && quality > 0.4) { quality -= 0.1; blob = await toBlob(canvas, quality); }
  // 還太大就再縮尺寸
  while (blob.size > targetBytes && canvas.width > 900) {
    const c2 = document.createElement('canvas');
    c2.width = Math.round(canvas.width * 0.8); c2.height = Math.round(canvas.height * 0.8);
    c2.getContext('2d').drawImage(canvas, 0, 0, c2.width, c2.height);
    canvas.width = c2.width; canvas.height = c2.height; ctx.drawImage(c2, 0, 0);
    blob = await toBlob(canvas, quality);
  }
  return blob;
}

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fallback */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

const toBlob = (canvas, q) => new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1]);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

export const fmtBytes = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
