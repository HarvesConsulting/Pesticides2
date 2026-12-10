import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '../contexts/LanguageContext';

export type CollapsibleTone =
  | 'neutral'
  | 'amber'
  | 'emerald'
  | 'blue'
  | 'indigo'
  | 'teal'
  | 'violet'
  | 'red';

export type CollapsibleVariant = 'subtle' | 'banner' | 'card' | 'inline' | 'dark';

export type CollapsibleDisplayMode = 'tooltip' | 'accordion';

interface CollapsibleInfoProps {
  title?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
  defaultExpanded?: boolean;
  variant?: CollapsibleVariant;
  tone?: CollapsibleTone;
  displayMode?: CollapsibleDisplayMode;
  className?: string;
  contentClassName?: string;
  actionSlot?: React.ReactNode;
  align?: 'left' | 'center';
}

const TONE_CLASSES: Record<
  CollapsibleTone,
  {
    box: string;
    title: string;
    button: string;
    activeBtn: string;
    popoverBorder: string;
    divider: string;
    chevron: string;
  }
> = {
  neutral: {
    box: 'bg-slate-50 border-slate-200 text-slate-700',
    title: 'text-slate-700',
    button:
      'bg-white border-slate-300 text-slate-500 hover:text-emerald-700 hover:border-emerald-400',
    activeBtn: 'bg-emerald-600 border-emerald-600 text-white',
    popoverBorder: 'border-slate-200',
    divider: 'border-slate-200/90',
    chevron: 'text-slate-500',
  },
  amber: {
    box: 'bg-amber-50 border-amber-200 text-amber-900',
    title: 'text-amber-900',
    button: 'bg-white border-amber-300 text-amber-800 hover:bg-amber-100',
    activeBtn: 'bg-amber-600 border-amber-600 text-white',
    popoverBorder: 'border-amber-200',
    divider: 'border-amber-200/90',
    chevron: 'text-amber-700',
  },
  emerald: {
    box: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    title: 'text-emerald-900',
    button: 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-100',
    activeBtn: 'bg-emerald-600 border-emerald-600 text-white',
    popoverBorder: 'border-emerald-200',
    divider: 'border-emerald-200/90',
    chevron: 'text-emerald-700',
  },
  blue: {
    box: 'bg-blue-50 border-blue-200 text-blue-900',
    title: 'text-blue-900',
    button: 'bg-white border-blue-300 text-blue-700 hover:bg-blue-100',
    activeBtn: 'bg-blue-600 border-blue-600 text-white',
    popoverBorder: 'border-blue-200',
    divider: 'border-blue-200/90',
    chevron: 'text-blue-700',
  },
  indigo: {
    box: 'bg-indigo-50/70 border-indigo-200 text-indigo-950',
    title: 'text-indigo-950',
    button: 'bg-white border-indigo-300 text-indigo-700 hover:bg-indigo-100',
    activeBtn: 'bg-indigo-600 border-indigo-600 text-white',
    popoverBorder: 'border-indigo-200',
    divider: 'border-indigo-200/90',
    chevron: 'text-indigo-700',
  },
  teal: {
    box: 'bg-teal-50 border-teal-200 text-teal-900',
    title: 'text-teal-900',
    button: 'bg-white border-teal-300 text-teal-700 hover:bg-teal-100',
    activeBtn: 'bg-teal-600 border-teal-600 text-white',
    popoverBorder: 'border-teal-200',
    divider: 'border-teal-200/90',
    chevron: 'text-teal-700',
  },
  violet: {
    box: 'bg-violet-50 border-violet-200 text-violet-900',
    title: 'text-violet-900',
    button: 'bg-white border-violet-300 text-violet-700 hover:bg-violet-100',
    activeBtn: 'bg-violet-600 border-violet-600 text-white',
    popoverBorder: 'border-violet-200',
    divider: 'border-violet-200/90',
    chevron: 'text-violet-700',
  },
  red: {
    box: 'bg-red-50 border-red-200 text-red-900',
    title: 'text-red-900',
    button: 'bg-white border-red-300 text-red-700 hover:bg-red-100',
    activeBtn: 'bg-red-600 border-red-600 text-white',
    popoverBorder: 'border-red-200',
    divider: 'border-red-200/90',
    chevron: 'text-red-700',
  },
};

