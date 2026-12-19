import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CropType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  ActiveIngredientGuide,
  CROP_REFERENCE_PROFILES,
  CropThreatCategory,
  getAutoSuggestedForThreatDraft,
  getEffectiveThreatHabitatZone,
  getProgramActiveIngredientOptions,
  ProgramActiveIngredientOption,
  ResolvedCropThreatEntry,
  ThreatHabitatZone,
} from '../data/cropsReferenceData';
import {
  MAX_PHOTO_CAPTION_LENGTH,
  MAX_REFERENCE_PHOTOS,
  SaveCropReferenceEntryInput,
} from '../services/cropsReferenceDbService';
import { compressChatImageFile } from '../services/communityChatDbService';

interface CropThreatEditorModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialCategory: CropThreatCategory;
  initialCrop: CropType | null;
  initialEntry?: ResolvedCropThreatEntry | null;
  focusSection?: 'general' | 'activeIngredients' | 'photos';
  isSaving: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (input: SaveCropReferenceEntryInput) => Promise<void>;
  onResetToDefault?: (entryId: string) => Promise<void>;
  onDeleteEntry?: (entry: ResolvedCropThreatEntry) => Promise<void>;
}

const DEFAULT_SUBTYPE_PLACEHOLDER: Record<CropThreatCategory, { uk: string; en: string }> = {
  diseases: { uk: 'Грибкова хвороба / Ооміцети / Бактеріоз', en: 'Fungal / Oomycete / Bacterial' },
  pests: { uk: 'Сисні шкідники / Лускокрилі / Кліщі', en: 'Sucking / Caterpillars / Mites' },
  weeds: { uk: 'Однорічний дводольний / Злаковий', en: 'Annual broadleaf / Grass' },
};

const GROUP_CODE_PLACEHOLDER: Record<CropThreatCategory, string> = {
  diseases: 'FRAC 3 / FRAC 11',
  pests: 'IRAC 28 / IRAC 6',
  weeds: 'HRAC 1 / HRAC 15',
};

