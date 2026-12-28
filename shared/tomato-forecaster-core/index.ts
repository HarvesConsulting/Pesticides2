import type {
  BacterialSpeckForecastResult,
  BacterialSpotForecastResult,
  BlitecastForecastResult,
  BotrytisForecastResult,
  CropGrowthStage,
  CultivationContext,
  ExtendedDiseaseKey,
  FungicideApplicationEntry,
  FungicideProtectionSummary,
  LeafMoldForecastResult,
  LeafWetnessConfig,
  OtherDiseasesForecastBundle,
  PowderyMildewForecastResult,
  PredictionInput,
  TomcastDayBoundary,
  TomcastForecastResult,
  TomcastStrategyPreset,
} from './types';
import {
  addCalendarDays,
  compareDateStrings,
  diffCalendarDays,
  formatCalendarDateDDMMYYYY,
  getTodayInTimezone,
  isValidDateString,
  isValidTimeZone,
} from './services/timezoneUtils';
import {
  fetchCombinedWeather,
  extractSuitableSprayHours,
  type CombinedWeatherResult,
  type FetchWeatherOptions,
} from './services/weatherEngine';
import {
  calculateTomcastForecast,
  normalizeAndValidateTomcastConfig,
  TOMCAST_DISEASES,
} from './services/tomcastEngine';
import {
  calculateBlitecastForecast,
  normalizeAndValidateBlitecastConfig,
} from './services/blitecastEngine';
import {
  calculateBacterialSpotForecast,
  normalizeAndValidateBacterialSpotConfig,
} from './services/bacterialSpotEngine';
import { calculateBacterialSpeckForecast } from './services/bacterialSpeckEngine';
import { calculateBotrytisForecast } from './services/botrytisEngine';
import { calculateLeafMoldForecast } from './services/leafMoldEngine';
import { calculatePowderyMildewForecast } from './services/powderyMildewEngine';
import {
  evaluateFungicideProtection,
  type EvaluateFungicideProtectionInput,
} from './services/fungicideProtectionEngine';
import {
  buildUnifiedDiseaseRiskAssessments,
  extractExecutedSprayDatesForDiseases,
  filterFungicideJournalForField,
  hasSuitableSprayWindowOnDate,
  type UnifiedRiskExtractionOutput,
} from './services/integratedPlannerEngine';

export * from './types';
export * from './services/timezoneUtils';
export * from './services/weatherQuality';
export * from './services/leafWetnessEngine';
export * from './services/weatherEngine';
export * from './services/tomcastEngine';
export * from './services/blitecastEngine';
export * from './services/bacterialSpotEngine';
export * from './services/bacterialSpeckEngine';
export * from './services/botrytisEngine';
export * from './services/leafMoldEngine';
export * from './services/powderyMildewEngine';
export * from './services/fungicideProtectionEngine';
export * from './services/harvestFungicideCatalog';
export * from './services/integratedPlannerEngine';

export const SHARED_CORE_UPSTREAM_REPO =
  'https://github.com/HarvesConsulting/Tomato-Disease-Forecaster';
export const SHARED_CORE_UPSTREAM_COMMIT = '8b0f1a31a5dbd2e72b0eaec85e0e087c5b92e978';

export const ALL_TOMATO_FORECASTER_DISEASES: readonly ExtendedDiseaseKey[] = [
  'Phytophthora infestans',
  'Alternaria solani',
  'Septoria lycopersici',
  'Colletotrichum spp.',
  'Xanthomonas campestris',
  'Pseudomonas syringae pv. tomato',
  'Botrytis cinerea',
  'Passalora fulva',
  'Leveillula taurica',
] as const;

export const MAX_SHARED_TOMCAST_HISTORY_DAYS = 180;
export const MAX_SHARED_FUNGICIDE_CONTEXT_DAYS = 45;
export const MAX_SHARED_FORECAST_HORIZON_DAYS = 16;

/**
 * Maps free-text Crop Protection `cropStage` strings into Tomato Disease Forecaster's
 * canonical `CropGrowthStage` using the exact upstream Harvest Consulting regexes.
 */
export function mapCropStageTextToGrowthStage(rawStage?: string | null): CropGrowthStage {
  if (!rawStage || typeof rawStage !== 'string') return 'vegetative';
  const norm = rawStage.trim().toLowerCase();
  if (!norm) return 'vegetative';
  if (/(цвітін|бутоніз|flower|bloom|blossom|floración|floração|floraison)/i.test(norm)) {
    return 'flowering';
  }
  if (/(плод|налив|дозріван|збір|урож|fruit|ripen|harvest|matur)/i.test(norm)) {
    return 'fruiting';
  }
  return 'vegetative';
}

