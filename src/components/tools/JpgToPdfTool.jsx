import { useState, useRef, useEffect } from 'react';
import { ReactCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import {
  UploadCloud,
  Upload,
  ArrowRight,
  Plus,
  Trash2,
  RotateCw,
  Crop,
  ArrowUp,
  ArrowDown,
  Download,
  Share2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
  HelpCircle,
} from 'lucide-react';
import Tooltip from '../ui/Tooltip.jsx';
import HelpDrawer from './HelpDrawer.jsx';
import { convertImagesToPdf, generateItemThumbnail } from '../../core/pdf/jpgToPdf.js';
import {
  pickImagesFromGoogleDrive,
  pickImagesFromDropbox,
} from '../../core/cloud/cloudImporters.js';
import {
  formatBytes,
  isInAppBrowser,
  downloadBlob,
  canShareFile,
  sharePdfBlob,
} from '../../core/utils/browser.js';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILES = 60;
const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const TARGET_KB_PRESETS = [
  {
    label: 'No limit',
    value: '',
    tip: 'Keep full image clarity with standard high-quality compression.',
  },
  {
    label: '50 KB',
    value: '50',
    tip: 'Strict size limit for signatures, passport photos, and small portal slots.',
  },
  {
    label: '100 KB',
    value: '100',
    tip: 'Common limit for Indian exam and recruitment form uploads.',
  },
  {
    label: '200 KB',
    value: '200',
    tip: 'Recommended for 1–3 page documents, ID proofs, and job applications.',
  },
  {
    label: '500 KB',
    value: '500',
    tip: 'Balanced clarity for multi-page certificates and email attachments.',
  },
  {
    label: '1 MB',
    value: '1024',
    tip: 'High-clarity multi-page PDF capped strictly under 1 MB.',
  },
];

const CROP_ASPECTS = [
  { label: 'Free', value: undefined },
  { label: 'A4', value: 210 / 297 },
  { label: '1:1', value: 1 },
  { label: 'Passport (35:45)', value: 35 / 45 },
];

function GoogleDriveIcon({ className = 'h-4 w-4' }) {
  return (
    <svg className={className} viewBox="0 0 87.3 78" aria-hidden="true">
      <path
        d="M6.6 66.85l3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5l5.4 9.35z"
        fill="#0066DA"
      />
      <path
        d="M43.65 25L29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5C.4 49.9 0 51.45 0 53h27.5L43.65 25z"
        fill="#00AC47"
      />
      <path
        d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.4 7.9 12.4z"
        fill="#EA4335"
      />
      <path
        d="M43.65 25L57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2L43.65 25z"
        fill="#00832D"
      />
      <path
        d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2L59.8 53z"
        fill="#2684FC"
      />
      <path
        d="M73.4 26.5l-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5l-12.65-22z"
        fill="#FFBA00"
      />
    </svg>
  );
}

function DropboxIcon({ className = 'h-4 w-4' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="#0061FF" aria-hidden="true">
      <path d="M6 2L0 5.85L6 9.7L12 5.85L6 2ZM18 2L12 5.85L18 9.7L24 5.85L18 2ZM0 13.55L6 17.4L12 13.55L6 9.7L0 13.55ZM18 9.7L12 13.55L18 17.4L24 13.55L18 9.7ZM6 18.65L12 22.5L18 18.65L12 14.8L6 18.65Z" />
    </svg>
  );
}

export default function JpgToPdfTool() {
  const [items, setItems] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Cloud import state
  const [importingFrom, setImportingFrom] = useState(null); // 'gdrive' | 'dropbox' | null
  const [cloudNotice, setCloudNotice] = useState('');

  // PDF settings
  const [pageSize, setPageSize] = useState('a4');
  const [orientation, setOrientation] = useState('auto');
  const [margin, setMargin] = useState('small');
  const [targetKB, setTargetKB] = useState('');
  const [customKB, setCustomKB] = useState('');
  const [filename, setFilename] = useState('pdfora-images');

  // Processing status & output
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, label: '' });
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [inAppWarning, setInAppWarning] = useState(false);

  // Crop modal state
  const [cropItemId, setCropItemId] = useState(null);
  const [cropDraft, setCropDraft] = useState(undefined);
  const [cropAspect, setCropAspect] = useState(undefined);

  const fileInputRef = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    setInAppWarning(isInAppBrowser());
    return () => {
      itemsRef.current.forEach((item) => {
        if (item.originalUrl) URL.revokeObjectURL(item.originalUrl);
        if (item.previewUrl && item.previewUrl !== item.originalUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  const invalidateResult = () => {
    if (result) setResult(null);
  };

  const addFiles = (fileList, extraSkipped = []) => {
    setError('');
    setCloudNotice('');
    const incoming = Array.from(fileList || []);

    const rejected = [...extraSkipped];
    const valid = [];

    for (const file of incoming) {
      const isImageType =
        ACCEPTED_TYPES.includes(file.type) ||
        /\.(jpe?g|png|webp)$/i.test(file.name);

      if (!isImageType) {
        rejected.push(`${file.name} (unsupported format)`);
        continue;
      }
      if (file.size > MAX_SINGLE_FILE_BYTES) {
        rejected.push(`${file.name} (exceeds 25 MB limit)`);
        continue;
      }
      valid.push(file);
    }

    if (itemsRef.current.length + valid.length > MAX_FILES) {
      setError(`You can combine up to ${MAX_FILES} images at once.`);
      return;
    }

    if (rejected.length > 0) {
      setError(`Skipped ${rejected.length} file(s): ${rejected.slice(0, 2).join(', ')}`);
    }

    if (valid.length === 0) return;

    const newEntries = valid.map((file, idx) => {
      const url = URL.createObjectURL(file);
      return {
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        name: file.name,
        size: file.size,
        originalUrl: url,
        previewUrl: url,
        rotation: 0,
        crop: null,
      };
    });

    invalidateResult();
    setItems((prev) => [...prev, ...newEntries]);
  };

  const handleGoogleDriveImport = async () => {
    if (importingFrom || isProcessing) return;
    setError('');
    setCloudNotice('');
    setImportingFrom('gdrive');
    try {
      const { files, skipped } = await pickImagesFromGoogleDrive();
      if (files.length > 0 || skipped.length > 0) {
        addFiles(files, skipped);
      }
    } catch (err) {
      if (err?.code === 'NOT_CONFIGURED') {
        setCloudNotice(err.message);
      } else {
        setError(err?.message || 'Could not import images from Google Drive.');
      }
    } finally {
      setImportingFrom(null);
    }
  };

  const handleDropboxImport = async () => {
    if (importingFrom || isProcessing) return;
    setError('');
    setCloudNotice('');
    setImportingFrom('dropbox');
    try {
      const { files, skipped } = await pickImagesFromDropbox();
      if (files.length > 0 || skipped.length > 0) {
        addFiles(files, skipped);
      }
    } catch (err) {
      if (err?.code === 'NOT_CONFIGURED') {
        setCloudNotice(err.message);
      } else {
        setError(err?.message || 'Could not import images from Dropbox.');
      }
    } finally {
      setImportingFrom(null);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer?.files);
  };

  const removeItem = (id) => {
    invalidateResult();
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        if (target.originalUrl) URL.revokeObjectURL(target.originalUrl);
        if (target.previewUrl && target.previewUrl !== target.originalUrl) {
          URL.revokeObjectURL(target.previewUrl);
        }
      }
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((item) => {
      if (item.originalUrl) URL.revokeObjectURL(item.originalUrl);
      if (item.previewUrl && item.previewUrl !== item.originalUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
    setItems([]);
    setResult(null);
    setError('');
    setCloudNotice('');
  };

  const moveItem = (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= items.length) return;
    invalidateResult();
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const rotateItem = async (id) => {
    invalidateResult();
    const target = items.find((i) => i.id === id);
    if (!target) return;

    const updatedItem = { ...target, rotation: (target.rotation + 90) % 360 };
    try {
      const newThumb = await generateItemThumbnail(updatedItem);
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          if (item.previewUrl && item.previewUrl !== item.originalUrl) {
            URL.revokeObjectURL(item.previewUrl);
          }
          return { ...updatedItem, previewUrl: newThumb };
        })
      );
    } catch {
      setItems((prev) => prev.map((item) => (item.id === id ? updatedItem : item)));
    }
  };

  const openCropModal = (item) => {
    setCropItemId(item.id);
    setCropAspect(undefined);
    setCropDraft(
      item.crop
        ? { unit: '%', ...item.crop }
        : { unit: '%', x: 5, y: 5, width: 90, height: 90 }
    );
  };

  const applyCrop = async () => {
    const target = items.find((i) => i.id === cropItemId);
    if (!target) {
      setCropItemId(null);
      return;
    }

    const nextCrop =
      cropDraft && cropDraft.width > 1 && cropDraft.height > 1
        ? {
            x: cropDraft.x,
            y: cropDraft.y,
            width: cropDraft.width,
            height: cropDraft.height,
          }
        : null;

    invalidateResult();
    const updatedItem = { ...target, crop: nextCrop };

    try {
      const newThumb = await generateItemThumbnail(updatedItem);
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== cropItemId) return item;
          if (item.previewUrl && item.previewUrl !== item.originalUrl) {
            URL.revokeObjectURL(item.previewUrl);
          }
          return { ...updatedItem, previewUrl: newThumb };
        })
      );
    } catch {
      setItems((prev) => prev.map((item) => (item.id === cropItemId ? updatedItem : item)));
    }

    setCropItemId(null);
  };

  const resetCropForModalItem = async () => {
    const target = items.find((i) => i.id === cropItemId);
    if (!target) return;
    invalidateResult();
    const updatedItem = { ...target, crop: null };
    try {
      const newThumb =
        updatedItem.rotation === 0
          ? updatedItem.originalUrl
          : await generateItemThumbnail(updatedItem);
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== cropItemId) return item;
          if (item.previewUrl && item.previewUrl !== item.originalUrl) {
            URL.revokeObjectURL(item.previewUrl);
          }
          return { ...updatedItem, previewUrl: newThumb };
        })
      );
    } catch {
      setItems((prev) => prev.map((item) => (item.id === cropItemId ? updatedItem : item)));
    }
    setCropItemId(null);
  };

  const resolvedTargetKB = () => {
    if (targetKB === 'custom') {
      const parsed = Number(customKB);
      return Number.isFinite(parsed) && parsed >= 10 ? parsed : null;
    }
    const parsed = Number(targetKB);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const safeOutputName = () => {
    const base = (filename || 'pdfora-images')
      .trim()
      .replace(/\.pdf$/i, '')
      .replace(/[<>:"/\\|?*]+/g, '-');
    return `${base || 'pdfora-images'}.pdf`;
  };

  const handleConvert = async () => {
    if (items.length === 0 || isProcessing) return;

    if (targetKB === 'custom') {
      const parsed = Number(customKB);
      if (!Number.isFinite(parsed) || parsed < 10) {
        setError('Please enter a valid custom target size of at least 10 KB.');
        return;
      }
    }

    setError('');
    setResult(null);
    setIsProcessing(true);
    setProgress({ percent: 5, label: 'Starting conversion...' });

    try {
      const output = await convertImagesToPdf(items, {
        pageSize,
        orientation,
        margin,
        targetKB: resolvedTargetKB(),
        onProgress: (info) => setProgress(info),
      });

      const outFilename = safeOutputName();
      setResult({
        ...output,
        filename: outFilename,
        canShare: canShareFile(output.blob, outFilename),
      });
    } catch (err) {
      setError(err?.message || 'Conversion failed. Please try again with smaller or fewer images.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    downloadBlob(result.blob, result.filename);
  };

  const handleShare = async () => {
    if (!result) return;
    try {
      const shared = await sharePdfBlob(result.blob, result.filename);
      if (!shared) downloadBlob(result.blob, result.filename);
    } catch {
      downloadBlob(result.blob, result.filename);
    }
  };

  const activeCropItem = cropItemId ? items.find((i) => i.id === cropItemId) : null;
  const totalInputBytes = items.reduce((sum, i) => sum + i.size, 0);

  return (
    <div className="space-y-5">
      {/* Subtle Top Trigger for How it Works Drawer */}
      <div className="flex items-center justify-end">
        <Tooltip
          title="Step-by-step guide"
          content="Open quick instructions, supported formats, and file size tips."
          placement="bottom"
          align="right"
        >
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition duration-150 hover:border-stone-300 hover:bg-stone-50 hover:text-stone-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-[#202024] dark:hover:text-white"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#D94826]" />
            <span>How it works</span>
          </button>
        </Tooltip>
      </div>

      {/* In-app browser notice */}
      {inAppWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            You appear to be using an in-app browser. If downloads do not start automatically, open
            this page in <strong>Chrome or Safari</strong>.
          </p>
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Empty State: Interactive Drop Zone + Cohesive Upload Action Dock */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-stone-200/90 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:border-zinc-800 dark:bg-[#161619] dark:shadow-[0_1px_3px_rgba(0,0,0,0.35)]">
          {/* Interactive Drag-and-Drop Zone */}
          <div className="p-3 sm:p-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setIsDragging(false);
                }
              }}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-14 text-center transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] sm:py-16 ${
                isDragging
                  ? 'border-[#D94826] bg-[#D94826]/[0.05] dark:bg-[#D94826]/[0.09]'
                  : 'border-stone-300/90 bg-[#FAF9F7] hover:border-stone-400 hover:bg-[#F5F3EF] dark:border-zinc-700/80 dark:bg-[#1B1B1F] dark:hover:border-zinc-600 dark:hover:bg-[#1F1F24]'
              }`}
            >
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl border bg-white text-[#D94826] shadow-xs transition-all duration-200 group-hover:-translate-y-0.5 dark:bg-[#141417] ${
                  isDragging
                    ? 'scale-105 border-[#D94826]/40'
                    : 'border-stone-200 dark:border-zinc-700/80'
                }`}
              >
                <UploadCloud className="h-5 w-5" strokeWidth={1.75} />
              </div>

              <h2 className="mt-4 text-base font-semibold tracking-tight text-stone-950 sm:text-lg dark:text-zinc-100">
                {isDragging ? 'Release to add images' : 'Drop your images here'}
              </h2>
              <p className="mt-1 text-xs text-stone-500 sm:text-[13px] dark:text-zinc-400">
                JPG, PNG and WebP supported &middot; Up to {MAX_FILES} images
              </p>
            </div>
          </div>

          {/* Cohesive Premium Upload Action Dock */}
          <div className="rounded-b-2xl border-t border-stone-200/80 bg-[#FAF9F7] px-3 py-3 sm:px-4 sm:py-3.5 lg:px-5 dark:border-zinc-800/90 dark:bg-[#131316]">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-3.5 lg:gap-4">
              {/* Primary Action (~50–54% width on desktop) */}
              <div className="w-full md:w-[49%] md:shrink-0 lg:w-[53%]">
                <button
                  type="button"
                  disabled={Boolean(importingFrom)}
                  onClick={() => fileInputRef.current?.click()}
                  className="group flex h-12 w-full items-center justify-between rounded-xl bg-[#D94826] px-4 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(217,72,38,0.28)] transition-all duration-150 hover:-translate-y-px hover:bg-[#C63F20] hover:shadow-[0_4px_12px_rgba(217,72,38,0.22)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 sm:px-5"
                >
                  <span className="flex items-center gap-2.5">
                    <Upload className="h-4 w-4 transition-transform duration-150 group-hover:-translate-y-0.5" strokeWidth={2} />
                    <span>Choose files</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-white/85 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2} />
                </button>
              </div>

              {/* Subtle Vertical Divider (Desktop & Tablet) */}
              <div
                aria-hidden="true"
                className="hidden h-10 w-px shrink-0 bg-stone-200 md:block dark:bg-zinc-800"
              />

              {/* Compact Secondary Cloud-Import Section */}
              <div className="flex flex-1 flex-col gap-1.5">
                <span className="text-[11px] font-medium tracking-wide text-stone-500 dark:text-zinc-400">
                  Import from cloud
                </span>

                <div className="grid grid-cols-2 gap-2">
                  <Tooltip
                    content="Pick images directly from your Google Drive."
                    placement="bottom"
                    align="left"
                    className="flex w-full"
                  >
                    <button
                      type="button"
                      disabled={Boolean(importingFrom)}
                      onClick={handleGoogleDriveImport}
                      className="flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200/90 bg-white px-2.5 text-xs font-medium text-stone-800 shadow-[0_1px_1px_rgba(0,0,0,0.02)] transition-all duration-150 hover:-translate-y-px hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3 dark:border-zinc-800 dark:bg-[#1B1B1F] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-[#232329]"
                    >
                      {importingFrom === 'gdrive' ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#D94826]" />
                      ) : (
                        <GoogleDriveIcon className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{importingFrom === 'gdrive' ? 'Opening…' : 'Google Drive'}</span>
                    </button>
                  </Tooltip>

                  <Tooltip
                    content="Pick images directly from your Dropbox."
                    placement="bottom"
                    align="right"
                    className="flex w-full"
                  >
                    <button
                      type="button"
                      disabled={Boolean(importingFrom)}
                      onClick={handleDropboxImport}
                      className="flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200/90 bg-white px-2.5 text-xs font-medium text-stone-800 shadow-[0_1px_1px_rgba(0,0,0,0.02)] transition-all duration-150 hover:-translate-y-px hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3 dark:border-zinc-800 dark:bg-[#1B1B1F] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-[#232329]"
                    >
                      {importingFrom === 'dropbox' ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#D94826]" />
                      ) : (
                        <DropboxIcon className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{importingFrom === 'dropbox' ? 'Opening…' : 'Dropbox'}</span>
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Active Workspace */
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className="grid gap-6 lg:grid-cols-12"
        >
          {/* Left: Selected Images Grid */}
          <div className="space-y-3 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-[#FAF9F7] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#18181B]">
              <div className="text-xs font-medium text-stone-700 dark:text-zinc-300">
                {items.length} {items.length === 1 ? 'image' : 'images'} &middot;{' '}
                {formatBytes(totalInputBytes)}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Tooltip content="Add more images from your device.">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] dark:border-zinc-700 dark:bg-[#1F1F24] dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add files
                  </button>
                </Tooltip>

                <Tooltip content="Import additional images from Google Drive.">
                  <button
                    type="button"
                    disabled={Boolean(importingFrom)}
                    onClick={handleGoogleDriveImport}
                    aria-label="Import from Google Drive"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-300 bg-white transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] disabled:opacity-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:hover:bg-zinc-800"
                  >
                    {importingFrom === 'gdrive' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94826]" />
                    ) : (
                      <GoogleDriveIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </Tooltip>

                <Tooltip content="Import additional images from Dropbox.">
                  <button
                    type="button"
                    disabled={Boolean(importingFrom)}
                    onClick={handleDropboxImport}
                    aria-label="Import from Dropbox"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-300 bg-white transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] disabled:opacity-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:hover:bg-zinc-800"
                  >
                    {importingFrom === 'dropbox' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94826]" />
                    ) : (
                      <DropboxIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </Tooltip>

                <Tooltip content="Remove all images and start over." align="right">
                  <button
                    type="button"
                    onClick={clearAll}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-200/70 hover:text-stone-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    Clear All
                  </button>
                </Tooltip>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition hover:border-stone-300 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700"
                >
                  <div className="relative aspect-[3/4] bg-stone-100 dark:bg-[#121215]">
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      className="h-full w-full object-contain p-2"
                    />
                    <span className="absolute left-2 top-2 rounded-md bg-zinc-900/85 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      {idx + 1}
                    </span>
                    {item.crop && (
                      <span className="absolute right-2 top-2 rounded-md bg-[#D94826] px-1.5 py-0.5 text-[10px] font-medium text-white">
                        Cropped
                      </span>
                    )}
                  </div>

                  <div className="border-t border-stone-200 p-2.5 dark:border-zinc-800">
                    <p
                      className="truncate text-xs font-medium text-stone-800 dark:text-zinc-200"
                      title={item.name}
                    >
                      {item.name}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                      {formatBytes(item.size)}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <Tooltip content="Move this page earlier in the PDF." align="left">
                          <button
                            type="button"
                            onClick={() => moveItem(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move page earlier"
                            className="rounded-md p-1 text-stone-600 transition hover:bg-stone-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Move this page later in the PDF.">
                          <button
                            type="button"
                            onClick={() => moveItem(idx, 1)}
                            disabled={idx === items.length - 1}
                            aria-label="Move page later"
                            className="rounded-md p-1 text-stone-600 transition hover:bg-stone-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <Tooltip content="Trim document borders or apply A4 / passport crop.">
                          <button
                            type="button"
                            onClick={() => openCropModal(item)}
                            aria-label="Crop image"
                            className="rounded-md p-1 text-stone-600 transition hover:bg-stone-100 hover:text-stone-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                          >
                            <Crop className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Rotate this image 90° clockwise.">
                          <button
                            type="button"
                            onClick={() => rotateItem(item.id)}
                            aria-label="Rotate 90 degrees"
                            className="rounded-md p-1 text-stone-600 transition hover:bg-stone-100 hover:text-stone-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Remove this image from the PDF." align="right">
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label="Remove image"
                            className="rounded-md p-1 text-stone-500 transition hover:bg-red-50 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Settings & Primary Action Panel */}
          <div className="lg:col-span-4">
            <div className="sticky top-20 space-y-4 rounded-2xl border border-stone-200 bg-[#FAF9F7] p-4 dark:border-zinc-800 dark:bg-[#18181B]">
              <h2 className="text-sm font-semibold text-stone-950 dark:text-zinc-100">
                PDF Settings
              </h2>

              {/* Page Size */}
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-zinc-300">
                  Page Size
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {[
                    {
                      id: 'a4',
                      label: 'A4 Standard',
                      tip: 'Fits each image neatly onto a standard print-ready A4 sheet.',
                    },
                    {
                      id: 'fit',
                      label: 'Fit to Image',
                      tip: 'Matches each PDF page exactly to the photo dimensions.',
                    },
                  ].map((opt) => (
                    <Tooltip key={opt.id} content={opt.tip} className="w-full">
                      <button
                        type="button"
                        onClick={() => {
                          setPageSize(opt.id);
                          invalidateResult();
                        }}
                        className={`w-full rounded-lg border px-3 py-2 text-xs font-medium transition ${
                          pageSize === opt.id
                            ? 'border-[#D94826] bg-[#D94826]/12 text-[#D94826]'
                            : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:text-zinc-300 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>

              {/* Orientation */}
              {pageSize === 'a4' && (
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-zinc-300">
                    Orientation
                  </label>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {[
                      {
                        id: 'auto',
                        label: 'Auto',
                        tip: 'Automatically picks Portrait or Landscape per image.',
                      },
                      {
                        id: 'portrait',
                        label: 'Portrait',
                        tip: 'Force vertical A4 pages for every image.',
                      },
                      {
                        id: 'landscape',
                        label: 'Landscape',
                        tip: 'Force horizontal wide A4 pages for every image.',
                      },
                    ].map((opt) => (
                      <Tooltip key={opt.id} content={opt.tip} className="w-full">
                        <button
                          type="button"
                          onClick={() => {
                            setOrientation(opt.id);
                            invalidateResult();
                          }}
                          className={`w-full rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                            orientation === opt.id
                              ? 'border-[#D94826] bg-[#D94826]/12 text-[#D94826]'
                              : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:text-zinc-300 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      </Tooltip>
                    ))}
                  </div>
                </div>
              )}

              {/* Margins */}
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-zinc-300">
                  Page Margin
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'none', label: 'None', tip: 'Edge-to-edge image with zero white border.' },
                    { id: 'small', label: 'Small', tip: 'Subtle clean whitespace around each page.' },
                    { id: 'medium', label: 'Medium', tip: 'Wide print-friendly margin on all sides.' },
                  ].map((opt) => (
                    <Tooltip key={opt.id} content={opt.tip} className="w-full">
                      <button
                        type="button"
                        onClick={() => {
                          setMargin(opt.id);
                          invalidateResult();
                        }}
                        className={`w-full rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                          margin === opt.id
                            ? 'border-[#D94826] bg-[#D94826]/12 text-[#D94826]'
                            : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:text-zinc-300 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>

              {/* Target File Size (KB Cap) */}
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-zinc-300">
                  Max PDF Size (Optional)
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {TARGET_KB_PRESETS.map((preset) => (
                    <Tooltip key={preset.label} content={preset.tip}>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetKB(preset.value);
                          invalidateResult();
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          targetKB === preset.value
                            ? 'border-[#D94826] bg-[#D94826]/12 text-[#D94826]'
                            : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:text-zinc-300 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    </Tooltip>
                  ))}
                  <Tooltip content="Enter any exact KB cap required by your upload form.">
                    <button
                      type="button"
                      onClick={() => {
                        setTargetKB('custom');
                        invalidateResult();
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        targetKB === 'custom'
                          ? 'border-[#D94826] bg-[#D94826]/12 text-[#D94826]'
                          : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:text-zinc-300 dark:hover:bg-zinc-800'
                      }`}
                    >
                      Custom
                    </button>
                  </Tooltip>
                </div>

                {targetKB === 'custom' && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      min="10"
                      max="50000"
                      placeholder="e.g. 150"
                      value={customKB}
                      onChange={(e) => {
                        setCustomKB(e.target.value);
                        invalidateResult();
                      }}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs text-stone-900 focus:border-[#D94826] focus:outline-none dark:border-zinc-700 dark:bg-[#121215] dark:text-zinc-100"
                    />
                    <span className="text-xs font-medium text-stone-600 dark:text-zinc-400">KB</span>
                  </div>
                )}
              </div>

              {/* Output File Name */}
              <div>
                <label
                  htmlFor="pdf-filename"
                  className="block text-xs font-medium text-stone-700 dark:text-zinc-300"
                >
                  File Name
                </label>
                <div className="mt-1 flex items-center rounded-lg border border-stone-300 bg-white px-2.5 focus-within:border-[#D94826] dark:border-zinc-700 dark:bg-[#121215]">
                  <input
                    id="pdf-filename"
                    type="text"
                    value={filename}
                    onChange={(e) => {
                      setFilename(e.target.value);
                      invalidateResult();
                    }}
                    className="w-full bg-transparent py-1.5 text-xs text-stone-900 focus:outline-none dark:text-zinc-100"
                  />
                  <span className="text-xs text-stone-500">.pdf</span>
                </div>
              </div>

              {/* Progress Indicator */}
              {isProcessing && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs text-stone-700 dark:text-zinc-300">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94826]" />
                      {progress.label}
                    </span>
                    <span className="font-medium">{progress.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800">
                    <div
                      className="h-full bg-[#D94826] transition-all duration-200"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Primary Convert Button OR Result Actions */}
              {!result ? (
                <Tooltip
                  title="Generate PDF locally"
                  content="Combines all selected images into a single PDF right inside your browser."
                  className="w-full"
                >
                  <button
                    type="button"
                    onClick={handleConvert}
                    disabled={isProcessing}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#D94826] px-4 text-sm font-semibold text-white transition hover:bg-[#BE3B1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] disabled:opacity-60"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating PDF...
                      </>
                    ) : (
                      'Convert to PDF'
                    )}
                  </button>
                </Tooltip>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                  <div className="flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <p className="font-semibold">
                        PDF ready ({formatBytes(result.sizeBytes)} &middot; {result.pageCount}{' '}
                        {result.pageCount === 1 ? 'page' : 'pages'})
                      </p>
                      {result.targetKB && !result.hitTarget && (
                        <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">
                          Smallest readable size achieved. {result.targetKB} KB is too small for{' '}
                          {result.pageCount} pages.
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownload}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#D94826] px-4 text-sm font-semibold text-white transition hover:bg-[#BE3B1C]"
                  >
                    <Download className="h-4 w-4" />
                    Download PDF
                  </button>

                  {result.canShare && (
                    <button
                      type="button"
                      onClick={handleShare}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-xs font-semibold text-stone-800 transition hover:bg-stone-50 dark:border-zinc-700 dark:bg-[#1F1F24] dark:text-zinc-200"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share PDF
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Honest Cloud Configuration Notice (when API keys are not yet added) */}
      {cloudNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            <p className="font-semibold">Cloud import setup required</p>
            <p className="leading-relaxed opacity-90">{cloudNotice}</p>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Help Side Drawer / Mobile Bottom Sheet */}
      <HelpDrawer open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Crop Modal */}
      {activeCropItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Crop image"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#161619]">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3 dark:border-zinc-800">
              <h3 className="text-sm font-semibold text-stone-950 dark:text-zinc-100">
                Crop Image
              </h3>
              <button
                type="button"
                onClick={() => setCropItemId(null)}
                aria-label="Close crop dialog"
                className="rounded-lg p-1 text-stone-500 transition hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-200 bg-[#FAF9F7] px-4 py-2.5 dark:border-zinc-800 dark:bg-[#1C1C20]">
              <span className="mr-1 text-xs text-stone-500 dark:text-zinc-400">Aspect:</span>
              {CROP_ASPECTS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCropAspect(preset.value)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    cropAspect === preset.value
                      ? 'border-[#D94826] bg-[#D94826]/12 text-[#D94826]'
                      : 'border-stone-300 bg-white text-stone-700 dark:border-zinc-700 dark:bg-[#141417] dark:text-zinc-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-[#0D0D0F] p-4">
              <ReactCrop
                crop={cropDraft}
                aspect={cropAspect}
                onChange={(_, percentCrop) => setCropDraft(percentCrop)}
              >
                <img
                  src={activeCropItem.originalUrl}
                  alt={activeCropItem.name}
                  className="max-h-[55vh] w-auto object-contain"
                />
              </ReactCrop>
            </div>

            <div className="flex items-center justify-between border-t border-stone-200 px-4 py-3 dark:border-zinc-800">
              <button
                type="button"
                onClick={resetCropForModalItem}
                className="text-xs font-medium text-stone-600 transition hover:text-stone-950 dark:text-zinc-400 dark:hover:text-white"
              >
                Reset Crop
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCropItemId(null)}
                  className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applyCrop}
                  className="rounded-lg bg-[#D94826] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#BE3B1C]"
                >
                  Apply Crop
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}