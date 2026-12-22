import { useState, useRef, useId } from 'react';

/**
 * Modern lightweight tooltip with smooth micro-transition.
 * Shows concise context when hovering or focusing important controls.
 *
 * @param {{
 *   content: string,
 *   title?: string,
 *   placement?: 'top' | 'bottom',
 *   align?: 'center' | 'left' | 'right',
 *   className?: string,
 *   children: import('react').ReactNode
 * }} props
 */
export default function Tooltip({
  content,
  title,
  placement = 'top',
  align = 'center',
  className = 'inline-flex',
  children,
}) {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef(null);
  const tooltipId = useId();

  if (!content) return children;

  const show = () => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setVisible(true), 90);
  };

  const hide = () => {
    clearTimeout(timerRef.current);
    setVisible(false);
  };

  const positionClasses =
    placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2';

  const alignClasses =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  const hiddenShift =
    placement === 'bottom' ? '-translate-y-1' : 'translate-y-1';

  return (
    <span
      className={`relative ${className}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}

      <span
        id={tooltipId}
        role="tooltip"
        className={`pointer-events-none absolute z-50 w-max max-w-[230px] rounded-lg border border-zinc-700/90 bg-[#1C1C20] px-2.5 py-1.5 text-left text-[11px] leading-snug text-zinc-200 shadow-lg transition-all duration-150 ease-out dark:border-zinc-700 dark:bg-[#232328] ${positionClasses} ${alignClasses} ${
          visible
            ? 'opacity-100 scale-100 translate-y-0'
            : `opacity-0 scale-95 ${hiddenShift}`
        }`}
      >
        {title && (
          <span className="mb-0.5 block font-semibold text-white">{title}</span>
        )}
        <span className="block text-zinc-300">{content}</span>
      </span>
    </span>
  );
}