/**
 * Infers overhead/sprinkler irrigation using the exact upstream Harvest Consulting regexes.
 */
export function inferOverheadIrrigationText(irrigationType?: string | null): boolean {
  if (!irrigationType || typeof irrigationType !== 'string') return false;
  const norm = irrigationType.trim().toLowerCase();
  return /(дощуван|мікродощуван|спринкл|sprinkler|overhead|aspersi|aspersã)/i.test(norm);
}

export interface SharedTomatoCoreInput {
  fieldId?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  mode: 'forecast' | 'archive';
  requestedStartDate: string;
  requestedEndDate: string;
  /** Optional extended fetch end date (e.g. +2 buffer days for spray windows) */
  weatherEndDate?: string;
  plantingDate?: string;
  cultivationType?: 'open_field' | 'greenhouse';
  cropStage?: CropGrowthStage;
  overheadIrrigation?: boolean;
  damagedTissuesPresent?: boolean;
  selectedDiseases?: ExtendedDiseaseKey[];
  tomcastStrategy?: Exclude<TomcastStrategyPreset, 'custom'>;
  tomcastDayBoundary?: TomcastDayBoundary;
  confirmedLateBlightNearby?: boolean;
  leafWetnessConfig?: Partial<LeafWetnessConfig>;
  fungicideJournal: FungicideApplicationEntry[];
  plannedHarvestDate?: string | null;
  nowMs?: number;
  /** Optional pre-fetched weather data (used by comparative parity tests & caching). */
  preloadedWeather?: CombinedWeatherResult;
  /** Optional custom fetch implementation (e.g. SSRF-guarded server fetch). */
  fetchImpl?: typeof fetch;
}

export interface SharedTomatoCoreResult {
  weather: CombinedWeatherResult;
  contextStartDate: string | undefined;
  fieldToday: string;
  timeZone: string;
  tomcast: TomcastForecastResult | null;
  blitecast: BlitecastForecastResult | null;
  bacterialSpot: BacterialSpotForecastResult | null;
  bacterialSpeck: BacterialSpeckForecastResult | null;
  botrytis: BotrytisForecastResult | null;
  leafMold: LeafMoldForecastResult | null;
  powderyMildew: PowderyMildewForecastResult | null;
  otherDiseaseModels: OtherDiseasesForecastBundle;
  unifiedRisks: UnifiedRiskExtractionOutput;
  fungicideProtection: FungicideProtectionSummary;
  suitableSprayHours: Record<string, string[]>;
  isDateSprayable: (localDate: string) => boolean;
}

/**
 * Computes the EXACT historical weather context start date required across all models
 * (matching `resolveRequiredContextStartDate` in upstream `hooks/usePredictionEngine.ts`):
 * - TOMCAST: plantingDate + executed TOMCAST spray dates (up to 180 days prior), -1d for Cornell 11am
 * - BLITECAST: vegetationStartDate (plantingDate) - 9 days for Hyre's 10-day rainfall & 5-day temp window
 * - Bacterial Spot: plantingDate + executed Bacterial Spot spray dates (up to 180 days prior)
 * - Fungicide Journal: executed spray dates (up to 45 days prior)
 *
 * Guarantees accumulated indices (SV, Hyre, DSV, SE) NEVER reset across week transitions.
 */
