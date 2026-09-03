export const MAX_DIM = 800;
export const TARGET_BYTES = 50_000;
const MIN_QUALITY = 0.15;
const STEP = 0.15;

export type CompressResult = {
  blob: Blob;
  width: number;
  height: number;
};

export function scaleDown(w: number, h: number): [number, number] {
  if (w <= MAX_DIM && h <= MAX_DIM) return [w, h];
  const ratio = Math.min(MAX_DIM / w, MAX_DIM / h);
  return [Math.round(w * ratio), Math.round(h * ratio)];
}

async function encodeWithRecovery(
  canvas: HTMLCanvasElement,
  type: 'image/webp' | 'image/jpeg',
  startQ: number,
): Promise<Blob> {
  const toBlob = (q: number) =>
    new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), type, q),
    );

  let q = startQ;
  while (q >= MIN_QUALITY) {
    const blob = await toBlob(q);
    if (blob.size <= TARGET_BYTES) return blob;
    q -= STEP;
  }
  return toBlob(MIN_QUALITY);
}

export async function compressImage(file: File | Blob): Promise<CompressResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = URL.createObjectURL(file);
  });

  const [w, h] = scaleDown(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d context unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(img.src);

  const probe = (type: 'image/webp' | 'image/jpeg') =>
    new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), type, 0.85));

  let blob: Blob;
  try {
    const webpProbe = await probe('image/webp');
    if (webpProbe && webpProbe.size > 0) {
      blob = await encodeWithRecovery(canvas, 'image/webp', 0.85);
    } else {
      throw new Error('webp unsupported');
    }
  } catch {
    blob = await encodeWithRecovery(canvas, 'image/jpeg', 0.85);
  }

  return { blob, width: w, height: h };
}
