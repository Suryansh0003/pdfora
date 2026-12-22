import { loadOrientedImage, releaseCanvas } from '../utils/browser.js';

const A4_PORTRAIT = [595.28, 841.89];
const A4_LANDSCAPE = [841.89, 595.28];

const MARGIN_POINTS = {
  none: 0,
  small: 18,
  medium: 36,
};

/**
 * Renders a single image item (with optional percentage crop, rotation, and max dimension)
 * into a JPEG Uint8Array, releasing all canvas memory immediately.
 *
 * @param {{ file: File, rotation?: number, crop?: { x: number, y: number, width: number, height: number } | null }} item
 * @param {number} maxLongEdge
 * @param {number} quality
 * @returns {Promise<{ bytes: Uint8Array, width: number, height: number }>}
 */
async function renderItemToJpeg(item, maxLongEdge, quality) {
  const loaded = await loadOrientedImage(item.file);
  const canvas = document.createElement('canvas');

  try {
    const srcW = loaded.width;
    const srcH = loaded.height;

    // 1. Apply percentage crop (0-100) if set
    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;

    if (item.crop && item.crop.width > 0 && item.crop.height > 0) {
      sx = Math.max(0, Math.round((item.crop.x / 100) * srcW));
      sy = Math.max(0, Math.round((item.crop.y / 100) * srcH));
      sw = Math.max(1, Math.min(srcW - sx, Math.round((item.crop.width / 100) * srcW)));
      sh = Math.max(1, Math.min(srcH - sy, Math.round((item.crop.height / 100) * srcH)));
    }

    // 2. Apply scale cap so mobile canvas RAM stays safe
    const longEdge = Math.max(sw, sh);
    const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
    const drawW = Math.max(1, Math.round(sw * scale));
    const drawH = Math.max(1, Math.round(sh * scale));

    const rotation = (((item.rotation || 0) % 360) + 360) % 360;
    const swapAxes = rotation === 90 || rotation === 270;

    canvas.width = swapAxes ? drawH : drawW;
    canvas.height = swapAxes ? drawW : drawH;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Browser canvas context is unavailable.');

    // Fill solid white so transparent PNG/WebP backgrounds never turn black in JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(loaded.source, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    const jpegBlob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error(`Failed to encode JPEG for ${item.file.name}`));
        },
        'image/jpeg',
        quality
      );
    });

    const buffer = await jpegBlob.arrayBuffer();
    return {
      bytes: new Uint8Array(buffer),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    loaded.cleanup();
    releaseCanvas(canvas);
  }
}

/**
 * Generates a small preview dataURL (max 360px) showing the exact cropped + rotated look.
 * @param {{ file: File, rotation?: number, crop?: { x: number, y: number, width: number, height: number } | null }} item
 * @returns {Promise<string>}
 */
export async function generateItemThumbnail(item) {
  const rendered = await renderItemToJpeg(item, 360, 0.78);
  const blob = new Blob([rendered.bytes], { type: 'image/jpeg' });
  return URL.createObjectURL(blob);
}

/**
 * Assembles JPEG frames into a single PDF Uint8Array using lazy-loaded pdf-lib.
 * @param {Array<{ bytes: Uint8Array, width: number, height: number }>} frames
 * @param {{ pageSize: 'a4' | 'fit', orientation: 'auto' | 'portrait' | 'landscape', margin: 'none' | 'small' | 'medium' }} layout
 * @returns {Promise<Uint8Array>}
 */
async function assemblePdfFromFrames(frames, layout) {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('PDFora');
  pdfDoc.setProducer('PDFora');

  const marginPt = MARGIN_POINTS[layout.margin] ?? 0;

  for (const frame of frames) {
    const embedded = await pdfDoc.embedJpg(frame.bytes);

    if (layout.pageSize === 'fit') {
      // Convert pixels to points (approx 96 DPI -> 72 pt/in) with margin
      const imgPtW = frame.width * 0.75;
      const imgPtH = frame.height * 0.75;
      const pageW = imgPtW + marginPt * 2;
      const pageH = imgPtH + marginPt * 2;
      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: marginPt,
        y: marginPt,
        width: imgPtW,
        height: imgPtH,
      });
    } else {
      let useLandscape = false;
      if (layout.orientation === 'landscape') {
        useLandscape = true;
      } else if (layout.orientation === 'auto') {
        useLandscape = frame.width > frame.height;
      }

      const [pageW, pageH] = useLandscape ? A4_LANDSCAPE : A4_PORTRAIT;
      const page = pdfDoc.addPage([pageW, pageH]);

      const availW = Math.max(10, pageW - marginPt * 2);
      const availH = Math.max(10, pageH - marginPt * 2);
      const ratio = Math.min(availW / frame.width, availH / frame.height);
      const drawW = frame.width * ratio;
      const drawH = frame.height * ratio;

      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  return pdfDoc.save({ useObjectStreams: true });
}

/**
 * Builds a single candidate PDF for a given (maxLongEdge, quality) pair.
 */
async function buildCandidate(items, maxLongEdge, quality, layout, onPageTick) {
  const frames = [];
  for (let i = 0; i < items.length; i++) {
    frames.push(await renderItemToJpeg(items[i], maxLongEdge, quality));
    if (onPageTick) onPageTick(i + 1, items.length);
  }
  return assemblePdfFromFrames(frames, layout);
}

