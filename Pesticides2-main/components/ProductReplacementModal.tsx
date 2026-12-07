
import React, { useState, useMemo, useEffect, useDeferredValue } from 'react';
import {
  CropData,
  CropType,
  CustomProductEntry,
  CustomProductType,
  PlotType,
  Product,
  TankMixCompatibilityDatabase,
} from '../types';
import { FungicideIcon } from './icons/FungicideIcon';
import { InsecticideIcon } from './icons/InsecticideIcon';
import { HerbicideIcon } from './icons/HerbicideIcon';
import { SearchIcon } from './icons/SearchIcon';
import { PencilIcon } from './icons/PencilIcon';
import { useTranslation } from '../contexts/LanguageContext';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import {
  checkCandidateAgainstMix,
  getFormulationLabel,
  getProductFormulation,
  getProductMaxApplications,
  STANDARD_FORMULATIONS,
} from '../services/compatibilityService';
import { cropData } from '../data/cropData';
import { LeafIcon } from './icons';
import { normalizeProductNameKey } from '../services/priceCalculationService';
import {
  formatAggregatedProductQuantity,
  FreeStockRemainder,
} from '../services/systemsAnalyticsService';
import { SaveCustomProductInput } from '../services/productDbService';
import {
  buildProductFromRegistryReplacement,
  findRegistryReplacementsForProduct,
  loadStateRegistry,
  StateRegistryEntry,
  StateRegistryReplacementCandidate,
  toSaveCustomProductInput,
} from '../services/stateRegistryService';
import CollapsibleInfo from './CollapsibleInfo';

interface ProductReplacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (product: Product, options?: { fromStateRegistry?: boolean }) => void;
  allAvailableProducts: Product[];
  allCatalogProducts?: Product[];
  productCropsMap?: Record<string, CropType[]>;
  selectedCrop?: CropType | null;
  currentProductsInMix: Product[];
  adjacentProducts?: Product[];
  compatibilityDb?: TankMixCompatibilityDatabase;
  isAdding: boolean;
  isPreCare?: boolean;
  isSeedlingTreatment?: boolean;
  isFertigationTreatment?: boolean;
  planProductUsageCounts?: Record<string, number>;
  customCropData?: Record<CropType, CropData>;
  freeStockMap?: Map<string, FreeStockRemainder>;
  plotType?: PlotType;
  customProducts?: CustomProductEntry[];
  onSaveCustomProduct?: (input: SaveCustomProductInput, existingId?: string) => Promise<void>;
  onOpenStateRegistryReplacement?: () => void;
}

type Tab = 'fungicides' | 'insecticides' | 'herbicides' | 'stateRegistry' | 'manual';

const REGISTRY_INITIAL_LIMIT = 35;

const isAktaraProductName = (name: string) => {
  const n = name.trim().toLowerCase();
  return n === 'актара' || n.startsWith('актара ');
};

const isPirinexProductName = (name: string) => {
  const n = name.trim().toLowerCase();
  return n === 'пірінекс супер' || n === 'пірінекс' || n.startsWith('пірінекс ');
};

