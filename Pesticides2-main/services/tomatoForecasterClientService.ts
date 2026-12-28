import {
  CropType,
  FieldPassport,
  FieldSeason,
  Fungicide,
  OperationalPlan,
  OperationalTreatment,
  Product,
} from '../types';
import { TomatoDiseaseKey } from '../data/tomatoForecasterCatalog';
import {
  getEffectiveTreatmentDateISO,
  getEffectiveTreatmentProducts,
} from './operationalRulesService';
import { getEffectiveFungicideRotDetails } from '../data/fungicideRotDetails';

export type ForecasterAnalysisMode = 'forecast' | 'retrospective';

export type ForecasterEvaluationStatus =
  | 'matches_forecast'
  | 'needs_adjustment'
  | 'insufficient_data';

export type DiseaseRiskLevel = 'low' | 'moderate' | 'high' | 'unknown';

export interface ForecasterTreatmentProductPayload {
  productName: string;
  activeIngredient?: string;
  activeIngredientEN?: string;
  category?: number;
  applicationType?: 'foliar' | 'soil';
  controls?: {
    phytophthora?: boolean;
    bacteriosis?: boolean;
    rots?: boolean;
    rootRots?: boolean;
  };
  rotDetails?: {
    alternaria?: boolean;
    septoria?: boolean;
    anthracnose?: boolean;
    grayMold?: boolean;
    cladosporium?: boolean;
    powderyMildew?: boolean;
  };
}

export interface ForecasterTreatmentPayload {
  treatmentIndex: number;
  treatmentNumber: number;
  dateISO: string;
  status: 'planned' | 'planned_modified' | 'executed' | 'executed_modified';
  isCancelled?: boolean;
  products: ForecasterTreatmentProductPayload[];
}

export interface TomatoForecasterEvaluatePayload {
  farmId?: string;
  fieldId?: string;
  seasonId?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  cultivationType: 'open_field' | 'greenhouse';
  cropStage?: string;
  plantingDate?: string;
  weekStart: string;
  weekEnd: string;
  plannedTreatments: ForecasterTreatmentPayload[];
  treatmentHistory: ForecasterTreatmentPayload[];
  tomcastStrategy?: 'intensive' | 'standard' | 'less_intensive';
  confirmedLateBlightNearby?: boolean;
  overheadIrrigation?: boolean;
}

export interface DiseaseRiskEvaluation {
  disease: TomatoDiseaseKey;
  nameUK: string;
  nameEN: string;
  modelName: string;
  scientificTier: 'validated_model' | 'adapted_model' | 'heuristic_model';
  riskLevel: DiseaseRiskLevel;
  riskIndex: number | null;
  peakDates: string[];
  metricLabelUK: string;
  metricValue: string;
  thresholdLabelUK: string;
  residualStatus:
    | 'active'
    | 'approaching_end'
    | 'expired'
    | 'unknown_duration'
    | 'no_application';
  residualRemainingDaysAtWeekStart: number | null;
  lastCoveringApplicationDate: string | null;
  lastCoveringProductName: string | null;
  rainfastnessCompromised: boolean;
  postSprayRainMm: number | null;
  coveredByPlannedWeek: boolean;
  unprotectedDaysInWeek: string[];
  unprotectedHoursInWeek: number;
  warnings: string[];
}

export interface DailySprayWindowSummary {
  localDate: string;
  isWithinSelectedWeek: boolean;
  suitableHours: string[];
  suitableHoursCount: number;
  isSprayable: boolean;
  precipitationMm: number | null;
  maxWindKmh: number | null;
  minTempC: number | null;
  maxTempC: number | null;
  limitingReasonsUK: string[];
}

export interface TimingAssessmentItem {
  treatmentIndex: number;
  treatmentNumber: number;
  dateISO: string;
  status: ForecasterTreatmentPayload['status'];
  isSprayableWeather: boolean;
  suitableHoursCount: number;
  timingVerdict: 'optimal' | 'too_late' | 'weather_unsuitable' | 'no_fungicides';
  noteUK: string;
}

