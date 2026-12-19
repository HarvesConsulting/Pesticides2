import React, { useState, useEffect, useRef } from 'react';
import { CropType, PlotType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { LeafIcon } from './icons';
import CollapsibleInfo from './CollapsibleInfo';

export interface ModalFreeStockItem {
  productName: string;
  formattedQty: string;
}

interface IntegratedSystemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    period: number,
    isPreCare: boolean,
    isAdamaOnly: boolean,
    prioritizeFreeStock: boolean,
    optionalArea?: string,
    isUaLawOnly?: boolean,
    isEuLawOnly?: boolean
  ) => void;
  cropType?: CropType | null;
  plotType?: PlotType | null;
  initialArea?: string;
  freeStockItems?: ModalFreeStockItem[];
}

type TooltipId = 'period' | 'area' | 'freeStock' | 'preCare' | 'adama' | 'uaLaw' | 'euLaw';

interface SettingTooltipProps {
  id: TooltipId;
  activeTooltip: TooltipId | null;
  setActiveTooltip: React.Dispatch<React.SetStateAction<TooltipId | null>>;
  ariaLabel: string;
  content: React.ReactNode;
  placement?: 'top' | 'bottom';
  align?: 'left' | 'right';
}

const SettingTooltip: React.FC<SettingTooltipProps> = ({
  id,
  activeTooltip,
  setActiveTooltip,
  ariaLabel,
  content,
  placement = 'bottom',
  align = 'left',
}) => {
  const isOpen = activeTooltip === id;

  const positionClass =
    placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';
  const alignClass =
    align === 'right' ? 'right-0' : 'left-0 sm:left-1/2 sm:-translate-x-1/2';

  return (
    <div
      className="relative inline-flex items-center shrink-0"
      onMouseEnter={() => setActiveTooltip(id)}
      onMouseLeave={() => setActiveTooltip((prev) => (prev === id ? null : prev))}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? `setting-tooltip-${id}` : undefined}
        onFocus={() => setActiveTooltip(id)}
        onBlur={(e) => {
          const related = e.relatedTarget as Node | null;
          if (!related || !e.currentTarget.parentElement?.contains(related)) {
            setActiveTooltip((prev) => (prev === id ? null : prev));
          }
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setActiveTooltip((prev) => (prev === id ? null : id));
        }}
        className={`inline-flex items-center justify-center w-5 h-5 rounded-full border text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
          isOpen
            ? 'bg-emerald-600 text-white border-emerald-600'
            : 'bg-white text-slate-500 border-slate-300 hover:text-emerald-700 hover:border-emerald-400'
        }`}
      >
        ?
      </button>

      {isOpen && (
        <div
          id={`setting-tooltip-${id}`}
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${positionClass} ${alignClass} w-64 sm:w-72 rounded-xl bg-slate-900 text-slate-50 text-xs leading-relaxed p-3 shadow-xl border border-slate-700/80 z-40 pointer-events-auto`}
        >
          {content}
        </div>
      )}
    </div>
  );
};

const IntegratedSystemModal: React.FC<IntegratedSystemModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  cropType = null,
  plotType = null,
  initialArea = '',
  freeStockItems = [],
}) => {
  const [period, setPeriod] = useState<string>('90');
  const [isPreCare, setIsPreCare] = useState(false);
  const [isAdamaOnly, setIsAdamaOnly] = useState(false);
  const [isUaLawOnly, setIsUaLawOnly] = useState(false);
  const [isEuLawOnly, setIsEuLawOnly] = useState(false);
  const [prioritizeFreeStock, setPrioritizeFreeStock] = useState(true);
  const [optionalArea, setOptionalArea] = useState(initialArea);
  const [activeTooltip, setActiveTooltip] = useState<TooltipId | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const { t } = useTranslation();

  useEffect(() => {
    if (isOpen) {
      setPeriod('90');
      setIsPreCare(false);
      setIsAdamaOnly(false);
      setIsUaLawOnly(false);
      setIsEuLawOnly(false);
      setPrioritizeFreeStock(true);
      setOptionalArea(initialArea);
      setActiveTooltip(null);
    }
  }, [isOpen, initialArea]);

  useEffect(() => {
    if (!isOpen || !activeTooltip) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveTooltip(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeTooltip]);

  if (!isOpen) return null;

  const areaUnit = plotType === 'home' ? 'соток' : 'га';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPeriod = parseInt(period, 10);
    if (!isNaN(numericPeriod) && numericPeriod > 20 && numericPeriod < 365) {
      onSubmit(
        numericPeriod,
        isPreCare,
        isAdamaOnly,
        prioritizeFreeStock,
        optionalArea.trim(),
        isUaLawOnly,
        isEuLawOnly
      );
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        ref={modalCardRef}
        data-tour="integrated-modal-panel"
        className="agro-modal-panel bg-white rounded-xl shadow-xl w-full max-w-md p-5 sm:p-6 relative animate-fade-in-down max-h-[92dvh] overflow-y-auto"
        onClick={(e) => {
          e.stopPropagation();
          if (activeTooltip) setActiveTooltip(null);
        }}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
          aria-label={t('close')}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <h2 id="modal-title" className="text-xl sm:text-2xl font-bold text-emerald-700 pr-8 mb-4">
          {t('integratedModalTitle')}
        </h2>

        <form onSubmit={handleSubmit}>
          <div className="mb-3.5">
            <div className="flex items-center gap-1.5 mb-1.5">
              <label htmlFor="growing-period" className="text-slate-700 font-semibold text-sm">
                {t('integratedModalLabel')}
              </label>
              <SettingTooltip
                id="period"
                activeTooltip={activeTooltip}
                setActiveTooltip={setActiveTooltip}
                ariaLabel={t('settingHintLabel', { setting: t('integratedModalLabel') })}
                placement="bottom"
                align="left"
                content={<span>{t('integratedModalPeriodTooltip')}</span>}
              />
            </div>
            <input
              id="growing-period"
              type="number"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm tabular-nums"
              min="21"
              max="364"
              required
            />
          </div>

          <div className="mb-3.5">
            <div className="flex items-center gap-1.5 mb-1.5">
              <label htmlFor="modal-optional-area" className="text-slate-700 font-semibold text-sm">
                {t('freeStockOptionalAreaLabel', { unit: areaUnit })}
              </label>
              <SettingTooltip
                id="area"
                activeTooltip={activeTooltip}
                setActiveTooltip={setActiveTooltip}
                ariaLabel={t('settingHintLabel', {
                  setting: t('freeStockOptionalAreaLabel', { unit: areaUnit }),
                })}
                placement="bottom"
                align="left"
                content={<span>{t('freeStockOptionalAreaHint')}</span>}
              />
            </div>
            <input
              id="modal-optional-area"
              type="number"
              min="0"
              step="any"
              value={optionalArea}
              onChange={(e) => setOptionalArea(e.target.value)}
              placeholder={t('freeStockOptionalAreaPlaceholder')}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm tabular-nums"
            />
          </div>

          <div className="mb-2.5 p-3 bg-teal-50 rounded-lg border border-teal-200">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <input
                  id="free-stock-checkbox"
                  type="checkbox"
                  checked={prioritizeFreeStock}
                  onChange={(e) => setPrioritizeFreeStock(e.target.checked)}
                  className="h-4.5 w-4.5 text-teal-600 focus:ring-teal-500 border-slate-300 rounded shrink-0"
                />
                <label
                  htmlFor="free-stock-checkbox"
                  className="text-slate-900 font-semibold select-none cursor-pointer text-sm leading-snug"
                >
                  {t('freeStockPriorityTitle')}
                </label>
                <SettingTooltip
                  id="freeStock"
                  activeTooltip={activeTooltip}
                  setActiveTooltip={setActiveTooltip}
                  ariaLabel={t('settingHintLabel', { setting: t('freeStockPriorityTitle') })}
                  placement="bottom"
                  align="right"
                  content={
                    <div className="space-y-1.5">
                      <p>{t('freeStockPriorityDesc')}</p>
                      {freeStockItems.length > 0 ? (
                        <p className="text-teal-300 font-medium">
                          {t('freeStockAvailableForCropLabel', {
                            crop: cropType ? t(cropType) : '',
                            count: freeStockItems.length,
                          })}{' '}
                          {freeStockItems
                            .slice(0, 4)
                            .map((i) => `${i.productName} (${i.formattedQty})`)
                            .join(', ')}
                          {freeStockItems.length > 4 ? ` +${freeStockItems.length - 4}` : ''}
                        </p>
                      ) : (
                        <p className="text-slate-300">{t('freeStockNoneForCropHint')}</p>
                      )}
                    </div>
                  }
                />
              </div>
              {freeStockItems.length > 0 && (
                <span className="text-xs font-bold text-teal-800 tabular-nums shrink-0">
                  ({freeStockItems.length})
                </span>
              )}
            </div>
          </div>

          <div className="mb-2.5 p-3 bg-green-50 rounded-lg border border-green-100">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <input
                  id="precare-checkbox"
                  type="checkbox"
                  checked={isPreCare}
                  onChange={(e) => setIsPreCare(e.target.checked)}
                  className="h-4.5 w-4.5 text-green-600 focus:ring-green-500 border-slate-300 rounded shrink-0"
                />
                <label
                  htmlFor="precare-checkbox"
                  className="text-slate-900 font-semibold select-none cursor-pointer text-sm leading-snug"
                >
                  {t('preCareTitle')}
                </label>
                <SettingTooltip
                  id="preCare"
                  activeTooltip={activeTooltip}
                  setActiveTooltip={setActiveTooltip}
                  ariaLabel={t('settingHintLabel', { setting: t('preCareTitle') })}
                  placement="top"
                  align="left"
                  content={
                    <div className="space-y-1">
                      <p className="font-semibold text-emerald-300">{t('preCareDescription')}</p>
                      <p>{t('preCareTooltip')}</p>
                    </div>
                  }
                />
              </div>
              <span className="inline-flex items-center text-green-700 text-xs font-medium shrink-0">
                <LeafIcon className="h-4 w-4 mr-1" />
                Bee-safe
              </span>
            </div>
          </div>

          <div className="mb-2.5 p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="flex items-center gap-2">
              <input
                id="adama-checkbox"
                type="checkbox"
                checked={isAdamaOnly}
                onChange={(e) => setIsAdamaOnly(e.target.checked)}
                className="h-4.5 w-4.5 text-blue-600 focus:ring-blue-500 border-slate-300 rounded shrink-0"
              />
              <label
                htmlFor="adama-checkbox"
                className="text-slate-900 font-semibold select-none cursor-pointer text-sm leading-snug"
              >
                {t('adamaOnlyTitle')}
              </label>
              <SettingTooltip
                id="adama"
                activeTooltip={activeTooltip}
                setActiveTooltip={setActiveTooltip}
                ariaLabel={t('settingHintLabel', { setting: t('adamaOnlyTitle') })}
                placement="top"
                align="left"
                content={
                  <div className="space-y-1">
                    <p className="font-semibold text-sky-300">{t('adamaOnlyDescription')}</p>
                    <p>{t('adamaOnlyTooltip')}</p>
                  </div>
                }
              />
            </div>
          </div>

          <div className="mb-2.5 p-3 bg-amber-50 rounded-lg border border-amber-200">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <input
                  id="ua-law-checkbox"
                  type="checkbox"
                  checked={isUaLawOnly}
                  onChange={(e) => setIsUaLawOnly(e.target.checked)}
                  className="h-4.5 w-4.5 text-amber-600 focus:ring-amber-500 border-slate-300 rounded shrink-0"
                />
                <label
                  htmlFor="ua-law-checkbox"
                  className="text-slate-900 font-semibold select-none cursor-pointer text-sm leading-snug"
                >
                  {t('uaLawOnlyTitle')}
                </label>
                <SettingTooltip
                  id="uaLaw"
                  activeTooltip={activeTooltip}
                  setActiveTooltip={setActiveTooltip}
                  ariaLabel={t('settingHintLabel', { setting: t('uaLawOnlyTitle') })}
                  placement="top"
                  align="left"
                  content={
                    <div className="space-y-1">
                      <p className="font-semibold text-amber-300">{t('uaLawOnlyDescription')}</p>
                      <p>{t('uaLawOnlyTooltip')}</p>
                    </div>
                  }
                />
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-3.5 w-3.5 text-blue-600 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
                UA
              </span>
            </div>
          </div>

          <div className="mb-3.5 p-3 bg-indigo-50 rounded-lg border border-indigo-200">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <input
                  id="eu-law-checkbox"
                  type="checkbox"
                  checked={isEuLawOnly}
                  onChange={(e) => setIsEuLawOnly(e.target.checked)}
                  className="h-4.5 w-4.5 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded shrink-0"
                />
                <label
                  htmlFor="eu-law-checkbox"
                  className="text-slate-900 font-semibold select-none cursor-pointer text-sm leading-snug"
                >
                  {t('euLawOnlyTitle')}
                </label>
                <SettingTooltip
                  id="euLaw"
                  activeTooltip={activeTooltip}
                  setActiveTooltip={setActiveTooltip}
                  ariaLabel={t('settingHintLabel', { setting: t('euLawOnlyTitle') })}
                  placement="top"
                  align="left"
                  content={
                    <div className="space-y-1">
                      <p className="font-semibold text-indigo-300">{t('euLawOnlyDescription')}</p>
                      <p>{t('euLawOnlyTooltip')}</p>
                    </div>
                  }
                />
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-900 whitespace-nowrap shrink-0">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-3.5 w-3.5 text-indigo-600 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7.5l1.1 2.3 2.5.4-1.8 1.8.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.8 2.5-.4L12 7.5z" />
                </svg>
                EU
              </span>
            </div>
          </div>

          <CollapsibleInfo
            variant="subtle"
            tone="neutral"
            title={t('expandNoteAndInfo')}
            className="mb-4"
          >
            <div className="space-y-2.5 text-xs text-slate-600">
              <p>{t('integratedModalDesc')}</p>
              <p>{t('freeStockOptionalAreaHint')}</p>
              <div className="pt-1 border-t border-slate-200">
                <p className="font-semibold text-teal-900">{t('freeStockPriorityTitle')}:</p>
                <p className="mt-0.5">{t('freeStockPriorityDesc')}</p>
                {freeStockItems.length > 0 ? (
                  <div className="mt-1.5">
                    <div className="font-semibold text-teal-800 mb-1">
                      {t('freeStockAvailableForCropLabel', {
                        crop: cropType ? t(cropType) : '',
                        count: freeStockItems.length,
                      })}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {freeStockItems.slice(0, 6).map((item) => (
                        <span
                          key={item.productName}
                          className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-teal-200 text-[11px] font-semibold text-teal-900 tabular-nums"
                        >
                          {item.productName}: {item.formattedQty}
                        </span>
                      ))}
                      {freeStockItems.length > 6 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-semibold text-teal-700">
                          +{freeStockItems.length - 6}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-slate-500">{t('freeStockNoneForCropHint')}</p>
                )}
              </div>
              <div className="pt-1 border-t border-slate-200">
                <p className="font-semibold text-green-800">{t('preCareTitle')}:</p>
                <p className="mt-0.5">{t('preCareDescription')}. {t('preCareTooltip')}</p>
              </div>
              <div className="pt-1 border-t border-slate-200">
                <p className="font-semibold text-blue-800">{t('adamaOnlyTitle')}:</p>
                <p className="mt-0.5">{t('adamaOnlyDescription')}. {t('adamaOnlyTooltip')}</p>
              </div>
              <div className="pt-1 border-t border-slate-200">
                <p className="font-semibold text-amber-800">{t('uaLawOnlyTitle')}:</p>
                <p className="mt-0.5">{t('uaLawOnlyDescription')}. {t('uaLawOnlyTooltip')}</p>
              </div>
              <div className="pt-1 border-t border-slate-200">
                <p className="font-semibold text-indigo-800">{t('euLawOnlyTitle')}:</p>
                <p className="mt-0.5">{t('euLawOnlyDescription')}. {t('euLawOnlyTooltip')}</p>
              </div>
            </div>
          </CollapsibleInfo>

          <div className="mt-5 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 bg-slate-100 text-slate-700 font-semibold text-sm rounded-lg hover:bg-slate-200 transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-5 py-2 bg-emerald-600 text-white font-semibold text-sm rounded-lg hover:bg-emerald-700 transition-colors shadow-sm"
            >
              {t('calculateButton')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default IntegratedSystemModal;
