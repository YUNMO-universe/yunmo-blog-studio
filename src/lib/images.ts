import { bytesToBase64 } from './github';

const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 2_400_000;

export interface PreparedImage {
  blob: Blob;
  extension: 'webp' | 'gif';
  base64: string;
}

function loadImage(file: Blob): Promise<{ source: ImageBitmap | HTMLImageElement; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then((bitmap) => ({
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    }));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('无法读取这张图片，文件可能已经损坏。'));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('浏览器无法处理这张图片。'));
      },
      type,
      quality,
    );
  });
}

/** Keep animated GIFs intact; aggressively optimize still images to WebP. */
export async function prepareImageForUpload(file: File): Promise<PreparedImage> {
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) {
    throw new Error('请选择 PNG、JPG、WebP 或 GIF 图片。');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('图片超过 12 MB，请先压缩后再上传。');
  }
  if (file.type === 'image/gif') {
    if (file.size > MAX_OUTPUT_BYTES) throw new Error('GIF 超过 2.4 MB，GitHub 上传接口不适合这么大的动画图片。');
    const buffer = await file.arrayBuffer();
    return {
      blob: file,
      extension: 'gif',
      base64: bytesToBase64(new Uint8Array(buffer)),
    };
  }

  const { source, width, height, cleanup } = await loadImage(file);
  try {
    const attempts: Array<[number, number]> = [
      [1600, 0.86],
      [1400, 0.78],
      [1200, 0.7],
    ];
    for (const [maxWidth, quality] of attempts) {
      const scale = Math.min(1, maxWidth / width);
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('当前设备无法处理图片。');
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, targetWidth, targetHeight);
      const blob = await canvasToBlob(canvas, 'image/webp', quality);
      if (blob.size <= MAX_OUTPUT_BYTES) {
        const buffer = await blob.arrayBuffer();
        return { blob, extension: 'webp', base64: bytesToBase64(new Uint8Array(buffer)) };
      }
    }
    throw new Error('图片压缩后仍然过大，请裁切或降低分辨率后再试。');
  } finally {
    cleanup();
  }
}
