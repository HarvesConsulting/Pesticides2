import {
  TOMATO_FORECASTER_DISEASES,
  TomatoDiseaseKey,
  findTomatoForecasterCatalogEntry,
  getTomatoDiseaseMeta,
} from '../Pesticides2-main/data/tomatoForecasterCatalog.ts';

const OPEN_METEO_ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ALLOWED_WEATHER_HOSTS = new Set(['archive-api.open-meteo.com', 'api.open-meteo.com']);

const HOURLY_VARIABLES = [
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'precipitation',
  'rain',
  'wind_speed_10m',
  'wind_gusts_10m',
  'shortwave_radiation',
  'vapour_pressure_deficit',
] as const;

const MAX_FORECAST_HORIZON_DAYS = 16;
const HISTORICAL_LOOKBACK_DEFAULT_DAYS = 28;
const HISTORICAL_LOOKBACK_MAX_DAYS = 90;
const WEATHER_FETCH_TIMEOUT_MS = 15000;
const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;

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

interface HourlyRecord {
  timestampUtc: number;
  localDate: string;
  localHour: number;
  localTimeLabel: string;
  temperature: number | null;
  humidity: number | null;
  dewPoint: number | null;
  precipitation: number | null;
  rain: number | null;
  windSpeed: number | null;
  windGusts: number | null;
  shortwaveRadiation: number | null;
  vapourPressureDeficit: number | null;
  dewPointDepression: number | null;
  leafWetnessState: 'wet' | 'dry' | 'unknown';
  leafWetnessReason: 'rain' | 'high_humidity' | 'dry' | 'unknown';
  source: 'archive' | 'forecast';
}

interface DailySummary {
  localDate: string;
  minTemp: number | null;
  maxTemp: number | null;
  avgTemp: number | null;
  avgHumidity: number | null;
  precipitationSum: number | null;
  wetHours: number;
  rh90Hours: number;
  wetMeanTemp: number | null;
  maxWindSpeed: number | null;
  completenessPercent: number;
  isLwdIncomplete: boolean;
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

const weatherCache = new Map<
  string,
  { expiresAt: number; hourly: HourlyRecord[]; apiDailyPrecipMap: Map<string, number | null> }
>();

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IANA_TZ_RE = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/;

function roundTo(val: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function isValidIsoDate(value?: string): value is string {
  if (!value || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function compareIsoDate(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function addDaysIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function diffDaysIso(laterIso: string, earlierIso: string): number {
  const [y1, m1, d1] = laterIso.split('-').map(Number);
  const [y2, m2, d2] = earlierIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t1 - t2) / 86400000);
}

function listIsoDates(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  let cur = startIso;
  let guard = 0;
  while (compareIsoDate(cur, endIso) <= 0 && guard < 180) {
    dates.push(cur);
    cur = addDaysIso(cur, 1);
    guard += 1;
  }
  return dates;
}

function formatUtcTimestampInTz(
  timestampSec: number,
  timeZone: string
): { localDate: string; localHour: number; localTimeLabel: string } {
  const dt = new Date(timestampSec * 1000);
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = fmt.formatToParts(dt);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    const year = get('year');
    const month = get('month');
    const day = get('day');
    const hourRaw = Number(get('hour'));
    const hour = hourRaw === 24 ? 0 : hourRaw;
    const minute = get('minute');
    return {
      localDate: `${year}-${month}-${day}`,
      localHour: hour,
      localTimeLabel: `${String(hour).padStart(2, '0')}:${minute}`,
    };
  } catch {
    const iso = dt.toISOString();
    return {
      localDate: iso.slice(0, 10),
      localHour: Number(iso.slice(11, 13)),
      localTimeLabel: iso.slice(11, 16),
    };
  }
}

function getFieldTodayIso(timeZone: string): string {
  return formatUtcTimestampInTz(Math.floor(Date.now() / 1000), timeZone).localDate;
}

function classifyLeafWetness(
  rh: number | null,
  rain: number | null,
  precipitation: number | null
): { state: 'wet' | 'dry' | 'unknown'; reason: 'rain' | 'high_humidity' | 'dry' | 'unknown' } {
  // Exact J6 function from Tomato Disease Forecaster
  const wetPrecip = rain !== null ? rain : precipitation;
  if (wetPrecip !== null && wetPrecip > 0) {
    return { state: 'wet', reason: 'rain' };
  }
  if (rh !== null && rh >= 90) {
    return { state: 'wet', reason: 'high_humidity' };
  }
  if (wetPrecip === 0 && rh !== null) {
    return { state: 'dry', reason: 'dry' };
  }
  return { state: 'unknown', reason: 'unknown' };
}

function toFiniteOrNull(raw: unknown, min?: number, max?: number): number | null {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  if (min !== undefined && n < min) return null;
  if (max !== undefined && n > max) return null;
  return n;
}

async function fetchOpenMeteoJson(urlStr: string): Promise<Record<string, unknown>> {
  const parsed = new URL(urlStr);
  if (parsed.protocol !== 'https:' || !ALLOWED_WEATHER_HOSTS.has(parsed.hostname)) {
    throw new Error('Недозволений хост погодного сервісу.');
  }

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WEATHER_FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(parsed.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
          await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
          continue;
        }
        throw new Error(`Погодний сервіс Open-Meteo повернув HTTP ${res.status}.`);
      }

      const data = (await res.json()) as Record<string, unknown>;
      return data;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
      }
    }
  }

  throw lastErr || new Error('Не вдалося отримати погодні дані з Open-Meteo.');
}

function parseOpenMeteoResponse(
  raw: Record<string, unknown>,
  source: 'archive' | 'forecast',
  timeZone: string
): { hourly: HourlyRecord[]; dailyPrecipMap: Map<string, number | null> } {
  const hourlyObj = raw.hourly as Record<string, unknown[]> | undefined;
  if (!hourlyObj || !Array.isArray(hourlyObj.time)) {
    return { hourly: [], dailyPrecipMap: new Map() };
  }

  const times = hourlyObj.time;
  const windArr = Array.isArray(hourlyObj.wind_speed_10m)
    ? hourlyObj.wind_speed_10m
    : Array.isArray(hourlyObj.windspeed_10m)
      ? hourlyObj.windspeed_10m
      : [];

  const hourly: HourlyRecord[] = [];
  for (let i = 0; i < times.length; i++) {
    const rawTime = times[i];
    let tsSec: number | null = null;
    if (typeof rawTime === 'number' && Number.isFinite(rawTime)) {
      tsSec = Math.round(rawTime);
    } else if (typeof rawTime === 'string') {
      const parsedMs = Date.parse(rawTime);
      if (Number.isFinite(parsedMs)) tsSec = Math.round(parsedMs / 1000);
    }
    if (tsSec === null) continue;

    const temperature = toFiniteOrNull(hourlyObj.temperature_2m?.[i], -90, 70);
    const humidity = toFiniteOrNull(hourlyObj.relative_humidity_2m?.[i], 0, 100);
    const dewPoint = toFiniteOrNull(hourlyObj.dew_point_2m?.[i], -100, 60);
    const precipitation = toFiniteOrNull(hourlyObj.precipitation?.[i], 0);
    const rain = toFiniteOrNull(hourlyObj.rain?.[i], 0);
    const windSpeed = toFiniteOrNull(windArr?.[i], 0);
    const windGusts = toFiniteOrNull(hourlyObj.wind_gusts_10m?.[i], 0);
    const shortwaveRadiation = toFiniteOrNull(hourlyObj.shortwave_radiation?.[i], 0);
    const vapourPressureDeficit = toFiniteOrNull(hourlyObj.vapour_pressure_deficit?.[i], 0);
    const dewPointDepression =
      temperature !== null && dewPoint !== null ? roundTo(temperature - dewPoint, 3) : null;

    const wetness = classifyLeafWetness(humidity, rain, precipitation);
    const local = formatUtcTimestampInTz(tsSec, timeZone);

    hourly.push({
      timestampUtc: tsSec,
      localDate: local.localDate,
      localHour: local.localHour,
      localTimeLabel: local.localTimeLabel,
      temperature,
      humidity,
      dewPoint,
      precipitation,
      rain,
      windSpeed,
      windGusts,
      shortwaveRadiation,
      vapourPressureDeficit,
      dewPointDepression,
      leafWetnessState: wetness.state,
      leafWetnessReason: wetness.reason,
      source,
    });
  }

  const dailyPrecipMap = new Map<string, number | null>();
  const dailyObj = raw.daily as Record<string, unknown[]> | undefined;
  if (dailyObj && Array.isArray(dailyObj.time) && Array.isArray(dailyObj.precipitation_sum)) {
    for (let i = 0; i < dailyObj.time.length; i++) {
      const rawDay = dailyObj.time[i];
      let dayIso: string | null = null;
      if (typeof rawDay === 'number' && Number.isFinite(rawDay)) {
        dayIso = formatUtcTimestampInTz(Math.round(rawDay), timeZone).localDate;
      } else if (typeof rawDay === 'string' && isValidIsoDate(rawDay)) {
        dayIso = rawDay;
      }
      if (!dayIso) continue;
      dailyPrecipMap.set(dayIso, toFiniteOrNull(dailyObj.precipitation_sum[i], 0));
    }
  }

  return { hourly, dailyPrecipMap };
}

