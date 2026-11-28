import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada'));
    img.src = src;
  });
}

function renderCompressedCanvas(img: HTMLImageElement, maxDim: number, quality: number): string {
  const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible');
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageFile(file: Blob): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    let dataUrl = renderCompressedCanvas(img, 720, 0.74);
    if (dataUrl.length > 110000) {
      dataUrl = renderCompressedCanvas(img, 520, 0.65);
    }
    if (dataUrl.length > 140000) {
      dataUrl = renderCompressedCanvas(img, 380, 0.55);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function compressVideoFrame(video: HTMLVideoElement): string {
  const w = video.videoWidth || 720;
  const h = video.videoHeight || 540;
  const ratio = Math.min(1, 720 / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * ratio));
  const targetH = Math.max(1, Math.round(h * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo capturar el fotograma');
  ctx.drawImage(video, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.74);
  if (dataUrl.length > 110000) {
    const smallCanvas = document.createElement('canvas');
    const smallRatio = Math.min(1, 500 / Math.max(w, h));
    smallCanvas.width = Math.max(1, Math.round(w * smallRatio));
    smallCanvas.height = Math.max(1, Math.round(h * smallRatio));
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(video, 0, 0, smallCanvas.width, smallCanvas.height);
      dataUrl = smallCanvas.toDataURL('image/jpeg', 0.64);
    }
  }
  return dataUrl;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Attempts Firebase Storage upload for compressed images; falls back cleanly to the
 * lightweight compressed JPEG Data URL if Storage is not configured or denies access.
 */
export async function uploadPhotoSmart(
  folder: string,
  uid: string,
  photoValue: string
): Promise<string> {
  const trimmed = photoValue.trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:image/')) {
    return trimmed.slice(0, 160000);
  }

  try {
    const blob = dataUrlToBlob(trimmed);
    const storageRef = ref(storage, `${folder}/${uid}_${Date.now()}.jpg`);
    const uploadPromise = uploadBytes(storageRef, blob).then(() => getDownloadURL(storageRef));
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('storage-timeout')), 4500)
    );
    return await Promise.race([uploadPromise, timeoutPromise]);
  } catch {
    return trimmed.slice(0, 160000);
  }
}
