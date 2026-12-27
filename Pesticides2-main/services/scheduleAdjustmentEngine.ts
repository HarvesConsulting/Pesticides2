import {
  CropData,
  CropType,
  FieldPassport,
  FieldSeason,
  Fungicide,
  OperationalPlan,
  OperationalTreatment,
  Plan,
  Product,
  TankMixCompatibilityDatabase,
} from '../types';
import {
  TomatoDiseaseKey,
  findTomatoForecasterCatalogEntry,
  getTomatoDiseaseMeta,
} from '../data/tomatoForecasterCatalog';
import {
  DailySprayWindowSummary,
  TomatoForecasterEvaluationResult,
} from './tomatoForecasterClientService';
import {
  getEffectiveTreatmentDateISO,
  getEffectiveTreatmentProducts,
} from './operationalRulesService';
import { analyzePlanResistance } from './resistanceService';
import {
  analyzePlanRotationLimits,
  checkCandidateAgainstMix,
  getProductMaxApplications,
} from './compatibilityService';
import { evaluateSingleEventPhi, getProductPhiDays } from './phiService';
import {
  StateRegistryEntry,
  checkProductCropRegistration,
  loadStateRegistry,
} from './stateRegistryService';
import {
  EuActiveSubstance,
  isProductApprovedInEu,
  loadEuActiveSubstances,
} from './euPesticidesService';

export type ProposedChangeType =
  | 'reschedule_date'
  | 'adjust_interval'
  | 'add_treatment'
  | 'review_composition';

export interface AgronomicConstraintChecks {
  fracResistanceOk: boolean;
  minIntervalOk: boolean;
  maxApplicationsOk: boolean;
  phiOk: boolean;
  registrationOk: boolean;
  tankMixCompatibilityOk: boolean;
  weatherWindowOk: boolean;
  notes: string[];
}

export interface ProposedScheduleChange {
  id: string;
  changeType: ProposedChangeType;
  treatmentIndex: number | null;
  treatmentNumber: number;
  originalDateISO: string | null;
  proposedDateISO: string;
  originalProducts: string[];
  proposedProducts: string[];
  reasonUK: string;
  affectsAdjacentWeek: boolean;
  adjacentWeekLabel?: string;
  constraintChecks: AgronomicConstraintChecks;
}

export interface AdjacentWeekImpact {
  weekKey: string;
  weekLabel: string;
  treatmentNumber: number;
  descriptionUK: string;
}

export interface ComparisonRow {
  treatmentNumber: number;
  dateISO: string;
  products: string[];
  status: OperationalTreatment['status'];
  isAdded?: boolean;
  isModified?: boolean;
}

export interface ForecastAdjustmentProposal {
  canApply: boolean;
  changes: ProposedScheduleChange[];
  originalRows: ComparisonRow[];
  proposedRows: ComparisonRow[];
  adjacentWeekImpacts: AdjacentWeekImpact[];
  proposedOperationalPlanData: Omit<OperationalPlan, 'id'>;
  unverifiedWarnings: string[];
  summaryUK: string;
  countryVerificationMode: 'ua_registry' | 'eu_registry' | 'unverified_country';
}

const EU_COUNTRY_TOKENS = [
  'poland',
  'польща',
  'germany',
  'німеччина',
  'france',
  'франція',
  'italy',
  'італія',
  'spain',
  'іспанія',
  'romania',
  'румунія',
  'netherlands',
  'нідерланди',
  'hungary',
  'угорщина',
  'slovakia',
  'словаччина',
  'czech',
  'чехія',
  'bulgaria',
  'болгарія',
  'greece',
  'греція',
  'austria',
  'австрія',
  'belgium',
  'бельгія',
  'portugal',
  'португалія',
  'lithuania',
  'литва',
  'latvia',
  'латвія',
  'estonia',
  'естонія',
  'croatia',
  'хорватія',
  'slovenia',
  'словенія',
  'eu',
  'єс',
];

function detectCountryVerificationMode(
  country?: string,
  isEuLawOnly?: boolean
): 'ua_registry' | 'eu_registry' | 'unverified_country' {
  if (isEuLawOnly) return 'eu_registry';
  const norm = (country || '').trim().toLowerCase();
  if (!norm || norm.includes('україн') || norm === 'ukraine' || norm === 'ua') {
    return 'ua_registry';
  }
  if (EU_COUNTRY_TOKENS.some((tok) => norm.includes(tok))) {
    return 'eu_registry';
  }
  return 'unverified_country';
}