export interface SpectrumAssessmentItem {
  disease: TomatoDiseaseKey;
  nameUK: string;
  riskLevel: DiseaseRiskLevel;
  coveredByResidual: boolean;
  coveredByPlanned: boolean;
  coveringProducts: string[];
  gapNoteUK: string | null;
}

export interface TomatoForecasterEvaluationResult {
  status: ForecasterEvaluationStatus;
  statusLabelUK: string;
  analysisMode: ForecasterAnalysisMode;
  modelSource: 'Tomato Disease Forecaster (Harvest Consulting)';
  sharedCoreCommit?: string;
  evaluatedAt: string;
  fieldToday: string;
  timezone: string;
  weekStart: string;
  weekEnd: string;
  lookbackStart: string;
  forecastHorizonLimitDate: string;
  dataCompletenessPercent: number;
  weatherSummary: {
    weekMinTempC: number | null;
    weekMaxTempC: number | null;
    weekPrecipMm: number | null;
    weekWetHours: number;
    weekMaxWindKmh: number | null;
    greenhouseOutdoorLimitation: boolean;
  };
  diseaseRisks: DiseaseRiskEvaluation[];
  timingAssessment: TimingAssessmentItem[];
  spectrumAssessment: SpectrumAssessmentItem[];
  unprotectedSummary: {
    totalUnprotectedDays: number;
    totalUnprotectedHours: number;
    affectedDiseases: TomatoDiseaseKey[];
    unprotectedDates: string[];
  };
  dailySprayWindows: DailySprayWindowSummary[];
  reasons: string[];
  warnings: string[];
  modelMetrics: {
    blitecastCumulativeSV: number;
    blitecastLast7DaysSV: number;
    blitecastHyreDays: number;
    blitecastFirstSignalReached: boolean;
    tomcastAccumulatedDSV: number;
    tomcastThreshold: number;
    bacterialSpotCycleSE: number;
    bacterialSpotThreshold: number;
  };
  fromCache?: boolean;
  inputFingerprint?: string;
}

const MEMORY_CACHE = new Map<string, TomatoForecasterEvaluationResult>();
const SESSION_CACHE_PREFIX = 'tdf_eval_cache_v1_';

function isFungicideProduct(
  product: Product
): product is Fungicide & { type: 'fungicide' } {
  return product.type === 'fungicide';
}

function toProductPayload(product: Product): ForecasterTreatmentProductPayload {
  if (isFungicideProduct(product)) {
    const rd = getEffectiveFungicideRotDetails(product.productName, product.rotDetails);
    return {
      productName: product.productName,
      activeIngredient: product.activeIngredient,
      activeIngredientEN: product.activeIngredientEN,
      category: product.category,
      applicationType: product.applicationType,
      controls: {
        phytophthora: Boolean(product.controls?.phytophthora),
        bacteriosis: Boolean(product.controls?.bacteriosis),
        rots: Boolean(product.controls?.rots),
        rootRots: Boolean(product.controls?.rootRots),
      },
      rotDetails: rd
        ? {
            alternaria: Boolean(rd.alternaria),
            septoria: Boolean(rd.septoria),
            anthracnose: Boolean(rd.anthracnose),
            grayMold: Boolean(rd.grayMold),
            cladosporium: Boolean(rd.cladosporium),
            powderyMildew: Boolean(rd.powderyMildew),
          }
        : undefined,
    };
  }
  return {
    productName: product.productName,
    activeIngredient: product.activeIngredient,
    activeIngredientEN: product.activeIngredientEN,
  };
}

function toTreatmentPayload(
  opPlan: OperationalPlan,
  treatment: OperationalTreatment,
  treatmentIndex: number
): ForecasterTreatmentPayload | null {
  const dateISO = getEffectiveTreatmentDateISO(opPlan, treatmentIndex, treatment);
  if (!dateISO) return null;
  const products = getEffectiveTreatmentProducts(treatment).map(toProductPayload);
  return {
    treatmentIndex,
    treatmentNumber: treatment.treatmentNumber,
    dateISO,
    status: treatment.status,
    isCancelled: Boolean(treatment.isCancelled),
    products,
  };
}