/**
 * Main JPG/PNG -> PDF conversion engine with optional exact Target-KB solver.
 *
 * @param {Array<{ file: File, rotation?: number, crop?: { x: number, y: number, width: number, height: number } | null }>} items
 * @param {{
 *   pageSize?: 'a4' | 'fit',
 *   orientation?: 'auto' | 'portrait' | 'landscape',
 *   margin?: 'none' | 'small' | 'medium',
 *   targetKB?: number | null,
 *   quality?: number,
 *   onProgress?: (info: { percent: number, label: string }) => void
 * }} options
 * @returns {Promise<{ blob: Blob, sizeBytes: number, pageCount: number, hitTarget: boolean, targetKB: number | null }>}
 */
export async function convertImagesToPdf(items, options = {}) {
  if (!items || items.length === 0) {
    throw new Error('Please add at least one image first.');
  }

  const layout = {
    pageSize: options.pageSize || 'a4',
    orientation: options.orientation || 'auto',
    margin: options.margin || 'small',
  };

  const targetKB =
    options.targetKB && Number(options.targetKB) > 0 ? Number(options.targetKB) : null;
  const report = options.onProgress || (() => {});

  // Case 1: Standard high-quality build (no target-KB cap)
  if (!targetKB) {
    const quality = options.quality ?? 0.88;
    report({ percent: 10, label: 'Preparing images...' });

    const pdfBytes = await buildCandidate(items, 2200, quality, layout, (done, total) => {
      const pct = 10 + Math.round((done / total) * 80);
      report({ percent: pct, label: `Processing image ${done} of ${total}...` });
    });

    report({ percent: 100, label: 'PDF ready' });
    return {
      blob: new Blob([pdfBytes], { type: 'application/pdf' }),
      sizeBytes: pdfBytes.byteLength,
      pageCount: items.length,
      hitTarget: true,
      targetKB: null,
    };
  }

  // Case 2: Exact Target-KB Solver (binary search on quality + iterative downscale fallback)
  const targetBytes = Math.floor(targetKB * 1024);
  const perPageBudget = targetBytes / items.length;

  let maxEdge = 2000;
  if (perPageBudget < 35 * 1024) maxEdge = 850;
  else if (perPageBudget < 90 * 1024) maxEdge = 1200;
  else if (perPageBudget < 220 * 1024) maxEdge = 1600;

  let bestUnderTarget = null;
  let smallestOverall = null;
  let passCount = 0;
  const maxPasses = 12;

  const updateSmallest = (bytes) => {
    if (!smallestOverall || bytes.byteLength < smallestOverall.byteLength) {
      smallestOverall = bytes;
    }
  };

  // Scale ladder: downscale only if low quality still exceeds targetBytes
  const minEdge = 360;
  while (maxEdge >= minEdge && passCount < maxPasses) {
    passCount++;
    report({
      percent: Math.min(92, Math.round((passCount / maxPasses) * 90)),
      label: `Optimizing for ${targetKB} KB (pass ${passCount})...`,
    });

    // Quick upper check at quality 0.85
    const highBytes = await buildCandidate(items, maxEdge, 0.85, layout);
    updateSmallest(highBytes);

    if (highBytes.byteLength <= targetBytes) {
      bestUnderTarget = highBytes;
      break;
    }

    // Quick lower check at quality 0.22 for this resolution
    passCount++;
    report({
      percent: Math.min(92, Math.round((passCount / maxPasses) * 90)),
      label: `Checking compression range (pass ${passCount})...`,
    });

    const lowQ = maxEdge <= 480 ? 0.16 : 0.22;
    const lowBytes = await buildCandidate(items, maxEdge, lowQ, layout);
    updateSmallest(lowBytes);

    if (lowBytes.byteLength > targetBytes) {
      // Even lowest quality at this resolution is too large -> step down resolution
      if (maxEdge === minEdge) break;
      maxEdge = Math.max(minEdge, Math.round(maxEdge * 0.7));
      continue;
    }

    // Target is bracketed between lowQ and 0.85 at this resolution -> binary search for highest quality that fits
    bestUnderTarget = lowBytes;
    let lo = lowQ;
    let hi = 0.85;

    for (let step = 0; step < 4 && passCount < maxPasses; step++) {
      const mid = Number(((lo + hi) / 2).toFixed(3));
      passCount++;
      report({
        percent: Math.min(95, Math.round((passCount / maxPasses) * 90)),
        label: `Fine-tuning quality for ${targetKB} KB (pass ${passCount})...`,
      });

      const midBytes = await buildCandidate(items, maxEdge, mid, layout);
      updateSmallest(midBytes);

      if (midBytes.byteLength <= targetBytes) {
        bestUnderTarget = midBytes;
        lo = mid;
        // Close enough (within 5% of target cap) -> stop early to save time
        if (midBytes.byteLength >= targetBytes * 0.94) break;
      } else {
        hi = mid;
      }
    }

    break;
  }

  const finalBytes = bestUnderTarget || smallestOverall;
  report({ percent: 100, label: 'PDF ready' });

  return {
    blob: new Blob([finalBytes], { type: 'application/pdf' }),
    sizeBytes: finalBytes.byteLength,
    pageCount: items.length,
    hitTarget: finalBytes.byteLength <= targetBytes,
    targetKB,
  };
}