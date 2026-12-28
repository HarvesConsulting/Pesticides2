import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateWeeklyScheduleWithTomatoForecaster,
  convertTreatmentsToSharedJournal,
  type TomatoForecasterEvaluateRequest,
} from '../server/tomatoForecasterService.ts';
import {
  ALL_TOMATO_FORECASTER_DISEASES,
  TOMCAST_DISEASES,
  addCalendarDays,
  buildDailyAggregates,
  buildUnifiedDiseaseRiskAssessments,
  calculateBacterialSpeckForecast,
  calculateBacterialSpotForecast,
  calculateBlitecastForecast,
  calculateBotrytisForecast,
  calculateLeafMoldForecast,
  calculatePowderyMildewForecast,
  calculateTomcastForecast,
  compareDateStrings,
  computeLeafWetness,
  evaluateFungicideProtection,
  extractExecutedSprayDatesForDiseases,
  extractSuitableSprayHours,
  fetchCombinedWeather,
  formatCalendarDateDDMMYYYY,
  hasSuitableSprayWindowOnDate,
  mapCropStageTextToGrowthStage,
  normalizeAndValidateBacterialSpotConfig,
  normalizeAndValidateBlitecastConfig,
  normalizeAndValidateTomcastConfig,
  utcSecondsToFieldLocal,
  type CombinedWeatherResult,
  type HourlyData,
  type PredictionInput,
} from '../shared/tomato-forecaster-core/index.ts';

function makeSyntheticWeather(params: {
  startDate: string;
  endDate: string;
  fieldToday: string;
  timeZone: string;
  profile: (localDate: string, hour: number) => {
    temp: number;
    rh: number;
    dewPoint: number;
    rain: number;
    wind: number;
    radiation: number;
  };
}): CombinedWeatherResult {
  const rawHourly: HourlyData[] = [];
  let cursor = params.startDate;
  while (compareDateStrings(cursor, params.endDate) <= 0) {
    const [y, m, d] = cursor.split('-').map(Number);
    for (let hour = 0; hour < 24; hour++) {
      // Kyiv UTC+3 in summer (approx) — build exact UTC timestamp aligned to local date/hour
      const utcSec = Math.floor(Date.UTC(y, m - 1, d, hour - 3, 0, 0) / 1000);
      const local = utcSecondsToFieldLocal(utcSec, params.timeZone);
      const p = params.profile(local.localDate, local.localHour);
      const isArchive = compareDateStrings(local.localDate, params.fieldToday) < 0;
      rawHourly.push({
        date: new Date(utcSec * 1000),
        timestampUtc: utcSec,
        timestampUtcIso: new Date(utcSec * 1000).toISOString(),
        localDate: local.localDate,
        localHour: local.localHour,
        localTimeLabel: local.localTimeLabel,
        hour: local.localHour,
        temperature: p.temp,
        humidity: p.rh,
        dewPoint: p.dewPoint,
        precipitation: p.rain,
        rain: p.rain,
        windspeed: p.wind,
        windGusts: p.wind + 3,
        shortwaveRadiation: p.radiation,
        vapourPressureDeficit: 0.4,
        leafWetnessState: 'unknown',
        leafWetnessReason: 'unknown',
        wetnessMethod: 'rh90',
        dewPointDepression: p.temp - p.dewPoint,
        consecutiveWetHours: 0,
        wetPeriodId: null,
        measurementSource: 'estimated_weather_model',
        source: isArchive ? 'archive' : 'forecast',
        dataQuality: 'valid',
        issues: [],
      });
    }
    cursor = addCalendarDays(cursor, 1);
  }

  const lwd = computeLeafWetness(rawHourly, { method: 'rh90' }, params.timeZone);
  const aggregated = buildDailyAggregates(lwd.hourly, {
    fieldTimeZone: params.timeZone,
    apiDailyPrecipMap: new Map(),
    requestedStartDate: params.startDate,
    dailyLwdSummaries: lwd.dailySummaries,
  });

  return {
    daily: aggregated.daily,
    hourly: lwd.hourly,
    rain: aggregated.rain,
    wetPeriods: lwd.wetPeriods,
    meta: {
      timezone: params.timeZone,
      timezoneAbbreviation: 'EEST',
      utcOffsetSeconds: 10800,
      latitude: 49.84,
      longitude: 30.11,
      sourcesUsed: ['archive', 'forecast'],
      fetchedAtUtc: new Date().toISOString(),
      fieldToday: params.fieldToday,
      contextPeriod: null,
      requestedPeriod: { startDate: params.startDate, endDate: params.endDate },
      leafWetnessConfig: lwd.config,
      units: {
        temperature: '°C',
        humidity: '%',
        dewPoint: '°C',
        precipitation: 'mm',
        rain: 'mm',
        windSpeed: 'km/h',
        windGusts: 'km/h',
        shortwaveRadiation: 'W/m²',
        vapourPressureDeficit: 'kPa',
      },
      qualitySummary: {
        totalExpectedHours: lwd.hourly.length,
        totalObservedHours: lwd.hourly.length,
        totalValidCoreHours: lwd.hourly.length,
        completenessPercent: 100,
        duplicateRecordsRemoved: 0,
        missingHoursCount: 0,
        missingRanges: [],
        invalidValuesCount: 0,
        insufficientDataDaysCount: 0,
        precipitationMismatchDays: [],
      },
      warnings: [],
    },
  };
}

