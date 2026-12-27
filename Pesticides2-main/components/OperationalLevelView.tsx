import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CropData,
  CropType,
  FieldPassport,
  FieldSeason,
  ForecastAdjustmentRecord,
  InterimStockDeduction,
  OperationalPlan,
  OperationalTreatment,
  OperationalTreatmentStatus,
  PlotType,
  ProcurementRequest,
  ProcurementRequestStatus,
  Product,
  ProductPriceEntry,
  ProductStockEntry,
  SaveForecastAdjustmentInput,
  SavedPlan,
  TankMixCompatibilityDatabase,
  UnifiedCatalogProduct,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  buildOperationalWeeklySchedules,
  OperationalWeekScheduleBucket,
  OperationalWeeklySprayEvent,
  parseLocalDate,
  resolveOperationalTreatmentDate,
} from '../services/weeklyScheduleService';
import {
  buildOperationalPlanFromBase,
  isTreatmentModifiedFromBase,
} from '../services/operationalPlanDbService';
import { exportOperationalWeeksToPdf } from '../services/weeklySchedulePdfService';
import { formatAmount, getNumericAmountForArea, localizeRate } from '../services/calculationService';
import { getProductResistanceSummary } from '../services/resistanceService';
import {
  computeWarehouseDeductionInputs,
  computeWarehouseRestockInputs,
  computeWarehouseRestoreInputs,
  fromBaseDimensionAmount,
  rawUnitToPackUnit,
} from '../services/interimProcurementService';
import {
  findProductStockEntry,
  toBaseDimensionAmount,
} from '../services/systemsAnalyticsService';
import { evaluateSingleEventPhi } from '../services/phiService';
import { CreateProcurementRequestInput } from '../services/procurementDbService';
import { SaveProductStockInput } from '../services/stockDbService';
import ResistanceClassBadge from './ResistanceClassBadge';
import CollapsibleInfo from './CollapsibleInfo';
import OperationalTreatmentEditorModal from './OperationalTreatmentEditorModal';
import OperationalExecutionModal, { ExecutionStockSyncPayload } from './OperationalExecutionModal';
import InterimTreatmentModal from './InterimTreatmentModal';
import TankMixCalculatorModal from './TankMixCalculatorModal';
import OperationalScheduleCalendar from './OperationalScheduleCalendar';
import TomatoForecasterPanel from './TomatoForecasterPanel';
import {
  convertHaToPlanArea,
  sortFieldSeasonsDesc,
} from '../services/fieldPassportDbService';

interface OperationalLevelViewProps {
  savedPlans: SavedPlan[];
  operationalPlans: OperationalPlan[];
  fields?: FieldPassport[];
  fieldSeasons?: FieldSeason[];
  isOperationalLoading: boolean;
  operationalError: string | null;
  firebaseUser: User | null;
  compatibilityDb: TankMixCompatibilityDatabase;
  effectiveCropData: Record<CropType, CropData>;
  unifiedCatalogProducts: UnifiedCatalogProduct[];
  productStock: ProductStockEntry[];
  productPrices: ProductPriceEntry[];
  procurementRequests: ProcurementRequest[];
  isProcurementLoading: boolean;
  procurementError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  onCreateOperationalPlan: (planData: Omit<OperationalPlan, 'id'>) => Promise<OperationalPlan>;
  onUpdateOperationalPlan: (
    operationalPlanId: string,
    planData: Omit<OperationalPlan, 'id'>
  ) => Promise<void>;
  onDeleteOperationalPlan: (operationalPlanId: string) => Promise<void>;
  onLinkOperationalPlanToFieldSeason?: (
    operationalPlanId: string,
    fieldId?: string,
    seasonId?: string
  ) => Promise<void>;
  onPromoteOpPlanToFieldPassport?: (opPlan: OperationalPlan) => Promise<FieldPassport>;
  onOpenFieldsPage?: () => void;
  onSaveBasePlan?: (plan: Omit<SavedPlan, 'id'>) => Promise<SavedPlan | void> | SavedPlan | void;
  onSaveProductStock: (input: SaveProductStockInput, existingId?: string) => Promise<void>;
  onSaveProductStockBatch?: (items: SaveProductStockInput[]) => Promise<void>;
  onCreateProcurementRequest: (
    input: CreateProcurementRequestInput
  ) => Promise<ProcurementRequest>;
  onUpdateProcurementRequestStatus: (
    requestId: string,
    status: ProcurementRequestStatus,
    stockRestockedAtMs?: number
  ) => Promise<void>;
  onDeleteProcurementRequest: (requestId: string) => Promise<void>;
  onOpenBasePlan: (basePlan: SavedPlan) => void;
  onSwitchToBaseLevel: () => void;
  activeFarmId?: string;
  forecastAdjustments?: ForecastAdjustmentRecord[];
  onSaveForecastAdjustment?: (
    input: SaveForecastAdjustmentInput
  ) => Promise<ForecastAdjustmentRecord | void>;
}

type OperationalSubTab = 'schedules' | 'systems' | 'procurement';

const STATUS_STYLE: Record<
  OperationalTreatmentStatus,
  { badgeClass: string; dotClass: string }
> = {
  planned: {
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    dotClass: 'bg-slate-500',
  },
  planned_modified: {
    badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
    dotClass: 'bg-blue-600',
  },
  executed: {
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    dotClass: 'bg-emerald-600',
  },
  executed_modified: {
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-600',
  },
};

