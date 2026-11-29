import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CropData,
  CropType,
  OperationalPlan,
  OperationalTreatment,
  OperationalTreatmentStatus,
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
import { formatAmount, localizeRate } from '../services/calculationService';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import CollapsibleInfo from './CollapsibleInfo';
import OperationalTreatmentEditorModal from './OperationalTreatmentEditorModal';
import OperationalExecutionModal from './OperationalExecutionModal';

interface OperationalLevelViewProps {
  savedPlans: SavedPlan[];
  operationalPlans: OperationalPlan[];
  isOperationalLoading: boolean;
  operationalError: string | null;
  firebaseUser: User | null;
  compatibilityDb: TankMixCompatibilityDatabase;
  effectiveCropData: Record<CropType, CropData>;
  unifiedCatalogProducts: UnifiedCatalogProduct[];
  onSignInGoogle: () => Promise<User | null>;
  onCreateOperationalPlan: (planData: Omit<OperationalPlan, 'id'>) => Promise<OperationalPlan>;
  onUpdateOperationalPlan: (
    operationalPlanId: string,
    planData: Omit<OperationalPlan, 'id'>
  ) => Promise<void>;
  onDeleteOperationalPlan: (operationalPlanId: string) => Promise<void>;
  onOpenBasePlan: (basePlan: SavedPlan) => void;
  onSwitchToBaseLevel: () => void;
}

