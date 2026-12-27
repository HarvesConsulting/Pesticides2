import React, { useEffect, useMemo, useState } from 'react';
import {
  CropType,
  FarmProfile,
  FieldCultivationType,
  FieldPassport,
  FieldSeason,
  OperationalPlan,
  SavedPlan,
  SaveFieldPassportInput,
  SaveFieldSeasonInput,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  calculatePlantDensityPerHa,
  convertPlanAreaToHa,
  deriveSeasonYearFromDate,
  detectDefaultTimezone,
} from '../services/fieldPassportDbService';

export interface FieldPassportsPageProps {
  activeFarmProfile: FarmProfile | null;
  fields: FieldPassport[];
  seasons: FieldSeason[];
  activeFieldId: string | null;
  savedPlans: SavedPlan[];
  operationalPlans: OperationalPlan[];
  isLoading?: boolean;
  error?: string | null;
  onSelectActiveField: (fieldId: string | null) => void;
  onCreateField: (input: SaveFieldPassportInput) => Promise<FieldPassport>;
  onUpdateField: (fieldId: string, input: SaveFieldPassportInput) => Promise<FieldPassport>;
  onDeleteField: (fieldId: string) => Promise<void>;
  onCreateSeason: (input: SaveFieldSeasonInput) => Promise<FieldSeason>;
  onUpdateSeason: (seasonId: string, input: SaveFieldSeasonInput) => Promise<FieldSeason>;
  onDeleteSeason: (seasonId: string) => Promise<void>;
  onLinkBasePlan?: (planId: string, fieldId?: string, seasonId?: string) => Promise<void>;
  onLinkOperationalPlan?: (
    operationalPlanId: string,
    fieldId?: string,
    seasonId?: string
  ) => Promise<void>;
  onPromoteBasePlanToFieldPassport?: (plan: SavedPlan) => Promise<FieldPassport>;
  onPromoteOpPlanToFieldPassport?: (opPlan: OperationalPlan) => Promise<FieldPassport>;
  onOpenFarmManager?: () => void;
  onOpenBuilderForField?: (field: FieldPassport, season?: FieldSeason) => void;
}

const SOIL_TYPE_PRESETS_UK = [
  'Чорнозем',
  'Суглинок',
  'Супісок',
  'Піщаний',
  'Дерново-підзолистий',
  'Торфовище',
  'Субстрат / кокос / мінвата',
];

const IRRIGATION_TYPE_PRESETS_UK = [
  'Краплинне зрошення',
  'Дощування',
  'Без поливу (богара)',
  'Підґрунтове краплинне',
  'Мікродощування',
];

const CROP_STAGE_PRESETS_UK = [
  'Посів / висадка розсади',
  'Сходи / приживлення',
  'Вегетативний ріст',
  'Бутонізація / цвітіння',
  'Плодоутворення / налив',
  'Дозрівання / збір урожаю',
];

