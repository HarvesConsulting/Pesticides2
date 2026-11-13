import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ResistanceClassMeta } from '../data/resistanceClasses';
import { useTranslation } from '../contexts/LanguageContext';

interface ResistanceClassBadgeProps {
  system: 'FRAC' | 'IRAC';
  codes: ResistanceClassMeta[];
  label: string;
  className?: string;
  stopPropagation?: boolean;
}

export const ResistanceClassBadge: React.FC<ResistanceClassBadgeProps> = ({
  system,
  codes,
  label,
  className,
  stopPropagation = false,
}) => {
  const { language } = useTranslation();
  const isUkrainian = language === 'uk';
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; placement: 'bottom' | 'top' }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });

  const triggerRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = Math.min(340, window.innerWidth - 24);
    const estimatedHeight = 140 + codes.length * 76;

    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'bottom' | 'top' =
      spaceBelow >= estimatedHeight || spaceBelow >= rect.top ? 'bottom' : 'top';

    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 12) {
      left = window.innerWidth - popoverWidth - 12;
    }
    if (left < 12) {
      left = 12;
    }

    const top = placement === 'bottom' ? rect.bottom + 6 : Math.max(12, rect.top - 6);
    setPosition({ top, left, placement });
  }, [codes.length]);

  const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (stopPropagation) {
      e.stopPropagation();
    }
    e.preventDefault();
    if (!isOpen) {
      updatePosition();
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = () => {
      setIsOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen]);

  if (codes.length === 0) return null;

  const isFrac = system === 'FRAC';
  const defaultClasses = isFrac
    ? 'px-1.5 py-0.5 text-[10px] font-bold rounded border bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
    : 'px-1.5 py-0.5 text-[10px] font-bold rounded border bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100';

  const getRiskBadge = (risk: ResistanceClassMeta['risk']) => {
    if (risk === 'high') {
      return {
        text: isUkrainian ? 'Високий ризик' : 'High risk',
        cls: 'bg-red-100 text-red-800 border-red-200',
      };
    }
    if (risk === 'medium') {
      return {
        text: isUkrainian ? 'Середній ризик' : 'Medium risk',
        cls: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    }
    return {
      text: isUkrainian ? 'Низький ризик' : 'Low risk',
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    };
  };

  const getRotationHint = (meta: ResistanceClassMeta) => {
    if (meta.isMultiSite) {
      return isUkrainian
        ? 'Багатосайтова дія — мінімальний ризик резистентності; добрий контактний партнер для односайтових фунгіцидів.'
        : 'Multi-site mode of action — low resistance risk; effective mix partner for single-site fungicides.';
    }
    if (meta.strictAlternation === false) {
      return isUkrainian
        ? 'Низький ризик резистентності — перехресна резистентність нехарактерна.'
        : 'Low resistance risk — cross-resistance is uncommon.';
    }
    return isUkrainian
      ? `Односайтова дія — чергуйте з препаратами інших кодів ${system} у послідовних обробках.`
      : `Single-site mode of action — rotate with other ${system} codes in consecutive sprays.`;
  };

  return (
    <>
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        onClick={handleToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleToggle(e);
          }
        }}
        aria-expanded={isOpen}
        aria-label={`${label} — ${isUkrainian ? 'натисніть для опису класу' : 'click for class description'}`}
        title={isUkrainian ? 'Натисніть для детального опису класу' : 'Click for class details'}
        className={`${className || defaultClasses} cursor-pointer inline-flex items-center gap-1 select-none transition-all focus:outline-none focus:ring-2 ${
          isFrac ? 'focus:ring-indigo-400' : 'focus:ring-rose-400'
        } ${isOpen ? (isFrac ? 'ring-2 ring-indigo-400' : 'ring-2 ring-rose-400') : ''}`}
      >
        <span>{label}</span>
        <span className="opacity-65 text-[9px] leading-none" aria-hidden="true">ⓘ</span>
      </span>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={label}
            onClick={(e) => {
              if (stopPropagation) e.stopPropagation();
            }}
            style={{
              position: 'fixed',
              top: `${position.top}px`,
              left: `${position.left}px`,
              transform: position.placement === 'top' ? 'translateY(-100%)' : undefined,
              width: 'min(340px, calc(100vw - 24px))',
              zIndex: 9999,
            }}
            className="bg-white rounded-xl shadow-2xl border border-gray-200 p-3.5 text-left text-xs text-gray-800"
          >
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-gray-100">
              <div className="flex items-center gap-1.5 font-bold text-gray-900 text-xs">
                <span
                  className={`px-1.5 py-0.5 rounded ${
                    isFrac ? 'bg-indigo-100 text-indigo-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {system}
                </span>
                <span>
                  {isUkrainian ? 'Опис класу резистентності' : 'Resistance Class Info'}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  if (stopPropagation) e.stopPropagation();
                  setIsOpen(false);
                }}
                className="text-gray-400 hover:text-gray-700 p-0.5 rounded leading-none text-sm font-bold"
                aria-label={isUkrainian ? 'Закрити' : 'Close'}
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5">
              {codes.map((meta, idx) => {
                const risk = getRiskBadge(meta.risk);
                return (
                  <div
                    key={meta.code}
                    className={idx > 0 ? 'pt-2.5 border-t border-gray-100' : ''}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                      <span
                        className={`font-bold text-xs ${
                          isFrac ? 'text-indigo-800' : 'text-rose-800'
                        }`}
                      >
                        {system} {meta.code}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${risk.cls}`}
                      >
                        {risk.text}
                      </span>
                    </div>
                    <p className="font-semibold text-gray-900 leading-snug">
                      {isUkrainian ? meta.groupNameUK : meta.groupNameEN}
                    </p>
                    {isUkrainian && meta.groupNameEN && (
                      <p className="text-[11px] text-gray-500 mt-0.5">{meta.groupNameEN}</p>
                    )}
                    <p className="text-[11px] text-gray-600 mt-1.5 leading-relaxed">
                      {getRotationHint(meta)}
                    </p>
                    {meta.noteUK && isUkrainian && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1.5 leading-snug">
                        {meta.noteUK}
                      </p>
                    )}
                    {meta.maxPerSeason && (
                      <p className="text-[11px] font-semibold text-red-700 mt-1">
                        {isUkrainian
                          ? `Ліміт: максимум ${meta.maxPerSeason}× за сезон.`
                          : `Limit: maximum ${meta.maxPerSeason}× per season.`}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default ResistanceClassBadge;
