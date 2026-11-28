import React, { useState } from 'react';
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

interface CollapsibleInfoProps {
  title?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
  defaultExpanded?: boolean;
  variant?: CollapsibleVariant;
  tone?: CollapsibleTone;
  className?: string;
  contentClassName?: string;
  actionSlot?: React.ReactNode;
  align?: 'left' | 'center';
}

const TONE_CLASSES: Record<CollapsibleTone, { box: string; title: string; button: string }> = {
  neutral: {
    box: 'bg-slate-50 border-slate-200 text-slate-700',
    title: 'text-slate-700',
    button: 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100',
  },
  amber: {
    box: 'bg-amber-50 border-amber-200 text-amber-900',
    title: 'text-amber-900',
    button: 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100',
  },
  emerald: {
    box: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    title: 'text-emerald-900',
    button: 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100',
  },
  blue: {
    box: 'bg-blue-50 border-blue-200 text-blue-900',
    title: 'text-blue-900',
    button: 'bg-white border-blue-300 text-blue-800 hover:bg-blue-100',
  },
  indigo: {
    box: 'bg-indigo-50/70 border-indigo-200 text-indigo-950',
    title: 'text-indigo-950',
    button: 'bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-100',
  },
  teal: {
    box: 'bg-teal-50 border-teal-200 text-teal-900',
    title: 'text-teal-900',
    button: 'bg-white border-teal-300 text-teal-800 hover:bg-teal-100',
  },
  violet: {
    box: 'bg-violet-50 border-violet-200 text-violet-900',
    title: 'text-violet-900',
    button: 'bg-white border-violet-300 text-violet-800 hover:bg-violet-100',
  },
  red: {
    box: 'bg-red-50 border-red-200 text-red-900',
    title: 'text-red-900',
    button: 'bg-white border-red-300 text-red-800 hover:bg-red-100',
  },
};

const CollapsibleInfo: React.FC<CollapsibleInfoProps> = ({
  title,
  badge,
  children,
  defaultExpanded = false,
  variant = 'banner',
  tone = 'neutral',
  className = '',
  contentClassName = '',
  actionSlot,
  align = 'left',
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { t } = useTranslation();
  const palette = TONE_CLASSES[tone];

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  };

  if (variant === 'inline') {
    return (
      <div className={`${align === 'center' ? 'text-center' : 'text-left'} ${className}`}>
        <div
          className={`flex flex-wrap items-center gap-2 ${
            align === 'center' ? 'justify-center' : 'justify-start'
          }`}
        >
          {title && <span className={`text-xs font-semibold ${palette.title}`}>{title}</span>}
          {badge}
          <button
            type="button"
            onClick={handleToggle}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${palette.button}`}
          >
            <span>{expanded ? t('collapseAction') : t('expandAction')}</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                expanded ? 'rotate-180' : ''
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {actionSlot}
        </div>
        {expanded && (
          <div className={`mt-2 text-xs leading-relaxed ${contentClassName}`}>{children}</div>
        )}
      </div>
    );
  }

  if (variant === 'dark') {
    return (
      <div className={className}>
        <div className="flex flex-wrap items-center gap-2">
          {title && <span className="text-xs font-medium text-slate-300">{title}</span>}
          {badge}
          <button
            type="button"
            onClick={handleToggle}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span>{expanded ? t('collapseAction') : t('expandAction')}</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                expanded ? 'rotate-180' : ''
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
        {expanded && (
          <div className={`mt-2 text-xs text-slate-300 leading-relaxed ${contentClassName}`}>
            {children}
          </div>
        )}
      </div>
    );
  }

  const containerPadding =
    variant === 'subtle'
      ? 'px-3 py-2 rounded-lg border'
      : variant === 'card'
      ? 'p-4 rounded-xl border shadow-sm'
      : 'px-3.5 py-2.5 rounded-lg border';

  return (
    <div className={`${containerPadding} ${palette.box} ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className={`text-xs sm:text-sm font-semibold ${palette.title}`}>
            {title || t('additionalInfoLabel')}
          </span>
          {badge}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actionSlot}
          <button
            type="button"
            onClick={handleToggle}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${palette.button}`}
          >
            <span>{expanded ? t('collapseAction') : t('expandAction')}</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                expanded ? 'rotate-180' : ''
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>
      {expanded && (
        <div className={`mt-2.5 pt-2.5 border-t border-black/10 text-xs leading-relaxed ${contentClassName}`}>
          {children}
        </div>
      )}
    </div>
  );
};

export default CollapsibleInfo;