const FieldPassportsPage: React.FC<FieldPassportsPageProps> = ({
  activeFarmProfile,
  fields,
  seasons,
  activeFieldId,
  savedPlans,
  operationalPlans,
  isLoading = false,
  error = null,
  onSelectActiveField,
  onCreateField,
  onUpdateField,
  onDeleteField,
  onCreateSeason,
  onUpdateSeason,
  onDeleteSeason,
  onLinkBasePlan,
  onLinkOperationalPlan,
  onPromoteBasePlanToFieldPassport,
  onPromoteOpPlanToFieldPassport,
  onOpenFarmManager,
  onOpenBuilderForField,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(
    activeFieldId || fields[0]?.id || null
  );

  // Field Editor Modal / Panel state
  const [fieldFormMode, setFieldFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [prefilledPlanSource, setPrefilledPlanSource] = useState<
    | { kind: 'base'; plan: SavedPlan }
    | { kind: 'op'; plan: OperationalPlan }
    | null
  >(null);
  const [fieldName, setFieldName] = useState('');
  const [areaHa, setAreaHa] = useState('');
  const [country, setCountry] = useState('Україна');
  const [region, setRegion] = useState('');
  const [latitudeText, setLatitudeText] = useState<string>('');
  const [longitudeText, setLongitudeText] = useState<string>('');
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [timezone, setTimezone] = useState<string>(detectDefaultTimezone());
  const [cultivationType, setCultivationType] = useState<FieldCultivationType>('open_field');
  const [soilType, setSoilType] = useState('');
  const [irrigationType, setIrrigationType] = useState('');
  const [showFieldOptional, setShowFieldOptional] = useState(false);
  const [isSavingField, setIsSavingField] = useState(false);
  const [fieldFormError, setFieldFormError] = useState<string | null>(null);
  const [confirmDeleteFieldId, setConfirmDeleteFieldId] = useState<string | null>(null);
  const [deletingFieldId, setDeletingFieldId] = useState<string | null>(null);

  // Season Editor state
  const [seasonFormMode, setSeasonFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingSeasonId, setEditingSeasonId] = useState<string | null>(null);
  const [seasonYear, setSeasonYear] = useState<string>(String(new Date().getFullYear()));
  const [seasonCropType, setSeasonCropType] = useState<CropType>(CropType.Tomato);
  const [seasonHybridName, setSeasonHybridName] = useState('');
  const [seasonPlantingDate, setSeasonPlantingDate] = useState('');
  const [seasonHarvestDate, setSeasonHarvestDate] = useState('');
  const [seasonCropStage, setSeasonCropStage] = useState('');
  const [seasonRowSpacingCm, setSeasonRowSpacingCm] = useState('');
  const [seasonPlantSpacingCm, setSeasonPlantSpacingCm] = useState('');
  const [seasonPlantDensity, setSeasonPlantDensity] = useState('');
  const [showSeasonOptional, setShowSeasonOptional] = useState(false);
  const [isSavingSeason, setIsSavingSeason] = useState(false);
  const [seasonFormError, setSeasonFormError] = useState<string | null>(null);
  const [confirmDeleteSeasonId, setConfirmDeleteSeasonId] = useState<string | null>(null);

  // Legacy Plan Linking state (explicit user action, never auto-merged by name)
  const [linkSeasonSelection, setLinkSeasonSelection] = useState<string>('');
  const [linkingPlanKey, setLinkingPlanKey] = useState<string | null>(null);
  const [promotingPlanKey, setPromotingPlanKey] = useState<string | null>(null);
  const [showUnlinkedPlans, setShowUnlinkedPlans] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Keep selectedFieldId synced with available fields
  useEffect(() => {
    if (selectedFieldId && fields.some((f) => f.id === selectedFieldId)) {
      return;
    }
    if (activeFieldId && fields.some((f) => f.id === activeFieldId)) {
      setSelectedFieldId(activeFieldId);
      return;
    }
    setSelectedFieldId(fields[0]?.id || null);
  }, [fields, activeFieldId, selectedFieldId]);

  const filteredFields = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return fields;
    return fields.filter(
      (f) =>
        f.fieldName.toLowerCase().includes(q) ||
        (f.region || '').toLowerCase().includes(q) ||
        f.country.toLowerCase().includes(q) ||
        (f.soilType || '').toLowerCase().includes(q)
    );
  }, [fields, searchQuery]);

  const selectedField = useMemo(
    () => fields.find((f) => f.id === selectedFieldId) || null,
    [fields, selectedFieldId]
  );

  const seasonsByFieldId = useMemo(() => {
    const map = new Map<string, FieldSeason[]>();
    seasons.forEach((s) => {
      const list = map.get(s.fieldId) || [];
      list.push(s);
      map.set(s.fieldId, list);
    });
    return map;
  }, [seasons]);

  const selectedFieldSeasons = useMemo(
    () => (selectedField ? seasonsByFieldId.get(selectedField.id) || [] : []),
    [selectedField, seasonsByFieldId]
  );

  const linkedBasePlans = useMemo(
    () => (selectedField ? savedPlans.filter((p) => p.fieldId === selectedField.id) : []),
    [savedPlans, selectedField]
  );

  const linkedOpPlans = useMemo(
    () => (selectedField ? operationalPlans.filter((p) => p.fieldId === selectedField.id) : []),
    [operationalPlans, selectedField]
  );

  const unlinkedBasePlans = useMemo(
    () => savedPlans.filter((p) => !p.fieldId),
    [savedPlans]
  );

  const unlinkedOpPlans = useMemo(
    () => operationalPlans.filter((p) => !p.fieldId),
    [operationalPlans]
  );

  const totalUnlinkedCount = unlinkedBasePlans.length + unlinkedOpPlans.length;

  useEffect(() => {
    setLinkSeasonSelection(selectedFieldSeasons[0]?.seasonId || '');
  }, [selectedField?.id, selectedFieldSeasons]);

  const closeFieldForm = () => {
    setFieldFormMode('closed');
    setEditingFieldId(null);
    setPrefilledPlanSource(null);
    setFieldFormError(null);
  };

  const applyPlanToCreateForm = (
    source: { kind: 'base'; plan: SavedPlan } | { kind: 'op'; plan: OperationalPlan }
  ) => {
    const resolvedName =
      source.plan.fieldName?.trim() ||
      (source.kind === 'op' ? source.plan.operationalName?.trim() : '') ||
      t(source.plan.cropType);
    const convertedHa = convertPlanAreaToHa(source.plan.area, source.plan.areaUnit);
    setPrefilledPlanSource(source);
    setFieldName(resolvedName);
    setAreaHa(convertedHa > 0 ? String(convertedHa) : '');
    setFieldFormError(null);
  };

  const openCreateFieldForm = () => {
    setFieldFormMode('create');
    setEditingFieldId(null);
    setPrefilledPlanSource(null);
    setFieldName('');
    setAreaHa('');
    setCountry('Україна');
    setRegion(activeFarmProfile?.region || '');
    setLatitudeText('');
    setLongitudeText('');
    setGeoStatus(null);
    setTimezone(detectDefaultTimezone());
    setCultivationType('open_field');
    setSoilType('');
    setIrrigationType('');
    setShowFieldOptional(false);
    setFieldFormError(null);
    setSeasonFormMode('closed');
  };

  const openCreateFieldFromPlan = (
    source: { kind: 'base'; plan: SavedPlan } | { kind: 'op'; plan: OperationalPlan }
  ) => {
    setFieldFormMode('create');
    setEditingFieldId(null);
    setCountry('Україна');
    setRegion(activeFarmProfile?.region || '');
    setLatitudeText('');
    setLongitudeText('');
    setGeoStatus(null);
    setTimezone(detectDefaultTimezone());
    setCultivationType('open_field');
    setSoilType('');
    setIrrigationType('');
    setShowFieldOptional(false);
    setSeasonFormMode('closed');
    applyPlanToCreateForm(source);
  };

  const openEditFieldForm = (field: FieldPassport) => {
    setFieldFormMode('edit');
    setEditingFieldId(field.id);
    setPrefilledPlanSource(null);
    setFieldName(field.fieldName);
    setAreaHa(String(field.areaHa));
    setCountry(field.country || 'Україна');
    setRegion(field.region || '');
    setLatitudeText(typeof field.latitude === 'number' ? String(field.latitude) : '');
    setLongitudeText(typeof field.longitude === 'number' ? String(field.longitude) : '');
    setGeoStatus(null);
    setTimezone(field.timezone || detectDefaultTimezone());
    setCultivationType(field.cultivationType);
    setSoilType(field.soilType || '');
    setIrrigationType(field.irrigationType || '');
    setShowFieldOptional(Boolean(field.soilType || field.irrigationType));
    setFieldFormError(null);
    setSeasonFormMode('closed');
  };

  const handleUseBrowserGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus(
        isUk
          ? 'Геолокація недоступна в цьому браузері — введіть координати вручну.'
          : 'Geolocation is unavailable in this browser — enter coordinates manually.'
      );
      return;
    }
    setIsLocatingGps(true);
    setGeoStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Math.round(pos.coords.latitude * 1_000_000) / 1_000_000;
        const nextLng = Math.round(pos.coords.longitude * 1_000_000) / 1_000_000;
        setLatitudeText(String(nextLat));
        setLongitudeText(String(nextLng));
        setIsLocatingGps(false);
        setGeoStatus(
          isUk ? 'Координати визначено за GPS пристрою.' : 'Coordinates filled from device GPS.'
        );
      },
      () => {
        setIsLocatingGps(false);
        setGeoStatus(
          isUk
            ? 'Не вдалося отримати GPS-координати. Введіть широту й довготу вручну.'
            : 'Could not read GPS coordinates. Please enter latitude and longitude manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleLatitudeInputChange = (raw: string) => {
    const pairMatch = raw.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (pairMatch) {
      setLatitudeText(pairMatch[1]);
      setLongitudeText(pairMatch[2]);
      setGeoStatus(null);
      return;
    }
    setLatitudeText(raw);
    setGeoStatus(null);
  };

  const handleSubmitField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFarmProfile) {
      setFieldFormError(
        isUk
          ? 'Спочатку оберіть або створіть господарство.'
          : 'Select or create a farm profile first.'
      );
      return;
    }

    const parsedArea = parseFloat(areaHa.replace(',', '.'));
    if (!fieldName.trim()) {
      setFieldFormError(isUk ? 'Вкажіть назву поля.' : 'Field name is required.');
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
      setFieldFormError(isUk ? 'Вкажіть площу поля (га) більшу за 0.' : 'Area (ha) must be > 0.');
      return;
    }

    const latTrimmed = latitudeText.trim();
    const lngTrimmed = longitudeText.trim();
    const hasLat = latTrimmed.length > 0;
    const hasLng = lngTrimmed.length > 0;

    if (hasLat !== hasLng) {
      setFieldFormError(
        isUk
          ? 'Вкажіть обидві координати (широту і довготу) або залиште обидва поля порожніми.'
          : 'Enter both latitude and longitude, or leave both empty.'
      );
      return;
    }

    let roundedLat: number | undefined;
    let roundedLng: number | undefined;
    if (hasLat && hasLng) {
      const parsedLat = parseFloat(latTrimmed.replace(',', '.'));
      const parsedLng = parseFloat(lngTrimmed.replace(',', '.'));
      if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
        setFieldFormError(
          isUk
            ? 'Вкажіть коректну широту (Latitude) у межах від -90 до 90, наприклад 49.8397.'
            : 'Enter a valid latitude between -90 and 90, e.g. 49.8397.'
        );
        return;
      }
      if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
        setFieldFormError(
          isUk
            ? 'Вкажіть коректну довготу (Longitude) у межах від -180 до 180, наприклад 24.0297.'
            : 'Enter a valid longitude between -180 and 180, e.g. 24.0297.'
        );
        return;
      }
      roundedLat = Math.round(parsedLat * 1_000_000) / 1_000_000;
      roundedLng = Math.round(parsedLng * 1_000_000) / 1_000_000;
    }

    const input: SaveFieldPassportInput = {
      farmId: activeFarmProfile.id,
      fieldName: fieldName.trim(),
      areaHa: parsedArea,
      country: country.trim() || 'Україна',
      region: region.trim() || undefined,
      latitude: roundedLat,
      longitude: roundedLng,
      timezone: timezone.trim() || detectDefaultTimezone(),
      cultivationType,
      soilType: soilType.trim() || undefined,
      irrigationType: irrigationType.trim() || undefined,
    };

    setIsSavingField(true);
    setFieldFormError(null);
    try {
      if (fieldFormMode === 'edit' && editingFieldId) {
        const updated = await onUpdateField(editingFieldId, input);
        setSelectedFieldId(updated.id);
        setActionMessage(isUk ? `Паспорт поля «${updated.fieldName}» оновлено.` : 'Field passport updated.');
      } else {
        const created = await onCreateField(input);
        setSelectedFieldId(created.id);
        onSelectActiveField(created.id);

        if (prefilledPlanSource) {
          const srcPlan = prefilledPlanSource.plan;
          const createdSeason = await onCreateSeason({
            fieldId: created.id,
            year: deriveSeasonYearFromDate(srcPlan.sowingDate),
            cropType: srcPlan.cropType,
            hybridName: srcPlan.hybridName?.trim() || undefined,
            plantingDate: srcPlan.sowingDate?.trim() || undefined,
            harvestDate: srcPlan.harvestDateOverride?.trim() || undefined,
          });

          if (prefilledPlanSource.kind === 'base') {
            if (onLinkBasePlan) {
              await onLinkBasePlan(srcPlan.id, created.id, createdSeason.seasonId);
            }
            if (onLinkOperationalPlan) {
              const childOps = operationalPlans.filter(
                (op) => op.basePlanId === srcPlan.id && !op.fieldId
              );
              for (const childOp of childOps) {
                await onLinkOperationalPlan(childOp.id, created.id, createdSeason.seasonId);
              }
            }
          } else {
            if (onLinkOperationalPlan) {
              await onLinkOperationalPlan(srcPlan.id, created.id, createdSeason.seasonId);
            }
            if (srcPlan.basePlanId && onLinkBasePlan) {
              const parentBase = savedPlans.find(
                (bp) => bp.id === srcPlan.basePlanId && !bp.fieldId
              );
              if (parentBase) {
                await onLinkBasePlan(parentBase.id, created.id, createdSeason.seasonId);
              }
            }
          }

          setActionMessage(
            isUk
              ? `Паспорт поля «${created.fieldName}» створено та прив’язано до плану з Конструктора.`
              : `Field passport "${created.fieldName}" created and linked to the Builder plan.`
          );
        } else {
          setActionMessage(isUk ? `Паспорт поля «${created.fieldName}» створено.` : 'Field passport created.');
        }
      }
      setFieldFormMode('closed');
      setEditingFieldId(null);
      setPrefilledPlanSource(null);
    } catch (err) {
      setFieldFormError(
        err instanceof Error
          ? err.message
          : isUk
            ? 'Помилка збереження паспорта поля.'
            : 'Failed to save field passport.'
      );
    } finally {
      setIsSavingField(false);
    }
  };

  const handleConfirmDeleteField = async (fieldId: string) => {
    setDeletingFieldId(fieldId);
    try {
      await onDeleteField(fieldId);
      setConfirmDeleteFieldId(null);
      if (selectedFieldId === fieldId) {
        setSelectedFieldId(null);
      }
      if (activeFieldId === fieldId) {
        onSelectActiveField(null);
      }
    } finally {
      setDeletingFieldId(null);
    }
  };

  const openCreateSeasonForm = () => {
    setSeasonFormMode('create');
    setEditingSeasonId(null);
    setSeasonYear(String(new Date().getFullYear()));
    setSeasonCropType(CropType.Tomato);
    setSeasonHybridName('');
    setSeasonPlantingDate('');
    setSeasonHarvestDate('');
    setSeasonCropStage('');
    setSeasonRowSpacingCm('');
    setSeasonPlantSpacingCm('');
    setSeasonPlantDensity('');
    setShowSeasonOptional(false);
    setSeasonFormError(null);
  };

  const openEditSeasonForm = (season: FieldSeason) => {
    setSeasonFormMode('edit');
    setEditingSeasonId(season.seasonId);
    setSeasonYear(String(season.year));
    setSeasonCropType(season.cropType);
    setSeasonHybridName(season.hybridName || '');
    setSeasonPlantingDate(season.plantingDate || '');
    setSeasonHarvestDate(season.harvestDate || '');
    setSeasonCropStage(season.cropStage || '');
    setSeasonRowSpacingCm(season.rowSpacingCm ? String(season.rowSpacingCm) : '');
    setSeasonPlantSpacingCm(season.plantSpacingCm ? String(season.plantSpacingCm) : '');
    setSeasonPlantDensity(season.plantDensity ? String(season.plantDensity) : '');
    setShowSeasonOptional(
      Boolean(
        season.hybridName ||
          season.plantingDate ||
          season.harvestDate ||
          season.cropStage ||
          season.rowSpacingCm ||
          season.plantSpacingCm ||
          season.plantDensity
      )
    );
    setSeasonFormError(null);
  };

  const handleAutoCalcDensity = () => {
    const row = parseFloat(seasonRowSpacingCm.replace(',', '.'));
    const plant = parseFloat(seasonPlantSpacingCm.replace(',', '.'));
    const calculated = calculatePlantDensityPerHa(row, plant);
    if (calculated) {
      setSeasonPlantDensity(String(calculated));
    }
  };

  const handleSubmitSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedField) return;
    const parsedYear = parseInt(seasonYear, 10);
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      setSeasonFormError(isUk ? 'Вкажіть коректний рік (2000–2100).' : 'Enter a valid year (2000-2100).');
      return;
    }

    const rowCm = parseFloat(seasonRowSpacingCm.replace(',', '.'));
    const plantCm = parseFloat(seasonPlantSpacingCm.replace(',', '.'));
    const density = parseFloat(seasonPlantDensity.replace(',', '.'));

    const input: SaveFieldSeasonInput = {
      fieldId: selectedField.id,
      year: parsedYear,
      cropType: seasonCropType,
      hybridName: seasonHybridName.trim() || undefined,
      plantingDate: seasonPlantingDate.trim() || undefined,
      harvestDate: seasonHarvestDate.trim() || undefined,
      cropStage: seasonCropStage.trim() || undefined,
      rowSpacingCm: Number.isFinite(rowCm) && rowCm > 0 ? rowCm : undefined,
      plantSpacingCm: Number.isFinite(plantCm) && plantCm > 0 ? plantCm : undefined,
      plantDensity: Number.isFinite(density) && density > 0 ? density : undefined,
    };

    setIsSavingSeason(true);
    setSeasonFormError(null);
    try {
      if (seasonFormMode === 'edit' && editingSeasonId) {
        await onUpdateSeason(editingSeasonId, input);
        setActionMessage(isUk ? `Сезон ${parsedYear} оновлено.` : `Season ${parsedYear} updated.`);
      } else {
        await onCreateSeason(input);
        setActionMessage(isUk ? `Сезон ${parsedYear} додано до паспорта поля.` : `Season ${parsedYear} added.`);
      }
      setSeasonFormMode('closed');
      setEditingSeasonId(null);
    } catch (err) {
      setSeasonFormError(
        err instanceof Error
          ? err.message
          : isUk
            ? 'Помилка збереження сезону.'
            : 'Failed to save season.'
      );
    } finally {
      setIsSavingSeason(false);
    }
  };

  const handleLinkBase = async (planId: string, fieldId?: string, seasonId?: string) => {
    if (!onLinkBasePlan) return;
    setLinkingPlanKey(`base_${planId}`);
    try {
      await onLinkBasePlan(planId, fieldId, seasonId);
      setActionMessage(
        fieldId
          ? isUk
            ? 'Базовий план прив’язано до паспорта поля.'
            : 'Base plan linked to field passport.'
          : isUk
            ? 'Прив’язку базового плану знято.'
            : 'Base plan unlinked.'
      );
    } finally {
      setLinkingPlanKey(null);
    }
  };

  const handleLinkOp = async (opId: string, fieldId?: string, seasonId?: string) => {
    if (!onLinkOperationalPlan) return;
    setLinkingPlanKey(`op_${opId}`);
    try {
      await onLinkOperationalPlan(opId, fieldId, seasonId);
      setActionMessage(
        fieldId
          ? isUk
            ? 'Оперативний план прив’язано до паспорта поля.'
            : 'Operational plan linked to field passport.'
          : isUk
            ? 'Прив’язку оперативного плану знято.'
            : 'Operational plan unlinked.'
      );
    } finally {
      setLinkingPlanKey(null);
    }
  };

  const handlePromoteBase = async (plan: SavedPlan) => {
    if (!onPromoteBasePlanToFieldPassport) return;
    setPromotingPlanKey(`base_${plan.id}`);
    try {
      const created = await onPromoteBasePlanToFieldPassport(plan);
      setSelectedFieldId(created.id);
      onSelectActiveField(created.id);
      if (prefilledPlanSource?.kind === 'base' && prefilledPlanSource.plan.id === plan.id) {
        setPrefilledPlanSource(null);
        setFieldName('');
        setAreaHa('');
      }
      if (fieldFormMode === 'create' && totalUnlinkedCount <= 1) {
        setFieldFormMode('closed');
      }
      setActionMessage(
        isUk
          ? `Створено паспорт поля «${created.fieldName}» та прив’язано базовий план.`
          : `Created field passport "${created.fieldName}" and linked base plan.`
      );
    } finally {
      setPromotingPlanKey(null);
    }
  };

  const handlePromoteOp = async (op: OperationalPlan) => {
    if (!onPromoteOpPlanToFieldPassport) return;
    setPromotingPlanKey(`op_${op.id}`);
    try {
      const created = await onPromoteOpPlanToFieldPassport(op);
      setSelectedFieldId(created.id);
      onSelectActiveField(created.id);
      if (prefilledPlanSource?.kind === 'op' && prefilledPlanSource.plan.id === op.id) {
        setPrefilledPlanSource(null);
        setFieldName('');
        setAreaHa('');
      }
      if (fieldFormMode === 'create' && totalUnlinkedCount <= 1) {
        setFieldFormMode('closed');
      }
      setActionMessage(
        isUk
          ? `Створено паспорт поля «${created.fieldName}» та прив’язано оперативний план.`
          : `Created field passport "${created.fieldName}" and linked operational plan.`
      );
    } finally {
      setPromotingPlanKey(null);
    }
  };

  const seasonById = useMemo(() => {
    const map = new Map<string, FieldSeason>();
    seasons.forEach((s) => map.set(s.seasonId, s));
    return map;
  }, [seasons]);

  return (
    <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {isUk ? 'Паспорти полів' : 'Field Passports'}
              </h1>
              {activeFarmProfile && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {activeFarmProfile.farmName}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isUk
                ? 'Єдина база полів та сезонів вирощування господарства для планів захисту, прогнозу хвороб, живлення та зрошення.'
                : 'Unified field passports and growing seasons for protection plans, disease forecasting, nutrition, and irrigation.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenFarmManager && (
              <button
                type="button"
                onClick={onOpenFarmManager}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
              >
                {isUk ? 'Змінити господарство' : 'Switch farm'}
              </button>
            )}
            <button
              type="button"
              onClick={openCreateFieldForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
            >
              <span>+</span>
              <span>{isUk ? 'Додати поле' : 'Add field'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}
        {actionMessage && (
          <div className="mt-4 flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <span>{actionMessage}</span>
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              className="text-xs font-semibold hover:underline"
            >
              {t('close')}
            </button>
          </div>
        )}
      </div>

      {/* Create / Edit Field Passport Form */}
      {fieldFormMode !== 'closed' && (
        <form
          onSubmit={handleSubmitField}
          className="bg-white dark:bg-[#11192b] rounded-2xl border-2 border-emerald-200 dark:border-emerald-800/80 p-5 sm:p-6 shadow-md space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {fieldFormMode === 'edit'
                  ? isUk
                    ? 'Редагувати паспорт поля'
                    : 'Edit field passport'
                  : isUk
                    ? 'Новий паспорт поля'
                    : 'New field passport'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isUk
                  ? 'Заповніть основні параметри поля та вкажіть його координати вручну. Додаткові параметри можна додати пізніше.'
                  : 'Fill in required field parameters and enter its coordinates manually. Optional parameters can be added anytime.'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeFieldForm}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
            >
              {t('cancel')}
            </button>
          </div>

          {fieldFormError && (
            <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {fieldFormError}
            </div>
          )}

          {/* Available Builder-created fields without a passport (always shown when creating a new field) */}
          {fieldFormMode === 'create' && totalUnlinkedCount > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {isUk
                      ? `Поля, додані через Конструктор (${totalUnlinkedCount})`
                      : `Fields added via Builder (${totalUnlinkedCount})`}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isUk
                      ? 'Оберіть поле зі списку, щоб підставити його дані у форму нижче, або створіть паспорт одразу в один клік.'
                      : 'Select a field to prefill the form below, or create its passport immediately in one click.'}
                  </p>
                </div>
                {prefilledPlanSource && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrefilledPlanSource(null);
                      setFieldName('');
                      setAreaHa('');
                    }}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline whitespace-nowrap shrink-0"
                  >
                    {isUk ? 'Скинути вибір' : 'Clear selection'}
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192b] max-h-60 overflow-y-auto">
                {unlinkedBasePlans.map((plan) => {
                  const isPicked =
                    prefilledPlanSource?.kind === 'base' && prefilledPlanSource.plan.id === plan.id;
                  return (
                    <div
                      key={plan.id}
                      className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs transition-colors ${
                        isPicked ? 'bg-emerald-50/90 dark:bg-emerald-950/40' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {plan.fieldName || t(plan.cropType)}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium text-blue-700 dark:text-blue-400">
                            {isUk ? 'Базовий' : 'Base'}
                          </span>
                          {' · '}
                          {t(plan.cropType)}
                          {plan.hybridName ? ` (${plan.hybridName})` : ''}
                          {' · '}
                          <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                            {plan.area} {plan.areaUnit}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => applyPlanToCreateForm({ kind: 'base', plan })}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            isPicked
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700'
                          }`}
                        >
                          {isPicked
                            ? isUk
                              ? '✓ У формі'
                              : '✓ In form'
                            : isUk
                              ? 'Підставити'
                              : 'Use in form'}
                        </button>
                        {onPromoteBasePlanToFieldPassport && (
                          <button
                            type="button"
                            disabled={promotingPlanKey === `base_${plan.id}`}
                            onClick={() => void handlePromoteBase(plan)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                          >
                            {promotingPlanKey === `base_${plan.id}`
                              ? isUk
                                ? 'Створення...'
                                : 'Creating...'
                              : isUk
                                ? 'Створити одразу'
                                : 'Create now'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {unlinkedOpPlans.map((op) => {
                  const isPicked =
                    prefilledPlanSource?.kind === 'op' && prefilledPlanSource.plan.id === op.id;
                  return (
                    <div
                      key={op.id}
                      className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs transition-colors ${
                        isPicked ? 'bg-emerald-50/90 dark:bg-emerald-950/40' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {op.fieldName || op.operationalName || t(op.cropType)}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium text-teal-700 dark:text-teal-400">
                            {isUk ? 'Оперативний' : 'Operational'}
                          </span>
                          {' · '}
                          {t(op.cropType)}
                          {' · '}
                          <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                            {op.area} {op.areaUnit}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => applyPlanToCreateForm({ kind: 'op', plan: op })}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            isPicked
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700'
                          }`}
                        >
                          {isPicked
                            ? isUk
                              ? '✓ У формі'
                              : '✓ In form'
                            : isUk
                              ? 'Підставити'
                              : 'Use in form'}
                        </button>
                        {onPromoteOpPlanToFieldPassport && (
                          <button
                            type="button"
                            disabled={promotingPlanKey === `op_${op.id}`}
                            onClick={() => void handlePromoteOp(op)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                          >
                            {promotingPlanKey === `op_${op.id}`
                              ? isUk
                                ? 'Створення...'
                                : 'Creating...'
                              : isUk
                                ? 'Створити одразу'
                                : 'Create now'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {prefilledPlanSource && (
                <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-lg px-3 py-2">
                  {isUk
                    ? `Дані підставлено з плану «${
                        prefilledPlanSource.plan.fieldName ||
                        (prefilledPlanSource.kind === 'op'
                          ? prefilledPlanSource.plan.operationalName
                          : '') ||
                        t(prefilledPlanSource.plan.cropType)
                      }». Після збереження план та його сезон автоматично прив’яжуться до нового паспорта.`
                    : `Prefilled from plan "${
                        prefilledPlanSource.plan.fieldName || t(prefilledPlanSource.plan.cropType)
                      }". Saving will automatically create its season and link the plan.`}
                </div>
              )}
            </div>
          )}

          {/* Required Parameters Block */}
          <div className="space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {isUk ? 'Обов’язкові параметри' : 'Required parameters'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {isUk ? 'Назва поля *' : 'Field name *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={fieldName}
                  onChange={(e) => setFieldName(e.target.value)}
                  placeholder={isUk ? 'Напр. Поле №1 (Північне)' : 'e.g. North Field #1'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {isUk ? 'Площа, га *' : 'Area (ha) *'}
                </label>
                <input
                  type="number"
                  required
                  min="0.001"
                  max="1000000"
                  step="any"
                  value={areaHa}
                  onChange={(e) => setAreaHa(e.target.value)}
                  placeholder="12.5"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {isUk ? 'Тип вирощування *' : 'Cultivation type *'}
                </label>
                <div className="grid grid-cols-2 gap-1.5 h-10">
                  <button
                    type="button"
                    onClick={() => setCultivationType('open_field')}
                    className={`rounded-lg border text-xs font-semibold transition-colors ${
                      cultivationType === 'open_field'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {isUk ? 'Відкритий ґрунт' : 'Open field'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCultivationType('greenhouse')}
                    className={`rounded-lg border text-xs font-semibold transition-colors ${
                      cultivationType === 'greenhouse'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {isUk ? 'Теплиця' : 'Greenhouse'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {isUk ? 'Країна' : 'Country'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Україна"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {isUk ? 'Область / Регіон (необов’язково)' : 'Region (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder={isUk ? 'Напр. Київська обл.' : 'e.g. Kyiv Oblast'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {isUk ? 'Часовий пояс (Timezone)' : 'Timezone'}
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Europe/Kyiv"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            {/* Manual Field Coordinates Input (Optional) */}
            <div className="pt-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {isUk
                      ? 'Координати поля (необов’язково — введення вручну)'
                      : 'Field coordinates (optional — manual entry)'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isUk
                      ? 'Введіть широту й довготу в десяткових градусах (або вставте пару «49.8397, 24.0297» у поле широти). Можна додати пізніше.'
                      : 'Enter latitude and longitude in decimal degrees (or paste a "49.8397, 24.0297" pair into Latitude). Can be added later.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUseBrowserGps}
                  disabled={isLocatingGps}
                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {isLocatingGps
                    ? isUk
                      ? 'Визначення GPS...'
                      : 'Locating GPS...'
                    : isUk
                      ? 'Взяти поточний GPS'
                      : 'Use current GPS'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {isUk ? 'Широта (Latitude)' : 'Latitude'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={latitudeText}
                    onChange={(e) => handleLatitudeInputChange(e.target.value)}
                    placeholder="49.839700"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {isUk ? 'Довгота (Longitude)' : 'Longitude'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={longitudeText}
                    onChange={(e) => {
                      setLongitudeText(e.target.value);
                      setGeoStatus(null);
                    }}
                    placeholder="24.029700"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {geoStatus && (
                <p className="text-xs text-slate-600 dark:text-slate-300">{geoStatus}</p>
              )}
            </div>
          </div>

          {/* Optional Parameters Accordion */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowFieldOptional((prev) => !prev)}
              className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 transition-colors"
            >
              <span>
                {isUk
                  ? 'Додаткові параметри (необов’язково — ґрунт, полив)'
                  : 'Additional parameters (optional — soil, irrigation)'}
              </span>
              <span className="text-slate-500">{showFieldOptional ? '▲' : '▼'}</span>
            </button>

            {showFieldOptional && (
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 bg-white dark:bg-[#11192b]">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isUk ? 'Тип ґрунту (необов’язково)' : 'Soil type (optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={soilType}
                    onChange={(e) => setSoilType(e.target.value)}
                    placeholder={isUk ? 'Напр. Чорнозем типовий' : 'e.g. Chernozem / Loam'}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {SOIL_TYPE_PRESETS_UK.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSoilType(preset)}
                        className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isUk ? 'Тип поливу (необов’язково)' : 'Irrigation type (optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={irrigationType}
                    onChange={(e) => setIrrigationType(e.target.value)}
                    placeholder={isUk ? 'Напр. Краплинне зрошення' : 'e.g. Drip irrigation'}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {IRRIGATION_TYPE_PRESETS_UK.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setIrrigationType(preset)}
                        className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeFieldForm}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSavingField}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors"
            >
              {isSavingField
                ? isUk
                  ? 'Збереження...'
                  : 'Saving...'
                : fieldFormMode === 'edit'
                  ? isUk
                    ? 'Зберегти зміни'
                    : 'Save changes'
                  : isUk
                    ? 'Створити паспорт поля'
                    : 'Create field passport'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split View: Field List + Field Passport Details & Seasons */}
      {isLoading ? (
        <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          {isUk ? 'Завантаження паспортів полів...' : 'Loading field passports...'}
        </div>
      ) : fields.length === 0 && fieldFormMode === 'closed' ? (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
            <div className="text-lg font-bold text-slate-900 dark:text-white">
              {isUk ? 'У цьому господарстві ще немає паспортів полів' : 'No field passports in this farm yet'}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
              {isUk
                ? 'Створіть перший паспорт поля тут або збережіть систему у Конструкторі — паспорт створиться автоматично.'
                : 'Create your first field passport here or save a system in the Builder — a unified passport will be created automatically.'}
            </p>
            <button
              type="button"
              onClick={openCreateFieldForm}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm whitespace-nowrap shrink-0 transition-colors"
            >
              <span>+</span>
              <span>{isUk ? 'Створити перше поле' : 'Create first field'}</span>
            </button>
          </div>

          {totalUnlinkedCount > 0 && (
            <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {isUk
                    ? `Поля зі збережених планів Конструктора (${totalUnlinkedCount})`
                    : `Fields from saved Builder plans (${totalUnlinkedCount})`}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {isUk
                    ? 'Раніше створені плани не об’єднуються автоматично за назвою. Оберіть «Створити паспорт» для миттєвого перенесення або «У форму», щоб додати координати й параметри перед збереженням.'
                    : 'Previously saved plans are never auto-merged by name. Choose "Create passport" for instant promotion or "To form" to add coordinates before saving.'}
                </p>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 max-h-80 overflow-y-auto">
                {unlinkedBasePlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-white dark:bg-[#11192b] text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {plan.fieldName || t(plan.cropType)}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-medium text-blue-700 dark:text-blue-400">
                          {isUk ? 'Базовий' : 'Base'}
                        </span>
                        {' · '}
                        {t(plan.cropType)}
                        {plan.hybridName ? ` (${plan.hybridName})` : ''}
                        {' · '}
                        <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                          {plan.area} {plan.areaUnit}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openCreateFieldFromPlan({ kind: 'base', plan })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 hover:text-emerald-700 text-slate-700 dark:text-slate-200 font-semibold whitespace-nowrap shrink-0 transition-colors"
                      >
                        {isUk ? 'У форму' : 'To form'}
                      </button>
                      {onPromoteBasePlanToFieldPassport && (
                        <button
                          type="button"
                          disabled={promotingPlanKey === `base_${plan.id}`}
                          onClick={() => void handlePromoteBase(plan)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                        >
                          {promotingPlanKey === `base_${plan.id}`
                            ? isUk
                              ? 'Створення...'
                              : 'Creating...'
                            : isUk
                              ? 'Створити паспорт'
                              : 'Create passport'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {unlinkedOpPlans.map((op) => (
                  <div
                    key={op.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-white dark:bg-[#11192b] text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {op.fieldName || op.operationalName || t(op.cropType)}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-medium text-teal-700 dark:text-teal-400">
                          {isUk ? 'Оперативний' : 'Operational'}
                        </span>
                        {' · '}
                        {t(op.cropType)}
                        {' · '}
                        <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                          {op.area} {op.areaUnit}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openCreateFieldFromPlan({ kind: 'op', plan: op })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 hover:text-emerald-700 text-slate-700 dark:text-slate-200 font-semibold whitespace-nowrap shrink-0 transition-colors"
                      >
                        {isUk ? 'У форму' : 'To form'}
                      </button>
                      {onPromoteOpPlanToFieldPassport && (
                        <button
                          type="button"
                          disabled={promotingPlanKey === `op_${op.id}`}
                          onClick={() => void handlePromoteOp(op)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                        >
                          {promotingPlanKey === `op_${op.id}`
                            ? isUk
                              ? 'Створення...'
                              : 'Creating...'
                            : isUk
                              ? 'Створити паспорт'
                              : 'Create passport'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : fields.length === 0 ? null : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Fields List + Always-accessible Builder fields without passport */}
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isUk ? `Поля господарства (${fields.length})` : `Farm fields (${fields.length})`}
                </span>
                <button
                  type="button"
                  onClick={openCreateFieldForm}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                >
                  + {isUk ? 'Нове' : 'New'}
                </button>
              </div>

              {fields.length > 3 && (
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isUk ? 'Пошук поля або регіону...' : 'Search field or region...'}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              )}

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
                {filteredFields.map((field) => {
                  const isSelected = selectedField?.id === field.id;
                  const isActive = activeFieldId === field.id;
                  const fSeasons = seasonsByFieldId.get(field.id) || [];
                  const linkedCount =
                    savedPlans.filter((p) => p.fieldId === field.id).length +
                    operationalPlans.filter((p) => p.fieldId === field.id).length;

                  return (
                    <button
                      key={field.id}
                      type="button"
                      onClick={() => {
                        setSelectedFieldId(field.id);
                        setSeasonFormMode('closed');
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-all ${
                        isSelected
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 shadow-sm'
                          : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {field.fieldName}
                        </div>
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                          {field.areaHa} га
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {field.region && (
                          <>
                            <span>{field.region}</span>
                            <span>•</span>
                          </>
                        )}
                        <span>
                          {field.cultivationType === 'greenhouse'
                            ? isUk
                              ? 'Теплиця'
                              : 'Greenhouse'
                            : isUk
                              ? 'Відкритий ґрунт'
                              : 'Open field'}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums">
                          {isUk ? `Сезонів: ${fSeasons.length}` : `Seasons: ${fSeasons.length}`} ·{' '}
                          {isUk ? `Планів: ${linkedCount}` : `Plans: ${linkedCount}`}
                        </span>
                        {isActive && (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            ● {isUk ? 'Активне' : 'Active'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {totalUnlinkedCount > 0 && (
              <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 shadow-sm">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {isUk
                      ? `З Конструктора без паспорта (${totalUnlinkedCount})`
                      : `From Builder without passport (${totalUnlinkedCount})`}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {isUk
                      ? 'Створіть паспорт поля з наявного плану в один клік або відкрийте дані у формі.'
                      : 'Create a field passport from an existing Builder plan or open it in the form.'}
                  </p>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {unlinkedBasePlans.map((plan) => (
                    <div
                      key={plan.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 space-y-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {plan.fieldName || t(plan.cropType)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium text-blue-700 dark:text-blue-400">
                            {isUk ? 'Базовий' : 'Base'}
                          </span>
                          {' · '}
                          {t(plan.cropType)}
                          {' · '}
                          <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                            {plan.area} {plan.areaUnit}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onPromoteBasePlanToFieldPassport && (
                          <button
                            type="button"
                            disabled={promotingPlanKey === `base_${plan.id}`}
                            onClick={() => void handlePromoteBase(plan)}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap disabled:opacity-60 transition-colors"
                          >
                            {promotingPlanKey === `base_${plan.id}`
                              ? isUk
                                ? 'Створення...'
                                : 'Creating...'
                              : isUk
                                ? 'Створити паспорт'
                                : 'Create passport'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openCreateFieldFromPlan({ kind: 'base', plan })}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 hover:text-emerald-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
                        >
                          {isUk ? 'У форму' : 'To form'}
                        </button>
                      </div>
                    </div>
                  ))}
                  {unlinkedOpPlans.map((op) => (
                    <div
                      key={op.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 space-y-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {op.fieldName || op.operationalName || t(op.cropType)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium text-teal-700 dark:text-teal-400">
                            {isUk ? 'Оперативний' : 'Operational'}
                          </span>
                          {' · '}
                          {t(op.cropType)}
                          {' · '}
                          <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                            {op.area} {op.areaUnit}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onPromoteOpPlanToFieldPassport && (
                          <button
                            type="button"
                            disabled={promotingPlanKey === `op_${op.id}`}
                            onClick={() => void handlePromoteOp(op)}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap disabled:opacity-60 transition-colors"
                          >
                            {promotingPlanKey === `op_${op.id}`
                              ? isUk
                                ? 'Створення...'
                                : 'Creating...'
                              : isUk
                                ? 'Створити паспорт'
                                : 'Create passport'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openCreateFieldFromPlan({ kind: 'op', plan: op })}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 hover:text-emerald-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
                        >
                          {isUk ? 'У форму' : 'To form'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Selected Field Details, Seasons & Linked Plans */}
          <div className="lg:col-span-8 space-y-4">
            {selectedField && (
              <>
                {/* Passport Summary Card */}
                <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white break-words">
                          {selectedField.fieldName}
                        </h2>
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {selectedField.cultivationType === 'greenhouse'
                            ? isUk
                              ? 'Теплиця'
                              : 'Greenhouse'
                            : isUk
                              ? 'Відкритий ґрунт'
                              : 'Open field'}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600 dark:text-slate-400">
                        {[selectedField.country, selectedField.region].filter(Boolean).join(', ')} ·{' '}
                        <strong className="text-slate-900 dark:text-white tabular-nums">
                          {selectedField.areaHa} га
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onOpenBuilderForField && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBuilderForField(selectedField, selectedFieldSeasons[0])
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors"
                        >
                          {isUk ? '+ План захисту' : '+ Protection plan'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectActiveField(selectedField.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          activeFieldId === selectedField.id
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-white dark:bg-slate-900 border-emerald-300 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50'
                        }`}
                      >
                        {activeFieldId === selectedField.id
                          ? isUk
                            ? '✓ Вибране поле'
                            : '✓ Selected field'
                          : isUk
                            ? 'Вибрати як активне'
                            : 'Set active'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditFieldForm(selectedField)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {isUk ? 'Редагувати' : 'Edit'}
                      </button>
                      {confirmDeleteFieldId === selectedField.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingFieldId === selectedField.id}
                            onClick={() => void handleConfirmDeleteField(selectedField.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                          >
                            {isUk ? 'Підтвердити' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFieldId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600"
                          >
                            {t('cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFieldId(selectedField.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          {t('delete')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Key Passport Metadata Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        {isUk ? 'Координати' : 'Coordinates'}
                      </div>
                      {typeof selectedField.latitude === 'number' &&
                      typeof selectedField.longitude === 'number' ? (
                        <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {selectedField.latitude.toFixed(5)}, {selectedField.longitude.toFixed(5)}
                        </div>
                      ) : (
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-500">
                            {isUk ? 'Не вказано' : 'Not set'}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditFieldForm(selectedField)}
                            className="text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            {isUk ? 'Додати' : 'Add'}
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        {isUk ? 'Часовий пояс' : 'Timezone'}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                        {selectedField.timezone}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        {isUk ? 'Тип ґрунту' : 'Soil type'}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                        {selectedField.soilType || (isUk ? 'Не вказано' : 'Not set')}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        {isUk ? 'Тип поливу' : 'Irrigation'}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                        {selectedField.irrigationType || (isUk ? 'Не вказано' : 'Not set')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Seasons Card */}
                <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {isUk
                          ? `Сезони вирощування (${selectedFieldSeasons.length})`
                          : `Growing seasons (${selectedFieldSeasons.length})`}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isUk
                          ? 'Окремі сезони за роками з культурою, гібридом, датами та схемою посадки.'
                          : 'Per-year growing seasons with crop, hybrid, dates, and plant spacing.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateSeasonForm}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
                    >
                      <span>+</span>
                      <span>{isUk ? 'Додати сезон' : 'Add season'}</span>
                    </button>
                  </div>

                  {/* Season Form */}
                  {seasonFormMode !== 'closed' && (
                    <form
                      onSubmit={handleSubmitSeason}
                      className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {seasonFormMode === 'edit'
                            ? isUk
                              ? 'Редагувати сезон'
                              : 'Edit season'
                            : isUk
                              ? 'Новий сезон вирощування'
                              : 'New growing season'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSeasonFormMode('closed')}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                        >
                          {t('cancel')}
                        </button>
                      </div>

                      {seasonFormError && (
                        <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                          {seasonFormError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            {isUk ? 'Рік *' : 'Year *'}
                          </label>
                          <input
                            type="number"
                            required
                            min={2000}
                            max={2100}
                            value={seasonYear}
                            onChange={(e) => setSeasonYear(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            {isUk ? 'Культура *' : 'Crop *'}
                          </label>
                          <select
                            value={seasonCropType}
                            onChange={(e) => setSeasonCropType(e.target.value as CropType)}
                            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                          >
                            {Object.values(CropType).map((crop) => (
                              <option key={crop} value={crop}>
                                {t(crop)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Optional season details */}
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setShowSeasonOptional((prev) => !prev)}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <span>
                            {isUk
                              ? 'Додаткові параметри сезону (гібрид, дати, фаза, схема посадки)'
                              : 'Optional season details (hybrid, dates, stage, spacing)'}
                          </span>
                          <span>{showSeasonOptional ? '▲' : '▼'}</span>
                        </button>
                        {showSeasonOptional && (
                          <div className="p-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isUk ? 'Гібрид / сорт' : 'Hybrid / cultivar'}
                              </label>
                              <input
                                type="text"
                                maxLength={120}
                                value={seasonHybridName}
                                onChange={(e) => setSeasonHybridName(e.target.value)}
                                placeholder={isUk ? 'Напр. Бобкат F1' : 'e.g. Bobcat F1'}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isUk ? 'Дата посіву / висадки' : 'Planting date'}
                              </label>
                              <input
                                type="date"
                                value={seasonPlantingDate}
                                onChange={(e) => setSeasonPlantingDate(e.target.value)}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isUk ? 'Очікуваний збір' : 'Harvest date'}
                              </label>
                              <input
                                type="date"
                                value={seasonHarvestDate}
                                onChange={(e) => setSeasonHarvestDate(e.target.value)}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-3">
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isUk ? 'Фаза розвитку культури' : 'Crop stage'}
                              </label>
                              <input
                                type="text"
                                maxLength={100}
                                value={seasonCropStage}
                                onChange={(e) => setSeasonCropStage(e.target.value)}
                                placeholder={isUk ? 'Напр. Вегетативний ріст' : 'e.g. Vegetative growth'}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                              <div className="flex flex-wrap gap-1 mt-1">
                                {CROP_STAGE_PRESETS_UK.map((stage) => (
                                  <button
                                    key={stage}
                                    type="button"
                                    onClick={() => setSeasonCropStage(stage)}
                                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-800"
                                  >
                                    {stage}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isUk ? 'Міжряддя, см' : 'Row spacing (cm)'}
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="5000"
                                step="any"
                                value={seasonRowSpacingCm}
                                onChange={(e) => setSeasonRowSpacingCm(e.target.value)}
                                placeholder="140"
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isUk ? 'Крок у ряду, см' : 'Plant spacing (cm)'}
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="5000"
                                step="any"
                                value={seasonPlantSpacingCm}
                                onChange={(e) => setSeasonPlantSpacingCm(e.target.value)}
                                placeholder="30"
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                                {isUk ? 'Густота, росл./га' : 'Plant density (/ha)'}
                              </label>
                              <div className="flex gap-1.5">
                                <input
                                  type="number"
                                  min="1"
                                  max="100000000"
                                  step="1"
                                  value={seasonPlantDensity}
                                  onChange={(e) => setSeasonPlantDensity(e.target.value)}
                                  placeholder="23810"
                                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={handleAutoCalcDensity}
                                  title={
                                    isUk
                                      ? 'Розрахувати автоматично за міжряддям і кроком'
                                      : 'Auto-calculate from spacing'
                                  }
                                  className="px-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-semibold whitespace-nowrap hover:bg-emerald-100"
                                >
                                  {isUk ? 'Авто' : 'Auto'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSeasonFormMode('closed')}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600"
                        >
                          {t('cancel')}
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingSeason}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                        >
                          {isSavingSeason
                            ? isUk
                              ? 'Збереження...'
                              : 'Saving...'
                            : seasonFormMode === 'edit'
                              ? isUk
                                ? 'Оновити сезон'
                                : 'Update season'
                              : isUk
                                ? 'Зберегти сезон'
                                : 'Save season'}
                        </button>
                      </div>
                    </form>
                  )}

                  {selectedFieldSeasons.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-500">
                      {isUk
                        ? 'Для цього поля ще не додано жодного сезону вирощування.'
                        : 'No growing seasons added for this field yet.'}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedFieldSeasons.map((season) => (
                        <div
                          key={season.seasonId}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-bold tabular-nums">
                                {season.year}
                              </span>
                              <span className="font-bold text-sm text-slate-900 dark:text-white">
                                {t(season.cropType)}
                              </span>
                              {season.hybridName && (
                                <span className="text-xs text-slate-600 dark:text-slate-300">
                                  ({season.hybridName})
                                </span>
                              )}
                              {season.cropStage && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                                  {season.cropStage}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {season.plantingDate && (
                                <span>
                                  {isUk ? 'Посів/висадка' : 'Planting'}: {season.plantingDate}
                                </span>
                              )}
                              {season.harvestDate && (
                                <span>
                                  {isUk ? 'Збір' : 'Harvest'}: {season.harvestDate}
                                </span>
                              )}
                              {season.rowSpacingCm && season.plantSpacingCm && (
                                <span>
                                  {isUk ? 'Схема' : 'Spacing'}: {season.rowSpacingCm}×
                                  {season.plantSpacingCm} см
                                </span>
                              )}
                              {season.plantDensity && (
                                <span>
                                  {isUk ? 'Густота' : 'Density'}:{' '}
                                  {season.plantDensity.toLocaleString('uk-UA')} росл./га
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {onOpenBuilderForField && (
                              <button
                                type="button"
                                onClick={() => onOpenBuilderForField(selectedField, season)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold"
                              >
                                {isUk ? 'Створити план' : 'Create plan'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditSeasonForm(season)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                            >
                              {isUk ? 'Змінити' : 'Edit'}
                            </button>
                            {confirmDeleteSeasonId === season.seasonId ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteSeason(season.seasonId);
                                    setConfirmDeleteSeasonId(null);
                                  }}
                                  className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                                >
                                  {isUk ? 'Так' : 'Yes'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSeasonId(null)}
                                  className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600"
                                >
                                  {t('cancel')}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSeasonId(season.seasonId)}
                                className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                              >
                                {t('delete')}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Linked Plans & Legacy Plan Explicit Linking Card */}
                <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {isUk
                          ? `Прив’язані плани захисту (${linkedBasePlans.length + linkedOpPlans.length})`
                          : `Linked protection plans (${linkedBasePlans.length + linkedOpPlans.length})`}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isUk
                          ? 'Існуючі плани не об’єднуються автоматично — ви самі контролюєте прив’язку до паспорта поля.'
                          : 'Legacy plans are never merged automatically — link them explicitly when ready.'}
                      </p>
                    </div>
                    {totalUnlinkedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowUnlinkedPlans((prev) => !prev)}
                        className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold"
                      >
                        {showUnlinkedPlans
                          ? isUk
                            ? 'Сховати неприв’язані'
                            : 'Hide unlinked'
                          : isUk
                            ? `Прив’язати існуючі плани (${totalUnlinkedCount})`
                            : `Link existing plans (${totalUnlinkedCount})`}
                      </button>
                    )}
                  </div>

                  {linkedBasePlans.length === 0 && linkedOpPlans.length === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {isUk
                        ? 'До цього паспорта поля ще не прив’язано жодного плану.'
                        : 'No plans linked to this field passport yet.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {linkedBasePlans.map((plan) => {
                        const linkedSeason = plan.seasonId ? seasonById.get(plan.seasonId) : null;
                        return (
                          <div
                            key={plan.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">
                                {isUk ? 'Базовий' : 'Base'}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {plan.fieldName || t(plan.cropType)} · {t(plan.cropType)}
                              </span>
                              <span className="text-slate-500 tabular-nums">
                                {plan.area} {plan.areaUnit}
                              </span>
                              {linkedSeason && (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                                  {linkedSeason.year} · {t(linkedSeason.cropType)}
                                </span>
                              )}
                            </div>
                            {onLinkBasePlan && (
                              <button
                                type="button"
                                disabled={linkingPlanKey === `base_${plan.id}`}
                                onClick={() => void handleLinkBase(plan.id, undefined, undefined)}
                                className="text-xs font-semibold text-slate-500 hover:text-red-600"
                              >
                                {isUk ? 'Відв’язати' : 'Unlink'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {linkedOpPlans.map((op) => {
                        const linkedSeason = op.seasonId ? seasonById.get(op.seasonId) : null;
                        return (
                          <div
                            key={op.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold">
                                {isUk ? 'Оперативний' : 'Operational'}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {op.fieldName || t(op.cropType)} · {t(op.cropType)}
                              </span>
                              <span className="text-slate-500 tabular-nums">
                                {op.area} {op.areaUnit}
                              </span>
                              {linkedSeason && (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                                  {linkedSeason.year} · {t(linkedSeason.cropType)}
                                </span>
                              )}
                            </div>
                            {onLinkOperationalPlan && (
                              <button
                                type="button"
                                disabled={linkingPlanKey === `op_${op.id}`}
                                onClick={() => void handleLinkOp(op.id, undefined, undefined)}
                                className="text-xs font-semibold text-slate-500 hover:text-red-600"
                              >
                                {isUk ? 'Відв’язати' : 'Unlink'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Explicit Legacy Linking Panel */}
                  {showUnlinkedPlans && totalUnlinkedCount > 0 && (
                    <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-blue-900 dark:text-blue-200">
                          {isUk
                            ? `Оберіть старі плани для прив’язки до «${selectedField.fieldName}»:`
                            : `Select existing plans to link to "${selectedField.fieldName}":`}
                        </span>
                        {selectedFieldSeasons.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-slate-600 dark:text-slate-300">
                              {isUk ? 'Сезон:' : 'Season:'}
                            </span>
                            <select
                              value={linkSeasonSelection}
                              onChange={(e) => setLinkSeasonSelection(e.target.value)}
                              className="h-8 px-2 rounded-lg border border-blue-200 bg-white dark:bg-slate-900 text-xs"
                            >
                              <option value="">
                                {isUk ? 'Без прив’язки сезону' : 'No season'}
                              </option>
                              {selectedFieldSeasons.map((s) => (
                                <option key={s.seasonId} value={s.seasonId}>
                                  {s.year} · {t(s.cropType)}
                                  {s.hybridName ? ` (${s.hybridName})` : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {unlinkedBasePlans.map((plan) => (
                          <div
                            key={plan.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-blue-700 mr-1.5">
                                [{isUk ? 'Базовий' : 'Base'}]
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {plan.fieldName || t(plan.cropType)}
                              </span>{' '}
                              · {t(plan.cropType)} ({plan.area} {plan.areaUnit})
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {onPromoteBasePlanToFieldPassport && (
                                <button
                                  type="button"
                                  disabled={promotingPlanKey === `base_${plan.id}`}
                                  onClick={() => void handlePromoteBase(plan)}
                                  className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold disabled:opacity-60"
                                >
                                  {promotingPlanKey === `base_${plan.id}`
                                    ? isUk
                                      ? 'Створення...'
                                      : 'Creating...'
                                    : isUk
                                      ? '+ Окремий паспорт'
                                      : '+ Separate passport'}
                                </button>
                              )}
                              {onLinkBasePlan && (
                                <button
                                  type="button"
                                  disabled={linkingPlanKey === `base_${plan.id}`}
                                  onClick={() =>
                                    void handleLinkBase(
                                      plan.id,
                                      selectedField.id,
                                      linkSeasonSelection || undefined
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-60"
                                >
                                  {isUk ? 'Прив’язати сюди' : 'Link here'}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                        {unlinkedOpPlans.map((op) => (
                          <div
                            key={op.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-teal-700 mr-1.5">
                                [{isUk ? 'Оперативний' : 'Operational'}]
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {op.fieldName || t(op.cropType)}
                              </span>{' '}
                              · {t(op.cropType)} ({op.area} {op.areaUnit})
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {onPromoteOpPlanToFieldPassport && (
                                <button
                                  type="button"
                                  disabled={promotingPlanKey === `op_${op.id}`}
                                  onClick={() => void handlePromoteOp(op)}
                                  className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold disabled:opacity-60"
                                >
                                  {promotingPlanKey === `op_${op.id}`
                                    ? isUk
                                      ? 'Створення...'
                                      : 'Creating...'
                                    : isUk
                                      ? '+ Окремий паспорт'
                                      : '+ Separate passport'}
                                </button>
                              )}
                              {onLinkOperationalPlan && (
                                <button
                                  type="button"
                                  disabled={linkingPlanKey === `op_${op.id}`}
                                  onClick={() =>
                                    void handleLinkOp(
                                      op.id,
                                      selectedField.id,
                                      linkSeasonSelection || undefined
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-60"
                                >
                                  {isUk ? 'Прив’язати сюди' : 'Link here'}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FieldPassportsPage;
