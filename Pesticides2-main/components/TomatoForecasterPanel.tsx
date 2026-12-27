import React, { useMemo, useState } from 'react';
import { auth } from '../firebase';
import { recordCropActivity } from '../services/cropActivityService';
import {
  CropData,
  CropType,
  FieldPassport,
  FieldSeason,
  ForecastAdjustmentRecord,
  OperationalPlan,
  SaveForecastAdjustmentInput,
  TankMixCompatibilityDatabase,
} from '../types';
import {
  DiseaseRiskLevel,
  TomatoForecasterEvaluationResult,
  buildTomatoForecasterPayload,
  createClientInsufficientEvaluation,
  formatLocalDateToISO,
  runTomatoForecasterEvaluation,
} from '../services/tomatoForecasterClientService';
import {
  ForecastAdjustmentProposal,
  generateTomatoScheduleAdjustmentProposal,
} from '../services/scheduleAdjustmentEngine';
import { OperationalWeekScheduleBucket } from '../services/weeklyScheduleService';
import ForecastAdjustmentConfirmModal from './ForecastAdjustmentConfirmModal';

interface TomatoForecasterPanelProps {
  week: OperationalWeekScheduleBucket;
  operationalPlans: OperationalPlan[];
  fields: FieldPassport[];
  fieldSeasons: FieldSeason[];
  farmId?: string;
  effectiveCropData: Record<CropType, CropData>;
  compatibilityDb: TankMixCompatibilityDatabase;
  forecastAdjustments: ForecastAdjustmentRecord[];
  onApplyAdjustedOperationalPlan: (
    operationalPlanId: string,
    planData: Omit<OperationalPlan, 'id'>
  ) => Promise<void>;
  onSaveForecastAdjustment?: (
    input: SaveForecastAdjustmentInput
  ) => Promise<ForecastAdjustmentRecord | void>;
  onOpenManualEditor: (opPlan: OperationalPlan, treatmentIndex: number | null, dateISO: string) => void;
  onOpenFieldsPage?: () => void;
}