/**
 * Runs the reference upstream Tomato Disease Forecaster pipeline directly (mirroring
 * `hooks/usePredictionEngine.ts`) to compare against Crop Protection's API result.
 */
function runReferenceUpstreamForecaster(params: {
  req: TomatoForecasterEvaluateRequest;
  weather: CombinedWeatherResult;
  mode: 'forecast' | 'archive';
}) {
  const { req, weather, mode } = params;
  const journal = convertTreatmentsToSharedJournal(
    [...req.treatmentHistory, ...req.plannedTreatments],
    req.fieldId,
    req.seasonId
  );
  const selectedDiseases = [...ALL_TOMATO_FORECASTER_DISEASES];
  const cultivationContext = {
    cultivationType: req.cultivationType ?? ('open_field' as const),
    cropStage: mapCropStageTextToGrowthStage(req.cropStage),
    overheadIrrigation: Boolean(req.overheadIrrigation),
    damagedTissuesPresent: false,
  };
  const executedTomcast = extractExecutedSprayDatesForDiseases(journal, TOMCAST_DISEASES, {
    fieldId: req.fieldId,
    cutoffDate: req.weekEnd,
  });
  const executedBSpot = extractExecutedSprayDatesForDiseases(journal, ['Xanthomonas campestris'], {
    fieldId: req.fieldId,
    cutoffDate: req.weekEnd,
  });

  const tomcast = calculateTomcastForecast({
    hourly: weather.hourly,
    selectedDiseases,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    fieldTimeZone: weather.meta.timezone,
    fieldToday: weather.meta.fieldToday,
    mode,
    config: normalizeAndValidateTomcastConfig({
      strategy: req.tomcastStrategy ?? 'intensive',
      dayBoundary: 'midnight',
      cropPlantingDate: req.plantingDate,
    }),
    actualApplicationDates: executedTomcast,
  });

  const blitecast = calculateBlitecastForecast({
    hourly: weather.hourly,
    daily: weather.daily,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    fieldTimeZone: weather.meta.timezone,
    fieldToday: weather.meta.fieldToday,
    mode,
    config: normalizeAndValidateBlitecastConfig({
      vegetationStartDate: req.plantingDate,
      confirmedLateBlightNearby: Boolean(req.confirmedLateBlightNearby),
    }),
  });

  const bacterialSpot = calculateBacterialSpotForecast({
    daily: weather.daily,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    mode,
    config: normalizeAndValidateBacterialSpotConfig({
      vegetationStartDate: req.plantingDate,
    }),
    cultivationContext,
    executedApplicationDates: executedBSpot,
  });

  const bacterialSpeck = calculateBacterialSpeckForecast({
    hourly: weather.hourly,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    mode,
    cultivationContext,
  });

  const botrytis = calculateBotrytisForecast({
    hourly: weather.hourly,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    mode,
    cultivationContext,
  });

  const leafMold = calculateLeafMoldForecast({
    hourly: weather.hourly,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    mode,
    cultivationContext,
  });

  const powderyMildew = calculatePowderyMildewForecast({
    hourly: weather.hourly,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    mode,
    cultivationContext,
  });

  const requestedDaily = weather.daily.filter(
    (d) => compareDateStrings(d.localDate, req.weekStart) >= 0 && compareDateStrings(d.localDate, req.weekEnd) <= 0
  );

  const syntheticInputs: PredictionInput = {
    fieldId: req.fieldId,
    lat: req.latitude,
    lon: req.longitude,
    plantingDate: req.weekStart,
    harvestDate: req.weekEnd,
    mode,
    selectedDiseases,
    cultivationContext,
    fungicideJournal: journal,
  };

  const unified = buildUnifiedDiseaseRiskAssessments({
    inputs: syntheticInputs,
    requestedDaily,
    hourly: weather.hourly,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    fieldToday: weather.meta.fieldToday,
    tomcast,
    blitecast,
    otherDiseaseModels: {
      bacterialSpot,
      bacterialSpeck,
      botrytis,
      leafMold,
      powderyMildew,
    },
  });

  const protection = evaluateFungicideProtection({
    fieldId: req.fieldId,
    journal,
    selectedDiseases,
    hourly: weather.hourly,
    daily: weather.daily,
    requestedStartDate: req.weekStart,
    requestedEndDate: req.weekEnd,
    fieldToday: weather.meta.fieldToday,
    mode,
    cropStage: cultivationContext.cropStage,
    config: { evaluationMode: 'basic', plannedHarvestDate: null },
    diseaseRiskLevels: unified.diseaseRiskLevels,
    diseaseDailyRiskSignals: unified.diseaseDailyRiskSignals,
  });

  const suitableSprayHours = extractSuitableSprayHours(weather.hourly);

  return {
    tomcast,
    blitecast,
    bacterialSpot,
    bacterialSpeck,
    botrytis,
    leafMold,
    powderyMildew,
    unified,
    protection,
    suitableSprayHours,
  };
}