const OperationalLevelView: React.FC<OperationalLevelViewProps> = ({
  savedPlans,
  operationalPlans,
  fields = [],
  fieldSeasons = [],
  isOperationalLoading,
  operationalError,
  firebaseUser,
  compatibilityDb,
  effectiveCropData,
  unifiedCatalogProducts,
  productStock,
  productPrices,
  procurementRequests,
  isProcurementLoading,
  procurementError,
  onSignInGoogle,
  onCreateOperationalPlan,
  onUpdateOperationalPlan,
  onDeleteOperationalPlan,
  onLinkOperationalPlanToFieldSeason,
  onPromoteOpPlanToFieldPassport,
  onOpenFieldsPage,
  onSaveBasePlan,
  onSaveProductStock,
  onSaveProductStockBatch,
  onCreateProcurementRequest,
  onUpdateProcurementRequestStatus,
  onDeleteProcurementRequest,
  onOpenBasePlan,
  onSwitchToBaseLevel,
  activeFarmId,
  forecastAdjustments = [],
  onSaveForecastAdjustment,
}) => {
  const { t, language } = useTranslation();

  const [activeSubTab, setActiveSubTab] = useState<OperationalSubTab>('schedules');
  const [scheduleViewMode, setScheduleViewMode] = useState<'table' | 'calendar'>('table');
  const [selectedFieldFilter, setSelectedFieldFilter] = useState<string>('ALL');
  const [selectedCropFilter, setSelectedCropFilter] = useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'ALL' | 'planned' | 'executed'>(
    'ALL'
  );
  const [procurementStatusFilter, setProcurementStatusFilter] = useState<
    ProcurementRequestStatus | 'ALL'
  >('ALL');
  const [selectedWeekFilter, setSelectedWeekFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [collapsedWeeks, setCollapsedWeeks] = useState<Record<string, boolean>>({});
  const [exportingPdfKey, setExportingPdfKey] = useState<string | null>(null);
  const [expandedSystemIds, setExpandedSystemIds] = useState<Record<string, boolean>>({});
  const [isCreatingAll, setIsCreatingAll] = useState<boolean>(false);
  const [creatingBaseId, setCreatingBaseId] = useState<string | null>(null);
  const [selectedBaseToCreate, setSelectedBaseToCreate] = useState<string>('');
  const [createOverrideFieldId, setCreateOverrideFieldId] = useState<string>('');
  const [createOverrideSeasonId, setCreateOverrideSeasonId] = useState<string>('');
  const [linkingOpId, setLinkingOpId] = useState<string | null>(null);
  const [linkDraftFieldId, setLinkDraftFieldId] = useState<string>('');
  const [linkDraftSeasonId, setLinkDraftSeasonId] = useState<string>('');
  const [isSavingOpLink, setIsSavingOpLink] = useState<boolean>(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [procurementBusyId, setProcurementBusyId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  // Confirm inline states (avoid window.confirm)
  const [confirmDeleteOpId, setConfirmDeleteOpId] = useState<string | null>(null);
  const [confirmResetOpId, setConfirmResetOpId] = useState<string | null>(null);
  const [confirmDeleteProcurementId, setConfirmDeleteProcurementId] = useState<string | null>(null);

  const fieldById = useMemo(() => {
    const map = new Map<string, FieldPassport>();
    fields.forEach((f) => map.set(f.id, f));
    return map;
  }, [fields]);

  const seasonById = useMemo(() => {
    const map = new Map<string, FieldSeason>();
    fieldSeasons.forEach((s) => map.set(s.seasonId, s));
    return map;
  }, [fieldSeasons]);

  const seasonsForCreateOverrideField = useMemo(() => {
    if (!createOverrideFieldId) return [];
    return sortFieldSeasonsDesc(
      fieldSeasons.filter((s) => s.fieldId === createOverrideFieldId)
    );
  }, [fieldSeasons, createOverrideFieldId]);

  // Modals
  const [isInterimModalOpen, setIsInterimModalOpen] = useState<boolean>(false);

  const [editorContext, setEditorContext] = useState<{
    mode: 'edit' | 'add';
    operationalPlan: OperationalPlan;
    treatmentIndex: number | null;
    initialDateISO: string;
  } | null>(null);

  const [executionContext, setExecutionContext] = useState<{
    operationalPlan: OperationalPlan;
    treatmentIndex: number;
    scheduledDateISO: string;
  } | null>(null);

  const [tankMixContext, setTankMixContext] = useState<{
    title: string;
    subtitle?: string;
    products: Product[];
    area: number;
    plotType: PlotType;
  } | null>(null);

  const [addTargetPlanId, setAddTargetPlanId] = useState<string>('');

  const locale = language === 'uk' ? 'uk-UA' : 'en-US';

  const basePlansWithoutOperational = useMemo(() => {
    const linkedBaseIds = new Set(operationalPlans.map((op) => op.basePlanId));
    return savedPlans.filter((bp) => !linkedBaseIds.has(bp.id));
  }, [savedPlans, operationalPlans]);

  const basePlanMap = useMemo(() => {
    const map = new Map<string, SavedPlan>();
    savedPlans.forEach((bp) => map.set(bp.id, bp));
    return map;
  }, [savedPlans]);

  const uniqueFields = useMemo(() => {
    const map = new Map<string, string>();
    operationalPlans.forEach((op) => {
      const label = (op.fieldName || '').trim() || t(op.cropType);
      map.set(label, label);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [operationalPlans, t]);

  const uniqueCrops = useMemo(() => {
    const set = new Set<CropType>();
    operationalPlans.forEach((op) => set.add(op.cropType));
    return Array.from(set).sort((a, b) => t(a).localeCompare(t(b)));
  }, [operationalPlans, t]);

  const filteredOperationalPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return operationalPlans.filter((op) => {
      const fieldLabel = (op.fieldName || '').trim() || t(op.cropType);
      if (selectedFieldFilter !== 'ALL' && fieldLabel !== selectedFieldFilter) return false;
      if (selectedCropFilter !== 'ALL' && op.cropType !== selectedCropFilter) return false;
      if (!q) return true;
      const matchesMeta =
        fieldLabel.toLowerCase().includes(q) ||
        (op.operationalName || '').toLowerCase().includes(q) ||
        t(op.cropType).toLowerCase().includes(q) ||
        (op.hybridName || '').toLowerCase().includes(q);
      if (matchesMeta) return true;
      return (op.plan || []).some((tr) =>
        [...(tr.products || []), ...(tr.actualProducts || [])].some(
          (p) =>
            p.productName.toLowerCase().includes(q) ||
            (p.activeIngredient || '').toLowerCase().includes(q)
        )
      );
    });
  }, [operationalPlans, selectedFieldFilter, selectedCropFilter, searchQuery, t]);

  const scheduleBundle = useMemo(
    () =>
      buildOperationalWeeklySchedules(
        filteredOperationalPlans,
        savedPlans,
        compatibilityDb,
        effectiveCropData
      ),
    [filteredOperationalPlans, savedPlans, compatibilityDb, effectiveCropData]
  );

  const plannedFilterCount =
    scheduleBundle.statusCounts.planned + scheduleBundle.statusCounts.planned_modified;
  const executedFilterCount =
    scheduleBundle.statusCounts.executed + scheduleBundle.statusCounts.executed_modified;

  const weeksAfterStatus = useMemo((): OperationalWeekScheduleBucket[] => {
    if (selectedStatusFilter === 'ALL') return scheduleBundle.weeks;
    return scheduleBundle.weeks
      .map((week) => {
        const filteredEvents = week.events.filter((ev) =>
          selectedStatusFilter === 'planned'
            ? ev.status === 'planned' || ev.status === 'planned_modified'
            : ev.status === 'executed' || ev.status === 'executed_modified'
        );
        if (filteredEvents.length === 0) return null;

        const fieldsMap = new Map<
          string,
          {
            operationalPlanId: string;
            fieldName: string;
            cropType: CropType;
            area: number;
            areaUnit: 'соток' | 'га';
          }
        >();
        const productTotalsMap = new Map<
          string,
          {
            productName: string;
            product: Product;
            manufacturer: string;
            totalValue: number;
            unit: string;
          }
        >();
        const statusCounts: Record<OperationalTreatmentStatus, number> = {
          planned: 0,
          planned_modified: 0,
          executed: 0,
          executed_modified: 0,
        };

        filteredEvents.forEach((ev) => {
          statusCounts[ev.status] = (statusCounts[ev.status] || 0) + 1;
          const fKey = `${ev.operationalPlanId}::${ev.fieldName}::${ev.cropType}::${ev.area}::${ev.areaUnit}`;
          if (!fieldsMap.has(fKey)) {
            fieldsMap.set(fKey, {
              operationalPlanId: ev.operationalPlanId,
              fieldName: ev.fieldName,
              cropType: ev.cropType,
              area: ev.area,
              areaUnit: ev.areaUnit,
            });
          }

          if (ev.treatment.isCancelled) return;
          const activeItems =
            ev.status === 'executed_modified' && ev.actualProductItems.length > 0
              ? ev.actualProductItems
              : ev.products;

          activeItems.forEach(({ product, amount, manufacturer }) => {
            if (!amount) return;
            let normalizedVal = amount.value;
            let normalizedUnit = amount.unit;
            if (normalizedUnit === 'kg') {
              normalizedVal *= 1000;
              normalizedUnit = 'g';
            } else if (normalizedUnit === 'l') {
              normalizedVal *= 1000;
              normalizedUnit = 'ml';
            }
            const pKey = `${product.productName}__${normalizedUnit}`;
            const existing = productTotalsMap.get(pKey);
            if (existing) {
              existing.totalValue += normalizedVal;
            } else {
              productTotalsMap.set(pKey, {
                productName: product.productName,
                product,
                manufacturer,
                totalValue: normalizedVal,
                unit: normalizedUnit,
              });
            }
          });
        });

        return {
          ...week,
          events: filteredEvents,
          fieldsSummary: Array.from(fieldsMap.values()).sort((a, b) =>
            a.fieldName.localeCompare(b.fieldName)
          ),
          productTotals: Array.from(productTotalsMap.values()).sort((a, b) =>
            a.productName.localeCompare(b.productName)
          ),
          statusCounts,
        };
      })
      .filter((week): week is OperationalWeekScheduleBucket => week !== null);
  }, [scheduleBundle.weeks, selectedStatusFilter]);

  useEffect(() => {
    if (
      selectedWeekFilter !== 'ALL' &&
      !weeksAfterStatus.some((week) => week.weekKey === selectedWeekFilter)
    ) {
      setSelectedWeekFilter('ALL');
    }
  }, [weeksAfterStatus, selectedWeekFilter]);

  const visibleWeeks = useMemo((): OperationalWeekScheduleBucket[] => {
    if (selectedWeekFilter === 'ALL') return weeksAfterStatus;
    return weeksAfterStatus.filter((week) => week.weekKey === selectedWeekFilter);
  }, [weeksAfterStatus, selectedWeekFilter]);

  const activeProcurementCount = useMemo(
    () =>
      procurementRequests.filter((r) => r.status === 'pending' || r.status === 'ordered').length,
    [procurementRequests]
  );

  const filteredProcurementRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return procurementRequests.filter((req) => {
      if (procurementStatusFilter !== 'ALL' && req.status !== procurementStatusFilter) {
        return false;
      }
      if (!q) return true;
      const metaMatches =
        (req.fieldName || '').toLowerCase().includes(q) ||
        t(req.cropType).toLowerCase().includes(q) ||
        (req.note || '').toLowerCase().includes(q);
      if (metaMatches) return true;
      return (req.items || []).some(
        (item) =>
          item.productName.toLowerCase().includes(q) ||
          (item.activeIngredient || '').toLowerCase().includes(q)
      );
    });
  }, [procurementRequests, procurementStatusFilter, searchQuery, t]);

  const formatShortDate = (date: Date): string =>
    date.toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  const formatDayHeader = (date: Date): string =>
    date.toLocaleDateString(locale, {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  const formatMonthLabel = (date: Date): string => {
    const label = date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const formatISOShort = (iso?: string): string => {
    const d = parseLocalDate(iso);
    return d ? formatShortDate(d) : iso || '—';
  };

  const getStageLabel = (cropType: CropType, treatmentNumber: number): string => {
    if (treatmentNumber === -1) {
      if (
        cropType === CropType.Beet ||
        cropType === CropType.Carrot ||
        cropType === CropType.Corn
      ) {
        return t('stageSoilApplication');
      }
      if (cropType === CropType.Potato) {
        return t('stageTuberTreatment');
      }
      return t('stageSeedling');
    }
    if (treatmentNumber === 0) return t('stageFertigation');
    if (treatmentNumber === -2) return t('stageSoilHerbicide');
    if (treatmentNumber === -3) return t('stagePostEmergenceHerbicide');
    if (treatmentNumber === -4) return t('stageSoilInsecticide');
    return t('treatment', { number: treatmentNumber });
  };

  const getStatusLabel = (status: OperationalTreatmentStatus): string => {
    switch (status) {
      case 'planned':
        return t('opStatusPlanned');
      case 'planned_modified':
        return t('opStatusPlannedModified');
      case 'executed':
        return t('opStatusExecuted');
      case 'executed_modified':
        return t('opStatusExecutedModified');
    }
  };

  const handleExportWeeksToPdf = async (
    weeksToExport: OperationalWeekScheduleBucket[],
    triggerKey: string
  ) => {
    if (weeksToExport.length === 0 || exportingPdfKey !== null) return;
    setExportingPdfKey(triggerKey);
    setLocalError(null);
    try {
      const filterParts: string[] = [];
      if (selectedFieldFilter !== 'ALL') filterParts.push(selectedFieldFilter);
      if (selectedCropFilter !== 'ALL') filterParts.push(t(selectedCropFilter as CropType));
      if (selectedStatusFilter !== 'ALL') filterParts.push(getStatusLabel(selectedStatusFilter));
      if (weeksToExport.length === 1) {
        const w = weeksToExport[0];
        filterParts.push(
          `${t('weekLabel')} ${w.weekNumber} (${formatShortDate(w.weekStart)} – ${formatShortDate(
            w.weekEnd
          )})`
        );
      }

      const filename =
        weeksToExport.length === 1
          ? `operational-week-${weeksToExport[0].weekNumber}-${weeksToExport[0].weekKey}.pdf`
          : 'operational-weekly-schedules.pdf';

      await exportOperationalWeeksToPdf(weeksToExport, {
        language,
        title: t('pdfOpScheduleTitle'),
        filterSummary: filterParts.length > 0 ? filterParts.join(' • ') : undefined,
        filename,
        compatibilityDb,
        labels: {
          generatedAt: t('pdfGeneratedAtLabel'),
          filterLabel: t('pdfFilterSummaryLabel'),
          weekHeader: (num, range) => t('pdfWeekHeaderLabel', { num, range }),
          fieldsList: t('pdfFieldsListLabel'),
          fieldsBadge: (count) => t('weeklyFieldsBadge', { count }),
          spraysBadge: (count) => t('weeklySpraysBadge', { count }),
          productTotalsTitle: t('weeklyProductTotalsTitle'),
          colProduct: t('pdfColProduct'),
          colActiveIngredient: t('pdfColActiveIngredient'),
          colManufacturer: t('pdfColManufacturer'),
          colTotalNeed: t('pdfColTotalNeed'),
          colDate: t('pdfColDate'),
          colFieldCrop: t('pdfColFieldCrop'),
          colStage: t('pdfColStage'),
          colStatus: t('pdfColStatus'),
          colProductsRates: t('pdfColProductsRates'),
          colNotesFact: t('pdfColNotesFact'),
          colRate: t('pdfColRate'),
          colAmount: t('pdfColAmount'),
          manualReference: t('manualReference'),
          cancelledBadge: t('opCancelledBadge'),
          baseDateRef: (date) => t('opBaseDateRef', { date }),
          actualDateLabel: t('opActualDateLabel'),
          actualAreaLabel: t('opActualAreaLabel'),
          actualProductsTitle: t('opActualProductsTitle'),
          modNoteLabel: t('opModificationNoteLabel'),
          execNoteLabel: t('opExecutionNoteLabel'),
          pageFooter: (page, total) => t('pdfPageFooter', { page, total }),
        },
        getCropLabel: (crop) => t(crop),
        getStageLabel,
        getStatusLabel,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('pdfExportError'));
    } finally {
      setExportingPdfKey(null);
    }
  };

  const handleCreateFromBase = async (basePlan: SavedPlan) => {
    setCreatingBaseId(basePlan.id);
    setLocalError(null);
    try {
      const overrideLink = createOverrideFieldId
        ? {
            fieldId: createOverrideFieldId,
            seasonId: createOverrideSeasonId || undefined,
          }
        : undefined;
      const payload = buildOperationalPlanFromBase(basePlan, undefined, overrideLink);
      if (createOverrideFieldId) {
        const chosenField = fieldById.get(createOverrideFieldId);
        if (chosenField) {
          payload.fieldName = chosenField.fieldName;
          payload.operationalName = chosenField.fieldName.slice(0, 140);
          payload.area = convertHaToPlanArea(chosenField.areaHa, payload.plotType);
        }
        if (createOverrideSeasonId) {
          const chosenSeason = seasonById.get(createOverrideSeasonId);
          if (chosenSeason) {
            if (chosenSeason.hybridName) payload.hybridName = chosenSeason.hybridName;
            if (chosenSeason.plantingDate) payload.sowingDate = chosenSeason.plantingDate;
            if (chosenSeason.harvestDate) {
              payload.harvestDateOverride = chosenSeason.harvestDate;
            }
          }
        }
      }
      await onCreateOperationalPlan(payload);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opCreateError'));
    } finally {
      setCreatingBaseId(null);
    }
  };

  const handleOpenOpLinkEditor = (opPlan: OperationalPlan) => {
    if (linkingOpId === opPlan.id) {
      setLinkingOpId(null);
      return;
    }
    setLinkingOpId(opPlan.id);
    setLinkDraftFieldId(opPlan.fieldId || '');
    setLinkDraftSeasonId(opPlan.seasonId || '');
    setLocalError(null);
  };

  const handleSaveOpLink = async (opPlanId: string) => {
    if (!onLinkOperationalPlanToFieldSeason) return;
    setIsSavingOpLink(true);
    setLocalError(null);
    try {
      const nextFieldId = linkDraftFieldId.trim() || undefined;
      const nextSeasonId =
        nextFieldId && linkDraftSeasonId.trim() ? linkDraftSeasonId.trim() : undefined;
      await onLinkOperationalPlanToFieldSeason(opPlanId, nextFieldId, nextSeasonId);
      setLinkingOpId(null);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Не вдалося оновити прив’язку оперативного плану.'
            : 'Failed to update operational plan field link.'
      );
    } finally {
      setIsSavingOpLink(false);
    }
  };

  const handleCreateAllMissingFromBase = async () => {
    if (basePlansWithoutOperational.length === 0) return;
    setIsCreatingAll(true);
    setLocalError(null);
    try {
      for (const basePlan of basePlansWithoutOperational) {
        const payload = buildOperationalPlanFromBase(basePlan);
        await onCreateOperationalPlan(payload);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opCreateError'));
    } finally {
      setIsCreatingAll(false);
    }
  };

  const handleSaveOperationalPlanChange = async (updated: OperationalPlan) => {
    const { id, createdAtMs: _c, updatedAtMs: _u, ...rest } = updated;
    await onUpdateOperationalPlan(id, rest);
  };

  const syncWarehouseForDeductions = async (
    prevDeductions: InterimStockDeduction[],
    nextDeductions: InterimStockDeduction[]
  ) => {
    if (prevDeductions.length === 0 && nextDeductions.length === 0) return;

    const workingStock: ProductStockEntry[] = productStock.map((s) => ({ ...s }));
    const touchedIds = new Set<string>();
    const newEntriesToCreate: SaveProductStockInput[] = [];

    if (prevDeductions.length > 0) {
      const restoreUpdates = computeWarehouseRestoreInputs(prevDeductions, workingStock);
      restoreUpdates.forEach((u) => {
        if (u.existingId) {
          const item = workingStock.find((s) => s.id === u.existingId);
          if (item) {
            item.quantity = u.input.quantity;
            touchedIds.add(item.id);
          }
        } else {
          newEntriesToCreate.push(u.input);
        }
      });
    }

    if (nextDeductions.length > 0) {
      const deductUpdates = computeWarehouseDeductionInputs(nextDeductions, workingStock);
      deductUpdates.forEach((u) => {
        const item = workingStock.find((s) => s.id === u.existingId);
        if (item) {
          item.quantity = u.input.quantity;
          touchedIds.add(item.id);
        }
      });
    }

    const batchItems: SaveProductStockInput[] = [];

    for (const entryId of touchedIds) {
      const updated = workingStock.find((s) => s.id === entryId);
      const original = productStock.find((s) => s.id === entryId);
      if (!updated || !original) continue;
      if (Math.abs(updated.quantity - original.quantity) < 0.0001) continue;
      batchItems.push({
        id: updated.id,
        productName: updated.productName,
        quantity: updated.quantity,
        unit: updated.unit,
        batchNote: updated.batchNote,
      });
    }

    for (const newInput of newEntriesToCreate) {
      batchItems.push(newInput);
    }

    if (batchItems.length === 0) return;

    if (onSaveProductStockBatch) {
      await onSaveProductStockBatch(batchItems);
      return;
    }

    for (const item of batchItems) {
      await onSaveProductStock(item, item.id);
    }
  };

  const handleSaveExecutionFact = async (
    updatedPlan: OperationalPlan,
    stockSync?: ExecutionStockSyncPayload
  ) => {
    await handleSaveOperationalPlanChange(updatedPlan);
    if (stockSync) {
      await syncWarehouseForDeductions(stockSync.prevDeductions, stockSync.nextDeductions);
    }
  };

  const computeAutoDeductionsForProducts = (
    products: Product[],
    area: number,
    plotType: PlotType
  ): InterimStockDeduction[] => {
    const deductions: InterimStockDeduction[] = [];
    const runningBaseById = new Map<string, number>();

    (products || []).forEach((prod) => {
      const rate = (plotType === 'home' ? prod.rateHome : prod.rateField) || '';
      const numeric = area > 0 ? getNumericAmountForArea(rate, area, plotType) : null;
      if (!numeric || numeric.value <= 0) return;

      const reqUnit = rawUnitToPackUnit(numeric.unit);
      const reqBase = toBaseDimensionAmount(numeric.value, reqUnit);
      if (!reqBase) return;

      const stockEntry = findProductStockEntry(prod.productName, productStock);
      if (!stockEntry || stockEntry.quantity <= 0) return;

      const stockBase = toBaseDimensionAmount(stockEntry.quantity, stockEntry.unit);
      if (!stockBase || stockBase.dimension !== reqBase.dimension) return;

      const currentBase = runningBaseById.has(stockEntry.id)
        ? runningBaseById.get(stockEntry.id)!
        : stockBase.baseAmount;
      const takeBase = Math.min(currentBase, reqBase.baseAmount);
      if (takeBase <= 0.0001) return;

      runningBaseById.set(stockEntry.id, Math.max(0, currentBase - takeBase));
      const inStockUnit = fromBaseDimensionAmount(takeBase, stockBase.dimension, stockEntry.unit);
      if (inStockUnit.value > 0.0001) {
        deductions.push({
          productName: stockEntry.productName,
          quantity: inStockUnit.value,
          unit: inStockUnit.unit,
        });
      }
    });

    return deductions;
  };

  const handleQuickMarkExecutedAsPlanned = async (ev: OperationalWeeklySprayEvent) => {
    const key = `${ev.operationalPlanId}_${ev.treatmentIndex}`;
    setActionBusyId(key);
    setLocalError(null);
    try {
      const nextTreatments: OperationalTreatment[] = JSON.parse(
        JSON.stringify(ev.operationalPlan.plan || [])
      );
      const tr = nextTreatments[ev.treatmentIndex];
      if (!tr) return;

      tr.status = 'executed';
      tr.actualDate = ev.dateISO;
      tr.actualArea = ev.operationalPlan.area;
      tr.executedAtMs = Date.now();
      delete tr.actualProducts;
      delete tr.executionNote;

      // Avoid double-deducting if stock was already deducted when interim treatment was created
      const hadExistingDeductions = Boolean(tr.stockDeductions && tr.stockDeductions.length > 0);
      let newlyDeducted: InterimStockDeduction[] = [];
      if (!hadExistingDeductions) {
        newlyDeducted = computeAutoDeductionsForProducts(
          tr.products || [],
          ev.operationalPlan.area,
          ev.operationalPlan.plotType
        );
        if (newlyDeducted.length > 0) {
          tr.stockDeductions = newlyDeducted;
        }
      }

      await handleSaveOperationalPlanChange({
        ...ev.operationalPlan,
        plan: nextTreatments,
      });

      if (newlyDeducted.length > 0) {
        await syncWarehouseForDeductions([], newlyDeducted);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleResetExecutionStatus = async (
    opPlan: OperationalPlan,
    treatmentIndex: number
  ) => {
    const key = `${opPlan.id}_${treatmentIndex}`;
    setActionBusyId(key);
    setLocalError(null);
    try {
      const nextTreatments: OperationalTreatment[] = JSON.parse(
        JSON.stringify(opPlan.plan || [])
      );
      const tr = nextTreatments[treatmentIndex];
      if (!tr) return;

      const prevDeductions = tr.stockDeductions || [];
      const shouldRestoreStock = prevDeductions.length > 0 && !tr.isInterimTreatment;

      delete tr.actualDate;
      delete tr.actualArea;
      delete tr.actualProducts;
      delete tr.executionNote;
      delete tr.executedAtMs;
      if (shouldRestoreStock) {
        delete tr.stockDeductions;
      }

      const isMod = isTreatmentModifiedFromBase(
        tr,
        opPlan.basePlanSnapshot || [],
        opPlan.plotType,
        opPlan.sowingDate,
        opPlan.cropType
      );
      tr.status = isMod ? 'planned_modified' : 'planned';

      await handleSaveOperationalPlanChange({
        ...opPlan,
        plan: nextTreatments,
      });

      if (shouldRestoreStock) {
        await syncWarehouseForDeductions(prevDeductions, []);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleCancelTreatment = async (
    opPlan: OperationalPlan,
    treatmentIndex: number
  ) => {
    const key = `${opPlan.id}_${treatmentIndex}`;
    setActionBusyId(key);
    setLocalError(null);
    try {
      const nextTreatments: OperationalTreatment[] = JSON.parse(
        JSON.stringify(opPlan.plan || [])
      );
      const tr = nextTreatments[treatmentIndex];
      if (!tr) return;
      tr.isCancelled = !tr.isCancelled;
      if (tr.status !== 'executed' && tr.status !== 'executed_modified') {
        const isMod = isTreatmentModifiedFromBase(
          tr,
          opPlan.basePlanSnapshot || [],
          opPlan.plotType,
          opPlan.sowingDate,
          opPlan.cropType
        );
        tr.status = isMod ? 'planned_modified' : 'planned';
      }
      await handleSaveOperationalPlanChange({
        ...opPlan,
        plan: nextTreatments,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setActionBusyId(null);
    }
  };

  const collectAllPlanDeductions = (opPlan: OperationalPlan): InterimStockDeduction[] => {
    const merged = new Map<string, InterimStockDeduction>();
    (opPlan.plan || []).forEach((tr) => {
      (tr.stockDeductions || []).forEach((ded) => {
        if (!ded || !ded.productName || !(ded.quantity > 0)) return;
        const key = `${ded.productName.trim().toLowerCase()}__${ded.unit}`;
        const existing = merged.get(key);
        if (existing) {
          existing.quantity = Math.round((existing.quantity + ded.quantity) * 1000) / 1000;
        } else {
          merged.set(key, { ...ded });
        }
      });
    });
    return Array.from(merged.values());
  };

  const handleResetSystemToBase = async (opPlan: OperationalPlan) => {
    const liveBase = basePlanMap.get(opPlan.basePlanId);
    const sourcePlanTreatments = liveBase ? liveBase.plan : opPlan.basePlanSnapshot;
    const resetTreatments: OperationalTreatment[] = JSON.parse(
      JSON.stringify(sourcePlanTreatments || [])
    ).map((tr: any, idx: number) => ({
      ...tr,
      operationalId: `op_tr_${idx}_${tr.treatmentNumber}`,
      baseTreatmentIndex: idx,
      baseTreatmentNumber: tr.treatmentNumber,
      status: 'planned' as OperationalTreatmentStatus,
    }));
    const deductionsToRestore = collectAllPlanDeductions(opPlan);

    setActionBusyId(opPlan.id);
    setLocalError(null);
    try {
      await handleSaveOperationalPlanChange({
        ...opPlan,
        basePlanSnapshot: JSON.parse(JSON.stringify(sourcePlanTreatments || [])),
        area: liveBase?.area ?? opPlan.area,
        areaUnit: liveBase?.areaUnit ?? opPlan.areaUnit,
        sowingDate: liveBase?.sowingDate ?? opPlan.sowingDate,
        harvestDateOverride: liveBase?.harvestDateOverride ?? opPlan.harvestDateOverride,
        fieldName: liveBase?.fieldName ?? opPlan.fieldName,
        hybridName: liveBase?.hybridName ?? opPlan.hybridName,
        plan: resetTreatments,
      });
      if (deductionsToRestore.length > 0) {
        await syncWarehouseForDeductions(deductionsToRestore, []);
      }
      setConfirmResetOpId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteOperationalSystem = async (opId: string) => {
    const targetOp = operationalPlans.find((op) => op.id === opId);
    const deductionsToRestore = targetOp ? collectAllPlanDeductions(targetOp) : [];

    setActionBusyId(opId);
    setLocalError(null);
    try {
      await onDeleteOperationalPlan(opId);
      if (deductionsToRestore.length > 0) {
        await syncWarehouseForDeductions(deductionsToRestore, []);
      }
      setConfirmDeleteOpId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setLocalError(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opAuthError'));
    } finally {
      setIsSigningIn(false);
    }
  };

  const openAddTreatmentForPlan = (targetOpId?: string, initialDateOverride?: string) => {
    const chosenId = targetOpId || addTargetPlanId || operationalPlans[0]?.id;
    const targetPlan = operationalPlans.find((op) => op.id === chosenId) || operationalPlans[0];
    if (!targetPlan) return;
    const today = new Date();
    const todayISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate()
    ).padStart(2, '0')}`;
    setEditorContext({
      mode: 'add',
      operationalPlan: targetPlan,
      treatmentIndex: null,
      initialDateISO: initialDateOverride || targetPlan.sowingDate || todayISO,
    });
  };

  const getProcurementStatusMeta = (
    status: ProcurementRequestStatus
  ): { label: string; badgeClass: string } => {
    switch (status) {
      case 'pending':
        return {
          label: t('opProcurementStatusPending'),
          badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
        };
      case 'ordered':
        return {
          label: t('opProcurementStatusOrdered'),
          badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
        };
      case 'received':
        return {
          label: t('opProcurementStatusReceived'),
          badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
        };
      case 'cancelled':
        return {
          label: t('opProcurementStatusCancelled'),
          badgeClass: 'bg-gray-100 text-gray-700 border-gray-300',
        };
    }
  };

  const handleMarkProcurementOrdered = async (req: ProcurementRequest) => {
    setProcurementBusyId(req.id);
    setLocalError(null);
    try {
      await onUpdateProcurementRequestStatus(req.id, 'ordered');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setProcurementBusyId(null);
    }
  };

  const handleReceiveProcurement = async (req: ProcurementRequest, restockWarehouse: boolean) => {
    setProcurementBusyId(req.id);
    setLocalError(null);
    try {
      if (restockWarehouse) {
        const restockUpdates = computeWarehouseRestockInputs(req, productStock);
        for (const upd of restockUpdates) {
          await onSaveProductStock(upd.input, upd.existingId);
        }
      }
      await onUpdateProcurementRequestStatus(
        req.id,
        'received',
        restockWarehouse ? Date.now() : undefined
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setProcurementBusyId(null);
    }
  };

  const handleCancelProcurement = async (req: ProcurementRequest) => {
    setProcurementBusyId(req.id);
    setLocalError(null);
    try {
      await onUpdateProcurementRequestStatus(req.id, 'cancelled');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setProcurementBusyId(null);
    }
  };

  const handleDeleteProcurement = async (requestId: string) => {
    setProcurementBusyId(requestId);
    setLocalError(null);
    try {
      await onDeleteProcurementRequest(requestId);
      setConfirmDeleteProcurementId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setProcurementBusyId(null);
    }
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Operational Level Header & KPI Summary */}
      <div
        data-tour="schedules-header"
        className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-teal-100 text-teal-700 shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                />
              </svg>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl md:text-2xl font-bold text-gray-900">
                  {t('opLevelTitle')}
                </h2>
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                  {t('opBaseImmutableBadge')}
                </span>
              </div>
              <CollapsibleInfo variant="inline" className="mt-1">
                <p className="text-sm text-gray-600">{t('opLevelDesc')}</p>
              </CollapsibleInfo>
            </div>
          </div>

          {!firebaseUser && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm"
              >
                {isSigningIn ? t('signingIn') : t('connectGoogleDb')}
              </button>
            </div>
          )}
        </div>

        {/* Sub-tab navigation */}
        <div className="mt-5 pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div
            data-tour="schedules-subtabs"
            className="inline-flex flex-wrap rounded-xl bg-gray-100 p-1 border border-gray-200 gap-1"
          >
            <button
              type="button"
              onClick={() => setActiveSubTab('schedules')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-bold transition-colors tabular-nums ${
                activeSubTab === 'schedules'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('opSubTabSchedules')} ({scheduleBundle.totalEvents})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('systems')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-bold transition-colors tabular-nums ${
                activeSubTab === 'systems'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('opSubTabSystems')} ({operationalPlans.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('procurement')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-bold transition-colors tabular-nums inline-flex items-center gap-1.5 ${
                activeSubTab === 'procurement'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>{t('opSubTabProcurement')}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-xs font-bold ${
                  activeProcurementCount > 0
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-gray-200 text-gray-700'
                }`}
              >
                {procurementRequests.length}
              </span>
            </button>
          </div>

          <div data-tour="schedules-actions" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsInterimModalOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap transition-colors"
            >
              + {t('opAddInterimBtn')}
            </button>
            {operationalPlans.length > 0 && (
              <>
                {operationalPlans.length > 1 && (
                  <select
                    value={addTargetPlanId || operationalPlans[0]?.id || ''}
                    onChange={(e) => setAddTargetPlanId(e.target.value)}
                    className="min-h-[40px] px-3 py-2 border border-gray-300 rounded-lg text-xs font-medium bg-white"
                  >
                    {operationalPlans.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.fieldName || t(op.cropType)} ({t(op.cropType)})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => openAddTreatmentForPlan()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap transition-colors"
                >
                  + {t('opAddTreatmentBtn')}
                </button>
              </>
            )}
          </div>
        </div>

        {/* KPI strip */}
        {operationalPlans.length > 0 && (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
            <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
              <div className="text-xs text-gray-500 font-medium">{t('opStatSystems')}</div>
              <div className="text-xl font-bold text-gray-900 mt-0.5">
                {operationalPlans.length}
              </div>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
              <div className="text-xs text-slate-600 font-medium">{t('opStatusPlanned')}</div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                {scheduleBundle.statusCounts.planned}
              </div>
            </div>
            <div className="bg-blue-50 rounded-xl p-3 border border-blue-200">
              <div className="text-xs text-blue-700 font-medium">
                {t('opStatusPlannedModified')}
              </div>
              <div className="text-xl font-bold text-blue-900 mt-0.5">
                {scheduleBundle.statusCounts.planned_modified}
              </div>
            </div>
            <div className="bg-emerald-50 rounded-xl p-3 border border-emerald-200">
              <div className="text-xs text-emerald-700 font-medium">{t('opStatusExecuted')}</div>
              <div className="text-xl font-bold text-emerald-900 mt-0.5">
                {scheduleBundle.statusCounts.executed}
              </div>
            </div>
            <div className="bg-amber-50 rounded-xl p-3 border border-amber-200">
              <div className="text-xs text-amber-800 font-medium">
                {t('opStatusExecutedModified')}
              </div>
              <div className="text-xl font-bold text-amber-900 mt-0.5">
                {scheduleBundle.statusCounts.executed_modified}
              </div>
            </div>
          </div>
        )}

        {(operationalError || procurementError || localError) && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {localError || operationalError || procurementError}
          </div>
        )}
      </div>

      {/* Create Operational Systems from Base Systems panel */}
      {savedPlans.length > 0 && (
        <div
          data-tour="schedules-create-from-base"
          className="bg-white rounded-2xl shadow-sm border border-teal-200 p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                {t('opCreateFromBaseTitle')}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">{t('opCreateFromBaseDesc')}</p>
            </div>
            {basePlansWithoutOperational.length > 0 && (
              <button
                type="button"
                onClick={handleCreateAllMissingFromBase}
                disabled={isCreatingAll}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap"
              >
                {isCreatingAll
                  ? t('saving')
                  : t('opCreateAllMissingBtn', { count: basePlansWithoutOperational.length })}
              </button>
            )}
          </div>

          {fields.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="text-xs font-semibold text-slate-600">
                {language === 'uk'
                  ? 'Паспорт поля та сезон (необов’язково):'
                  : 'Field passport & season (optional):'}
              </span>
              <select
                aria-label={language === 'uk' ? 'Паспорт поля для оперативного плану' : 'Field passport'}
                value={createOverrideFieldId}
                onChange={(e) => {
                  setCreateOverrideFieldId(e.target.value);
                  setCreateOverrideSeasonId('');
                }}
                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white text-slate-800"
              >
                <option value="">
                  {language === 'uk' ? '— Як у базовому плані —' : '— Inherit from base plan —'}
                </option>
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.fieldName} ({f.areaHa} {language === 'uk' ? 'га' : 'ha'})
                  </option>
                ))}
              </select>
              {createOverrideFieldId && (
                <select
                  aria-label={language === 'uk' ? 'Сезон для оперативного плану' : 'Field season'}
                  value={createOverrideSeasonId}
                  onChange={(e) => setCreateOverrideSeasonId(e.target.value)}
                  className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white text-slate-800"
                >
                  <option value="">
                    {language === 'uk' ? '— Без сезону —' : '— No season —'}
                  </option>
                  {seasonsForCreateOverrideField.map((s) => (
                    <option key={s.seasonId} value={s.seasonId}>
                      {s.year} · {t(s.cropType)}
                      {s.hybridName ? ` (${s.hybridName})` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {basePlansWithoutOperational.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {basePlansWithoutOperational.map((bp) => (
                <div
                  key={bp.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-gray-200 bg-gray-50"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-gray-900 truncate">
                      {bp.fieldName || t(bp.cropType)} • {t(bp.cropType)}
                    </div>
                    <div className="text-[11px] text-gray-500 truncate">
                      {bp.area} {bp.areaUnit} • {bp.plan.length} {t('treatmentsShortLabel')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreateFromBase(bp)}
                    disabled={creatingBaseId === bp.id}
                    className="px-3 py-1.5 rounded-lg bg-white border border-teal-300 text-teal-700 hover:bg-teal-50 text-xs font-bold shrink-0"
                  >
                    {creatingBaseId === bp.id ? '...' : t('opFormOperationalBtn')}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-gray-600">{t('opAllBaseLinkedHint')}</span>
              <select
                value={selectedBaseToCreate || savedPlans[0]?.id || ''}
                onChange={(e) => setSelectedBaseToCreate(e.target.value)}
                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
              >
                {savedPlans.map((bp) => (
                  <option key={bp.id} value={bp.id}>
                    {bp.fieldName || t(bp.cropType)} ({t(bp.cropType)}, {bp.area} {bp.areaUnit})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const bp =
                    savedPlans.find((p) => p.id === (selectedBaseToCreate || savedPlans[0]?.id)) ||
                    savedPlans[0];
                  if (bp) void handleCreateFromBase(bp);
                }}
                disabled={creatingBaseId !== null}
                className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold"
              >
                + {t('opCreateCopyBtn')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filters bar */}
      {(operationalPlans.length > 0 ||
        (activeSubTab === 'procurement' && procurementRequests.length > 0)) && (
        <div
          data-tour="schedules-filters"
          className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2.5 flex-grow">
            {activeSubTab !== 'procurement' ? (
              <>
                <select
                  value={selectedFieldFilter}
                  onChange={(e) => setSelectedFieldFilter(e.target.value)}
                  className="px-3 py-2 min-h-[40px] border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="ALL">{t('allFieldsFilter')}</option>
                  {uniqueFields.map((field) => (
                    <option key={field} value={field}>
                      {field}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedCropFilter}
                  onChange={(e) => setSelectedCropFilter(e.target.value)}
                  className="px-3 py-2 min-h-[40px] border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="ALL">{t('allCropsFilter')}</option>
                  {uniqueCrops.map((crop) => (
                    <option key={crop} value={crop}>
                      {t(crop)}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <select
                value={procurementStatusFilter}
                onChange={(e) =>
                  setProcurementStatusFilter(e.target.value as ProcurementRequestStatus | 'ALL')
                }
                className="px-3 py-2 min-h-[40px] border border-indigo-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">{t('opProcurementAllStatuses')}</option>
                <option value="pending">{t('opProcurementStatusPending')}</option>
                <option value="ordered">{t('opProcurementStatusOrdered')}</option>
                <option value="received">{t('opProcurementStatusReceived')}</option>
                <option value="cancelled">{t('opProcurementStatusCancelled')}</option>
              </select>
            )}

            {activeSubTab === 'schedules' && (
              <>
                <div
                  role="group"
                  aria-label={language === 'uk' ? 'Фільтр за статусом обробки' : 'Treatment status filter'}
                  className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#0e1526] border border-slate-200 dark:border-slate-700 shrink-0 gap-1"
                >
                  <button
                    type="button"
                    aria-pressed={selectedStatusFilter === 'planned'}
                    onClick={() =>
                      setSelectedStatusFilter((prev) => (prev === 'planned' ? 'ALL' : 'planned'))
                    }
                    className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold whitespace-nowrap tabular-nums transition-colors ${
                      selectedStatusFilter === 'planned'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-white dark:bg-[#162038] text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                    }`}
                  >
                    {t('opStatusPlanned')} ({plannedFilterCount})
                  </button>
                  <button
                    type="button"
                    aria-pressed={selectedStatusFilter === 'executed'}
                    onClick={() =>
                      setSelectedStatusFilter((prev) => (prev === 'executed' ? 'ALL' : 'executed'))
                    }
                    className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold whitespace-nowrap tabular-nums transition-colors ${
                      selectedStatusFilter === 'executed'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-white dark:bg-[#162038] text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    {t('opStatusExecuted')} ({executedFilterCount})
                  </button>
                </div>

                {weeksAfterStatus.length > 0 && (
                  <select
                    value={selectedWeekFilter}
                    onChange={(e) => {
                      const nextWeek = e.target.value;
                      setSelectedWeekFilter(nextWeek);
                      if (nextWeek !== 'ALL') {
                        setCollapsedWeeks((prev) => ({ ...prev, [nextWeek]: false }));
                      }
                    }}
                    aria-label={t('weekLabel')}
                    className="px-3 py-2 min-h-[40px] border border-teal-300 rounded-lg text-sm font-medium bg-teal-50/40 text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="ALL">{t('allWeeksFilter')}</option>
                    {weeksAfterStatus.map((week) => (
                      <option key={week.weekKey} value={week.weekKey}>
                        {t('weekLabel')} {week.weekNumber} ({formatShortDate(week.weekStart)} –{' '}
                        {formatShortDate(week.weekEnd)}) • {week.events.length}
                      </option>
                    ))}
                  </select>
                )}
              </>
            )}

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchByNameOrAI')}
              className="px-3 py-2 min-h-[40px] border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 flex-grow min-w-[200px]"
            />
          </div>

          {activeSubTab === 'schedules' && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* View mode segmented switcher: Table vs Calendar */}
              <div
                role="group"
                aria-label={language === 'uk' ? 'Режим перегляду графіка' : 'Schedule view mode'}
                className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#0e1526] border border-slate-200 dark:border-slate-700 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('table')}
                  className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-md text-xs font-bold whitespace-nowrap transition-colors ${
                    scheduleViewMode === 'table'
                      ? 'bg-white dark:bg-[#162038] text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-3.5 h-3.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 6h16M4 10h16M4 14h16M4 18h16"
                    />
                  </svg>
                  <span>{language === 'uk' ? 'Таблиця' : 'Table'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('calendar')}
                  className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-md text-xs font-bold whitespace-nowrap transition-colors ${
                    scheduleViewMode === 'calendar'
                      ? 'bg-white dark:bg-[#162038] text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-3.5 h-3.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  <span>{language === 'uk' ? 'Календар' : 'Calendar'}</span>
                </button>
              </div>

              {visibleWeeks.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExportWeeksToPdf(visibleWeeks, 'FILTERED')}
                    disabled={exportingPdfKey !== null}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white shadow-sm whitespace-nowrap shrink-0 transition-colors"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-4 h-4 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    <span>
                      {exportingPdfKey === 'FILTERED'
                        ? t('exportingPdfBtn')
                        : selectedWeekFilter !== 'ALL'
                          ? t('saveWeekPdfBtn')
                          : t('saveFilteredWeeksPdfBtn')}
                    </span>
                  </button>
                  {scheduleViewMode === 'table' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCollapsedWeeks({})}
                        className="min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 whitespace-nowrap shrink-0"
                      >
                        {t('expandAllWeeks')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next: Record<string, boolean> = {};
                          visibleWeeks.forEach((w) => {
                            next[w.weekKey] = true;
                          });
                          setCollapsedWeeks(next);
                        }}
                        className="min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 whitespace-nowrap shrink-0"
                      >
                        {t('collapseAllWeeks')}
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main content */}
      {isOperationalLoading || (activeSubTab === 'procurement' && isProcurementLoading) ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600 mx-auto mb-3"></div>
          <p className="text-gray-600 text-sm font-medium">{t('loadingWeeklySchedules')}</p>
        </div>
      ) : activeSubTab === 'procurement' ? (
        filteredProcurementRequests.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-4">
            <h3 className="text-lg font-bold text-gray-900">{t('opProcurementEmptyTitle')}</h3>
            <p className="text-sm text-gray-500 max-w-xl mx-auto">
              {t('opProcurementEmptyDesc')}
            </p>
            <button
              type="button"
              onClick={() => setIsInterimModalOpen(true)}
              className="min-h-[40px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm"
            >
              + {t('opAddInterimBtn')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredProcurementRequests.map((req) => {
              const statusMeta = getProcurementStatusMeta(req.status);
              const isBusy = procurementBusyId === req.id;
              const isTerminal = req.status === 'received' || req.status === 'cancelled';

              return (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
                >
                  <div className="p-5 bg-slate-50 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <h3 className="text-base font-bold text-gray-900">
                          {req.fieldName} • {t(req.cropType)}
                        </h3>
                        <span className="text-xs font-semibold text-gray-600 tabular-nums">
                          ({req.area} {req.areaUnit})
                        </span>
                        {req.stockRestockedAtMs && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                            {t('opProcurementStockUpdatedBadge')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-600 flex flex-wrap items-center gap-3 tabular-nums">
                        <span>
                          <span className="font-semibold">{t('opProcurementPlannedSprayLabel')}:</span>{' '}
                          {formatISOShort(req.scheduledDate)}
                        </span>
                        {req.createdAtMs > 0 && (
                          <span>
                            <span className="font-semibold">{t('opProcurementCreatedAtLabel')}:</span>{' '}
                            {formatShortDate(new Date(req.createdAtMs))}
                          </span>
                        )}
                        {typeof req.totalEstimatedCost === 'number' &&
                          req.totalEstimatedCost > 0 &&
                          req.primaryCurrency && (
                            <span className="font-bold text-indigo-800">
                              {t('opProcurementEstimatedTotal')}: {req.totalEstimatedCost}{' '}
                              {req.primaryCurrency}
                            </span>
                          )}
                      </div>
                      {req.note && (
                        <div className="text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-lg px-2.5 py-1 inline-block">
                          {req.note}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkProcurementOrdered(req)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold"
                        >
                          {t('opProcurementMarkOrderedBtn')}
                        </button>
                      )}
                      {!isTerminal && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReceiveProcurement(req, true)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                          >
                            {t('opProcurementReceiveRestockBtn')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReceiveProcurement(req, false)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 disabled:opacity-50 text-emerald-800 text-xs font-semibold"
                          >
                            {t('opProcurementReceiveOnlyBtn')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleCancelProcurement(req)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-50 text-gray-700 text-xs font-semibold"
                          >
                            {t('opProcurementCancelBtn')}
                          </button>
                        </>
                      )}

                      {confirmDeleteProcurementId === req.id ? (
                        <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-300 rounded-lg px-2.5 py-1">
                          <span className="text-xs text-red-900 font-semibold">
                            {t('opProcurementDeleteConfirm')}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteProcurement(req.id)}
                            className="px-2 py-1 rounded bg-red-600 text-white text-xs font-bold"
                          >
                            {t('delete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProcurementId(null)}
                            className="px-2 py-1 rounded bg-white border border-gray-300 text-xs"
                          >
                            {t('cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteProcurementId(req.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-semibold"
                        >
                          {t('delete')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-5 overflow-x-auto">
                    <table className="min-w-full text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                          <th className="py-2 pr-3 font-semibold">{t('analyticsColProduct')}</th>
                          <th className="py-2 px-3 font-semibold">{t('rate')}</th>
                          <th className="py-2 px-3 font-semibold text-right">
                            {t('opInterimColRequired')}
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            {t('opInterimColTakeFromStock')}
                          </th>
                          <th className="py-2 pl-3 font-semibold text-right">
                            {t('opInterimColToPurchase')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 tabular-nums">
                        {req.items.map((item, idx) => (
                          <tr key={`${req.id}-it-${idx}`}>
                            <td className="py-2.5 pr-3">
                              <div className="font-semibold text-gray-900">{item.productName}</div>
                              <div className="text-xs text-gray-500">
                                {item.activeIngredient}
                                {item.manufacturer ? ` • ${item.manufacturer}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-gray-600 text-xs">
                              {localizeRate(item.rate, language) || t('manualReference')}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-gray-800 whitespace-nowrap">
                              {item.requiredAmount} {item.requiredUnit}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {item.takenFromStockAmount > 0 ? (
                                <span className="font-semibold text-emerald-700">
                                  {item.takenFromStockAmount}{' '}
                                  {item.takenFromStockUnit || item.requiredUnit}
                                </span>
                              ) : (
                                <span className="text-gray-400">0</span>
                              )}
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              {item.toPurchaseAmount > 0 ? (
                                <div>
                                  <div className="font-bold text-indigo-700">
                                    {item.toPurchaseAmount} {item.toPurchaseUnit}
                                  </div>
                                  {item.estimatedPacksCeil && item.packAmount && (
                                    <div className="text-[11px] text-gray-500">
                                      ~{item.estimatedPacksCeil} {t('analyticsUnitsShort')} (
                                      {item.packAmount} {item.packUnit})
                                      {item.estimatedCost
                                        ? ` · ${item.estimatedCost} ${item.currency}`
                                        : ''}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">
                                  {t('stockCoveredLabel')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : operationalPlans.length === 0 ? (
        <div
          data-tour="schedules-weeks"
          className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-4"
        >
          <h3 className="text-lg font-bold text-gray-900">{t('opEmptyTitle')}</h3>
          <p className="text-sm text-gray-500 max-w-xl mx-auto">{t('opEmptyDesc')}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setIsInterimModalOpen(true)}
              className="min-h-[40px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm"
            >
              + {t('opAddInterimBtn')}
            </button>
            {savedPlans.length === 0 && (
              <button
                type="button"
                onClick={onSwitchToBaseLevel}
                className="min-h-[40px] px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-sm shadow-sm"
              >
                {t('landingBtnBuildSystem')}
              </button>
            )}
          </div>
        </div>
      ) : activeSubTab === 'schedules' ? (
        scheduleViewMode === 'calendar' ? (
          <div className="space-y-4">
            {selectedWeekFilter !== 'ALL' && (() => {
              const selectedCalendarWeek = weeksAfterStatus.find(
                (w) => w.weekKey === selectedWeekFilter
              );
              if (!selectedCalendarWeek) return null;
              return (
                <TomatoForecasterPanel
                  week={selectedCalendarWeek}
                  operationalPlans={operationalPlans}
                  fields={fields}
                  fieldSeasons={fieldSeasons}
                  farmId={activeFarmId}
                  effectiveCropData={effectiveCropData}
                  compatibilityDb={compatibilityDb}
                  forecastAdjustments={forecastAdjustments}
                  onApplyAdjustedOperationalPlan={onUpdateOperationalPlan}
                  onSaveForecastAdjustment={onSaveForecastAdjustment}
                  onOpenManualEditor={(opPlan, treatmentIndex, dateISO) =>
                    setEditorContext({
                      mode: treatmentIndex !== null ? 'edit' : 'add',
                      operationalPlan: opPlan,
                      treatmentIndex: treatmentIndex !== null ? treatmentIndex : undefined,
                      initialDateISO: dateISO,
                    })
                  }
                  onOpenFieldsPage={onOpenFieldsPage}
                />
              );
            })()}
            <OperationalScheduleCalendar
            weeks={weeksAfterStatus}
            operationalPlans={operationalPlans}
            productStock={productStock}
            actionBusyId={actionBusyId}
            exportingPdfKey={exportingPdfKey}
            selectedWeekFilter={selectedWeekFilter}
            onEditEvent={(ev) =>
              setEditorContext({
                mode: 'edit',
                operationalPlan: ev.operationalPlan,
                treatmentIndex: ev.treatmentIndex,
                initialDateISO: ev.dateISO,
              })
            }
            onQuickMarkExecuted={(ev) => void handleQuickMarkExecutedAsPlanned(ev)}
            onOpenExecutionModal={(ev) =>
              setExecutionContext({
                operationalPlan: ev.operationalPlan,
                treatmentIndex: ev.treatmentIndex,
                scheduledDateISO: ev.dateISO,
              })
            }
            onResetExecution={(opPlan, treatmentIndex) =>
              void handleResetExecutionStatus(opPlan, treatmentIndex)
            }
            onToggleCancel={(opPlan, treatmentIndex) =>
              void handleToggleCancelTreatment(opPlan, treatmentIndex)
            }
            onOpenTankMix={(ev) => {
              const activeEventProducts = (
                ev.status === 'executed_modified' && ev.actualProductItems.length > 0
                  ? ev.actualProductItems
                  : ev.products
              ).map((item) => item.product);
              setTankMixContext({
                title: `${ev.fieldName} • ${getStageLabel(ev.cropType, ev.treatmentNumber)}`,
                subtitle: `${formatDayHeader(ev.date)} • ${t(ev.cropType)}`,
                products: activeEventProducts,
                area: ev.treatment.actualArea ?? ev.area,
                plotType: ev.operationalPlan.plotType,
              });
            }}
            onAddTreatmentOnDate={(dateISO, targetOpId) =>
              openAddTreatmentForPlan(targetOpId, dateISO)
            }
            onOpenInterimModal={() => setIsInterimModalOpen(true)}
            onExportWeekPdf={(week, triggerKey) => void handleExportWeeksToPdf([week], triggerKey)}
            getStageLabel={getStageLabel}
            getStatusLabel={getStatusLabel}
          />
          </div>
        ) : visibleWeeks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
            <p className="text-gray-600 text-sm">{t('noFilteredWeeklyEvents')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleWeeks.map((week, weekIdx) => {
              const isCollapsed = !!collapsedWeeks[week.weekKey];
              return (
                <div
                  key={week.weekKey}
                  data-tour={weekIdx === 0 ? 'schedules-weeks' : undefined}
                  className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
                >
                  <div className="w-full px-5 py-4 bg-gradient-to-r from-teal-50 via-emerald-50/40 to-white border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedWeeks((prev) => ({
                          ...prev,
                          [week.weekKey]: !prev[week.weekKey],
                        }))
                      }
                      className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left rounded-lg hover:bg-teal-100/35 p-1 -m-1 transition-colors"
                      aria-expanded={!isCollapsed}
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="px-3 py-1 rounded-lg bg-teal-600 text-white font-bold text-sm shadow-sm tabular-nums">
                          {t('weekLabel')} {week.weekNumber}
                        </span>
                        <div>
                          <div className="font-bold text-gray-900 text-base tabular-nums">
                            {formatShortDate(week.weekStart)} – {formatShortDate(week.weekEnd)}
                          </div>
                          <div className="text-xs text-gray-500 font-medium">
                            {formatMonthLabel(week.weekStart)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 tabular-nums">
                        <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200 text-xs font-semibold text-gray-700">
                          {t('weeklyFieldsBadge', { count: week.fieldsSummary.length })}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-teal-100/80 border border-teal-200 text-xs font-bold text-teal-900">
                          {t('weeklySpraysBadge', { count: week.events.length })}
                        </span>
                        {week.statusCounts.executed + week.statusCounts.executed_modified > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800">
                            {t('opExecutedShortBadge', {
                              done:
                                week.statusCounts.executed + week.statusCounts.executed_modified,
                              total: week.events.length,
                            })}
                          </span>
                        )}
                        {week.statusCounts.planned_modified > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-blue-100 border border-blue-200 text-xs font-bold text-blue-800">
                            {t('opPlannedModifiedShortBadge', {
                              count: week.statusCounts.planned_modified,
                            })}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleExportWeeksToPdf([week], week.weekKey)}
                        disabled={exportingPdfKey !== null}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-teal-300 bg-white hover:bg-teal-50 disabled:opacity-50 text-teal-800 text-xs font-bold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="w-4 h-4 shrink-0"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                          />
                        </svg>
                        <span>
                          {exportingPdfKey === week.weekKey
                            ? t('exportingPdfBtn')
                            : t('saveWeekPdfBtn')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedWeeks((prev) => ({
                            ...prev,
                            [week.weekKey]: !prev[week.weekKey],
                          }))
                        }
                        aria-label={isCollapsed ? t('expandAllWeeks') : t('collapseAllWeeks')}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 shrink-0 transition-colors"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className={`h-5 w-5 transition-transform ${
                            isCollapsed ? '' : 'rotate-180'
                          }`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 9l-7 7-7-7"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="p-5 space-y-5">
                      {/* Tomato Disease Forecaster evaluation panel — ONLY when a specific week is selected */}
                      {selectedWeekFilter !== 'ALL' && week.weekKey === selectedWeekFilter && (
                        <TomatoForecasterPanel
                          week={week}
                          operationalPlans={operationalPlans}
                          fields={fields}
                          fieldSeasons={fieldSeasons}
                          farmId={activeFarmId}
                          effectiveCropData={effectiveCropData}
                          compatibilityDb={compatibilityDb}
                          forecastAdjustments={forecastAdjustments}
                          onApplyAdjustedOperationalPlan={onUpdateOperationalPlan}
                          onSaveForecastAdjustment={onSaveForecastAdjustment}
                          onOpenManualEditor={(opPlan, treatmentIndex, dateISO) =>
                            setEditorContext({
                              mode: treatmentIndex !== null ? 'edit' : 'add',
                              operationalPlan: opPlan,
                              treatmentIndex: treatmentIndex !== null ? treatmentIndex : undefined,
                              initialDateISO: dateISO,
                            })
                          }
                          onOpenFieldsPage={onOpenFieldsPage}
                        />
                      )}

                      {/* Weekly product demand totals */}
                      {week.productTotals.length > 0 && (
                        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                            {t('weeklyProductTotalsTitle')}
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {week.productTotals.map((item, idx) => {
                              const res = getProductResistanceSummary(item.product);
                              return (
                                <div
                                  key={`${item.productName}-${item.unit}-${idx}`}
                                  className="bg-white rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-gray-900 text-sm truncate">
                                        {item.product.productName}
                                      </span>
                                      {res.displayBadge && res.system && (
                                        <ResistanceClassBadge
                                          system={res.system}
                                          codes={res.codes}
                                          label={res.displayBadge}
                                        />
                                      )}
                                    </div>
                                    <div className="text-[11px] text-gray-500 truncate">
                                      {item.manufacturer}
                                    </div>
                                  </div>
                                  <div className="text-sm font-bold text-green-700 whitespace-nowrap tabular-nums">
                                    {formatAmount(item.totalValue, item.unit, language)}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Events */}
                      <div className="space-y-3">
                        {week.events.map((ev) => {
                          const isBusy =
                            actionBusyId === `${ev.operationalPlanId}_${ev.treatmentIndex}`;
                          const statusMeta = STATUS_STYLE[ev.status];
                          const isCancelled = Boolean(ev.treatment.isCancelled);
                          const systemRuleIssues = ev.systemRuleIssues || [];
                          const hasVerificationAlerts =
                            ev.compatibilityIssues.length > 0 ||
                            ev.resistanceIssues.length > 0 ||
                            ev.rotationViolations.length > 0 ||
                            systemRuleIssues.length > 0;
                          const hasCriticalVerificationError =
                            ev.compatibilityIssues.some((c) => c.status === 'incompatible') ||
                            ev.resistanceIssues.some((r) => r.severity === 'error') ||
                            ev.rotationViolations.length > 0 ||
                            systemRuleIssues.some((s) => s.severity === 'error');
                          const isExecuted =
                            ev.status === 'executed' || ev.status === 'executed_modified';
                          const activeEventProducts = (
                            ev.status === 'executed_modified' && ev.actualProductItems.length > 0
                              ? ev.actualProductItems
                              : ev.products
                          ).map((item) => item.product);
                          const phiIssues = !isCancelled
                            ? evaluateSingleEventPhi({
                                products: activeEventProducts,
                                eventDateISO: ev.dateISO,
                                sowingDate: ev.operationalPlan.sowingDate,
                                period: ev.operationalPlan.period,
                                harvestDateOverride: ev.operationalPlan.harvestDateOverride,
                                treatmentNumber: ev.treatmentNumber,
                              })
                            : [];

                          return (
                            <div
                              key={ev.id}
                              className={`rounded-xl border p-4 transition-colors ${
                                isCancelled
                                  ? 'bg-gray-50 border-gray-200 opacity-75'
                                  : ev.status === 'executed'
                                    ? 'bg-emerald-50/20 border-emerald-200'
                                    : ev.status === 'executed_modified'
                                      ? 'bg-amber-50/25 border-amber-300'
                                      : ev.status === 'planned_modified'
                                        ? 'bg-blue-50/20 border-blue-200'
                                        : 'bg-white border-gray-200'
                              }`}
                            >
                              {/* Card top row */}
                              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2.5 py-1 rounded-md bg-gray-900 text-white text-xs font-bold tabular-nums">
                                    {formatDayHeader(ev.date)}
                                  </span>
                                  {ev.baseDateISO && ev.baseDateISO !== ev.dateISO && (
                                    <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-800 tabular-nums">
                                      {t('opBaseDateRef', {
                                        date: formatISOShort(ev.baseDateISO),
                                      })}
                                    </span>
                                  )}
                                  <span className="px-2.5 py-0.5 rounded-md border bg-teal-50 text-teal-800 border-teal-200 text-xs font-bold">
                                    {getStageLabel(ev.cropType, ev.treatmentNumber)}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-bold ${statusMeta.badgeClass}`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                                    ></span>
                                    <span>{getStatusLabel(ev.status)}</span>
                                  </span>
                                  {isCancelled && (
                                    <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-xs font-bold">
                                      {t('opCancelledBadge')}
                                    </span>
                                  )}
                                  {ev.treatment.isAddedOperationally && !ev.treatment.isInterimTreatment && (
                                    <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-[11px] font-bold">
                                      {t('opAddedInOperationalBadge')}
                                    </span>
                                  )}
                                  {ev.treatment.isInterimTreatment && (
                                    <span className="px-2 py-0.5 rounded bg-indigo-100 border border-indigo-200 text-indigo-900 text-[11px] font-bold">
                                      {t('opInterimBadge')}
                                    </span>
                                  )}
                                  <span className="font-bold text-gray-900 text-sm">
                                    {ev.fieldName}
                                  </span>
                                  <span className="text-xs text-gray-500 font-medium tabular-nums">
                                    • {t(ev.cropType)} • {ev.area} {ev.areaUnit}
                                  </span>
                                </div>

                                {/* Operational action buttons */}
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  {!isCancelled && activeEventProducts.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setTankMixContext({
                                          title: `${ev.fieldName} • ${getStageLabel(ev.cropType, ev.treatmentNumber)}`,
                                          subtitle: `${formatDayHeader(ev.date)} • ${t(ev.cropType)}`,
                                          products: activeEventProducts,
                                          area: ev.treatment.actualArea ?? ev.area,
                                          plotType: ev.operationalPlan.plotType,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-teal-800 text-xs font-semibold whitespace-nowrap transition-colors"
                                      title={
                                        language === 'uk'
                                          ? 'Калькулятор заправки бака та порядок змішування'
                                          : 'Sprayer tank-mix calculator & mixing order'
                                      }
                                    >
                                      <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                                      </svg>
                                      <span>{language === 'uk' ? 'Заправка бака' : 'Tank mix'}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setEditorContext({
                                        mode: 'edit',
                                        operationalPlan: ev.operationalPlan,
                                        treatmentIndex: ev.treatmentIndex,
                                        initialDateISO: ev.dateISO,
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold"
                                  >
                                    {t('opEditInScheduleBtn')}
                                  </button>

                                  {!isExecuted && !isCancelled && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleQuickMarkExecutedAsPlanned(ev)}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                                      >
                                        {t('opMarkExecutedBtn')}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setExecutionContext({
                                            operationalPlan: ev.operationalPlan,
                                            treatmentIndex: ev.treatmentIndex,
                                            scheduledDateISO: ev.dateISO,
                                          })
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold"
                                      >
                                        {t('opMarkExecutedModifiedBtn')}
                                      </button>
                                    </>
                                  )}

                                  {isExecuted && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setExecutionContext({
                                            operationalPlan: ev.operationalPlan,
                                            treatmentIndex: ev.treatmentIndex,
                                            scheduledDateISO: ev.dateISO,
                                          })
                                        }
                                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold"
                                      >
                                        {t('opEditExecutionFactBtn')}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleResetExecutionStatus(
                                            ev.operationalPlan,
                                            ev.treatmentIndex
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-800 text-xs font-semibold transition-colors"
                                      >
                                        {t('opResetExecutionBtn')}
                                      </button>
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleToggleCancelTreatment(
                                        ev.operationalPlan,
                                        ev.treatmentIndex
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 text-xs font-semibold"
                                  >
                                    {isCancelled ? t('opRestoreBtn') : t('opCancelTreatmentBtn')}
                                  </button>
                                </div>
                              </div>

                              {/* Operational Verification Alerts */}
                              {hasVerificationAlerts && !isCancelled && (
                                <div
                                  className={`mt-3 p-2.5 rounded-lg border space-y-1 text-xs ${
                                    hasCriticalVerificationError
                                      ? 'bg-red-50 border-red-200'
                                      : 'bg-amber-50 border-amber-200'
                                  }`}
                                >
                                  <div
                                    className={`font-bold ${
                                      hasCriticalVerificationError
                                        ? 'text-red-900'
                                        : 'text-amber-900'
                                    }`}
                                  >
                                    {t('opVerificationAlertsHeader')}
                                  </div>
                                  {ev.compatibilityIssues.map((ci, i) => (
                                    <div
                                      key={`ci-${i}`}
                                      className={
                                        ci.status === 'incompatible'
                                          ? 'text-red-800 font-medium'
                                          : 'text-amber-900'
                                      }
                                    >
                                      • {ci.productAName} + {ci.productBName}:{' '}
                                      {ci.note || `${ci.matchedA} ↔ ${ci.matchedB}`}
                                    </div>
                                  ))}
                                  {ev.resistanceIssues.map((ri, i) => (
                                    <div
                                      key={`ri-${i}`}
                                      className={
                                        ri.severity === 'error'
                                          ? 'text-red-800 font-medium'
                                          : 'text-amber-900'
                                      }
                                    >
                                      • {language === 'uk' ? ri.messageUK : ri.messageEN}
                                    </div>
                                  ))}
                                  {ev.rotationViolations.map((rv, i) => (
                                    <div key={`rv-${i}`} className="text-red-800 font-medium">
                                      • {rv.productName}: {rv.count}/{rv.maxAllowed}
                                    </div>
                                  ))}
                                  {systemRuleIssues.map((sri, i) => (
                                    <div
                                      key={`sri-${i}`}
                                      className={
                                        sri.severity === 'error'
                                          ? 'text-red-800 font-medium'
                                          : 'text-amber-900'
                                      }
                                    >
                                      • {language === 'uk' ? sri.messageUK : sri.messageEN}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Pre-Harvest Interval (PHI) Alert */}
                              {phiIssues.length > 0 && !isCancelled && (
                                <div className="mt-2.5 p-2.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-900 space-y-1 tabular-nums">
                                  <div className="font-bold text-rose-950">
                                    {language === 'uk'
                                      ? 'Увага: порушення строку очікування до збору (PHI)'
                                      : 'Warning: Pre-Harvest Interval (PHI) violation'}
                                  </div>
                                  {phiIssues.map((phi, pIdx) => (
                                    <div key={`phi-ev-${pIdx}`}>
                                      • <span className="font-semibold">{phi.productName}</span>:{' '}
                                      {language === 'uk'
                                        ? `потребує ${phi.phiDays} дн. очікування, до збору залишилось ${phi.daysUntilHarvest} дн.`
                                        : `requires ${phi.phiDays}d PHI, only ${phi.daysUntilHarvest}d left until harvest`}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Modification / Execution / Interim stock & procurement note */}
                              {ev.treatment.modificationNote && (
                                <div className="mt-2.5 text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-lg px-3 py-1.5">
                                  <span className="font-bold">{t('opModificationNoteLabel')}:</span>{' '}
                                  {ev.treatment.modificationNote}
                                </div>
                              )}

                              {((ev.treatment.stockDeductions && ev.treatment.stockDeductions.length > 0) ||
                                ev.treatment.procurementRequestId) && (
                                <div className="mt-2.5 text-xs rounded-lg border px-3 py-2 bg-indigo-50/70 border-indigo-200 text-indigo-950 flex flex-wrap items-center justify-between gap-2">
                                  {ev.treatment.stockDeductions &&
                                  ev.treatment.stockDeductions.length > 0 ? (
                                    <span className="tabular-nums">
                                      {t('opInterimStockDeductedNote', {
                                        items: ev.treatment.stockDeductions
                                          .map((d) => `${d.productName} (${d.quantity} ${d.unit})`)
                                          .join(', '),
                                      })}
                                    </span>
                                  ) : (
                                    <span className="font-semibold">{t('opInterimBadge')}</span>
                                  )}
                                  {ev.treatment.procurementRequestId && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveSubTab('procurement')}
                                      className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0"
                                    >
                                      {t('opInterimOpenRequestBtn')}
                                    </button>
                                  )}
                                </div>
                              )}

                              {isExecuted && (
                                <div className="mt-2.5 text-xs rounded-lg border px-3 py-2 bg-emerald-50/60 border-emerald-200 text-emerald-950 flex flex-wrap items-center gap-3 tabular-nums">
                                  <span>
                                    <span className="font-bold">{t('opActualDateLabel')}:</span>{' '}
                                    {formatISOShort(ev.treatment.actualDate || ev.dateISO)}
                                  </span>
                                  <span>
                                    <span className="font-bold">{t('opActualAreaLabel')}:</span>{' '}
                                    {ev.treatment.actualArea ?? ev.area} {ev.areaUnit}
                                  </span>
                                  {ev.treatment.executionNote && (
                                    <span>
                                      <span className="font-bold">{t('opExecutionNoteLabel')}:</span>{' '}
                                      {ev.treatment.executionNote}
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Products table */}
                              <div className="mt-3 overflow-x-auto">
                                <table className="min-w-full text-sm">
                                  <thead>
                                    <tr className="text-xs text-gray-500 border-b border-gray-100">
                                      <th className="py-1.5 pr-3 text-left font-semibold">
                                        {ev.status === 'executed_modified' &&
                                        ev.actualProductItems.length > 0
                                          ? t('opActualProductsTitle')
                                          : t('products')}
                                      </th>
                                      <th className="py-1.5 px-3 text-left font-semibold">
                                        {t('rate')}
                                      </th>
                                      <th className="py-1.5 pl-3 text-right font-semibold">
                                        {t('amountPerArea')}
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-50">
                                    {(ev.status === 'executed_modified' &&
                                    ev.actualProductItems.length > 0
                                      ? ev.actualProductItems
                                      : ev.products
                                    ).map((pItem, pIdx) => {
                                      const res = getProductResistanceSummary(pItem.product);
                                      return (
                                        <tr key={`${ev.id}-p-${pIdx}`}>
                                          <td className="py-2 pr-3">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <span className="font-semibold text-gray-900">
                                                {pItem.product.productName}
                                              </span>
                                              {res.displayBadge && res.system && (
                                                <ResistanceClassBadge
                                                  system={res.system}
                                                  codes={res.codes}
                                                  label={res.displayBadge}
                                                />
                                              )}
                                            </div>
                                            <div className="text-xs text-gray-500">
                                              {pItem.product.activeIngredient}{' '}
                                              {pItem.manufacturer ? `• ${pItem.manufacturer}` : ''}
                                            </div>
                                          </td>
                                          <td className="py-2 px-3 whitespace-nowrap text-gray-600 text-xs font-medium">
                                            {localizeRate(pItem.rate, language) ||
                                              t('manualReference')}
                                          </td>
                                          <td className="py-2 pl-3 whitespace-nowrap text-right font-bold text-green-700 tabular-nums">
                                            {pItem.amount
                                              ? formatAmount(
                                                  pItem.amount.value,
                                                  pItem.amount.unit,
                                                  language
                                                )
                                              : '—'}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Sub-tab 2: Operational Systems & Comparison vs Base */
        <div className="space-y-4">
          {filteredOperationalPlans.map((opPlan) => {
            const liveBase = basePlanMap.get(opPlan.basePlanId);
            const verification = scheduleBundle.verificationByPlanId[opPlan.id];
            const isExpanded = expandedSystemIds[opPlan.id] ?? true;
            const totalCount = opPlan.plan.length;
            const executedCount = opPlan.plan.filter(
              (tr) => tr.status === 'executed' || tr.status === 'executed_modified'
            ).length;
            const modifiedCount = opPlan.plan.filter(
              (tr) => tr.status === 'planned_modified' || tr.status === 'executed_modified'
            ).length;
            const linkedField = opPlan.fieldId ? fieldById.get(opPlan.fieldId) : undefined;
            const linkedSeason = opPlan.seasonId ? seasonById.get(opPlan.seasonId) : undefined;
            const isEditingOpLink = linkingOpId === opPlan.id;
            const opLinkSeasons = linkDraftFieldId
              ? fieldSeasons
                  .filter((s) => s.fieldId === linkDraftFieldId)
                  .sort((a, b) => b.year - a.year)
              : [];

            return (
              <div
                key={opPlan.id}
                className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
              >
                <div className="p-5 bg-slate-50 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-gray-900">
                        {opPlan.fieldName || t(opPlan.cropType)} • {t(opPlan.cropType)}
                        {opPlan.hybridName ? ` (${opPlan.hybridName})` : ''}
                      </h3>
                      {linkedField && (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                          {linkedField.fieldName}
                          {linkedSeason ? ` · ${linkedSeason.year}` : ''}
                        </span>
                      )}
                      {opPlan.isPreCare && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                          PreCare
                        </span>
                      )}
                      {opPlan.isAdamaOnly && (
                        <span className="px-2 py-0.5 rounded bg-sky-100 border border-sky-200 text-sky-900 text-[11px] font-bold">
                          ADAMA
                        </span>
                      )}
                      {opPlan.isUaLawOnly && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold">
                          {t('uaLawOnlyBadge')}
                        </span>
                      )}
                      {opPlan.isEuLawOnly && (
                        <span className="px-2 py-0.5 rounded bg-indigo-100 border border-indigo-200 text-indigo-900 text-[11px] font-bold">
                          {t('euLawOnlyBadge')}
                        </span>
                      )}
                      {verification?.isVerified ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold">
                          {t('opVerifiedOkBadge')}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-md bg-red-100 border border-red-200 text-red-900 text-xs font-bold">
                          {t('opVerifiedIssuesBadge', {
                            count: verification?.totalErrorCount || 0,
                          })}
                        </span>
                      )}
                      {(verification?.totalWarningCount || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                          {t('opRuleWarningsBadge', {
                            count: verification?.totalWarningCount || 0,
                          })}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 flex flex-wrap items-center gap-3 tabular-nums">
                      <span>
                        {opPlan.area} {opPlan.areaUnit}
                      </span>
                      <span>
                        {t('sowingDateLabel')}: {formatISOShort(opPlan.sowingDate)}
                      </span>
                      <span>
                        {t('opExecutedShortBadge', { done: executedCount, total: totalCount })}
                      </span>
                      {modifiedCount > 0 && (
                        <span className="text-blue-700 font-semibold">
                          {t('opModifiedTreatmentsCount', { count: modifiedCount })}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onLinkOperationalPlanToFieldSeason && (
                      <button
                        type="button"
                        onClick={() => handleOpenOpLinkEditor(opPlan)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          linkedField
                            ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                            : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        {linkedField
                          ? language === 'uk'
                            ? 'Змінити поле'
                            : 'Change field'
                          : language === 'uk'
                            ? 'Прив’язати поле'
                            : 'Link field'}
                      </button>
                    )}
                    {liveBase && (
                      <button
                        type="button"
                        onClick={() => onOpenBasePlan(liveBase)}
                        className="px-3 py-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold"
                      >
                        {t('opOpenBaseSystemBtn')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openAddTreatmentForPlan(opPlan.id)}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                    >
                      + {t('opAddTreatmentBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSystemIds((prev) => ({
                          ...prev,
                          [opPlan.id]: !isExpanded,
                        }))
                      }
                      className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold"
                    >
                      {isExpanded ? t('collapseAction') : t('expandAction')}
                    </button>

                    {confirmResetOpId === opPlan.id ? (
                      <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-lg px-2 py-1">
                        <span className="text-xs text-amber-900 font-semibold">
                          {t('opResetToBaseConfirm')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleResetSystemToBase(opPlan)}
                          disabled={actionBusyId === opPlan.id}
                          className="px-2 py-0.5 rounded bg-amber-600 text-white text-xs font-bold"
                        >
                          {t('yes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetOpId(null)}
                          className="px-2 py-0.5 rounded bg-white border border-gray-300 text-xs"
                        >
                          {t('no')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResetOpId(opPlan.id)}
                        className="px-3 py-1.5 rounded-lg border border-amber-200 bg-white hover:bg-amber-50 text-amber-800 text-xs font-semibold"
                      >
                        {t('opResetToBaseBtn')}
                      </button>
                    )}

                    {confirmDeleteOpId === opPlan.id ? (
                      <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-300 rounded-lg px-2 py-1">
                        <span className="text-xs text-red-900 font-semibold">
                          {t('opDeleteConfirm')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteOperationalSystem(opPlan.id)}
                          disabled={actionBusyId === opPlan.id}
                          className="px-2 py-0.5 rounded bg-red-600 text-white text-xs font-bold"
                        >
                          {t('delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOpId(null)}
                          className="px-2 py-0.5 rounded bg-white border border-gray-300 text-xs"
                        >
                          {t('cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpId(opPlan.id)}
                        className="px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-semibold"
                      >
                        {t('delete')}
                      </button>
                    )}
                  </div>
                </div>

                {isEditingOpLink && (
                  <div className="px-5 py-3 bg-emerald-50/60 border-b border-emerald-200 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-emerald-950">
                      {language === 'uk' ? 'Прив’язка оперативного плану:' : 'Link operational plan:'}
                    </span>
                    {fields.length > 0 ? (
                      <>
                        <select
                          value={linkDraftFieldId}
                          onChange={(e) => {
                            setLinkDraftFieldId(e.target.value);
                            setLinkDraftSeasonId('');
                          }}
                          className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                        >
                          <option value="">
                            {language === 'uk' ? '— Без паспорта поля —' : '— No field passport —'}
                          </option>
                          {fields.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.fieldName} ({f.areaHa} {language === 'uk' ? 'га' : 'ha'})
                            </option>
                          ))}
                        </select>
                        {linkDraftFieldId && (
                          <select
                            value={linkDraftSeasonId}
                            onChange={(e) => setLinkDraftSeasonId(e.target.value)}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                          >
                            <option value="">
                              {language === 'uk' ? '— Без сезону —' : '— No season —'}
                            </option>
                            {opLinkSeasons.map((s) => (
                              <option key={s.seasonId} value={s.seasonId}>
                                {s.year} · {t(s.cropType)}
                                {s.hybridName ? ` (${s.hybridName})` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          disabled={isSavingOpLink}
                          onClick={() => void handleSaveOpLink(opPlan.id)}
                          className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {isSavingOpLink
                            ? language === 'uk'
                              ? 'Збереження...'
                              : 'Saving...'
                            : language === 'uk'
                              ? 'Зберегти'
                              : 'Save'}
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-slate-600">
                        {language === 'uk'
                          ? 'У цьому господарстві ще немає паспортів полів.'
                          : 'No field passports in this farm yet.'}
                        {onOpenFieldsPage && (
                          <button
                            type="button"
                            onClick={onOpenFieldsPage}
                            className="ml-2 font-semibold text-emerald-700 underline"
                          >
                            {language === 'uk' ? 'Створити поле →' : 'Create field →'}
                          </button>
                        )}
                      </span>
                    )}
                    {!opPlan.fieldId && onPromoteOpPlanToFieldPassport && (
                      <button
                        type="button"
                        disabled={isSavingOpLink}
                        onClick={async () => {
                          setIsSavingOpLink(true);
                          setLocalError(null);
                          try {
                            await onPromoteOpPlanToFieldPassport(opPlan);
                            setLinkingOpId(null);
                          } catch (err) {
                            setLocalError(
                              err instanceof Error
                                ? err.message
                                : language === 'uk'
                                  ? 'Не вдалося створити паспорт поля.'
                                  : 'Failed to create field passport.'
                            );
                          } finally {
                            setIsSavingOpLink(false);
                          }
                        }}
                        className="h-8 px-3 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 text-xs font-semibold disabled:opacity-50"
                      >
                        {language === 'uk'
                          ? '+ Створити паспорт з цього плану'
                          : '+ Create passport from plan'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLinkingOpId(null)}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs text-slate-600"
                    >
                      {language === 'uk' ? 'Скасувати' : 'Cancel'}
                    </button>
                  </div>
                )}

                {isExpanded && (
                  <div className="p-5 overflow-x-auto">
                    <table className="min-w-full text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                          <th className="py-2 pr-3 font-semibold">{t('opColStageDate')}</th>
                          <th className="py-2 px-3 font-semibold">{t('opColBaseImmutable')}</th>
                          <th className="py-2 px-3 font-semibold">{t('opColOperationalPlan')}</th>
                          <th className="py-2 px-3 font-semibold">{t('opColExecutionFact')}</th>
                          <th className="py-2 pl-3 text-right font-semibold">{t('actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {opPlan.plan.map((tr, trIdx) => {
                          const { dateISO, baseDateISO } = resolveOperationalTreatmentDate(
                            opPlan,
                            trIdx
                          );
                          const baseTr =
                            typeof tr.baseTreatmentIndex === 'number' &&
                            tr.baseTreatmentIndex >= 0 &&
                            tr.baseTreatmentIndex < (opPlan.basePlanSnapshot || []).length
                              ? opPlan.basePlanSnapshot[tr.baseTreatmentIndex]
                              : undefined;
                          const statusMeta = STATUS_STYLE[tr.status || 'planned'];
                          const compatIssues =
                            verification?.compatibilityIssuesByTreatment[trIdx] || [];
                          const resIssues =
                            verification?.resistanceIssuesByTreatment[trIdx] || [];
                          const rotIssues =
                            verification?.rotationViolationsByTreatment[trIdx] || [];
                          const sysRuleIssues =
                            verification?.systemRuleIssuesByTreatment[trIdx] || [];

                          return (
                            <tr
                              key={tr.operationalId || trIdx}
                              className={tr.isCancelled ? 'opacity-60 bg-gray-50' : ''}
                            >
                              <td className="py-3 pr-3 align-top whitespace-nowrap tabular-nums">
                                <div className="font-bold text-gray-900">
                                  {getStageLabel(
                                    tr.interimCropType || opPlan.cropType,
                                    tr.treatmentNumber
                                  )}
                                </div>
                                {tr.isInterimTreatment && (
                                  <div className="mt-0.5 text-[11px] font-semibold text-indigo-800">
                                    {t('opInterimBadge')}
                                    {tr.interimFieldName ? `: ${tr.interimFieldName}` : ''}
                                    {tr.interimCropType ? ` • ${t(tr.interimCropType)}` : ''}
                                    {typeof tr.interimArea === 'number' && tr.interimArea > 0
                                      ? ` (${tr.interimArea} ${tr.interimAreaUnit || opPlan.areaUnit})`
                                      : ''}
                                  </div>
                                )}
                                <div className="text-xs text-gray-700 mt-0.5">
                                  {formatISOShort(dateISO || undefined)}
                                </div>
                                {baseDateISO && dateISO && baseDateISO !== dateISO && (
                                  <div className="text-[11px] text-blue-700">
                                    {t('opBaseDateRef', {
                                      date: formatISOShort(baseDateISO),
                                    })}
                                  </div>
                                )}
                                <span
                                  className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.badgeClass}`}
                                >
                                  {getStatusLabel(tr.status || 'planned')}
                                </span>
                              </td>

                              <td className="py-3 px-3 align-top text-xs text-gray-600">
                                {baseTr ? (
                                  <ul className="space-y-1">
                                    {(baseTr.products || []).map((p, i) => (
                                      <li key={i}>
                                        <span className="font-semibold text-gray-800">
                                          {p.productName}
                                        </span>{' '}
                                        <span className="text-gray-500">
                                          ({(opPlan.plotType === 'home' ? p.rateHome : p.rateField) || '—'})
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <span className="italic text-violet-700">
                                    {t('opAddedInOperationalBadge')}
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3 align-top text-xs">
                                <ul className="space-y-1">
                                  {(tr.products || []).map((p, i) => (
                                    <li key={i}>
                                      <span className="font-semibold text-gray-900">
                                        {p.productName}
                                      </span>{' '}
                                      <span className="text-gray-600">
                                        ({(opPlan.plotType === 'home' ? p.rateHome : p.rateField) || '—'})
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                                {tr.modificationNote && (
                                  <div className="mt-1 text-[11px] text-blue-700">
                                    {tr.modificationNote}
                                  </div>
                                )}
                                {(compatIssues.length > 0 ||
                                  resIssues.length > 0 ||
                                  rotIssues.length > 0 ||
                                  sysRuleIssues.length > 0) && (
                                  <div className="mt-1.5 space-y-0.5 text-[11px]">
                                    {compatIssues.map((ci, idx) => (
                                      <div
                                        key={`tci-${idx}`}
                                        className={
                                          ci.status === 'incompatible'
                                            ? 'text-red-700 font-semibold'
                                            : 'text-amber-800'
                                        }
                                      >
                                        • {ci.productAName} + {ci.productBName}:{' '}
                                        {ci.note || `${ci.matchedA} ↔ ${ci.matchedB}`}
                                      </div>
                                    ))}
                                    {resIssues.map((ri, idx) => (
                                      <div
                                        key={`tri-${idx}`}
                                        className={
                                          ri.severity === 'error'
                                            ? 'text-red-700 font-semibold'
                                            : 'text-amber-800'
                                        }
                                      >
                                        • {language === 'uk' ? ri.messageUK : ri.messageEN}
                                      </div>
                                    ))}
                                    {rotIssues.map((rv, idx) => (
                                      <div key={`trv-${idx}`} className="text-red-700 font-semibold">
                                        • {rv.productName}: {rv.count}/{rv.maxAllowed}
                                      </div>
                                    ))}
                                    {sysRuleIssues.map((sri, idx) => (
                                      <div
                                        key={`tsri-${idx}`}
                                        className={
                                          sri.severity === 'error'
                                            ? 'text-red-700 font-semibold'
                                            : 'text-amber-800'
                                        }
                                      >
                                        • {language === 'uk' ? sri.messageUK : sri.messageEN}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>

                              <td className="py-3 px-3 align-top text-xs">
                                {tr.status === 'executed' || tr.status === 'executed_modified' ? (
                                  <div className="space-y-1">
                                    <div className="font-semibold text-emerald-800 tabular-nums">
                                      {formatISOShort(tr.actualDate || dateISO || undefined)} •{' '}
                                      {tr.actualArea ?? opPlan.area} {opPlan.areaUnit}
                                    </div>
                                    {tr.status === 'executed_modified' &&
                                      tr.actualProducts &&
                                      tr.actualProducts.length > 0 && (
                                        <ul className="space-y-0.5 text-amber-900">
                                          {tr.actualProducts.map((p, i) => (
                                            <li key={i}>
                                              {p.productName} (
                                              {(opPlan.plotType === 'home'
                                                ? p.rateHome
                                                : p.rateField) || '—'}
                                              )
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    {tr.executionNote && (
                                      <div className="text-[11px] text-gray-600">
                                        {tr.executionNote}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-gray-400">—</span>
                                )}
                              </td>

                              <td className="py-3 pl-3 align-top text-right whitespace-nowrap">
                                <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditorContext({
                                        mode: 'edit',
                                        operationalPlan: opPlan,
                                        treatmentIndex: trIdx,
                                        initialDateISO: dateISO || opPlan.sowingDate || '',
                                      })
                                    }
                                    className="px-2.5 py-1 rounded border border-blue-200 text-blue-700 hover:bg-blue-50 text-xs font-semibold"
                                  >
                                    {t('edit')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExecutionContext({
                                        operationalPlan: opPlan,
                                        treatmentIndex: trIdx,
                                        scheduledDateISO: dateISO || opPlan.sowingDate || '',
                                      })
                                    }
                                    className="px-2.5 py-1 rounded border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-semibold"
                                  >
                                    {t('opFactBtn')}
                                  </button>
                                  {(tr.status === 'executed' || tr.status === 'executed_modified') && (
                                    <button
                                      type="button"
                                      disabled={actionBusyId === `${opPlan.id}_${trIdx}`}
                                      onClick={() => void handleResetExecutionStatus(opPlan, trIdx)}
                                      className="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-800 text-xs font-semibold"
                                    >
                                      {t('opResetExecutionBtn')}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <OperationalTreatmentEditorModal
        isOpen={!!editorContext}
        mode={editorContext?.mode || 'edit'}
        operationalPlan={editorContext?.operationalPlan || null}
        treatmentIndex={editorContext?.treatmentIndex ?? null}
        initialDateISO={editorContext?.initialDateISO || ''}
        effectiveCropData={effectiveCropData}
        unifiedCatalogProducts={unifiedCatalogProducts}
        compatibilityDb={compatibilityDb}
        onClose={() => setEditorContext(null)}
        onSave={handleSaveOperationalPlanChange}
      />

      <OperationalExecutionModal
        isOpen={!!executionContext}
        operationalPlan={executionContext?.operationalPlan || null}
        treatmentIndex={executionContext?.treatmentIndex ?? null}
        scheduledDateISO={executionContext?.scheduledDateISO || ''}
        effectiveCropData={effectiveCropData}
        unifiedCatalogProducts={unifiedCatalogProducts}
        compatibilityDb={compatibilityDb}
        productStock={productStock}
        onClose={() => setExecutionContext(null)}
        onSave={handleSaveExecutionFact}
        onResetExecution={
          executionContext && executionContext.treatmentIndex !== null
            ? () =>
                handleResetExecutionStatus(
                  executionContext.operationalPlan,
                  executionContext.treatmentIndex
                )
            : undefined
        }
      />

      <InterimTreatmentModal
        isOpen={isInterimModalOpen}
        operationalPlans={operationalPlans}
        savedPlans={savedPlans}
        productStock={productStock}
        productPrices={productPrices}
        effectiveCropData={effectiveCropData}
        unifiedCatalogProducts={unifiedCatalogProducts}
        compatibilityDb={compatibilityDb}
        onClose={() => setIsInterimModalOpen(false)}
        onCreateOperationalPlan={onCreateOperationalPlan}
        onUpdateOperationalPlan={onUpdateOperationalPlan}
        onSaveBasePlan={onSaveBasePlan}
        onSaveProductStock={onSaveProductStock}
        onCreateProcurementRequest={onCreateProcurementRequest}
        onSwitchToProcurementTab={() => setActiveSubTab('procurement')}
      />

      <TankMixCalculatorModal
        isOpen={Boolean(tankMixContext)}
        onClose={() => setTankMixContext(null)}
        title={tankMixContext?.title || ''}
        subtitle={tankMixContext?.subtitle}
        products={tankMixContext?.products || []}
        area={tankMixContext?.area || 1}
        plotType={tankMixContext?.plotType || 'field'}
        compatibilityDb={compatibilityDb}
      />
    </div>
  );
};

export default OperationalLevelView;
