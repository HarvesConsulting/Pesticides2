import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CropType, CustomProductEntry } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  CloudCropReferenceEntry,
  CROP_REFERENCE_PROFILES,
  CropThreatCategory,
  deriveActiveIngredientsFromCatalogProducts,
  getEffectiveThreatHabitatZone,
  getHabitatZoneLabel,
  getMatchedCatalogProductsAcrossCrops,
  isBuiltInThreatId,
  ResolvedCropThreatEntry,
  ThreatHabitatZone,
} from '../data/cropsReferenceData';
import {
  buildCompiledThreatsCsv,
  buildCompiledThreatsJson,
  getCompiledProgramThreatCounts,
  getCompiledProgramThreats,
  getWeedLifeFormGroup,
  getWeedLifeFormLabel,
  UnifiedThreatDbMode,
  WeedLifeFormGroup,
} from '../data/programThreatsDatabase';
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

interface ThreatDatabaseViewProps {
  mode: UnifiedThreatDbMode;
  onSwitchMode: (nextMode: UnifiedThreatDbMode) => void;
  customProducts: CustomProductEntry[];
  isAdmin?: boolean;
  cloudUserUid?: string | null;
  onQuotaExceeded?: () => void;
  onOpenProductDb?: () => void;
}

type HabitatFilter = 'all' | ThreatHabitatZone;
type WeedGroupFilter = 'all' | WeedLifeFormGroup;
type RiskFilter = 'all' | 'high' | 'medium';

function triggerBrowserFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ThreatDatabaseView: React.FC<ThreatDatabaseViewProps> = ({
  mode,
  onSwitchMode,
  customProducts,
  isAdmin = false,
  cloudUserUid = null,
  onQuotaExceeded,
  onOpenProductDb,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [cloudEntries, setCloudEntries] = useState<Record<string, CloudCropReferenceEntry>>({});
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [habitatFilter, setHabitatFilter] = useState<HabitatFilter>('all');
  const [weedGroupFilter, setWeedGroupFilter] = useState<WeedGroupFilter>('all');
  const [cropFilter, setCropFilter] = useState<'all' | CropType>('all');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption: string } | null>(null);

  const [editorState, setEditorState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    entry: ResolvedCropThreatEntry | null;
    focusSection: 'general' | 'activeIngredients' | 'photos';
  }>({
    isOpen: false,
    mode: 'create',
    entry: null,
    focusSection: 'general',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Reset sub-filters when switching database modes
  useEffect(() => {
    setHabitatFilter('all');
    setWeedGroupFilter('all');
    setCropFilter('all');
    setRiskFilter('all');
    setSearchQuery('');
    setExpandedIds({});
  }, [mode]);

  // Fetch cloud overrides & custom entries when signed in
  useEffect(() => {
    if (!cloudUserUid) {
      setCloudEntries({});
      return;
    }
    let cancelled = false;
    setIsLoadingCloud(true);
    fetchCropReferenceEntries()
      .then((entries) => {
        if (!cancelled) setCloudEntries(entries);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
          onQuotaExceeded?.();
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCloud(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cloudUserUid, onQuotaExceeded]);

  useEffect(() => {
    if (!statusBanner) return;
    const timer = window.setTimeout(() => setStatusBanner(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusBanner]);

  const effectiveCropData = useMemo(
    () => getEffectiveCropData(customProducts),
    [customProducts]
  );

  const tabCounts = useMemo(
    () => getCompiledProgramThreatCounts(cloudEntries, effectiveCropData),
    [cloudEntries, effectiveCropData]
  );

  const allEntries = useMemo(
    () => getCompiledProgramThreats(mode, cloudEntries, effectiveCropData),
    [mode, cloudEntries, effectiveCropData]
  );

  const counts = useMemo(() => {
    let foliar = 0;
    let soil = 0;
    let both = 0;
    let high = 0;
    let annualBroadleaf = 0;
    let annualGrass = 0;
    let perennial = 0;

    for (const item of allEntries) {
      if (item.riskLevel === 'high') high += 1;
      if (item.category === 'weeds') {
        const g = getWeedLifeFormGroup(item);
        if (g === 'annualGrass') annualGrass += 1;
        else if (g === 'perennial') perennial += 1;
        else annualBroadleaf += 1;
      } else {
        const zone = getEffectiveThreatHabitatZone(item);
        if (zone === 'foliar') foliar += 1;
        else if (zone === 'soil') soil += 1;
        else both += 1;
      }
    }

    return {
      total: allEntries.length,
      foliar,
      soil,
      both,
      high,
      annualBroadleaf,
      annualGrass,
      perennial,
    };
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEntries.filter((item) => {
      if (mode === 'pests' || mode === 'diseases') {
        const zone = getEffectiveThreatHabitatZone(item);
        if (habitatFilter !== 'all' && zone !== habitatFilter) return false;
      } else if (mode === 'weeds') {
        const group = getWeedLifeFormGroup(item);
        if (weedGroupFilter !== 'all' && group !== weedGroupFilter) return false;
      }
      if (cropFilter !== 'all' && !item.crops.includes(cropFilter)) return false;
      if (riskFilter !== 'all' && item.riskLevel !== riskFilter) return false;
      if (!q) return true;
      const nameUk = item.nameUk.toLowerCase();
      const nameEn = item.nameEn.toLowerCase();
      const latin = (item.latinName || '').toLowerCase();
      const subType = `${item.subTypeUk} ${item.subTypeEn}`.toLowerCase();
      const desc = `${item.descriptionUk} ${item.descriptionEn}`.toLowerCase();
      const aiText = item.activeIngredients
        .map((a) => `${a.nameUk} ${a.nameEn} ${a.groupCode || ''}`.toLowerCase())
        .join(' ');
      const cropNames = item.crops.map((c) => t(c).toLowerCase()).join(' ');
      return (
        nameUk.includes(q) ||
        nameEn.includes(q) ||
        latin.includes(q) ||
        subType.includes(q) ||
        desc.includes(q) ||
        aiText.includes(q) ||
        cropNames.includes(q)
      );
    });
  }, [allEntries, mode, habitatFilter, weedGroupFilter, cropFilter, riskFilter, searchQuery, t]);

  const matchedProductsByThreatId = useMemo(() => {
    const map: Record<string, ReturnType<typeof getMatchedCatalogProductsAcrossCrops>> = {};
    for (const entry of filteredEntries) {
      map[entry.id] = getMatchedCatalogProductsAcrossCrops(entry, effectiveCropData);
    }
    return map;
  }, [filteredEntries, effectiveCropData]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allExpanded =
    filteredEntries.length > 0 && filteredEntries.every((item) => Boolean(expandedIds[item.id]));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const item of filteredEntries) {
      next[item.id] = true;
    }
    setExpandedIds(next);
  };

  const handleExportCsv = useCallback(() => {
    const csv = buildCompiledThreatsCsv(
      filteredEntries,
      matchedProductsByThreatId,
      language,
      (crop) => t(crop)
    );
    const suffix = mode === 'all' ? 'all-threats' : mode;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerBrowserFileDownload(csv, `program-database-${suffix}-${dateStamp}.csv`, 'text/csv;charset=utf-8;');
    setStatusBanner(
      isUk
        ? `Експортовано ${filteredEntries.length} записів у CSV.`
        : `Exported ${filteredEntries.length} records to CSV.`
    );
  }, [filteredEntries, matchedProductsByThreatId, language, t, mode, isUk]);

  const handleExportJson = useCallback(() => {
    const json = buildCompiledThreatsJson(
      filteredEntries,
      matchedProductsByThreatId,
      language,
      (crop) => t(crop)
    );
    const suffix = mode === 'all' ? 'all-threats' : mode;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerBrowserFileDownload(json, `program-database-${suffix}-${dateStamp}.json`, 'application/json;charset=utf-8;');
    setStatusBanner(
      isUk
        ? `Експортовано ${filteredEntries.length} записів у JSON.`
        : `Exported ${filteredEntries.length} records to JSON.`
    );
  }, [filteredEntries, matchedProductsByThreatId, language, t, mode, isUk]);

  const openCreateModal = useCallback(() => {
    setSaveError(null);
    setEditorState({
      isOpen: true,
      mode: 'create',
      entry: null,
      focusSection: 'general',
    });
  }, []);

  const openEditModal = useCallback(
    (
      entry: ResolvedCropThreatEntry,
      focusSection: 'general' | 'activeIngredients' | 'photos' = 'general'
    ) => {
      setSaveError(null);
      setEditorState({
        isOpen: true,
        mode: 'edit',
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
      if (!isAdmin || !cloudUserUid) {
        setSaveError(
          isUk
            ? 'Увійдіть як адміністратор, щоб зберігати зміни у хмарну базу.'
            : 'Sign in as administrator to save changes.'
        );
        return;
      }
      setIsSaving(true);
      setSaveError(null);
      try {
        const existsInCloud = Boolean(input.id && cloudEntries[input.id]);
        const saved = await saveCropReferenceEntry(cloudUserUid, input, existsInCloud);
        setCloudEntries((prev) => ({ ...prev, [saved.id]: saved }));
        setEditorState((prev) => ({ ...prev, isOpen: false }));
        setExpandedIds((prev) => ({ ...prev, [saved.id]: true }));
        setStatusBanner(
          editorState.mode === 'create'
            ? isUk
              ? `Запис «${saved.nameUk}» додано до бази даних.`
              : `Entry "${saved.nameEn}" added to the database.`
            : isUk
            ? `Зміни для «${saved.nameUk}» збережено.`
            : `Changes saved for "${saved.nameEn}".`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
          onQuotaExceeded?.();
        }
        setSaveError(msg || (isUk ? 'Не вдалося зберегти зміни.' : 'Failed to save changes.'));
      } finally {
        setIsSaving(false);
      }
    },
    [isAdmin, cloudUserUid, cloudEntries, editorState.mode, isUk, onQuotaExceeded]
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
          isUk ? 'Запис повернуто до стандартної версії.' : 'Entry restored to default.'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setSaveError(msg || (isUk ? 'Не вдалося скинути зміни.' : 'Failed to restore default.'));
      } finally {
        setIsSaving(false);
      }
    },
    [isAdmin, cloudUserUid, isUk]
  );

  const handleDeleteEntry = useCallback(
    async (entry: ResolvedCropThreatEntry) => {
      if (!isAdmin || !cloudUserUid) return;
      setIsSaving(true);
      setSaveError(null);
      try {
        if (isBuiltInThreatId(entry.id) || entry.id.startsWith('weed_')) {
          const existsInCloud = Boolean(cloudEntries[entry.id]);
          const saved = await saveCropReferenceEntry(
            cloudUserUid,
            {
              id: entry.id,
              category: entry.category,
              habitatZone: getEffectiveThreatHabitatZone(entry),
              crops: entry.crops,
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
            },
            existsInCloud
          );
          setCloudEntries((prev) => ({ ...prev, [saved.id]: saved }));
        } else {
          await deleteCropReferenceEntry(entry.id);
          setCloudEntries((prev) => {
            const next = { ...prev };
            delete next[entry.id];
            return next;
          });
        }
        setEditorState((prev) => ({ ...prev, isOpen: false }));
        setStatusBanner(
          isUk
            ? `Запис «${entry.nameUk}» видалено з бази.`
            : `Entry "${entry.nameEn}" removed from database.`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setSaveError(msg || (isUk ? 'Не вдалося видалити запис.' : 'Failed to delete entry.'));
      } finally {
        setIsSaving(false);
      }
    },
    [isAdmin, cloudUserUid, cloudEntries, isUk]
  );

  const isAll = mode === 'all';
  const isPests = mode === 'pests';
  const isDiseases = mode === 'diseases';
  const isWeeds = mode === 'weeds';

  const titleText = isAll
    ? isUk
      ? 'Зведена база: хвороби, шкідники та бур’яни'
      : 'Complete Threats Database: Diseases, Pests & Weeds'
    : isPests
    ? isUk
      ? 'База даних шкідників'
      : 'Pests Database'
    : isDiseases
    ? isUk
      ? 'База даних хвороб'
      : 'Diseases Database'
    : isUk
    ? 'База даних бур’янів'
    : 'Weeds Database';

  const subtitleText = isAll
    ? isUk
      ? 'Повна база всіх хвороб, шкідників і бур’янів, зібрана з довідників культур, матриць фунгіцидів, інсектицидів і спектрів гербіцидів програми.'
      : 'Complete unified catalog of all diseases, pests, and weeds compiled across crop references, fungicide/insecticide matrices, and herbicide spectra.'
    : isPests
    ? isUk
      ? 'Класифікація овочевих шкідників на листових, ґрунтових та змішаних із діагностикою й ефективними препаратами.'
      : 'Vegetable pests classified as foliar, soil-dwelling, or combined with diagnostics and effective products.'
    : isDiseases
    ? isUk
      ? 'Класифікація хвороб овочевих культур на листові, ґрунтові (кореневі) та змішані з переліком діючих речовин і фунгіцидів.'
      : 'Vegetable diseases classified as foliar, soil/root-borne, or combined with effective active ingredients and fungicides.'
    : isUk
    ? 'Усі види бур’янів, зібрані зі спектрів гербіцидів та довідника культур програми: біогрупи, діагностика й чутливі препарати.'
    : 'All weed species compiled from the program’s herbicide spectra and crop references, grouped by biology with matching herbicides.';

  const habitatOptions: Array<{ key: HabitatFilter; label: string; count: number }> = [
    { key: 'all', label: isUk ? 'Усі' : 'All', count: counts.total },
    { key: 'foliar', label: isUk ? 'Листові' : 'Foliar', count: counts.foliar },
    {
      key: 'soil',
      label: isPests ? (isUk ? 'Ґрунтові' : 'Soil') : isUk ? 'Ґрунтові' : 'Soil-borne',
      count: counts.soil,
    },
    { key: 'both', label: isUk ? 'Листові + ґрунтові' : 'Foliar + soil', count: counts.both },
  ];

  const weedGroupOptions: Array<{ key: WeedGroupFilter; label: string; count: number }> = [
    { key: 'all', label: isUk ? 'Усі бур’яни' : 'All weeds', count: counts.total },
    {
      key: 'annualBroadleaf',
      label: isUk ? 'Однорічні дводольні' : 'Annual broadleaves',
      count: counts.annualBroadleaf,
    },
    {
      key: 'annualGrass',
      label: isUk ? 'Однорічні злакові' : 'Annual grasses',
      count: counts.annualGrass,
    },
    {
      key: 'perennial',
      label: isUk ? 'Багаторічні / дворічні' : 'Perennials / biennials',
      count: counts.perennial,
    },
  ];

  const getCategoryLabel = (cat: CropThreatCategory): string => {
    if (cat === 'diseases') return isUk ? 'Хвороба' : 'Disease';
    if (cat === 'pests') return isUk ? 'Шкідник' : 'Pest';
    return isUk ? 'Бур’ян' : 'Weed';
  };

  const getCategoryTextTone = (cat: CropThreatCategory): string => {
    if (cat === 'diseases') return 'text-rose-700 dark:text-rose-300';
    if (cat === 'pests') return 'text-amber-700 dark:text-amber-300';
    return 'text-emerald-700 dark:text-emerald-300';
  };

  const getZoneTextTone = (zone: ThreatHabitatZone): string => {
    if (zone === 'soil') return 'text-amber-700 dark:text-amber-300';
    if (zone === 'both') return 'text-indigo-700 dark:text-indigo-300';
    return 'text-emerald-700 dark:text-emerald-300';
  };

  const getWeedGroupTextTone = (group: WeedLifeFormGroup): string => {
    if (group === 'perennial') return 'text-amber-700 dark:text-amber-300';
    if (group === 'annualGrass') return 'text-sky-700 dark:text-sky-300';
    return 'text-emerald-700 dark:text-emerald-300';
  };

  const createModalInitialCategory: CropThreatCategory =
    mode === 'pests' ? 'pests' : mode === 'weeds' ? 'weeds' : 'diseases';

  return (
    <div className="space-y-5">
      {/* Header & Mode Switcher */}
      <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
                {titleText}
              </h2>
              {isLoadingCloud && (
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  {isUk ? 'Синхронізація…' : 'Syncing…'}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl leading-relaxed">
              {subtitleText}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Segmented Mode Switcher: All / Diseases / Pests / Weeds */}
            <div
              className="inline-flex flex-wrap items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0b1220] border border-slate-200/80 dark:border-slate-800"
              role="tablist"
              aria-label={isUk ? 'Вибір бази даних' : 'Select database'}
            >
              {(
                [
                  { id: 'all', label: isUk ? 'Усі' : 'All', count: tabCounts.total },
                  { id: 'diseases', label: isUk ? 'Хвороби' : 'Diseases', count: tabCounts.diseases },
                  { id: 'pests', label: isUk ? 'Шкідники' : 'Pests', count: tabCounts.pests },
                  { id: 'weeds', label: isUk ? 'Бур’яни' : 'Weeds', count: tabCounts.weeds },
                ] as Array<{ id: UnifiedThreatDbMode; label: string; count: number }>
              ).map((tab) => {
                const selected = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => onSwitchMode(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-white dark:bg-[#19243b] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                      ({tab.count})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Export Controls */}
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredEntries.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162038] hover:border-emerald-500 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
                title={isUk ? 'Завантажити базу у форматі CSV для Excel' : 'Download database as CSV'}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4"
                  />
                </svg>
                <span>{isUk ? 'CSV' : 'CSV'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                disabled={filteredEntries.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162038] hover:border-emerald-500 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
                title={isUk ? 'Завантажити базу у форматі JSON' : 'Download database as JSON'}
              >
                <span>JSON</span>
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span>
                  {isPests
                    ? isUk
                      ? 'Додати шкідника'
                      : 'Add pest'
                    : isDiseases
                    ? isUk
                      ? 'Додати хворобу'
                      : 'Add disease'
                    : isWeeds
                    ? isUk
                      ? 'Додати бур’ян'
                      : 'Add weed'
                    : isUk
                    ? 'Додати запис'
                    : 'Add entry'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Unboxed Tabular Metrics Strip */}
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-5 gap-4">
          {isAll ? (
            <>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Усього в базі' : 'Total compiled'}
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {tabCounts.total}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Хвороби' : 'Diseases'}
                </div>
                <div className="text-xl font-bold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                  {tabCounts.diseases}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Шкідники' : 'Pests'}
                </div>
                <div className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                  {tabCounts.pests}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Бур’яни' : 'Weeds'}
                </div>
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                  {tabCounts.weeds}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Високий ризик втрат' : 'High yield risk'}
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {counts.high}
                </div>
              </div>
            </>
          ) : isWeeds ? (
            <>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Усього бур’янів' : 'Total weeds'}
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {counts.total}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Однорічні дводольні' : 'Annual broadleaves'}
                </div>
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                  {counts.annualBroadleaf}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Однорічні злакові' : 'Annual grasses'}
                </div>
                <div className="text-xl font-bold text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">
                  {counts.annualGrass}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Багаторічні / дворічні' : 'Perennials / biennials'}
                </div>
                <div className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                  {counts.perennial}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Високий ризик втрат' : 'High yield risk'}
                </div>
                <div className="text-xl font-bold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                  {counts.high}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Усього в базі' : 'Total entries'}
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {counts.total}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isPests
                    ? isUk
                      ? 'Листові шкідники'
                      : 'Foliar pests'
                    : isUk
                    ? 'Листові хвороби'
                    : 'Foliar diseases'}
                </div>
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                  {counts.foliar}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isPests
                    ? isUk
                      ? 'Ґрунтові шкідники'
                      : 'Soil pests'
                    : isUk
                    ? 'Ґрунтові хвороби'
                    : 'Soil diseases'}
                </div>
                <div className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                  {counts.soil}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Листові + ґрунтові' : 'Combined'}
                </div>
                <div className="text-xl font-bold text-indigo-700 dark:text-indigo-300 tabular-nums mt-0.5">
                  {counts.both}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk ? 'Високий ризик втрат' : 'High yield risk'}
                </div>
                <div className="text-xl font-bold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                  {counts.high}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Transient status banner */}
      {statusBanner && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
          >
            {isUk ? 'Закрити' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Interactive Sub-classification Filter */}
          {isWeeds ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {weedGroupOptions.map((opt) => {
                const active = weedGroupFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setWeedGroupFilter(opt.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? opt.key === 'perennial'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : opt.key === 'annualGrass'
                          ? 'bg-sky-600 text-white border-sky-600'
                          : opt.key === 'annualBroadleaf'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-white dark:bg-[#0d1424] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`ml-1.5 tabular-nums ${
                        active ? 'opacity-85' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : isPests || isDiseases ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {habitatOptions.map((opt) => {
                const active = habitatFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setHabitatFilter(opt.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? opt.key === 'soil'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : opt.key === 'foliar'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : opt.key === 'both'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-white dark:bg-[#0d1424] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`ml-1.5 tabular-nums ${
                        active ? 'opacity-85' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
              {isUk
                ? `Показано записів: ${filteredEntries.length} із ${allEntries.length}`
                : `Showing ${filteredEntries.length} of ${allEntries.length} records`}
            </div>
          )}

          <button
            type="button"
            onClick={toggleExpandAll}
            disabled={filteredEntries.length === 0}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            {allExpanded
              ? isUk
                ? 'Згорнути всі картки'
                : 'Collapse all'
              : isUk
              ? 'Розгорнути всі картки'
              : 'Expand all'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className="md:col-span-6 relative">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAll
                  ? isUk
                    ? 'Пошук хвороби, шкідника чи бур’яну за назвою, латиною, культурою або д.р.…'
                    : 'Search disease, pest, or weed by name, Latin name, crop, or active ingredient…'
                  : isPests
                  ? isUk
                    ? 'Пошук шкідника за назвою, латиною, культурою або д.р.…'
                    : 'Search pest by name, Latin name, crop, or active ingredient…'
                  : isDiseases
                  ? isUk
                    ? 'Пошук хвороби за назвою, латиною, культурою або д.р.…'
                    : 'Search disease by name, Latin name, crop, or active ingredient…'
                  : isUk
                  ? 'Пошук бур’яну за назвою, латиною, культурою або гербіцидом…'
                  : 'Search weed by name, Latin name, crop, or herbicide…'
              }
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0d1424] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Crop Select */}
          <div className="md:col-span-4">
            <select
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value as 'all' | CropType)}
              aria-label={isUk ? 'Фільтр за культурою' : 'Filter by crop'}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0d1424] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">{isUk ? 'Усі овочеві культури' : 'All vegetable crops'}</option>
              {CROP_REFERENCE_PROFILES.map((profile) => (
                <option key={profile.crop} value={profile.crop}>
                  {t(profile.crop)}
                </option>
              ))}
            </select>
          </div>

          {/* Risk Select */}
          <div className="md:col-span-2">
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as RiskFilter)}
              aria-label={isUk ? 'Рівень ризику' : 'Risk level'}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0d1424] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">{isUk ? 'Будь-який ризик' : 'Any risk'}</option>
              <option value="high">{isUk ? 'Високий ризик' : 'High risk'}</option>
              <option value="medium">{isUk ? 'Середній ризик' : 'Medium risk'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Database Table */}
      <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden">
        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {isUk
                ? 'За вибраними фільтрами записів не знайдено.'
                : 'No records match the current filters.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setHabitatFilter('all');
                setWeedGroupFilter('all');
                setCropFilter('all');
                setRiskFilter('all');
                setSearchQuery('');
              }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {isUk ? 'Скинути фільтри' : 'Reset filters'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0d1424] text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-2 w-10" aria-label={isUk ? 'Розгорнути' : 'Expand'} />
                  <th className="py-3 px-3 min-w-[230px]">
                    {isAll
                      ? isUk
                        ? 'Об’єкт та латинська назва'
                        : 'Organism & Latin name'
                      : isPests
                      ? isUk
                        ? 'Шкідник та латинська назва'
                        : 'Pest & Latin name'
                      : isDiseases
                      ? isUk
                        ? 'Хвороба та збудник'
                        : 'Disease & pathogen'
                      : isUk
                      ? 'Бур’ян та латинська назва'
                      : 'Weed & Latin name'}
                  </th>
                  <th className="py-3 px-3 min-w-[180px]">
                    {isUk ? 'Класифікація та група' : 'Classification & group'}
                  </th>
                  <th className="py-3 px-3 min-w-[180px]">
                    {isUk ? 'Уражувані культури' : 'Affected crops'}
                  </th>
                  <th className="py-3 px-3 min-w-[150px]">
                    {isUk ? 'Захист у програмі' : 'Catalog protection'}
                  </th>
                  <th className="py-3 pl-3 pr-4 text-right min-w-[110px]">
                    {isUk ? 'Дії' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredEntries.map((entry) => {
                  const isEntryWeed = entry.category === 'weeds';
                  const zone = getEffectiveThreatHabitatZone(entry);
                  const weedGroup = isEntryWeed ? getWeedLifeFormGroup(entry) : null;
                  const isExpanded = Boolean(expandedIds[entry.id]);
                  const matchedProducts = matchedProductsByThreatId[entry.id] || [];
                  const effectiveAis =
                    entry.activeIngredients.length > 0
                      ? entry.activeIngredients
                      : matchedProducts.length > 0
                      ? deriveActiveIngredientsFromCatalogProducts(entry.category, matchedProducts, 10)
                      : [];
                  const soilCapableProductCount = matchedProducts.filter((p) =>
                    supportsSoilApplication(p.soilApplication)
                  ).length;

                  const cropsPreview = entry.crops.slice(0, 4).map((c) => t(c));
                  const extraCropsCount = Math.max(0, entry.crops.length - cropsPreview.length);

                  return (
                    <React.Fragment key={entry.id}>
                      <tr
                        onClick={() => toggleExpand(entry.id)}
                        className={`transition-colors cursor-pointer ${
                          isExpanded
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2 align-top">
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-400 dark:text-slate-500 transition-transform ${
                              isExpanded ? 'rotate-90 text-emerald-700 dark:text-emerald-400' : ''
                            }`}
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="w-4 h-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth="2.2"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                            </svg>
                          </span>
                        </td>

                        {/* Name + Latin + Unboxed Metadata */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                            {isUk ? entry.nameUk : entry.nameEn}
                          </div>
                          {entry.latinName && (
                            <div className="text-xs italic text-slate-500 dark:text-slate-400 mt-0.5">
                              {entry.latinName}
                            </div>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            {isAll && (
                              <>
                                <span className={`font-semibold ${getCategoryTextTone(entry.category)}`}>
                                  {getCategoryLabel(entry.category)}
                                </span>
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                              </>
                            )}
                            <span
                              className={
                                entry.riskLevel === 'high'
                                  ? 'font-semibold text-rose-700 dark:text-rose-300'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {entry.riskLevel === 'high'
                                ? isUk
                                  ? 'Високий ризик'
                                  : 'High risk'
                                : isUk
                                ? 'Середній ризик'
                                : 'Medium risk'}
                            </span>
                            {entry.imageDataUrls && entry.imageDataUrls.length > 0 && (
                              <>
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                                  {isUk
                                    ? `Фото: ${entry.imageDataUrls.length}`
                                    : `Photos: ${entry.imageDataUrls.length}`}
                                </span>
                              </>
                            )}
                            {isAdmin && (entry.isCustom || entry.isOverridden) && (
                              <>
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-indigo-600 dark:text-indigo-300 font-medium">
                                  {entry.isCustom
                                    ? isUk
                                      ? 'Додано адміном'
                                      : 'Custom'
                                    : isUk
                                    ? 'Оновлено адміном'
                                    : 'Edited'}
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Classification + Subtype */}
                        <td className="py-3.5 px-3 align-top">
                          {isEntryWeed && weedGroup ? (
                            <div
                              className={`font-semibold text-xs sm:text-[13px] ${getWeedGroupTextTone(
                                weedGroup
                              )}`}
                            >
                              {getWeedLifeFormLabel(weedGroup, language)}
                            </div>
                          ) : (
                            <div
                              className={`font-semibold text-xs sm:text-[13px] ${getZoneTextTone(
                                zone
                              )}`}
                            >
                              {getHabitatZoneLabel(zone, entry.category, language)}
                            </div>
                          )}
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {isUk ? entry.subTypeUk : entry.subTypeEn}
                          </div>
                        </td>

                        {/* Affected Crops */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                            {cropsPreview.join(', ')}
                            {extraCropsCount > 0 && (
                              <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                                {' '}
                                +{extraCropsCount}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
                            {isUk
                              ? `Культур: ${entry.crops.length}`
                              : `Crops: ${entry.crops.length}`}
                          </div>
                        </td>

                        {/* Effective Active Ingredients & Catalog Products */}
                        <td className="py-3.5 px-3 align-top">
                          <div className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 tabular-nums">
                            {isUk
                              ? `Діючих речовин: ${effectiveAis.length}`
                              : `Active ingredients: ${effectiveAis.length}`}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {isUk
                              ? `Препаратів у базі: ${matchedProducts.length}`
                              : `Catalog products: ${matchedProducts.length}`}
                          </div>
                          {!isEntryWeed && zone !== 'foliar' && soilCapableProductCount > 0 && (
                            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums">
                              {isUk
                                ? `Із ґрунтовим внесенням: ${soilCapableProductCount}`
                                : `Soil-applicable: ${soilCapableProductCount}`}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td
                          className="py-3.5 pl-3 pr-4 align-top text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleExpand(entry.id)}
                              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              {isExpanded
                                ? isUk
                                  ? 'Згорнути'
                                  : 'Hide'
                                : isUk
                                ? 'Деталі'
                                : 'Details'}
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openEditModal(entry, 'general')}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162038] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                              >
                                {isUk ? 'Ред.' : 'Edit'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Diagnostic Passport */}
                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-[#0c1322]">
                          <td colSpan={6} className="p-4 sm:p-6">
                            <div className="space-y-5">
                              {/* Top bar inside expanded row */}
                              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                                  <span className={`font-semibold ${getCategoryTextTone(entry.category)}`}>
                                    {getCategoryLabel(entry.category)}
                                  </span>
                                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                    ·
                                  </span>
                                  {isEntryWeed && weedGroup ? (
                                    <span className={`font-semibold ${getWeedGroupTextTone(weedGroup)}`}>
                                      {getWeedLifeFormLabel(weedGroup, language)}
                                    </span>
                                  ) : (
                                    <span className={`font-semibold ${getZoneTextTone(zone)}`}>
                                      {getHabitatZoneLabel(zone, entry.category, language)}
                                    </span>
                                  )}
                                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                    ·
                                  </span>
                                  <span>{isUk ? entry.subTypeUk : entry.subTypeEn}</span>
                                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                    ·
                                  </span>
                                  <span>
                                    {isUk ? 'Культури: ' : 'Crops: '}
                                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                                      {entry.crops.map((c) => t(c)).join(', ')}
                                    </span>
                                  </span>
                                </div>
                                {isAdmin && (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(entry, 'photos')}
                                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-400 transition-colors cursor-pointer"
                                    >
                                      {isUk ? 'Фото' : 'Photos'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(entry, 'activeIngredients')}
                                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-400 transition-colors cursor-pointer"
                                    >
                                      {isUk ? 'Діючі речовини' : 'Active ingredients'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(entry, 'general')}
                                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                      {isUk ? 'Редагувати запис' : 'Edit entry'}
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Description & Field Identification */}
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <div className="lg:col-span-5 space-y-3">
                                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    {isUk ? 'Біологія та шкодочинність' : 'Biology & impact'}
                                  </h4>
                                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                    {isUk ? entry.descriptionUk : entry.descriptionEn}
                                  </p>
                                  {(isUk ? entry.differentialTipUk : entry.differentialTipEn) && (
                                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs sm:text-[13px] text-amber-900 dark:text-amber-200 leading-relaxed">
                                      <span className="font-bold">
                                        {isUk ? 'Діагностична порада: ' : 'Diagnostic tip: '}
                                      </span>
                                      <span>
                                        {isUk ? entry.differentialTipUk : entry.differentialTipEn}
                                      </span>
                                    </div>
                                  )}
                                </div>

                                <div className="lg:col-span-7 space-y-2.5">
                                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    {isUk
                                      ? 'Ознаки ідентифікації в полі'
                                      : 'Field identification signs'}
                                  </h4>
                                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200 list-disc pl-4">
                                    {(isUk ? entry.identificationUk : entry.identificationEn).map(
                                      (sign, idx) => (
                                        <li key={idx} className="leading-relaxed">
                                          {sign}
                                        </li>
                                      )
                                    )}
                                  </ul>

                                  {/* Reference Photos if uploaded */}
                                  {entry.imageDataUrls && entry.imageDataUrls.length > 0 && (
                                    <div className="pt-2 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                      {entry.imageDataUrls.map((url, idx) => {
                                        const caption = entry.imageCaptions?.[idx]?.trim() || '';
                                        return (
                                          <button
                                            key={`${idx}-${url.slice(-12)}`}
                                            type="button"
                                            onClick={() => setLightboxPhoto({ url, caption })}
                                            className="group text-left rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192b] cursor-pointer"
                                          >
                                            <img
                                              src={url}
                                              alt={caption || entry.nameUk}
                                              referrerPolicy="no-referrer"
                                              className="w-full h-28 object-cover group-hover:scale-[1.03] transition-transform"
                                            />
                                            {caption && (
                                              <div className="px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                                                {caption}
                                              </div>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Effective Active Ingredients */}
                              {effectiveAis.length > 0 && (
                                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    {isUk
                                      ? 'Ефективні діючі речовини та класи резистентності'
                                      : 'Effective active ingredients & resistance groups'}
                                  </h4>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5">
                                    {effectiveAis.map((ai, idx) => (
                                      <div
                                        key={idx}
                                        className="py-2 border-b border-slate-200/60 dark:border-slate-800/80 last:border-b-0"
                                      >
                                        <div className="flex items-baseline justify-between gap-2">
                                          <span className="font-semibold text-sm text-slate-900 dark:text-white">
                                            {isUk ? ai.nameUk : ai.nameEn}
                                          </span>
                                          {ai.groupCode && (
                                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                              {ai.groupCode}
                                            </span>
                                          )}
                                        </div>
                                        {(isUk ? ai.noteUk : ai.noteEn) && (
                                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                                            {isUk ? ai.noteUk : ai.noteEn}
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Matched Products from Live Catalog */}
                              {matchedProducts.length > 0 ? (
                                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                      {isUk
                                        ? `Препарати в каталозі програми (${matchedProducts.length})`
                                        : `Matching catalog products (${matchedProducts.length})`}
                                    </h4>
                                    {onOpenProductDb && (
                                      <button
                                        type="button"
                                        onClick={onOpenProductDb}
                                        className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                      >
                                        {isUk
                                          ? 'Відкрити базу препаратів →'
                                          : 'Open products database →'}
                                      </button>
                                    )}
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {matchedProducts.map((prod) => {
                                      const hasSoil = supportsSoilApplication(prod.soilApplication);
                                      const methodSummary =
                                        hasSoil && prod.soilApplication.methods?.length
                                          ? prod.soilApplication.methods
                                              .slice(0, 2)
                                              .map((m) => getSoilMethodLabel(m, language, true))
                                              .join(', ')
                                          : '';

                                      return (
                                        <div
                                          key={prod.productName}
                                          className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#11192b] px-3.5 py-2.5 space-y-1"
                                        >
                                          <div className="flex items-baseline justify-between gap-2">
                                            <span className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">
                                              {prod.productName}
                                            </span>
                                            {prod.code && (
                                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                                {prod.code}
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                                            {isUk
                                              ? prod.activeIngredient
                                              : prod.activeIngredientEN || prod.activeIngredient}
                                          </div>
                                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] pt-0.5">
                                            <span
                                              className={
                                                hasSoil
                                                  ? 'font-semibold text-amber-700 dark:text-amber-300'
                                                  : 'text-slate-500 dark:text-slate-400'
                                              }
                                            >
                                              {getSoilCapabilityShortLabel(
                                                prod.soilApplication.capability,
                                                language
                                              )}
                                            </span>
                                            {methodSummary && (
                                              <>
                                                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                                  ·
                                                </span>
                                                <span className="text-slate-500 dark:text-slate-400">
                                                  {methodSummary}
                                                </span>
                                              </>
                                            )}
                                            {prod.extraNote && (
                                              <>
                                                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                                  ·
                                                </span>
                                                <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                                                  {prod.extraNote}
                                                </span>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : isEntryWeed ? (
                                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                                  {isUk
                                    ? 'У спектрах вибіркових овочевих гербіцидів цей бур’ян зазначений переважно як стійкий — рекомендується контроль у сівозміні, міжрядними обробками або системними препаратами після збирання.'
                                    : 'Listed predominantly as tolerant/resistant in selective vegetable herbicide spectra — manage via rotation, cultivation, or post-harvest systemic treatments.'}
                                </div>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption || titleText}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
            {lightboxPhoto.caption && (
              <p className="text-sm text-white/90 text-center max-w-2xl">
                {lightboxPhoto.caption}
              </p>
            )}
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="px-4 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {isUk ? 'Закрити' : 'Close'}
            </button>
          </div>
        </div>
      )}

      {/* Admin Editor Modal */}
      {isAdmin && (
        <CropThreatEditorModal
          isOpen={editorState.isOpen}
          mode={editorState.mode}
          initialCategory={createModalInitialCategory}
          initialCrop={cropFilter === 'all' ? null : cropFilter}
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
    </div>
  );
};

export default ThreatDatabaseView;