const CollapsibleInfo: React.FC<CollapsibleInfoProps> = ({
  title,
  badge,
  children,
  defaultExpanded = false,
  variant = 'banner',
  tone = 'neutral',
  displayMode = 'tooltip',
  className = '',
  contentClassName = '',
  actionSlot,
  align = 'left',
}) => {
  const [isOpen, setIsOpen] = useState(defaultExpanded);
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openAbove: boolean;
    arrowLeft: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const tooltipId = useId();
  const { t } = useTranslation();
  const palette = TONE_CLASSES[tone];
  const isAccordion = displayMode === 'accordion';

  const isRichVariant = variant === 'banner' || variant === 'card' || variant === 'subtle';

  const clearCloseTimer = () => {
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const openTooltip = () => {
    clearCloseTimer();
    setIsOpen(true);
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimeoutRef.current = window.setTimeout(() => {
      setIsOpen(false);
    }, 120);
  };

  useEffect(() => {
    return () => clearCloseTimer();
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const rawRect = triggerEl.getBoundingClientRect();
    const virtualShell = triggerEl.closest('.agro-virtual-landscape') as HTMLElement | null;

    let rectLeft = rawRect.left;
    let rectRight = rawRect.right;
    let rectTop = rawRect.top;
    let rectBottom = rawRect.bottom;
    let rectWidth = rawRect.width;
    let viewportW = window.innerWidth;
    let viewportH = window.innerHeight;

    if (virtualShell) {
      const screenW = window.innerWidth;
      rectLeft = rawRect.top;
      rectRight = rawRect.bottom;
      rectTop = screenW - rawRect.right;
      rectBottom = screenW - rawRect.left;
      rectWidth = rawRect.height;
      viewportW = virtualShell.clientWidth || window.innerHeight;
      viewportH = virtualShell.clientHeight || window.innerWidth;
    }

    const margin = 12;
    const gap = 10;

    const desiredWidth = isRichVariant
      ? Math.min(448, viewportW - margin * 2)
      : Math.min(288, viewportW - margin * 2);
    const measuredHeight = popoverRef.current?.offsetHeight;
    const popoverHeight = measuredHeight && measuredHeight > 0 ? measuredHeight : 88;

    const spaceBelow = viewportH - rectBottom - margin - gap;
    const spaceAbove = rectTop - margin - gap;
    const openAbove = spaceBelow < Math.min(popoverHeight, 180) && spaceAbove > spaceBelow;

    const maxHeight = Math.max(110, Math.min(400, openAbove ? spaceAbove : spaceBelow));
    const effectiveHeight = Math.min(popoverHeight, maxHeight);

    const top = openAbove
      ? Math.max(margin, rectTop - gap - effectiveHeight)
      : Math.min(viewportH - margin - effectiveHeight, rectBottom + gap);

    const triggerCenterX = rectLeft + rectWidth / 2;
    let left: number;
    if (align === 'center') {
      left = triggerCenterX - desiredWidth / 2;
    } else if (rectLeft > viewportW * 0.55) {
      left = rectRight - desiredWidth;
    } else {
      left = triggerCenterX - 24;
    }
    left = Math.max(margin, Math.min(viewportW - margin - desiredWidth, left));

    const arrowLeft = Math.max(12, Math.min(desiredWidth - 22, triggerCenterX - left - 5));

    setPopoverCoords({ top, left, width: desiredWidth, maxHeight, openAbove, arrowLeft });
  }, [align, isRichVariant]);

  useLayoutEffect(() => {
    if (isAccordion || !isOpen) {
      setPopoverCoords(null);
      return;
    }
    updatePosition();
    const frameId = window.requestAnimationFrame(updatePosition);
    const settleTimerId = window.setTimeout(updatePosition, 210);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(settleTimerId);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isAccordion, isOpen, updatePosition]);

  useEffect(() => {
    if (isAccordion || !isOpen) return;
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAccordion, isOpen]);

  const handleToggleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    clearCloseTimer();
    setIsOpen((prev) => !prev);
  };

  const renderTooltipTrigger = () => {
    const isDarkVariant = variant === 'dark';
    return (
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggleClick}
        onMouseEnter={openTooltip}
        onMouseLeave={scheduleClose}
        onFocus={openTooltip}
        onBlur={(e) => {
          const related = e.relatedTarget as Node | null;
          if (!related || !popoverRef.current?.contains(related)) {
            scheduleClose();
          }
        }}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={t('hintLabel')}
        className={`inline-flex items-center justify-center w-5 h-5 rounded-full border text-[11px] font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
          isDarkVariant
            ? isOpen
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
            : isOpen
            ? palette.activeBtn
            : palette.button
        }`}
      >
        ?
      </button>
    );
  };

  const portalTarget =
    typeof document !== 'undefined'
      ? document.getElementById('agro-portal-root') || document.body
      : null;

  const tooltipPopover =
    isOpen && portalTarget
      ? createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            onMouseEnter={openTooltip}
            onMouseLeave={scheduleClose}
            onClick={(e) => e.stopPropagation()}
            style={
              popoverCoords
                ? {
                    position: 'fixed',
                    top: `${popoverCoords.top}px`,
                    left: `${popoverCoords.left}px`,
                    width: `${popoverCoords.width}px`,
                    zIndex: 9999,
                  }
                : {
                    position: 'fixed',
                    top: '-9999px',
                    left: '-9999px',
                    width: isRichVariant ? '28rem' : '18rem',
                    zIndex: 9999,
                  }
            }
            className={`rounded-xl shadow-xl text-xs leading-relaxed text-left ${
              isRichVariant
                ? `bg-white text-slate-700 border ${palette.popoverBorder} ring-1 ring-slate-900/5`
                : 'bg-slate-900 text-slate-50 border border-slate-700/80 agro-tooltip-dark'
            }`}
          >
            {popoverCoords && (
              <span
                aria-hidden="true"
                style={{ left: `${popoverCoords.arrowLeft}px` }}
                className={`absolute w-2.5 h-2.5 rotate-45 pointer-events-none ${
                  popoverCoords.openAbove
                    ? '-bottom-[6px] border-r border-b'
                    : '-top-[6px] border-l border-t'
                } ${
                  isRichVariant
                    ? `bg-white ${palette.popoverBorder}`
                    : 'bg-slate-900 border-slate-700/80'
                }`}
              />
            )}
            <div
              style={popoverCoords ? { maxHeight: `${popoverCoords.maxHeight}px` } : undefined}
              className={`relative overflow-y-auto ${
                isRichVariant ? 'p-3.5' : 'px-3 py-2.5'
              } ${contentClassName}`}
            >
              {children}
            </div>
          </div>,
          portalTarget
        )
      : null;

  if (variant === 'inline') {
    return (
      <div className={`inline-block ${align === 'center' ? 'text-center' : 'text-left'} ${className}`}>
        <div
          className={`inline-flex flex-wrap items-center gap-1.5 ${
            align === 'center' ? 'justify-center' : 'justify-start'
          }`}
        >
          {title && <span className={`text-xs font-semibold ${palette.title}`}>{title}</span>}
          {badge}
          {renderTooltipTrigger()}
          {actionSlot}
        </div>
        {tooltipPopover}
      </div>
    );
  }

  if (variant === 'dark') {
    return (
      <div className={`inline-block ${className}`}>
        <div className="inline-flex flex-wrap items-center gap-2">
          {title && <span className="text-xs font-medium text-slate-300">{title}</span>}
          {badge}
          {renderTooltipTrigger()}
        </div>
        {tooltipPopover}
      </div>
    );
  }

  const containerPadding =
    variant === 'subtle'
      ? 'px-3 py-2 rounded-lg border'
      : variant === 'card'
      ? 'p-4 rounded-xl border shadow-sm'
      : 'px-3.5 py-2.5 rounded-lg border';

  if (isAccordion) {
    return (
      <div className={`${containerPadding} ${palette.box} ${className}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleToggleClick}
            aria-expanded={isOpen}
            aria-controls={tooltipId}
            className="flex-1 min-w-0 flex items-center gap-2 text-left rounded-md py-0.5 -ml-1 pl-1 pr-2 hover:bg-black/[0.03] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={`w-4 h-4 shrink-0 transition-transform duration-200 ${palette.chevron} ${
                isOpen ? 'rotate-180' : ''
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
            <span className={`text-xs sm:text-sm font-semibold ${palette.title}`}>
              {title || t('additionalInfoLabel')}
            </span>
            {badge}
            <span className="hidden sm:inline text-[11px] font-medium opacity-70 ml-1 whitespace-nowrap">
              {isOpen ? t('collapseAction') : t('expandAction')}
            </span>
          </button>
          {actionSlot && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">{actionSlot}</div>
          )}
        </div>

        {isOpen && (
          <div
            id={tooltipId}
            role="region"
            className={`mt-2.5 pt-3 border-t ${palette.divider}`}
          >
            <div
              className={`rounded-lg bg-white/90 border ${palette.popoverBorder} p-3.5 text-xs sm:text-sm leading-relaxed text-slate-700 ${contentClassName}`}
            >
              {children}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`${containerPadding} ${palette.box} ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className={`text-xs sm:text-sm font-semibold ${palette.title}`}>
            {title || t('additionalInfoLabel')}
          </span>
          {badge}
          {renderTooltipTrigger()}
        </div>
        {actionSlot && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{actionSlot}</div>
        )}
      </div>
      {tooltipPopover}
    </div>
  );
};

export default CollapsibleInfo;
