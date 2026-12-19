import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CropType, CustomProductEntry } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  CloudCropReferenceEntry,
  CROP_REFERENCE_PROFILES,
  CropThreatCategory,
  deriveActiveIngredientsFromCatalogProducts,
  getCropReferenceProfile,
  getEffectiveThreatHabitatZone,
  getHabitatZoneLabel,
  getMatchedCatalogProductsForThreat,
  getMergedCropThreatsByCategory,
  ResolvedCropThreatEntry,
  ThreatHabitatZone,
} from '../data/cropsReferenceData';
import {
  getSoilCapabilityShortLabel,
  getSoilMethodLabel,
  supportsSoilApplication,
} from '../data/soilApplicationDetails';
import { getEffectiveCropData } from '../services/productCatalogService';
import {
  deleteCropReferenceEntry,
  fetchCropReferenceEntries,
  saveCropReferenceEntry,
  SaveCropReferenceEntryInput,
} from '../services/cropsReferenceDbService';
import CropThreatEditorModal from './CropThreatEditorModal';
import { TomatoIcon } from './icons/TomatoIcon';
import { PepperIcon } from './icons/PepperIcon';
import { CabbageIcon } from './icons/CabbageIcon';
import { OnionIcon } from './icons/OnionIcon';
import { CarrotIcon } from './icons/CarrotIcon';
import { PumpkinIcon } from './icons/PumpkinIcon';
import { EggplantIcon } from './icons/EggplantIcon';
import { BeetIcon } from './icons/BeetIcon';
import { CeleryIcon } from './icons/CeleryIcon';
import { LeekIcon } from './icons/LeekIcon';
import { DaikonIcon } from './icons/DaikonIcon';
import { GarlicIcon } from './icons/GarlicIcon';
import { WatermelonIcon } from './icons/WatermelonIcon';
import { MelonIcon } from './icons/MelonIcon';
import { PotatoIcon } from './icons/PotatoIcon';
import { LettuceIcon } from './icons/LettuceIcon';
import { CornIcon } from './icons/CornIcon';

interface CropsReferencePageProps {
  onOpenBuilderForCrop?: (crop: CropType) => void;
  customProducts?: CustomProductEntry[];
  isAdmin?: boolean;
  cloudUserUid?: string | null;
  onQuotaExceeded?: () => void;
}

interface EditorState {
  isOpen: boolean;
  mode: 'create' | 'edit';
  category: CropThreatCategory;
  entry: ResolvedCropThreatEntry | null;
  focusSection: 'general' | 'activeIngredients' | 'photos';
}

function renderCropIcon(crop: CropType): React.ReactNode {
  switch (crop) {
    case CropType.Tomato:
      return <TomatoIcon />;
    case CropType.Pepper:
      return <PepperIcon />;
    case CropType.Cabbage:
      return <CabbageIcon />;
    case CropType.Onion:
      return <OnionIcon />;
    case CropType.Carrot:
      return <CarrotIcon />;
    case CropType.Pumpkin:
      return <PumpkinIcon />;
    case CropType.Eggplant:
      return <EggplantIcon />;
    case CropType.Beet:
      return <BeetIcon />;
    case CropType.Celery:
      return <CeleryIcon />;
    case CropType.Leek:
      return <LeekIcon />;
    case CropType.Daikon:
      return <DaikonIcon />;
    case CropType.Garlic:
      return <GarlicIcon />;
    case CropType.Watermelon:
      return <WatermelonIcon />;
    case CropType.Melon:
      return <MelonIcon />;
    case CropType.Potato:
      return <PotatoIcon />;
    case CropType.IcebergLettuce:
      return <LettuceIcon />;
    case CropType.Corn:
      return <CornIcon />;
    default:
      return <TomatoIcon />;
  }
}