function recordQualityScore(r: HourlyRecord): number {
  let score = 0;
  if (r.temperature !== null) score += 4;
  if (r.humidity !== null) score += 4;
  if (r.precipitation !== null) score += 4;
  if (r.windSpeed !== null) score += 2;
  if (r.dewPoint !== null) score += 1;
  if (r.rain !== null) score += 1;
  if (r.windGusts !== null) score += 1;
  return score;
}

async function fetchCombinedWeather(params: {
  latitude: number;
  longitude: number;
  timeZone: string;
  startDate: string;
  endDate: string;
  fieldToday: string;
}): Promise<{ hourly: HourlyRecord[]; apiDailyPrecipMap: Map<string, number | null> }> {
  const cacheKey = [
    params.latitude.toFixed(4),
    params.longitude.toFixed(4),
    params.timeZone,
    params.startDate,
    params.endDate,
    params.fieldToday,
  ].join('|');

  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { hourly: cached.hourly, apiDailyPrecipMap: cached.apiDailyPrecipMap };
  }

  const archiveEndLimit = addDaysIso(params.fieldToday, -2);
  const needsArchive = compareIsoDate(params.startDate, archiveEndLimit) <= 0;
  const archiveEnd =
    compareIsoDate(params.endDate, archiveEndLimit) <= 0 ? params.endDate : archiveEndLimit;

  const forecastStartMin = addDaysIso(params.fieldToday, -5);
  const needsForecast = compareIsoDate(params.endDate, archiveEndLimit) > 0;
  const forecastStart =
    compareIsoDate(params.startDate, forecastStartMin) > 0 ? params.startDate : forecastStartMin;

  const fetches: Promise<{ hourly: HourlyRecord[]; dailyPrecipMap: Map<string, number | null> }>[] =
    [];

  if (needsArchive) {
    const url = new URL(OPEN_METEO_ARCHIVE_URL);
    url.searchParams.set('latitude', String(params.latitude));
    url.searchParams.set('longitude', String(params.longitude));
    url.searchParams.set('start_date', params.startDate);
    url.searchParams.set('end_date', archiveEnd);
    url.searchParams.set('hourly', HOURLY_VARIABLES.join(','));
    url.searchParams.set('daily', 'precipitation_sum');
    url.searchParams.set('timezone', params.timeZone);
    url.searchParams.set('timeformat', 'unixtime');
    fetches.push(
      fetchOpenMeteoJson(url.toString()).then((json) =>
        parseOpenMeteoResponse(json, 'archive', params.timeZone)
      )
    );
  }

  if (needsForecast) {
    const url = new URL(OPEN_METEO_FORECAST_URL);
    url.searchParams.set('latitude', String(params.latitude));
    url.searchParams.set('longitude', String(params.longitude));
    url.searchParams.set('start_date', forecastStart);
    url.searchParams.set('end_date', params.endDate);
    url.searchParams.set('hourly', HOURLY_VARIABLES.join(','));
    url.searchParams.set('daily', 'precipitation_sum');
    url.searchParams.set('timezone', params.timeZone);
    url.searchParams.set('timeformat', 'unixtime');
    fetches.push(
      fetchOpenMeteoJson(url.toString()).then((json) =>
        parseOpenMeteoResponse(json, 'forecast', params.timeZone)
      )
    );
  }

  const results = await Promise.all(fetches);
  const hourlyMap = new Map<number, HourlyRecord>();
  const apiDailyPrecipMap = new Map<string, number | null>();

  for (const res of results) {
    for (const [day, val] of res.dailyPrecipMap.entries()) {
      if (!apiDailyPrecipMap.has(day) || val !== null) {
        apiDailyPrecipMap.set(day, val);
      }
    }
    for (const rec of res.hourly) {
      const prev = hourlyMap.get(rec.timestampUtc);
      if (!prev) {
        hourlyMap.set(rec.timestampUtc, rec);
        continue;
      }
      const prevScore = recordQualityScore(prev);
      const nextScore = recordQualityScore(rec);
      const preferArchive =
        rec.source === 'archive' && prev.source === 'forecast' && nextScore >= prevScore;
      if (preferArchive || nextScore > prevScore) {
        hourlyMap.set(rec.timestampUtc, rec);
      }
    }
  }

  const mergedHourly = Array.from(hourlyMap.values()).sort(
    (a, b) => a.timestampUtc - b.timestampUtc
  );

  if (weatherCache.size > 80) {
    const oldestKey = weatherCache.keys().next().value;
    if (oldestKey) weatherCache.delete(oldestKey);
  }
  weatherCache.set(cacheKey, {
    expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    hourly: mergedHourly,
    apiDailyPrecipMap,
  });

  return { hourly: mergedHourly, apiDailyPrecipMap };
}

function aggregateDailySummaries(
  hourly: HourlyRecord[],
  apiDailyPrecipMap: Map<string, number | null>
): DailySummary[] {
  const byDate = new Map<string, HourlyRecord[]>();
  for (const rec of hourly) {
    const list = byDate.get(rec.localDate) || [];
    list.push(rec);
    byDate.set(rec.localDate, list);
  }

  const sortedDates = Array.from(byDate.keys()).sort(compareIsoDate);
  return sortedDates.map((localDate) => {
    const list = byDate.get(localDate) || [];
    let minTemp: number | null = null;
    let maxTemp: number | null = null;
    let tempSum = 0;
    let tempCount = 0;
    let rhSum = 0;
    let rhCount = 0;
    let precipSum = 0;
    let precipCount = 0;
    let wetHours = 0;
    let rh90Hours = 0;
    let wetTempSum = 0;
    let wetTempCount = 0;
    let unknownWetHours = 0;
    let maxWindSpeed: number | null = null;
    let completeHours = 0;

    for (const h of list) {
      if (h.temperature !== null) {
        if (minTemp === null || h.temperature < minTemp) minTemp = h.temperature;
        if (maxTemp === null || h.temperature > maxTemp) maxTemp = h.temperature;
        tempSum += h.temperature;
        tempCount += 1;
      }
      if (h.humidity !== null) {
        rhSum += h.humidity;
        rhCount += 1;
        if (h.humidity >= 90) rh90Hours += 1;
      }
      if (h.precipitation !== null) {
        precipSum += h.precipitation;
        precipCount += 1;
      }
      if (h.windSpeed !== null && (maxWindSpeed === null || h.windSpeed > maxWindSpeed)) {
        maxWindSpeed = h.windSpeed;
      }
      if (h.leafWetnessState === 'wet') {
        wetHours += 1;
        if (h.temperature !== null) {
          wetTempSum += h.temperature;
          wetTempCount += 1;
        }
      } else if (h.leafWetnessState === 'unknown') {
        unknownWetHours += 1;
      }
      if (h.temperature !== null && h.humidity !== null && h.precipitation !== null) {
        completeHours += 1;
      }
    }

    const hourlyPrecip = precipCount > 0 ? roundTo(precipSum, 2) : null;
    const apiPrecip = apiDailyPrecipMap.get(localDate) ?? null;
    const effectivePrecip =
      precipCount >= 22 && hourlyPrecip !== null
        ? hourlyPrecip
        : apiPrecip !== null
          ? roundTo(apiPrecip, 2)
          : hourlyPrecip;

    return {
      localDate,
      minTemp: minTemp !== null ? roundTo(minTemp, 1) : null,
      maxTemp: maxTemp !== null ? roundTo(maxTemp, 1) : null,
      avgTemp: tempCount > 0 ? roundTo(tempSum / tempCount, 2) : null,
      avgHumidity: rhCount > 0 ? roundTo(rhSum / rhCount, 1) : null,
      precipitationSum: effectivePrecip,
      wetHours,
      rh90Hours,
      wetMeanTemp: wetTempCount > 0 ? roundTo(wetTempSum / wetTempCount, 2) : null,
      maxWindSpeed: maxWindSpeed !== null ? roundTo(maxWindSpeed, 1) : null,
      completenessPercent: roundTo((completeHours / 24) * 100, 1),
      isLwdIncomplete: unknownWetHours > 2 || completeHours < 20,
    };
  });
}