export function resolveSharedContextStartDate(params: {
  fieldId?: string;
  requestedStartDate: string;
  plantingDate?: string;
  selectedDiseases: readonly ExtendedDiseaseKey[];
  tomcastStrategy?: Exclude<TomcastStrategyPreset, 'custom'>;
  tomcastDayBoundary?: TomcastDayBoundary;
  fungicideJournal: FungicideApplicationEntry[];
}): string | undefined {
  const candidates: string[] = [];
  const validPlanting =
    params.plantingDate && isValidDateString(params.plantingDate)
      ? params.plantingDate
      : undefined;
  const minAllowed180 = isValidDateString(params.requestedStartDate)
    ? addCalendarDays(params.requestedStartDate, -MAX_SHARED_TOMCAST_HISTORY_DAYS)
    : undefined;

  const clamp180 = (d: string): string =>
    minAllowed180 && compareDateStrings(d, minAllowed180) < 0 ? minAllowed180 : d;

  // 1. TOMCAST context start
  if (params.selectedDiseases.some((d) => (TOMCAST_DISEASES as readonly string[]).includes(d))) {
    const tomCfg = normalizeAndValidateTomcastConfig({
      strategy: params.tomcastStrategy ?? 'intensive',
      dayBoundary: params.tomcastDayBoundary ?? 'midnight',
      cropPlantingDate: validPlanting,
    });
    const execTomcast = extractExecutedSprayDatesForDiseases(
      params.fungicideJournal,
      TOMCAST_DISEASES,
      { fieldId: params.fieldId }
    );
    const tomCands: string[] = [];
    if (tomCfg.cropPlantingDate) tomCands.push(tomCfg.cropPlantingDate);
    if (tomCfg.lastTomcastApplicationDate) tomCands.push(tomCfg.lastTomcastApplicationDate);
    tomCands.push(...execTomcast);
    if (tomCands.length > 0) {
      let earliest = tomCands.sort(compareDateStrings)[0];
      if (tomCfg.dayBoundary === 'cornell_11am') {
        earliest = addCalendarDays(earliest, -1);
      }
      candidates.push(clamp180(earliest));
    } else if (tomCfg.dayBoundary === 'cornell_11am' && isValidDateString(params.requestedStartDate)) {
      candidates.push(addCalendarDays(params.requestedStartDate, -1));
    }
  }

  // 2. BLITECAST context start (anchor - 9 days for Hyre 10-day rain & 5-day temp window)
  if (params.selectedDiseases.includes('Phytophthora infestans')) {
    const anchor = validPlanting ?? params.requestedStartDate;
    if (isValidDateString(anchor)) {
      candidates.push(clamp180(addCalendarDays(anchor, -9)));
    }
  }

  // 3. Bacterial Spot context start
  if (params.selectedDiseases.includes('Xanthomonas campestris')) {
    const execBSpot = extractExecutedSprayDatesForDiseases(
      params.fungicideJournal,
      ['Xanthomonas campestris'],
      { fieldId: params.fieldId }
    );
    const bspotCands = [validPlanting, ...execBSpot].filter((d): d is string =>
      Boolean(d && isValidDateString(d))
    );
    if (bspotCands.length > 0) {
      candidates.push(clamp180(bspotCands.sort(compareDateStrings)[0]));
    }
  }

  // 4. Fungicide Journal context start (45 days prior)
  const fieldScoped = filterFungicideJournalForField(params.fungicideJournal, params.fieldId);
  const journalExecDates = fieldScoped
    .filter((e) => e.status === 'executed' && isValidDateString(e.applicationDate))
    .map((e) => e.applicationDate);
  if (journalExecDates.length > 0) {
    let earliest = journalExecDates.sort(compareDateStrings)[0];
    if (isValidDateString(params.requestedStartDate)) {
      const minAllowed45 = addCalendarDays(params.requestedStartDate, -MAX_SHARED_FUNGICIDE_CONTEXT_DAYS);
      if (compareDateStrings(earliest, minAllowed45) < 0) {
        earliest = minAllowed45;
      }
    }
    candidates.push(earliest);
  }

  if (candidates.length === 0) return undefined;
  return candidates.sort(compareDateStrings)[0];
}

/**
 * Executes the complete, verbatim Tomato Disease Forecaster mathematical core pipeline
 * shared identically by both Tomato Disease Forecaster and Crop Protection.
 */
