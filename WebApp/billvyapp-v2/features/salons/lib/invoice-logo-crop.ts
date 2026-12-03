export type LogoAdjustment = { zoom: number; x: number; y: number; rotation: number; fit: boolean };
export const DEFAULT_LOGO: LogoAdjustment = { zoom: 1, x: 0, y: 0, rotation: 0, fit: true };
export function logoGeometry(width: number, height: number, crop: LogoAdjustment, outWidth = 1600, outHeight = 800) {
  const rotated = crop.rotation % 180 !== 0;
  const w = rotated ? height : width, h = rotated ? width : height;
  const scale = (crop.fit ? Math.min(outWidth / w, outHeight / h) : Math.max(outWidth / w, outHeight / h)) * Math.max(1, Math.min(3, crop.zoom));
  return { scale, x: outWidth / 2 + crop.x * outWidth / 2, y: outHeight / 2 + crop.y * outHeight / 2 };
}
export function drawLogo(canvas: HTMLCanvasElement, image: ImageBitmap, crop: LogoAdjustment) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image editor is unavailable');
  const g = logoGeometry(image.width, image.height, crop, canvas.width, canvas.height);
  ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.translate(g.x, g.y); ctx.scale(g.scale, g.scale); ctx.rotate(crop.rotation * Math.PI / 180);
  ctx.drawImage(image, -image.width / 2, -image.height / 2); ctx.restore();
}
export async function exportLogo(image: ImageBitmap, crop: LogoAdjustment): Promise<File> {
  const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 800;
  drawLogo(canvas, image, crop);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not prepare logo')), 'image/png'));
  return new File([blob], 'invoice-logo.png', { type: 'image/png' });
}