// ---------------------------------------------------------------------------
// MODEL 1: BLITECAST (Exact Wallin SV + Hyre + 7-day Spray Matrix from TDF)
// ---------------------------------------------------------------------------
function computeWallinSV(durationHours: number, meanTemp: number): number {
  const t = roundTo(meanTemp, 1);
  let kFactor: number | null = null;
  if (t >= 7.2 && t <= 11.6) kFactor = 4;
  else if (t >= 11.7 && t <= 15.0) kFactor = 3;
  else if (t >= 15.1 && t <= 26.6) kFactor = 2;
  if (kFactor === null || !Number.isFinite(durationHours) || durationHours <= 0) return 0;
  return Math.max(0, Math.floor((Math.floor(durationHours) - 1) / 3) - kFactor);
}

function evaluateBlitecastMatrix(last7DaysSV: number, last7DaysHyre: number): number {
  // Exact L9 function from Tomato Disease Forecaster
  const sv = Math.max(0, Math.floor(last7DaysSV));
  const hyre = Math.max(0, Math.min(7, Math.floor(last7DaysHyre)));
  const rainHeavy = hyre >= 5;
  if (rainHeavy) {
    if (sv <= 2) return -1;
    if (sv === 3) return 0;
    if (sv === 4) return 1;
    return 2;
  }
  if (sv <= 3) return -1;
  if (sv === 4) return 0;
  if (sv <= 6) return 1;
  return 2;
}

