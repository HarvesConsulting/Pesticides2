import React, { useEffect, useRef, useState } from 'react';
import { CropType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  ActiveIngredientGuide,
  CROP_REFERENCE_PROFILES,
  CropThreatCategory,
  ResolvedCropThreatEntry,
} from '../data/cropsReferenceData';
import {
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
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [showEnglishFields, setShowEnglishFields] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'delete' | 'reset' | null>(null);

  const activeIngredientsSectionRef = useRef<HTMLDivElement | null>(null);
  const photosSectionRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLocalError(null);
    setConfirmAction(null);

    if (mode === 'edit' && initialEntry) {
      setCategory(initialEntry.category);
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
      setImageDataUrls(Array.isArray(initialEntry.imageDataUrls) ? [...initialEntry.imageDataUrls] : []);
      setShowEnglishFields(false);
    } else {
      setCategory(initialCategory);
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
    setActiveIngredients((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleAddAi = () => {
    if (activeIngredients.length >= 30) return;
    setActiveIngredients((prev) => [
      ...prev,
      { nameUk: '', nameEn: '', groupCode: '', noteUk: '', noteEn: '' },
    ]);
  };

  const handleRemoveAi = (index: number) => {
    setActiveIngredients((prev) => prev.filter((_, idx) => idx !== index));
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
  };

  const handleMakePrimaryPhoto = (index: number) => {
    if (index <= 0 || index >= imageDataUrls.length) return;
    setImageDataUrls((prev) => {
      const next = [...prev];
      const [chosen] = next.splice(index, 1);
      next.unshift(chosen);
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

    const payload: SaveCropReferenceEntryInput = {
      ...(mode === 'edit' && initialEntry ? { id: initialEntry.id } : {}),
      category,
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
      isCustom: mode === 'create' ? true : Boolean(initialEntry?.isCustom),
      ...(mode === 'edit' && initialEntry?.fungicideControlKey
        ? { fungicideControlKey: initialEntry.fungicideControlKey }
        : {}),
      ...(mode === 'edit' && initialEntry?.rotDetailKey
        ? { rotDetailKey: initialEntry.rotDetailKey }
        : {}),
      ...(mode === 'edit' && initialEntry?.insecticideControlKey
        ? { insecticideControlKey: initialEntry.insecticideControlKey }
        : {}),
      ...(mode === 'edit' && initialEntry?.weedKeywords && initialEntry.weedKeywords.length > 0
        ? { weedKeywords: initialEntry.weedKeywords }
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
                    ? 'Додайте до 3 реальних фото симптомів — зображення автоматично стискаються для швидкого завантаження.'
                    : 'Upload up to 3 real photos — images are compressed automatically.'}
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
                    className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b]"
                  >
                    <img
                      src={src}
                      alt={isUk ? `Фото ${idx + 1}` : `Photo ${idx + 1}`}
                      className="w-full h-32 object-cover"
                    />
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
                    ? 'Додайте або відредагуйте діючі речовини, їхні класи FRAC / IRAC / HRAC та короткі рекомендації.'
                    : 'Add or edit active ingredients, FRAC/IRAC/HRAC group codes, and notes.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAi}
                disabled={activeIngredients.length >= 30}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors disabled:opacity-40"
              >
                + {isUk ? 'Додати діючу речовину' : 'Add active ingredient'}
              </button>
            </div>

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