export async function runSharedTomatoDiseaseCore(
  input: SharedTomatoCoreInput
): Promise<SharedTomatoCoreResult> {
  const selectedDiseases: ExtendedDiseaseKey[] =
    input.selectedDiseases && input.selectedDiseases.length > 0
      ? input.selectedDiseases
      : [...ALL_TOMATO_FORECASTER_DISEASES];

  const validPlanting =
    input.plantingDate && isValidDateString(input.plantingDate) ? input.plantingDate : undefined;

  const contextStartDate = resolveSharedContextStartDate({
    fieldId: input.fieldId,
    requestedStartDate: input.requestedStartDate,
    plantingDate: validPlanting,
    selectedDiseases,
    tomcastStrategy: input.tomcastStrategy,
    tomcastDayBoundary: input.tomcastDayBoundary,
    fungicideJournal: input.fungicideJournal,
  });

  const fetchEndDate =
    input.weatherEndDate &&
    isValidDateString(input.weatherEndDate) &&
    compareDateStrings(input.weatherEndDate, input.requestedEndDate) >= 0
      ? input.weatherEndDate
      : input.requestedEndDate;

  let weather: CombinedWeatherResult;
  if (input.preloadedWeather) {
    weather = input.preloadedWeather;
  } else {
    const fetchOptions: FetchWeatherOptions = {
      mode: input.mode,
      tomcastContextStartDate: contextStartDate,
      leafWetnessConfig: input.leafWetnessConfig,
      nowMs: input.nowMs,
      fetchImpl: input.fetchImpl,
    };
    weather = await fetchCombinedWeather(
      input.latitude,
      input.longitude,
      input.requestedStartDate,
      fetchEndDate,
      fetchOptions
    );
  }

  const timeZone =
    weather.meta.timezone && isValidTimeZone(weather.meta.timezone)
      ? weather.meta.timezone
      : input.timezone && isValidTimeZone(input.timezone)
        ? input.timezone
        : 'UTC';

  const fieldToday =
    weather.meta.fieldToday && isValidDateString(weather.meta.fieldToday)
      ? weather.meta.fieldToday
      : getTodayInTimezone(timeZone, input.nowMs ?? Date.now());

  const cultivationContext: CultivationContext = {
    cultivationType: input.cultivationType === 'greenhouse' ? 'greenhouse' : 'open_field',
    cropStage: input.cropStage ?? 'vegetative',
    overheadIrrigation: Boolean(input.overheadIrrigation),
    damagedTissuesPresent: Boolean(input.damagedTissuesPresent),
  };

  // Extract strictly EXECUTED fungicide applications per target group (NEVER planned!)
  const executedTomcastDates = extractExecutedSprayDatesForDiseases(
    input.fungicideJournal,
    TOMCAST_DISEASES,
    { fieldId: input.fieldId, cutoffDate: input.requestedEndDate }
  );

  const executedBacterialSpotDates = extractExecutedSprayDatesForDiseases(
    input.fungicideJournal,
    ['Xanthomonas campestris'],
    { fieldId: input.fieldId, cutoffDate: input.requestedEndDate }
  );

  // 1. TOM-CAST (Alternaria solani, Septoria lycopersici, Colletotrichum spp.)
  const hasTomcast = selectedDiseases.some((d) => (TOMCAST_DISEASES as readonly string[]).includes(d));
  const tomcast = hasTomcast
    ? calculateTomcastForecast({
        hourly: weather.hourly,
        selectedDiseases,
        requestedStartDate: input.requestedStartDate,
        requestedEndDate: input.requestedEndDate,
        fieldTimeZone: timeZone,
        fieldToday,
        mode: input.mode,
        config: normalizeAndValidateTomcastConfig({
          strategy: input.tomcastStrategy ?? 'intensive',
          dayBoundary: input.tomcastDayBoundary ?? 'midnight',
          cropPlantingDate: validPlanting,
        }),
        actualApplicationDates: executedTomcastDates,
      })
    : null;

  // 2. BLITECAST (Phytophthora infestans)
  const blitecast = selectedDiseases.includes('Phytophthora infestans')
    ? calculateBlitecastForecast({
        hourly: weather.hourly,
        daily: weather.daily,
        requestedStartDate: input.requestedStartDate,
        requestedEndDate: input.requestedEndDate,
        fieldTimeZone: timeZone,
        fieldToday,
        mode: input.mode,
        config: normalizeAndValidateBlitecastConfig({
          vegetationStartDate: validPlanting,
          confirmedLateBlightNearby: Boolean(input.confirmedLateBlightNearby),
        }),
      })
    : null;

  // 3. Bacterial Spot (Xanthomonas campestris — Marcuzzo, Fernandes & Becker 2009/2015)
  const bacterialSpot = selectedDiseases.includes('Xanthomonas campestris')
    ? calculateBacterialSpotForecast({
        daily: weather.daily,
        requestedStartDate: input.requestedStartDate,
        requestedEndDate: input.requestedEndDate,
        mode: input.mode,
        config: normalizeAndValidateBacterialSpotConfig({
          vegetationStartDate: validPlanting,
        }),
        cultivationContext,
        executedApplicationDates: executedBacterialSpotDates,
      })
    : null;

  // 4. Bacterial Speck (Pseudomonas syringae pv. tomato — 48h rolling window)
  const bacterialSpeck = selectedDiseases.includes('Pseudomonas syringae pv. tomato')
    ? calculateBacterialSpeckForecast({
        hourly: weather.hourly,
        requestedStartDate: input.requestedStartDate,
        requestedEndDate: input.requestedEndDate,
        mode: input.mode,
        cultivationContext,
      })
    : null;

  // 5. Gray Mold (Botrytis cinerea — 48h rolling window)
  const botrytis = selectedDiseases.includes('Botrytis cinerea')
    ? calculateBotrytisForecast({
        hourly: weather.hourly,
        requestedStartDate: input.requestedStartDate,
        requestedEndDate: input.requestedEndDate,
        mode: input.mode,
        cultivationContext,
      })
    : null;

  // 6. Leaf Mold (Passalora fulva — 48h rolling window)
  const leafMold = selectedDiseases.includes('Passalora fulva')
    ? calculateLeafMoldForecast({
        hourly: weather.hourly,
        requestedStartDate: input.requestedStartDate,
        requestedEndDate: input.requestedEndDate,
        mode: input.mode,
        cultivationContext,
      })
    : null;

  // 7. Powdery Mildew (Leveillula taurica — 48h rolling window)
  const powderyMildew = selectedDiseases.includes('Leveillula taurica')
    ? calculatePowderyMildewForecast({
        hourly: weather.hourly,
        requestedStartDate: input.requestedStartDate,
        requestedEndDate: input.requestedEndDate,
        mode: input.mode,
        cultivationContext,
      })
    : null;

  const otherDiseaseModels: OtherDiseasesForecastBundle = {
    bacterialSpot,
    bacterialSpeck,
    botrytis,
    leafMold,
    powderyMildew,
  };

  const requestedDaily = weather.daily.filter(
    (d) =>
      compareDateStrings(d.localDate, input.requestedStartDate) >= 0 &&
      compareDateStrings(d.localDate, input.requestedEndDate) <= 0
  );

  const syntheticPredictionInput: PredictionInput = {
    fieldId: input.fieldId,
    lat: input.latitude,
    lon: input.longitude,
    plantingDate: input.requestedStartDate,
    harvestDate: input.requestedEndDate,
    mode: input.mode,
    selectedDiseases,
    cultivationContext,
    fungicideJournal: input.fungicideJournal,
    tomcastConfig: {
      strategy: input.tomcastStrategy ?? 'intensive',
      dayBoundary: input.tomcastDayBoundary ?? 'midnight',
      cropPlantingDate: validPlanting,
    },
    blitecastConfig: {
      vegetationStartDate: validPlanting,
      confirmedLateBlightNearby: Boolean(input.confirmedLateBlightNearby),
    },
    bacterialSpotConfig: {
      vegetationStartDate: validPlanting,
    },
  };

  // 8. Unified Disease Risk Assessments (exact upstream mapping)
  const unifiedRisks = buildUnifiedDiseaseRiskAssessments({
    inputs: syntheticPredictionInput,
    requestedDaily,
    hourly: weather.hourly,
    requestedStartDate: input.requestedStartDate,
    requestedEndDate: input.requestedEndDate,
    fieldToday,
    tomcast,
    blitecast,
    otherDiseaseModels,
  });

  // 9. Residual Fungicide Protection Assessment (exact upstream engine)
  const protectionInput: EvaluateFungicideProtectionInput = {
    fieldId: input.fieldId,
    journal: input.fungicideJournal,
    selectedDiseases,
    hourly: weather.hourly,
    daily: weather.daily,
    requestedStartDate: input.requestedStartDate,
    requestedEndDate: input.requestedEndDate,
    fieldToday,
    mode: input.mode,
    cropStage: cultivationContext.cropStage,
    config: {
      evaluationMode: 'basic',
      plannedHarvestDate: input.plannedHarvestDate ?? null,
    },
    diseaseRiskLevels: unifiedRisks.diseaseRiskLevels,
    diseaseDailyRiskSignals: unifiedRisks.diseaseDailyRiskSignals,
  };
  const fungicideProtection = evaluateFungicideProtection(protectionInput);

  // 10. Suitable Spray Windows (exact upstream 10-28°C, wind <= 15 km/h, precip === 0)
  const suitableSprayHours = extractSuitableSprayHours(weather.hourly);

  return {
    weather,
    contextStartDate,
    fieldToday,
    timeZone,
    tomcast,
    blitecast,
    bacterialSpot,
    bacterialSpeck,
    botrytis,
    leafMold,
    powderyMildew,
    otherDiseaseModels,
    unifiedRisks,
    fungicideProtection,
    suitableSprayHours,
    isDateSprayable: (localDate: string) =>
      hasSuitableSprayWindowOnDate(localDate, suitableSprayHours),
  };
}

/**
 * Helper to look up suitable spray hours for an ISO local date ('YYYY-MM-DD') from
 * the upstream `extractSuitableSprayHours` DD.MM.YYYY-keyed map.
 */
export function getSuitableSprayHoursForIsoDate(
  localDateIso: string,
  suitableSprayHours: Record<string, string[]>
): string[] {
  const ddmm = formatCalendarDateDDMMYYYY(localDateIso);
  return suitableSprayHours[ddmm] ?? [];
}

export { diffCalendarDays };
