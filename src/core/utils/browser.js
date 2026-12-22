/**
 * Frees GPU/RAM backing store for HTMLCanvasElement (critical for iOS Safari & 4 GB Android).
 * @param {HTMLCanvasElement | null} canvas
 */
export function releaseCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Formats byte count into a clean human-readable string.
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Detects common social/messaging in-app browsers where blob downloads often fail.
 * @returns {boolean}
 */
export function isInAppBrowser() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Instagram|FBAN|FBAV|WhatsApp|Snapchat|Line\/|MicroMessenger/i.test(ua);
}

/**
 * Loads an image File respecting EXIF orientation, with safe fallback for older browsers.
 * Caller MUST invoke `cleanup()` once finished drawing.
 * @param {File} file
 * @returns {Promise<{ source: ImageBitmap | HTMLImageElement, width: number, height: number, cleanup: () => void }>}
 */
export async function loadOrientedImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {}
        },
      };
    } catch {
      // Fall through to HTMLImageElement fallback
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image: ${file.name}`));
      el.src = objectUrl;
    });

    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Triggers a standard browser file download for a Blob.
 * @param {Blob} blob
 * @param {string} filename
 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Keep URL alive briefly so mobile browsers finish handing off the download
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

/**
 * Checks whether the current browser can natively share a PDF File via Web Share API.
 * @param {Blob} blob
 * @param {string} filename
 * @returns {boolean}
 */
export function canShareFile(blob, filename) {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return false;
  try {
    const file = new File([blob], filename, { type: blob.type || 'application/pdf' });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Shares a PDF Blob via native share sheet (e.g. WhatsApp document share on mobile).
 * Returns true if shared, false if cancelled or unsupported.
 * @param {Blob} blob
 * @param {string} filename
 * @returns {Promise<boolean>}
 */
export async function sharePdfBlob(blob, filename) {
  if (!canShareFile(blob, filename)) return false;
  const file = new File([blob], filename, { type: 'application/pdf' });
  try {
    await navigator.share({ files: [file], title: filename });
    return true;
  } catch (err) {
    if (err && err.name === 'AbortError') return false;
    throw err;
  }
}