const ProductReplacementModal: React.FC<ProductReplacementModalProps> = ({
  isOpen,
  onClose,
  onSave,
  allAvailableProducts,
  allCatalogProducts = [],
  productCropsMap = {},
  selectedCrop = null,
  currentProductsInMix,
  adjacentProducts = [],
  compatibilityDb,
  isAdding,
  isPreCare = false,
  isSeedlingTreatment = false,
  isFertigationTreatment = false,
  planProductUsageCounts = {},
  customCropData,
  freeStockMap,
  plotType = 'field',
  customProducts = [],
  onSaveCustomProduct,
  onOpenStateRegistryReplacement,
}) => {
  const [activeTab, setActiveTab] = useState<Tab>('fungicides');
  const [catalogScope, setCatalogScope] = useState<'crop' | 'all'>('crop');
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // State Registry Tab States
  const [registryEntries, setRegistryEntries] = useState<StateRegistryEntry[] | null>(null);
  const [isRegistryLoading, setIsRegistryLoading] = useState(false);
  const [registryLoadError, setRegistryLoadError] = useState<string | null>(null);
  const [registryCategoryFilter, setRegistryCategoryFilter] = useState<'ALL' | CustomProductType>('ALL');
  const [registryVisibleLimit, setRegistryVisibleLimit] = useState(REGISTRY_INITIAL_LIMIT);
  const [registryExpandedScopes, setRegistryExpandedScopes] = useState<Record<string, boolean>>({});
  const [registryRateOverrides, setRegistryRateOverrides] = useState<
    Record<string, { rateField: string; rateHome: string }>
  >({});
  const [registrySavingIds, setRegistrySavingIds] = useState<Record<string, boolean>>({});
  const [registrySavedIds, setRegistrySavedIds] = useState<Record<string, boolean>>({});
  const [registrySaveFeedback, setRegistrySaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCatalogScope('crop');
      setSearchTerm('');
      setRegistryCategoryFilter('ALL');
      setRegistryVisibleLimit(REGISTRY_INITIAL_LIMIT);
      setRegistryExpandedScopes({});
      setRegistryRateOverrides({});
      setRegistrySaveFeedback(null);
      if (!selectedCrop && activeTab === 'stateRegistry') {
        setActiveTab('fungicides');
      }
    }
  }, [isOpen, selectedCrop]);

  useEffect(() => {
    if (!isOpen || !selectedCrop || registryEntries) return;
    let cancelled = false;
    setIsRegistryLoading(true);
    setRegistryLoadError(null);
    loadStateRegistry()
      .then((entries) => {
        if (!cancelled) {
          setRegistryEntries(entries);
          setIsRegistryLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRegistryLoadError(err instanceof Error ? err.message : t('stateRegistryCheckLoadError'));
          setIsRegistryLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedCrop, registryEntries]);

  useEffect(() => {
    setRegistryVisibleLimit(REGISTRY_INITIAL_LIMIT);
  }, [deferredSearchTerm, registryCategoryFilter]);
  
  // Manual Entry States
  const [manualName, setManualName] = useState('');
  const [manualAI, setManualAI] = useState('');
  const [manualType, setManualType] = useState<'fungicide' | 'insecticide' | 'herbicide'>('fungicide');
  const [manualFormulation, setManualFormulation] = useState('');
  const [manualRateHome, setManualRateHome] = useState('');
  const [manualRateField, setManualRateField] = useState('');
  const [manualPreCareConfirmed, setManualPreCareConfirmed] = useState(false);

  const { t, language } = useTranslation();

  const { knownPreCareNames, knownNonPreCareNames } = useMemo(() => {
    const preCareSet = new Set<string>();
    const allInsecticideNames = new Set<string>();
    (Object.values(customCropData || cropData) as CropData[]).forEach((crop) => {
      crop.insecticides.forEach((ins) => {
        const normalized = ins.productName.trim().toLowerCase();
        allInsecticideNames.add(normalized);
        if (ins.preCare) {
          preCareSet.add(normalized);
        }
      });
    });
    const nonPreCareSet = new Set<string>();
    allInsecticideNames.forEach((name) => {
      if (!preCareSet.has(name)) {
        nonPreCareSet.add(name);
      }
    });
    return { knownPreCareNames: preCareSet, knownNonPreCareNames: nonPreCareSet };
  }, [customCropData]);

  const normalizedManualName = manualName.trim().toLowerCase();
  const manualIsAktara = isAktaraProductName(normalizedManualName);
  const manualIsPirinex = isPirinexProductName(normalizedManualName);
  const manualAllowedAsAktaraSeedling = isPreCare && manualType === 'insecticide' && isSeedlingTreatment && manualIsAktara;
  const manualBlockedAsAktaraNonSeedling = isPreCare && manualType === 'insecticide' && !isSeedlingTreatment && manualIsAktara;
  const manualAllowedAsPirinexFertigation = manualType === 'insecticide' && isFertigationTreatment && manualIsPirinex;
  const manualBlockedAsPirinexNonFertigation = manualType === 'insecticide' && !isFertigationTreatment && manualIsPirinex;
  const manualMatchesPreCareCatalog = isPreCare && manualType === 'insecticide' && knownPreCareNames.has(normalizedManualName);
  const manualMatchesNonPreCareCatalog =
    isPreCare &&
    manualType === 'insecticide' &&
    knownNonPreCareNames.has(normalizedManualName) &&
    !manualAllowedAsAktaraSeedling &&
    !manualAllowedAsPirinexFertigation;
  const isManualInsecticideBlocked =
    manualBlockedAsPirinexNonFertigation ||
    (isPreCare &&
      manualType === 'insecticide' &&
      (manualBlockedAsAktaraNonSeedling ||
        manualMatchesNonPreCareCatalog ||
        (!manualMatchesPreCareCatalog && !manualAllowedAsAktaraSeedling && !manualAllowedAsPirinexFertigation && !manualPreCareConfirmed)));

  const manualUsageCount = normalizedManualName ? (planProductUsageCounts[normalizedManualName] || 0) : 0;
  const manualMaxApplications = normalizedManualName
    ? getProductMaxApplications(manualName.trim(), compatibilityDb)
    : 2;
  const isManualRotationReached = Boolean(normalizedManualName) && manualUsageCount >= manualMaxApplications;

  const mixSingleSiteFrac = useMemo(() => {
    const s = new Set<string>();
    currentProductsInMix.forEach(p => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'FRAC') res.singleSiteCodes.forEach(c => s.add(c));
    });
    return s;
  }, [currentProductsInMix]);

  const mixIrac = useMemo(() => {
    const s = new Set<string>();
    currentProductsInMix.forEach(p => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'IRAC') res.codeStrings.forEach(c => s.add(c));
    });
    return s;
  }, [currentProductsInMix]);

  const adjacentSingleSiteFrac = useMemo(() => {
    const s = new Set<string>();
    adjacentProducts.forEach(p => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'FRAC') res.singleSiteCodes.forEach(c => s.add(c));
    });
    return s;
  }, [adjacentProducts]);

  const adjacentIrac = useMemo(() => {
    const s = new Set<string>();
    adjacentProducts.forEach(p => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'IRAC') res.codeStrings.forEach(c => s.add(c));
    });
    return s;
  }, [adjacentProducts]);

  const cropTabProducts = useMemo(() => {
    const currentProductNames = new Set(currentProductsInMix.map(p => p.productName));
    return allAvailableProducts
      .filter(p => !currentProductNames.has(p.productName))
      .filter(p =>
        !isPreCare ||
        p.type !== 'insecticide' ||
        !!p.preCare ||
        (isSeedlingTreatment && isAktaraProductName(p.productName)) ||
        (isFertigationTreatment && isPirinexProductName(p.productName))
      )
      .filter(p => {
        if (activeTab === 'fungicides') return p.type === 'fungicide';
        if (activeTab === 'insecticides') return p.type === 'insecticide';
        if (activeTab === 'herbicides') return p.type === 'herbicide';
        return false;
      });
  }, [allAvailableProducts, currentProductsInMix, activeTab, isPreCare, isSeedlingTreatment, isFertigationTreatment]);

  const generalTabProducts = useMemo(() => {
    const currentProductNames = new Set(currentProductsInMix.map(p => p.productName));
    return allCatalogProducts
      .filter(p => !currentProductNames.has(p.productName))
      .filter(p => !isPirinexProductName(p.productName) || isFertigationTreatment)
      .filter(p =>
        !isPreCare ||
        p.type !== 'insecticide' ||
        !!p.preCare ||
        (isSeedlingTreatment && isAktaraProductName(p.productName)) ||
        (isFertigationTreatment && isPirinexProductName(p.productName))
      )
      .filter(p => {
        if (activeTab === 'fungicides') return p.type === 'fungicide';
        if (activeTab === 'insecticides') return p.type === 'insecticide';
        if (activeTab === 'herbicides') return p.type === 'herbicide';
        return false;
      });
  }, [allCatalogProducts, currentProductsInMix, activeTab, isPreCare, isSeedlingTreatment, isFertigationTreatment]);

  const filteredProducts = useMemo(() => {
    const baseList = catalogScope === 'all' && allCatalogProducts.length > 0 ? generalTabProducts : cropTabProducts;
    const q = searchTerm.toLowerCase().trim();
    const matched = baseList.filter(p => {
      if (!q) return true;
      const res = getProductResistanceSummary(p);
      const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
      return (
        p.productName.toLowerCase().includes(q) ||
        p.activeIngredient.toLowerCase().includes(q) ||
        (p.activeIngredientEN && p.activeIngredientEN.toLowerCase().includes(q)) ||
        res.displayBadge.toLowerCase().includes(q) ||
        form.toLowerCase().includes(q)
      );
    });
    if (!freeStockMap || freeStockMap.size === 0) return matched;
    return [...matched].sort((a, b) => {
      const remA = freeStockMap.get(normalizeProductNameKey(a.productName));
      const remB = freeStockMap.get(normalizeProductNameKey(b.productName));
      const hasA = remA && !remA.unitMismatch && (remA.freeMassG > 0.0001 || remA.freeVolumeMl > 0.0001) ? 1 : 0;
      const hasB = remB && !remB.unitMismatch && (remB.freeMassG > 0.0001 || remB.freeVolumeMl > 0.0001) ? 1 : 0;
      return hasB - hasA;
    });
  }, [catalogScope, allCatalogProducts.length, generalTabProducts, cropTabProducts, searchTerm, compatibilityDb, freeStockMap]);

  const registryCandidatesAllCategories = useMemo(() => {
    if (!selectedCrop || !registryEntries) return [];
    return findRegistryReplacementsForProduct({
      cropType: selectedCrop,
      entries: registryEntries,
      targetProduct: null,
      categoryFilter: 'ALL',
      query: deferredSearchTerm,
      mode: 'all',
      cropCatalogProducts: allAvailableProducts,
      allCatalogProducts,
      excludeProductNames: currentProductsInMix.map((p) => p.productName),
    });
  }, [
    selectedCrop,
    registryEntries,
    deferredSearchTerm,
    allAvailableProducts,
    allCatalogProducts,
    currentProductsInMix,
  ]);

  const registryCategoryCounts = useMemo(() => {
    let fungicide = 0;
    let insecticide = 0;
    let herbicide = 0;
    for (const c of registryCandidatesAllCategories) {
      if (c.productType === 'fungicide') fungicide += 1;
      else if (c.productType === 'insecticide') insecticide += 1;
      else if (c.productType === 'herbicide') herbicide += 1;
    }
    return {
      all: registryCandidatesAllCategories.length,
      fungicide,
      insecticide,
      herbicide,
    };
  }, [registryCandidatesAllCategories]);

  const filteredRegistryCandidates = useMemo(() => {
    if (registryCategoryFilter === 'ALL') return registryCandidatesAllCategories;
    return registryCandidatesAllCategories.filter((c) => c.productType === registryCategoryFilter);
  }, [registryCandidatesAllCategories, registryCategoryFilter]);

  const visibleRegistryCandidates = useMemo(
    () => filteredRegistryCandidates.slice(0, registryVisibleLimit),
    [filteredRegistryCandidates, registryVisibleLimit]
  );

  const customDbKeys = useMemo(() => {
    const set = new Set<string>();
    customProducts.forEach((cp) => {
      set.add(`${cp.productName.trim().toLowerCase()}::${cp.productType}`);
    });
    return set;
  }, [customProducts]);

  const handleApplyRegistryCandidate = (candidate: StateRegistryReplacementCandidate) => {
    const newProduct = buildProductFromRegistryReplacement(
      candidate,
      null,
      registryRateOverrides[candidate.entry.id]
    );
    onSave(newProduct, { fromStateRegistry: true });
  };

  const handleSaveRegistryCandidateToDb = async (candidate: StateRegistryReplacementCandidate) => {
    if (!onSaveCustomProduct || !selectedCrop) return;
    const id = candidate.entry.id;
    const input = toSaveCustomProductInput(candidate.entry, [selectedCrop]);
    if (!input) return;

    const override = registryRateOverrides[id];
    const effectiveField =
      override?.rateField?.trim() || candidate.extractedRates.fieldRate || input.rateField;
    const effectiveHome =
      override?.rateHome?.trim() || candidate.extractedRates.homeRate || input.rateHome;

    setRegistrySavingIds((prev) => ({ ...prev, [id]: true }));
    setRegistrySaveFeedback(null);
    try {
      await onSaveCustomProduct({
        ...input,
        productName: candidate.cleanTradeName,
        rateField: effectiveField,
        rateHome: effectiveHome,
      });
      setRegistrySavedIds((prev) => ({ ...prev, [id]: true }));
      setRegistrySaveFeedback(
        t('registryReplaceSavedToDbNotice', {
          name: candidate.cleanTradeName,
          crop: t(selectedCrop),
        })
      );
    } catch (err) {
      setRegistrySaveFeedback(err instanceof Error ? err.message : t('productDbSaveError'));
    } finally {
      setRegistrySavingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    if (isManualInsecticideBlocked) return;

    let newProduct: Product;

    if (manualType === 'fungicide') {
        newProduct = {
            type: 'fungicide',
            productName: manualName.trim(),
            activeIngredient: manualAI.trim(),
            formulation: manualFormulation.trim() || undefined,
            category: 1,
            applicationType: 'foliar',
            rateHome: manualRateHome,
            rateField: manualRateField,
            controls: {
                bacteriosis: false,
                phytophthora: false,
                rots: false,
                rootRots: false
            }
        };
    } else if (manualType === 'insecticide') {
        newProduct = {
            type: 'insecticide',
            productName: manualName.trim(),
            activeIngredient: manualAI.trim(),
            formulation: manualFormulation.trim() || undefined,
            applicationType: 'foliar',
            rateHome: manualRateHome,
            rateField: manualRateField,
            preCare: (manualAllowedAsAktaraSeedling || (isPreCare && manualAllowedAsPirinexFertigation))
              ? undefined
              : (isPreCare || manualMatchesPreCareCatalog ? true : undefined),
            controls: {
                aphids: false,
                thrips: false,
                whiteflies: false,
                mites: false,
                lepidoptera: false,
                coleoptera: false
            }
        };
    } else {
        newProduct = {
            type: 'herbicide',
            productName: manualName.trim(),
            activeIngredient: manualAI.trim(),
            formulation: manualFormulation.trim() || undefined,
            applicationTime: 'до/після',
            registrationUA: '+',
            description: '',
            applicationInfo: manualRateField || manualRateHome || '',
            rateHome: manualRateHome,
            rateField: manualRateField,
            spectrum: {
                sensitive: [],
                moderatelySensitive: [],
                resistant: []
            }
        };
    }

    onSave(newProduct);
    // Reset manual states
    setManualName('');
    setManualAI('');
    setManualFormulation('');
    setManualRateHome('');
    setManualRateField('');
    setManualPreCareConfirmed(false);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="agro-modal-panel bg-white rounded-lg shadow-xl w-full max-w-3xl flex flex-col h-[90dvh] max-h-[780px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-gray-800">
              {isAdding ? t('addPreparation') : t('replacePreparation')}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {!isAdding && onOpenStateRegistryReplacement && (
                <button
                  type="button"
                  onClick={onOpenStateRegistryReplacement}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition-colors"
                >
                  <span>{t('stateRegistryReplaceBtn')} →</span>
                </button>
              )}
              {isPreCare && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-green-100 text-green-800 border border-green-300 text-xs font-bold">
                  <LeafIcon className="h-3.5 w-3.5" />
                  {t('preCareBadge')}
                </span>
              )}
            </div>
          </div>
          {isPreCare && (
            <CollapsibleInfo
              variant="subtle"
              tone="emerald"
              title={t('preCareTitle')}
              className="mt-2.5"
            >
              <p>
                {isSeedlingTreatment
                  ? t('preCareModalNoticeSeedling')
                  : isFertigationTreatment
                    ? t('preCareModalNoticeFertigation')
                    : t('preCareModalNotice')}
              </p>
            </CollapsibleInfo>
          )}
        </div>

        <div className="p-4 border-b">
          <div className="flex border-b mb-4 overflow-x-auto">
            <button 
              type="button"
              onClick={() => setActiveTab('fungicides')}
              className={`flex items-center gap-2 px-3.5 py-2 font-semibold text-sm whitespace-nowrap transition-colors ${activeTab === 'fungicides' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <FungicideIcon /> {t('fungicides')}
            </button>
            <button 
              type="button"
              onClick={() => setActiveTab('insecticides')}
              className={`flex items-center gap-2 px-3.5 py-2 font-semibold text-sm whitespace-nowrap transition-colors ${activeTab === 'insecticides' ? 'border-b-2 border-red-600 text-red-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <InsecticideIcon /> {t('insecticides')}
            </button>
            <button 
              type="button"
              onClick={() => setActiveTab('herbicides')}
              className={`flex items-center gap-2 px-3.5 py-2 font-semibold text-sm whitespace-nowrap transition-colors ${activeTab === 'herbicides' ? 'border-b-2 border-yellow-600 text-yellow-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <HerbicideIcon /> {t('herbicides')}
            </button>
            {selectedCrop && (
              <button
                type="button"
                onClick={() => setActiveTab('stateRegistry')}
                className={`flex items-center gap-1.5 px-3.5 py-2 font-semibold text-sm whitespace-nowrap transition-colors ${activeTab === 'stateRegistry' ? 'border-b-2 border-emerald-600 text-emerald-700' : 'text-gray-500 hover:text-gray-700'}`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                <span>{t('tabStateRegistry')}</span>
                {registryEntries && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      activeTab === 'stateRegistry'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {registryCategoryCounts.all}
                  </span>
                )}
              </button>
            )}
            <button 
              type="button"
              onClick={() => setActiveTab('manual')}
              className={`flex items-center gap-2 px-3.5 py-2 font-semibold text-sm whitespace-nowrap transition-colors ${activeTab === 'manual' ? 'border-b-2 border-green-600 text-green-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <PencilIcon /> {t('manualEntry')}
            </button>
          </div>

          {activeTab === 'stateRegistry' && selectedCrop ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                    {t('registryTabListHeader', { crop: t(selectedCrop) })}
                  </span>
                  {!isRegistryLoading && !registryLoadError && (
                    <span className="text-xs font-medium text-slate-500 tabular-nums">
                      {t('registryReplaceFoundCount', { count: filteredRegistryCandidates.length })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: 'ALL', label: t('registryReplaceAllCategories'), count: registryCategoryCounts.all },
                      { key: 'fungicide', label: t('fungicides'), count: registryCategoryCounts.fungicide },
                      { key: 'insecticide', label: t('insecticides'), count: registryCategoryCounts.insecticide },
                      { key: 'herbicide', label: t('herbicides'), count: registryCategoryCounts.herbicide },
                    ] as const
                  ).map((cat) => {
                    const isActive = registryCategoryFilter === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setRegistryCategoryFilter(cat.key)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                          isActive
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                            isActive ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {cat.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <SearchIcon className="h-4 w-4 text-gray-400" />
                  </div>
                  <input
                    type="text"
                    placeholder={t('registryReplaceSearchPlaceholder')}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-700 text-xs font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {registrySaveFeedback && (
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium">
                    {registrySaveFeedback}
                  </div>
                )}
              </div>
          ) : activeTab !== 'manual' ? (
              <div className="space-y-3">
                {allCatalogProducts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCatalogScope('crop')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        catalogScope === 'crop'
                          ? 'bg-green-600 text-white border-green-600 shadow-sm'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      <span>
                        {selectedCrop
                          ? `${t('modalScopeCrop')} (${t(selectedCrop)})`
                          : t('modalScopeCrop')}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] ${
                          catalogScope === 'crop' ? 'bg-green-700 text-white' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {cropTabProducts.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatalogScope('all')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        catalogScope === 'all'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-indigo-50 hover:border-indigo-300'
                      }`}
                    >
                      <span>{t('modalScopeAll')}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] ${
                          catalogScope === 'all' ? 'bg-indigo-700 text-white' : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {generalTabProducts.length}
                      </span>
                    </button>
                  </div>
                )}
                <div className="relative">
                   <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <SearchIcon className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    type="text"
                    placeholder={t('searchByNameOrAI')}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-green-500"
                  />
                </div>
                {catalogScope === 'all' && allCatalogProducts.length > 0 && (
                  <CollapsibleInfo variant="subtle" tone="indigo" title={t('modalScopeAll')}>
                    <p>{t('modalGeneralScopeNotice')}</p>
                  </CollapsibleInfo>
                )}
              </div>
          ) : (
              <p className="text-sm text-gray-600 italic">
                {t('manualEntry')}
              </p>
          )}
        </div>

        <div className="flex-grow overflow-y-auto p-4 space-y-2 bg-gray-50">
          {activeTab === 'manual' ? (
              <form onSubmit={handleManualAdd} className="space-y-4 bg-white p-6 rounded-lg border shadow-sm">
                  <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">{t('productName')} *</label>
                      <input 
                        type="text" 
                        required
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500"
                        placeholder="напр. Актара"
                      />
                      {isManualRotationReached && (
                        <p className="mt-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1">
                          {t('rotationModalLimitReachedBadge', {
                            count: manualUsageCount,
                            max: manualMaxApplications,
                          })}
                        </p>
                      )}
                  </div>
                  <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">{t('activeIngredient')}</label>
                      <input 
                        type="text" 
                        value={manualAI}
                        onChange={(e) => setManualAI(e.target.value)}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500"
                        placeholder="напр. Тіаметоксам"
                      />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">{t('productType')}</label>
                        <select 
                            value={manualType}
                            onChange={(e) => {
                              setManualType(e.target.value as any);
                              setManualPreCareConfirmed(false);
                            }}
                            className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 bg-white"
                        >
                            <option value="fungicide">{t('fungicides')}</option>
                            <option value="insecticide">{t('insecticides')}</option>
                            <option value="herbicide">{t('herbicides')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">{t('formulationLabel')}</label>
                        <select
                            value={manualFormulation}
                            onChange={(e) => setManualFormulation(e.target.value)}
                            className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 bg-white"
                        >
                            <option value="">{t('compatUnassignedFormulation')}</option>
                            {STANDARD_FORMULATIONS.map((f) => (
                                <option key={f.code} value={f.code}>
                                    {language === 'uk' ? f.nameUK : f.nameEN}
                                </option>
                            ))}
                        </select>
                      </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">{t('rateHome')}</label>
                        <input 
                            type="text" 
                            value={manualRateHome}
                            onChange={(e) => setManualRateHome(e.target.value)}
                            className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500"
                            placeholder="напр. 2г / 10л"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">{t('rateField')}</label>
                        <input 
                            type="text" 
                            value={manualRateField}
                            onChange={(e) => setManualRateField(e.target.value)}
                            className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500"
                            placeholder="напр. 0.1кг / га"
                        />
                      </div>
                  </div>
                  {((isPreCare && manualType === 'insecticide') || manualBlockedAsPirinexNonFertigation) && (
                    <div className={`p-3 rounded-lg border text-xs ${
                      manualBlockedAsPirinexNonFertigation || manualBlockedAsAktaraNonSeedling || manualMatchesNonPreCareCatalog
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-green-50 border-green-200 text-green-900'
                    }`}>
                      {manualBlockedAsPirinexNonFertigation ? (
                        <p className="font-semibold">
                          {t('pirinexFertigationOnlyError')}
                        </p>
                      ) : manualBlockedAsAktaraNonSeedling ? (
                        <p className="font-semibold">
                          {t('preCareAktaraSeedlingOnlyError')}
                        </p>
                      ) : manualMatchesNonPreCareCatalog ? (
                        <p className="font-semibold">
                          {t('preCareManualBlockedProduct', { name: manualName.trim() })}
                        </p>
                      ) : manualAllowedAsPirinexFertigation ? (
                        <div className="flex items-center gap-2 font-semibold text-green-800">
                          <LeafIcon className="h-4 w-4 text-green-600 flex-shrink-0" />
                          <span>{t('preCarePirinexFertigationBadge')}: {manualName.trim()}</span>
                        </div>
                      ) : manualAllowedAsAktaraSeedling ? (
                        <div className="flex items-center gap-2 font-semibold text-green-800">
                          <LeafIcon className="h-4 w-4 text-green-600 flex-shrink-0" />
                          <span>{t('preCareAktaraSeedlingBadge')}: {manualName.trim()}</span>
                        </div>
                      ) : manualMatchesPreCareCatalog ? (
                        <div className="flex items-center gap-2 font-semibold text-green-800">
                          <LeafIcon className="h-4 w-4 text-green-600 flex-shrink-0" />
                          <span>{t('preCareBadge')}: {manualName.trim()}</span>
                        </div>
                      ) : (
                        <label className="flex items-start gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={manualPreCareConfirmed}
                            onChange={(e) => setManualPreCareConfirmed(e.target.checked)}
                            className="mt-0.5 h-4 w-4 text-green-600 focus:ring-green-500 border-gray-300 rounded"
                          />
                          <span className="font-medium leading-snug">{t('preCareManualConfirmLabel')}</span>
                        </label>
                      )}
                    </div>
                  )}
                  <div className="pt-2">
                    <button 
                        type="submit"
                        disabled={!manualName.trim() || isManualInsecticideBlocked}
                        className="w-full py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition-colors shadow-md disabled:bg-gray-300 disabled:cursor-not-allowed"
                    >
                        {t('add')}
                    </button>
                  </div>
              </form>
          ) : activeTab === 'stateRegistry' && selectedCrop ? (
              <div className="space-y-3">
                {isRegistryLoading ? (
                  <div className="text-center py-12 text-sm text-gray-600 font-medium">
                    {t('stateRegistryCheckLoading')}
                  </div>
                ) : registryLoadError ? (
                  <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                    {registryLoadError}
                  </div>
                ) : visibleRegistryCandidates.length === 0 ? (
                  <div className="text-center py-10 space-y-3">
                    <p className="text-sm text-gray-600 font-medium">
                      {t('registryReplaceEmpty', { crop: t(selectedCrop) })}
                    </p>
                    {registryCategoryFilter !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setRegistryCategoryFilter('ALL')}
                        className="px-3 py-1.5 rounded-lg bg-white text-gray-700 border border-gray-300 text-xs font-bold hover:bg-gray-100"
                      >
                        {t('registryReplaceAllCategories')}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {visibleRegistryCandidates.map((candidate) => {
                      const { entry, productType, cleanTradeName, extractedRates, catalogMatch } = candidate;
                      const syntheticProduct = buildProductFromRegistryReplacement(
                        candidate,
                        null,
                        registryRateOverrides[entry.id]
                      );
                      const isUk = language === 'uk';
                      const res = getProductResistanceSummary(syntheticProduct);
                      const hasMixConflict =
                        (res.system === 'FRAC' && res.singleSiteCodes.some((c) => mixSingleSiteFrac.has(c))) ||
                        (res.system === 'IRAC' && res.codeStrings.some((c) => mixIrac.has(c)));
                      const hasAdjacentConflict =
                        (res.system === 'FRAC' && res.singleSiteCodes.some((c) => adjacentSingleSiteFrac.has(c))) ||
                        (res.system === 'IRAC' && res.codeStrings.some((c) => adjacentIrac.has(c)));

                      const compatRes = checkCandidateAgainstMix(
                        syntheticProduct,
                        currentProductsInMix,
                        compatibilityDb
                      );
                      const isIncompatible = compatRes.status === 'incompatible';
                      const isConditional = compatRes.status === 'conditional';
                      const formulation = getProductFormulation(
                        cleanTradeName,
                        compatibilityDb,
                        entry.formulation
                      );
                      const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
                      const usedInPlan = planProductUsageCounts[cleanTradeName.trim().toLowerCase()] || 0;
                      const maxAllowed = getProductMaxApplications(cleanTradeName, compatibilityDb);
                      const isRotationReached = usedInPlan >= maxAllowed;

                      const freeStockRec = freeStockMap?.get(normalizeProductNameKey(cleanTradeName));
                      const freeStockLabel =
                        freeStockRec &&
                        !freeStockRec.unitMismatch &&
                        (freeStockRec.freeMassG > 0.0001 || freeStockRec.freeVolumeMl > 0.0001)
                          ? formatAggregatedProductQuantity(
                              freeStockRec.freeMassG,
                              freeStockRec.freeVolumeMl,
                              language
                            )
                          : '';

                      const currentFieldRate =
                        registryRateOverrides[entry.id]?.rateField ??
                        (catalogMatch?.rateField || extractedRates.fieldRate || '');
                      const currentHomeRate =
                        registryRateOverrides[entry.id]?.rateHome ??
                        (catalogMatch?.rateHome || extractedRates.homeRate || '');

                      const isAllowedAktaraSeedling =
                        isPreCare && isSeedlingTreatment && isAktaraProductName(cleanTradeName);
                      const isPirinexBlocked =
                        !isFertigationTreatment && isPirinexProductName(cleanTradeName);
                      const isPreCareMismatch =
                        isPreCare &&
                        syntheticProduct.type === 'insecticide' &&
                        !syntheticProduct.preCare &&
                        !isAllowedAktaraSeedling &&
                        !(isFertigationTreatment && isPirinexProductName(cleanTradeName));

                      const dbKey = `${cleanTradeName.trim().toLowerCase()}::${productType}`;
                      const isAlreadySavedInDb =
                        Boolean(registrySavedIds[entry.id]) ||
                        candidate.inCropCatalog ||
                        customDbKeys.has(dbKey);
                      const isScopeExpanded = Boolean(registryExpandedScopes[entry.id]);

                      const catBadge =
                        productType === 'fungicide'
                          ? { label: t('registryCatFungicide'), cls: 'bg-blue-50 text-blue-700 border-blue-200' }
                          : productType === 'insecticide'
                            ? { label: t('registryCatInsecticide'), cls: 'bg-rose-50 text-rose-700 border-rose-200' }
                            : { label: t('registryCatHerbicide'), cls: 'bg-amber-50 text-amber-800 border-amber-200' };

                      return (
                        <div
                          key={entry.id}
                          className={`rounded-xl border bg-white p-3.5 shadow-sm transition-colors ${
                            isIncompatible
                              ? 'border-red-300 bg-red-50/30'
                              : freeStockLabel
                                ? 'border-teal-200'
                                : 'border-gray-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-gray-900 text-base">
                                  {cleanTradeName}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${catBadge.cls}`}>
                                  {catBadge.label}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold tabular-nums">
                                  № {entry.regNumber || '—'} • {isUk ? 'до' : 'until'}{' '}
                                  {entry.expirationDateDisplay || '—'}
                                </span>
                                {candidate.inCropCatalog && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                                    {t('registryReplaceInCatalogBadge')}
                                  </span>
                                )}
                                {freeStockLabel && (
                                  <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 border border-teal-200 text-[10px] font-bold tabular-nums">
                                    {t('freeStockBadge', { qty: freeStockLabel })}
                                  </span>
                                )}
                                {formulation && (
                                  <span
                                    className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-200 text-[10px] font-bold"
                                    title={formulationFull || t('formulationLabel')}
                                  >
                                    {formulation}
                                  </span>
                                )}
                                {res.displayBadge && res.system && (
                                  <ResistanceClassBadge
                                    system={res.system}
                                    codes={res.codes}
                                    label={res.displayBadge}
                                    stopPropagation={true}
                                  />
                                )}
                              </div>

                              <p className="text-xs text-gray-700">
                                <span className="font-semibold">
                                  {entry.activeIngredient || t('registryReplaceAiNotSpecified')}
                                </span>
                                {(entry.producer || entry.applicant) && (
                                  <span className="text-gray-500">
                                    {' '}
                                    • {(entry.producer || entry.applicant).split(';')[0].split(',')[0]}
                                  </span>
                                )}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              {isIncompatible && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                                  {t('compatMixIncompatibleBadge')}
                                </span>
                              )}
                              {isConditional && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                  {t('compatMixConditionalBadge')}
                                </span>
                              )}
                              {hasMixConflict && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                  {t('resistanceMixConflict')}
                                </span>
                              )}
                              {!hasMixConflict && hasAdjacentConflict && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  {t('resistanceAdjacentConflict')}
                                </span>
                              )}
                              {isRotationReached ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                                  {t('rotationModalLimitReachedBadge', { count: usedInPlan, max: maxAllowed })}
                                </span>
                              ) : usedInPlan > 0 ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                  {t('rotationModalUsageBadge', { count: usedInPlan, max: maxAllowed })}
                                </span>
                              ) : null}
                              {isPreCareMismatch && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                  {t('registryReplaceVerifyPreCareBadge')}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2 text-xs text-slate-700">
                            <span className="font-semibold text-slate-900">
                              {t('registryReplaceScopeLabel', { crop: t(selectedCrop) })}:{' '}
                            </span>
                            <span>
                              {isScopeExpanded
                                ? `${entry.scope}${entry.notes ? ` (${entry.notes})` : ''}`
                                : extractedRates.matchedSnippet || entry.scope}
                            </span>
                            {(entry.scope.length > 140 || entry.notes) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRegistryExpandedScopes((prev) => ({
                                    ...prev,
                                    [entry.id]: !isScopeExpanded,
                                  }))
                                }
                                className="ml-2 text-emerald-700 font-semibold hover:underline"
                              >
                                {isScopeExpanded
                                  ? t('registryReplaceHideFullScope')
                                  : t('registryReplaceShowFullScope')}
                              </button>
                            )}
                          </div>

                          {compatRes.issues.length > 0 && (
                            <div className="mt-1.5 space-y-0.5">
                              {compatRes.issues.map((issue, iIdx) => (
                                <p
                                  key={`${issue.ruleId}-${iIdx}`}
                                  className={`text-[11px] font-medium ${
                                    issue.status === 'incompatible' ? 'text-red-700' : 'text-amber-800'
                                  }`}
                                >
                                  • [{issue.direction === 'formulation' ? t('compatDirectionFormulation') : t('compatDirectionAi')}: {issue.matchedA} + {issue.matchedB}]
                                  {issue.note ? ` — ${issue.note}` : ''}
                                </p>
                              ))}
                            </div>
                          )}

                          {isPirinexBlocked && (
                            <p className="mt-1.5 text-[11px] font-semibold text-red-700">
                              {t('pirinexFertigationOnlyError')}
                            </p>
                          )}

                          <div className="mt-3 pt-2.5 border-t border-gray-100 flex flex-wrap items-end justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {plotType === 'field' ? (
                                <label className="text-[11px] text-gray-600 font-semibold flex flex-col gap-0.5">
                                  <span>{t('rateField')}</span>
                                  <input
                                    type="text"
                                    value={currentFieldRate}
                                    onChange={(e) =>
                                      setRegistryRateOverrides((prev) => ({
                                        ...prev,
                                        [entry.id]: {
                                          rateField: e.target.value,
                                          rateHome: currentHomeRate,
                                        },
                                      }))
                                    }
                                    placeholder={isUk ? 'напр. 0,6 л/га' : 'e.g. 0.6 L/ha'}
                                    className="w-36 px-2 py-1 text-xs font-semibold text-gray-800 bg-white border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 tabular-nums"
                                  />
                                </label>
                              ) : (
                                <label className="text-[11px] text-gray-600 font-semibold flex flex-col gap-0.5">
                                  <span>{t('rateHome')}</span>
                                  <input
                                    type="text"
                                    value={currentHomeRate}
                                    onChange={(e) =>
                                      setRegistryRateOverrides((prev) => ({
                                        ...prev,
                                        [entry.id]: {
                                          rateField: currentFieldRate,
                                          rateHome: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder={isUk ? 'напр. 10 мл/10 л' : 'e.g. 10 ml/10 L'}
                                    className="w-40 px-2 py-1 text-xs font-semibold text-gray-800 bg-white border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 tabular-nums"
                                  />
                                </label>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {onSaveCustomProduct && (
                                <button
                                  type="button"
                                  disabled={Boolean(registrySavingIds[entry.id]) || isAlreadySavedInDb}
                                  onClick={() => void handleSaveRegistryCandidateToDb(candidate)}
                                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                    isAlreadySavedInDb
                                      ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-default'
                                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                                  }`}
                                >
                                  {registrySavingIds[entry.id]
                                    ? '...'
                                    : isAlreadySavedInDb
                                      ? t('registryReplaceInDbDone')
                                      : t('registryReplaceSaveToDbBtn')}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isPirinexBlocked}
                                onClick={() => handleApplyRegistryCandidate(candidate)}
                                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors"
                              >
                                {isAdding ? t('registryAddToPlanBtn') : t('registryReplaceApplyBtn')}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {filteredRegistryCandidates.length > registryVisibleLimit && (
                      <div className="pt-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            setRegistryVisibleLimit((prev) => prev + REGISTRY_INITIAL_LIMIT)
                          }
                          className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
                        >
                          {t('registryReplaceLoadMore', {
                            remaining: filteredRegistryCandidates.length - registryVisibleLimit,
                          })}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
          ) : (
              <>
                {filteredProducts.length > 0 ? (
                    filteredProducts.map((product, index) => {
                    const isUkrainian = language === 'uk';
                    const displayName = isUkrainian ? product.productName : (product.activeIngredientEN || product.activeIngredient);
                    const subHeading = isUkrainian ? product.activeIngredient : '';
                    const res = getProductResistanceSummary(product);
                    const hasMixConflict =
                      (res.system === 'FRAC' && res.singleSiteCodes.some(c => mixSingleSiteFrac.has(c))) ||
                      (res.system === 'IRAC' && res.codeStrings.some(c => mixIrac.has(c)));
                    const hasAdjacentConflict =
                      (res.system === 'FRAC' && res.singleSiteCodes.some(c => adjacentSingleSiteFrac.has(c))) ||
                      (res.system === 'IRAC' && res.codeStrings.some(c => adjacentIrac.has(c)));

                    const compatRes = checkCandidateAgainstMix(product, currentProductsInMix, compatibilityDb);
                    const isIncompatible = compatRes.status === 'incompatible';
                    const isConditional = compatRes.status === 'conditional';
                    const formulation = getProductFormulation(product.productName, compatibilityDb, product.formulation);
                    const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
                    const usedInPlan = planProductUsageCounts[product.productName.trim().toLowerCase()] || 0;
                    const maxAllowed = getProductMaxApplications(product.productName, compatibilityDb);
                    const isRotationReached = usedInPlan >= maxAllowed;
                    const cropsKey = `${product.productName.trim().toLowerCase()}::${product.type}`;
                    const registeredCrops = productCropsMap[cropsKey] || [];
                    const isRegisteredForCurrentCrop = !selectedCrop || registeredCrops.length === 0 || registeredCrops.includes(selectedCrop);
                    const ratePreview = product.rateField || product.rateHome;
                    const freeStockRec = freeStockMap?.get(normalizeProductNameKey(product.productName));
                    const freeStockLabel =
                      freeStockRec &&
                      !freeStockRec.unitMismatch &&
                      (freeStockRec.freeMassG > 0.0001 || freeStockRec.freeVolumeMl > 0.0001)
                        ? formatAggregatedProductQuantity(
                            freeStockRec.freeMassG,
                            freeStockRec.freeVolumeMl,
                            language
                          )
                        : '';

                    return (
                        <button
                        key={`${product.productName}-${index}`}
                        onClick={() => onSave(product)}
                        className={`w-full text-left p-3 bg-white rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-green-500 ${
                          isIncompatible
                            ? 'border-red-300 bg-red-50/40 hover:bg-red-50 hover:border-red-400'
                            : isConditional || hasMixConflict || hasAdjacentConflict || isRotationReached
                              ? 'border-amber-200 hover:bg-amber-50 hover:border-amber-400'
                              : freeStockLabel
                                ? 'border-teal-200 bg-teal-50/30 hover:bg-teal-50 hover:border-teal-400'
                                : 'hover:bg-green-50 hover:border-green-400'
                        }`}
                        >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-gray-800">{displayName}</span>
                            {freeStockLabel && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 text-[10px] font-bold border border-teal-200 tabular-nums">
                                {t('freeStockBadge', { qty: freeStockLabel })}
                              </span>
                            )}
                            {!isRegisteredForCurrentCrop && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                                {t('modalOtherCropsTag')}
                              </span>
                            )}
                            {product.type === 'insecticide' && product.preCare && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-green-100 text-green-800 text-[10px] font-bold border border-green-200"
                                title={t('preCareTooltip')}
                              >
                                <LeafIcon className="h-3 w-3" />
                                {t('preCareBadge')}
                              </span>
                            )}
                            {isPreCare && isSeedlingTreatment && product.type === 'insecticide' && !product.preCare && isAktaraProductName(product.productName) && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200"
                                title={t('preCareTooltip')}
                              >
                                <LeafIcon className="h-3 w-3" />
                                {t('preCareAktaraSeedlingBadge')}
                              </span>
                            )}
                            {isPreCare && isFertigationTreatment && product.type === 'insecticide' && !product.preCare && isPirinexProductName(product.productName) && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200"
                                title={t('preCareTooltip')}
                              >
                                <LeafIcon className="h-3 w-3" />
                                {t('preCarePirinexFertigationBadge')}
                              </span>
                            )}
                            {formulation && (
                              <span
                                className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold border border-violet-200"
                                title={formulationFull || t('formulationLabel')}
                              >
                                {formulation}
                              </span>
                            )}
                            {res.displayBadge && res.system && (
                              <ResistanceClassBadge
                                system={res.system}
                                codes={res.codes}
                                label={res.displayBadge}
                                stopPropagation={true}
                              />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {isIncompatible && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                                {t('compatMixIncompatibleBadge')}
                              </span>
                            )}
                            {isConditional && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                {t('compatMixConditionalBadge')}
                              </span>
                            )}
                            {hasMixConflict && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                {t('resistanceMixConflict')}
                              </span>
                            )}
                            {!hasMixConflict && hasAdjacentConflict && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                {t('resistanceAdjacentConflict')}
                              </span>
                            )}
                            {isRotationReached ? (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                                {t('rotationModalLimitReachedBadge', { count: usedInPlan, max: maxAllowed })}
                              </span>
                            ) : usedInPlan > 0 ? (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                {t('rotationModalUsageBadge', { count: usedInPlan, max: maxAllowed })}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {(subHeading || ratePreview) && (
                          <p className="text-sm text-gray-600">
                            {subHeading}
                            {subHeading && ratePreview ? ' • ' : ''}
                            {ratePreview && <span className="font-medium text-gray-700">{ratePreview}</span>}
                          </p>
                        )}
                        {catalogScope === 'all' && !isRegisteredForCurrentCrop && registeredCrops.length > 0 && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {registeredCrops.slice(0, 4).map(c => t(c)).join(', ')}
                            {registeredCrops.length > 4 ? ` +${registeredCrops.length - 4}` : ''}
                          </p>
                        )}
                        {compatRes.issues.length > 0 && (
                          <div className="mt-1 space-y-0.5">
                            {compatRes.issues.map((issue, iIdx) => (
                              <p
                                key={`${issue.ruleId}-${iIdx}`}
                                className={`text-[11px] font-medium ${
                                  issue.status === 'incompatible' ? 'text-red-700' : 'text-amber-800'
                                }`}
                              >
                                • [{issue.direction === 'formulation' ? t('compatDirectionFormulation') : t('compatDirectionAi')}: {issue.matchedA} + {issue.matchedB}]
                                {issue.note ? ` — ${issue.note}` : ''}
                              </p>
                            ))}
                          </div>
                        )}
                        </button>
                    );
                    })
                ) : (
                    <div className="text-center pt-8 space-y-3">
                        <p className="text-gray-500">{t('noAvailableProducts')}</p>
                        {isPreCare && activeTab === 'insecticides' && !searchTerm.trim() && (
                          <p className="text-xs text-green-800">{t('preCareNoInsecticidesForCrop')}</p>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          {catalogScope === 'crop' && allCatalogProducts.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setCatalogScope('all')}
                              className="px-3.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-sm font-semibold hover:bg-indigo-100 transition-colors"
                            >
                              {t('modalSwitchToGeneralBtn')} →
                            </button>
                          )}
                          <button 
                              onClick={() => setActiveTab('manual')}
                              className="text-green-600 font-semibold hover:underline text-sm"
                          >
                              {t('manualEntry')} →
                          </button>
                        </div>
                    </div>
                )}
              </>
          )}
        </div>

        <div className="p-4 border-t bg-gray-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 text-gray-800 font-semibold rounded-lg hover:bg-gray-300 transition-colors"
          >
            {t('cancel')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductReplacementModal;