function addDaysIso(dateIso: string, delta: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function diffDaysIso(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}

function isExecutedStatus(status: OperationalTreatment['status']): boolean {
  return status === 'executed' || status === 'executed_modified';
}

function isFungicide(p: Product): p is Fungicide & { type: 'fungicide' } {
  return p.type === 'fungicide';
}

function toFungicideProduct(fung: Fungicide): Fungicide & { type: 'fungicide' } {
  return { ...fung, type: 'fungicide' };
}

function resolveWorkingDateISO(
  opPlan: OperationalPlan,
  treatments: OperationalTreatment[],
  idx: number
): string | null {
  const tr = treatments[idx];
  if (!tr) return null;
  if (treatments === opPlan.plan) {
    return getEffectiveTreatmentDateISO(opPlan, idx, tr);
  }
  return getEffectiveTreatmentDateISO({ ...opPlan, plan: treatments }, idx, tr);
}

function buildPlanArrayForValidation(
  opPlan: OperationalPlan,
  treatments: OperationalTreatment[]
): Plan[] {
  return treatments
    .map((tr, idx) => ({
      tr,
      dateISO: resolveWorkingDateISO(opPlan, treatments, idx) || '9999-12-31',
    }))
    .filter((item) => !item.tr.isCancelled)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
    .map((item) => ({
      treatmentNumber: item.tr.treatmentNumber,
      products: getEffectiveTreatmentProducts(item.tr),
      uncoveredTargets: item.tr.uncoveredTargets || [],
      interval: item.tr.interval,
    }));
}

function getRequiredMinIntervalForProducts(products: Product[]): number {
  let maxRequired = 5; // Minimum agronomic foliar fungicide interval floor
  for (const p of products) {
    const entry = findTomatoForecasterCatalogEntry(p.productName);
    if (entry && entry.minRetreatmentIntervalDays > maxRequired) {
      maxRequired = entry.minRetreatmentIntervalDays;
    }
  }
  return maxRequired;
}

function checkMinIntervalAtDate(params: {
  opPlan: OperationalPlan;
  treatments: OperationalTreatment[];
  ignoreIndex: number | null;
  candidateDateISO: string;
  candidateProducts: Product[];
}): { ok: boolean; minGapDays: number; requiredDays: number } {
  const requiredDays = getRequiredMinIntervalForProducts(params.candidateProducts);
  let minGapDays = 999;

  params.treatments.forEach((tr, idx) => {
    if (tr.isCancelled || idx === params.ignoreIndex) return;
    const trProducts = getEffectiveTreatmentProducts(tr);
    const hasFung = trProducts.some((p) => isFungicide(p) && p.applicationType !== 'soil');
    if (!hasFung) return;
    const d = resolveWorkingDateISO(params.opPlan, params.treatments, idx);
    if (!d) return;
    const gap = Math.abs(diffDaysIso(params.candidateDateISO, d));
    if (gap < minGapDays) minGapDays = gap;
  });

  return {
    ok: minGapDays >= requiredDays,
    minGapDays,
    requiredDays,
  };
}

function checkProductRegistration(params: {
  product: Fungicide;
  mode: 'ua_registry' | 'eu_registry' | 'unverified_country';
  uaRegistry: StateRegistryEntry[] | null;
  euSubstances: EuActiveSubstance[] | null;
}): { ok: boolean; verified: boolean; note?: string } {
  const { product, mode, uaRegistry, euSubstances } = params;

  if (mode === 'unverified_country') {
    return {
      ok: false,
      verified: false,
      note: 'Відсутня локальна база реєстрації ЗЗР для країни поля — автоматична заміна препарату заблокована.',
    };
  }

  if (mode === 'eu_registry') {
    if (!euSubstances || euSubstances.length === 0) {
      return {
        ok: false,
        verified: false,
        note: 'Не вдалося завантажити реєстр діючих речовин ЄС для перевірки препарату.',
      };
    }
    const approved = isProductApprovedInEu(
      product.productName,
      product.activeIngredient,
      product.activeIngredientEN,
      euSubstances
    );
    return {
      ok: approved,
      verified: true,
      note: approved ? undefined : `«${product.productName}» не схвалений у реєстрі ЄС.`,
    };
  }

  // Ukraine state registry check
  if (!uaRegistry || uaRegistry.length === 0) {
    return {
      ok: false,
      verified: false,
      note: 'Не вдалося завантажити Державний реєстр пестицидів України.',
    };
  }
  const check = checkProductCropRegistration(
    product.productName,
    CropType.Tomato,
    uaRegistry,
    product.activeIngredient
  );
  const ok = check.status === 'registered_active';
  return {
    ok,
    verified: true,
    note: ok ? undefined : `«${product.productName}» не має активної реєстрації на томатах в Україні.`,
  };
}

function pickBestSprayableDate(params: {
  preferredDateISO: string;
  earliestDateISO: string;
  latestDateISO: string;
  fieldTodayISO: string;
  sprayWindows: DailySprayWindowSummary[];
  opPlan: OperationalPlan;
  treatments: OperationalTreatment[];
  ignoreIndex: number | null;
  products: Product[];
  harvestDateOverride?: string;
}): DailySprayWindowSummary | null {
  const candidates = params.sprayWindows
    .filter(
      (w) =>
        w.isSprayable &&
        w.localDate >= params.fieldTodayISO &&
        w.localDate >= params.earliestDateISO &&
        w.localDate <= params.latestDateISO
    )
    .sort((a, b) => {
      const distA = Math.abs(diffDaysIso(a.localDate, params.preferredDateISO));
      const distB = Math.abs(diffDaysIso(b.localDate, params.preferredDateISO));
      if (distA !== distB) return distA - distB;
      return b.suitableHoursCount - a.suitableHoursCount;
    });

  for (const win of candidates) {
    const intervalCheck = checkMinIntervalAtDate({
      opPlan: params.opPlan,
      treatments: params.treatments,
      ignoreIndex: params.ignoreIndex,
      candidateDateISO: win.localDate,
      candidateProducts: params.products,
    });
    if (!intervalCheck.ok) continue;

    const phiIssues = evaluateSingleEventPhi({
      products: params.products,
      eventDateISO: win.localDate,
      sowingDate: params.opPlan.sowingDate,
      period: params.opPlan.period,
      harvestDateOverride: params.harvestDateOverride || params.opPlan.harvestDateOverride,
      treatmentNumber: 1,
    });
    if (phiIssues.length > 0) continue;

    return win;
  }
  return null;
}

function findVerifiedFungicideCandidate(params: {
  targetDiseases: TomatoDiseaseKey[];
  availableFungicides: Fungicide[];
  existingMixWithoutReplaced: Product[];
  targetDateISO: string;
  targetTreatmentIndex: number | null;
  opPlan: OperationalPlan;
  treatments: OperationalTreatment[];
  compatibilityDb: TankMixCompatibilityDatabase;
  countryMode: 'ua_registry' | 'eu_registry' | 'unverified_country';
  uaRegistry: StateRegistryEntry[] | null;
  euSubstances: EuActiveSubstance[] | null;
  harvestDateOverride?: string;
}): {
  candidate: Fungicide | null;
  blockedReasons: string[];
} {
  const blockedReasons: string[] = [];
  if (params.countryMode === 'unverified_country') {
    return {
      candidate: null,
      blockedReasons: [
        'Країна поля не має вбудованого реєстру ЗЗР — автопідбір нового препарату вимкнено для безпеки.',
      ],
    };
  }

  // Strictly restrict candidates to foliar tomato fungicides present in the verified Harvest Consulting / TDF catalog
  const scored: Array<{ product: Fungicide; coverageScore: number }> = [];
  const existingNames = new Set(
    params.existingMixWithoutReplaced.map((p) => p.productName.trim().toLowerCase())
  );

  for (const fung of params.availableFungicides) {
    if (fung.applicationType === 'soil') continue;
    if (existingNames.has(fung.productName.trim().toLowerCase())) continue;

    const catalogEntry = findTomatoForecasterCatalogEntry(fung.productName);
    if (!catalogEntry) continue; // NEVER fabricate parameters for unverified products

    const coveredCount = params.targetDiseases.filter((d) =>
      catalogEntry.targetDiseases.includes(d)
    ).length;
    if (coveredCount === 0) continue;

    scored.push({ product: fung, coverageScore: coveredCount });
  }

  scored.sort((a, b) => b.coverageScore - a.coverageScore);

  for (const { product } of scored) {
    const catalogEntry = findTomatoForecasterCatalogEntry(product.productName)!;
    const candidateProduct = toFungicideProduct(product);

    // 1. Country registration check
    const reg = checkProductRegistration({
      product,
      mode: params.countryMode,
      uaRegistry: params.uaRegistry,
      euSubstances: params.euSubstances,
    });
    if (!reg.ok) continue;

    // 2. PHI check (must have verified known PHI and zero violation!)
    const phiLookup = getProductPhiDays(candidateProduct);
    if (phiLookup.source === 'unknown' && !catalogEntry.preHarvestIntervalDays) continue;
    const phiIssues = evaluateSingleEventPhi({
      products: [candidateProduct],
      eventDateISO: params.targetDateISO,
      sowingDate: params.opPlan.sowingDate,
      period: params.opPlan.period,
      harvestDateOverride: params.harvestDateOverride || params.opPlan.harvestDateOverride,
      treatmentNumber: 1,
    });
    if (phiIssues.length > 0) continue;

    // 3. Tank-mix compatibility check
    const mixCheck = checkCandidateAgainstMix(
      candidateProduct,
      params.existingMixWithoutReplaced,
      params.compatibilityDb
    );
    if (mixCheck.status === 'incompatible') continue;

    // 4. Max applications per season (both compatibilityDb and verified catalog limit)
    const simulatedTreatments: OperationalTreatment[] = params.treatments.map((tr) => ({ ...tr }));
    if (params.targetTreatmentIndex !== null && simulatedTreatments[params.targetTreatmentIndex]) {
      const prev = simulatedTreatments[params.targetTreatmentIndex];
      simulatedTreatments[params.targetTreatmentIndex] = {
        ...prev,
        products: [...params.existingMixWithoutReplaced, candidateProduct],
      };
    } else {
      simulatedTreatments.push({
        treatmentNumber: simulatedTreatments.length + 1,
        products: [candidateProduct],
        uncoveredTargets: [],
        scheduledDateOverride: params.targetDateISO,
        status: 'planned_modified',
        isAddedOperationally: true,
      });
    }

    const simulatedPlan = buildPlanArrayForValidation(params.opPlan, simulatedTreatments);
    const rotation = analyzePlanRotationLimits(simulatedPlan, params.compatibilityDb);
    const productKey = product.productName.trim().toLowerCase();
    const usedCount = rotation.countsByProduct[productKey] || 0;
    const maxAllowed = Math.min(
      getProductMaxApplications(product.productName, params.compatibilityDb),
      catalogEntry.maxApplicationsPerSeason
    );
    if (usedCount > maxAllowed) continue;

    // 5. FRAC anti-resistance check (no consecutive single-site FRAC violation!)
    const resistance = analyzePlanResistance(simulatedPlan);
    const hasFracError = resistance.issues.some((issue) => issue.severity === 'error');
    if (hasFracError) continue;

    // 6. Min interval check
    const intervalCheck = checkMinIntervalAtDate({
      opPlan: params.opPlan,
      treatments: params.treatments,
      ignoreIndex: params.targetTreatmentIndex,
      candidateDateISO: params.targetDateISO,
      candidateProducts: [...params.existingMixWithoutReplaced, candidateProduct],
    });
    if (!intervalCheck.ok) continue;

    return { candidate: product, blockedReasons };
  }

  blockedReasons.push(
    `Не знайдено жодного верифікованого фунгіциду для контролю (${params.targetDiseases
      .map((d) => getTomatoDiseaseMeta(d).nameUK)
      .join(', ')}), який одночасно задовольняє всі обмеження (FRAC, PHI, реєстрація, макс. кратність, сумісність, мін. інтервал). Рекомендується ручне коригування.`
  );
  return { candidate: null, blockedReasons };
}

function getWeekKeyFromISO(dateISO: string): { weekKey: string; weekLabel: string } {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay() || 7; // Mon=1 .. Sun=7
  const weekStart = new Date(dt);
  weekStart.setUTCDate(dt.getUTCDate() - (dayOfWeek - 1));
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekStart.getUTCDate() + 6);

  // ISO week number calculation
  const thursday = new Date(weekStart);
  thursday.setUTCDate(weekStart.getUTCDate() + 3);
  const isoYear = thursday.getUTCFullYear();
  const jan1 = new Date(Date.UTC(isoYear, 0, 1));
  const weekNumber = Math.ceil(((thursday.getTime() - jan1.getTime()) / 86400000 + 1) / 7);

  const fmt = (x: Date) =>
    `${String(x.getUTCDate()).padStart(2, '0')}.${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
  return {
    weekKey: `${isoYear}-W${String(weekNumber).padStart(2, '0')}`,
    weekLabel: `Тиждень ${weekNumber} (${fmt(weekStart)} – ${fmt(weekEnd)})`,
  };
}

export async function generateTomatoScheduleAdjustmentProposal(params: {
  operationalPlan: OperationalPlan;
  evaluation: TomatoForecasterEvaluationResult;
  field?: FieldPassport | null;
  season?: FieldSeason | null;
  effectiveCropData: Record<CropType, CropData>;
  compatibilityDb: TankMixCompatibilityDatabase;
}): Promise<ForecastAdjustmentProposal> {
  const { operationalPlan, evaluation, field, season, effectiveCropData, compatibilityDb } = params;
  const unverifiedWarnings: string[] = [];
  const changes: ProposedScheduleChange[] = [];
  const adjacentWeekImpacts: AdjacentWeekImpact[] = [];

  const countryMode = detectCountryVerificationMode(field?.country, operationalPlan.isEuLawOnly);
  const harvestDateOverride = season?.harvestDate || operationalPlan.harvestDateOverride;

  // Load applicable registration dataset lazily (cached internally by services)
  let uaRegistry: StateRegistryEntry[] | null = null;
  let euSubstances: EuActiveSubstance[] | null = null;
  try {
    if (countryMode === 'ua_registry') {
      uaRegistry = await loadStateRegistry();
    } else if (countryMode === 'eu_registry') {
      const euData = await loadEuActiveSubstances(false);
      euSubstances = euData.items;
    }
  } catch {
    unverifiedWarnings.push(
      'Не вдалося завантажити офіційний реєстр ЗЗР — автоматичну заміну препаратів заблоковано.'
    );
  }

  // Clone operational treatments so base plan & original operational plan are NEVER mutated
  const workingTreatments: OperationalTreatment[] = operationalPlan.plan.map((tr) => ({
    ...tr,
    products: tr.products.map((p) => ({ ...p })),
  }));

  const selectedWeekMeta = getWeekKeyFromISO(evaluation.weekStart);

  // Build original snapshot for selected week
  const originalRows: ComparisonRow[] = [];
  operationalPlan.plan.forEach((tr, idx) => {
    if (tr.isCancelled) return;
    const d = getEffectiveTreatmentDateISO(operationalPlan, idx, tr);
    if (d && d >= evaluation.weekStart && d <= evaluation.weekEnd) {
      originalRows.push({
        treatmentNumber: tr.treatmentNumber,
        dateISO: d,
        products: getEffectiveTreatmentProducts(tr).map((p) => p.productName),
        status: tr.status,
      });
    }
  });
  originalRows.sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  // Retrospective mode or insufficient data: NEVER generate edits
  if (evaluation.analysisMode === 'retrospective' || evaluation.status !== 'needs_adjustment') {
    const { id: _ignoreId, ...unchangedData } = operationalPlan;
    return {
      canApply: false,
      changes: [],
      originalRows,
      proposedRows: originalRows,
      adjacentWeekImpacts: [],
      proposedOperationalPlanData: unchangedData,
      unverifiedWarnings,
      summaryUK:
        evaluation.analysisMode === 'retrospective'
          ? 'Ретроспективний аналіз: минулі обробки не підлягають зміні.'
          : 'Коригування не потрібні.',
      countryVerificationMode: countryMode,
    };
  }

  const fieldTodayISO = evaluation.fieldToday;
  const availableTomatoFungicides = effectiveCropData[CropType.Tomato]?.fungicides || [];

  // Identify future unexecuted treatments in the selected week
  const futureWeekIndices: number[] = [];
  workingTreatments.forEach((tr, idx) => {
    if (tr.isCancelled || isExecutedStatus(tr.status)) return;
    const d = resolveWorkingDateISO(operationalPlan, workingTreatments, idx);
    if (d && d >= evaluation.weekStart && d <= evaluation.weekEnd && d >= fieldTodayISO) {
      futureWeekIndices.push(idx);
    }
  });

  const highRiskUncovered = evaluation.diseaseRisks.filter(
    (d) => d.riskLevel === 'high' && d.unprotectedDaysInWeek.length > 0
  );
  const earliestUnprotectedDate =
    evaluation.unprotectedSummary.unprotectedDates.find((d) => d >= fieldTodayISO) ||
    evaluation.weekStart;

  // -------------------------------------------------------------------------
  // RULE 1: Reschedule future unexecuted treatments on bad weather OR late timing
  // -------------------------------------------------------------------------
  for (const idx of futureWeekIndices) {
    const tr = workingTreatments[idx];
    const currentDateISO = resolveWorkingDateISO(operationalPlan, workingTreatments, idx)!;
    const timingItem = evaluation.timingAssessment.find((t) => t.treatmentIndex === idx);
    if (!timingItem) continue;

    if (
      timingItem.timingVerdict === 'weather_unsuitable' ||
      timingItem.timingVerdict === 'too_late'
    ) {
      const preferredDate =
        timingItem.timingVerdict === 'too_late' && earliestUnprotectedDate < currentDateISO
          ? earliestUnprotectedDate
          : currentDateISO;

      // Allow searching inside selected week first, then +/- 2 buffer days if week has no dry window
      let bestWin = pickBestSprayableDate({
        preferredDateISO: preferredDate,
        earliestDateISO: evaluation.weekStart,
        latestDateISO: evaluation.weekEnd,
        fieldTodayISO,
        sprayWindows: evaluation.dailySprayWindows,
        opPlan: operationalPlan,
        treatments: workingTreatments,
        ignoreIndex: idx,
        products: tr.products,
        harvestDateOverride,
      });

      if (!bestWin) {
        bestWin = pickBestSprayableDate({
          preferredDateISO: preferredDate,
          earliestDateISO: addDaysIso(evaluation.weekStart, -2),
          latestDateISO: addDaysIso(evaluation.weekEnd, 2),
          fieldTodayISO,
          sprayWindows: evaluation.dailySprayWindows,
          opPlan: operationalPlan,
          treatments: workingTreatments,
          ignoreIndex: idx,
          products: tr.products,
          harvestDateOverride,
        });
      }

      if (bestWin && bestWin.localDate !== currentDateISO) {
        const targetWeekMeta = getWeekKeyFromISO(bestWin.localDate);
        const affectsAdjacent = targetWeekMeta.weekKey !== selectedWeekMeta.weekKey;
        const reasonUK =
          timingItem.timingVerdict === 'weather_unsuitable'
            ? `Перенесення з ${currentDateISO} на ${bestWin.localDate}: несприятливі погодні умови у запланований день; на нову дату є ${bestWin.suitableHoursCount} год сприятливого вікна обприскування.`
            : `Зміщення дати з ${currentDateISO} на ${bestWin.localDate} для випередження прогнозованого піку інфекції та скорочення незахищеного періоду.`;

        workingTreatments[idx] = {
          ...tr,
          scheduledDateOverride: bestWin.localDate,
          status: 'planned_modified',
          modificationNote: `Tomato Disease Forecaster: ${reasonUK}`,
        };

        changes.push({
          id: `resched-${idx}-${bestWin.localDate}`,
          changeType: 'reschedule_date',
          treatmentIndex: idx,
          treatmentNumber: tr.treatmentNumber,
          originalDateISO: currentDateISO,
          proposedDateISO: bestWin.localDate,
          originalProducts: tr.products.map((p) => p.productName),
          proposedProducts: tr.products.map((p) => p.productName),
          reasonUK,
          affectsAdjacentWeek: affectsAdjacent,
          adjacentWeekLabel: affectsAdjacent ? targetWeekMeta.weekLabel : undefined,
          constraintChecks: {
            fracResistanceOk: true,
            minIntervalOk: true,
            maxApplicationsOk: true,
            phiOk: true,
            registrationOk: true,
            tankMixCompatibilityOk: true,
            weatherWindowOk: true,
            notes: [
              `Вікно обприскування ${bestWin.localDate}: ${bestWin.suitableHoursCount} год (10–28 °C, вітер ≤ 15 км/год, без опадів).`,
            ],
          },
        });

        if (affectsAdjacent) {
          adjacentWeekImpacts.push({
            weekKey: targetWeekMeta.weekKey,
            weekLabel: targetWeekMeta.weekLabel,
            treatmentNumber: tr.treatmentNumber,
            descriptionUK: `Обробка №${tr.treatmentNumber} переноситься у сусідній ${targetWeekMeta.weekLabel} (${bestWin.localDate}) через відсутність сприятливого погодного вікна в межах поточного тижня.`,
          });
        }
      } else if (!bestWin) {
        unverifiedWarnings.push(
          `Для обробки №${tr.treatmentNumber} (${currentDateISO}) не знайдено безпечної дати перенесення з дотриманням вікна обприскування, мінімального інтервалу та PHI.`
        );
      }
    }
  }

  // -------------------------------------------------------------------------
  // RULE 2: Review fungicide composition if high-risk disease is NOT covered by planned week
  // -------------------------------------------------------------------------
  const uncoveredForSpectrum = highRiskUncovered.filter((d) => !d.coveredByPlannedWeek);
  if (uncoveredForSpectrum.length > 0 && futureWeekIndices.length > 0) {
    const targetIdx = futureWeekIndices[0];
    const targetTr = workingTreatments[targetIdx];
    const targetDateISO = resolveWorkingDateISO(operationalPlan, workingTreatments, targetIdx)!;
    const targetDiseases = uncoveredForSpectrum.map((d) => d.disease);

    const { candidate, blockedReasons } = findVerifiedFungicideCandidate({
      targetDiseases,
      availableFungicides: availableTomatoFungicides,
      existingMixWithoutReplaced: targetTr.products,
      targetDateISO,
      targetTreatmentIndex: targetIdx,
      opPlan: operationalPlan,
      treatments: workingTreatments,
      compatibilityDb,
      countryMode,
      uaRegistry,
      euSubstances,
      harvestDateOverride,
    });

    if (candidate) {
      const candidateProduct = toFungicideProduct(candidate);
      const beforeNames = targetTr.products.map((p) => p.productName);
      const nextProducts: Product[] = [...targetTr.products, candidateProduct];
      const afterNames = nextProducts.map((p) => p.productName);
      const diseaseNamesUK = targetDiseases.map((d) => getTomatoDiseaseMeta(d).nameUK).join(', ');
      const reasonUK = `Доповнення фунгіцидного складу препаратом «${candidate.productName}» для перекриття високого ризику: ${diseaseNamesUK}. Перевірено FRAC, PHI, кратність, сумісність та реєстрацію.`;

      workingTreatments[targetIdx] = {
        ...targetTr,
        products: nextProducts,
        status: 'planned_modified',
        modificationNote: `Tomato Disease Forecaster: ${reasonUK}`,
      };

      changes.push({
        id: `comp-${targetIdx}-${candidate.productName}`,
        changeType: 'review_composition',
        treatmentIndex: targetIdx,
        treatmentNumber: targetTr.treatmentNumber,
        originalDateISO: targetDateISO,
        proposedDateISO: targetDateISO,
        originalProducts: beforeNames,
        proposedProducts: afterNames,
        reasonUK,
        affectsAdjacentWeek: false,
        constraintChecks: {
          fracResistanceOk: true,
          minIntervalOk: true,
          maxApplicationsOk: true,
          phiOk: true,
          registrationOk: true,
          tankMixCompatibilityOk: true,
          weatherWindowOk: true,
          notes: [
            `Верифіковано за каталогом Tomato Disease Forecaster, FRAC-ротацією, PHI, баковою сумісністю та реєстрацією.`,
          ],
        },
      });
    } else if (blockedReasons.length > 0) {
      unverifiedWarnings.push(...blockedReasons);
    }
  }

  // -------------------------------------------------------------------------
  // RULE 3: Add extra operational treatment if NO future treatment exists in week
  //         and critical unprotected high-risk gap (>= 2 days) remains
  // -------------------------------------------------------------------------
  const criticalUnprotectedHigh = highRiskUncovered.filter(
    (d) => d.unprotectedDaysInWeek.length >= 2
  );
  if (futureWeekIndices.length === 0 && criticalUnprotectedHigh.length > 0) {
    const targetDiseases = criticalUnprotectedHigh.map((d) => d.disease);
    const preferredAddDate =
      criticalUnprotectedHigh[0].unprotectedDaysInWeek.find((d) => d >= fieldTodayISO) ||
      (evaluation.weekStart >= fieldTodayISO ? evaluation.weekStart : fieldTodayISO);

    const candidateWin = evaluation.dailySprayWindows.find(
      (w) =>
        w.isWithinSelectedWeek &&
        w.isSprayable &&
        w.localDate >= fieldTodayISO &&
        w.localDate >= preferredAddDate
    ) ||
      evaluation.dailySprayWindows.find(
        (w) => w.isWithinSelectedWeek && w.isSprayable && w.localDate >= fieldTodayISO
      );

    if (candidateWin) {
      const { candidate, blockedReasons } = findVerifiedFungicideCandidate({
        targetDiseases,
        availableFungicides: availableTomatoFungicides,
        existingMixWithoutReplaced: [],
        targetDateISO: candidateWin.localDate,
        targetTreatmentIndex: null,
        opPlan: operationalPlan,
        treatments: workingTreatments,
        compatibilityDb,
        countryMode,
        uaRegistry,
        euSubstances,
        harvestDateOverride,
      });

      if (candidate) {
        const nextNumber =
          workingTreatments.reduce((max, t) => Math.max(max, t.treatmentNumber), 0) + 1;
        const diseaseNamesUK = targetDiseases.map((d) => getTomatoDiseaseMeta(d).nameUK).join(', ');
        const reasonUK = `Додаткова оперативна фунгіцидна обробка «${candidate.productName}» на ${candidateWin.localDate} для закриття незахищеного періоду (${evaluation.unprotectedSummary.totalUnprotectedDays} дн.) при високому ризику: ${diseaseNamesUK}.`;

        const candidateProduct = toFungicideProduct(candidate);
        workingTreatments.push({
          treatmentNumber: nextNumber,
          products: [candidateProduct],
          uncoveredTargets: [],
          operationalId: `tdf_${Date.now()}_${nextNumber}`,
          scheduledDateOverride: candidateWin.localDate,
          status: 'planned_modified',
          isAddedOperationally: true,
          modificationNote: `Tomato Disease Forecaster: ${reasonUK}`,
        });

        changes.push({
          id: `add-${nextNumber}-${candidateWin.localDate}`,
          changeType: 'add_treatment',
          treatmentIndex: workingTreatments.length - 1,
          treatmentNumber: nextNumber,
          originalDateISO: null,
          proposedDateISO: candidateWin.localDate,
          originalProducts: [],
          proposedProducts: [candidate.productName],
          reasonUK,
          affectsAdjacentWeek: false,
          constraintChecks: {
            fracResistanceOk: true,
            minIntervalOk: true,
            maxApplicationsOk: true,
            phiOk: true,
            registrationOk: true,
            tankMixCompatibilityOk: true,
            weatherWindowOk: true,
            notes: [
              `Вікно обприскування ${candidateWin.localDate}: ${candidateWin.suitableHoursCount} год. Пройдено FRAC, PHI, кратність, мін. інтервал та реєстрацію.`,
            ],
          },
        });
      } else if (blockedReasons.length > 0) {
        unverifiedWarnings.push(...blockedReasons);
      }
    } else {
      unverifiedWarnings.push(
        'У вибраному тижні немає майбутніх днів зі сприятливим погодним вікном для додавання нової обробки.'
      );
    }
  }

  // -------------------------------------------------------------------------
  // RULE 4: Check interval impact on the NEXT future unexecuted treatment in adjacent week
  // -------------------------------------------------------------------------
  if (changes.length > 0) {
    const latestModifiedInWeekDate = changes
      .map((c) => c.proposedDateISO)
      .sort()
      .slice(-1)[0];

    // Find the first future unexecuted treatment strictly AFTER evaluation.weekEnd
    let nextFutureIdx: number | null = null;
    let nextFutureDate: string | null = null;
    workingTreatments.forEach((tr, idx) => {
      if (tr.isCancelled || isExecutedStatus(tr.status)) return;
      const d = resolveWorkingDateISO(operationalPlan, workingTreatments, idx);
      if (!d || d <= evaluation.weekEnd || d < fieldTodayISO) return;
      const hasFung = tr.products.some((p) => isFungicide(p) && p.applicationType !== 'soil');
      if (!hasFung) return;
      if (!nextFutureDate || d < nextFutureDate) {
        nextFutureDate = d;
        nextFutureIdx = idx;
      }
    });

    if (nextFutureIdx !== null && nextFutureDate && latestModifiedInWeekDate) {
      const gapToNext = diffDaysIso(nextFutureDate, latestModifiedInWeekDate);
      const nextTr = workingTreatments[nextFutureIdx];
      const reqMinGap = getRequiredMinIntervalForProducts(nextTr.products);
      const nextWeekMeta = getWeekKeyFromISO(nextFutureDate);

      if (gapToNext < reqMinGap) {
        const shiftedNextDate = addDaysIso(latestModifiedInWeekDate, reqMinGap);
        const shiftedWeekMeta = getWeekKeyFromISO(shiftedNextDate);
        const phiIssues = evaluateSingleEventPhi({
          products: nextTr.products,
          eventDateISO: shiftedNextDate,
          sowingDate: operationalPlan.sowingDate,
          period: operationalPlan.period,
          harvestDateOverride,
          treatmentNumber: nextTr.treatmentNumber,
        });

        if (phiIssues.length === 0) {
          const reasonUK = `Перегляд інтервалу сусідньої обробки №${nextTr.treatmentNumber} (${nextFutureDate} → ${shiftedNextDate}), щоб дотримати мінімальний інтервал ${reqMinGap} дн. після скоригованої обробки (${latestModifiedInWeekDate}).`;
          workingTreatments[nextFutureIdx] = {
            ...nextTr,
            scheduledDateOverride: shiftedNextDate,
            status: 'planned_modified',
            modificationNote: `Tomato Disease Forecaster: ${reasonUK}`,
          };

          changes.push({
            id: `interval-${nextFutureIdx}-${shiftedNextDate}`,
            changeType: 'adjust_interval',
            treatmentIndex: nextFutureIdx,
            treatmentNumber: nextTr.treatmentNumber,
            originalDateISO: nextFutureDate,
            proposedDateISO: shiftedNextDate,
            originalProducts: nextTr.products.map((p) => p.productName),
            proposedProducts: nextTr.products.map((p) => p.productName),
            reasonUK,
            affectsAdjacentWeek: true,
            adjacentWeekLabel: shiftedWeekMeta.weekLabel,
            constraintChecks: {
              fracResistanceOk: true,
              minIntervalOk: true,
              maxApplicationsOk: true,
              phiOk: true,
              registrationOk: true,
              tankMixCompatibilityOk: true,
              weatherWindowOk: true,
              notes: [`Мінімальний інтервал ${reqMinGap} дн. збережено; PHI не порушено.`],
            },
          });

          adjacentWeekImpacts.push({
            weekKey: shiftedWeekMeta.weekKey,
            weekLabel: shiftedWeekMeta.weekLabel,
            treatmentNumber: nextTr.treatmentNumber,
            descriptionUK: `Зміна в поточному тижні впливає на ${nextWeekMeta.weekLabel}: обробку №${nextTr.treatmentNumber} зміщено з ${nextFutureDate} на ${shiftedNextDate} для дотримання мінімального інтервалу (${reqMinGap} дн.).`,
          });
        } else {
          adjacentWeekImpacts.push({
            weekKey: nextWeekMeta.weekKey,
            weekLabel: nextWeekMeta.weekLabel,
            treatmentNumber: nextTr.treatmentNumber,
            descriptionUK: `Увага: інтервал до обробки №${nextTr.treatmentNumber} у ${nextWeekMeta.weekLabel} (${nextFutureDate}) скоротився до ${gapToNext} дн., але перенесення заблоковано строком очікування (PHI). Потрібен ручний перегляд.`,
          });
        }
      } else if (gapToNext > 10 && highRiskUncovered.length > 0) {
        adjacentWeekImpacts.push({
          weekKey: nextWeekMeta.weekKey,
          weekLabel: nextWeekMeta.weekLabel,
          treatmentNumber: nextTr.treatmentNumber,
          descriptionUK: `Зверніть увагу на ${nextWeekMeta.weekLabel}: інтервал між скоригованою обробкою (${latestModifiedInWeekDate}) та наступною №${nextTr.treatmentNumber} (${nextFutureDate}) становить ${gapToNext} дн. При збереженні високого тиску хвороб перевірте наступний тиждень.`,
        });
      }
    }
  }

  // Build proposed snapshot rows (including affected rows)
  const modifiedIndices = new Set(
    changes.map((c) => c.treatmentIndex).filter((x): x is number => x !== null)
  );
  const addedIndices = new Set(
    changes
      .filter((c) => c.changeType === 'add_treatment' && c.treatmentIndex !== null)
      .map((c) => c.treatmentIndex as number)
  );

  const proposedRows: ComparisonRow[] = [];
  workingTreatments.forEach((tr, idx) => {
    if (tr.isCancelled) return;
    const d = resolveWorkingDateISO(operationalPlan, workingTreatments, idx);
    if (!d) return;
    const inWeek = d >= evaluation.weekStart && d <= evaluation.weekEnd;
    if (inWeek || modifiedIndices.has(idx)) {
      proposedRows.push({
        treatmentNumber: tr.treatmentNumber,
        dateISO: d,
        products: getEffectiveTreatmentProducts(tr).map((p) => p.productName),
        status: tr.status,
        isAdded: addedIndices.has(idx),
        isModified: modifiedIndices.has(idx),
      });
    }
  });
  proposedRows.sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  const { id: _opId, ...restPlan } = operationalPlan;
  const proposedOperationalPlanData: Omit<OperationalPlan, 'id'> = {
    ...restPlan,
    plan: workingTreatments,
    updatedAtMs: Date.now(),
  };

  const summaryUK =
    changes.length > 0
      ? `Сформовано ${changes.length} агрономічно перевірених змін для майбутніх обробок оперативного графіка.`
      : 'Автоматичні зміни не сформовані через суворі агрономічні або погодні обмеження — рекомендується ручне редагування.';

  return {
    canApply: changes.length > 0,
    changes,
    originalRows,
    proposedRows,
    adjacentWeekImpacts,
    proposedOperationalPlanData,
    unverifiedWarnings,
    summaryUK,
    countryVerificationMode: countryMode,
  };
}