function runBlitecastModel(
  hourly: HourlyRecord[],
  daily: DailySummary[],
  accumulationStart: string,
  weekStart: string,
  weekEnd: string,
  confirmedLateBlightNearby: boolean
): {
  riskLevel: DiseaseRiskLevel;
  riskIndex: number | null;
  peakDates: string[];
  cumulativeSV: number;
  last7DaysSV: number;
  hyreDays: number;
  firstSignalReached: boolean;
  warnings: string[];
} {
  // 1. Identify continuous RH >= 90% periods (exact M9 logic)
  const svByDate = new Map<string, number>();
  let currentPeriod: HourlyRecord[] = [];
  let prevTs: number | null = null;

  const finalizePeriod = () => {
    if (currentPeriod.length === 0) return;
    let tempSum = 0;
    let tempCount = 0;
    for (const h of currentPeriod) {
      if (h.temperature !== null) {
        tempSum += h.temperature;
        tempCount += 1;
      }
    }
    if (tempCount > 0) {
      const sv = computeWallinSV(currentPeriod.length, tempSum / tempCount);
      const creditedDate = currentPeriod[currentPeriod.length - 1].localDate;
      if (
        compareIsoDate(creditedDate, accumulationStart) >= 0 &&
        compareIsoDate(creditedDate, weekEnd) <= 0
      ) {
        svByDate.set(creditedDate, (svByDate.get(creditedDate) || 0) + sv);
      }
    }
    currentPeriod = [];
  };

  for (const rec of hourly) {
    if (prevTs !== null && rec.timestampUtc - prevTs > 3660) {
      finalizePeriod();
    }
    if (rec.humidity !== null && rec.humidity >= 90) {
      currentPeriod.push(rec);
    } else {
      finalizePeriod();
    }
    prevTs = rec.timestampUtc;
  }
  finalizePeriod();

  // 2. Hyre rain-favorable days (exact P9 logic: 5d avgTemp < 25.5, 10d rain >= 30, minTemp >= 7.2)
  const dailyMap = new Map(daily.map((d) => [d.localDate, d]));
  const allDates = listIsoDates(accumulationStart, weekEnd);

  let cumulativeSV = 0;
  let cumulativeHyre = 0;
  let firstSignalReached = false;

  const series: Array<{
    localDate: string;
    dailySV: number;
    cumulativeSV: number;
    hyreFavorable: boolean;
    cumulativeHyre: number;
    last7DaysSV: number;
    last7DaysHyre: number;
    firstSignalActive: boolean;
    matrixLevel: number | null;
    incomplete: boolean;
  }> = [];

  for (let i = 0; i < allDates.length; i++) {
    const day = allDates[i];
    const dSummary = dailyMap.get(day);

    let t5Sum = 0;
    let t5Count = 0;
    for (let offset = -4; offset <= 0; offset++) {
      const prevD = dailyMap.get(addDaysIso(day, offset));
      if (prevD && prevD.avgTemp !== null) {
        t5Sum += prevD.avgTemp;
        t5Count += 1;
      }
    }
    const fiveDayAvgTemp = t5Count === 5 ? roundTo(t5Sum / 5, 2) : null;

    let r10Sum = 0;
    let r10Count = 0;
    for (let offset = -9; offset <= 0; offset++) {
      const prevD = dailyMap.get(addDaysIso(day, offset));
      if (prevD && prevD.precipitationSum !== null) {
        r10Sum += prevD.precipitationSum;
        r10Count += 1;
      }
    }
    const tenDayRain = r10Count === 10 ? roundTo(r10Sum, 2) : null;
    const minTemp = dSummary?.minTemp ?? null;

    const hyreIncomplete = fiveDayAvgTemp === null || tenDayRain === null || minTemp === null;
    const hyreFavorable =
      !hyreIncomplete && fiveDayAvgTemp < 25.5 && tenDayRain >= 30 && minTemp >= 7.2;

    if (hyreFavorable) cumulativeHyre += 1;

    const dailySV = svByDate.get(day) || 0;
    cumulativeSV += dailySV;

    let last7SV = dailySV;
    let last7Hyre = hyreFavorable ? 1 : 0;
    for (let j = Math.max(0, i - 6); j < i; j++) {
      last7SV += series[j].dailySV;
      if (series[j].hyreFavorable) last7Hyre += 1;
    }

    if (!firstSignalReached && (cumulativeSV >= 18 || cumulativeHyre >= 10)) {
      firstSignalReached = true;
    }

    const matrixLevel = firstSignalReached ? evaluateBlitecastMatrix(last7SV, last7Hyre) : null;

    series.push({
      localDate: day,
      dailySV,
      cumulativeSV,
      hyreFavorable,
      cumulativeHyre,
      last7DaysSV: last7SV,
      last7DaysHyre: last7Hyre,
      firstSignalActive: firstSignalReached,
      matrixLevel,
      incomplete: !dSummary || dSummary.completenessPercent < 75,
    });
  }

  const weekSeries = series.filter(
    (row) => compareIsoDate(row.localDate, weekStart) >= 0 && compareIsoDate(row.localDate, weekEnd) <= 0
  );
  const lastRow = weekSeries[weekSeries.length - 1] || series[series.length - 1];
  const peakDates: string[] = [];
  let maxMatrixLevel = -1;
  let anyHighDay = false;
  let anyModerateDay = false;

  for (const row of weekSeries) {
    if (row.matrixLevel !== null && row.matrixLevel > maxMatrixLevel) {
      maxMatrixLevel = row.matrixLevel;
    }
    const isHigh =
      confirmedLateBlightNearby ||
      row.firstSignalActive ||
      (row.matrixLevel !== null && row.matrixLevel >= 1);
    const isMod =
      row.matrixLevel === 0 || row.cumulativeSV >= 12 || row.cumulativeHyre >= 7;
    if (isHigh) {
      anyHighDay = true;
      if (row.dailySV > 0 || row.last7DaysSV >= 3 || confirmedLateBlightNearby) {
        peakDates.push(row.localDate);
      }
    } else if (isMod) {
      anyModerateDay = true;
    }
  }

  const incompleteWeekDays = weekSeries.filter((r) => r.incomplete).length;
  const warnings: string[] = [];
  if (incompleteWeekDays > 0) {
    warnings.push('Частково неповні погодинні дані для BLITECAST.');
  }

  let riskLevel: DiseaseRiskLevel = 'low';
  if (weekSeries.length > 0 && incompleteWeekDays === weekSeries.length) {
    riskLevel = 'unknown';
  } else if (confirmedLateBlightNearby || anyHighDay) {
    riskLevel = 'high';
  } else if (anyModerateDay) {
    riskLevel = 'moderate';
  }

  const riskIndex =
    riskLevel === 'unknown'
      ? null
      : confirmedLateBlightNearby
        ? 100
        : maxMatrixLevel >= 2
          ? 95
          : maxMatrixLevel === 1 || (lastRow?.firstSignalActive ?? false)
            ? 80
            : maxMatrixLevel === 0
              ? 55
              : Math.min(45, Math.round(((lastRow?.cumulativeSV ?? 0) / 18) * 45));

  return {
    riskLevel,
    riskIndex,
    peakDates: peakDates.length > 0 ? peakDates : riskLevel === 'high' ? [weekStart] : [],
    cumulativeSV: lastRow?.cumulativeSV ?? 0,
    last7DaysSV: lastRow?.last7DaysSV ?? 0,
    hyreDays: lastRow?.cumulativeHyre ?? 0,
    firstSignalReached,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// MODEL 2: TOM-CAST DSV (Exact 4-band matrix for Alternaria / Septoria / Anthracnose)
// ---------------------------------------------------------------------------
const TOMCAST_MATRIX: Array<{
  minTempC: number;
  maxTempC: number;
  ranges: Array<{ dsv: number; minHours: number; maxHours: number | null }>;
}> = [
  {
    minTempC: 13,
    maxTempC: 17,
    ranges: [
      { dsv: 0, minHours: 0, maxHours: 6 },
      { dsv: 1, minHours: 7, maxHours: 15 },
      { dsv: 2, minHours: 16, maxHours: 20 },
      { dsv: 3, minHours: 21, maxHours: null },
    ],
  },
  {
    minTempC: 18,
    maxTempC: 20,
    ranges: [
      { dsv: 0, minHours: 0, maxHours: 3 },
      { dsv: 1, minHours: 4, maxHours: 8 },
      { dsv: 2, minHours: 9, maxHours: 15 },
      { dsv: 3, minHours: 16, maxHours: 22 },
      { dsv: 4, minHours: 23, maxHours: null },
    ],
  },
  {
    minTempC: 21,
    maxTempC: 25,
    ranges: [
      { dsv: 0, minHours: 0, maxHours: 2 },
      { dsv: 1, minHours: 3, maxHours: 5 },
      { dsv: 2, minHours: 6, maxHours: 12 },
      { dsv: 3, minHours: 13, maxHours: 20 },
      { dsv: 4, minHours: 21, maxHours: null },
    ],
  },
  {
    minTempC: 26,
    maxTempC: 29,
    ranges: [
      { dsv: 0, minHours: 0, maxHours: 3 },
      { dsv: 1, minHours: 4, maxHours: 8 },
      { dsv: 2, minHours: 9, maxHours: 15 },
      { dsv: 3, minHours: 16, maxHours: 22 },
      { dsv: 4, minHours: 23, maxHours: null },
    ],
  },
];

function computeDailyDSV(wetHours: number, wetMeanTemp: number | null): number {
  if (wetHours <= 0 || wetMeanTemp === null || !Number.isFinite(wetMeanTemp)) return 0;
  const roundedT = Math.round(wetMeanTemp);
  if (roundedT < 13 || roundedT > 29) return 0;
  const band = TOMCAST_MATRIX.find((b) => roundedT >= b.minTempC && roundedT <= b.maxTempC);
  if (!band) return 0;
  for (const r of band.ranges) {
    if (wetHours >= r.minHours && (r.maxHours === null || wetHours <= r.maxHours)) {
      return r.dsv;
    }
  }
  return 0;
}

function runTomcastModel(
  daily: DailySummary[],
  accumulationStart: string,
  weekStart: string,
  weekEnd: string,
  priorCoveringSprayDates: string[],
  strategy: 'intensive' | 'standard' | 'less_intensive'
): {
  riskLevel: DiseaseRiskLevel;
  riskIndex: number;
  accumulatedDSV: number;
  weekDSV: number;
  threshold: number;
  peakDates: string[];
} {
  const thresholds = {
    intensive: { first: 35, subsequent: 15 },
    standard: { first: 35, subsequent: 20 },
    less_intensive: { first: 35, subsequent: 25 },
  }[strategy];

  const validPriorSprays = priorCoveringSprayDates
    .filter((d) => compareIsoDate(d, weekStart) < 0)
    .sort(compareIsoDate);
  const lastSprayBeforeWeek =
    validPriorSprays.length > 0 ? validPriorSprays[validPriorSprays.length - 1] : null;

  const threshold = lastSprayBeforeWeek ? thresholds.subsequent : thresholds.first;
  const cycleStart = lastSprayBeforeWeek ? addDaysIso(lastSprayBeforeWeek, 1) : accumulationStart;

  const dailyMap = new Map(daily.map((d) => [d.localDate, d]));
  const dates = listIsoDates(
    compareIsoDate(cycleStart, accumulationStart) > 0 ? cycleStart : accumulationStart,
    weekEnd
  );

  let accumulatedDSV = 0;
  let weekDSV = 0;
  const peakDates: string[] = [];

  for (const day of dates) {
    const d = dailyMap.get(day);
    const dsv = d ? computeDailyDSV(d.wetHours, d.wetMeanTemp) : 0;
    accumulatedDSV += dsv;
    if (compareIsoDate(day, weekStart) >= 0 && compareIsoDate(day, weekEnd) <= 0) {
      weekDSV += dsv;
      if (accumulatedDSV >= threshold || dsv >= 2) {
        peakDates.push(day);
      }
    }
  }

  let riskLevel: DiseaseRiskLevel = 'low';
  if (accumulatedDSV >= threshold) {
    riskLevel = 'high';
  } else if (accumulatedDSV >= Math.round(threshold * 0.7) || weekDSV >= 6) {
    riskLevel = 'moderate';
  }

  const riskIndex = Math.min(100, Math.round((accumulatedDSV / Math.max(1, threshold)) * 85));

  return {
    riskLevel,
    riskIndex,
    accumulatedDSV,
    weekDSV,
    threshold,
    peakDates: peakDates.length > 0 ? peakDates : riskLevel === 'high' ? [weekStart] : [],
  };
}

// ---------------------------------------------------------------------------
// MODEL 3: Bacterial Spot (Exact Marcuzzo, Fernandes & Becker 2009 / 2015)
// ---------------------------------------------------------------------------
function computeBacterialSpotDailySE(avgTemp: number | null, wetHours: number): number {
  if (avgTemp === null || !Number.isFinite(avgTemp) || wetHours <= 0) return 0;
  if (avgTemp <= 8 || avgTemp >= 32) return 0;
  const se =
    0.0001538 *
    Math.pow(avgTemp - 8, 2.4855647) *
    Math.pow(32 - avgTemp, 0.7091962) *
    (0.64289 / (1 + 21.26122 * Math.exp(-0.12435 * wetHours)));
  if (!Number.isFinite(se) || se < 0) return 0;
  return roundTo(se, 6);
}

function runBacterialSpotModel(
  daily: DailySummary[],
  accumulationStart: string,
  weekStart: string,
  weekEnd: string,
  priorBactericideDates: string[]
): {
  riskLevel: DiseaseRiskLevel;
  riskIndex: number;
  cycleSE: number;
  threshold: number;
  peakDates: string[];
} {
  const threshold = 0.15;
  const prior = priorBactericideDates
    .filter((d) => compareIsoDate(d, weekStart) < 0)
    .sort(compareIsoDate);
  const lastSpray = prior.length > 0 ? prior[prior.length - 1] : null;
  const cycleStart = lastSpray ? addDaysIso(lastSpray, 1) : accumulationStart;

  const dailyMap = new Map(daily.map((d) => [d.localDate, d]));
  const dates = listIsoDates(
    compareIsoDate(cycleStart, accumulationStart) > 0 ? cycleStart : accumulationStart,
    weekEnd
  );

  let cycleSE = 0;
  const peakDates: string[] = [];

  for (const day of dates) {
    const d = dailyMap.get(day);
    const se = d ? computeBacterialSpotDailySE(d.avgTemp, d.wetHours) : 0;
    cycleSE = roundTo(cycleSE + se, 6);
    if (
      compareIsoDate(day, weekStart) >= 0 &&
      compareIsoDate(day, weekEnd) <= 0 &&
      (cycleSE >= threshold || se >= 0.04)
    ) {
      peakDates.push(day);
    }
  }

  let riskLevel: DiseaseRiskLevel = 'low';
  if (cycleSE >= threshold) riskLevel = 'high';
  else if (cycleSE >= threshold * 0.65) riskLevel = 'moderate';

  const riskIndex = Math.min(100, Math.round((cycleSE / threshold) * 85));
  return { riskLevel, riskIndex, cycleSE, threshold, peakDates };
}

// ---------------------------------------------------------------------------
// MODELS 4–7: Exact 48h Rolling-Window Models (Bacterial Speck, Botrytis, Leaf Mold, Powdery Mildew)
// ---------------------------------------------------------------------------
function run48hWindowModels(params: {
  hourly: HourlyRecord[];
  weekStart: string;
  weekEnd: string;
  cultivationType: 'open_field' | 'greenhouse';
  cropStage?: string;
  overheadIrrigation?: boolean;
}) {
  const { hourly, weekStart, weekEnd, cultivationType, cropStage, overheadIrrigation } = params;
  const filtered = hourly.filter((h) => compareIsoDate(h.localDate, weekEnd) <= 0);
  const isReproductiveStage = /цвіт|плід|плод|flower|fruit/i.test(cropStage || '');

  const flags = filtered.map((h) => {
    const t = h.temperature;
    const rh = h.humidity;
    const rainSplash = (h.rain ?? h.precipitation ?? 0) >= 0.5;
    const isCondensation =
      h.dewPointDepression !== null && Number.isFinite(h.dewPointDepression) && h.dewPointDepression <= 1.8;
    const isWet = h.leafWetnessState === 'wet';

    const speckFav = t !== null && t >= 13 && t <= 25 && (isWet || rainSplash);
    const speckSplash = t !== null && t >= 13 && t <= 25 && rainSplash;
    const botrytisFav = t !== null && t >= 18 && t <= 24 && (isWet || isCondensation);
    const leafMoldFav = t !== null && rh !== null && rh >= 85 && t >= 20 && t <= 25;
    const powderyFav = t !== null && rh !== null && t >= 15 && t <= 30 && rh >= 40 && rh <= 85;

    return {
      ts: h.timestampUtc,
      localDate: h.localDate,
      speckFav,
      speckSplash,
      botrytisFav,
      leafMoldFav,
      powderyFav,
    };
  });

  const countWindow = (
    idx: number,
    hours: number,
    prop: 'speckFav' | 'speckSplash' | 'botrytisFav' | 'leafMoldFav' | 'powderyFav'
  ): number => {
    const minTs = flags[idx].ts - (hours - 1) * 3600;
    let count = 0;
    for (let j = idx; j >= 0 && flags[j].ts >= minTs; j--) {
      if (flags[j][prop]) count += 1;
    }
    return count;
  };

  const speckThreshold = overheadIrrigation ? Math.max(4, Math.round(10 * 0.75)) : 10;
  const botrytisThreshold = 10;
  const leafMoldThreshold = 12;
  const powderyThreshold = isReproductiveStage ? Math.max(6, Math.round(16 * 0.85)) : 16;

  let peakSpeck48 = 0;
  let peakSpeckSplash72 = 0;
  let peakBotrytis48 = 0;
  let peakLeafMold48 = 0;
  let peakPowdery48 = 0;

  const speckPeakDates = new Set<string>();
  const botrytisPeakDates = new Set<string>();
  const leafMoldPeakDates = new Set<string>();
  const powderyPeakDates = new Set<string>();

  for (let i = 0; i < flags.length; i++) {
    if (compareIsoDate(flags[i].localDate, weekStart) < 0) continue;
    const s48 = countWindow(i, 48, 'speckFav');
    const sSp72 = countWindow(i, 72, 'speckSplash');
    const b48 = countWindow(i, 48, 'botrytisFav');
    const lm48 = countWindow(i, 48, 'leafMoldFav');
    const pm48 = countWindow(i, 48, 'powderyFav');

    if (s48 > peakSpeck48) peakSpeck48 = s48;
    if (sSp72 > peakSpeckSplash72) peakSpeckSplash72 = sSp72;
    if (b48 > peakBotrytis48) peakBotrytis48 = b48;
    if (lm48 > peakLeafMold48) peakLeafMold48 = lm48;
    if (pm48 > peakPowdery48) peakPowdery48 = pm48;

    if (s48 >= speckThreshold) speckPeakDates.add(flags[i].localDate);
    if (b48 >= botrytisThreshold) botrytisPeakDates.add(flags[i].localDate);
    if (lm48 >= leafMoldThreshold) leafMoldPeakDates.add(flags[i].localDate);
    if (pm48 >= powderyThreshold) powderyPeakDates.add(flags[i].localDate);
  }

  const speckLevel: DiseaseRiskLevel =
    peakSpeck48 >= speckThreshold ||
    (peakSpeck48 >= Math.round(speckThreshold * 0.75) && (peakSpeckSplash72 > 0 || overheadIrrigation))
      ? 'high'
      : peakSpeck48 >= Math.round(speckThreshold * 0.45) || overheadIrrigation
        ? 'moderate'
        : 'low';

  const botrytisLevel: DiseaseRiskLevel =
    peakBotrytis48 >= botrytisThreshold
      ? 'high'
      : peakBotrytis48 >= Math.round(botrytisThreshold * 0.5)
        ? 'moderate'
        : 'low';

  const leafMoldLevel: DiseaseRiskLevel =
    peakLeafMold48 >= leafMoldThreshold
      ? 'high'
      : peakLeafMold48 >= Math.round(leafMoldThreshold * 0.5)
        ? 'moderate'
        : 'low';

  const powderyLevel: DiseaseRiskLevel =
    peakPowdery48 >= powderyThreshold
      ? 'high'
      : peakPowdery48 >= Math.round(powderyThreshold * 0.55)
        ? 'moderate'
        : 'low';

  const greenhouseNote =
    cultivationType === 'greenhouse'
      ? ['Теплиця: оцінка базується на зовнішніх метеоданих без внутрішніх сенсорів мікроклімату.']
      : [];

  return {
    bacterialSpeck: {
      riskLevel: speckLevel,
      riskIndex: Math.min(100, Math.round((peakSpeck48 / speckThreshold) * 85)),
      peak48h: peakSpeck48,
      threshold: speckThreshold,
      peakDates: Array.from(speckPeakDates).sort(compareIsoDate),
      warnings: greenhouseNote,
    },
    botrytis: {
      riskLevel: botrytisLevel,
      riskIndex: Math.min(100, Math.round((peakBotrytis48 / botrytisThreshold) * 85)),
      peak48h: peakBotrytis48,
      threshold: botrytisThreshold,
      peakDates: Array.from(botrytisPeakDates).sort(compareIsoDate),
      warnings: greenhouseNote,
    },
    leafMold: {
      riskLevel: leafMoldLevel,
      riskIndex: Math.min(100, Math.round((peakLeafMold48 / leafMoldThreshold) * 85)),
      peak48h: peakLeafMold48,
      threshold: leafMoldThreshold,
      peakDates: Array.from(leafMoldPeakDates).sort(compareIsoDate),
      warnings: greenhouseNote,
    },
    powderyMildew: {
      riskLevel: powderyLevel,
      riskIndex: Math.min(100, Math.round((peakPowdery48 / powderyThreshold) * 85)),
      peak48h: peakPowdery48,
      threshold: powderyThreshold,
      peakDates: Array.from(powderyPeakDates).sort(compareIsoDate),
      warnings: greenhouseNote,
    },
  };
}

// ---------------------------------------------------------------------------
// Product-to-Disease Spectrum Matching (Verified Catalog + Explicit Controls)
// ---------------------------------------------------------------------------
export function doesProductCoverTomatoDisease(
  product: ForecasterTreatmentProductInput,
  disease: TomatoDiseaseKey
): boolean {
  if (product.applicationType === 'soil') return false;

  const catalogEntry = findTomatoForecasterCatalogEntry(product.productName);
  if (catalogEntry) {
    return catalogEntry.targetDiseases.includes(disease);
  }

  // Fallback to explicit product spectrum metadata already stored in Crop Protection
  const c = product.controls;
  const r = product.rotDetails;
  if (!c) return false;

  switch (disease) {
    case 'Phytophthora infestans':
      return Boolean(c.phytophthora);
    case 'Xanthomonas campestris':
    case 'Pseudomonas syringae pv. tomato':
      return Boolean(c.bacteriosis);
    case 'Alternaria solani':
      return Boolean(r?.alternaria ?? c.rots);
    case 'Septoria lycopersici':
      return Boolean(r?.septoria ?? c.rots);
    case 'Colletotrichum spp.':
      return Boolean(r?.anthracnose ?? c.rots);
    case 'Botrytis cinerea':
      return Boolean(r?.grayMold);
    case 'Passalora fulva':
      return Boolean(r?.cladosporium);
    case 'Leveillula taurica':
      return Boolean(r?.powderyMildew);
    default:
      return false;
  }
}

// ---------------------------------------------------------------------------
// Residual Protection & Rainfastness Analysis (Exact TDF hC + Rain Check)
// ---------------------------------------------------------------------------
function evaluateResidualForDisease(params: {
  disease: TomatoDiseaseKey;
  priorTreatments: ForecasterTreatmentInput[];
  plannedWeekTreatments: ForecasterTreatmentInput[];
  hourly: HourlyRecord[];
  weekStart: string;
  weekEnd: string;
  riskLevel: DiseaseRiskLevel;
  peakDates: string[];
}): {
  residualStatus: DiseaseRiskEvaluation['residualStatus'];
  residualRemainingDaysAtWeekStart: number | null;
  lastCoveringApplicationDate: string | null;
  lastCoveringProductName: string | null;
  rainfastnessCompromised: boolean;
  postSprayRainMm: number | null;
  coveredByPlannedWeek: boolean;
  unprotectedDaysInWeek: string[];
  unprotectedHoursInWeek: number;
  warnings: string[];
} {
  const {
    disease,
    priorTreatments,
    plannedWeekTreatments,
    hourly,
    weekStart,
    weekEnd,
    riskLevel,
    peakDates,
  } = params;

  const coveringPrior: Array<{
    dateISO: string;
    productName: string;
    expectedProtectionDays: number | null;
    rainfastnessHours: number | null;
    isExecuted: boolean;
  }> = [];

  for (const tr of priorTreatments) {
    if (tr.isCancelled) continue;
    if (compareIsoDate(tr.dateISO, weekStart) >= 0) continue;
    for (const p of tr.products) {
      if (!doesProductCoverTomatoDisease(p, disease)) continue;
      const catalog = findTomatoForecasterCatalogEntry(p.productName);
      coveringPrior.push({
        dateISO: tr.dateISO,
        productName: p.productName,
        expectedProtectionDays: catalog ? catalog.expectedProtectionDays : null,
        rainfastnessHours: catalog ? catalog.rainfastnessHours : null,
        isExecuted: tr.status === 'executed' || tr.status === 'executed_modified',
      });
    }
  }

  coveringPrior.sort((a, b) => compareIsoDate(a.dateISO, b.dateISO));
  const latestPrior = coveringPrior.length > 0 ? coveringPrior[coveringPrior.length - 1] : null;

  const coveringPlannedDates = plannedWeekTreatments
    .filter((tr) => !tr.isCancelled && tr.products.some((p) => doesProductCoverTomatoDisease(p, disease)))
    .map((tr) => tr.dateISO)
    .sort(compareIsoDate);
  const coveredByPlannedWeek = coveringPlannedDates.length > 0;

  const warnings: string[] = [];
  let residualStatus: DiseaseRiskEvaluation['residualStatus'] = 'no_application';
  let remainingAtStart: number | null = null;
  let rainfastnessCompromised = false;
  let postSprayRainMm: number | null = null;
  let protectionEndDate: string | null = null;

  if (latestPrior) {
    const daysSince = Math.max(0, diffDaysIso(weekStart, latestPrior.dateISO));
    // Check rainfastness & total rain since application date
    const sprayDayHours = hourly.filter((h) => h.localDate === latestPrior.dateISO);
    const rainfastHrs = latestPrior.rainfastnessHours ?? 2;
    // Assume morning spray window (08:00) if exact hour not logged
    const rainWindowStartHour = 8;
    const rainDuringRainfastness = sprayDayHours.some(
      (h) =>
        h.localHour >= rainWindowStartHour &&
        h.localHour < rainWindowStartHour + rainfastHrs &&
        (h.rain ?? h.precipitation ?? 0) >= 0.5
    );
    rainfastnessCompromised = rainDuringRainfastness;

    let rainSum = 0;
    let rainHoursFound = 0;
    for (const h of hourly) {
      if (
        compareIsoDate(h.localDate, latestPrior.dateISO) >= 0 &&
        compareIsoDate(h.localDate, weekStart) <= 0 &&
        h.precipitation !== null
      ) {
        rainSum += h.precipitation;
        rainHoursFound += 1;
      }
    }
    postSprayRainMm = rainHoursFound > 0 ? roundTo(rainSum, 1) : null;

    if (latestPrior.expectedProtectionDays === null) {
      residualStatus = 'unknown_duration';
      remainingAtStart = null;
      warnings.push(
        `Для препарату «${latestPrior.productName}» відсутня підтверджена етикетна тривалість захисної дії в каталозі.`
      );
    } else {
      const remaining = roundTo(latestPrior.expectedProtectionDays - daysSince, 1);
      if (rainfastnessCompromised) {
        residualStatus = 'expired';
        remainingAtStart = 0;
        warnings.push(
          `Опади під час дощостійкості (${rainfastHrs} год) після обробки ${latestPrior.dateISO} («${latestPrior.productName}») могли знизити захист.`
        );
      } else if (remaining <= 0) {
        residualStatus = 'expired';
        remainingAtStart = 0;
      } else {
        const approachingWindow = Math.min(2, Math.max(1, Math.ceil(latestPrior.expectedProtectionDays * 0.25)));
        residualStatus = remaining <= approachingWindow ? 'approaching_end' : 'active';
        remainingAtStart = remaining;
        protectionEndDate = addDaysIso(
          latestPrior.dateISO,
          Math.round(latestPrior.expectedProtectionDays)
        );
      }
      if (postSprayRainMm !== null && postSprayRainMm >= 25) {
        warnings.push(
          `Після обробки ${latestPrior.dateISO} випало ${postSprayRainMm} мм опадів — можливе прискорене змивання.`
        );
      }
    }
  }

  // Compute unprotected days within selected week when disease risk is moderate or high
  const weekDates = listIsoDates(weekStart, weekEnd);
  const unprotectedDaysInWeek: string[] = [];
  const plannedSprayCoverageEnd =
    coveringPlannedDates.length > 0 ? addDaysIso(coveringPlannedDates[0], 7) : null;

  if (riskLevel === 'high' || riskLevel === 'moderate') {
    const elevatedSet = new Set(peakDates.length > 0 ? peakDates : weekDates);
    for (const day of weekDates) {
      const coveredByPrior =
        !rainfastnessCompromised &&
        protectionEndDate !== null &&
        compareIsoDate(day, protectionEndDate) <= 0;
      const coveredByThisWeek =
        coveringPlannedDates.length > 0 &&
        compareIsoDate(day, coveringPlannedDates[0]) >= 0 &&
        (plannedSprayCoverageEnd === null || compareIsoDate(day, plannedSprayCoverageEnd) <= 0);

      if (!coveredByPrior && !coveredByThisWeek && (riskLevel === 'high' || elevatedSet.has(day))) {
        unprotectedDaysInWeek.push(day);
      }
    }
  }

  return {
    residualStatus,
    residualRemainingDaysAtWeekStart: remainingAtStart,
    lastCoveringApplicationDate: latestPrior?.dateISO ?? null,
    lastCoveringProductName: latestPrior?.productName ?? null,
    rainfastnessCompromised,
    postSprayRainMm,
    coveredByPlannedWeek,
    unprotectedDaysInWeek,
    unprotectedHoursInWeek: unprotectedDaysInWeek.length * 24,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Daily Spray Weather Windows (Exact TDF b9 rules: 10..28°C, wind <= 15 km/h, precip = 0)
// ---------------------------------------------------------------------------
function buildDailySprayWindows(
  hourly: HourlyRecord[],
  windowStart: string,
  windowEnd: string,
  weekStart: string,
  weekEnd: string
): DailySprayWindowSummary[] {
  const byDate = new Map<string, HourlyRecord[]>();
  for (const h of hourly) {
    if (compareIsoDate(h.localDate, windowStart) < 0 || compareIsoDate(h.localDate, windowEnd) > 0) {
      continue;
    }
    const arr = byDate.get(h.localDate) || [];
    arr.push(h);
    byDate.set(h.localDate, arr);
  }

  return listIsoDates(windowStart, windowEnd).map((localDate) => {
    const hours = byDate.get(localDate) || [];
    const suitableHours: string[] = [];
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
      if (h.windSpeed !== null) {
        if (maxWind === null || h.windSpeed > maxWind) maxWind = h.windSpeed;
        if (h.windSpeed > 15) highWindHours += 1;
      }
      if (h.temperature !== null) {
        if (minTemp === null || h.temperature < minTemp) minTemp = h.temperature;
        if (maxTemp === null || h.temperature > maxTemp) maxTemp = h.temperature;
        if (h.temperature < 10 || h.temperature > 28) tempOutOfRangeHours += 1;
      }
      if (
        h.temperature !== null &&
        h.windSpeed !== null &&
        h.precipitation !== null &&
        h.temperature >= 10 &&
        h.temperature <= 28 &&
        h.windSpeed <= 15 &&
        h.precipitation === 0
      ) {
        suitableHours.push(h.localTimeLabel);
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
        compareIsoDate(localDate, weekStart) >= 0 && compareIsoDate(localDate, weekEnd) <= 0,
      suitableHours,
      suitableHoursCount: suitableHours.length,
      isSprayable: suitableHours.length >= 3,
      precipitationMm: precipCount > 0 ? roundTo(precipSum, 1) : null,
      maxWindKmh: maxWind !== null ? roundTo(maxWind, 1) : null,
      minTempC: minTemp !== null ? roundTo(minTemp, 1) : null,
      maxTempC: maxTemp !== null ? roundTo(maxTemp, 1) : null,
      limitingReasonsUK,
    };
  });
}

// ---------------------------------------------------------------------------
// Main Evaluation Orchestrator
// ---------------------------------------------------------------------------
export async function evaluateWeeklyScheduleWithTomatoForecaster(
  req: TomatoForecasterEvaluateRequest
): Promise<TomatoForecasterEvaluateResponse> {
  const evaluatedAt = new Date().toISOString();
  const timeZone =
    req.timezone && IANA_TZ_RE.test(req.timezone.trim()) ? req.timezone.trim() : 'Europe/Kyiv';
  const fieldToday = getFieldTodayIso(timeZone);
  const forecastHorizonLimitDate = addDaysIso(fieldToday, MAX_FORECAST_HORIZON_DAYS);

  const cultivationType: 'open_field' | 'greenhouse' =
    req.cultivationType === 'greenhouse' ? 'greenhouse' : 'open_field';

  const makeInsufficient = (
    reasons: string[],
    analysisMode: ForecasterAnalysisMode = 'forecast'
  ): TomatoForecasterEvaluateResponse => ({
    status: 'insufficient_data',
    statusLabelUK: 'Недостатньо даних для оцінювання.',
    analysisMode,
    modelSource: 'Tomato Disease Forecaster (Harvest Consulting)',
    evaluatedAt,
    fieldToday,
    timezone: timeZone,
    weekStart: req.weekStart,
    weekEnd: req.weekEnd,
    lookbackStart: req.weekStart,
    forecastHorizonLimitDate,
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

  // 1. Validate coordinates & dates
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

  if (!isValidIsoDate(req.weekStart) || !isValidIsoDate(req.weekEnd)) {
    return makeInsufficient(['Некоректні дати початку або завершення вибраного тижня.']);
  }

  if (compareIsoDate(req.weekEnd, req.weekStart) < 0 || diffDaysIso(req.weekEnd, req.weekStart) > 14) {
    return makeInsufficient(['Обраний діапазон тижня має некоректну тривалість.']);
  }

  // 2. Determine forecast vs retrospective mode & check 16-day Open-Meteo horizon
  const analysisMode: ForecasterAnalysisMode =
    compareIsoDate(req.weekEnd, fieldToday) < 0 ? 'retrospective' : 'forecast';

  if (
    analysisMode === 'forecast' &&
    (compareIsoDate(req.weekStart, forecastHorizonLimitDate) > 0 ||
      compareIsoDate(req.weekEnd, forecastHorizonLimitDate) > 0)
  ) {
    return makeInsufficient(
      [
        `Вибраний тиждень (${req.weekStart} — ${req.weekEnd}) виходить за межі доступного 16-денного погодного прогнозу (до ${forecastHorizonLimitDate}). Достовірне прогнозне оцінювання неможливе.`,
      ],
      'forecast'
    );
  }

  // 3. Determine required historical lookback start before weekStart (for BLITECAST, TOM-CAST & Bacterial Spot)
  const defaultLookback = addDaysIso(req.weekStart, -HISTORICAL_LOOKBACK_DEFAULT_DAYS);
  const earliestAllowedLookback = addDaysIso(req.weekEnd, -HISTORICAL_LOOKBACK_MAX_DAYS);
  let lookbackStart = defaultLookback;
  if (req.plantingDate && isValidIsoDate(req.plantingDate)) {
    if (compareIsoDate(req.plantingDate, req.weekStart) < 0) {
      lookbackStart =
        compareIsoDate(req.plantingDate, earliestAllowedLookback) > 0
          ? req.plantingDate
          : earliestAllowedLookback;
    }
  }
  // Ensure at least 14 days lookback for Hyre 10-day rainfall + 48h/72h windows
  const minLookback = addDaysIso(req.weekStart, -14);
  if (compareIsoDate(lookbackStart, minLookback) > 0) {
    lookbackStart = minLookback;
  }

  // Fetch +2 buffer days after weekEnd (within forecast horizon) to evaluate adjacent-day spray windows
  const desiredEndWithBuffer = addDaysIso(req.weekEnd, 2);
  const weatherFetchEnd =
    analysisMode === 'forecast' && compareIsoDate(desiredEndWithBuffer, forecastHorizonLimitDate) > 0
      ? forecastHorizonLimitDate
      : desiredEndWithBuffer;

  const { hourly, apiDailyPrecipMap } = await fetchCombinedWeather({
    latitude: req.latitude,
    longitude: req.longitude,
    timeZone,
    startDate: lookbackStart,
    endDate: weatherFetchEnd,
    fieldToday,
  });

  const daily = aggregateDailySummaries(hourly, apiDailyPrecipMap);
  const weekDaily = daily.filter(
    (d) => compareIsoDate(d.localDate, req.weekStart) >= 0 && compareIsoDate(d.localDate, req.weekEnd) <= 0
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
      analysisMode
    );
  }

  // 4. Normalize prior treatment history & selected-week treatments
  const allHistory = (req.treatmentHistory || []).filter(
    (t) => !t.isCancelled && isValidIsoDate(t.dateISO)
  );
  const priorHistory = allHistory.filter((t) => compareIsoDate(t.dateISO, req.weekStart) < 0);
  const weekTreatments = (req.plannedTreatments || []).filter(
    (t) => !t.isCancelled && isValidIsoDate(t.dateISO)
  );

  // In retrospective mode, evaluate factual executed history vs modeled pressure
  const effectiveWeekTreatments =
    analysisMode === 'retrospective'
      ? weekTreatments.filter((t) => t.status === 'executed' || t.status === 'executed_modified')
      : weekTreatments;

  const priorTomcastSprayDates = priorHistory
    .filter((tr) =>
      tr.products.some(
        (p) =>
          doesProductCoverTomatoDisease(p, 'Alternaria solani') ||
          doesProductCoverTomatoDisease(p, 'Septoria lycopersici')
      )
    )
    .map((tr) => tr.dateISO);

  const priorBactericideDates = priorHistory
    .filter((tr) =>
      tr.products.some((p) => doesProductCoverTomatoDisease(p, 'Xanthomonas campestris'))
    )
    .map((tr) => tr.dateISO);

  // 5. Execute all 7 exact Tomato Disease Forecaster mathematical models
  const blitecast = runBlitecastModel(
    hourly,
    daily,
    lookbackStart,
    req.weekStart,
    req.weekEnd,
    Boolean(req.confirmedLateBlightNearby)
  );

  const tomcast = runTomcastModel(
    daily,
    lookbackStart,
    req.weekStart,
    req.weekEnd,
    priorTomcastSprayDates,
    req.tomcastStrategy || 'intensive'
  );

  const bacterialSpot = runBacterialSpotModel(
    daily,
    lookbackStart,
    req.weekStart,
    req.weekEnd,
    priorBactericideDates
  );

  const windows48 = run48hWindowModels({
    hourly,
    weekStart: req.weekStart,
    weekEnd: req.weekEnd,
    cultivationType,
    cropStage: req.cropStage,
    overheadIrrigation: req.overheadIrrigation,
  });

  // 6. Combine disease risk + residual protection + unprotected intervals
  const rawDiseaseInputs: Array<{
    disease: TomatoDiseaseKey;
    riskLevel: DiseaseRiskLevel;
    riskIndex: number | null;
    peakDates: string[];
    metricLabelUK: string;
    metricValue: string;
    thresholdLabelUK: string;
    warnings: string[];
  }> = [
    {
      disease: 'Phytophthora infestans',
      riskLevel: blitecast.riskLevel,
      riskIndex: blitecast.riskIndex,
      peakDates: blitecast.peakDates,
      metricLabelUK: 'Накопичено SV / 7-дн. SV / Hyre',
      metricValue: `${blitecast.cumulativeSV} SV (${blitecast.last7DaysSV} за 7 дн.) · Hyre ${blitecast.hyreDays} дн.`,
      thresholdLabelUK: 'Поріг 1-го сигналу: 18 SV або 10 дн. Hyre',
      warnings: blitecast.warnings,
    },
    {
      disease: 'Alternaria solani',
      riskLevel: tomcast.riskLevel,
      riskIndex: tomcast.riskIndex,
      peakDates: tomcast.peakDates,
      metricLabelUK: 'Накопичений DSV (тиждень)',
      metricValue: `${tomcast.accumulatedDSV} DSV (+${tomcast.weekDSV} за тиж.)`,
      thresholdLabelUK: `Поріг TOM-CAST: ${tomcast.threshold} DSV`,
      warnings: [],
    },
    {
      disease: 'Septoria lycopersici',
      riskLevel: tomcast.riskLevel,
      riskIndex: tomcast.riskIndex,
      peakDates: tomcast.peakDates,
      metricLabelUK: 'Накопичений DSV (тиждень)',
      metricValue: `${tomcast.accumulatedDSV} DSV (+${tomcast.weekDSV} за тиж.)`,
      thresholdLabelUK: `Поріг TOM-CAST: ${tomcast.threshold} DSV`,
      warnings: [],
    },
    {
      disease: 'Colletotrichum spp.',
      riskLevel: tomcast.riskLevel,
      riskIndex: tomcast.riskIndex,
      peakDates: tomcast.peakDates,
      metricLabelUK: 'Накопичений DSV (тиждень)',
      metricValue: `${tomcast.accumulatedDSV} DSV (+${tomcast.weekDSV} за тиж.)`,
      thresholdLabelUK: `Поріг TOM-CAST: ${tomcast.threshold} DSV`,
      warnings: [],
    },
    {
      disease: 'Xanthomonas campestris',
      riskLevel: bacterialSpot.riskLevel,
      riskIndex: bacterialSpot.riskIndex,
      peakDates: bacterialSpot.peakDates,
      metricLabelUK: 'Накопичений SE (Marcuzzo)',
      metricValue: `${bacterialSpot.cycleSE.toFixed(3)} SE`,
      thresholdLabelUK: `Поріг: ${bacterialSpot.threshold.toFixed(2)} SE`,
      warnings: [],
    },
    {
      disease: 'Pseudomonas syringae pv. tomato',
      riskLevel: windows48.bacterialSpeck.riskLevel,
      riskIndex: windows48.bacterialSpeck.riskIndex,
      peakDates: windows48.bacterialSpeck.peakDates,
      metricLabelUK: 'Пік сприятливих годин (48 год)',
      metricValue: `${windows48.bacterialSpeck.peak48h} год`,
      thresholdLabelUK: `Поріг: ${windows48.bacterialSpeck.threshold} год / 48 год`,
      warnings: windows48.bacterialSpeck.warnings,
    },
    {
      disease: 'Botrytis cinerea',
      riskLevel: windows48.botrytis.riskLevel,
      riskIndex: windows48.botrytis.riskIndex,
      peakDates: windows48.botrytis.peakDates,
      metricLabelUK: 'Пік вологості 18–24 °C (48 год)',
      metricValue: `${windows48.botrytis.peak48h} год`,
      thresholdLabelUK: `Поріг: ${windows48.botrytis.threshold} год / 48 год`,
      warnings: windows48.botrytis.warnings,
    },
    {
      disease: 'Passalora fulva',
      riskLevel: windows48.leafMold.riskLevel,
      riskIndex: windows48.leafMold.riskIndex,
      peakDates: windows48.leafMold.peakDates,
      metricLabelUK: 'Пік RH ≥ 85%, 20–25 °C (48 год)',
      metricValue: `${windows48.leafMold.peak48h} год`,
      thresholdLabelUK: `Поріг: ${windows48.leafMold.threshold} год / 48 год`,
      warnings: windows48.leafMold.warnings,
    },
    {
      disease: 'Leveillula taurica',
      riskLevel: windows48.powderyMildew.riskLevel,
      riskIndex: windows48.powderyMildew.riskIndex,
      peakDates: windows48.powderyMildew.peakDates,
      metricLabelUK: 'Пік 15–30 °C, RH 40–85% (48 год)',
      metricValue: `${windows48.powderyMildew.peak48h} год`,
      thresholdLabelUK: `Поріг: ${windows48.powderyMildew.threshold} год / 48 год`,
      warnings: windows48.powderyMildew.warnings,
    },
  ];

  const diseaseRisks: DiseaseRiskEvaluation[] = rawDiseaseInputs.map((item) => {
    const meta = getTomatoDiseaseMeta(item.disease);
    const residual = evaluateResidualForDisease({
      disease: item.disease,
      priorTreatments: priorHistory,
      plannedWeekTreatments: effectiveWeekTreatments,
      hourly,
      weekStart: req.weekStart,
      weekEnd: req.weekEnd,
      riskLevel: item.riskLevel,
      peakDates: item.peakDates,
    });

    return {
      disease: item.disease,
      nameUK: meta.nameUK,
      nameEN: meta.nameEN,
      modelName: meta.modelName,
      scientificTier: meta.scientificTier,
      riskLevel: item.riskLevel,
      riskIndex: item.riskIndex,
      peakDates: item.peakDates,
      metricLabelUK: item.metricLabelUK,
      metricValue: item.metricValue,
      thresholdLabelUK: item.thresholdLabelUK,
      residualStatus: residual.residualStatus,
      residualRemainingDaysAtWeekStart: residual.residualRemainingDaysAtWeekStart,
      lastCoveringApplicationDate: residual.lastCoveringApplicationDate,
      lastCoveringProductName: residual.lastCoveringProductName,
      rainfastnessCompromised: residual.rainfastnessCompromised,
      postSprayRainMm: residual.postSprayRainMm,
      coveredByPlannedWeek: residual.coveredByPlannedWeek,
      unprotectedDaysInWeek: residual.unprotectedDaysInWeek,
      unprotectedHoursInWeek: residual.unprotectedHoursInWeek,
      warnings: [...item.warnings, ...residual.warnings],
    };
  });

  // 7. Daily spray windows across [weekStart - 2 .. weatherFetchEnd]
  const sprayWindowStart =
    compareIsoDate(addDaysIso(req.weekStart, -2), lookbackStart) >= 0
      ? addDaysIso(req.weekStart, -2)
      : lookbackStart;
  const dailySprayWindows = buildDailySprayWindows(
    hourly,
    sprayWindowStart,
    weatherFetchEnd,
    req.weekStart,
    req.weekEnd
  );
  const sprayWindowMap = new Map(dailySprayWindows.map((w) => [w.localDate, w]));

  // 8. Timing assessment of planned treatments in the selected week
  const highRiskDiseases = diseaseRisks.filter((d) => d.riskLevel === 'high');
  const earliestHighPeakDate = highRiskDiseases
    .flatMap((d) => d.peakDates)
    .sort(compareIsoDate)[0] || null;

  const timingAssessment: TimingAssessmentItem[] = weekTreatments.map((tr) => {
    const win = sprayWindowMap.get(tr.dateISO);
    const hasFungicides = tr.products.some((p) =>
      TOMATO_FORECASTER_DISEASES.some((d) => doesProductCoverTomatoDisease(p, d.key))
    );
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
      compareIsoDate(tr.dateISO, earliestHighPeakDate) > 1 &&
      highRiskDiseases.some(
        (d) =>
          d.unprotectedDaysInWeek.length >= 2 &&
          d.unprotectedDaysInWeek.some((ud) => compareIsoDate(ud, tr.dateISO) < 0)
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

  // 9. Spectrum assessment for every moderate/high risk disease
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

  // 10. Unprotected summary & final evaluation verdict
  const unprotectedDatesSet = new Set<string>();
  const affectedDiseases: TomatoDiseaseKey[] = [];
  for (const d of diseaseRisks) {
    if (d.unprotectedDaysInWeek.length > 0) {
      affectedDiseases.push(d.disease);
      d.unprotectedDaysInWeek.forEach((dt) => unprotectedDatesSet.add(dt));
    }
  }
  const unprotectedDates = Array.from(unprotectedDatesSet).sort(compareIsoDate);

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

  const rainfastAlerts = diseaseRisks.filter((d) => d.rainfastnessCompromised && d.riskLevel !== 'low');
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
  const weekWetHours = weekDaily.reduce((acc, d) => acc + d.wetHours, 0);
  const weekMaxWindKmh = weekDaily.reduce<number | null>(
    (acc, d) =>
      d.maxWindSpeed === null ? acc : acc === null ? d.maxWindSpeed : Math.max(acc, d.maxWindSpeed),
    null
  );

  return {
    status,
    statusLabelUK,
    analysisMode,
    modelSource: 'Tomato Disease Forecaster (Harvest Consulting)',
    evaluatedAt,
    fieldToday,
    timezone: timeZone,
    weekStart: req.weekStart,
    weekEnd: req.weekEnd,
    lookbackStart,
    forecastHorizonLimitDate,
    dataCompletenessPercent: avgCompleteness,
    weatherSummary: {
      weekMinTempC,
      weekMaxTempC,
      weekPrecipMm,
      weekWetHours,
      weekMaxWindKmh,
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
      blitecastCumulativeSV: blitecast.cumulativeSV,
      blitecastLast7DaysSV: blitecast.last7DaysSV,
      blitecastHyreDays: blitecast.hyreDays,
      blitecastFirstSignalReached: blitecast.firstSignalReached,
      tomcastAccumulatedDSV: tomcast.accumulatedDSV,
      tomcastThreshold: tomcast.threshold,
      bacterialSpotCycleSE: bacterialSpot.cycleSE,
      bacterialSpotThreshold: bacterialSpot.threshold,
    },
  };
}
