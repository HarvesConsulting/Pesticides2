import {
  TOMATO_FORECASTER_DISEASES,
  TomatoDiseaseKey,
  getTomatoDiseaseMeta,
} from '../Pesticides2-main/data/tomatoForecasterCatalog.ts';
import {
  ALL_TOMATO_FORECASTER_DISEASES,
  MAX_SHARED_FORECAST_HORIZON_DAYS,
  SHARED_CORE_UPSTREAM_COMMIT,
  addCalendarDays,
  compareDateStrings,
  diffCalendarDays,
  getSuitableSprayHoursForIsoDate,
  getTodayInTimezone,
  inferMobilityFromCropProtectionProduct,
  isValidDateString,
  isValidTimeZone,
  lookupHarvestFungicideCatalog,
  mapCropProtectionSpectrumToDiseases,
  mapCropStageTextToGrowthStage,
  runSharedTomatoDiseaseCore,
  type CombinedWeatherResult,
  type FungicideApplicationEntry,
  type HourlyData,
  type SharedTomatoCoreResult,
} from '../shared/tomato-forecaster-core/index.ts';

const ALLOWED_WEATHER_HOSTS = new Set(['archive-api.open-meteo.com', 'api.open-meteo.com']);

export type ForecasterAnalysisMode = 'forecast' | 'retrospective';

export type ForecasterEvaluationStatus =
  | 'matches_forecast'
  | 'needs_adjustment'
  | 'insufficient_data';

export type DiseaseRiskLevel = 'low' | 'moderate' | 'high' | 'unknown';