export function formatLocalDateToISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildTomatoForecasterPayload(params: {
  farmId?: string;
  operationalPlan: OperationalPlan;
  field?: FieldPassport | null;
  season?: FieldSeason | null;
  weekStartISO: string;
  weekEndISO: string;
  tomcastStrategy?: 'intensive' | 'standard' | 'less_intensive';
  confirmedLateBlightNearby?: boolean;
}): {
  payload: TomatoForecasterEvaluatePayload | null;
  missingReasons: string[];
} {
  const { farmId, operationalPlan, field, season, weekStartISO, weekEndISO } = params;
  const missingReasons: string[] = [];

  if (operationalPlan.cropType !== CropType.Tomato) {
    missingReasons.push(
      'Прогнозна модель Tomato Disease Forecaster призначена лише для культури «Томат».'
    );
  }

  if (!field) {
    missingReasons.push(
      'Оперативний план не прив’язаний до паспорта поля. Прив’яжіть поле у вкладці «Поля» або «Оперативні системи», щоб передати координати та тип вирощування.'
    );
  } else if (
    typeof field.latitude !== 'number' ||
    typeof field.longitude !== 'number' ||
    !Number.isFinite(field.latitude) ||
    !Number.isFinite(field.longitude)
  ) {
    missingReasons.push(
      `У паспорті поля «${field.fieldName}» не вказано коректні координати (широта/довгота).`
    );
  }

  if (missingReasons.length > 0 || !field) {
    return { payload: null, missingReasons };
  }

  // Gather ALL non-cancelled treatments across the full season (NOT limited to selected week!)
  const allTreatments: ForecasterTreatmentPayload[] = [];
  operationalPlan.plan.forEach((tr, idx) => {
    if (tr.isCancelled) return;
    const mapped = toTreatmentPayload(operationalPlan, tr, idx);
    if (mapped) allTreatments.push(mapped);
  });
  allTreatments.sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  const plannedTreatments = allTreatments.filter(
    (tr) => tr.dateISO >= weekStartISO && tr.dateISO <= weekEndISO
  );

  const overheadIrrigation =
    typeof field.irrigationType === 'string' &&
    /(дощуван|мікродощуван|спринкл|sprinkler|overhead|aspersi|aspersã)/i.test(field.irrigationType);

  return {
    payload: {
      farmId: farmId || field.farmId,
      fieldId: field.id,
      seasonId: season?.seasonId || operationalPlan.seasonId,
      latitude: field.latitude,
      longitude: field.longitude,
      timezone: field.timezone || 'Europe/Kyiv',
      cultivationType: field.cultivationType === 'greenhouse' ? 'greenhouse' : 'open_field',
      cropStage: season?.cropStage || undefined,
      plantingDate: season?.plantingDate || operationalPlan.sowingDate || undefined,
      weekStart: weekStartISO,
      weekEnd: weekEndISO,
      plannedTreatments,
      treatmentHistory: allTreatments,
      tomcastStrategy: params.tomcastStrategy || 'intensive',
      confirmedLateBlightNearby: Boolean(params.confirmedLateBlightNearby),
      overheadIrrigation,
    },
    missingReasons: [],
  };
}