type OperationalSubTab = 'schedules' | 'systems';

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
  isOperationalLoading,
  operationalError,
  firebaseUser,
  compatibilityDb,
  effectiveCropData,
  unifiedCatalogProducts,
  onSignInGoogle,
  onCreateOperationalPlan,
  onUpdateOperationalPlan,
  onDeleteOperationalPlan,
  onOpenBasePlan,
  onSwitchToBaseLevel,
}) => {
  const { t, language } = useTranslation();

  const [activeSubTab, setActiveSubTab] = useState<OperationalSubTab>('schedules');
  const [selectedFieldFilter, setSelectedFieldFilter] = useState<string>('ALL');
  const [selectedCropFilter, setSelectedCropFilter] = useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<
    OperationalTreatmentStatus | 'ALL'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [collapsedWeeks, setCollapsedWeeks] = useState<Record<string, boolean>>({});
  const [expandedSystemIds, setExpandedSystemIds] = useState<Record<string, boolean>>({});
  const [isCreatingAll, setIsCreatingAll] = useState<boolean>(false);
  const [creatingBaseId, setCreatingBaseId] = useState<string | null>(null);
  const [selectedBaseToCreate, setSelectedBaseToCreate] = useState<string>('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  // Confirm inline states (avoid window.confirm)
  const [confirmDeleteOpId, setConfirmDeleteOpId] = useState<string | null>(null);
  const [confirmResetOpId, setConfirmResetOpId] = useState<string | null>(null);

  // Modals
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

  const visibleWeeks = useMemo((): OperationalWeekScheduleBucket[] => {
    if (selectedStatusFilter === 'ALL') return scheduleBundle.weeks;
    return scheduleBundle.weeks
      .map((week) => ({
        ...week,
        events: week.events.filter((ev) => ev.status === selectedStatusFilter),
      }))
      .filter((week) => week.events.length > 0);
  }, [scheduleBundle.weeks, selectedStatusFilter]);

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

  const handleCreateFromBase = async (basePlan: SavedPlan) => {
    setCreatingBaseId(basePlan.id);
    setLocalError(null);
    try {
      const payload = buildOperationalPlanFromBase(basePlan);
      await onCreateOperationalPlan(payload);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opCreateError'));
    } finally {
      setCreatingBaseId(null);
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

      await handleSaveOperationalPlanChange({
        ...ev.operationalPlan,
        plan: nextTreatments,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleResetExecutionStatus = async (ev: OperationalWeeklySprayEvent) => {
    const key = `${ev.operationalPlanId}_${ev.treatmentIndex}`;
    setActionBusyId(key);
    setLocalError(null);
    try {
      const nextTreatments: OperationalTreatment[] = JSON.parse(
        JSON.stringify(ev.operationalPlan.plan || [])
      );
      const tr = nextTreatments[ev.treatmentIndex];
      if (!tr) return;

      delete tr.actualDate;
      delete tr.actualArea;
      delete tr.actualProducts;
      delete tr.executionNote;
      delete tr.executedAtMs;

      const isMod = isTreatmentModifiedFromBase(
        tr,
        ev.operationalPlan.basePlanSnapshot || [],
        ev.operationalPlan.plotType,
        ev.operationalPlan.sowingDate,
        ev.operationalPlan.cropType
      );
      tr.status = isMod ? 'planned_modified' : 'planned';

      await handleSaveOperationalPlanChange({
        ...ev.operationalPlan,
        plan: nextTreatments,
      });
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

    setActionBusyId(opPlan.id);
    setLocalError(null);
    try {
      await handleSaveOperationalPlanChange({
        ...opPlan,
        basePlanSnapshot: JSON.parse(JSON.stringify(sourcePlanTreatments || [])),
        area: liveBase?.area ?? opPlan.area,
        areaUnit: liveBase?.areaUnit ?? opPlan.areaUnit,
        sowingDate: liveBase?.sowingDate ?? opPlan.sowingDate,
        fieldName: liveBase?.fieldName ?? opPlan.fieldName,
        hybridName: liveBase?.hybridName ?? opPlan.hybridName,
        plan: resetTreatments,
      });
      setConfirmResetOpId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteOperationalSystem = async (opId: string) => {
    setActionBusyId(opId);
    setLocalError(null);
    try {
      await onDeleteOperationalPlan(opId);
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

  const openAddTreatmentForPlan = (targetOpId?: string) => {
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
      initialDateISO: targetPlan.sowingDate || todayISO,
    });
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Operational Level Header & KPI Summary */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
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

          <div className="flex flex-wrap items-center gap-2">
            {!firebaseUser && (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm"
              >
                {isSigningIn ? t('signingIn') : t('connectGoogleDb')}
              </button>
            )}
            <button
              type="button"
              onClick={onSwitchToBaseLevel}
              className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs sm:text-sm font-semibold"
            >
              {t('opGoToBaseLevelBtn')}
            </button>
          </div>
        </div>

        {/* Sub-tab navigation */}
        <div className="mt-5 pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-gray-100 p-1 border border-gray-200">
            <button
              type="button"
              onClick={() => setActiveSubTab('schedules')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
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
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                activeSubTab === 'systems'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('opSubTabSystems')} ({operationalPlans.length})
            </button>
          </div>

          {operationalPlans.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {operationalPlans.length > 1 && (
                <select
                  value={addTargetPlanId || operationalPlans[0]?.id || ''}
                  onChange={(e) => setAddTargetPlanId(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-xs font-medium bg-white"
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
                className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-sm"
              >
                + {t('opAddTreatmentBtn')}
              </button>
            </div>
          )}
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

        {(operationalError || localError) && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {localError || operationalError}
          </div>
        )}
      </div>

      {/* Create Operational Systems from Base Systems panel */}
      {savedPlans.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-teal-200 p-5 space-y-3">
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
      {operationalPlans.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-grow">
            <select
              value={selectedFieldFilter}
              onChange={(e) => setSelectedFieldFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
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
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="ALL">{t('allCropsFilter')}</option>
              {uniqueCrops.map((crop) => (
                <option key={crop} value={crop}>
                  {t(crop)}
                </option>
              ))}
            </select>

            {activeSubTab === 'schedules' && (
              <select
                value={selectedStatusFilter}
                onChange={(e) =>
                  setSelectedStatusFilter(e.target.value as OperationalTreatmentStatus | 'ALL')
                }
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">{t('opAllStatusesFilter')}</option>
                <option value="planned">{t('opStatusPlanned')}</option>
                <option value="planned_modified">{t('opStatusPlannedModified')}</option>
                <option value="executed">{t('opStatusExecuted')}</option>
                <option value="executed_modified">{t('opStatusExecutedModified')}</option>
              </select>
            )}

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchByNameOrAI')}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 flex-grow min-w-[200px]"
            />
          </div>

          {activeSubTab === 'schedules' && visibleWeeks.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCollapsedWeeks({})}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700"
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
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700"
              >
                {t('collapseAllWeeks')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main content */}
      {isOperationalLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600 mx-auto mb-3"></div>
          <p className="text-gray-600 text-sm font-medium">{t('loadingWeeklySchedules')}</p>
        </div>
      ) : operationalPlans.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-4">
          <h3 className="text-lg font-bold text-gray-900">{t('opEmptyTitle')}</h3>
          <p className="text-sm text-gray-500 max-w-xl mx-auto">{t('opEmptyDesc')}</p>
          {savedPlans.length === 0 && (
            <button
              type="button"
              onClick={onSwitchToBaseLevel}
              className="px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-sm shadow-sm"
            >
              {t('opGoToBaseLevelBtn')}
            </button>
          )}
        </div>
      ) : activeSubTab === 'schedules' ? (
        visibleWeeks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
            <p className="text-gray-600 text-sm">{t('noFilteredWeeklyEvents')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleWeeks.map((week) => {
              const isCollapsed = !!collapsedWeeks[week.weekKey];
              return (
                <div
                  key={week.weekKey}
                  className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedWeeks((prev) => ({ ...prev, [week.weekKey]: !prev[week.weekKey] }))
                    }
                    className="w-full px-5 py-4 bg-gradient-to-r from-teal-50 via-emerald-50/40 to-white border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-teal-50/70 transition-colors"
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

                  {!isCollapsed && (
                    <div className="p-5 space-y-5">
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
                                  {ev.treatment.isAddedOperationally && (
                                    <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-[11px] font-bold">
                                      {t('opAddedInOperationalBadge')}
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
                                        onClick={() => void handleResetExecutionStatus(ev)}
                                        className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 text-xs font-semibold"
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

                              {/* Modification / Execution note */}
                              {ev.treatment.modificationNote && (
                                <div className="mt-2.5 text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-lg px-3 py-1.5">
                                  <span className="font-bold">{t('opModificationNoteLabel')}:</span>{' '}
                                  {ev.treatment.modificationNote}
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
                                  {getStageLabel(opPlan.cropType, tr.treatmentNumber)}
                                </div>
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

                              <td className="py-3 pl-3 align-top text-right whitespace-nowrap space-x-1.5">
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
        onClose={() => setExecutionContext(null)}
        onSave={handleSaveOperationalPlanChange}
      />
    </div>
  );
};

export default OperationalLevelView;
