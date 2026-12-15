import React, { useEffect, useMemo, useState } from 'react';
import {
  AnalogCandidate,
  AnalogWebReference,
  CropData,
  CropType,
  CustomProductEntry,
  Product,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  analogToSaveCustomProductInput,
  buildProductFromAnalog,
  findLocalCatalogAnalogs,
  findProductAnalogsOnline,
  isProductInCropCatalog,
  isSafeHttpUrl,
  mergeLocalAndOnlineAnalogs,
} from '../services/analogService';
import { SaveCustomProductInput } from '../services/productDbService';
import CollapsibleInfo from './CollapsibleInfo';

type AnalogFilterTab = 'all' | 'exact' | 'with_price' | 'in_catalog';

interface AnalogFinderModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetProduct: Product | null;
  cropType: CropType;
  allAvailableProducts: Product[];
  effectiveCropData: Record<CropType, CropData>;
  customProducts?: CustomProductEntry[];
  catalogProductNames: string[];
  readOnly?: boolean;
  isPreCare?: boolean;
  canAddToMix?: boolean;
  onReplaceProduct?: (newProduct: Product, analog: AnalogCandidate) => void;
  onAddProductToMix?: (newProduct: Product, analog: AnalogCandidate) => void;
  onSaveCustomProduct?: (input: SaveCustomProductInput, existingId?: string) => Promise<void>;
}