function hashStringDeterministic(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function computeForecasterInputFingerprint(
  payload: TomatoForecasterEvaluatePayload
): string {
  // Include 3-hour weather bucket so weather updates refresh automatically after 3h,
  // while identical inputs within the window reuse cached results immediately.
  const weatherBucket = Math.floor(Date.now() / (3 * 60 * 60 * 1000));
  const canonical = JSON.stringify({
    b: weatherBucket,
    farmId: payload.farmId || '',
    fieldId: payload.fieldId || '',
    seasonId: payload.seasonId || '',
    lat: Number(payload.latitude.toFixed(4)),
    lon: Number(payload.longitude.toFixed(4)),
    tz: payload.timezone,
    cult: payload.cultivationType,
    stage: payload.cropStage || '',
    plant: payload.plantingDate || '',
    ws: payload.weekStart,
    we: payload.weekEnd,
    strat: payload.tomcastStrategy || 'intensive',
    nearby: Boolean(payload.confirmedLateBlightNearby),
    ovh: Boolean(payload.overheadIrrigation),
    planned: payload.plannedTreatments.map((t) => ({
      i: t.treatmentIndex,
      n: t.treatmentNumber,
      d: t.dateISO,
      s: t.status,
      p: t.products.map((x) => x.productName),
    })),
    hist: payload.treatmentHistory.map((t) => ({
      i: t.treatmentIndex,
      d: t.dateISO,
      s: t.status,
      p: t.products.map((x) => x.productName),
    })),
  });
  return hashStringDeterministic(canonical);
}

export function getCachedForecasterResult(
  fingerprint: string
): TomatoForecasterEvaluationResult | null {
  const mem = MEMORY_CACHE.get(fingerprint);
  if (mem) return { ...mem, fromCache: true, inputFingerprint: fingerprint };

  try {
    const raw = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${fingerprint}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TomatoForecasterEvaluationResult;
    if (parsed && parsed.status && parsed.weekStart) {
      MEMORY_CACHE.set(fingerprint, parsed);
      return { ...parsed, fromCache: true, inputFingerprint: fingerprint };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function storeCachedForecasterResult(
  fingerprint: string,
  result: TomatoForecasterEvaluationResult
): void {
  const toSave: TomatoForecasterEvaluationResult = {
    ...result,
    fromCache: false,
    inputFingerprint: fingerprint,
  };
  MEMORY_CACHE.set(fingerprint, toSave);
  try {
    sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${fingerprint}`, JSON.stringify(toSave));
  } catch {
    // Ignore storage quota issues
  }
}

export async function runTomatoForecasterEvaluation(
  payload: TomatoForecasterEvaluatePayload,
  options?: { forceRefresh?: boolean }
): Promise<TomatoForecasterEvaluationResult> {
  const fingerprint = computeForecasterInputFingerprint(payload);
  if (!options?.forceRefresh) {
    const cached = getCachedForecasterResult(fingerprint);
    if (cached) return cached;
  }

  const res = await fetch('/api/forecaster/tomato/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as TomatoForecasterEvaluationResult & { error?: string };
  if (!res.ok) {
    throw new Error(
      data?.error || `Помилка сервісу Tomato Disease Forecaster (HTTP ${res.status}).`
    );
  }

  storeCachedForecasterResult(fingerprint, data);
  return { ...data, fromCache: false, inputFingerprint: fingerprint };
}

export function createClientInsufficientEvaluation(params: {
  weekStart: string;
  weekEnd: string;
  timezone?: string;
  reasons: string[];
}): TomatoForecasterEvaluationResult {
  const nowIso = new Date().toISOString();
  return {
    status: 'insufficient_data',
    statusLabelUK: 'Недостатньо даних для оцінювання.',
    analysisMode: 'forecast',
    modelSource: 'Tomato Disease Forecaster (Harvest Consulting)',
    evaluatedAt: nowIso,
    fieldToday: nowIso.slice(0, 10),
    timezone: params.timezone || 'Europe/Kyiv',
    weekStart: params.weekStart,
    weekEnd: params.weekEnd,
    lookbackStart: params.weekStart,
    forecastHorizonLimitDate: nowIso.slice(0, 10),
    dataCompletenessPercent: 0,
    weatherSummary: {
      weekMinTempC: null,
      weekMaxTempC: null,
      weekPrecipMm: null,
      weekWetHours: 0,
      weekMaxWindKmh: null,
      greenhouseOutdoorLimitation: false,
    },
    diseaseRisks: [],
    timingAssessment: [],
    spectrumAssessment: [],
    unprotectedSummary: {
      totalUnprotectedDays: 0,
      totalUnprotectedHours: 0,
      affectedDiseases: [],
      unprotectedDates: [],
    },
    dailySprayWindows: [],
    reasons: params.reasons,
    warnings: [],
    modelMetrics: {
      blitecastCumulativeSV: 0,
      blitecastLast7DaysSV: 0,
      blitecastHyreDays: 0,
      blitecastFirstSignalReached: false,
      tomcastAccumulatedDSV: 0,
      tomcastThreshold: 15,
      bacterialSpotCycleSE: 0,
      bacterialSpotThreshold: 0.15,
    },
  };
}
