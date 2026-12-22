import { useEffect } from 'react';
import {
  X,
  ImagePlus,
  LayoutGrid,
  SlidersHorizontal,
  FileDown,
  Info,
  ArrowUpRight,
} from 'lucide-react';

const STEPS = [
  {
    num: '01',
    icon: ImagePlus,
    title: 'Select your images',
    desc: 'Choose JPG, PNG, or WebP images from your device or supported cloud storage.',
  },
  {
    num: '02',
    icon: LayoutGrid,
    title: 'Arrange your pages',
    desc: 'Reorder images, rotate sideways photos, crop document edges, and adjust page settings.',
  },
  {
    num: '03',
    icon: SlidersHorizontal,
    title: 'Customize your PDF',
    desc: 'Choose A4, Fit to Image, page margins, and optional file-size limits.',
  },
  {
    num: '04',
    icon: FileDown,
    title: 'Download your PDF',
    desc: 'Click Convert to PDF and download your finished document.',
  },
];

export default function HelpDrawer({ open, onClose }) {
  useEffect(() => {
    if (!open) return;

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!open}
    >
      {/* Dimmed Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
      />

      {/* Panel: Bottom Sheet on Mobile, Right Side Drawer on Desktop */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="How JPG to PDF works"
        className={`absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-2xl border-t border-stone-200 bg-white shadow-2xl transition-transform duration-300 ease-out md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-full md:max-w-md md:rounded-none md:border-l md:border-t-0 dark:border-zinc-800 dark:bg-[#161619] ${
          open
            ? 'translate-y-0 md:translate-x-0'
            : 'translate-y-full md:translate-x-full md:translate-y-0'
        }`}
      >
        {/* Mobile grab indicator */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <span className="h-1 w-10 rounded-full bg-stone-300 dark:bg-zinc-700" />
        </div>

        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 dark:border-zinc-800">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D94826]">
              Quick Guide
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-stone-950 dark:text-zinc-100">
              How it works
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-600 transition hover:bg-stone-100 hover:text-stone-950 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* 4 Compact Step Cards */}
          <ol className="space-y-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.num}
                  className="flex items-start gap-3.5 rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 dark:border-zinc-800/90 dark:bg-[#1C1C20]"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-[#D94826] dark:border-zinc-700/80 dark:bg-[#141417]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#D94826]">
                        Step {step.num}
                      </span>
                      <h3 className="text-sm font-semibold text-stone-950 dark:text-zinc-100">
                        {step.title}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
                      {step.desc}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Good to know */}
          <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181C]">
            <div className="flex items-center gap-2 text-xs font-semibold text-stone-950 dark:text-zinc-100">
              <Info className="h-3.5 w-3.5 text-[#D94826]" />
              <span>Good to know</span>
            </div>

            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
              <li>
                <strong className="text-stone-900 dark:text-zinc-200">Formats:</strong>{' '}
                JPG, JPEG, PNG, and WebP (transparent PNGs render on a clean white page).
              </li>
              <li>
                <strong className="text-stone-900 dark:text-zinc-200">Limits:</strong>{' '}
                Up to 60 images per PDF, max 25 MB per image.
              </li>
              <li>
                <strong className="text-stone-900 dark:text-zinc-200">Processing:</strong>{' '}
                Local device files are converted inside your browser. Cloud imports download selected
                files directly from Google Drive or Dropbox into your browser before conversion.
              </li>
            </ul>

            <div className="mt-3.5 border-t border-stone-200 pt-3 dark:border-zinc-800">
              <a
                href="#faq"
                onClick={onClose}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#D94826] transition hover:underline"
              >
                Read common questions &amp; limits
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}