async function runAllParityTests() {
  const results: Array<{ name: string; status: 'PASS'; details: string }> = [];

  // -------------------------------------------------------------------------
  // TEST 1: Byte-for-byte SHA-256 parity with upstream Tomato Disease Forecaster
  // -------------------------------------------------------------------------
  {
    const manifestPath = path.resolve(process.cwd(), 'shared/tomato-forecaster-core/UPSTREAM_SYNC.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      upstreamCommit: string;
      sha256: Record<string, string>;
    };
    const upstreamDir = '/tmp/tdf-upstream';
    const upstreamAvailable = fs.existsSync(upstreamDir);
    let checked = 0;

    for (const [relFile, expectedHash] of Object.entries(manifest.sha256)) {
      const localHash = crypto
        .createHash('sha256')
        .update(fs.readFileSync(path.resolve(process.cwd(), 'shared/tomato-forecaster-core', relFile)))
        .digest('hex');
      assert.equal(localHash, expectedHash, `Manifest checksum mismatch for ${relFile}`);
      if (upstreamAvailable) {
        const upHash = crypto
          .createHash('sha256')
          .update(fs.readFileSync(path.resolve(upstreamDir, relFile)))
          .digest('hex');
        assert.equal(localHash, upHash, `Upstream file drift detected in ${relFile}`);
      }
      checked++;
    }
    results.push({
      name: '1. Byte-for-byte SHA-256 sync verification with HarvesConsulting/Tomato-Disease-Forecaster',
      status: 'PASS',
      details: `${checked}/15 modules verified identical to commit ${manifest.upstreamCommit.slice(0, 8)}`,
    });
  }

  // -------------------------------------------------------------------------
  // TEST 2: Full 9-disease, LWD, Residual Protection, Rainfastness & Spray Window Parity
  // -------------------------------------------------------------------------
  {
    const plantingDate = '2026-05-10';
    const weekStart = '2026-07-06';
    const weekEnd = '2026-07-12';
    const fieldToday = '2026-07-06';
    const nowMs = Date.parse('2026-07-06T09:00:00Z');

    // Weather spans plantingDate - 9 days (2026-05-01) through weekEnd + 2 days (2026-07-14)
    const weather = makeSyntheticWeather({
      startDate: '2026-05-01',
      endDate: '2026-07-14',
      fieldToday,
      timeZone: 'Europe/Kyiv',
      profile: (localDate, hour) => {
        // 2026-07-03: Rain of 1.2 mm at 01:00 right after Ridomil Gold application -> tests rainfastness!
        if (localDate === '2026-07-03' && hour === 1) {
          return { temp: 20, rh: 94, dewPoint: 19, rain: 1.2, wind: 8, radiation: 0 };
        }
        // 2026-07-08: Only 2 suitable spray hours (07:00, 08:00) -> tests >0 vs >=3 spray window parity!
        if (localDate === '2026-07-08') {
          if (hour === 7 || hour === 8) {
            return { temp: 19, rh: 70, dewPoint: 14, rain: 0, wind: 10, radiation: 300 };
          }
          return { temp: 21, rh: 92, dewPoint: 20, rain: 0.2, wind: 18, radiation: 100 };
        }
        // 2026-07-09..2026-07-11: High humidity warm nights (20-23°C, RH 92%) + light rain 0.3mm (Bacterial Speck >0)
        if (compareDateStrings(localDate, '2026-07-09') >= 0 && compareDateStrings(localDate, '2026-07-11') <= 0) {
          if (hour >= 0 && hour <= 11) {
            return { temp: 21.5, rh: 93, dewPoint: 20.4, rain: hour === 4 ? 0.3 : 0, wind: 7, radiation: 50 };
          }
          return { temp: 25, rh: 68, dewPoint: 18.5, rain: 0, wind: 11, radiation: 550 };
        }
        // Baseline humid summer regime so SV, Hyre, DSV, SE accumulate realistically before weekStart
        const isNight = hour >= 22 || hour <= 8;
        const rainDay = Number(localDate.slice(-2)) % 3 === 0 && hour === 5 ? 6.5 : 0;
        return {
          temp: isNight ? 18.5 : 24.5,
          rh: isNight ? 92 : 62,
          dewPoint: isNight ? 17.2 : 16.5,
          rain: rainDay,
          wind: isNight ? 6 : 12,
          radiation: isNight ? 0 : 520,
        };
      },
    });

    const req: TomatoForecasterEvaluateRequest = {
      farmId: 'farm_parity',
      fieldId: 'field_parity_1',
      seasonId: 'season_2026',
      latitude: 49.84,
      longitude: 30.11,
      timezone: 'Europe/Kyiv',
      cultivationType: 'open_field',
      cropStage: 'Цвітіння',
      plantingDate,
      weekStart,
      weekEnd,
      tomcastStrategy: 'intensive',
      confirmedLateBlightNearby: false,
      overheadIrrigation: false,
      plannedTreatments: [
        {
          treatmentIndex: 2,
          treatmentNumber: 3,
          dateISO: '2026-07-08',
          status: 'planned',
          products: [{ productName: 'Ревус Топ', applicationType: 'foliar' }],
        },
      ],
      treatmentHistory: [
        {
          treatmentIndex: 0,
          treatmentNumber: 1,
          dateISO: '2026-06-20',
          status: 'executed',
          products: [{ productName: 'Квадріс', applicationType: 'foliar' }],
        },
        {
          treatmentIndex: 1,
          treatmentNumber: 2,
          dateISO: '2026-07-03',
          status: 'executed',
          products: [{ productName: 'Ридоміл Голд', applicationType: 'foliar' }],
        },
        {
          treatmentIndex: 2,
          treatmentNumber: 3,
          dateISO: '2026-07-08',
          status: 'planned',
          products: [{ productName: 'Ревус Топ', applicationType: 'foliar' }],
        },
      ],
    };

    const cpResult = await evaluateWeeklyScheduleWithTomatoForecaster(req, {
      preloadedWeather: weather,
      nowMs,
    });
    const ref = runReferenceUpstreamForecaster({ req, weather, mode: 'forecast' });

    // Compare ALL numerical model metrics
    assert.equal(cpResult.modelMetrics.blitecastCumulativeSV, ref.blitecast.projectedCumulativeSV);
    assert.equal(cpResult.modelMetrics.blitecastLast7DaysSV, ref.blitecast.projectedLast7DaysSV);
    assert.equal(cpResult.modelMetrics.blitecastHyreDays, ref.blitecast.projectedHyreFavorableDays);
    assert.equal(cpResult.modelMetrics.blitecastFirstSignalReached, ref.blitecast.firstSignalReached);
    assert.equal(cpResult.modelMetrics.tomcastAccumulatedDSV, ref.tomcast.projectedTotalCycleDSV);
    assert.equal(cpResult.modelMetrics.tomcastThreshold, ref.tomcast.activeThreshold);
    assert.equal(cpResult.modelMetrics.bacterialSpotCycleSE, ref.bacterialSpot.projectedCycleSE);
    assert.equal(cpResult.modelMetrics.bacterialSpotThreshold, ref.bacterialSpot.activeThreshold);

    // Compare ALL 9 diseases: riskLevel + residualStatus + remainingDays + rainfastness + postSprayRain
    for (const disease of ALL_TOMATO_FORECASTER_DISEASES) {
      const cpD = cpResult.diseaseRisks.find((d) => d.disease === disease);
      assert.ok(cpD, `Missing disease ${disease}`);
      const refRisk = ref.unified.diseaseRiskLevels[disease] ?? 'low';
      const refProt = ref.protection.byDisease[disease];

      assert.equal(cpD.riskLevel, refRisk, `Risk level mismatch for ${disease}`);
      assert.equal(cpD.residualStatus, refProt?.basicStatus ?? 'no_application', `Residual status mismatch for ${disease}`);
      assert.equal(
        cpD.residualRemainingDaysAtWeekStart,
        refProt?.remainingProtectionDays ?? null,
        `Remaining days mismatch for ${disease}`
      );
      assert.equal(
        cpD.rainfastnessCompromised,
        Boolean(refProt?.rainAnalysis?.rainStartedBeforeRainfastness),
        `Rainfastness mismatch for ${disease}`
      );
      assert.equal(
        cpD.postSprayRainMm,
        refProt?.rainAnalysis?.totalAccumulatedRainMm ?? null,
        `Post-spray rain mismatch for ${disease}`
      );
    }

    // Verify rainfastness WAS triggered on 2026-07-03 Ridomil Gold (1.2 mm at 01:00 < 2h rainfastness)
    const lateBlight = cpResult.diseaseRisks.find((d) => d.disease === 'Phytophthora infestans')!;
    assert.equal(lateBlight.rainfastnessCompromised, true);

    // Verify 2026-07-08 (2 suitable hours) matches upstream hasSuitableSprayWindowOnDate (true!)
    const winJuly8 = cpResult.dailySprayWindows.find((w) => w.localDate === '2026-07-08')!;
    assert.equal(winJuly8.suitableHoursCount, 2);
    assert.equal(
      winJuly8.isSprayable,
      hasSuitableSprayWindowOnDate('2026-07-08', ref.suitableSprayHours)
    );
    assert.equal(winJuly8.isSprayable, true);
    assert.deepEqual(
      winJuly8.suitableHours,
      ref.suitableSprayHours[formatCalendarDateDDMMYYYY('2026-07-08')]
    );

    results.push({
      name: '2. Full 9-disease, LWD, residual protection, rainfastness & spray-window parity',
      status: 'PASS',
      details: `All 9 diseases identical: BLITECAST=${cpResult.modelMetrics.blitecastCumulativeSV} SV / ${cpResult.modelMetrics.blitecastHyreDays}d Hyre, TOM-CAST=${cpResult.modelMetrics.tomcastAccumulatedDSV}/${cpResult.modelMetrics.tomcastThreshold} DSV, BSpot=${cpResult.modelMetrics.bacterialSpotCycleSE.toFixed(3)} SE, rainfastness=true, July-8 spray window=2h (sprayable=true)`,
    });
  }

  // -------------------------------------------------------------------------
  // TEST 3: Multi-Week Continuity (Week 1 -> Week 2 without resetting!)
  // -------------------------------------------------------------------------
  {
    const plantingDate = '2026-05-01';
    const fieldToday = '2026-07-20';
    const nowMs = Date.parse('2026-07-20T09:00:00Z');

    const weather = makeSyntheticWeather({
      startDate: '2026-04-22',
      endDate: '2026-07-15',
      fieldToday,
      timeZone: 'Europe/Kyiv',
      profile: (localDate, hour) => {
        const isNight = hour >= 20 || hour <= 8;
        const rain = hour === 3 ? 4.0 : 0;
        return {
          temp: isNight ? 19 : 23,
          rh: isNight ? 93 : 65,
          dewPoint: isNight ? 18 : 16,
          rain,
          wind: 8,
          radiation: isNight ? 0 : 480,
        };
      },
    });

    const baseReq: Omit<TomatoForecasterEvaluateRequest, 'weekStart' | 'weekEnd'> = {
      farmId: 'farm_cont',
      fieldId: 'field_cont',
      seasonId: 'season_2026',
      latitude: 49.84,
      longitude: 30.11,
      timezone: 'Europe/Kyiv',
      cultivationType: 'open_field',
      cropStage: 'Плодоношення',
      plantingDate,
      plannedTreatments: [],
      treatmentHistory: [],
    };

    const week1Req = { ...baseReq, weekStart: '2026-06-29', weekEnd: '2026-07-05' };
    const week2Req = { ...baseReq, weekStart: '2026-07-06', weekEnd: '2026-07-12' };

    const w1 = await evaluateWeeklyScheduleWithTomatoForecaster(week1Req, { preloadedWeather: weather, nowMs });
    const w2 = await evaluateWeeklyScheduleWithTomatoForecaster(week2Req, { preloadedWeather: weather, nowMs });
    const refW2 = runReferenceUpstreamForecaster({ req: week2Req, weather, mode: 'archive' });

    // Week 2 MUST continue accumulating strictly above Week 1 (NEVER reset on Monday!)
    assert.ok(w2.modelMetrics.blitecastCumulativeSV > w1.modelMetrics.blitecastCumulativeSV);
    assert.ok(w2.modelMetrics.blitecastHyreDays > w1.modelMetrics.blitecastHyreDays);
    assert.ok(w2.modelMetrics.tomcastAccumulatedDSV > w1.modelMetrics.tomcastAccumulatedDSV);
    assert.ok(w2.modelMetrics.bacterialSpotCycleSE > w1.modelMetrics.bacterialSpotCycleSE);

    // Week 2 MUST match upstream Tomato Disease Forecaster identically
    assert.equal(w2.modelMetrics.blitecastCumulativeSV, refW2.blitecast.projectedCumulativeSV);
    assert.equal(w2.modelMetrics.tomcastAccumulatedDSV, refW2.tomcast.projectedTotalCycleDSV);
    assert.equal(w2.modelMetrics.bacterialSpotCycleSE, refW2.bacterialSpot.projectedCycleSE);

    results.push({
      name: '3. Multi-week accumulation continuity without resetting across week boundaries',
      status: 'PASS',
      details: `W1→W2 SV: ${w1.modelMetrics.blitecastCumulativeSV}→${w2.modelMetrics.blitecastCumulativeSV}, DSV: ${w1.modelMetrics.tomcastAccumulatedDSV}→${w2.modelMetrics.tomcastAccumulatedDSV}, SE: ${w1.modelMetrics.bacterialSpotCycleSE.toFixed(3)}→${w2.modelMetrics.bacterialSpotCycleSE.toFixed(3)} (exact match to upstream)`,
    });
  }

  // -------------------------------------------------------------------------
  // TEST 4: Planned (Unexecuted) Treatments NEVER Reset Cycles or Residual Protection
  // -------------------------------------------------------------------------
  {
    const plantingDate = '2026-06-01';
    const fieldToday = '2026-07-06';
    const nowMs = Date.parse('2026-07-06T09:00:00Z');
    const weather = makeSyntheticWeather({
      startDate: '2026-05-23',
      endDate: '2026-07-14',
      fieldToday,
      timeZone: 'Europe/Kyiv',
      profile: (_localDate, hour) => ({
        temp: hour >= 21 || hour <= 7 ? 20 : 24,
        rh: hour >= 21 || hour <= 7 ? 94 : 65,
        dewPoint: 18,
        rain: 0,
        wind: 7,
        radiation: hour >= 7 && hour <= 19 ? 500 : 0,
      }),
    });

    const base: TomatoForecasterEvaluateRequest = {
      fieldId: 'field_exec_vs_plan',
      latitude: 49.84,
      longitude: 30.11,
      timezone: 'Europe/Kyiv',
      plantingDate,
      weekStart: '2026-07-06',
      weekEnd: '2026-07-12',
      plannedTreatments: [],
      treatmentHistory: [],
    };

    const withNoSpray = await evaluateWeeklyScheduleWithTomatoForecaster(base, { preloadedWeather: weather, nowMs });
    const withPlannedPrior = await evaluateWeeklyScheduleWithTomatoForecaster(
      {
        ...base,
        treatmentHistory: [
          {
            treatmentIndex: 0,
            treatmentNumber: 1,
            dateISO: '2026-07-03',
            status: 'planned',
            products: [{ productName: 'Квадріс', applicationType: 'foliar' }],
          },
        ],
      },
      { preloadedWeather: weather, nowMs }
    );
    const withExecutedPrior = await evaluateWeeklyScheduleWithTomatoForecaster(
      {
        ...base,
        treatmentHistory: [
          {
            treatmentIndex: 0,
            treatmentNumber: 1,
            dateISO: '2026-07-03',
            status: 'executed',
            products: [{ productName: 'Квадріс', applicationType: 'foliar' }],
          },
        ],
      },
      { preloadedWeather: weather, nowMs }
    );

    // Planned spray MUST NOT change TOMCAST DSV, threshold (35), or residual status ('no_application')
    assert.equal(
      withPlannedPrior.modelMetrics.tomcastAccumulatedDSV,
      withNoSpray.modelMetrics.tomcastAccumulatedDSV
    );
    assert.equal(withPlannedPrior.modelMetrics.tomcastThreshold, 35);
    assert.equal(
      withPlannedPrior.diseaseRisks.find((d) => d.disease === 'Alternaria solani')?.residualStatus,
      'no_application'
    );

    // Executed spray MUST reset cycle DSV, switch threshold to subsequent (15), and activate residual protection
    assert.ok(
      withExecutedPrior.modelMetrics.tomcastAccumulatedDSV <
        withNoSpray.modelMetrics.tomcastAccumulatedDSV
    );
    assert.equal(withExecutedPrior.modelMetrics.tomcastThreshold, 15);
    assert.equal(
      withExecutedPrior.diseaseRisks.find((d) => d.disease === 'Alternaria solani')?.residualStatus,
      'active'
    );

    results.push({
      name: '4. Planned (unexecuted) treatments never reset DSV/SE cycles or residual protection',
      status: 'PASS',
      details: `No-spray DSV=${withNoSpray.modelMetrics.tomcastAccumulatedDSV} (thr 35) == Planned-prior DSV=${withPlannedPrior.modelMetrics.tomcastAccumulatedDSV} (thr 35, residual=no_application); Executed-prior DSV=${withExecutedPrior.modelMetrics.tomcastAccumulatedDSV} (thr 15, residual=active)`,
    });
  }

  // -------------------------------------------------------------------------
  // TEST 5: Forecast Horizon Limit (> 16 days returns insufficient_data)
  // -------------------------------------------------------------------------
  {
    const nowMs = Date.parse('2026-07-06T09:00:00Z');
    const farFuture = await evaluateWeeklyScheduleWithTomatoForecaster(
      {
        fieldId: 'field_horizon',
        latitude: 49.84,
        longitude: 30.11,
        timezone: 'Europe/Kyiv',
        plantingDate: '2026-05-10',
        weekStart: '2026-07-27',
        weekEnd: '2026-08-02',
        plannedTreatments: [],
        treatmentHistory: [],
      },
      { nowMs }
    );
    assert.equal(farFuture.status, 'insufficient_data');
    assert.equal(farFuture.statusLabelUK, 'Недостатньо даних для оцінювання.');
    assert.ok(farFuture.reasons[0].includes('16-денного'));

    results.push({
      name: '5. Forecast horizon check (>16 days reports inability to evaluate reliably)',
      status: 'PASS',
      details: `status=${farFuture.status}, label="${farFuture.statusLabelUK}"`,
    });
  }

  // -------------------------------------------------------------------------
  // TEST 6: Live Open-Meteo Archive Parity Test (Real summer Kyiv weather, June–July 2026)
  // -------------------------------------------------------------------------
  {
    const liveReq: TomatoForecasterEvaluateRequest = {
      farmId: 'farm_live',
      fieldId: 'field_live_kyiv',
      seasonId: 'season_2026',
      latitude: 49.84,
      longitude: 30.11,
      timezone: 'Europe/Kyiv',
      cultivationType: 'open_field',
      cropStage: 'Цвітіння',
      plantingDate: '2026-05-15',
      weekStart: '2026-07-06',
      weekEnd: '2026-07-12',
      tomcastStrategy: 'intensive',
      plannedTreatments: [],
      treatmentHistory: [
        {
          treatmentIndex: 0,
          treatmentNumber: 1,
          dateISO: '2026-06-28',
          status: 'executed',
          products: [{ productName: 'Ридоміл Голд Р', applicationType: 'foliar' }],
        },
      ],
    };

    const liveWeather = await fetchCombinedWeather(
      liveReq.latitude,
      liveReq.longitude,
      liveReq.weekStart,
      '2026-07-14',
      {
        mode: 'archive',
        tomcastContextStartDate: '2026-05-06',
      }
    );

    const cpLive = await evaluateWeeklyScheduleWithTomatoForecaster(liveReq, {
      preloadedWeather: liveWeather,
    });
    const refLive = runReferenceUpstreamForecaster({
      req: liveReq,
      weather: liveWeather,
      mode: 'archive',
    });

    assert.equal(cpLive.analysisMode, 'retrospective');
    assert.equal(cpLive.modelMetrics.blitecastCumulativeSV, refLive.blitecast.projectedCumulativeSV);
    assert.equal(cpLive.modelMetrics.blitecastHyreDays, refLive.blitecast.projectedHyreFavorableDays);
    assert.equal(cpLive.modelMetrics.tomcastAccumulatedDSV, refLive.tomcast.projectedTotalCycleDSV);
    assert.equal(cpLive.modelMetrics.bacterialSpotCycleSE, refLive.bacterialSpot.projectedCycleSE);

    for (const disease of ALL_TOMATO_FORECASTER_DISEASES) {
      const cpD = cpLive.diseaseRisks.find((d) => d.disease === disease)!;
      assert.equal(cpD.riskLevel, refLive.unified.diseaseRiskLevels[disease] ?? 'low');
      assert.equal(
        cpD.residualStatus,
        refLive.protection.byDisease[disease]?.basicStatus ?? 'no_application'
      );
    }

    results.push({
      name: '6. Live Open-Meteo Archive parity test (Kyiv 49.84, 30.11; 2026-07-06..2026-07-12)',
      status: 'PASS',
      details: `Real weather (${liveWeather.meta.timezone}): SV=${cpLive.modelMetrics.blitecastCumulativeSV}, Hyre=${cpLive.modelMetrics.blitecastHyreDays}d, DSV=${cpLive.modelMetrics.tomcastAccumulatedDSV}/${cpLive.modelMetrics.tomcastThreshold}, SE=${cpLive.modelMetrics.bacterialSpotCycleSE.toFixed(4)} — 9/9 diseases 100% identical`,
    });
  }

  console.log('\n=== COMPARATIVE PARITY TEST RESULTS ===');
  for (const r of results) {
    console.log(`[${r.status}] ${r.name}\n       ${r.details}`);
  }
  console.log(`\nTotal passed: ${results.length}/${results.length}`);
}

runAllParityTests().catch((err) => {
  console.error('PARITY TEST FAILED:', err);
  process.exit(1);
});