const CropsReferencePage: React.FC<CropsReferencePageProps> = ({
  onOpenBuilderForCrop,
  customProducts = [],
  isAdmin = false,
  cloudUserUid = null,
  onQuotaExceeded,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [selectedCrop, setSelectedCrop] = useState<CropType | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CropThreatCategory | null>(null);
  const [selectedThreatId, setSelectedThreatId] = useState<string | null>(null);
  const [cropSearch, setCropSearch] = useState('');
  const [threatSearch, setThreatSearch] = useState('');
  const [habitatFilter, setHabitatFilter] = useState<'all' | ThreatHabitatZone>('all');

  // Shared cloud customizations loaded once per mount
  const [cloudEntries, setCloudEntries] = useState<Record<string, CloudCropReferenceEntry>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption?: string } | null>(null);

  const [editorState, setEditorState] = useState<EditorState>({
    isOpen: false,
    mode: 'create',
    category: 'diseases',
    entry: null,
    focusSection: 'general',
  });

  useEffect(() => {
    if (!lightboxPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [lightboxPhoto]);

  useEffect(() => {
    if (!cloudUserUid) return;
    let isCancelled = false;
    fetchCropReferenceEntries()
      .then((entries) => {
        if (!isCancelled) {
          setCloudEntries(entries);
        }
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
          onQuotaExceeded?.();
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [cloudUserUid, onQuotaExceeded]);

  // Auto-dismiss transient success banner
  useEffect(() => {
    if (!statusBanner) return;
    const timer = window.setTimeout(() => setStatusBanner(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusBanner]);

  // Reset scroll to top when drilling into a level
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [selectedCrop, selectedCategory, selectedThreatId]);

  const filteredProfiles = useMemo(() => {
    const q = cropSearch.trim().toLowerCase();
    if (!q) return CROP_REFERENCE_PROFILES;
    return CROP_REFERENCE_PROFILES.filter((profile) => {
      const name = t(profile.crop).toLowerCase();
      const family = (isUk ? profile.familyUk : profile.familyEn).toLowerCase();
      const summary = (isUk ? profile.summaryUk : profile.summaryEn).toLowerCase();
      return name.includes(q) || family.includes(q) || summary.includes(q);
    });
  }, [cropSearch, isUk, t]);

  const activeProfile = useMemo(
    () => (selectedCrop ? getCropReferenceProfile(selectedCrop) : null),
    [selectedCrop]
  );

  const categoryCounts = useMemo(() => {
    if (!selectedCrop) return { diseases: 0, pests: 0, weeds: 0 };
    return {
      diseases: getMergedCropThreatsByCategory(selectedCrop, 'diseases', cloudEntries).length,
      pests: getMergedCropThreatsByCategory(selectedCrop, 'pests', cloudEntries).length,
      weeds: getMergedCropThreatsByCategory(selectedCrop, 'weeds', cloudEntries).length,
    };
  }, [selectedCrop, cloudEntries]);

  const categoryThreats = useMemo(() => {
    if (!selectedCrop || !selectedCategory) return [];
    return getMergedCropThreatsByCategory(selectedCrop, selectedCategory, cloudEntries);
  }, [selectedCrop, selectedCategory, cloudEntries]);

  const filteredCategoryThreats = useMemo(() => {
    const q = threatSearch.trim().toLowerCase();
    return categoryThreats.filter((item) => {
      if (
        (selectedCategory === 'pests' || selectedCategory === 'diseases') &&
        habitatFilter !== 'all'
      ) {
        if (getEffectiveThreatHabitatZone(item) !== habitatFilter) return false;
      }
      if (!q) return true;
      const name = (isUk ? item.nameUk : item.nameEn).toLowerCase();
      const latin = item.latinName.toLowerCase();
      const desc = (isUk ? item.descriptionUk : item.descriptionEn).toLowerCase();
      const actives = item.activeIngredients
        .map((a) => `${a.nameUk} ${a.nameEn}`.toLowerCase())
        .join(' ');
      return name.includes(q) || latin.includes(q) || desc.includes(q) || actives.includes(q);
    });
  }, [categoryThreats, threatSearch, habitatFilter, selectedCategory, isUk]);

  const selectedThreat: ResolvedCropThreatEntry | null = useMemo(() => {
    if (!selectedThreatId) return null;
    return categoryThreats.find((item) => item.id === selectedThreatId) || null;
  }, [categoryThreats, selectedThreatId]);

  const selectedThreatIndex = useMemo(() => {
    if (!selectedThreat) return -1;
    return categoryThreats.findIndex((item) => item.id === selectedThreat.id);
  }, [categoryThreats, selectedThreat]);

  const effectiveCropData = useMemo(
    () => getEffectiveCropData(customProducts),
    [customProducts]
  );

  const matchedCatalogProducts = useMemo(() => {
    if (!selectedCrop || !selectedThreat) return [];
    return getMatchedCatalogProductsForThreat(selectedCrop, selectedThreat, effectiveCropData);
  }, [selectedCrop, selectedThreat, effectiveCropData]);

  const isSelectedSoilPest = Boolean(
    selectedThreat &&
      selectedThreat.category === 'pests' &&
      getEffectiveThreatHabitatZone(selectedThreat) === 'soil'
  );

  const effectiveActiveIngredients = useMemo(() => {
    if (!selectedThreat) return [];
    if (selectedThreat.activeIngredients.length > 0) {
      return selectedThreat.activeIngredients;
    }
    if (matchedCatalogProducts.length > 0) {
      return deriveActiveIngredientsFromCatalogProducts(
        selectedThreat.category,
        matchedCatalogProducts,
        14
      );
    }
    return [];
  }, [selectedThreat, matchedCatalogProducts]);

  const isAutoDerivedActiveIngredients = Boolean(
    selectedThreat &&
      selectedThreat.activeIngredients.length === 0 &&
      effectiveActiveIngredients.length > 0
  );

  const categoryLabel = (cat: CropThreatCategory): string => {
    if (cat === 'diseases') return isUk ? 'Хвороби' : 'Diseases';
    if (cat === 'pests') return isUk ? 'Шкідники' : 'Pests';
    return isUk ? 'Бур’яни' : 'Weeds';
  };

  const addButtonLabelForCategory = (cat: CropThreatCategory | null): string => {
    if (cat === 'diseases') return isUk ? 'Додати хворобу' : 'Add disease';
    if (cat === 'pests') return isUk ? 'Додати шкідника' : 'Add pest';
    if (cat === 'weeds') return isUk ? 'Додати бур’ян' : 'Add weed';
    return isUk ? 'Додати запис' : 'Add entry';
  };

  const handleSelectCrop = (crop: CropType) => {
    setSelectedCrop(crop);
    setSelectedCategory(null);
    setSelectedThreatId(null);
    setThreatSearch('');
    setHabitatFilter('all');
  };

  const handleSelectCategory = (cat: CropThreatCategory) => {
    setSelectedCategory(cat);
    setSelectedThreatId(null);
    setThreatSearch('');
    setHabitatFilter('all');
  };

  const handleSelectThreat = (threatId: string) => {
    setSelectedThreatId(threatId);
  };

  const openCreateModal = useCallback(
    (categoryOverride?: CropThreatCategory) => {
      setSaveError(null);
      setEditorState({
        isOpen: true,
        mode: 'create',
        category: categoryOverride || selectedCategory || 'diseases',
        entry: null,
        focusSection: 'general',
      });
    },
    [selectedCategory]
  );

  const openEditModal = useCallback(
    (
      entry: ResolvedCropThreatEntry,
      focusSection: 'general' | 'activeIngredients' | 'photos' = 'general'
    ) => {
      setSaveError(null);
      setEditorState({
        isOpen: true,
        mode: 'edit',
        category: entry.category,
        entry,
        focusSection,
      });
    },
    []
  );

  const closeEditorModal = useCallback(() => {
    if (isSaving) return;
    setEditorState((prev) => ({ ...prev, isOpen: false }));
    setSaveError(null);
  }, [isSaving]);

  const handleSaveEntry = useCallback(
    async (input: SaveCropReferenceEntryInput) => {
      if (!isAdmin || !cloudUserUid) return;
      setIsSaving(true);
      setSaveError(null);
      try {
        const existsInCloud = Boolean(input.id && cloudEntries[input.id]);
        const saved = await saveCropReferenceEntry(cloudUserUid, input, existsInCloud);
        setCloudEntries((prev) => ({ ...prev, [saved.id]: saved }));
        setEditorState((prev) => ({ ...prev, isOpen: false }));
        if (selectedCrop && saved.crops.includes(selectedCrop)) {
          setSelectedCategory(saved.category);
          setSelectedThreatId(saved.id);
        } else if (selectedCrop && selectedThreatId === saved.id && !saved.crops.includes(selectedCrop)) {
          setSelectedThreatId(null);
        }
        setStatusBanner(
          isUk
            ? 'Зміни збережено у базі та доступні всім користувачам.'
            : 'Changes saved to cloud for all users.'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
          onQuotaExceeded?.();
        }
        setSaveError(
          isUk
            ? 'Не вдалося зберегти зміни. Перевірте підключення та права адміністратора.'
            : 'Failed to save changes. Please verify connection and admin permissions.'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [isAdmin, cloudUserUid, cloudEntries, selectedCrop, selectedThreatId, isUk, onQuotaExceeded]
  );

  const handleResetToDefault = useCallback(
    async (entryId: string) => {
      if (!isAdmin || !cloudUserUid) return;
      setIsSaving(true);
      setSaveError(null);
      try {
        await deleteCropReferenceEntry(entryId);
        setCloudEntries((prev) => {
          const next = { ...prev };
          delete next[entryId];
          return next;
        });
        setEditorState((prev) => ({ ...prev, isOpen: false }));
        setStatusBanner(
          isUk
            ? 'Запис повернуто до стандартного довідникового значення.'
            : 'Entry restored to built-in default.'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
          onQuotaExceeded?.();
        }
        setSaveError(
          isUk ? 'Не вдалося скинути запис.' : 'Failed to reset entry.'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [isAdmin, cloudUserUid, isUk, onQuotaExceeded]
  );

  const handleDeleteEntry = useCallback(
    async (entry: ResolvedCropThreatEntry) => {
      if (!isAdmin || !cloudUserUid) return;
      setIsSaving(true);
      setSaveError(null);
      try {
        if (entry.isCustom) {
          await deleteCropReferenceEntry(entry.id);
          setCloudEntries((prev) => {
            const next = { ...prev };
            delete next[entry.id];
            return next;
          });
        } else {
          const existsInCloud = Boolean(cloudEntries[entry.id]);
          const hidden = await saveCropReferenceEntry(
            cloudUserUid,
            {
              id: entry.id,
              category: entry.category,
              crops: [],
              nameUk: entry.nameUk,
              nameEn: entry.nameEn,
              latinName: entry.latinName,
              subTypeUk: entry.subTypeUk,
              subTypeEn: entry.subTypeEn,
              riskLevel: entry.riskLevel,
              descriptionUk: entry.descriptionUk,
              descriptionEn: entry.descriptionEn,
              identificationUk: entry.identificationUk,
              identificationEn: entry.identificationEn,
              differentialTipUk: entry.differentialTipUk,
              differentialTipEn: entry.differentialTipEn,
              activeIngredients: entry.activeIngredients,
              isCustom: false,
              isDeleted: true,
              fungicideControlKey: entry.fungicideControlKey,
              rotDetailKey: entry.rotDetailKey,
              insecticideControlKey: entry.insecticideControlKey,
              weedKeywords: entry.weedKeywords,
              imageDataUrls: entry.imageDataUrls,
              imageCaptions: entry.imageCaptions,
            },
            existsInCloud
          );
          setCloudEntries((prev) => ({ ...prev, [hidden.id]: hidden }));
        }
        setSelectedThreatId(null);
        setEditorState((prev) => ({ ...prev, isOpen: false }));
        setStatusBanner(
          entry.isCustom
            ? isUk
              ? 'Запис видалено з довідника.'
              : 'Entry deleted from reference.'
            : isUk
            ? 'Запис приховано з довідника.'
            : 'Entry hidden from reference.'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
          onQuotaExceeded?.();
        }
        setSaveError(
          isUk ? 'Не вдалося видалити запис.' : 'Failed to remove entry.'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [isAdmin, cloudUserUid, cloudEntries, isUk, onQuotaExceeded]
  );

  // =========================================================================
  // BREADCRUMBS & STATUS BANNER
  // =========================================================================
  const renderBreadcrumbs = () => (
    <>
      <nav
        aria-label={isUk ? 'Навігація по культурах' : 'Crops breadcrumb'}
        className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-4"
      >
        <button
          type="button"
          onClick={() => {
            setSelectedCrop(null);
            setSelectedCategory(null);
            setSelectedThreatId(null);
          }}
          className={`transition-colors ${
            selectedCrop
              ? 'hover:text-emerald-700 dark:hover:text-emerald-400 font-medium'
              : 'text-slate-900 dark:text-white font-semibold cursor-default'
          }`}
        >
          {isUk ? 'Культури' : 'Crops'}
        </button>

        {selectedCrop && (
          <>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">/</span>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setSelectedThreatId(null);
              }}
              className={`transition-colors ${
                selectedCategory
                  ? 'hover:text-emerald-700 dark:hover:text-emerald-400 font-medium'
                  : 'text-slate-900 dark:text-white font-semibold cursor-default'
              }`}
            >
              {t(selectedCrop)}
            </button>
          </>
        )}

        {selectedCrop && selectedCategory && (
          <>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">/</span>
            <button
              type="button"
              onClick={() => setSelectedThreatId(null)}
              className={`transition-colors ${
                selectedThreat
                  ? 'hover:text-emerald-700 dark:hover:text-emerald-400 font-medium'
                  : 'text-slate-900 dark:text-white font-semibold cursor-default'
              }`}
            >
              {categoryLabel(selectedCategory)}
            </button>
          </>
        )}

        {selectedThreat && (
          <>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">/</span>
            <span className="text-slate-900 dark:text-white font-semibold truncate max-w-[260px] sm:max-w-md">
              {isUk ? selectedThreat.nameUk : selectedThreat.nameEn}
            </span>
          </>
        )}
      </nav>

      {statusBanner && (
        <div className="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 text-base leading-none"
            aria-label={isUk ? 'Закрити' : 'Dismiss'}
          >
            ×
          </button>
        </div>
      )}
    </>
  );

  // =========================================================================
  // MAIN VIEW CONTENT
  // =========================================================================
  const renderPageContent = () => {
    // LEVEL 4: THREAT DETAIL VIEW
    if (selectedCrop && selectedCategory && selectedThreat) {
      const prevItem = selectedThreatIndex > 0 ? categoryThreats[selectedThreatIndex - 1] : null;
      const nextItem =
        selectedThreatIndex >= 0 && selectedThreatIndex < categoryThreats.length - 1
          ? categoryThreats[selectedThreatIndex + 1]
          : null;

      const accentTheme =
        selectedCategory === 'diseases'
          ? {
              badge: 'bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
              dot: 'bg-sky-500',
              codeBadge: 'bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30',
            }
          : selectedCategory === 'pests'
          ? {
              badge: 'bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
              dot: 'bg-rose-500',
              codeBadge: 'bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
            }
          : {
              badge: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
              dot: 'bg-amber-500',
              codeBadge: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
            };

      return (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {renderBreadcrumbs()}

          {/* Top Back + Admin Edit + Prev/Next Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <button
              type="button"
              onClick={() => setSelectedThreatId(null)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18233a] transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              <span>
                {isUk
                  ? `Назад до списку (${categoryLabel(selectedCategory).toLowerCase()})`
                  : `Back to ${categoryLabel(selectedCategory).toLowerCase()}`}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedThreat, 'photos')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-xs sm:text-sm font-semibold transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>
                      {selectedThreat.imageDataUrls && selectedThreat.imageDataUrls.length > 0
                        ? isUk
                          ? `Фото (${selectedThreat.imageDataUrls.length})`
                          : `Photos (${selectedThreat.imageDataUrls.length})`
                        : isUk
                        ? 'Додати фото'
                        : 'Add photo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedThreat, 'general')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                    <span>{isUk ? 'Редагувати' : 'Edit'}</span>
                  </button>
                </>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!prevItem}
                  onClick={() => prevItem && handleSelectThreat(prevItem.id)}
                  title={prevItem ? (isUk ? prevItem.nameUk : prevItem.nameEn) : undefined}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18233a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  ← {isUk ? 'Попередня' : 'Prev'}
                </button>
                <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums px-1.5">
                  {selectedThreatIndex + 1} / {categoryThreats.length}
                </span>
                <button
                  type="button"
                  disabled={!nextItem}
                  onClick={() => nextItem && handleSelectThreat(nextItem.id)}
                  title={nextItem ? (isUk ? nextItem.nameUk : nextItem.nameEn) : undefined}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18233a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {isUk ? 'Наступна' : 'Next'} →
                </button>
              </div>
            </div>
          </div>

          {/* Main Detail Card */}
          <article className="rounded-2xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            {/* Header */}
            <div className="p-5 sm:p-7 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0e1526]">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                  <span className="w-4 h-4 inline-flex items-center justify-center">{renderCropIcon(selectedCrop)}</span>
                  <span>{t(selectedCrop)}</span>
                </span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${accentTheme.badge}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${accentTheme.dot}`} />
                  <span>{isUk ? selectedThreat.subTypeUk : selectedThreat.subTypeEn}</span>
                </span>
                {(selectedThreat.category === 'pests' || selectedThreat.category === 'diseases') && (() => {
                  const zone = getEffectiveThreatHabitatZone(selectedThreat);
                  const zoneTone =
                    zone === 'soil'
                      ? 'text-amber-700 dark:text-amber-300'
                      : zone === 'both'
                      ? 'text-indigo-700 dark:text-indigo-300'
                      : 'text-emerald-700 dark:text-emerald-300';
                  return (
                    <span className={`text-xs font-semibold px-1 ${zoneTone}`}>
                      {getHabitatZoneLabel(zone, selectedThreat.category, language)}
                    </span>
                  );
                })()}
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${
                    selectedThreat.riskLevel === 'high'
                      ? 'bg-red-50 dark:bg-rose-500/15 text-red-700 dark:text-rose-300 border-red-200 dark:border-rose-500/30'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {selectedThreat.riskLevel === 'high'
                    ? isUk
                      ? 'Високий ризик втрат'
                      : 'High yield risk'
                    : isUk
                    ? 'Середній ризик'
                    : 'Moderate risk'}
                </span>
                {isAdmin && (selectedThreat.isCustom || selectedThreat.isOverridden) && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30">
                    {selectedThreat.isCustom
                      ? isUk
                        ? 'Додано адміністратором'
                        : 'Added by admin'
                      : isUk
                      ? 'Відредаговано адміністратором'
                      : 'Edited by admin'}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                {isUk ? selectedThreat.nameUk : selectedThreat.nameEn}
              </h1>
              {selectedThreat.latinName && (
                <p className="text-sm italic text-slate-500 dark:text-slate-400 mt-1">
                  {selectedThreat.latinName}
                </p>
              )}
            </div>

            <div className="p-5 sm:p-7 space-y-7">
              {/* Field Reference Photos Gallery */}
              {selectedThreat.imageDataUrls && selectedThreat.imageDataUrls.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {isUk ? 'Фото симптомів' : 'Reference photos'}
                    </h2>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      {isUk ? 'Натисніть на фото, щоб збільшити' : 'Click photo to enlarge'}
                    </span>
                  </div>
                  <div
                    className={`grid gap-3 ${
                      selectedThreat.imageDataUrls.length === 1
                        ? 'grid-cols-1'
                        : selectedThreat.imageDataUrls.length === 2
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-3'
                    }`}
                  >
                    {selectedThreat.imageDataUrls.map((photoUrl, idx) => {
                      const caption = selectedThreat.imageCaptions?.[idx]?.trim() || '';
                      return (
                        <button
                          key={`${idx}-${photoUrl.slice(-16)}`}
                          type="button"
                          onClick={() => setLightboxPhoto({ url: photoUrl, caption })}
                          className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192b] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          <div className="relative w-full overflow-hidden bg-slate-100 dark:bg-[#0d1424]">
                            <img
                              src={photoUrl}
                              alt={
                                caption ||
                                `${isUk ? selectedThreat.nameUk : selectedThreat.nameEn} — ${idx + 1}`
                              }
                              className={`w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                                selectedThreat.imageDataUrls!.length === 1
                                  ? 'max-h-80 sm:max-h-96'
                                  : 'h-48 sm:h-52'
                              }`}
                            />
                            <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-slate-950/65 text-white text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                              {isUk ? 'Збільшити' : 'Zoom'}
                            </span>
                          </div>
                          {caption && (
                            <div className="w-full px-3 py-2 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 border-t border-slate-100 dark:border-slate-800 leading-snug">
                              {caption}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 1. Description */}
              <section className="space-y-2.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 inline-flex items-center justify-center text-sm font-bold shrink-0">
                    1
                  </span>
                  <span>{isUk ? 'Опис' : 'Description'}</span>
                </h2>
                <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {isUk ? selectedThreat.descriptionUk : selectedThreat.descriptionEn}
                </p>
              </section>

              {/* 2. Identification */}
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 inline-flex items-center justify-center text-sm font-bold shrink-0">
                    2
                  </span>
                  <span>{isUk ? 'Як ідентифікувати в полі' : 'How to identify in the field'}</span>
                </h2>

                <ul className="space-y-2.5">
                  {(isUk ? selectedThreat.identificationUk : selectedThreat.identificationEn).map(
                    (sign, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0e1526] border border-slate-100 dark:border-slate-800/80 text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                      >
                        <span className="mt-0.5 w-5 h-5 rounded-full bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center shrink-0">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                        <span>{sign}</span>
                      </li>
                    )
                  )}
                </ul>

                {(isUk ? selectedThreat.differentialTipUk : selectedThreat.differentialTipEn) && (
                  <div className="rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 sm:p-4 flex items-start gap-3">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div className="text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed">
                      <span className="font-bold">
                        {isUk ? 'Діагностична порада: ' : 'Diagnostic tip: '}
                      </span>
                      <span>
                        {isUk ? selectedThreat.differentialTipUk : selectedThreat.differentialTipEn}
                      </span>
                    </div>
                  </div>
                )}
              </section>

              {/* 3. Effective Active Ingredients */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 inline-flex items-center justify-center text-sm font-bold shrink-0">
                      3
                    </span>
                    <span>
                      {isUk
                        ? 'Ефективні діючі речовини для боротьби'
                        : 'Effective active ingredients for control'}
                    </span>
                  </h2>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {isUk
                        ? 'Чергуйте класи FRAC / IRAC / HRAC проти резистентності'
                        : 'Rotate FRAC / IRAC / HRAC groups to prevent resistance'}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedThreat, 'activeIngredients')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors"
                      >
                        + {isUk ? 'Додати д.р.' : 'Add AI'}
                      </button>
                    )}
                  </div>
                </div>

                {effectiveActiveIngredients.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-sm text-slate-500 dark:text-slate-400">
                    {isUk
                      ? 'Перелік ефективних діючих речовин ще не заповнено.'
                      : 'No active ingredients listed yet.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {isAutoDerivedActiveIngredients && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        <span>
                          {isUk
                            ? 'Підібрано автоматично з бази препаратів програми'
                            : 'Auto-matched from app product database'}
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {effectiveActiveIngredients.map((ai, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e1526] p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white leading-snug">
                                {isUk ? ai.nameUk : ai.nameEn}
                              </div>
                              {ai.nameEn && ai.nameEn !== ai.nameUk && (
                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  {isUk ? ai.nameEn : ai.nameUk}
                                </div>
                              )}
                            </div>
                            {ai.groupCode && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold border whitespace-nowrap shrink-0 tabular-nums ${accentTheme.codeBadge}`}
                              >
                                {ai.groupCode}
                              </span>
                            )}
                          </div>
                          {(isUk ? ai.noteUk : ai.noteEn) && (
                            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed pt-1 border-t border-slate-100 dark:border-slate-800/80">
                              {isUk ? ai.noteUk : ai.noteEn}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* 4. Matching Products from the App's Live Catalog for this Crop */}
              {matchedCatalogProducts.length > 0 && (
                <section className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {isSelectedSoilPest
                          ? isUk
                            ? `Рекомендовані препарати для ґрунтового внесення (культура «${t(selectedCrop)}»)`
                            : `Recommended soil-application products (${t(selectedCrop)})`
                          : isUk
                          ? `Препарати в базі програми для культури «${t(selectedCrop)}»`
                          : `Catalog products in app for ${t(selectedCrop)}`}
                      </h3>
                      {isSelectedSoilPest && (
                        <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                          {isUk
                            ? 'Оскільки це ґрунтовий шкідник, підібрано препарати, які застосовуються у ґрунт (у рядок, заробка, крапельний полив / фертигація, пролив розсади або обробка бульб).'
                            : 'Because this is a soil pest, only soil-applicable products are recommended (in-furrow, soil incorporation, drip fertigation, seedling drench, or tuber treatment).'}
                        </p>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                      {matchedCatalogProducts.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {matchedCatalogProducts.map((prod) => {
                      const hasSoil = supportsSoilApplication(prod.soilApplication);
                      const methodsText =
                        hasSoil && prod.soilApplication?.methods?.length
                          ? prod.soilApplication.methods
                              .slice(0, 3)
                              .map((m) => getSoilMethodLabel(m, language, true))
                              .join(', ')
                          : '';

                      return (
                        <div
                          key={prod.productName}
                          className={`rounded-xl border px-3.5 py-2.5 flex flex-col justify-between gap-1.5 ${
                            isSelectedSoilPest
                              ? 'border-amber-200/90 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15'
                              : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1424]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-bold text-sm text-slate-900 dark:text-slate-100 leading-snug">
                                {prod.productName}
                              </span>
                              {prod.code && (
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                                  {prod.code}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                              {isUk ? prod.activeIngredient : prod.activeIngredientEN || prod.activeIngredient}
                            </div>
                          </div>

                          <div className="space-y-1 pt-1 border-t border-slate-200/60 dark:border-slate-800/80">
                            {hasSoil && prod.soilApplication && (
                              <div className="text-[11px] leading-snug">
                                <span className="font-semibold text-amber-800 dark:text-amber-300">
                                  {getSoilCapabilityShortLabel(prod.soilApplication.capability, language)}
                                </span>
                                {methodsText && (
                                  <span className="text-slate-600 dark:text-slate-400">
                                    {' · '}
                                    {methodsText}
                                  </span>
                                )}
                              </div>
                            )}
                            {prod.extraNote && (
                              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {prod.extraNote}
                              </div>
                            )}
                            {isSelectedSoilPest && prod.soilApplication?.soilNote && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug line-clamp-2">
                                {prod.soilApplication.soilNote}
                              </p>
                            )}
                            {prod.fromGeneralCatalog && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 italic">
                                {isUk
                                  ? 'Із загальної бази ґрунтових ЗЗР — перевірте реєстрацію на культурі'
                                  : 'From general soil catalog — verify crop registration'}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </article>
        </div>
      );
    }

    // LEVEL 3: LIST OF DISEASES / PESTS / WEEDS FOR SELECTED CROP
    if (selectedCrop && selectedCategory) {
      return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {renderBreadcrumbs()}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                aria-label={isUk ? 'Назад' : 'Back'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#18233a] transition-colors shrink-0"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-800 p-2 flex items-center justify-center shrink-0">
                {renderCropIcon(selectedCrop)}
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                  {t(selectedCrop)} — {categoryLabel(selectedCategory)}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {isUk
                    ? 'Оберіть позицію, щоб переглянути опис, ознаки ідентифікації та ефективні діючі речовини'
                    : 'Select an item to view description, identification signs, and effective active ingredients'}
                </p>
              </div>
            </div>

            {/* Quick Category Switcher */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0e1526] border border-slate-200/80 dark:border-slate-800 shrink-0 self-start sm:self-auto">
              {(['diseases', 'pests', 'weeds'] as CropThreatCategory[]).map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-white dark:bg-[#19243b] text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {categoryLabel(cat)}{' '}
                    <span className="opacity-70 tabular-nums">({categoryCounts[cat]})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search Input + Admin Add Button */}
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={threatSearch}
                onChange={(e) => setThreatSearch(e.target.value)}
                placeholder={
                  isUk
                    ? 'Пошук за назвою, латинською назвою або д.р.…'
                    : 'Search by name, Latin name, or active ingredient…'
                }
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => openCreateModal(selectedCategory)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs transition-colors shrink-0"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span>{addButtonLabelForCategory(selectedCategory)}</span>
              </button>
            )}
          </div>

          {/* Foliar / Soil / Combined Filter for Pests and Diseases */}
          {(selectedCategory === 'pests' || selectedCategory === 'diseases') && (
            <div className="mb-5 flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all' as const, label: isUk ? 'Усі' : 'All' },
                  {
                    key: 'foliar' as const,
                    label: isUk ? 'Листові' : 'Foliar',
                  },
                  {
                    key: 'soil' as const,
                    label: isUk ? 'Ґрунтові' : selectedCategory === 'pests' ? 'Soil' : 'Soil-borne',
                  },
                  {
                    key: 'both' as const,
                    label: isUk ? 'Листові + ґрунтові' : 'Foliar + soil',
                  },
                ]
              ).map((opt) => {
                const active = habitatFilter === opt.key;
                const optCount =
                  opt.key === 'all'
                    ? categoryThreats.length
                    : categoryThreats.filter(
                        (tItem) => getEffectiveThreatHabitatZone(tItem) === opt.key
                      ).length;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setHabitatFilter(opt.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? opt.key === 'soil'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : opt.key === 'foliar'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : opt.key === 'both'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-white dark:bg-[#11192b] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {opt.label}{' '}
                    <span className={`tabular-nums ${active ? 'opacity-85' : 'text-slate-400'}`}>
                      ({optCount})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Threats Cards Grid */}
          {filteredCategoryThreats.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192b] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {isUk ? 'Нічого не знайдено за вашим запитом.' : 'No items match your search.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCategoryThreats.map((item) => {
                const badgeColor =
                  selectedCategory === 'diseases'
                    ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30'
                    : selectedCategory === 'pests'
                    ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30'
                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30';

                return (
                  <div
                    key={item.id}
                    className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192b] hover:border-emerald-400 dark:hover:border-emerald-500/60 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectThreat(item.id)}
                      className="text-left p-5 flex-1 flex flex-col justify-between gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-2xl"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${badgeColor}`}>
                              {isUk ? item.subTypeUk : item.subTypeEn}
                            </span>
                            {(selectedCategory === 'pests' || selectedCategory === 'diseases') && (() => {
                              const zone = getEffectiveThreatHabitatZone(item);
                              const zoneTone =
                                zone === 'soil'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : zone === 'both'
                                  ? 'text-indigo-700 dark:text-indigo-300'
                                  : 'text-emerald-700 dark:text-emerald-300';
                              return (
                                <span className={`text-[11px] font-semibold ${zoneTone}`}>
                                  · {getHabitatZoneLabel(zone, selectedCategory, language, true)}
                                </span>
                              );
                            })()}
                            {isAdmin && (item.isCustom || item.isOverridden) && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30">
                                {item.isCustom
                                  ? isUk
                                    ? 'Додано'
                                    : 'Custom'
                                  : isUk
                                  ? 'Оновлено'
                                  : 'Edited'}
                              </span>
                            )}
                          </div>
                          {item.riskLevel === 'high' && (
                            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                              ● {isUk ? 'Високий ризик' : 'High risk'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div>
                              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                                {isUk ? item.nameUk : item.nameEn}
                              </h2>
                              {item.latinName && (
                                <p className="text-xs italic text-slate-400 dark:text-slate-500">
                                  {item.latinName}
                                </p>
                              )}
                            </div>

                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                              {isUk ? item.descriptionUk : item.descriptionEn}
                            </p>
                          </div>

                          {item.imageDataUrls && item.imageDataUrls.length > 0 && (
                            <img
                              src={item.imageDataUrls[0]}
                              alt={isUk ? item.nameUk : item.nameEn}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {(() => {
                            if (item.activeIngredients.length > 0) {
                              return isUk
                                ? `Діючих речовин: ${item.activeIngredients.length}`
                                : `Active ingredients: ${item.activeIngredients.length}`;
                            }
                            const autoMatchedCount = getMatchedCatalogProductsForThreat(
                              selectedCrop,
                              item
                            ).length;
                            if (autoMatchedCount > 0) {
                              return isUk
                                ? `Препаратів у базі: ${autoMatchedCount}`
                                : `Catalog products: ${autoMatchedCount}`;
                            }
                            return isUk ? 'Діючих речовин: 0' : 'Active ingredients: 0';
                          })()}
                        </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          <span>{isUk ? 'Детальніше' : 'Details'}</span>
                          <span aria-hidden="true">→</span>
                        </span>
                      </div>
                    </button>

                    {isAdmin && (
                      <div className="px-5 pb-3.5 -mt-1 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(item, 'photos');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <span>
                            {item.imageDataUrls && item.imageDataUrls.length > 0
                              ? `${isUk ? 'Фото' : 'Photos'} (${item.imageDataUrls.length})`
                              : isUk
                              ? '+ Фото'
                              : '+ Photo'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(item, 'general');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                          <span>{isUk ? 'Редагувати' : 'Edit'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    // LEVEL 2: CATEGORY SELECTION FOR SELECTED CROP (DISEASES / PESTS / WEEDS)
    if (selectedCrop && activeProfile) {
      const categories: Array<{
        id: CropThreatCategory;
        titleUk: string;
        titleEn: string;
        subtitleUk: string;
        subtitleEn: string;
        count: number;
        preview: string[];
        accentCard: string;
        accentIcon: string;
        icon: React.ReactNode;
      }> = [
        {
          id: 'diseases',
          titleUk: 'Хвороби',
          titleEn: 'Diseases',
          subtitleUk: 'Грибкові, ооміцетні, бактеріальні та ґрунтові інфекції культури',
          subtitleEn: 'Fungal, oomycete, bacterial, and soilborne diseases of this crop',
          count: categoryCounts.diseases,
          preview: getMergedCropThreatsByCategory(selectedCrop, 'diseases', cloudEntries)
            .slice(0, 4)
            .map((d) => (isUk ? d.nameUk : d.nameEn)),
          accentCard: 'hover:border-sky-400 dark:hover:border-sky-500/60',
          accentIcon:
            'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-200/80 dark:border-sky-500/30',
          icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
            </svg>
          ),
        },
        {
          id: 'pests',
          titleUk: 'Шкідники',
          titleEn: 'Pests',
          subtitleUk: 'Сисні, листогризучі, мінуючі, ґрунтові комахи та кліщі',
          subtitleEn: 'Sucking, defoliating, mining, soilborne insects, and mites',
          count: categoryCounts.pests,
          preview: getMergedCropThreatsByCategory(selectedCrop, 'pests', cloudEntries)
            .slice(0, 4)
            .map((p) => (isUk ? p.nameUk : p.nameEn)),
          accentCard: 'hover:border-rose-400 dark:hover:border-rose-500/60',
          accentIcon:
            'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-500/30',
          icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07M12 3a9 9 0 110 18 9 9 0 010-18z" />
            </svg>
          ),
        },
        {
          id: 'weeds',
          titleUk: 'Бур’яни',
          titleEn: 'Weeds',
          subtitleUk: 'Однорічні дводольні, злакові та багаторічні проблемні бур’яни',
          subtitleEn: 'Annual broadleaf, grass, and perennial problem weeds',
          count: categoryCounts.weeds,
          preview: getMergedCropThreatsByCategory(selectedCrop, 'weeds', cloudEntries)
            .slice(0, 4)
            .map((w) => (isUk ? w.nameUk : w.nameEn)),
          accentCard: 'hover:border-amber-400 dark:hover:border-amber-500/60',
          accentIcon:
            'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/30',
          icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
            </svg>
          ),
        },
      ];

      return (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {renderBreadcrumbs()}

          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCrop(null);
                setSelectedCategory(null);
                setSelectedThreatId(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18233a] transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              <span>{isUk ? 'Усі овочеві культури' : 'All vegetable crops'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openCreateModal('diseases')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-sm font-semibold transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  <span>{isUk ? 'Додати хворобу / шкідника / бур’ян' : 'Add threat entry'}</span>
                </button>
              )}

              {onOpenBuilderForCrop && (
                <button
                  type="button"
                  onClick={() => onOpenBuilderForCrop(selectedCrop)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs transition-colors"
                >
                  <span>{isUk ? 'Відкрити в конструкторі захисту' : 'Open in Protection Builder'}</span>
                  <span aria-hidden="true">→</span>
                </button>
              )}
            </div>
          </div>

          {/* Selected Crop Banner */}
          <div className="rounded-2xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 mb-6 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 p-3 flex items-center justify-center shrink-0">
              {renderCropIcon(selectedCrop)}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {isUk ? activeProfile.familyUk : activeProfile.familyEn}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                {t(selectedCrop)}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {isUk ? activeProfile.summaryUk : activeProfile.summaryEn}
              </p>
            </div>
          </div>

          {/* 3 Category Selection Cards */}
          <div className="mb-3">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {isUk ? 'Оберіть розділ для культури' : 'Choose a category'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                className={`group text-left rounded-2xl border-2 border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#11192b] ${cat.accentCard} hover:shadow-lg hover:-translate-y-0.5 p-5 sm:p-6 transition-all flex flex-col justify-between gap-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`w-12 h-12 rounded-xl border flex items-center justify-center ${cat.accentIcon}`}>
                      {cat.icon}
                    </div>
                    <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {cat.count}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                      {isUk ? cat.titleUk : cat.titleEn}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {isUk ? cat.subtitleUk : cat.subtitleEn}
                    </p>
                  </div>

                  <ul className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    {cat.preview.map((label) => (
                      <li
                        key={label}
                        className="text-xs text-slate-600 dark:text-slate-300 truncate flex items-center gap-1.5"
                      >
                        <span className="w-1 h-1 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
                        <span className="truncate">{label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                  <span>
                    {isUk ? `Відкрити перелік (${cat.count})` : `Open list (${cat.count})`}
                  </span>
                  <span aria-hidden="true">→</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    // LEVEL 1: LIST OF ALL VEGETABLE CROPS
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {renderBreadcrumbs()}

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {isUk ? 'Овочеві культури' : 'Vegetable Crops'}
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 max-w-2xl">
              {isUk
                ? 'Оберіть культуру, щоб переглянути хвороби, шкідників та бур’яни з описом, ознаками ідентифікації та ефективними діючими речовинами.'
                : 'Select a crop to explore its diseases, pests, and weeds with descriptions, field identification signs, and effective active ingredients.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => openCreateModal('diseases')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs transition-colors whitespace-nowrap"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span>{isUk ? 'Додати запис' : 'Add entry'}</span>
              </button>
            )}

            <div className="relative w-full md:w-72">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={cropSearch}
                onChange={(e) => setCropSearch(e.target.value)}
                placeholder={isUk ? 'Пошук культури…' : 'Search crop…'}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {filteredProfiles.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192b] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {isUk ? 'Культуру не знайдено.' : 'No crops found.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">
            {filteredProfiles.map((profile) => {
              const dCount = getMergedCropThreatsByCategory(profile.crop, 'diseases', cloudEntries).length;
              const pCount = getMergedCropThreatsByCategory(profile.crop, 'pests', cloudEntries).length;
              const wCount = getMergedCropThreatsByCategory(profile.crop, 'weeds', cloudEntries).length;

              return (
                <button
                  key={profile.crop}
                  type="button"
                  onClick={() => handleSelectCrop(profile.crop)}
                  className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192b] hover:border-emerald-400 dark:hover:border-emerald-500/60 hover:shadow-md hover:-translate-y-0.5 p-4 transition-all flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <div className="flex flex-col items-center text-center gap-2.5 pt-1">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                      {renderCropIcon(profile.crop)}
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors leading-tight">
                        {t(profile.crop)}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {(isUk ? profile.familyUk : profile.familyEn).split('(')[0].trim()}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-1 text-center text-[11px] tabular-nums">
                    <div className="rounded-md bg-sky-50/80 dark:bg-sky-500/10 py-1 text-sky-800 dark:text-sky-300 font-semibold" title={isUk ? 'Хвороби' : 'Diseases'}>
                      {dCount}
                      <span className="block text-[9px] font-normal opacity-80">{isUk ? 'хвор.' : 'dis.'}</span>
                    </div>
                    <div className="rounded-md bg-rose-50/80 dark:bg-rose-500/10 py-1 text-rose-800 dark:text-rose-300 font-semibold" title={isUk ? 'Шкідники' : 'Pests'}>
                      {pCount}
                      <span className="block text-[9px] font-normal opacity-80">{isUk ? 'шкід.' : 'pest'}</span>
                    </div>
                    <div className="rounded-md bg-amber-50/80 dark:bg-amber-500/10 py-1 text-amber-800 dark:text-amber-300 font-semibold" title={isUk ? 'Бур’яни' : 'Weeds'}>
                      {wCount}
                      <span className="block text-[9px] font-normal opacity-80">{isUk ? 'бур.' : 'weed'}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {renderPageContent()}

      {isAdmin && (
        <CropThreatEditorModal
          isOpen={editorState.isOpen}
          mode={editorState.mode}
          initialCategory={editorState.category}
          initialCrop={selectedCrop}
          initialEntry={editorState.entry}
          focusSection={editorState.focusSection}
          isSaving={isSaving}
          errorMessage={saveError}
          onClose={closeEditorModal}
          onSave={handleSaveEntry}
          onResetToDefault={handleResetToDefault}
          onDeleteEntry={handleDeleteEntry}
        />
      )}

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label={isUk ? 'Перегляд фото' : 'Photo preview'}
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label={isUk ? 'Закрити' : 'Close'}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-3 max-w-4xl w-full"
          >
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption || (isUk ? 'Збільшене фото' : 'Enlarged photo')}
              className={`max-w-full rounded-2xl shadow-2xl object-contain ${
                lightboxPhoto.caption ? 'max-h-[78vh]' : 'max-h-[88vh]'
              }`}
            />
            {lightboxPhoto.caption && (
              <p className="max-w-2xl px-4 py-2 rounded-xl bg-slate-900/85 border border-white/10 text-center text-sm text-white/95 leading-snug">
                {lightboxPhoto.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default CropsReferencePage;