function formatDateUA(iso?: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

function formatShortDay(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}` : iso;
}

const RISK_LABEL_UK: Record<DiseaseRiskLevel, string> = {
  high: 'Високий',
  moderate: 'Помірний',
  low: 'Низький',
  unknown: 'Невідомо',
};

const RISK_TEXT_CLASS: Record<DiseaseRiskLevel, string> = {
  high: 'text-rose-700 dark:text-rose-400 font-bold',
  moderate: 'text-amber-700 dark:text-amber-400 font-semibold',
  low: 'text-emerald-700 dark:text-emerald-400 font-medium',
  unknown: 'text-slate-500 dark:text-slate-400 font-medium',
};

const RESIDUAL_LABELS: Record<
  'active' | 'approaching_end' | 'expired' | 'unknown_duration' | 'no_application',
  string
> = {
  active: 'Активний',
  approaching_end: 'Завершується',
  expired: 'Вичерпано',
  unknown_duration: 'Невідома тривалість',
  no_application: 'Без попередніх обробок',
};

const TomatoForecasterPanel: React.FC<TomatoForecasterPanelProps> = ({
  week,
  operationalPlans,
  fields,
  fieldSeasons,
  farmId,
  effectiveCropData,
  compatibilityDb,
  forecastAdjustments,
  onApplyAdjustedOperationalPlan,
  onSaveForecastAdjustment,
  onOpenManualEditor,
  onOpenFieldsPage,
}) => {
  // Identify candidate operational plans: prefer tomato plans present in this week, fallback to all tomato operational plans
  const tomatoPlans = useMemo(() => {
    const weekPlanIds = new Set(week.events.map((ev) => ev.operationalPlanId));
    const allTomato = operationalPlans.filter((op) => op.cropType === CropType.Tomato);
    const inWeek = allTomato.filter((op) => weekPlanIds.has(op.id));
    return inWeek.length > 0 ? inWeek : allTomato;
  }, [operationalPlans, week.events]);

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [evaluationByPlanWeek, setEvaluationByPlanWeek] = useState<
    Record<string, TomatoForecasterEvaluationResult>
  >({});
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [isBuildingProposal, setIsBuildingProposal] = useState(false);
  const [activeProposal, setActiveProposal] = useState<ForecastAdjustmentProposal | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSavingAdjustment, setIsSavingAdjustment] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const activePlan = useMemo(() => {
    if (tomatoPlans.length === 0) return null;
    return tomatoPlans.find((p) => p.id === selectedPlanId) || tomatoPlans[0];
  }, [tomatoPlans, selectedPlanId]);

  const linkedField = useMemo(() => {
    if (!activePlan) return null;
    if (activePlan.fieldId) {
      const byId = fields.find((f) => f.id === activePlan.fieldId);
      if (byId) return byId;
    }
    return null;
  }, [activePlan, fields]);

  const linkedSeason = useMemo(() => {
    if (!activePlan) return null;
    if (activePlan.seasonId) {
      const byId = fieldSeasons.find((s) => s.seasonId === activePlan.seasonId);
      if (byId) return byId;
    }
    if (linkedField) {
      const matching = fieldSeasons.filter(
        (s) => s.fieldId === linkedField.id && s.cropType === CropType.Tomato
      );
      if (matching.length > 0) {
        return [...matching].sort((a, b) => b.year - a.year)[0];
      }
    }
    return null;
  }, [activePlan, fieldSeasons, linkedField]);

  const weekStartISO = formatLocalDateToISO(week.weekStart);
  const weekEndISO = formatLocalDateToISO(week.weekEnd);
  const weekLabel = `Тиждень ${week.weekNumber} (${formatShortDay(weekStartISO)} – ${formatShortDay(weekEndISO)})`;

  const stateKey = activePlan ? `${activePlan.id}__${week.weekKey}` : '';
  const evaluation = stateKey ? evaluationByPlanWeek[stateKey] || null : null;

  const planHistoryRecords = useMemo(() => {
    if (!activePlan) return [];
    return forecastAdjustments.filter((r) => r.operationalPlanId === activePlan.id);
  }, [forecastAdjustments, activePlan]);

  // Do not render if there are no tomato operational plans at all
  if (!activePlan) {
    return null;
  }

  const handleEvaluate = async (forceRefresh = false) => {
    setEvalError(null);
    setActionNotice(null);
    setIsEvaluating(true);
    try {
      const { payload, missingReasons } = buildTomatoForecasterPayload({
        farmId: farmId || activePlan.farmId || linkedField?.farmId,
        operationalPlan: activePlan,
        field: linkedField,
        season: linkedSeason,
        weekStartISO,
        weekEndISO,
      });

      if (!payload) {
        const insufficient = createClientInsufficientEvaluation({
          weekStart: weekStartISO,
          weekEnd: weekEndISO,
          timezone: linkedField?.timezone,
          reasons: missingReasons,
        });
        setEvaluationByPlanWeek((prev) => ({ ...prev, [stateKey]: insufficient }));
        return;
      }

      void recordCropActivity(auth.currentUser, 'forecaster').catch(() => undefined);
      const result = await runTomatoForecasterEvaluation(payload, { forceRefresh });
      setEvaluationByPlanWeek((prev) => ({ ...prev, [stateKey]: result }));
    } catch (err) {
      setEvalError(
        err instanceof Error
          ? err.message
          : 'Не вдалося виконати оцінювання через Tomato Disease Forecaster.'
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleOpenAdjustmentProposal = async () => {
    if (!evaluation || evaluation.status !== 'needs_adjustment') return;
    setEvalError(null);
    setActionNotice(null);
    setIsBuildingProposal(true);
    try {
      const proposal = await generateTomatoScheduleAdjustmentProposal({
        operationalPlan: activePlan,
        evaluation,
        field: linkedField,
        season: linkedSeason,
        effectiveCropData,
        compatibilityDb,
      });
      setActiveProposal(proposal);
      setIsConfirmModalOpen(true);
    } catch (err) {
      setEvalError(
        err instanceof Error
          ? err.message
          : 'Не вдалося сформувати пропозиції коригування графіка.'
      );
    } finally {
      setIsBuildingProposal(false);
    }
  };

  const persistDecisionRecord = async (
    decision: 'approved' | 'rejected' | 'manual_edit',
    proposal: ForecastAdjustmentProposal
  ) => {
    if (!onSaveForecastAdjustment || !evaluation) return;
    try {
      await onSaveForecastAdjustment({
        farmId: farmId || activePlan.farmId || linkedField?.farmId,
        fieldId: linkedField?.id || activePlan.fieldId,
        seasonId: linkedSeason?.seasonId || activePlan.seasonId,
        operationalPlanId: activePlan.id,
        basePlanId: activePlan.basePlanId,
        fieldName: activePlan.fieldName || linkedField?.fieldName || 'Томат',
        weekKey: week.weekKey,
        weekStart: weekStartISO,
        weekEnd: weekEndISO,
        analysisMode: evaluation.analysisMode,
        evaluationStatus: evaluation.status,
        modelSource: evaluation.modelSource,
        decision,
        summary: proposal.summaryUK,
        reasons: evaluation.reasons,
        changes: proposal.changes.map((c) => ({
          changeType: c.changeType,
          treatmentNumber: c.treatmentNumber,
          originalDateISO: c.originalDateISO || undefined,
          proposedDateISO: c.proposedDateISO,
          originalProducts: c.originalProducts,
          proposedProducts: c.proposedProducts,
          reason: c.reasonUK,
          affectsAdjacentWeek: c.affectsAdjacentWeek,
        })),
        adjacentWeekImpactNotes: proposal.adjacentWeekImpacts.map((imp) => imp.descriptionUK),
      });
    } catch {
      // Non-blocking audit write error handled cleanly by service
    }
  };

  const handleConfirmChanges = async () => {
    if (!activeProposal || !activeProposal.canApply) return;
    setIsSavingAdjustment(true);
    setEvalError(null);
    try {
      await onApplyAdjustedOperationalPlan(activePlan.id, activeProposal.proposedOperationalPlanData);
      await persistDecisionRecord('approved', activeProposal);
      setIsConfirmModalOpen(false);
      setActiveProposal(null);
      // Clear cached result for this week so next evaluation reflects the updated schedule
      setEvaluationByPlanWeek((prev) => {
        const next = { ...prev };
        delete next[stateKey];
        return next;
      });
      setActionNotice(
        'Зміни підтверджено та збережено лише в оперативному графіку майбутніх обробок. Історію коригування записано.'
      );
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Не вдалося зберегти скоригований оперативний графік.'
      );
    } finally {
      setIsSavingAdjustment(false);
    }
  };

  const handleRejectChanges = async () => {
    if (activeProposal) {
      await persistDecisionRecord('rejected', activeProposal);
    }
    setIsConfirmModalOpen(false);
    setActiveProposal(null);
    setActionNotice('Запропоновані зміни відхилено. Графік залишився без змін.');
  };

  const handleEditManually = async () => {
    if (activeProposal) {
      await persistDecisionRecord('manual_edit', activeProposal);
    }
    const firstTarget = activeProposal?.changes.find((c) => c.treatmentIndex !== null);
    const targetIdx =
      firstTarget && firstTarget.changeType !== 'add_treatment'
        ? firstTarget.treatmentIndex
        : null;
    const targetDate = firstTarget?.proposedDateISO || weekStartISO;

    setIsConfirmModalOpen(false);
    setActiveProposal(null);
    onOpenManualEditor(activePlan, targetIdx, targetDate);
  };

  const isAdjustDisabled =
    !evaluation ||
    evaluation.status !== 'needs_adjustment' ||
    evaluation.analysisMode === 'retrospective' ||
    isBuildingProposal;

  const statusTone =
    evaluation?.status === 'matches_forecast'
      ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
      : evaluation?.status === 'needs_adjustment'
        ? 'border-amber-300 dark:border-amber-700/80 bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100'
        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192c] overflow-hidden">
      {/* Compact control bar (always uncluttered before evaluation is triggered) */}
      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#152038]/80">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Прогнозна перевірка тижня
          </div>
          {tomatoPlans.length > 1 ? (
            <select
              aria-label="Оберіть поле томату для оцінювання"
              value={activePlan.id}
              onChange={(e) => {
                setSelectedPlanId(e.target.value);
                setEvalError(null);
                setActionNotice(null);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0e1526] text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              {tomatoPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fieldName || 'Томат'} ({p.area} {p.areaUnit})
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {activePlan.fieldName || 'Томат'}
              {linkedField?.latitude !== undefined && linkedField?.longitude !== undefined
                ? ` · ${linkedField.latitude.toFixed(3)}, ${linkedField.longitude.toFixed(3)}`
                : ' · координати не задані'}
            </span>
          )}

          {planHistoryRecords.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap"
            >
              {showHistory
                ? 'Сховати історію коригувань'
                : `Історія коригувань (${planHistoryRecords.length})`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isEvaluating}
            onClick={() => void handleEvaluate(false)}
            className="min-h-[38px] px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-xs whitespace-nowrap shrink-0 transition-colors"
          >
            {isEvaluating
              ? 'Оцінювання моделі…'
              : 'Оцінити систему — Tomato Disease Forecaster'}
          </button>

          {evaluation && (
            <button
              type="button"
              disabled={isEvaluating}
              onClick={() => void handleEvaluate(true)}
              title="Оновити метеопрогноз без використання кешу"
              className="min-h-[38px] px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              Оновити
            </button>
          )}
        </div>
      </div>

      {evalError && (
        <div className="px-4 py-2.5 border-t border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          {evalError}
        </div>
      )}

      {actionNotice && (
        <div className="px-4 py-2.5 border-t border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200">
          {actionNotice}
        </div>
      )}

      {/* Evaluation result — shown ONLY after agronomist clicks evaluation button */}
      {evaluation && (
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-700 space-y-5">
          {/* Status banner */}
          <div className={`rounded-xl border p-4 space-y-2 ${statusTone}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm sm:text-base font-bold">
                {evaluation.statusLabelUK}
              </div>
              <div className="text-xs opacity-80 tabular-nums">
                {evaluation.analysisMode === 'retrospective'
                  ? 'Ретроспективний аналіз (факт не змінюється)'
                  : 'Прогнозний режим'}
                {' · '}
                {evaluation.fromCache ? 'З кешу (параметри не змінились)' : 'Розраховано зараз'}
              </div>
            </div>

            <div className="text-xs opacity-85 tabular-nums">
              Модель: {evaluation.modelSource} · Історичне вікно з {formatDateUA(evaluation.lookbackStart)} · Повнота метеоданих: {evaluation.dataCompletenessPercent}%
            </div>

            <ul className="space-y-1 text-xs sm:text-sm list-disc pl-4 pt-1">
              {evaluation.reasons.map((r, i) => (
                <li key={`reason-${i}`}>{r}</li>
              ))}
            </ul>

            {evaluation.warnings.length > 0 && (
              <div className="pt-2 border-t border-current/15 space-y-1 text-xs opacity-90">
                {evaluation.warnings.map((w, i) => (
                  <div key={`warn-${i}`}>Примітка: {w}</div>
                ))}
              </div>
            )}

            {evaluation.status === 'insufficient_data' && !linkedField && onOpenFieldsPage && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenFieldsPage}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  Перейти до паспортів полів
                </button>
              </div>
            )}
          </div>

          {/* Model details only when sufficient weather data exists */}
          {evaluation.diseaseRisks.length > 0 && (
            <>
              {/* Summary KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    BLITECAST (Фітофтороз)
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {evaluation.modelMetrics.blitecastCumulativeSV} SV · Hyre {evaluation.modelMetrics.blitecastHyreDays} дн.
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    7-дн. SV: {evaluation.modelMetrics.blitecastLast7DaysSV}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    TOM-CAST (Плямистості)
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {evaluation.modelMetrics.tomcastAccumulatedDSV} / {evaluation.modelMetrics.tomcastThreshold} DSV
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Marcuzzo SE: {evaluation.modelMetrics.bacterialSpotCycleSE.toFixed(3)}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Незахищений період
                  </div>
                  <div
                    className={`text-sm font-bold mt-0.5 ${
                      evaluation.unprotectedSummary.totalUnprotectedDays > 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {evaluation.unprotectedSummary.totalUnprotectedDays} дн. ({evaluation.unprotectedSummary.totalUnprotectedHours} год)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {evaluation.unprotectedSummary.affectedDiseases.length > 0
                      ? `Загроз: ${evaluation.unprotectedSummary.affectedDiseases.length}`
                      : 'Розривів не виявлено'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Погода тижня
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {evaluation.weatherSummary.weekMinTempC ?? '—'}…{evaluation.weatherSummary.weekMaxTempC ?? '—'} °C
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Опади {evaluation.weatherSummary.weekPrecipMm ?? 0} мм · вологість {evaluation.weatherSummary.weekWetHours} год
                  </div>
                </div>
              </div>

              {/* Disease risk + residual protection + spectrum coverage table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-left text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 font-semibold">Хвороба та модель</th>
                      <th className="py-2.5 px-3 font-semibold">Ризик</th>
                      <th className="py-2.5 px-3 font-semibold">Показник моделі</th>
                      <th className="py-2.5 px-3 font-semibold">Залишковий захист</th>
                      <th className="py-2.5 px-3 font-semibold">Спектр тижня / розрив</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {evaluation.diseaseRisks.map((d) => (
                      <tr key={d.disease} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {d.nameUK}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {d.modelName}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={RISK_TEXT_CLASS[d.riskLevel]}>
                            {RISK_LABEL_UK[d.riskLevel]}
                          </span>
                          {d.riskIndex !== null && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                              ({d.riskIndex}%)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          <div>{d.metricValue}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {d.thresholdLabelUK}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          <div className="font-medium">
                            {d.rainfastnessCompromised
                              ? 'Порушена дощостійкість'
                              : RESIDUAL_LABELS[d.residualStatus]}
                            {d.residualRemainingDaysAtWeekStart !== null &&
                            d.residualRemainingDaysAtWeekStart > 0
                              ? ` (${d.residualRemainingDaysAtWeekStart} дн.)`
                              : ''}
                          </div>
                          {d.lastCoveringProductName && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {d.lastCoveringProductName} · {formatDateUA(d.lastCoveringApplicationDate)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-slate-800 dark:text-slate-200">
                            {d.coveredByPlannedWeek ? 'Перекрито у плані тижня' : 'Не перекрито у тижні'}
                          </div>
                          {d.unprotectedDaysInWeek.length > 0 && (
                            <div className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                              Без захисту: {d.unprotectedDaysInWeek.length} дн. (
                              {d.unprotectedDaysInWeek.map(formatShortDay).join(', ')})
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Timing assessment & weekly spray weather windows */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Відповідність термінів запланованих обробок
                  </div>
                  {evaluation.timingAssessment.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      У вибраному тижні немає запланованих обробок для цього поля.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {evaluation.timingAssessment.map((item) => (
                        <div
                          key={`timing-${item.treatmentIndex}`}
                          className="text-xs border-t first:border-t-0 border-slate-100 dark:border-slate-800 pt-2 first:pt-0"
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            Обробка №{item.treatmentNumber} · {formatDateUA(item.dateISO)} · Вікно:{' '}
                            {item.suitableHoursCount} год
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                            {item.noteUK}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Погодні вікна обприскування (10–28 °C · вітер ≤ 15 км/год · без опадів)
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 tabular-nums">
                    {evaluation.dailySprayWindows
                      .filter((w) => w.isWithinSelectedWeek)
                      .map((w) => (
                        <div
                          key={w.localDate}
                          className={`rounded-lg border p-2 text-center ${
                            w.isSprayable
                              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                              : 'border-rose-200 dark:border-rose-800/70 bg-rose-50/50 dark:bg-rose-950/20'
                          }`}
                        >
                          <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                            {formatShortDay(w.localDate)}
                          </div>
                          <div
                            className={`text-xs font-bold mt-0.5 ${
                              w.isSprayable
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {w.suitableHoursCount} год
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {w.precipitationMm ?? 0} мм
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Adjustment action button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {evaluation.analysisMode === 'retrospective'
                ? 'Для минулого тижня доступний лише ретроспективний аналіз без зміни факту.'
                : evaluation.status === 'matches_forecast'
                  ? 'Коригування не потрібні — графік відповідає поточному прогнозу.'
                  : evaluation.status === 'insufficient_data'
                    ? 'Коригування недоступне до отримання повних даних.'
                    : 'Буде сформовано перевірені пропозиції лише для майбутніх обробок із підтвердженням агронома.'}
            </div>

            <button
              type="button"
              disabled={isAdjustDisabled}
              onClick={() => void handleOpenAdjustmentProposal()}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {isBuildingProposal
                ? 'Перевірка обмежень…'
                : 'Скоригувати графік за Tomato Disease Forecaster'}
            </button>
          </div>
        </div>
      )}

      {/* Saved adjustment history & reasons */}
      {showHistory && planHistoryRecords.length > 0 && (
        <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Історія коригувань ({activePlan.fieldName || 'Томат'})
          </div>
          <div className="space-y-2">
            {planHistoryRecords.slice(0, 10).map((rec) => (
              <div
                key={rec.id}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#152038] p-3 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formatDateUA(rec.weekStart)} – {formatDateUA(rec.weekEnd)} ·{' '}
                    {rec.decision === 'approved'
                      ? 'Підтверджено'
                      : rec.decision === 'manual_edit'
                        ? 'Ручне редагування'
                        : 'Відхилено'}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {rec.createdAtMs ? new Date(rec.createdAtMs).toLocaleString('uk-UA') : ''}
                  </span>
                </div>
                <div className="text-slate-700 dark:text-slate-300">{rec.summary}</div>
                {rec.changes.length > 0 && (
                  <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-0.5">
                    {rec.changes.map((c, idx) => (
                      <li key={`${rec.id}-c-${idx}`}>
                        Обробка №{c.treatmentNumber}: {c.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <ForecastAdjustmentConfirmModal
        isOpen={isConfirmModalOpen}
        fieldName={activePlan.fieldName || linkedField?.fieldName || 'Томат'}
        weekLabel={weekLabel}
        proposal={activeProposal}
        isSaving={isSavingAdjustment}
        onConfirm={() => void handleConfirmChanges()}
        onReject={() => void handleRejectChanges()}
        onEditManually={() => void handleEditManually()}
        onClose={() => {
          if (!isSavingAdjustment) setIsConfirmModalOpen(false);
        }}
      />
    </div>
  );
};

export default TomatoForecasterPanel;
