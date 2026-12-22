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
import {
  BugwoodPhotoItem,
  compressDataUrlForFirestore,
  EppoPhotoItem,
  EppoSearchCandidate,
  EppoTaxonProfile,
  fetchBugwoodPhotoClient,
  fetchEppoPhotoClient,
  fetchEppoTaxonClient,
  fetchGbifPhotoClient,
  formatBugwoodPhotoCaption,
  formatEppoPhotoCaption,
  formatGbifPhotoCaption,
  GbifPhotoItem,
  lookupEppoForThreatClient,
  searchBugwoodPhotosClient,
  searchGbifPhotosClient,
} from '../services/eppoClientService';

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

  // Auxiliary admin reference databases: EPPO (gd.eppo.int) + Bugwood (images.bugwood.org) + GBIF (gbif.org)
  const [refDbTab, setRefDbTab] = useState<'eppo' | 'bugwood' | 'gbif'>('eppo');
  const [refSearchQuery, setRefSearchQuery] = useState('');
  const [eppoLoading, setEppoLoading] = useState(false);
  const [eppoError, setEppoError] = useState<string | null>(null);
  const [eppoNotice, setEppoNotice] = useState<string | null>(null);
  const [eppoCandidates, setEppoCandidates] = useState<EppoSearchCandidate[]>([]);
  const [eppoProfile, setEppoProfile] = useState<EppoTaxonProfile | null>(null);
  const [eppoApplyingPhotoPath, setEppoApplyingPhotoPath] = useState<string | null>(null);

  const [bugwoodLoading, setBugwoodLoading] = useState(false);
  const [bugwoodError, setBugwoodError] = useState<string | null>(null);
  const [bugwoodQueryUsed, setBugwoodQueryUsed] = useState('');
  const [bugwoodTotal, setBugwoodTotal] = useState(0);
  const [bugwoodPhotos, setBugwoodPhotos] = useState<BugwoodPhotoItem[]>([]);
  const [bugwoodApplyingImgnum, setBugwoodApplyingImgnum] = useState<string | null>(null);

  const [gbifLoading, setGbifLoading] = useState(false);
  const [gbifError, setGbifError] = useState<string | null>(null);
  const [gbifQueryUsed, setGbifQueryUsed] = useState('');
  const [gbifTaxonUrl, setGbifTaxonUrl] = useState<string | null>(null);
  const [gbifTotal, setGbifTotal] = useState(0);
  const [gbifPhotos, setGbifPhotos] = useState<GbifPhotoItem[]>([]);
  const [gbifApplyingKey, setGbifApplyingKey] = useState<string | null>(null);

  // Photos section source selector (available in edit & create modes)
  const [showPhotoSourceMenu, setShowPhotoSourceMenu] = useState(false);
  const [photoPickerSource, setPhotoPickerSource] = useState<'eppo' | 'bugwood' | 'gbif' | null>(
    null
  );
  const [photoPickerQuery, setPhotoPickerQuery] = useState('');

  const activeIngredientsSectionRef = useRef<HTMLDivElement | null>(null);
  const photosSectionRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const userTouchedAiRef = useRef<boolean>(false);
  const lastAutoFillSignatureRef = useRef<string>('');
  const refDbAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLocalError(null);
    setConfirmAction(null);
    setCatalogSearch('');
    setShowCatalogPicker(focusSection === 'activeIngredients' || mode === 'create');
    setCatalogScope('selectedCrops');
    userTouchedAiRef.current = mode === 'edit';
    lastAutoFillSignatureRef.current = '';
    setRefDbTab('eppo');
    setRefSearchQuery('');
    setEppoLoading(false);
    setEppoError(null);
    setEppoNotice(null);
    setEppoCandidates([]);
    setEppoProfile(null);
    setEppoApplyingPhotoPath(null);
    setBugwoodLoading(false);
    setBugwoodError(null);
    setBugwoodQueryUsed('');
    setBugwoodTotal(0);
    setBugwoodPhotos([]);
    setBugwoodApplyingImgnum(null);
    setGbifLoading(false);
    setGbifError(null);
    setGbifQueryUsed('');
    setGbifTaxonUrl(null);
    setGbifTotal(0);
    setGbifPhotos([]);
    setGbifApplyingKey(null);
    setShowPhotoSourceMenu(false);
    setPhotoPickerSource(null);
    setPhotoPickerQuery('');
    refDbAbortRef.current?.abort();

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

  useEffect(() => {
    return () => {
      refDbAbortRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const applyEppoProfileToForm = (
    profile: EppoTaxonProfile,
    options?: { overwriteText?: boolean }
  ) => {
    const overwrite = Boolean(options?.overwriteText);

    if (overwrite || !latinName.trim()) {
      setLatinName(profile.scientificName);
    }
    if (profile.commonNameEn && (overwrite || !nameEn.trim())) {
      setNameEn(profile.commonNameEn);
    }
    if (profile.subTypeUk && (overwrite || !subTypeUk.trim())) {
      setSubTypeUk(profile.subTypeUk);
      if (profile.subTypeEn) setSubTypeEn(profile.subTypeEn);
    }
    if (profile.descriptionUk && (overwrite || !descriptionUk.trim())) {
      setDescriptionUk(profile.descriptionUk);
      if (profile.descriptionEn) setDescriptionEn(profile.descriptionEn);
    }
    const existingCleanSigns = identificationUk.map((s) => s.trim()).filter(Boolean);
    if (profile.identificationUk.length > 0 && (overwrite || existingCleanSigns.length === 0)) {
      setIdentificationUk(profile.identificationUk);
      if (profile.identificationEn.length > 0) {
        setIdentificationEn(profile.identificationEn);
      }
    }
    if (profile.differentialTipUk && (overwrite || !differentialTipUk.trim())) {
      setDifferentialTipUk(profile.differentialTipUk);
      if (profile.differentialTipEn) setDifferentialTipEn(profile.differentialTipEn);
    }

    setEppoNotice(
      isUk
        ? `Дані з EPPO (${profile.eppoCode}: ${profile.scientificName}) перенесено у форму картки.`
        : `Data from EPPO (${profile.eppoCode}: ${profile.scientificName}) applied to the form.`
    );
  };

  const runAuxiliaryDatabaseSearch = async (
    target: 'all' | 'eppo' | 'bugwood' | 'gbif' = 'all',
    customQuery?: string
  ) => {
    const manualQ = (customQuery !== undefined ? customQuery : refSearchQuery).trim();
    const qUk = manualQ || nameUk.trim();
    const qLatin =
      manualQ && /[a-zA-Z]{3,}/.test(manualQ)
        ? manualQ
        : latinName.trim();

    if (qUk.length < 2 && qLatin.length < 2) {
      const msg = isUk
        ? 'Введіть назву або латинську назву (мінімум 2 символи) для пошуку в EPPO, Bugwood та GBIF.'
        : 'Enter a name or Latin name (at least 2 characters) to search EPPO, Bugwood, and GBIF.';
      if (target === 'all' || target === 'eppo') setEppoError(msg);
      if (target === 'all' || target === 'bugwood') setBugwoodError(msg);
      if (target === 'all' || target === 'gbif') setGbifError(msg);
      return;
    }

    refDbAbortRef.current?.abort();
    const controller = new AbortController();
    refDbAbortRef.current = controller;

    const tasks: Promise<void>[] = [];

    if (target === 'all' || target === 'eppo') {
      setEppoLoading(true);
      setEppoError(null);
      setEppoNotice(null);
      tasks.push(
        lookupEppoForThreatClient(
          {
            nameUk: qUk || undefined,
            nameEn: nameEn.trim() || undefined,
            latinName: qLatin || undefined,
            category,
            maxPhotos: MAX_REFERENCE_PHOTOS,
          },
          controller.signal
        )
          .then((result) => {
            if (controller.signal.aborted) return;
            setEppoCandidates(result.candidates);
            setEppoProfile(result.profile);
            if (!result.profile) {
              setEppoNotice(
                isUk
                  ? `На gd.eppo.int не знайдено збігів для «${qLatin || qUk}». Спробуйте латинську назву.`
                  : `No EPPO matches found for "${qLatin || qUk}". Try the Latin scientific name.`
              );
            }
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            setEppoError(
              err instanceof Error
                ? err.message
                : isUk
                ? 'Не вдалося звернутися до EPPO Global Database.'
                : 'Failed to query EPPO Global Database.'
            );
          })
          .finally(() => {
            if (!controller.signal.aborted) setEppoLoading(false);
          })
      );
    }

    if (target === 'all' || target === 'bugwood') {
      setBugwoodLoading(true);
      setBugwoodError(null);
      tasks.push(
        searchBugwoodPhotosClient(
          {
            query: qUk || undefined,
            latinName: qLatin || undefined,
            category,
            limit: 9,
          },
          controller.signal
        )
          .then((result) => {
            if (controller.signal.aborted) return;
            setBugwoodQueryUsed(result.queryUsed);
            setBugwoodTotal(result.totalRecords);
            setBugwoodPhotos(result.photos);
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            setBugwoodError(
              err instanceof Error
                ? err.message
                : isUk
                ? 'Не вдалося знайти фото на images.bugwood.org.'
                : 'Failed to search photos on images.bugwood.org.'
            );
          })
          .finally(() => {
            if (!controller.signal.aborted) setBugwoodLoading(false);
          })
      );
    }

    if (target === 'all' || target === 'gbif') {
      setGbifLoading(true);
      setGbifError(null);
      tasks.push(
        searchGbifPhotosClient(
          {
            query: qUk || undefined,
            latinName: qLatin || undefined,
            category,
            limit: 9,
          },
          controller.signal
        )
          .then((result) => {
            if (controller.signal.aborted) return;
            setGbifQueryUsed(result.queryUsed);
            setGbifTaxonUrl(result.taxonUrl || null);
            setGbifTotal(result.totalOccurrences);
            setGbifPhotos(result.photos);
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            setGbifError(
              err instanceof Error
                ? err.message
                : isUk
                ? 'Не вдалося знайти фото на gbif.org.'
                : 'Failed to search photos on gbif.org.'
            );
          })
          .finally(() => {
            if (!controller.signal.aborted) setGbifLoading(false);
          })
      );
    }

    await Promise.all(tasks);
  };

  const handleSelectEppoCandidate = async (candidate: EppoSearchCandidate) => {
    refDbAbortRef.current?.abort();
    const controller = new AbortController();
    refDbAbortRef.current = controller;
    setEppoLoading(true);
    setEppoError(null);
    try {
      const { profile } = await fetchEppoTaxonClient(
        {
          eppoCode: candidate.eppoCode,
          preferredNameUk: nameUk.trim() || undefined,
          category,
          maxPhotos: MAX_REFERENCE_PHOTOS,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setEppoProfile(profile);
      setEppoNotice(
        isUk
          ? `Відкрито картку EPPO: ${profile.scientificName} (${profile.eppoCode}).`
          : `Loaded EPPO record: ${profile.scientificName} (${profile.eppoCode}).`
      );
      // Also refresh Bugwood and GBIF photo galleries for the selected scientific name in parallel
      setBugwoodLoading(true);
      setBugwoodError(null);
      searchBugwoodPhotosClient(
        { latinName: profile.scientificName, category, limit: 9 },
        controller.signal
      )
        .then((res) => {
          if (controller.signal.aborted) return;
          setBugwoodQueryUsed(res.queryUsed);
          setBugwoodTotal(res.totalRecords);
          setBugwoodPhotos(res.photos);
        })
        .catch(() => {
          /* keep existing photos if secondary Bugwood refresh fails */
        })
        .finally(() => {
          if (!controller.signal.aborted) setBugwoodLoading(false);
        });

      setGbifLoading(true);
      setGbifError(null);
      searchGbifPhotosClient(
        { latinName: profile.scientificName, category, limit: 9 },
        controller.signal
      )
        .then((res) => {
          if (controller.signal.aborted) return;
          setGbifQueryUsed(res.queryUsed);
          setGbifTaxonUrl(res.taxonUrl || null);
          setGbifTotal(res.totalOccurrences);
          setGbifPhotos(res.photos);
        })
        .catch(() => {
          /* keep existing photos if secondary GBIF refresh fails */
        })
        .finally(() => {
          if (!controller.signal.aborted) setGbifLoading(false);
        });
    } catch (err) {
      if (controller.signal.aborted) return;
      setEppoError(
        err instanceof Error
          ? err.message
          : isUk
          ? 'Не вдалося завантажити таксон EPPO.'
          : 'Failed to load EPPO taxon.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setEppoLoading(false);
      }
    }
  };

  const handleAddSingleEppoPhoto = async (photo: EppoPhotoItem) => {
    if (imageDataUrls.length >= MAX_REFERENCE_PHOTOS) {
      setLocalError(
        isUk
          ? `Дозволено максимум ${MAX_REFERENCE_PHOTOS} фотографії. Видаліть зайве фото, щоб додати інше.`
          : `Maximum ${MAX_REFERENCE_PHOTOS} photos allowed.`
      );
      return;
    }
    setEppoApplyingPhotoPath(photo.fullPath);
    setLocalError(null);
    try {
      let rawDataUrl = photo.dataUrl;
      if (!rawDataUrl) {
        const fetched = await fetchEppoPhotoClient(photo.fullPath);
        rawDataUrl = fetched.dataUrl;
      }
      const safeUrl = await compressDataUrlForFirestore(rawDataUrl);
      if (!safeUrl) {
        throw new Error(
          isUk ? 'Не вдалося оптимізувати фотографію EPPO.' : 'Could not optimize EPPO photo.'
        );
      }
      const caption = formatEppoPhotoCaption(photo, eppoProfile?.scientificName || latinName);
      setImageDataUrls((prev) => [...prev, safeUrl].slice(0, MAX_REFERENCE_PHOTOS));
      setImageCaptions((prev) => {
        const aligned = imageDataUrls.map((_, idx) => prev[idx] ?? '');
        return [...aligned, caption].slice(0, MAX_REFERENCE_PHOTOS);
      });
    } catch (err) {
      setEppoError(
        err instanceof Error
          ? err.message
          : isUk
          ? 'Не вдалося додати фото з EPPO.'
          : 'Failed to add photo from EPPO.'
      );
    } finally {
      setEppoApplyingPhotoPath(null);
    }
  };

  const handleAddBugwoodPhoto = async (photo: BugwoodPhotoItem) => {
    if (imageDataUrls.length >= MAX_REFERENCE_PHOTOS) {
      setLocalError(
        isUk
          ? `Дозволено максимум ${MAX_REFERENCE_PHOTOS} фотографії. Видаліть зайве фото, щоб додати інше.`
          : `Maximum ${MAX_REFERENCE_PHOTOS} photos allowed.`
      );
      return;
    }
    setBugwoodApplyingImgnum(photo.imgnum);
    setLocalError(null);
    setBugwoodError(null);
    try {
      const fetched = await fetchBugwoodPhotoClient(photo.imgnum, '768x512');
      const safeUrl = await compressDataUrlForFirestore(fetched.dataUrl);
      if (!safeUrl) {
        throw new Error(
          isUk ? 'Не вдалося оптимізувати фото з Bugwood.' : 'Could not optimize Bugwood photo.'
        );
      }
      const caption = formatBugwoodPhotoCaption(photo);
      setImageDataUrls((prev) => [...prev, safeUrl].slice(0, MAX_REFERENCE_PHOTOS));
      setImageCaptions((prev) => {
        const aligned = imageDataUrls.map((_, idx) => prev[idx] ?? '');
        return [...aligned, caption].slice(0, MAX_REFERENCE_PHOTOS);
      });
    } catch (err) {
      setBugwoodError(
        err instanceof Error
          ? err.message
          : isUk
          ? 'Не вдалося завантажити фото з Bugwood.'
          : 'Failed to download photo from Bugwood.'
      );
    } finally {
      setBugwoodApplyingImgnum(null);
    }
  };

  const handleAddGbifPhoto = async (photo: GbifPhotoItem) => {
    if (imageDataUrls.length >= MAX_REFERENCE_PHOTOS) {
      setLocalError(
        isUk
          ? `Дозволено максимум ${MAX_REFERENCE_PHOTOS} фотографії. Видаліть зайве фото, щоб додати інше.`
          : `Maximum ${MAX_REFERENCE_PHOTOS} photos allowed.`
      );
      return;
    }
    const key = `${photo.occurrenceKey}:${photo.mediaHash}`;
    setGbifApplyingKey(key);
    setLocalError(null);
    setGbifError(null);
    try {
      const fetched = await fetchGbifPhotoClient(photo.occurrenceKey, photo.mediaHash, '800x');
      const safeUrl = await compressDataUrlForFirestore(fetched.dataUrl);
      if (!safeUrl) {
        throw new Error(
          isUk ? 'Не вдалося оптимізувати фото з GBIF.' : 'Could not optimize GBIF photo.'
        );
      }
      const caption = formatGbifPhotoCaption(photo);
      setImageDataUrls((prev) => [...prev, safeUrl].slice(0, MAX_REFERENCE_PHOTOS));
      setImageCaptions((prev) => {
        const aligned = imageDataUrls.map((_, idx) => prev[idx] ?? '');
        return [...aligned, caption].slice(0, MAX_REFERENCE_PHOTOS);
      });
    } catch (err) {
      setGbifError(
        err instanceof Error
          ? err.message
          : isUk
          ? 'Не вдалося завантажити фото з GBIF.'
          : 'Failed to download photo from GBIF.'
      );
    } finally {
      setGbifApplyingKey(null);
    }
  };

  const handleChoosePhotoSource = (source: 'device' | 'eppo' | 'bugwood' | 'gbif') => {
    setShowPhotoSourceMenu(false);
    if (source === 'device') {
      setPhotoPickerSource(null);
      photoInputRef.current?.click();
      return;
    }

    setPhotoPickerSource(source);
    const defaultQ = photoPickerQuery.trim() || latinName.trim() || nameUk.trim();
    if (!photoPickerQuery.trim() && defaultQ) {
      setPhotoPickerQuery(defaultQ);
    }

    const needsFetch =
      (source === 'eppo' && !eppoProfile && !eppoLoading) ||
      (source === 'bugwood' && bugwoodPhotos.length === 0 && !bugwoodLoading) ||
      (source === 'gbif' && gbifPhotos.length === 0 && !gbifLoading);

    if (needsFetch && defaultQ.length >= 2) {
      void runAuxiliaryDatabaseSearch(source, defaultQ);
    }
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

          {/* Auxiliary Admin Reference Databases (create mode only): EPPO + Bugwood Images + GBIF */}
          {mode === 'create' && (
            <div className="rounded-xl border border-sky-200/90 dark:border-sky-500/35 bg-sky-50/55 dark:bg-sky-950/20 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-sky-950 dark:text-sky-200">
                      {isUk
                        ? 'Додаткові бази для адміністратора (EPPO + Bugwood + GBIF)'
                        : 'Auxiliary admin databases (EPPO + Bugwood + GBIF)'}
                    </span>
                    <a
                      href={eppoProfile?.eppoUrl || 'https://gd.eppo.int/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 underline hover:text-sky-900 dark:hover:text-sky-100"
                    >
                      gd.eppo.int
                    </a>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <a
                      href="https://images.bugwood.org/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 underline hover:text-emerald-900 dark:hover:text-emerald-100"
                    >
                      images.bugwood.org
                    </a>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <a
                      href={gbifTaxonUrl || 'https://www.gbif.org/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 underline hover:text-teal-900 dark:hover:text-teal-100"
                    >
                      gbif.org
                    </a>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                    {isUk
                      ? 'Використовуйте EPPO для довідкової інформації (латинь, систематика, опис, ознаки), а Bugwood Images та GBIF — для підбору фотографій у картку.'
                      : 'Use EPPO as a reference database (Latin name, taxonomy, description, signs) and Bugwood Images or GBIF to pick photos for the card.'}
                  </p>
                </div>
              </div>

              {/* Search Bar */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={140}
                  value={refSearchQuery}
                  onChange={(e) => setRefSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void runAuxiliaryDatabaseSearch('all');
                    }
                  }}
                  placeholder={
                    isUk
                      ? `Запит для пошуку (або залиште порожнім — візьметься «${
                          latinName.trim() || nameUk.trim() || 'назва вище'
                        }»)`
                      : `Search query (or leave empty to use "${
                          latinName.trim() || nameUk.trim() || 'name above'
                        }")`
                  }
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  disabled={
                    eppoLoading ||
                    bugwoodLoading ||
                    gbifLoading ||
                    (refSearchQuery.trim().length < 2 &&
                      nameUk.trim().length < 2 &&
                      latinName.trim().length < 2)
                  }
                  onClick={() => void runAuxiliaryDatabaseSearch('all')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                >
                  {eppoLoading || bugwoodLoading || gbifLoading ? (
                    <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-3.5 h-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z"
                      />
                    </svg>
                  )}
                  <span>
                    {eppoLoading || bugwoodLoading || gbifLoading
                      ? isUk
                        ? 'Пошук…'
                        : 'Searching…'
                      : isUk
                      ? 'Знайти в EPPO + Bugwood + GBIF'
                      : 'Search EPPO + Bugwood + GBIF'}
                  </span>
                </button>
              </div>

              {/* Source Switcher Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-sky-200/70 dark:border-sky-500/25 pb-2">
                <button
                  type="button"
                  onClick={() => setRefDbTab('eppo')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    refDbTab === 'eppo'
                      ? 'bg-sky-600 text-white'
                      : 'bg-white dark:bg-[#11192b] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-sky-400'
                  }`}
                >
                  {isUk ? 'EPPO (довідник)' : 'EPPO (reference)'}
                  {eppoProfile ? ` · ${eppoProfile.eppoCode}` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setRefDbTab('bugwood')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    refDbTab === 'bugwood'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-[#11192b] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                  }`}
                >
                  {isUk ? 'Bugwood Images (фото)' : 'Bugwood Images (photos)'}
                  {bugwoodPhotos.length > 0 ? ` (${bugwoodPhotos.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setRefDbTab('gbif')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    refDbTab === 'gbif'
                      ? 'bg-teal-600 text-white'
                      : 'bg-white dark:bg-[#11192b] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-teal-400'
                  }`}
                >
                  {isUk ? 'GBIF (фото)' : 'GBIF (photos)'}
                  {gbifPhotos.length > 0 ? ` (${gbifPhotos.length})` : ''}
                </button>
              </div>

              {/* EPPO Reference Tab */}
              {refDbTab === 'eppo' && (
                <div className="space-y-2.5">
                  {eppoError && (
                    <div className="rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                      {eppoError}
                    </div>
                  )}

                  {eppoNotice && !eppoError && (
                    <div className="rounded-lg border border-sky-200 dark:border-sky-500/35 bg-white/85 dark:bg-[#0e1526] px-3 py-2 text-xs font-medium text-sky-900 dark:text-sky-200">
                      {eppoNotice}
                    </div>
                  )}

                  {eppoCandidates.length > 1 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {isUk ? 'Варіанти в базі EPPO:' : 'EPPO candidates:'}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {eppoCandidates.slice(0, 6).map((cand) => {
                          const isSelected = eppoProfile?.eppoCode === cand.eppoCode;
                          return (
                            <button
                              key={cand.eppoCode}
                              type="button"
                              disabled={eppoLoading}
                              onClick={() => void handleSelectEppoCandidate(cand)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                isSelected
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-white dark:bg-[#11192b] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                              }`}
                            >
                              <span className="italic">{cand.scientificName}</span>
                              <span className="ml-1 opacity-75">({cand.eppoCode})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {eppoProfile ? (
                    <div className="rounded-xl border border-sky-200/80 dark:border-sky-500/30 bg-white/95 dark:bg-[#11192b] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                            <span className="italic">{eppoProfile.scientificName}</span>
                            <span className="ml-2 text-[11px] font-mono font-semibold text-sky-700 dark:text-sky-300">
                              {eppoProfile.eppoCode}
                            </span>
                          </div>
                          {eppoProfile.commonNameEn && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {eppoProfile.commonNameEn}
                              {eppoProfile.subTypeUk ? ` · ${eppoProfile.subTypeUk}` : ''}
                            </div>
                          )}
                          <a
                            href={eppoProfile.eppoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block text-[11px] font-semibold text-sky-700 dark:text-sky-300 underline"
                          >
                            {isUk ? 'Відкрити картку на gd.eppo.int ↗' : 'Open on gd.eppo.int ↗'}
                          </a>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              applyEppoProfileToForm(eppoProfile, { overwriteText: false })
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                          >
                            {isUk ? 'Заповнити порожні поля' : 'Fill empty fields'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              applyEppoProfileToForm(eppoProfile, { overwriteText: true })
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-sky-300 dark:border-sky-500/40 text-sky-800 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-500/15 transition-colors"
                          >
                            {isUk ? 'Підставити опис та ознаки' : 'Apply description & signs'}
                          </button>
                        </div>
                      </div>

                      {/* Reference Preview Text for Admin */}
                      <div className="rounded-lg bg-slate-50 dark:bg-[#0e1526] border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                        <p className="leading-relaxed line-clamp-4">{eppoProfile.descriptionUk}</p>
                        {eppoProfile.identificationUk.length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                            {eppoProfile.identificationUk.slice(0, 3).map((sign, i) => (
                              <li key={i}>{sign}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {eppoProfile.photos.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            {isUk
                              ? `Фото з EPPO (${eppoProfile.photos.length}):`
                              : `EPPO photos (${eppoProfile.photos.length}):`}
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {eppoProfile.photos.slice(0, 4).map((photo) => {
                              const isAddingThis = eppoApplyingPhotoPath === photo.fullPath;
                              return (
                                <div
                                  key={photo.fullPath}
                                  className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] flex flex-col"
                                >
                                  {photo.dataUrl ? (
                                    <img
                                      src={photo.dataUrl}
                                      alt={photo.caption || eppoProfile.scientificName}
                                      className="w-full h-16 object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-16 flex items-center justify-center text-[10px] text-slate-400 px-1 text-center">
                                      EPPO Photo
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    disabled={
                                      isAddingThis || imageDataUrls.length >= MAX_REFERENCE_PHOTOS
                                    }
                                    onClick={() => void handleAddSingleEppoPhoto(photo)}
                                    className="w-full py-1 text-[10px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/15 disabled:opacity-45 border-t border-slate-200 dark:border-slate-700"
                                  >
                                    {isAddingThis
                                      ? isUk
                                        ? 'Завантаження…'
                                        : 'Loading…'
                                      : isUk
                                      ? '+ Додати фото'
                                      : '+ Add photo'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    !eppoLoading &&
                    !eppoError &&
                    !eppoNotice && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                        {isUk
                          ? 'Введіть назву хвороби чи шкідника та натисніть «Знайти в EPPO + Bugwood + GBIF», щоб переглянути довідкові дані EPPO.'
                          : 'Enter a disease or pest name and click "Search EPPO + Bugwood + GBIF" to browse EPPO reference data.'}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Bugwood Images Photo Selection Tab */}
              {refDbTab === 'bugwood' && (
                <div className="space-y-2.5">
                  {bugwoodError && (
                    <div className="rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                      {bugwoodError}
                    </div>
                  )}

                  {bugwoodPhotos.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <span>
                          {isUk
                            ? `Знайдено на Bugwood Images за запитом «${bugwoodQueryUsed}» (усього в базі: ${bugwoodTotal}). Оберіть фото для картки:`
                            : `Bugwood Images results for "${bugwoodQueryUsed}" (${bugwoodTotal} total). Select photos to add:`}
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {imageDataUrls.length}/{MAX_REFERENCE_PHOTOS}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {bugwoodPhotos.map((photo) => {
                          const isAdding = bugwoodApplyingImgnum === photo.imgnum;
                          return (
                            <div
                              key={photo.imgnum}
                              className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] flex flex-col"
                            >
                              {photo.thumbDataUrl ? (
                                <img
                                  src={photo.thumbDataUrl}
                                  alt={photo.commonName || photo.scientificName || photo.imgnum}
                                  className="w-full h-24 object-cover"
                                />
                              ) : (
                                <div className="w-full h-24 flex items-center justify-center text-[11px] text-slate-400 bg-slate-100 dark:bg-[#0e1526]">
                                  #{photo.imgnum}
                                </div>
                              )}
                              <div className="p-2 flex-1 flex flex-col justify-between gap-1.5">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate italic">
                                    {photo.scientificName || photo.commonName || `#${photo.imgnum}`}
                                  </div>
                                  {photo.photographer && (
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                      {photo.photographer}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                                  <a
                                    href={photo.detailUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[10px] font-medium text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-300 underline"
                                  >
                                    Bugwood ↗
                                  </a>
                                  <button
                                    type="button"
                                    disabled={
                                      isAdding || imageDataUrls.length >= MAX_REFERENCE_PHOTOS
                                    }
                                    onClick={() => void handleAddBugwoodPhoto(photo)}
                                    className="px-2 py-1 rounded-md text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45 transition-colors"
                                  >
                                    {isAdding
                                      ? isUk
                                        ? 'Завантаження…'
                                        : 'Adding…'
                                      : isUk
                                      ? '+ Додати фото'
                                      : '+ Add photo'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    !bugwoodLoading &&
                    !bugwoodError && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                        {bugwoodQueryUsed
                          ? isUk
                            ? `На images.bugwood.org не знайдено фото за запитом «${bugwoodQueryUsed}». Спробуйте ввести латинську або англійську назву.`
                            : `No Bugwood Images photos found for "${bugwoodQueryUsed}". Try entering a Latin or English name.`
                          : isUk
                          ? 'Натисніть «Знайти в EPPO + Bugwood + GBIF», щоб підібрати реальні фотографії з бази images.bugwood.org.'
                          : 'Click "Search EPPO + Bugwood + GBIF" to browse real photos from images.bugwood.org.'}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* GBIF Photo Selection Tab */}
              {refDbTab === 'gbif' && (
                <div className="space-y-2.5">
                  {gbifError && (
                    <div className="rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                      {gbifError}
                    </div>
                  )}

                  {gbifPhotos.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <span>
                          {isUk
                            ? `Знайдено на GBIF за запитом «${gbifQueryUsed}» (усього спостережень із фото: ${gbifTotal}). Оберіть фото для картки:`
                            : `GBIF results for "${gbifQueryUsed}" (${gbifTotal} observations with images). Select photos to add:`}
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {imageDataUrls.length}/{MAX_REFERENCE_PHOTOS}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {gbifPhotos.map((photo) => {
                          const key = `${photo.occurrenceKey}:${photo.mediaHash}`;
                          const isAdding = gbifApplyingKey === key;
                          return (
                            <div
                              key={key}
                              className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] flex flex-col"
                            >
                              {photo.thumbDataUrl ? (
                                <img
                                  src={photo.thumbDataUrl}
                                  alt={photo.scientificName || `GBIF ${photo.occurrenceKey}`}
                                  className="w-full h-24 object-cover"
                                />
                              ) : (
                                <div className="w-full h-24 flex items-center justify-center text-[11px] text-slate-400 bg-slate-100 dark:bg-[#0e1526]">
                                  GBIF #{photo.occurrenceKey}
                                </div>
                              )}
                              <div className="p-2 flex-1 flex flex-col justify-between gap-1.5">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate italic">
                                    {photo.scientificName || `GBIF #${photo.occurrenceKey}`}
                                  </div>
                                  {(photo.creator || photo.publisher) && (
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                      {photo.creator || photo.publisher}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                                  <a
                                    href={photo.occurrenceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[10px] font-medium text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300 underline"
                                  >
                                    GBIF ↗
                                  </a>
                                  <button
                                    type="button"
                                    disabled={
                                      isAdding || imageDataUrls.length >= MAX_REFERENCE_PHOTOS
                                    }
                                    onClick={() => void handleAddGbifPhoto(photo)}
                                    className="px-2 py-1 rounded-md text-[10px] font-semibold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-45 transition-colors"
                                  >
                                    {isAdding
                                      ? isUk
                                        ? 'Завантаження…'
                                        : 'Adding…'
                                      : isUk
                                      ? '+ Додати фото'
                                      : '+ Add photo'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    !gbifLoading &&
                    !gbifError && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                        {gbifQueryUsed
                          ? isUk
                            ? `На gbif.org не знайдено фото за запитом «${gbifQueryUsed}». Спробуйте ввести латинську назву.`
                            : `No GBIF photos found for "${gbifQueryUsed}". Try entering a Latin scientific name.`
                          : isUk
                          ? 'Натисніть «Знайти в EPPO + Bugwood + GBIF», щоб підібрати реальні фотографії з бази gbif.org.'
                          : 'Click "Search EPPO + Bugwood + GBIF" to browse real photos from gbif.org.'}
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          )}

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
              <div className="relative">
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
                  onClick={() => setShowPhotoSourceMenu((prev) => !prev)}
                  aria-expanded={showPhotoSourceMenu}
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
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3.5 h-3.5 transition-transform ${showPhotoSourceMenu ? 'rotate-180' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              </div>
            </div>

            {/* 4-Source Selector Bar (shown on clicking "Додати фото") */}
            {showPhotoSourceMenu && imageDataUrls.length < MAX_REFERENCE_PHOTOS && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-white dark:bg-[#11192b] p-3 space-y-2 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isUk ? 'Оберіть джерело фотографії' : 'Choose photo source'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPhotoSourceMenu(false)}
                    className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label={isUk ? 'Закрити вибір джерела' : 'Close source menu'}
                  >
                    ×
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleChoosePhotoSource('device')}
                    className="flex flex-col items-start gap-0.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0e1526] hover:border-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/10 text-left transition-colors"
                  >
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {isUk ? 'З пристрою' : 'From device'}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      JPG / PNG / WebP
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChoosePhotoSource('eppo')}
                    className="flex flex-col items-start gap-0.5 px-3 py-2.5 rounded-lg border border-sky-200 dark:border-sky-500/35 bg-sky-50/60 dark:bg-sky-950/25 hover:border-sky-400 hover:bg-sky-100/60 dark:hover:bg-sky-500/15 text-left transition-colors"
                  >
                    <span className="text-xs font-bold text-sky-900 dark:text-sky-200">
                      {isUk ? 'З EPPO' : 'From EPPO'}
                    </span>
                    <span className="text-[10px] text-sky-700/80 dark:text-sky-300/80">
                      gd.eppo.int
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChoosePhotoSource('bugwood')}
                    className="flex flex-col items-start gap-0.5 px-3 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-950/25 hover:border-emerald-400 hover:bg-emerald-100/60 dark:hover:bg-emerald-500/15 text-left transition-colors"
                  >
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      {isUk ? 'З Bugwood' : 'From Bugwood'}
                    </span>
                    <span className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">
                      images.bugwood.org
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChoosePhotoSource('gbif')}
                    className="flex flex-col items-start gap-0.5 px-3 py-2.5 rounded-lg border border-teal-200 dark:border-teal-500/35 bg-teal-50/60 dark:bg-teal-950/25 hover:border-teal-400 hover:bg-teal-100/60 dark:hover:bg-teal-500/15 text-left transition-colors"
                  >
                    <span className="text-xs font-bold text-teal-900 dark:text-teal-200">
                      {isUk ? 'З GBIF' : 'From GBIF'}
                    </span>
                    <span className="text-[10px] text-teal-700/80 dark:text-teal-300/80">
                      gbif.org
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Inline Photo Browser for EPPO / Bugwood / GBIF (works in both Edit and Create modes) */}
            {photoPickerSource && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleChoosePhotoSource('eppo')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        photoPickerSource === 'eppo'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 dark:bg-[#0e1526] text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-500/15'
                      }`}
                    >
                      EPPO
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChoosePhotoSource('bugwood')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        photoPickerSource === 'bugwood'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-[#0e1526] text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                      }`}
                    >
                      Bugwood
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChoosePhotoSource('gbif')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        photoPickerSource === 'gbif'
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 dark:bg-[#0e1526] text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-500/15'
                      }`}
                    >
                      GBIF
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhotoPickerSource(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  >
                    {isUk ? 'Закрити ×' : 'Close ×'}
                  </button>
                </div>

                {/* Inline Source Search */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={140}
                    value={photoPickerQuery}
                    onChange={(e) => setPhotoPickerQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void runAuxiliaryDatabaseSearch(photoPickerSource, photoPickerQuery);
                      }
                    }}
                    placeholder={
                      isUk
                        ? `Пошук фото (напр. ${latinName.trim() || nameUk.trim() || 'Phytophthora infestans'})`
                        : `Search photos (e.g. ${latinName.trim() || nameUk.trim() || 'Phytophthora infestans'})`
                    }
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0e1526] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    disabled={
                      (photoPickerSource === 'eppo' && eppoLoading) ||
                      (photoPickerSource === 'bugwood' && bugwoodLoading) ||
                      (photoPickerSource === 'gbif' && gbifLoading) ||
                      (photoPickerQuery.trim().length < 2 &&
                        nameUk.trim().length < 2 &&
                        latinName.trim().length < 2)
                    }
                    onClick={() =>
                      void runAuxiliaryDatabaseSearch(photoPickerSource, photoPickerQuery)
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white disabled:opacity-45 shrink-0"
                  >
                    {(photoPickerSource === 'eppo' && eppoLoading) ||
                    (photoPickerSource === 'bugwood' && bugwoodLoading) ||
                    (photoPickerSource === 'gbif' && gbifLoading) ? (
                      <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    ) : null}
                    <span>{isUk ? 'Знайти фото' : 'Search photos'}</span>
                  </button>
                </div>

                {/* EPPO inline photo results */}
                {photoPickerSource === 'eppo' && (
                  <div className="space-y-2">
                    {eppoError && (
                      <div className="rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                        {eppoError}
                      </div>
                    )}
                    {eppoCandidates.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {eppoCandidates.slice(0, 6).map((cand) => {
                          const isSelected = eppoProfile?.eppoCode === cand.eppoCode;
                          return (
                            <button
                              key={cand.eppoCode}
                              type="button"
                              disabled={eppoLoading}
                              onClick={() => void handleSelectEppoCandidate(cand)}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                isSelected
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-slate-50 dark:bg-[#0e1526] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                              }`}
                            >
                              <span className="italic">{cand.scientificName}</span>
                              <span className="ml-1 opacity-75">({cand.eppoCode})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {eppoProfile && eppoProfile.photos.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {eppoProfile.photos.slice(0, 6).map((photo) => {
                          const isAddingThis = eppoApplyingPhotoPath === photo.fullPath;
                          return (
                            <div
                              key={photo.fullPath}
                              className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] flex flex-col"
                            >
                              {photo.dataUrl ? (
                                <img
                                  src={photo.dataUrl}
                                  alt={photo.caption || eppoProfile.scientificName}
                                  className="w-full h-24 object-cover"
                                />
                              ) : (
                                <div className="w-full h-24 flex items-center justify-center text-[11px] text-slate-400">
                                  EPPO
                                </div>
                              )}
                              <div className="p-2 flex items-center justify-between gap-1.5 border-t border-slate-200/80 dark:border-slate-800">
                                <a
                                  href={eppoProfile.eppoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] text-slate-500 hover:text-sky-700 dark:text-slate-400 underline truncate"
                                >
                                  EPPO ↗
                                </a>
                                <button
                                  type="button"
                                  disabled={
                                    isAddingThis || imageDataUrls.length >= MAX_REFERENCE_PHOTOS
                                  }
                                  onClick={() => void handleAddSingleEppoPhoto(photo)}
                                  className="px-2 py-1 rounded-md text-[10px] font-semibold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-45 shrink-0"
                                >
                                  {isAddingThis
                                    ? isUk
                                      ? 'Додавання…'
                                      : 'Adding…'
                                    : isUk
                                    ? '+ Додати'
                                    : '+ Add'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      !eppoLoading &&
                      !eppoError && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                          {eppoProfile
                            ? isUk
                              ? `Для таксона ${eppoProfile.scientificName} (${eppoProfile.eppoCode}) на EPPO немає доступних фотографій. Спробуйте Bugwood або GBIF.`
                              : `No EPPO photos available for ${eppoProfile.scientificName}. Try Bugwood or GBIF.`
                            : eppoNotice ||
                              (isUk
                                ? 'Натисніть «Знайти фото», щоб завантажити світлини з gd.eppo.int.'
                                : 'Click "Search photos" to load images from gd.eppo.int.')}
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* Bugwood inline photo results */}
                {photoPickerSource === 'bugwood' && (
                  <div className="space-y-2">
                    {bugwoodError && (
                      <div className="rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                        {bugwoodError}
                      </div>
                    )}
                    {bugwoodPhotos.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {bugwoodPhotos.map((photo) => {
                          const isAdding = bugwoodApplyingImgnum === photo.imgnum;
                          return (
                            <div
                              key={photo.imgnum}
                              className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] flex flex-col"
                            >
                              {photo.thumbDataUrl ? (
                                <img
                                  src={photo.thumbDataUrl}
                                  alt={photo.commonName || photo.scientificName || photo.imgnum}
                                  className="w-full h-24 object-cover"
                                />
                              ) : (
                                <div className="w-full h-24 flex items-center justify-center text-[11px] text-slate-400">
                                  #{photo.imgnum}
                                </div>
                              )}
                              <div className="p-2 flex-1 flex flex-col justify-between gap-1.5 border-t border-slate-200/80 dark:border-slate-800">
                                <div className="text-[10px] font-semibold text-slate-700 dark:text-slate-200 truncate italic">
                                  {photo.scientificName || photo.commonName || `#${photo.imgnum}`}
                                </div>
                                <div className="flex items-center justify-between gap-1.5">
                                  <a
                                    href={photo.detailUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[10px] text-slate-500 hover:text-emerald-700 dark:text-slate-400 underline"
                                  >
                                    Bugwood ↗
                                  </a>
                                  <button
                                    type="button"
                                    disabled={
                                      isAdding || imageDataUrls.length >= MAX_REFERENCE_PHOTOS
                                    }
                                    onClick={() => void handleAddBugwoodPhoto(photo)}
                                    className="px-2 py-1 rounded-md text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45"
                                  >
                                    {isAdding
                                      ? isUk
                                        ? 'Додавання…'
                                        : 'Adding…'
                                      : isUk
                                      ? '+ Додати'
                                      : '+ Add'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      !bugwoodLoading &&
                      !bugwoodError && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                          {bugwoodQueryUsed
                            ? isUk
                              ? `На images.bugwood.org не знайдено фото за запитом «${bugwoodQueryUsed}». Спробуйте латинську назву або GBIF.`
                              : `No Bugwood photos found for "${bugwoodQueryUsed}". Try a Latin name or GBIF.`
                            : isUk
                            ? 'Натисніть «Знайти фото», щоб завантажити світлини з images.bugwood.org.'
                            : 'Click "Search photos" to load images from images.bugwood.org.'}
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* GBIF inline photo results */}
                {photoPickerSource === 'gbif' && (
                  <div className="space-y-2">
                    {gbifError && (
                      <div className="rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                        {gbifError}
                      </div>
                    )}
                    {gbifPhotos.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {gbifPhotos.map((photo) => {
                          const key = `${photo.occurrenceKey}:${photo.mediaHash}`;
                          const isAdding = gbifApplyingKey === key;
                          return (
                            <div
                              key={key}
                              className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] flex flex-col"
                            >
                              {photo.thumbDataUrl ? (
                                <img
                                  src={photo.thumbDataUrl}
                                  alt={photo.scientificName || `GBIF ${photo.occurrenceKey}`}
                                  className="w-full h-24 object-cover"
                                />
                              ) : (
                                <div className="w-full h-24 flex items-center justify-center text-[11px] text-slate-400">
                                  GBIF #{photo.occurrenceKey}
                                </div>
                              )}
                              <div className="p-2 flex-1 flex flex-col justify-between gap-1.5 border-t border-slate-200/80 dark:border-slate-800">
                                <div className="text-[10px] font-semibold text-slate-700 dark:text-slate-200 truncate italic">
                                  {photo.scientificName || `GBIF #${photo.occurrenceKey}`}
                                </div>
                                <div className="flex items-center justify-between gap-1.5">
                                  <a
                                    href={photo.occurrenceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[10px] text-slate-500 hover:text-teal-700 dark:text-slate-400 underline"
                                  >
                                    GBIF ↗
                                  </a>
                                  <button
                                    type="button"
                                    disabled={
                                      isAdding || imageDataUrls.length >= MAX_REFERENCE_PHOTOS
                                    }
                                    onClick={() => void handleAddGbifPhoto(photo)}
                                    className="px-2 py-1 rounded-md text-[10px] font-semibold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-45"
                                  >
                                    {isAdding
                                      ? isUk
                                        ? 'Додавання…'
                                        : 'Adding…'
                                      : isUk
                                      ? '+ Додати'
                                      : '+ Add'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      !gbifLoading &&
                      !gbifError && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                          {gbifQueryUsed
                            ? isUk
                              ? `На gbif.org не знайдено фото за запитом «${gbifQueryUsed}». Спробуйте латинську назву або Bugwood.`
                              : `No GBIF photos found for "${gbifQueryUsed}". Try a Latin name or Bugwood.`
                            : isUk
                            ? 'Натисніть «Знайти фото», щоб завантажити світлини з gbif.org.'
                            : 'Click "Search photos" to load images from gbif.org.'}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            )}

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