const AnalogFinderModal: React.FC<AnalogFinderModalProps> = ({
  isOpen,
  onClose,
  targetProduct,
  cropType,
  allAvailableProducts,
  effectiveCropData,
  customProducts = [],
  catalogProductNames,
  readOnly = false,
  isPreCare = false,
  canAddToMix = true,
  onReplaceProduct,
  onAddProductToMix,
  onSaveCustomProduct,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [aiQuery, setAiQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [onlineAnalogs, setOnlineAnalogs] = useState<AnalogCandidate[]>([]);
  const [webReferences, setWebReferences] = useState<AnalogWebReference[]>([]);
  const [sourcesChecked, setSourcesChecked] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<AnalogFilterTab>('all');
  const [savingProductKeys, setSavingProductKeys] = useState<Record<string, boolean>>({});
  const [savedProductKeys, setSavedProductKeys] = useState<Record<string, boolean>>({});
  const [saveDbNotice, setSaveDbNotice] = useState<string | null>(null);

  const runSearch = async (overrideAi?: string) => {
    if (!targetProduct) return;
    const effectiveAi = (overrideAi ?? aiQuery).trim() || targetProduct.activeIngredient;
    setIsSearching(true);
    setSearchError(null);
    setSaveDbNotice(null);

    try {
      const result = await findProductAnalogsOnline({
        productName: targetProduct.productName,
        activeIngredient: effectiveAi,
        activeIngredientEN: targetProduct.activeIngredientEN,
        productType: targetProduct.type,
        cropType,
        catalogProductNames,
      });
      setOnlineAnalogs(result.analogs || []);
      setWebReferences((result.webReferences || []).filter((ref) => isSafeHttpUrl(ref.url)));
      setSourcesChecked(result.sourcesChecked || []);
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : isUk
            ? 'Помилка пошуку аналогів в інтернеті.'
            : 'Failed to search analogs online.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !targetProduct) return;
    const initialAi = targetProduct.activeIngredient || targetProduct.productName;
    setAiQuery(initialAi);
    setOnlineAnalogs([]);
    setWebReferences([]);
    setSourcesChecked([]);
    setSearchError(null);
    setActiveFilter('all');
    setSaveDbNotice(null);
    void runSearch(initialAi);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, targetProduct?.productName, cropType]);

  const localAnalogs = useMemo(() => {
    if (!targetProduct) return [];
    return findLocalCatalogAnalogs(
      targetProduct,
      aiQuery || targetProduct.activeIngredient,
      cropType,
      effectiveCropData
    );
  }, [targetProduct, aiQuery, cropType, effectiveCropData]);

  const combinedAnalogs = useMemo(() => {
    return mergeLocalAndOnlineAnalogs(onlineAnalogs, localAnalogs, cropType);
  }, [onlineAnalogs, localAnalogs, cropType]);

  const counts = useMemo(() => {
    return {
      all: combinedAnalogs.length,
      exact: combinedAnalogs.filter((a) => a.matchLevel === 'exact').length,
      withPrice: combinedAnalogs.filter((a) => Boolean(a.priceHint)).length,
      inCatalog: combinedAnalogs.filter((a) => a.inLocalCatalog).length,
    };
  }, [combinedAnalogs]);

  const filteredAnalogs = useMemo(() => {
    switch (activeFilter) {
      case 'exact':
        return combinedAnalogs.filter((a) => a.matchLevel === 'exact');
      case 'with_price':
        return combinedAnalogs.filter((a) => Boolean(a.priceHint));
      case 'in_catalog':
        return combinedAnalogs.filter((a) => a.inLocalCatalog);
      default:
        return combinedAnalogs;
    }
  }, [combinedAnalogs, activeFilter]);

  if (!isOpen || !targetProduct) return null;

  const isPreCareRestrictedInsecticide = (analog: AnalogCandidate): boolean => {
    if (!isPreCare || targetProduct.type !== 'insecticide') return false;
    const candidateProduct = buildProductFromAnalog(analog, targetProduct, allAvailableProducts);
    if (candidateProduct.type === 'insecticide' && candidateProduct.preCare) return false;
    return true;
  };

  const handleApplyReplace = (analog: AnalogCandidate) => {
    if (readOnly || !onReplaceProduct) return;
    const built = buildProductFromAnalog(analog, targetProduct, allAvailableProducts);
    onReplaceProduct(built, analog);
  };

  const handleApplyAdd = (analog: AnalogCandidate) => {
    if (readOnly || !onAddProductToMix) return;
    const built = buildProductFromAnalog(analog, targetProduct, allAvailableProducts);
    onAddProductToMix(built, analog);
  };

  const handleSaveToDb = async (analog: AnalogCandidate) => {
    if (!onSaveCustomProduct) return;
    const key = analog.productName.toLowerCase();
    setSavingProductKeys((prev) => ({ ...prev, [key]: true }));
    setSaveDbNotice(null);
    try {
      const existingCustom = customProducts.find(
        (cp) =>
          cp.productName.trim().toLowerCase() === analog.productName.trim().toLowerCase() &&
          cp.productType === (analog.productType || targetProduct.type)
      );
      const input = analogToSaveCustomProductInput(analog, targetProduct, cropType, {
        onlyCurrentCrop: true,
        existingCustomEntry: existingCustom,
      });
      await onSaveCustomProduct(input, existingCustom?.id);
      setSavedProductKeys((prev) => ({ ...prev, [key]: true }));
    } catch (err) {
      setSaveDbNotice(
        err instanceof Error
          ? err.message
          : isUk
            ? 'Увійдіть через Google, щоб зберегти препарат у Базу препаратів.'
            : 'Sign in with Google to save product to your database.'
      );
    } finally {
      setSavingProductKeys((prev) => ({ ...prev, [key]: false }));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-slate-900">
              {t('analogModalTitle', { name: targetProduct.productName })}
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              <span className="font-semibold text-slate-700">{t(cropType)}</span>
              <span className="mx-1.5">·</span>
              <span>
                {t('analogOriginalAiLabel')}:{' '}
                <strong className="text-slate-800">{targetProduct.activeIngredient}</strong>
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors shrink-0"
            aria-label={t('close')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search Input Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-white space-y-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="flex-grow">
              <label htmlFor="analog-ai-input" className="sr-only">
                {t('analogSearchInputLabel')}
              </label>
              <input
                id="analog-ai-input"
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder={t('analogSearchInputPlaceholder')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !aiQuery.trim()}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
              </svg>
              <span>{isSearching ? t('analogSearchingBtn') : t('analogSearchBtn')}</span>
            </button>
          </form>

          {/* Filter Tabs + Sources Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `${t('analogFilterAll')} (${counts.all})` },
                  { id: 'exact', label: `${t('analogFilterExact')} (${counts.exact})` },
                  { id: 'with_price', label: `${t('analogFilterWithPrice')} (${counts.withPrice})` },
                  { id: 'in_catalog', label: `${t('analogFilterInCatalog')} (${counts.inCatalog})` },
                ] as Array<{ id: AnalogFilterTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                    activeFilter === tab.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {sourcesChecked.length > 0 && (
              <CollapsibleInfo variant="inline" title={t('analogSourcesLabel')} contentClassName="text-[11px] text-slate-500">
                <p>{sourcesChecked.join(' · ')}</p>
              </CollapsibleInfo>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {saveDbNotice && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
              {saveDbNotice}
            </div>
          )}

          {readOnly && (
            <CollapsibleInfo variant="subtle" tone="neutral" title={t('footerNoteTitle')}>
              <p>{t('analogReadonlyHint')}</p>
            </CollapsibleInfo>
          )}

          {isSearching ? (
            <div className="py-10 space-y-3">
              <div className="flex items-center justify-center gap-2.5 text-sm font-semibold text-emerald-700">
                <span className="h-4 w-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                <span>{t('analogSearchingDesc')}</span>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="p-4 animate-pulse flex items-center justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="h-4 bg-slate-200 rounded w-48" />
                      <div className="h-3 bg-slate-100 rounded w-72" />
                    </div>
                    <div className="h-8 bg-slate-200 rounded w-32" />
                  </div>
                ))}
              </div>
            </div>
          ) : searchError ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex flex-wrap items-center justify-between gap-3">
              <span>{searchError}</span>
              <button
                type="button"
                onClick={() => void runSearch()}
                className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('analogRetryBtn')}
              </button>
            </div>
          ) : filteredAnalogs.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-lg">
              <p className="text-sm font-semibold text-slate-700">{t('analogEmptyTitle')}</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">{t('analogEmptyDesc')}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
              {filteredAnalogs.map((analog, idx) => {
                const key = analog.productName.toLowerCase();
                const isSavedNow = Boolean(savedProductKeys[key]);
                const isSavingNow = Boolean(savingProductKeys[key]);
                const inThisCropDb =
                  isSavedNow ||
                  isProductInCropCatalog(
                    analog.productName,
                    analog.productType || targetProduct.type,
                    cropType,
                    effectiveCropData
                  );
                const preCareBlocked = isPreCareRestrictedInsecticide(analog);
                const safeUrl = isSafeHttpUrl(analog.sourceUrl) ? analog.sourceUrl : null;

                return (
                  <div
                    key={`${analog.productName}-${analog.sourceId}-${idx}`}
                    className="p-3.5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {analog.productName}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            analog.matchLevel === 'exact'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {analog.matchLevel === 'exact'
                            ? t('analogMatchExact')
                            : t('analogMatchPartial')}
                        </span>
                        {inThisCropDb ? (
                          <span className="text-[11px] font-semibold text-indigo-700">
                            · {t('analogInCatalogTag')}
                          </span>
                        ) : analog.inLocalCatalog ? (
                          <span className="text-[11px] font-semibold text-slate-500">
                            · {t('analogInOtherCropsTag')}
                          </span>
                        ) : null}
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {analog.manufacturer && (
                          <span className="font-medium text-slate-700">{analog.manufacturer}</span>
                        )}
                        {analog.manufacturer && analog.formulation && <span>·</span>}
                        {analog.formulation && (
                          <span>
                            {t('formulationLabel')}: <strong>{analog.formulation}</strong>
                          </span>
                        )}
                        {(analog.manufacturer || analog.formulation) && <span>·</span>}
                        <span>{analog.activeIngredient}</span>
                      </div>

                      {(analog.rateForCrop || analog.cropsSummary) && (
                        <div className="text-xs text-slate-600">
                          {analog.rateForCrop && (
                            <span className="font-semibold text-slate-800 mr-2 tabular-nums">
                              {t('rate')}: {analog.rateForCrop}
                            </span>
                          )}
                          {analog.cropsSummary && (
                            <span className="text-slate-500">
                              {analog.cropsSummary}
                            </span>
                          )}
                        </div>
                      )}

                      {preCareBlocked && !readOnly && (
                        <div className="text-[11px] text-amber-800 font-medium">
                          {t('analogPreCareBlockedNote')}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row items-start sm:items-center md:items-end lg:items-center gap-2.5 shrink-0">
                      <div className="text-left md:text-right tabular-nums">
                        {analog.priceHint && (
                          <div className="text-sm font-bold text-emerald-800">
                            {analog.priceHint}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 md:justify-end">
                          {analog.packInfo && <span>{analog.packInfo}</span>}
                          {analog.packInfo && safeUrl && <span>·</span>}
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
                            >
                              {analog.sourceName} ↗
                            </a>
                          ) : (
                            <span>{analog.sourceName}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!readOnly && onReplaceProduct && (
                          <button
                            type="button"
                            disabled={preCareBlocked}
                            onClick={() => handleApplyReplace(analog)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                            title={
                              preCareBlocked
                                ? t('analogPreCareBlockedNote')
                                : t('analogReplaceBtn')
                            }
                          >
                            {t('analogReplaceBtn')}
                          </button>
                        )}
                        {!readOnly && canAddToMix && onAddProductToMix && (
                          <button
                            type="button"
                            disabled={preCareBlocked}
                            onClick={() => handleApplyAdd(analog)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                          >
                            {t('analogAddToMixBtn')}
                          </button>
                        )}
                        {!inThisCropDb && onSaveCustomProduct && (
                          <button
                            type="button"
                            disabled={isSavingNow}
                            onClick={() => void handleSaveToDb(analog)}
                            className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                          >
                            {isSavingNow ? '...' : t('analogSaveToDbBtn')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Web References */}
          {!isSearching && webReferences.length > 0 && (
            <div className="pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                {t('analogWebRefsHeading')}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {webReferences.map((ref, rIdx) => {
                  const safeRefUrl = isSafeHttpUrl(ref.url) ? ref.url : null;
                  if (!safeRefUrl) return null;
                  return (
                    <a
                      key={`${safeRefUrl}-${rIdx}`}
                      href={safeRefUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-lg border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/30 transition-colors block"
                    >
                      <div className="text-xs font-semibold text-blue-700 hover:underline line-clamp-1">
                        {ref.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{ref.domain}</div>
                      {ref.snippet && (
                        <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{ref.snippet}</p>
                      )}
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <CollapsibleInfo variant="inline" title={t('footerNoteTitle')} contentClassName="text-[11px] text-slate-600">
            <p>
              {!readOnly
                ? t('analogAutoSaveHint', { crop: t(cropType) })
                : t('analogFooterNote')}
            </p>
          </CollapsibleInfo>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AnalogFinderModal;