const CropThreatEditorModal: React.FC<CropThreatEditorModalProps> = ({
  isOpen,
  mode,
  initialCategory,
  initialCrop,
  initialEntry,
  focusSection = 'general',
  isSaving,
  errorMessage,
  onClose,
  onSave,
  onResetToDefault,
  onDeleteEntry,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [category, setCategory] = useState<CropThreatCategory>(initialCategory);
  const [habitatZone, setHabitatZone] = useState<ThreatHabitatZone>('foliar');
  const [riskLevel, setRiskLevel] = useState<'high' | 'medium'>('high');
  const [nameUk, setNameUk] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [latinName, setLatinName] = useState('');
  const [subTypeUk, setSubTypeUk] = useState('');
  const [subTypeEn, setSubTypeEn] = useState('');
  const [descriptionUk, setDescriptionUk] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [identificationUk, setIdentificationUk] = useState<string[]>(['']);
  const [identificationEn, setIdentificationEn] = useState<string[]>([]);
  const [differentialTipUk, setDifferentialTipUk] = useState('');
  const [differentialTipEn, setDifferentialTipEn] = useState('');
  const [crops, setCrops] = useState<CropType[]>([]);
  const [activeIngredients, setActiveIngredients] = useState<ActiveIngredientGuide[]>([]);
  const [imageDataUrls, setImageDataUrls] = useState<string[]>([]);
  const [imageCaptions, setImageCaptions] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [showEnglishFields, setShowEnglishFields] = useState(false);
  const [showCatalogPicker, setShowCatalogPicker] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogScope, setCatalogScope] = useState<'selectedCrops' | 'all'>('selectedCrops');
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'delete' | 'reset' | null>(null);

  const activeIngredientsSectionRef = useRef<HTMLDivElement | null>(null);
  const photosSectionRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const userTouchedAiRef = useRef<boolean>(false);
  const lastAutoFillSignatureRef = useRef<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setLocalError(null);
    setConfirmAction(null);
    setCatalogSearch('');
    setShowCatalogPicker(focusSection === 'activeIngredients' || mode === 'create');
    setCatalogScope('selectedCrops');
    userTouchedAiRef.current = mode === 'edit';
    lastAutoFillSignatureRef.current = '';

    if (mode === 'edit' && initialEntry) {
      setCategory(initialEntry.category);
      setHabitatZone(getEffectiveThreatHabitatZone(initialEntry));
      setRiskLevel(initialEntry.riskLevel);
      setNameUk(initialEntry.nameUk);
      setNameEn(initialEntry.nameEn === initialEntry.nameUk ? '' : initialEntry.nameEn);
      setLatinName(initialEntry.latinName || '');
      setSubTypeUk(initialEntry.subTypeUk || '');
      setSubTypeEn(initialEntry.subTypeEn === initialEntry.subTypeUk ? '' : initialEntry.subTypeEn);
      setDescriptionUk(initialEntry.descriptionUk || '');
      setDescriptionEn(
        initialEntry.descriptionEn === initialEntry.descriptionUk ? '' : initialEntry.descriptionEn
      );
      setIdentificationUk(
        initialEntry.identificationUk.length > 0 ? [...initialEntry.identificationUk] : ['']
      );
      setIdentificationEn(
        initialEntry.identificationEn.length > 0 ? [...initialEntry.identificationEn] : []
      );
      setDifferentialTipUk(initialEntry.differentialTipUk || '');
      setDifferentialTipEn(
        initialEntry.differentialTipEn === initialEntry.differentialTipUk
          ? ''
          : initialEntry.differentialTipEn
      );
      setCrops(initialEntry.crops.length > 0 ? [...initialEntry.crops] : initialCrop ? [initialCrop] : []);
      const baseAi = initialEntry.activeIngredients.map((ai) => ({ ...ai }));
      if (focusSection === 'activeIngredients') {
        baseAi.push({ nameUk: '', nameEn: '', groupCode: '', noteUk: '', noteEn: '' });
      }
      setActiveIngredients(baseAi);
      const nextPhotos = Array.isArray(initialEntry.imageDataUrls)
        ? [...initialEntry.imageDataUrls]
        : [];
      setImageDataUrls(nextPhotos);
      setImageCaptions(
        nextPhotos.map((_, idx) =>
          Array.isArray(initialEntry.imageCaptions) &&
          typeof initialEntry.imageCaptions[idx] === 'string'
            ? initialEntry.imageCaptions[idx]
            : ''
        )
      );
      setShowEnglishFields(false);
    } else {
      setCategory(initialCategory);
      setHabitatZone('foliar');
      setRiskLevel('high');
      setNameUk('');
      setNameEn('');
      setLatinName('');
      setSubTypeUk('');
      setSubTypeEn('');
      setDescriptionUk('');
      setDescriptionEn('');
      setIdentificationUk(['']);
      setIdentificationEn([]);
      setDifferentialTipUk('');
      setDifferentialTipEn('');
      setCrops(initialCrop ? [initialCrop] : []);
      setActiveIngredients([{ nameUk: '', nameEn: '', groupCode: '', noteUk: '', noteEn: '' }]);
      setImageDataUrls([]);
      setImageCaptions([]);
      setShowEnglishFields(false);
    }
  }, [isOpen, mode, initialCategory, initialCrop, initialEntry, focusSection]);

  useEffect(() => {
    if (!isOpen) return;
    if (focusSection === 'activeIngredients') {
      const timer = window.setTimeout(() => {
        activeIngredientsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return () => window.clearTimeout(timer);
    }
    if (focusSection === 'photos') {
      const timer = window.setTimeout(() => {
        photosSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, focusSection]);

  const programAiOptions = useMemo(
    () => getProgramActiveIngredientOptions(category, crops),
    [category, crops]
  );

  const selectedCropOptionCount = useMemo(
    () => programAiOptions.filter((opt) => opt.inSelectedCrops).length,
    [programAiOptions]
  );

  const effectiveCatalogScope =
    catalogScope === 'selectedCrops' && selectedCropOptionCount > 0 ? 'selectedCrops' : 'all';

  const filteredProgramAiOptions = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return programAiOptions.filter((opt) => {
      if (effectiveCatalogScope === 'selectedCrops' && !opt.inSelectedCrops) {
        return false;
      }
      if (!q) return true;
      return (
        opt.nameUk.toLowerCase().includes(q) ||
        opt.nameEn.toLowerCase().includes(q) ||
        opt.groupCode.toLowerCase().includes(q) ||
        opt.sampleProducts.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [programAiOptions, effectiveCatalogScope, catalogSearch]);

  const normalizeAiKey = (value: string) =>
    value
      .trim()
      .replace(/\s*\+\s*/g, ' + ')
      .replace(/\s+/g, ' ')
      .toLowerCase();

  const addedAiKeys = useMemo(
    () => new Set(activeIngredients.map((ai) => normalizeAiKey(ai.nameUk)).filter(Boolean)),
    [activeIngredients]
  );

  const autoSuggestedControl = useMemo(
    () =>
      getAutoSuggestedForThreatDraft({
        category,
        crops,
        nameUk,
        nameEn,
        latinName,
        subTypeUk,
        fungicideControlKey: mode === 'edit' ? initialEntry?.fungicideControlKey : undefined,
        rotDetailKey: mode === 'edit' ? initialEntry?.rotDetailKey : undefined,
        insecticideControlKey: mode === 'edit' ? initialEntry?.insecticideControlKey : undefined,
        weedKeywords: mode === 'edit' ? initialEntry?.weedKeywords : undefined,
      }),
    [category, crops, nameUk, nameEn, latinName, subTypeUk, mode, initialEntry]
  );

  const missingAutoSuggestedAi = useMemo(() => {
    if (!autoSuggestedControl) return [];
    return autoSuggestedControl.activeIngredients.filter(
      (ai) => !addedAiKeys.has(normalizeAiKey(ai.nameUk))
    );
  }, [autoSuggestedControl, addedAiKeys]);

  // Automatically populate effective active ingredients when creating a new recognized disease/pest/weed
  // (or when editing an entry that has no active ingredients yet) until the admin manually customizes them.
  useEffect(() => {
    if (!isOpen) return;
    if (userTouchedAiRef.current) return;
    if (!autoSuggestedControl || autoSuggestedControl.activeIngredients.length === 0) return;

    const signature = `${category}|${autoSuggestedControl.match.rotDetailKey || ''}|${
      autoSuggestedControl.match.fungicideControlKey || ''
    }|${autoSuggestedControl.match.insecticideControlKey || ''}|${(
      autoSuggestedControl.match.weedKeywords || []
    ).join(',')}|${crops.join(',')}`;

    if (signature === lastAutoFillSignatureRef.current) return;
    lastAutoFillSignatureRef.current = signature;
    setActiveIngredients(autoSuggestedControl.activeIngredients.slice(0, 14));
  }, [isOpen, category, crops, autoSuggestedControl]);

  if (!isOpen) return null;

  const toggleCrop = (crop: CropType) => {
    setCrops((prev) =>
      prev.includes(crop) ? prev.filter((item) => item !== crop) : [...prev, crop]
    );
  };

  const handleSignChange = (index: number, value: string) => {
    setIdentificationUk((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleAddSign = () => {
    if (identificationUk.length >= 20) return;
    setIdentificationUk((prev) => [...prev, '']);
  };

  const handleRemoveSign = (index: number) => {
    setIdentificationUk((prev) => {
      if (prev.length <= 1) return [''];
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleAiChange = (
    index: number,
    field: keyof ActiveIngredientGuide,
    value: string
  ) => {
    userTouchedAiRef.current = true;
    setActiveIngredients((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleAddAi = () => {
    if (activeIngredients.length >= 30) return;
    userTouchedAiRef.current = true;
    setActiveIngredients((prev) => [
      ...prev,
      { nameUk: '', nameEn: '', groupCode: '', noteUk: '', noteEn: '' },
    ]);
  };

  const handleRemoveAi = (index: number) => {
    userTouchedAiRef.current = true;
    setActiveIngredients((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handlePullAllAutoSuggestedAi = () => {
    if (!autoSuggestedControl || autoSuggestedControl.activeIngredients.length === 0) return;
    userTouchedAiRef.current = true;
    setActiveIngredients((prev) => {
      const cleanedExisting = prev.filter(
        (ai) =>
          ai.nameUk.trim() ||
          (ai.groupCode || '').trim() ||
          ai.noteUk.trim() ||
          ai.nameEn.trim()
      );
      const existingKeys = new Set(cleanedExisting.map((ai) => normalizeAiKey(ai.nameUk)));
      const additions = autoSuggestedControl.activeIngredients.filter(
        (ai) => !existingKeys.has(normalizeAiKey(ai.nameUk))
      );
      return [...cleanedExisting, ...additions].slice(0, 30);
    });
  };

  const handleToggleProgramAi = (option: ProgramActiveIngredientOption) => {
    userTouchedAiRef.current = true;
    const optionKey = normalizeAiKey(option.nameUk);
    setActiveIngredients((prev) => {
      const existingIndex = prev.findIndex((ai) => normalizeAiKey(ai.nameUk) === optionKey);
      if (existingIndex >= 0) {
        return prev.filter((_, idx) => idx !== existingIndex);
      }

      const newEntry: ActiveIngredientGuide = {
        nameUk: option.nameUk,
        nameEn: option.nameEn || option.nameUk,
        groupCode: option.groupCode,
        noteUk: option.defaultNoteUk,
        noteEn: option.defaultNoteEn || option.defaultNoteUk,
      };

      // Replace an initial empty placeholder row if the admin hasn't typed anything into it yet
      const emptyIndex = prev.findIndex(
        (ai) =>
          !ai.nameUk.trim() &&
          !(ai.groupCode || '').trim() &&
          !ai.noteUk.trim() &&
          !ai.nameEn.trim()
      );
      if (emptyIndex >= 0) {
        return prev.map((item, idx) => (idx === emptyIndex ? newEntry : item));
      }

      if (prev.length >= 30) return prev;
      return [...prev, newEntry];
    });
  };

  const handlePhotoFilesSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const remainingSlots = MAX_REFERENCE_PHOTOS - imageDataUrls.length;
    if (remainingSlots <= 0) {
      setLocalError(
        isUk
          ? `Можна додати максимум ${MAX_REFERENCE_PHOTOS} фото.`
          : `You can attach up to ${MAX_REFERENCE_PHOTOS} photos.`
      );
      event.target.value = '';
      return;
    }

    setLocalError(null);
    setIsCompressingPhoto(true);
    try {
      const filesToProcess: File[] = (Array.from(fileList) as File[]).slice(0, remainingSlots);
      const compressed: string[] = [];
      for (const file of filesToProcess) {
        const dataUrl = await compressChatImageFile(file);
        compressed.push(dataUrl);
      }
      setImageDataUrls((prev) => [...prev, ...compressed].slice(0, MAX_REFERENCE_PHOTOS));
      setImageCaptions((prev) =>
        [...prev, ...compressed.map(() => '')].slice(0, MAX_REFERENCE_PHOTOS)
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLocalError(msg || (isUk ? 'Не вдалося обробити фото.' : 'Failed to process photo.'));
    } finally {
      setIsCompressingPhoto(false);
      event.target.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    setImageDataUrls((prev) => prev.filter((_, idx) => idx !== index));
    setImageCaptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMakePrimaryPhoto = (index: number) => {
    if (index <= 0 || index >= imageDataUrls.length) return;
    setImageDataUrls((prev) => {
      const next = [...prev];
      const [chosen] = next.splice(index, 1);
      next.unshift(chosen);
      return next;
    });
    setImageCaptions((prev) => {
      const aligned = imageDataUrls.map((_, idx) => prev[idx] ?? '');
      const [chosen] = aligned.splice(index, 1);
      aligned.unshift(chosen ?? '');
      return aligned;
    });
  };

  const handlePhotoCaptionChange = (index: number, value: string) => {
    setImageCaptions((prev) => {
      const next = imageDataUrls.map((_, idx) => prev[idx] ?? '');
      next[index] = value;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmedNameUk = nameUk.trim();
    if (!trimmedNameUk) {
      setLocalError(isUk ? 'Вкажіть назву запису.' : 'Please enter a name.');
      return;
    }

    if (crops.length === 0) {
      setLocalError(
        isUk
          ? 'Оберіть хоча б одну культуру, для якої актуальний цей запис.'
          : 'Select at least one crop.'
      );
      return;
    }

    const trimmedDescUk = descriptionUk.trim();
    if (!trimmedDescUk) {
      setLocalError(isUk ? 'Заповніть короткий опис.' : 'Please enter a description.');
      return;
    }

    const cleanedSignsUk = identificationUk.map((s) => s.trim()).filter(Boolean);
    if (cleanedSignsUk.length === 0) {
      setLocalError(
        isUk
          ? 'Додайте хоча б одну ознаку ідентифікації в полі.'
          : 'Add at least one identification sign.'
      );
      return;
    }

    const cleanedActiveIngredients: ActiveIngredientGuide[] = activeIngredients
      .filter((ai) => ai.nameUk.trim().length > 0)
      .map((ai) => {
        const aiNameUk = ai.nameUk.trim();
        const aiNameEn = (ai.nameEn || '').trim() || aiNameUk;
        const aiNoteUk = (ai.noteUk || '').trim();
        const aiNoteEn = (ai.noteEn || '').trim() || aiNoteUk;
        const groupCode = (ai.groupCode || '').trim();
        return {
          nameUk: aiNameUk,
          nameEn: aiNameEn,
          ...(groupCode ? { groupCode } : {}),
          noteUk: aiNoteUk,
          noteEn: aiNoteEn,
        };
      });

    const cleanedSignsEn = identificationEn.map((s) => s.trim()).filter(Boolean);

    const resolvedFungicideControlKey =
      (mode === 'edit' ? initialEntry?.fungicideControlKey : undefined) ||
      autoSuggestedControl?.match.fungicideControlKey;
    const resolvedRotDetailKey =
      (mode === 'edit' ? initialEntry?.rotDetailKey : undefined) ||
      autoSuggestedControl?.match.rotDetailKey;
    const resolvedInsecticideControlKey =
      (mode === 'edit' ? initialEntry?.insecticideControlKey : undefined) ||
      autoSuggestedControl?.match.insecticideControlKey;
    const resolvedWeedKeywords =
      (mode === 'edit' && initialEntry?.weedKeywords && initialEntry.weedKeywords.length > 0
        ? initialEntry.weedKeywords
        : undefined) || autoSuggestedControl?.match.weedKeywords;

    const payload: SaveCropReferenceEntryInput = {
      ...(mode === 'edit' && initialEntry ? { id: initialEntry.id } : {}),
      category,
      ...(category === 'pests' || category === 'diseases' ? { habitatZone } : {}),
      crops,
      nameUk: trimmedNameUk,
      nameEn: nameEn.trim() || trimmedNameUk,
      latinName: latinName.trim(),
      subTypeUk: subTypeUk.trim(),
      subTypeEn: subTypeEn.trim() || subTypeUk.trim(),
      riskLevel,
      descriptionUk: trimmedDescUk,
      descriptionEn: descriptionEn.trim() || trimmedDescUk,
      identificationUk: cleanedSignsUk,
      identificationEn: cleanedSignsEn.length > 0 ? cleanedSignsEn : cleanedSignsUk,
      differentialTipUk: differentialTipUk.trim(),
      differentialTipEn: differentialTipEn.trim() || differentialTipUk.trim(),
      activeIngredients: cleanedActiveIngredients,
      imageDataUrls,
      imageCaptions: imageDataUrls.map((_, idx) => (imageCaptions[idx] || '').trim()),
      isCustom: mode === 'create' ? true : Boolean(initialEntry?.isCustom),
      ...(resolvedFungicideControlKey ? { fungicideControlKey: resolvedFungicideControlKey } : {}),
      ...(resolvedRotDetailKey ? { rotDetailKey: resolvedRotDetailKey } : {}),
      ...(resolvedInsecticideControlKey
        ? { insecticideControlKey: resolvedInsecticideControlKey }
        : {}),
      ...(resolvedWeedKeywords && resolvedWeedKeywords.length > 0
        ? { weedKeywords: resolvedWeedKeywords }
        : {}),
    };

    await onSave(payload);
  };

  const titleText =
    mode === 'create'
      ? isUk
        ? 'Додати запис у довідник культур'
        : 'Add entry to Crops Reference'
      : isUk
      ? 'Редагувати запис довідника'
      : 'Edit reference entry';

  const displayError = localError || errorMessage;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
    >
      <div className="relative w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0d1424] shrink-0">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {isUk ? 'Режим адміністратора' : 'Administrator mode'}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-tight mt-0.5">
              {titleText}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label={isUk ? 'Закрити' : 'Close'}
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162038] text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white inline-flex items-center justify-center transition-colors disabled:opacity-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {displayError && (
            <div className="rounded-xl border border-red-200 dark:border-rose-500/40 bg-red-50 dark:bg-rose-500/15 px-4 py-3 text-sm text-red-700 dark:text-rose-200">
              {displayError}
            </div>
          )}

          {/* Category + Risk */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {isUk ? 'Категорія *' : 'Category *'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['diseases', 'pests', 'weeds'] as CropThreatCategory[]).map((cat) => {
                  const active = category === cat;
                  const label =
                    cat === 'diseases'
                      ? isUk
                        ? 'Хвороби'
                        : 'Diseases'
                      : cat === 'pests'
                      ? isUk
                        ? 'Шкідники'
                        : 'Pests'
                      : isUk
                      ? 'Бур’яни'
                      : 'Weeds';
                  return (
                    <button
                      key={cat}
                      type="button"
                      disabled={mode === 'edit' && Boolean(initialEntry && !initialEntry.isCustom)}
                      onClick={() => setCategory(cat)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-[#0e1526] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                      } disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {isUk ? 'Рівень ризику втрат' : 'Risk level'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setRiskLevel('high')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    riskLevel === 'high'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white dark:bg-[#0e1526] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                  }`}
                >
                  {isUk ? 'Високий ризик' : 'High risk'}
                </button>
                <button
                  type="button"
                  onClick={() => setRiskLevel('medium')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    riskLevel === 'medium'
                      ? 'bg-slate-700 text-white border-slate-700 dark:bg-slate-200 dark:text-slate-900'
                      : 'bg-white dark:bg-[#0e1526] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  {isUk ? 'Середній ризик' : 'Medium risk'}
                </button>
              </div>
            </div>
          </div>

          {/* Habitat Classification (Foliar / Soil / Combined) for Pests and Diseases */}
          {(category === 'pests' || category === 'diseases') && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {category === 'pests'
                  ? isUk
                    ? 'Класифікація шкідника (локалізація)'
                    : 'Pest classification (habitat)'
                  : isUk
                  ? 'Класифікація хвороби (локалізація)'
                  : 'Disease classification (localization)'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      key: 'foliar' as ThreatHabitatZone,
                      label:
                        category === 'pests'
                          ? isUk
                            ? 'Листовий шкідник'
                            : 'Foliar pest'
                          : isUk
                          ? 'Листова / надземна'
                          : 'Foliar / above-ground',
                      activeClass: 'bg-emerald-600 text-white border-emerald-600',
                    },
                    {
                      key: 'soil' as ThreatHabitatZone,
                      label:
                        category === 'pests'
                          ? isUk
                            ? 'Ґрунтовий шкідник'
                            : 'Soil pest'
                          : isUk
                          ? 'Ґрунтова / коренева'
                          : 'Soil / root-borne',
                      activeClass: 'bg-amber-600 text-white border-amber-600',
                    },
                    {
                      key: 'both' as ThreatHabitatZone,
                      label:
                        category === 'pests'
                          ? isUk
                            ? 'Листовий + ґрунтовий'
                            : 'Foliar + soil'
                          : isUk
                          ? 'Листова + ґрунтова'
                          : 'Foliar + soil',
                      activeClass: 'bg-indigo-600 text-white border-indigo-600',
                    },
                  ]
                ).map((opt) => {
                  const active = habitatZone === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setHabitatZone(opt.key)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? opt.activeClass
                          : 'bg-white dark:bg-[#0e1526] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Names & Subtype */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {isUk ? 'Назва (українською) *' : 'Name (Ukrainian) *'}
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={nameUk}
                onChange={(e) => setNameUk(e.target.value)}
                placeholder={
                  category === 'diseases'
                    ? 'Напр. Кладоспоріоз (бура плямистість)'
                    : category === 'pests'
                    ? 'Напр. Капустяний прихованохоботник'
                    : 'Напр. Дурман звичайний'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {isUk ? 'Латинська назва' : 'Latin / Scientific name'}
              </label>
              <input
                type="text"
                maxLength={160}
                value={latinName}
                onChange={(e) => setLatinName(e.target.value)}
                placeholder="Напр. Passalora fulva"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] text-sm text-slate-900 dark:text-white italic focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              {isUk ? 'Підтип / група' : 'Subtype / group'}
            </label>
            <input
              type="text"
              maxLength={80}
              value={subTypeUk}
              onChange={(e) => setSubTypeUk(e.target.value)}
              placeholder={
                isUk
                  ? DEFAULT_SUBTYPE_PLACEHOLDER[category].uk
                  : DEFAULT_SUBTYPE_PLACEHOLDER[category].en
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Applicable Crops */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isUk
                  ? `Культури, яких стосується (${crops.length}) *`
                  : `Applicable crops (${crops.length}) *`}
              </label>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setCrops(CROP_REFERENCE_PROFILES.map((p) => p.crop))}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {isUk ? 'Вибрати всі' : 'Select all'}
                </button>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <button
                  type="button"
                  onClick={() => setCrops(initialCrop ? [initialCrop] : [])}
                  className="font-semibold text-slate-500 dark:text-slate-400 hover:underline"
                >
                  {isUk ? 'Лише поточна' : 'Current only'}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1424]">
              {CROP_REFERENCE_PROFILES.map((profile) => {
                const selected = crops.includes(profile.crop);
                return (
                  <button
                    key={profile.crop}
                    type="button"
                    onClick={() => toggleCrop(profile.crop)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      selected
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-[#11192b] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    {t(profile.crop)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photos Upload Section */}
          <div
            ref={photosSectionRef}
            className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1424] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  {isUk
                    ? `Фотографії для ідентифікації (${imageDataUrls.length}/${MAX_REFERENCE_PHOTOS})`
                    : `Identification photos (${imageDataUrls.length}/${MAX_REFERENCE_PHOTOS})`}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  {isUk
                    ? 'Додайте до 3 реальних фото симптомів та за потреби підпишіть кожне з них.'
                    : 'Upload up to 3 real photos and optionally add a caption to each.'}
                </p>
              </div>
              <div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handlePhotoFilesSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isCompressingPhoto || imageDataUrls.length >= MAX_REFERENCE_PHOTOS}
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isCompressingPhoto ? (
                    <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  )}
                  <span>
                    {isCompressingPhoto
                      ? isUk
                        ? 'Обробка…'
                        : 'Processing…'
                      : isUk
                      ? 'Додати фото'
                      : 'Add photo'}
                  </span>
                </button>
              </div>
            </div>

            {imageDataUrls.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {imageDataUrls.map((src, idx) => (
                  <div
                    key={`${idx}-${src.slice(-16)}`}
                    className="relative group flex flex-col rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b]"
                  >
                    <img
                      src={src}
                      alt={
                        imageCaptions[idx]?.trim() ||
                        (isUk ? `Фото ${idx + 1}` : `Photo ${idx + 1}`)
                      }
                      className="w-full h-32 object-cover"
                    />
                    <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0e1526]">
                      <input
                        type="text"
                        maxLength={MAX_PHOTO_CAPTION_LENGTH}
                        value={imageCaptions[idx] || ''}
                        onChange={(e) => handlePhotoCaptionChange(idx, e.target.value)}
                        placeholder={
                          isUk ? 'Підпис до фото (необов’язково)…' : 'Photo caption (optional)…'
                        }
                        aria-label={
                          isUk ? `Підпис до фото ${idx + 1}` : `Caption for photo ${idx + 1}`
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 px-2.5 py-1.5 bg-white/95 dark:bg-[#11192b]/95 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      {idx === 0 ? (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {isUk ? 'Головне фото' : 'Primary'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMakePrimaryPhoto(idx)}
                          className="font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400"
                        >
                          {isUk ? 'Зробити головним' : 'Set primary'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        className="font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        {isUk ? 'Видалити' : 'Remove'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              {isUk ? '1. Опис *' : '1. Description *'}
            </label>
            <textarea
              required
              rows={4}
              maxLength={2500}
              value={descriptionUk}
              onChange={(e) => setDescriptionUk(e.target.value)}
              placeholder={
                isUk
                  ? 'Опишіть шкодочинність, умови розвитку, температури та фази ризику…'
                  : 'Describe damage, favorable conditions, and risk phases…'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Identification Signs */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isUk ? '2. Як ідентифікувати в полі *' : '2. Field identification signs *'}
              </label>
              <button
                type="button"
                onClick={handleAddSign}
                disabled={identificationUk.length >= 20}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors disabled:opacity-40"
              >
                + {isUk ? 'Додати ознаку' : 'Add sign'}
              </button>
            </div>

            <div className="space-y-2">
              {identificationUk.map((sign, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="mt-2.5 text-xs font-bold text-slate-400 w-5 text-right shrink-0 tabular-nums">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    maxLength={400}
                    value={sign}
                    onChange={(e) => handleSignChange(idx, e.target.value)}
                    placeholder={
                      isUk
                        ? 'Опишіть характерний симптом або зовнішню ознаку…'
                        : 'Describe a visual symptom or identifying sign…'
                    }
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSign(idx)}
                    aria-label={isUk ? 'Видалити ознаку' : 'Remove sign'}
                    className="mt-1 w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 inline-flex items-center justify-center shrink-0 transition-colors"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {isUk ? 'Діагностична порада (необов’язково)' : 'Diagnostic tip (optional)'}
              </label>
              <textarea
                rows={2}
                maxLength={800}
                value={differentialTipUk}
                onChange={(e) => setDifferentialTipUk(e.target.value)}
                placeholder={
                  isUk
                    ? 'Як відрізнити від схожих проблем або в який момент найкраще проводити обробку…'
                    : 'How to distinguish from similar issues or optimal timing…'
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Effective Active Ingredients */}
          <div ref={activeIngredientsSectionRef} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isUk ? '3. Ефективні діючі речовини' : '3. Effective active ingredients'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isUk
                    ? 'Оберіть діючі речовини з бази програми або додайте власні з класами FRAC / IRAC / HRAC.'
                    : 'Choose active ingredients from the app catalog or add custom ones with FRAC/IRAC/HRAC codes.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCatalogPicker((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    showCatalogPicker
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                      : 'bg-white dark:bg-[#11192b] text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                  }`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
                  </svg>
                  <span>
                    {showCatalogPicker
                      ? isUk
                        ? 'Сховати базу програми'
                        : 'Hide app catalog'
                      : isUk
                      ? 'Обрати з бази програми'
                      : 'Pick from app catalog'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleAddAi}
                  disabled={activeIngredients.length >= 30}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors disabled:opacity-40"
                >
                  + {isUk ? 'Додати вручну' : 'Add manually'}
                </button>
              </div>
            </div>

            {/* Auto-Detected Effective Products & Active Ingredients from App Database */}
            {autoSuggestedControl && autoSuggestedControl.products.length > 0 && (
              <div className="rounded-xl border border-emerald-300/80 dark:border-emerald-500/40 bg-emerald-50/75 dark:bg-emerald-500/10 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      <span>
                        {isUk
                          ? `Розпізнано в програмі: «${autoSuggestedControl.match.matchedLabelUk}»`
                          : `Matched in app database: "${autoSuggestedControl.match.matchedLabelEn}"`}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-emerald-800/90 dark:text-emerald-300/90">
                      {isUk
                        ? `Автоматично підтягнуто ${autoSuggestedControl.products.length} ефективних препаратів із бази програми для обраних культур.`
                        : `Automatically matched ${autoSuggestedControl.products.length} effective catalog products for selected crops.`}
                    </p>
                  </div>

                  {missingAutoSuggestedAi.length > 0 && (
                    <button
                      type="button"
                      onClick={handlePullAllAutoSuggestedAi}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors shrink-0"
                    >
                      <span>
                        {isUk
                          ? `Підтягнути ефективні д.р. (+${missingAutoSuggestedAi.length})`
                          : `Pull effective AIs (+${missingAutoSuggestedAi.length})`}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {autoSuggestedControl.products.slice(0, 10).map((prod) => (
                    <span
                      key={prod.productName}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-[#11192b] border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <span>{prod.productName}</span>
                      {prod.code && (
                        <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                          {prod.code}
                        </span>
                      )}
                    </span>
                  ))}
                  {autoSuggestedControl.products.length > 10 && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      +{autoSuggestedControl.products.length - 10} {isUk ? 'ще' : 'more'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Program Active Ingredients Picker */}
            {showCatalogPicker && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-[#0d1626] p-3.5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
                    </svg>
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder={
                        isUk
                          ? 'Пошук д.р., препарату (напр. Квадріс) або коду FRAC / IRAC…'
                          : 'Search active ingredient, product, or FRAC / IRAC…'
                      }
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {selectedCropOptionCount > 0 && (
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => setCatalogScope('selectedCrops')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          effectiveCatalogScope === 'selectedCrops'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isUk
                          ? `Обрані культури (${selectedCropOptionCount})`
                          : `Selected crops (${selectedCropOptionCount})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatalogScope('all')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          effectiveCatalogScope === 'all'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isUk
                          ? `Уся база (${programAiOptions.length})`
                          : `All (${programAiOptions.length})`}
                      </button>
                    </div>
                  )}
                </div>

                {filteredProgramAiOptions.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isUk
                      ? 'За вашим запитом діючих речовин у базі програми не знайдено.'
                      : 'No matching active ingredients found in catalog.'}
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {filteredProgramAiOptions.map((option) => {
                      const isAdded = addedAiKeys.has(option.key);
                      return (
                        <button
                          key={option.key}
                          type="button"
                          onClick={() => handleToggleProgramAi(option)}
                          className={`text-left rounded-lg border px-2.5 py-2 transition-colors flex items-start justify-between gap-2 ${
                            isAdded
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] hover:border-emerald-400 dark:hover:border-emerald-500/50'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                {isUk ? option.nameUk : option.nameEn || option.nameUk}
                              </span>
                              {option.groupCode && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {option.groupCode}
                                </span>
                              )}
                            </div>
                            {option.sampleProducts.length > 0 && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {option.sampleProducts.join(', ')}
                              </div>
                            )}
                          </div>
                          <span
                            className={`mt-0.5 shrink-0 px-1.5 py-0.5 rounded text-[11px] font-bold ${
                              isAdded
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {isAdded ? '✓' : '+'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeIngredients.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {isUk
                  ? 'Поки не додано жодної діючої речовини. Натисніть «+ Додати діючу речовину».'
                  : 'No active ingredients yet. Click "+ Add active ingredient".'}
              </div>
            ) : (
              <div className="space-y-3">
                {activeIngredients.map((ai, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1424] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        {isUk ? `Діюча речовина #${idx + 1}` : `Active ingredient #${idx + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAi(idx)}
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        {isUk ? 'Видалити' : 'Remove'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          maxLength={140}
                          value={ai.nameUk}
                          onChange={(e) => handleAiChange(idx, 'nameUk', e.target.value)}
                          placeholder={
                            isUk
                              ? 'Назва діючої речовини (напр. Азоксистробін + дифеноконазол)'
                              : 'Active ingredient name (UA)'
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          maxLength={48}
                          value={ai.groupCode || ''}
                          onChange={(e) => handleAiChange(idx, 'groupCode', e.target.value)}
                          placeholder={GROUP_CODE_PLACEHOLDER[category]}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        maxLength={320}
                        value={ai.noteUk}
                        onChange={(e) => handleAiChange(idx, 'noteUk', e.target.value)}
                        placeholder={
                          isUk
                            ? 'Коротка примітка (ефективність, фаза внесення, ротація…)'
                            : 'Short agronomic note…'
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <input
                        type="text"
                        maxLength={140}
                        value={ai.nameEn === ai.nameUk ? '' : ai.nameEn}
                        onChange={(e) => handleAiChange(idx, 'nameEn', e.target.value)}
                        placeholder={
                          isUk
                            ? 'Назва англійською (необов’язково, напр. Azoxystrobin)'
                            : 'English name (optional)'
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional English fields collapsible */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowEnglishFields((prev) => !prev)}
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 inline-flex items-center gap-1.5"
            >
              <span>{showEnglishFields ? '▾' : '▸'}</span>
              <span>
                {isUk
                  ? 'Англійський переклад (необов’язково — за замовчуванням копіюється український текст)'
                  : 'English translation fields (optional)'}
              </span>
            </button>

            {showEnglishFields && (
              <div className="mt-3 space-y-3 p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    maxLength={140}
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="English Name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    maxLength={80}
                    value={subTypeEn}
                    onChange={(e) => setSubTypeEn(e.target.value)}
                    placeholder="English Subtype"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <textarea
                  rows={3}
                  maxLength={2500}
                  value={descriptionEn}
                  onChange={(e) => setDescriptionEn(e.target.value)}
                  placeholder="English description"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-white"
                />
                <textarea
                  rows={2}
                  maxLength={800}
                  value={differentialTipEn}
                  onChange={(e) => setDifferentialTipEn(e.target.value)}
                  placeholder="English diagnostic tip"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}
          </div>

          {/* Danger / Reset Actions (edit mode only) */}
          {mode === 'edit' && initialEntry && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {initialEntry.isOverridden && onResetToDefault && (
                  confirmAction === 'reset' ? (
                    <div className="inline-flex items-center gap-2 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-1.5 text-xs">
                      <span className="font-semibold text-amber-900 dark:text-amber-200">
                        {isUk ? 'Повернути базовий текст?' : 'Reset to default?'}
                      </span>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onResetToDefault(initialEntry.id)}
                        className="font-bold text-amber-800 dark:text-amber-300 underline"
                      >
                        {isUk ? 'Так, скинути' : 'Yes, reset'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      >
                        {isUk ? 'Скасувати' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setConfirmAction('reset')}
                      className="px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors"
                    >
                      {isUk ? 'Скинути до стандартного' : 'Reset to default'}
                    </button>
                  )
                )}

                {onDeleteEntry && (
                  confirmAction === 'delete' ? (
                    <div className="inline-flex items-center gap-2 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-lg px-3 py-1.5 text-xs">
                      <span className="font-semibold text-rose-900 dark:text-rose-200">
                        {initialEntry.isCustom
                          ? isUk
                            ? 'Видалити запис назавжди?'
                            : 'Delete permanently?'
                          : isUk
                          ? 'Приховати цей запис із довідника?'
                          : 'Hide this entry from reference?'}
                      </span>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onDeleteEntry(initialEntry)}
                        className="font-bold text-rose-700 dark:text-rose-300 underline"
                      >
                        {isUk ? 'Підтвердити' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      >
                        {isUk ? 'Ні' : 'No'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setConfirmAction('delete')}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors"
                    >
                      {initialEntry.isCustom
                        ? isUk
                          ? 'Видалити запис'
                          : 'Delete entry'
                        : isUk
                        ? 'Приховати з довідника'
                        : 'Hide from reference'}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162038] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2845] transition-colors disabled:opacity-50"
            >
              {isUk ? 'Скасувати' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 inline-flex items-center gap-2"
            >
              {isSaving && (
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              )}
              <span>
                {isSaving
                  ? isUk
                    ? 'Збереження…'
                    : 'Saving…'
                  : mode === 'create'
                  ? isUk
                    ? 'Зберегти та додати'
                    : 'Save & Add'
                  : isUk
                  ? 'Зберегти зміни'
                  : 'Save changes'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CropThreatEditorModal;