export interface ForecasterTreatmentProductInput {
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

export interface ForecasterTreatmentInput {
  treatmentIndex: number;
  treatmentNumber: number;
  dateISO: string;
  status: 'planned' | 'planned_modified' | 'executed' | 'executed_modified';
  isCancelled?: boolean;
  products: ForecasterTreatmentProductInput[];
}

export interface TomatoForecasterEvaluateRequest {
  farmId?: string;
  fieldId?: string;
  seasonId?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  cultivationType?: 'open_field' | 'greenhouse';
  cropStage?: string;
  plantingDate?: string;
  weekStart: string;
  weekEnd: string;
  plannedTreatments: ForecasterTreatmentInput[];
  treatmentHistory: ForecasterTreatmentInput[];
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
  status: ForecasterTreatmentInput['status'];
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

export interface TomatoForecasterEvaluateResponse {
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
}

export interface EvaluateInternalOptions {
  /** Optional pre-fetched weather result for deterministic comparative parity tests. */
  preloadedWeather?: CombinedWeatherResult;
  /** Optional clock override for deterministic parity tests. */
  nowMs?: number;
  /** Optional callback to inspect raw shared-core output during comparative tests. */
  onCoreResult?: (core: SharedTomatoCoreResult) => void;
}

const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
const weatherResponseCache = new Map<string, { expiresAt: number; weather: CombinedWeatherResult }>();

function roundTo(val: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function listIsoDates(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  let cur = startIso;
  let guard = 0;
  while (compareDateStrings(cur, endIso) <= 0 && guard < 180) {
    dates.push(cur);
    cur = addCalendarDays(cur, 1);
    guard += 1;
  }
  return dates;
}

/**
 * SSRF-restricted fetch wrapper passed into the verbatim upstream `weatherEngine.ts`
 * so ONLY `https://archive-api.open-meteo.com` and `https://api.open-meteo.com` are reachable.
 */
const ssrfGuardedOpenMeteoFetch: typeof fetch = async (input, init) => {
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  const parsed = new URL(urlStr);
  if (parsed.protocol !== 'https:' || !ALLOWED_WEATHER_HOSTS.has(parsed.hostname)) {
    throw new Error('Недозволений хост погодного сервісу.');
  }
  return globalThis.fetch(parsed.toString(), init);
};

/**
 * Resolves the exact target tomato diseases for a Crop Protection product using
 * the shared Tomato Disease Forecaster catalog & spectrum mapper.
 */
export function resolveProductTargetDiseases(
  product: ForecasterTreatmentProductInput
): TomatoDiseaseKey[] {
  if (product.applicationType === 'soil') return [];
  const catalogEntry = lookupHarvestFungicideCatalog(product.productName);
  return mapCropProtectionSpectrumToDiseases({
    controls: product.controls,
    rotDetails: product.rotDetails,
    catalogEntry,
    productName: product.productName,
  });
}

export function doesProductCoverTomatoDisease(
  product: ForecasterTreatmentProductInput,
  disease: TomatoDiseaseKey
): boolean {
  return resolveProductTargetDiseases(product).includes(disease);
}

/**
 * Converts Crop Protection seasonal treatments into canonical Tomato Disease Forecaster
 * `FungicideApplicationEntry[]`:
 * - Strictly distinguishes `executed`/`executed_modified` (`status: 'executed'`) from
 *   `planned`/`planned_modified` (`status: 'planned'`).
 * - Planned treatments NEVER reset TOM-CAST DSV, Bacterial Spot SE, or actual residual protection.
 * - Never fabricates missing label duration, rainfastness, PHI, or FRAC parameters.
 */
export function convertTreatmentsToSharedJournal(
  treatments: ForecasterTreatmentInput[],
  fieldId?: string,
  seasonId?: string
): FungicideApplicationEntry[] {
  const entries: FungicideApplicationEntry[] = [];
  const seenKeys = new Set<string>();

  for (const tr of treatments) {
    if (!tr || tr.isCancelled || !isValidDateString(tr.dateISO)) continue;
    const isExecuted = tr.status === 'executed' || tr.status === 'executed_modified';
    const mappedStatus: 'executed' | 'planned' = isExecuted ? 'executed' : 'planned';

    tr.products.forEach((product, prodIdx) => {
      if (!product || !product.productName || product.applicationType === 'soil') return;
      const targetDiseases = resolveProductTargetDiseases(product);
      if (targetDiseases.length === 0) return;

      const dedupeKey = `${tr.treatmentIndex}::${tr.dateISO}::${mappedStatus}::${product.productName.trim().toLowerCase()}::${prodIdx}`;
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);

      const catalogEntry = lookupHarvestFungicideCatalog(product.productName);
      const activeIngredients = catalogEntry
        ? [...catalogEntry.activeIngredients]
        : (product.activeIngredient || '')
            .split(/[+,;/]+/)
            .map((s) => s.trim())
            .filter(Boolean);

      entries.push({
        id: `cp_eval_${tr.treatmentIndex}_${tr.dateISO}_${prodIdx}`,
        fieldId,
        seasonId,
        applicationDate: tr.dateISO,
        applicationTime: null,
        productName: product.productName,
        activeIngredients,
        targetDiseases,
        mobility: inferMobilityFromCropProtectionProduct({
          category: product.category,
          catalogEntry,
        }),
        expectedProtectionDays: catalogEntry ? catalogEntry.expectedProtectionDays : null,
        rainfastnessHours: catalogEntry ? catalogEntry.rainfastnessHours : null,
        minRetreatmentIntervalDays: catalogEntry ? catalogEntry.minRetreatmentIntervalDays : null,
        preHarvestIntervalDays: catalogEntry ? catalogEntry.preHarvestIntervalDays : null,
        maxApplicationsPerSeason: catalogEntry ? catalogEntry.maxApplicationsPerSeason : null,
        fracGroups: catalogEntry ? [...catalogEntry.fracGroups] : [],
        status: mappedStatus,
        parameterSource: catalogEntry ? 'harvest_consulting_catalog' : 'manual_user',
        entrySource: 'crop_protection',
      });
    });
  }

  return entries;
}

function buildDailySprayWindowsFromCore(params: {
  hourly: HourlyData[];
  suitableSprayHours: Record<string, string[]>;
  windowStart: string;
  windowEnd: string;
  weekStart: string;
  weekEnd: string;
}): DailySprayWindowSummary[] {
  const { hourly, suitableSprayHours, windowStart, windowEnd, weekStart, weekEnd } = params;
  const byDate = new Map<string, HourlyData[]>();
  for (const h of hourly) {
    if (
      compareDateStrings(h.localDate, windowStart) < 0 ||
      compareDateStrings(h.localDate, windowEnd) > 0
    ) {
      continue;
    }
    const arr = byDate.get(h.localDate) || [];
    arr.push(h);
    byDate.set(h.localDate, arr);
  }

  return listIsoDates(windowStart, windowEnd).map((localDate) => {
    const hours = byDate.get(localDate) || [];
    // Exact suitable hours from upstream `extractSuitableSprayHours` (10-28°C, wind <= 15 km/h, precip === 0)
    const suitableHours = getSuitableSprayHoursForIsoDate(localDate, suitableSprayHours);

    let precipSum = 0;
    let precipCount = 0;
    let maxWind: number | null = null;
    let minTemp: number | null = null;
    let maxTemp: number | null = null;
    let highWindHours = 0;
    let rainHours = 0;
    let tempOutOfRangeHours = 0;

    for (const h of hours) {
      if (h.precipitation !== null) {
        precipSum += h.precipitation;
        precipCount += 1;
        if (h.precipitation > 0) rainHours += 1;
      }
      if (h.windspeed !== null) {
        if (maxWind === null || h.windspeed > maxWind) maxWind = h.windspeed;
        if (h.windspeed > 15) highWindHours += 1;
      }
      if (h.temperature !== null) {
        if (minTemp === null || h.temperature < minTemp) minTemp = h.temperature;
        if (maxTemp === null || h.temperature > maxTemp) maxTemp = h.temperature;
        if (h.temperature < 10 || h.temperature > 28) tempOutOfRangeHours += 1;
      }
    }

    const limitingReasonsUK: string[] = [];
    if (rainHours >= 4 || precipSum >= 2) {
      limitingReasonsUK.push(`опади (${roundTo(precipSum, 1)} мм)`);
    }
    if (maxWind !== null && maxWind > 15 && highWindHours >= 6) {
      limitingReasonsUK.push(`вітер до ${roundTo(maxWind, 1)} км/год`);
    }
    if (tempOutOfRangeHours >= 14) {
      limitingReasonsUK.push('температура поза діапазоном 10–28 °C');
    }

    return {
      localDate,
      isWithinSelectedWeek:
        compareDateStrings(localDate, weekStart) >= 0 &&
        compareDateStrings(localDate, weekEnd) <= 0,
      suitableHours,
      suitableHoursCount: suitableHours.length,
      // Exact upstream `hasSuitableSprayWindowOnDate` criterion (> 0 suitable hours)
      isSprayable: suitableHours.length > 0,
      precipitationMm: precipCount > 0 ? roundTo(precipSum, 1) : null,
      maxWindKmh: maxWind !== null ? roundTo(maxWind, 1) : null,
      minTempC: minTemp !== null ? roundTo(minTemp, 1) : null,
      maxTempC: maxTemp !== null ? roundTo(maxTemp, 1) : null,
      limitingReasonsUK,
    };
  });
}

function mapProtectionWarningCodeToUK(code: string, productName?: string | null): string | null {
  switch (code) {
    case 'PROTECTION_WARN_UNKNOWN_DURATION':
      return `Для препарату «${productName || 'фунгіцид'}» відсутня підтверджена етикетна тривалість захисної дії в каталозі.`;
    case 'PROTECTION_WARN_RAIN_BEFORE_RAINFASTNESS':
      return `Зафіксовано опади під час періоду дощостійкості після обробки препаратом «${productName || 'фунгіцид'}» — можливе зниження залишкового захисту.`;
    case 'PROTECTION_WARN_INCOMPLETE_RAIN_DATA':
      return 'Частково відсутні погодинні дані опадів після останньої обробки.';
    default:
      return null;
  }
}

export async function evaluateWeeklyScheduleWithTomatoForecaster(
  req: TomatoForecasterEvaluateRequest,
  internalOptions?: EvaluateInternalOptions
): Promise<TomatoForecasterEvaluateResponse> {
  const nowMs = internalOptions?.nowMs ?? Date.now();
  const evaluatedAt = new Date(nowMs).toISOString();
  const initialTimeZone =
    req.timezone && isValidTimeZone(req.timezone.trim()) ? req.timezone.trim() : 'Europe/Kyiv';
  const initialFieldToday = getTodayInTimezone(initialTimeZone, nowMs);
  const initialHorizonLimit = addCalendarDays(initialFieldToday, MAX_SHARED_FORECAST_HORIZON_DAYS);

  const cultivationType: 'open_field' | 'greenhouse' =
    req.cultivationType === 'greenhouse' ? 'greenhouse' : 'open_field';

  const makeInsufficient = (
    reasons: string[],
    analysisMode: ForecasterAnalysisMode = 'forecast',
    tz = initialTimeZone,
    today = initialFieldToday
  ): TomatoForecasterEvaluateResponse => ({
    status: 'insufficient_data',
    statusLabelUK: 'Недостатньо даних для оцінювання.',
    analysisMode,
    modelSource: 'Tomato Disease Forecaster (Harvest Consulting)',
    sharedCoreCommit: SHARED_CORE_UPSTREAM_COMMIT,
    evaluatedAt,
    fieldToday: today,
    timezone: tz,
    weekStart: req.weekStart,
    weekEnd: req.weekEnd,
    lookbackStart: req.weekStart,
    forecastHorizonLimitDate: addCalendarDays(today, MAX_SHARED_FORECAST_HORIZON_DAYS),
    dataCompletenessPercent: 0,
    weatherSummary: {
      weekMinTempC: null,
      weekMaxTempC: null,
      weekPrecipMm: null,
      weekWetHours: 0,
      weekMaxWindKmh: null,
      greenhouseOutdoorLimitation: cultivationType === 'greenhouse',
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
    reasons,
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
  });

  // 1. Validate coordinates & week range
  if (
    typeof req.latitude !== 'number' ||
    typeof req.longitude !== 'number' ||
    !Number.isFinite(req.latitude) ||
    !Number.isFinite(req.longitude) ||
    req.latitude < -90 ||
    req.latitude > 90 ||
    req.longitude < -180 ||
    req.longitude > 180
  ) {
    return makeInsufficient([
      'У паспорті поля відсутні або некоректні географічні координати (широта/довгота), необхідні для погодного моделювання.',
    ]);
  }

  if (!isValidDateString(req.weekStart) || !isValidDateString(req.weekEnd)) {
    return makeInsufficient(['Некоректні дати початку або завершення вибраного тижня.']);
  }

  if (
    compareDateStrings(req.weekEnd, req.weekStart) < 0 ||
    diffCalendarDays(req.weekEnd, req.weekStart) > 14
  ) {
    return makeInsufficient(['Обраний діапазон тижня має некоректну тривалість.']);
  }

  // 2. Determine forecast vs retrospective mode & enforce 16-day forecast horizon
  const analysisMode: ForecasterAnalysisMode =
    compareDateStrings(req.weekEnd, initialFieldToday) < 0 ? 'retrospective' : 'forecast';
  const coreMode: 'forecast' | 'archive' =
    analysisMode === 'retrospective' ? 'archive' : 'forecast';

  if (
    analysisMode === 'forecast' &&
    (compareDateStrings(req.weekStart, initialHorizonLimit) > 0 ||
      compareDateStrings(req.weekEnd, initialHorizonLimit) > 0)
  ) {
    return makeInsufficient(
      [
        `Вибраний тиждень (${req.weekStart} — ${req.weekEnd}) виходить за межі доступного ${MAX_SHARED_FORECAST_HORIZON_DAYS}-денного погодного прогнозу (до ${initialHorizonLimit}). Достовірне прогнозне оцінювання неможливе.`,
      ],
      'forecast'
    );
  }

  // 3. Build canonical shared FungicideApplicationEntry[] journal from full season history
  //    Combine treatmentHistory + plannedTreatments, deduplicated, preserving executed vs planned!
  const allTreatments = [...(req.treatmentHistory || []), ...(req.plannedTreatments || [])].filter(
    (t) => t && !t.isCancelled && isValidDateString(t.dateISO)
  );
  const fungicideJournal = convertTreatmentsToSharedJournal(
    allTreatments,
    req.fieldId,
    req.seasonId
  );

  // Buffer +2 days after weekEnd (within forecast horizon) to evaluate adjacent-day spray windows
  const desiredEndWithBuffer = addCalendarDays(req.weekEnd, 2);
  const weatherFetchEnd =
    analysisMode === 'forecast' && compareDateStrings(desiredEndWithBuffer, initialHorizonLimit) > 0
      ? initialHorizonLimit
      : analysisMode === 'retrospective' &&
          compareDateStrings(desiredEndWithBuffer, initialFieldToday) > 0
        ? initialFieldToday
        : desiredEndWithBuffer;

  // Optional in-memory weather cache for identical (coords, range, mode, plantingDate) within 15m
  const validPlanting =
    req.plantingDate && isValidDateString(req.plantingDate) ? req.plantingDate : undefined;
  const cacheKey = [
    req.latitude.toFixed(4),
    req.longitude.toFixed(4),
    coreMode,
    req.weekStart,
    weatherFetchEnd,
    validPlanting || '',
    initialFieldToday,
  ].join('|');

  let cachedWeather = internalOptions?.preloadedWeather;
  if (!cachedWeather) {
    const hit = weatherResponseCache.get(cacheKey);
    if (hit && hit.expiresAt > nowMs) {
      cachedWeather = hit.weather;
    }
  }

  // 4. Execute the SINGLE SHARED Tomato Disease Forecaster mathematical core!
  const core = await runSharedTomatoDiseaseCore({
    fieldId: req.fieldId,
    latitude: req.latitude,
    longitude: req.longitude,
    timezone: initialTimeZone,
    mode: coreMode,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    weatherEndDate: weatherFetchEnd,
    plantingDate: validPlanting,
    cultivationType,
    cropStage: mapCropStageTextToGrowthStage(req.cropStage),
    overheadIrrigation: Boolean(req.overheadIrrigation),
    selectedDiseases: [...ALL_TOMATO_FORECASTER_DISEASES],
    tomcastStrategy: req.tomcastStrategy || 'intensive',
    confirmedLateBlightNearby: Boolean(req.confirmedLateBlightNearby),
    fungicideJournal,
    nowMs,
    preloadedWeather: cachedWeather,
    fetchImpl: ssrfGuardedOpenMeteoFetch,
  });

  if (!internalOptions?.preloadedWeather && !cachedWeather) {
    if (weatherResponseCache.size > 80) {
      const oldest = weatherResponseCache.keys().next().value;
      if (oldest) weatherResponseCache.delete(oldest);
    }
    weatherResponseCache.set(cacheKey, {
      expiresAt: nowMs + WEATHER_CACHE_TTL_MS,
      weather: core.weather,
    });
  }

  if (internalOptions?.onCoreResult) {
    internalOptions.onCoreResult(core);
  }

  const timeZone = core.timeZone;
  const fieldToday = core.fieldToday;
  const forecastHorizonLimitDate = addCalendarDays(fieldToday, MAX_SHARED_FORECAST_HORIZON_DAYS);

  // Re-verify forecast horizon strictly in the field's authoritative Open-Meteo timezone
  if (
    analysisMode === 'forecast' &&
    (compareDateStrings(req.weekStart, forecastHorizonLimitDate) > 0 ||
      compareDateStrings(req.weekEnd, forecastHorizonLimitDate) > 0)
  ) {
    return makeInsufficient(
      [
        `Вибраний тиждень (${req.weekStart} — ${req.weekEnd}) виходить за межі доступного ${MAX_SHARED_FORECAST_HORIZON_DAYS}-денного погодного прогнозу (до ${forecastHorizonLimitDate}). Достовірне прогнозне оцінювання неможливе.`,
      ],
      'forecast',
      timeZone,
      fieldToday
    );
  }

  const weekDaily = core.weather.daily.filter(
    (d) =>
      compareDateStrings(d.localDate, req.weekStart) >= 0 &&
      compareDateStrings(d.localDate, req.weekEnd) <= 0
  );

  const avgCompleteness =
    weekDaily.length > 0
      ? roundTo(
          weekDaily.reduce((acc, d) => acc + d.completenessPercent, 0) / weekDaily.length,
          1
        )
      : 0;

  if (weekDaily.length === 0 || avgCompleteness < 60) {
    return makeInsufficient(
      [
        `Отримано неповні метеодані за вибраний тиждень (${avgCompleteness}% повноти). Недостатньо даних для достовірного моделювання.`,
      ],
      analysisMode,
      timeZone,
      fieldToday
    );
  }

  // 5. Build week treatments & per-disease risk + residual protection from EXACT shared core outputs
  const weekTreatments = (req.plannedTreatments || []).filter(
    (t) => !t.isCancelled && isValidDateString(t.dateISO)
  );
  const effectiveWeekTreatments =
    analysisMode === 'retrospective'
      ? weekTreatments.filter((t) => t.status === 'executed' || t.status === 'executed_modified')
      : weekTreatments;

  const weekDates = listIsoDates(req.weekStart, req.weekEnd);
  const blitecast = core.blitecast!;
  const tomcast = core.tomcast!;
  const bacterialSpot = core.bacterialSpot!;
  const bacterialSpeck = core.bacterialSpeck!;
  const botrytis = core.botrytis!;
  const leafMold = core.leafMold!;
  const powderyMildew = core.powderyMildew!;

  const tomcastWeekDSV = roundTo(
    tomcast.displaySeries.reduce((s, d) => s + d.dailyKnownDsvContribution, 0),
    1
  );

  const buildMetricDescriptor = (
    disease: TomatoDiseaseKey
  ): { metricLabelUK: string; metricValue: string; thresholdLabelUK: string; modelWarnings: string[] } => {
    switch (disease) {
      case 'Phytophthora infestans':
        return {
          metricLabelUK: 'Накопичено SV / 7-дн. SV / Hyre',
          metricValue: `${blitecast.projectedCumulativeSV} SV (${blitecast.projectedLast7DaysSV} за 7 дн.) · Hyre ${blitecast.projectedHyreFavorableDays} дн.`,
          thresholdLabelUK: `Поріг 1-го сигналу: ${blitecast.wallinThresholdSV} SV або ${blitecast.hyreThresholdDays} дн. Hyre`,
          modelWarnings: blitecast.qualitySummary.hasIncompleteHistory
            ? ['Частково неповні історичні або погодинні дані для BLITECAST.']
            : [],
        };
      case 'Alternaria solani':
      case 'Septoria lycopersici':
      case 'Colletotrichum spp.':
        return {
          metricLabelUK: 'Накопичений DSV (тиждень)',
          metricValue: `${tomcast.projectedTotalCycleDSV} DSV (+${tomcastWeekDSV} за тиж.)`,
          thresholdLabelUK: `Поріг TOM-CAST: ${tomcast.activeThreshold} DSV`,
          modelWarnings: tomcast.baselineUnknown
            ? ['Не вказано дату висадки або останньої виконаної обробки — базовий DSV до початку тижня невідомий.']
            : [],
        };
      case 'Xanthomonas campestris':
        return {
          metricLabelUK: 'Накопичений SE (Marcuzzo)',
          metricValue: `${bacterialSpot.projectedCycleSE.toFixed(3)} SE`,
          thresholdLabelUK: `Поріг: ${bacterialSpot.activeThreshold.toFixed(2)} SE`,
          modelWarnings: [],
        };
      case 'Pseudomonas syringae pv. tomato':
        return {
          metricLabelUK: 'Пік сприятливих годин (48 год)',
          metricValue: `${bacterialSpeck.projectedPeakFavorable48h} год`,
          thresholdLabelUK: `Поріг: ${bacterialSpeck.warningThreshold48h} год / 48 год`,
          modelWarnings:
            cultivationType === 'greenhouse'
              ? ['Теплиця: оцінка базується на зовнішніх метеоданих без внутрішніх сенсорів мікроклімату.']
              : [],
        };
      case 'Botrytis cinerea':
        return {
          metricLabelUK: 'Пік вологості 18–24 °C (48 год)',
          metricValue: `${botrytis.projectedPeakWet18to24_48h} год`,
          thresholdLabelUK: `Поріг: ${botrytis.warningThreshold48h} год / 48 год`,
          modelWarnings:
            cultivationType === 'greenhouse'
              ? ['Теплиця: оцінка базується на зовнішніх метеоданих без внутрішніх сенсорів мікроклімату.']
              : [],
        };
      case 'Passalora fulva':
        return {
          metricLabelUK: 'Пік RH ≥ 85%, 20–25 °C (48 год)',
          metricValue: `${leafMold.projectedPeakFavorable48h} год`,
          thresholdLabelUK: `Поріг: ${leafMold.warningThreshold48h} год / 48 год`,
          modelWarnings:
            cultivationType === 'greenhouse'
              ? ['Теплиця: оцінка базується на зовнішніх метеоданих без внутрішніх сенсорів мікроклімату.']
              : [],
        };
      case 'Leveillula taurica':
        return {
          metricLabelUK: 'Пік 15–30 °C, RH 40–85% (48 год)',
          metricValue: `${powderyMildew.projectedPeakFavorable48h} год`,
          thresholdLabelUK: `Поріг: ${powderyMildew.warningThreshold48h} год / 48 год`,
          modelWarnings:
            cultivationType === 'greenhouse'
              ? ['Теплиця: оцінка базується на зовнішніх метеоданих без внутрішніх сенсорів мікроклімату.']
              : [],
        };
    }
  };

  const diseaseRisks: DiseaseRiskEvaluation[] = TOMATO_FORECASTER_DISEASES.map((meta) => {
    const disease = meta.key;
    const riskLevel: DiseaseRiskLevel = core.unifiedRisks.diseaseRiskLevels[disease] ?? 'low';
    const dailySignals = core.unifiedRisks.diseaseDailyRiskSignals[disease] ?? [];
    const unified = core.unifiedRisks.unifiedDiseaseRisks[disease];
    const protection = core.fungicideProtection.byDisease[disease];

    // Peak risk index strictly from shared daily signals
    let riskIndex: number | null = null;
    for (const sig of dailySignals) {
      if (sig.infectionRiskIndex !== null) {
        riskIndex = riskIndex === null ? sig.infectionRiskIndex : Math.max(riskIndex, sig.infectionRiskIndex);
      }
    }
    if (riskIndex === null && riskLevel !== 'unknown') {
      riskIndex = riskLevel === 'high' ? 85 : riskLevel === 'moderate' ? 50 : 10;
    }

    const peakDates = (unified?.riskDays || [])
      .map((r) => r.localDate)
      .filter((d): d is string => Boolean(d && isValidDateString(d)))
      .sort(compareDateStrings);

    const coveringPlannedDates = effectiveWeekTreatments
      .filter(
        (tr) => !tr.isCancelled && tr.products.some((p) => doesProductCoverTomatoDisease(p, disease))
      )
      .map((tr) => tr.dateISO)
      .sort(compareDateStrings);
    const coveredByPlannedWeek = coveringPlannedDates.length > 0;

    const rainfastnessCompromised = Boolean(protection?.rainAnalysis?.rainStartedBeforeRainfastness);
    const postSprayRainMm = protection?.rainAnalysis?.totalAccumulatedRainMm ?? null;
    const residualStatus: DiseaseRiskEvaluation['residualStatus'] =
      protection?.basicStatus ?? 'no_application';
    const residualRemainingDaysAtWeekStart = protection?.remainingProtectionDays ?? null;
    const lastCoveringApplicationDate = protection?.lastExecutedApplication?.applicationDate ?? null;
    const lastCoveringProductName = protection?.lastExecutedApplication?.productName ?? null;
    const protectionEndDate = protection?.expectedProtectionEndDate ?? null;

    // Unprotected days inside selected week using exact residual protection timeline + planned week treatments
    const unprotectedDaysInWeek: string[] = [];
    const plannedSprayCoverageEnd =
      coveringPlannedDates.length > 0 ? addCalendarDays(coveringPlannedDates[0], 7) : null;
    if (riskLevel === 'high' || riskLevel === 'moderate') {
      const elevatedDates = new Set(
        dailySignals
          .filter((s) => s.infectionRiskLevel === 'high' || s.infectionRiskLevel === 'moderate')
          .map((s) => s.localDate)
      );
      for (const day of weekDates) {
        const coveredByPrior =
          !rainfastnessCompromised &&
          protectionEndDate !== null &&
          compareDateStrings(day, protectionEndDate) <= 0;
        const coveredByThisWeek =
          coveringPlannedDates.length > 0 &&
          compareDateStrings(day, coveringPlannedDates[0]) >= 0 &&
          (plannedSprayCoverageEnd === null || compareDateStrings(day, plannedSprayCoverageEnd) <= 0);

        if (!coveredByPrior && !coveredByThisWeek && (riskLevel === 'high' || elevatedDates.has(day))) {
          unprotectedDaysInWeek.push(day);
        }
      }
    }

    const descriptor = buildMetricDescriptor(disease);
    const protWarnings = (protection?.warningCodes || [])
      .map((c) => mapProtectionWarningCodeToUK(c, lastCoveringProductName))
      .filter((w): w is string => Boolean(w));

    if (postSprayRainMm !== null && postSprayRainMm >= 25 && lastCoveringApplicationDate) {
      protWarnings.push(
        `Після обробки ${lastCoveringApplicationDate} випало ${postSprayRainMm} мм опадів — можливе прискорене змивання.`
      );
    }

    return {
      disease,
      nameUK: meta.nameUK,
      nameEN: meta.nameEN,
      modelName: meta.modelName,
      scientificTier: meta.scientificTier,
      riskLevel,
      riskIndex,
      peakDates: peakDates.length > 0 ? peakDates : riskLevel === 'high' ? [req.weekStart] : [],
      metricLabelUK: descriptor.metricLabelUK,
      metricValue: descriptor.metricValue,
      thresholdLabelUK: descriptor.thresholdLabelUK,
      residualStatus,
      residualRemainingDaysAtWeekStart,
      lastCoveringApplicationDate,
      lastCoveringProductName,
      rainfastnessCompromised,
      postSprayRainMm,
      coveredByPlannedWeek,
      unprotectedDaysInWeek,
      unprotectedHoursInWeek: unprotectedDaysInWeek.length * 24,
      warnings: [...descriptor.modelWarnings, ...protWarnings],
    };
  });

  // 6. Daily spray windows across [weekStart - 2 .. weatherFetchEnd] using exact upstream rules
  const lookbackStart = core.contextStartDate || req.weekStart;
  const sprayWindowStart =
    compareDateStrings(addCalendarDays(req.weekStart, -2), lookbackStart) >= 0
      ? addCalendarDays(req.weekStart, -2)
      : lookbackStart;
  const dailySprayWindows = buildDailySprayWindowsFromCore({
    hourly: core.weather.hourly,
    suitableSprayHours: core.suitableSprayHours,
    windowStart: sprayWindowStart,
    windowEnd: weatherFetchEnd,
    weekStart: req.weekStart,
    weekEnd: req.weekEnd,
  });
  const sprayWindowMap = new Map(dailySprayWindows.map((w) => [w.localDate, w]));

  // 7. Timing assessment of planned treatments in selected week
  const highRiskDiseases = diseaseRisks.filter((d) => d.riskLevel === 'high');
  const earliestHighPeakDate =
    highRiskDiseases.flatMap((d) => d.peakDates).sort(compareDateStrings)[0] || null;

  const timingAssessment: TimingAssessmentItem[] = weekTreatments.map((tr) => {
    const win = sprayWindowMap.get(tr.dateISO);
    const hasFungicides = tr.products.some((p) => resolveProductTargetDiseases(p).length > 0);
    const isSprayableWeather = win ? win.isSprayable : false;
    const suitableHoursCount = win ? win.suitableHoursCount : 0;

    let timingVerdict: TimingAssessmentItem['timingVerdict'] = 'optimal';
    let noteUK = 'Термін обробки відповідає прогнозу та погодним вікнам обприскування.';

    if (!hasFungicides) {
      timingVerdict = 'no_fungicides';
      noteUK = 'У складі обробки відсутні фунгіциди або бактерициди проти листкових хвороб томату.';
    } else if (!isSprayableWeather) {
      timingVerdict = 'weather_unsuitable';
      noteUK = `Погодні умови ${tr.dateISO} несприятливі для обприскування (${win?.limitingReasonsUK.join(', ') || 'немає вікна 10–28 °C, вітер ≤ 15 км/год, без опадів'}).`;
    } else if (
      earliestHighPeakDate &&
      compareDateStrings(tr.dateISO, earliestHighPeakDate) > 1 &&
      highRiskDiseases.some(
        (d) =>
          d.unprotectedDaysInWeek.length >= 2 &&
          d.unprotectedDaysInWeek.some((ud) => compareDateStrings(ud, tr.dateISO) < 0)
      )
    ) {
      timingVerdict = 'too_late';
      noteUK = `Запланована дата ${tr.dateISO} настає після початку пікового інфекційного ризику (${earliestHighPeakDate}); можливий незахищений проміжок.`;
    }

    return {
      treatmentIndex: tr.treatmentIndex,
      treatmentNumber: tr.treatmentNumber,
      dateISO: tr.dateISO,
      status: tr.status,
      isSprayableWeather,
      suitableHoursCount,
      timingVerdict,
      noteUK,
    };
  });

  // 8. Spectrum assessment for every moderate/high risk disease
  const spectrumAssessment: SpectrumAssessmentItem[] = diseaseRisks
    .filter((d) => d.riskLevel === 'high' || d.riskLevel === 'moderate')
    .map((d) => {
      const coveringProducts = Array.from(
        new Set(
          effectiveWeekTreatments.flatMap((tr) =>
            tr.products
              .filter((p) => doesProductCoverTomatoDisease(p, d.disease))
              .map((p) => p.productName)
          )
        )
      );
      const coveredByResidual =
        d.residualStatus === 'active' &&
        !d.rainfastnessCompromised &&
        d.unprotectedDaysInWeek.length === 0;
      const coveredByPlanned = coveringProducts.length > 0;
      let gapNoteUK: string | null = null;
      if (!coveredByResidual && !coveredByPlanned) {
        gapNoteUK = `Високий/помірний ризик ${d.nameUK} не перекритий ні залишковим захистом, ні препаратами у плані тижня.`;
      } else if (d.unprotectedDaysInWeek.length > 0) {
        gapNoteUK = `Незахищений період проти ${d.nameUK}: ${d.unprotectedDaysInWeek.length} дн. (${d.unprotectedDaysInWeek[0]} — ${d.unprotectedDaysInWeek[d.unprotectedDaysInWeek.length - 1]}).`;
      }

      return {
        disease: d.disease,
        nameUK: d.nameUK,
        riskLevel: d.riskLevel,
        coveredByResidual,
        coveredByPlanned,
        coveringProducts,
        gapNoteUK,
      };
    });

  // 9. Unprotected summary & final evaluation verdict
  const unprotectedDatesSet = new Set<string>();
  const affectedDiseases: TomatoDiseaseKey[] = [];
  for (const d of diseaseRisks) {
    if (d.unprotectedDaysInWeek.length > 0) {
      affectedDiseases.push(d.disease);
      d.unprotectedDaysInWeek.forEach((dt) => unprotectedDatesSet.add(dt));
    }
  }
  const unprotectedDates = Array.from(unprotectedDatesSet).sort(compareDateStrings);

  const reasons: string[] = [];
  const warnings: string[] = [];

  if (cultivationType === 'greenhouse') {
    warnings.push(
      'Для закритого ґрунту (теплиці) моделі використали зовнішні метеодані. Рекомендується звіряти оцінку з фактичною вологістю та конденсацією всередині теплиці.'
    );
  }
  if (analysisMode === 'retrospective') {
    warnings.push(
      'Режим ретроспективного аналізу: вибраний тиждень уже минув. Фактично виконані обробки залишаються незмінними.'
    );
  }

  let needsAdjustment = false;

  const uncoveredHighDiseases = diseaseRisks.filter(
    (d) => d.riskLevel === 'high' && d.unprotectedDaysInWeek.length > 0
  );
  if (uncoveredHighDiseases.length > 0) {
    needsAdjustment = true;
    reasons.push(
      `Високий ризик без суцільного захисту: ${uncoveredHighDiseases
        .map((d) => `${d.nameUK} (${d.unprotectedDaysInWeek.length} дн. без захисту)`)
        .join(', ')}.`
    );
  }

  const rainfastAlerts = diseaseRisks.filter(
    (d) => d.rainfastnessCompromised && d.riskLevel !== 'low'
  );
  if (rainfastAlerts.length > 0) {
    needsAdjustment = true;
    reasons.push(
      `Зафіксовано ризик змивання попередньої обробки опадами до завершення періоду дощостійкості (${rainfastAlerts[0].lastCoveringProductName || 'попередній фунгіцид'}).`
    );
  }

  const badWeatherTreatments = timingAssessment.filter(
    (t) =>
      t.timingVerdict === 'weather_unsuitable' &&
      t.status !== 'executed' &&
      t.status !== 'executed_modified'
  );
  if (badWeatherTreatments.length > 0) {
    needsAdjustment = true;
    reasons.push(
      `Запланована обробка №${badWeatherTreatments.map((t) => t.treatmentNumber).join(', ')} припадає на несприятливі погодні умови для обприскування.`
    );
  }

  const lateTreatments = timingAssessment.filter(
    (t) =>
      t.timingVerdict === 'too_late' &&
      t.status !== 'executed' &&
      t.status !== 'executed_modified'
  );
  if (lateTreatments.length > 0) {
    needsAdjustment = true;
    reasons.push(
      `Термін обробки №${lateTreatments.map((t) => t.treatmentNumber).join(', ')} запізнюється відносно прогнозованого піку інфекції.`
    );
  }

  const uncoveredModerateWithNoCoverage = diseaseRisks.filter(
    (d) =>
      d.riskLevel === 'moderate' &&
      !d.coveredByPlannedWeek &&
      d.residualStatus !== 'active' &&
      d.unprotectedDaysInWeek.length >= 4
  );
  if (uncoveredModerateWithNoCoverage.length > 0 && !needsAdjustment) {
    needsAdjustment = true;
    reasons.push(
      `Помірний ризик із тривалим незахищеним вікном (≥4 дн.): ${uncoveredModerateWithNoCoverage
        .map((d) => d.nameUK)
        .join(', ')}.`
    );
  }

  const unknownDurationAlerts = diseaseRisks.filter(
    (d) => d.residualStatus === 'unknown_duration' && d.riskLevel === 'high'
  );
  if (unknownDurationAlerts.length > 0) {
    warnings.push(
      'У попередній історії є препарат без підтвердженої тривалості захисної дії в каталозі Tomato Disease Forecaster — залишковий захист не припускався автоматично.'
    );
  }

  const status: ForecasterEvaluationStatus = needsAdjustment
    ? 'needs_adjustment'
    : 'matches_forecast';
  const statusLabelUK =
    status === 'needs_adjustment'
      ? 'Система потребує коригування.'
      : 'Система відповідає прогнозу.';

  if (reasons.length === 0) {
    if (highRiskDiseases.length === 0 && spectrumAssessment.length === 0) {
      reasons.push(
        'Прогнозований інфекційний тиск основних хвороб томату у вибраному тижні низький; поточний календарний графік відповідає погодній ситуації.'
      );
    } else {
      reasons.push(
        'Залишковий захист попередніх обробок, терміни та спектр запланованих фунгіцидів у вибраному тижні відповідають прогнозованому рівню ризику та вікнам обприскування.'
      );
    }
  }

  // Week weather summary strictly from shared core's daily/hourly aggregates
  const weekMinTempC = weekDaily.reduce<number | null>(
    (acc, d) => (d.minTemp === null ? acc : acc === null ? d.minTemp : Math.min(acc, d.minTemp)),
    null
  );
  const weekMaxTempC = weekDaily.reduce<number | null>(
    (acc, d) => (d.maxTemp === null ? acc : acc === null ? d.maxTemp : Math.max(acc, d.maxTemp)),
    null
  );
  const weekPrecipMm = roundTo(
    weekDaily.reduce((acc, d) => acc + (d.precipitationSum ?? 0), 0),
    1
  );
  const weekWetHours = weekDaily.reduce((acc, d) => acc + d.totalWetHours, 0);
  const weekMaxWindKmh = core.weather.hourly
    .filter(
      (h) =>
        compareDateStrings(h.localDate, req.weekStart) >= 0 &&
        compareDateStrings(h.localDate, req.weekEnd) <= 0
    )
    .reduce<number | null>(
      (acc, h) => (h.windspeed === null ? acc : acc === null ? h.windspeed : Math.max(acc, h.windspeed)),
      null
    );

  return {
    status,
    statusLabelUK,
    analysisMode,
    modelSource: 'Tomato Disease Forecaster (Harvest Consulting)',
    sharedCoreCommit: SHARED_CORE_UPSTREAM_COMMIT,
    evaluatedAt,
    fieldToday,
    timezone: timeZone,
    weekStart: req.weekStart,
    weekEnd: req.weekEnd,
    lookbackStart,
    forecastHorizonLimitDate,
    dataCompletenessPercent: avgCompleteness,
    weatherSummary: {
      weekMinTempC: weekMinTempC !== null ? roundTo(weekMinTempC, 1) : null,
      weekMaxTempC: weekMaxTempC !== null ? roundTo(weekMaxTempC, 1) : null,
      weekPrecipMm,
      weekWetHours,
      weekMaxWindKmh: weekMaxWindKmh !== null ? roundTo(weekMaxWindKmh, 1) : null,
      greenhouseOutdoorLimitation: cultivationType === 'greenhouse',
    },
    diseaseRisks,
    timingAssessment,
    spectrumAssessment,
    unprotectedSummary: {
      totalUnprotectedDays: unprotectedDates.length,
      totalUnprotectedHours: unprotectedDates.length * 24,
      affectedDiseases,
      unprotectedDates,
    },
    dailySprayWindows,
    reasons,
    warnings,
    modelMetrics: {
      blitecastCumulativeSV: blitecast.projectedCumulativeSV,
      blitecastLast7DaysSV: blitecast.projectedLast7DaysSV,
      blitecastHyreDays: blitecast.projectedHyreFavorableDays,
      blitecastFirstSignalReached: blitecast.firstSignalReached,
      tomcastAccumulatedDSV: tomcast.projectedTotalCycleDSV,
      tomcastThreshold: tomcast.activeThreshold,
      bacterialSpotCycleSE: bacterialSpot.projectedCycleSE,
      bacterialSpotThreshold: bacterialSpot.activeThreshold,
    },
  };
}
