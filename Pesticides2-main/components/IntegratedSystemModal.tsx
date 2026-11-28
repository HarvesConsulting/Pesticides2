
import React, { useState, useEffect } from 'react';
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
    optionalArea?: string
  ) => void;
  cropType?: CropType | null;
  plotType?: PlotType | null;
  initialArea?: string;
  freeStockItems?: ModalFreeStockItem[];
}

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
  const [prioritizeFreeStock, setPrioritizeFreeStock] = useState(true);
  const [optionalArea, setOptionalArea] = useState(initialArea);
  const { t } = useTranslation();

  useEffect(() => {
    if (isOpen) {
      setPeriod('90');
      setIsPreCare(false);
      setIsAdamaOnly(false);
      setPrioritizeFreeStock(true);
      setOptionalArea(initialArea);
    }
  }, [isOpen, initialArea]);

  if (!isOpen) return null;

  const areaUnit = plotType === 'home' ? 'соток' : 'га';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPeriod = parseInt(period, 10);
    if (!isNaN(numericPeriod) && numericPeriod > 20 && numericPeriod < 365) {
      onSubmit(numericPeriod, isPreCare, isAdamaOnly, prioritizeFreeStock, optionalArea.trim());
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div 
        className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 relative animate-fade-in-down max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button 
          onClick={onClose}
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-800 transition-colors"
          aria-label={t('close')}
        >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
        </button>
        <h2 id="modal-title" className="text-2xl font-bold text-green-700 mb-4">{t('integratedModalTitle')}</h2>
        <form onSubmit={handleSubmit}>
            <div className="mb-4">
                <label htmlFor="growing-period" className="block text-gray-700 font-semibold mb-2">
                    {t('integratedModalLabel')}
                </label>
                <input
                    id="growing-period"
                    type="number"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500"
                    min="21"
                    max="364"
                    required
                />
            </div>

            <div className="mb-4">
                <label htmlFor="modal-optional-area" className="block text-gray-700 font-semibold mb-1.5 text-sm">
                    {t('freeStockOptionalAreaLabel', { unit: areaUnit })}
                </label>
                <input
                    id="modal-optional-area"
                    type="number"
                    min="0"
                    step="any"
                    value={optionalArea}
                    onChange={(e) => setOptionalArea(e.target.value)}
                    placeholder={t('freeStockOptionalAreaPlaceholder')}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 text-sm tabular-nums"
                />
            </div>

            <div className="mb-3 p-3 bg-teal-50 rounded-lg border border-teal-200">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center">
                        <input
                            id="free-stock-checkbox"
                            type="checkbox"
                            checked={prioritizeFreeStock}
                            onChange={(e) => setPrioritizeFreeStock(e.target.checked)}
                            className="h-5 w-5 text-teal-600 focus:ring-teal-500 border-gray-300 rounded"
                        />
                        <label htmlFor="free-stock-checkbox" className="ml-2 block text-gray-900 font-semibold select-none cursor-pointer text-sm">
                            {t('freeStockPriorityTitle')}
                        </label>
                    </div>
                    {freeStockItems.length > 0 && (
                      <span className="text-xs font-bold text-teal-800 tabular-nums shrink-0">
                        ({freeStockItems.length})
                      </span>
                    )}
                </div>
            </div>

            <div className="mb-3 p-3 bg-green-50 rounded-lg border border-green-100">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center">
                        <input
                            id="precare-checkbox"
                            type="checkbox"
                            checked={isPreCare}
                            onChange={(e) => setIsPreCare(e.target.checked)}
                            className="h-5 w-5 text-green-600 focus:ring-green-500 border-gray-300 rounded"
                        />
                        <label htmlFor="precare-checkbox" className="ml-2 block text-gray-900 font-semibold select-none cursor-pointer">
                            {t('preCareTitle')}
                        </label>
                    </div>
                    <span className="inline-flex items-center text-green-700 text-xs font-medium shrink-0">
                        <LeafIcon className="h-4 w-4 mr-1" />
                        Bee-safe
                    </span>
                </div>
            </div>

            <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
                <div className="flex items-center">
                    <input
                        id="adama-checkbox"
                        type="checkbox"
                        checked={isAdamaOnly}
                        onChange={(e) => setIsAdamaOnly(e.target.checked)}
                        className="h-5 w-5 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    />
                    <label htmlFor="adama-checkbox" className="ml-2 block text-gray-900 font-semibold select-none cursor-pointer">
                        {t('adamaOnlyTitle')}
                    </label>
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
              </div>
            </CollapsibleInfo>

            <div className="mt-6 flex justify-end">
                <button 
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-gray-200 text-gray-700 font-semibold rounded-lg hover:bg-gray-300 transition-colors mr-3"
                >
                    {t('cancel')}
                </button>
                <button 
                    type="submit"
                    className="px-4 py-2 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors"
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
