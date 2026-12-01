import {
  CropData,
  CropType,
  Fungicide,
  Insecticide,
  OperationalPlan,
  OperationalTreatment,
  Plan,
  Product,
  TankMixCompatibilityDatabase,
} from '../types';
import {
  analyzePlanCompatibility,
  analyzePlanRotationLimits,
  checkCandidateAgainstMix,
  CompatibilityIssueDetail,
  getProductMaxApplications,
  normalizeActiveIngredientToken,
  PairCompatibilityResult,
} from './compatibilityService';
import {
  analyzePlanResistance,
  getProductResistanceSummary,
  ResistanceIssue,
  splitActiveIngredients,
} from './resistanceService';

export const DEFAULT_SEEDLING_OFFSET_DAYS = -2;

export function isSeedlingTreatmentStage(
  cropType: CropType | undefined,
  treatmentNumber: number
): boolean {
  if (treatmentNumber !== -1) return false;
  return (
    cropType !== CropType.Beet &&
    cropType !== CropType.Carrot &&
    cropType !== CropType.Potato &&
    cropType !== CropType.Corn
  );
}

export function getSeedlingOffsetDays(
  treatment: Plan | undefined,
  cropType?: CropType
): number {
  if (!treatment || treatment.treatmentNumber !== -1) {
    return treatment?.interval || 0;
  }
  if (cropType && !isSeedlingTreatmentStage(cropType, treatment.treatmentNumber)) {
    return treatment.interval || 0;
  }
  return typeof treatment.interval === 'number' && treatment.interval !== 0
    ? treatment.interval
    : DEFAULT_SEEDLING_OFFSET_DAYS;
}

export function parseLocalDate(dateString?: string): Date | null {
  if (!dateString) return null;
  const isoMatch = dateString.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    const parsed = new Date(y, m - 1, d);
    if (
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      return parsed;
    }
    return null;
  }
  const fallback = new Date(dateString);
  if (isNaN(fallback.getTime())) return null;
  return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCumulativeTreatmentDate(
  sowingDateString: string | undefined,
  plan: Plan[],
  treatmentIndex: number,
  cropType?: CropType
): Date | null {
  const baseDate = parseLocalDate(sowingDateString);
  if (!baseDate) return null;

  const target = plan[treatmentIndex];
  if (!target) return null;

  if (target.treatmentNumber === -1) {
    const isSeedling = cropType
      ? isSeedlingTreatmentStage(cropType, target.treatmentNumber)
      : typeof target.interval === 'number' && target.interval < 0;
    const offsetDays = isSeedling
      ? getSeedlingOffsetDays(target, cropType)
      : target.interval || 0;
    const result = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    result.setDate(result.getDate() + offsetDays);
    return result;
  }

  let totalDays = 0;
  for (let j = 0; j <= treatmentIndex; j++) {
    const item = plan[j];
    if (!item || item.treatmentNumber === -1) continue;
    totalDays += item.interval || 0;
  }
  const result = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  result.setDate(result.getDate() + totalDays);
  return result;
}

export function resolveOperationalTreatmentDate(
  operationalPlan: OperationalPlan,
  treatmentIndex: number
): { date: Date | null; dateISO: string | null; baseDateISO: string | null } {
  const treatment = operationalPlan.plan[treatmentIndex];
  if (!treatment) return { date: null, dateISO: null, baseDateISO: null };

  const baseSnapshot = operationalPlan.basePlanSnapshot || [];
  let baseDate: Date | null = null;
  if (
    typeof treatment.baseTreatmentIndex === 'number' &&
    treatment.baseTreatmentIndex >= 0 &&
    treatment.baseTreatmentIndex < baseSnapshot.length
  ) {
    baseDate = getCumulativeTreatmentDate(
      operationalPlan.sowingDate,
      baseSnapshot,
      treatment.baseTreatmentIndex,
      operationalPlan.cropType
    );
  }
  const baseDateISO = baseDate ? formatDateISO(baseDate) : null;

  const overrideParsed = parseLocalDate(treatment.scheduledDateOverride);
  if (overrideParsed) {
    return {
      date: overrideParsed,
      dateISO: formatDateISO(overrideParsed),
      baseDateISO,
    };
  }

  const computedFromPlan = getCumulativeTreatmentDate(
    operationalPlan.sowingDate,
    operationalPlan.plan,
    treatmentIndex,
    operationalPlan.cropType
  );
  if (computedFromPlan) {
    return {
      date: computedFromPlan,
      dateISO: formatDateISO(computedFromPlan),
      baseDateISO,
    };
  }

  if (baseDate) {
    return {
      date: baseDate,
      dateISO: baseDateISO,
      baseDateISO,
    };
  }

  return { date: null, dateISO: null, baseDateISO };
}

export const ADAMA_PRODUCTS = [
  'Агіл', 'Апріорі', 'Бельведер Форте', 'Відблок Плюс', 'Галіган', 'Гліфоган', 'Голтікс Голд', 'Голтікс Титан', 'Евентус', 'Ерроу', 'Каліф', 'Каліф Мега', 'Легато Тріо', 'Містраль', 'Нікоган', 'Пауертвін', 'Пендіган', 'Прометрекс', 'Рейсер', 'Султан', 'Султан Твін', 'Томіган', 'Триггер', 'Трифлурекс',
  'Бампер', 'Бампер Супер', 'Банджо', 'Банджо Форте', 'Бенелус', 'Екселеріс', 'Карнеоль', 'Кустодія', 'Ліндер', 'Максентіс', 'Меганік', 'Мерпан Платинум', 'Оріус', 'Супрім', 'Сфінкс Екстра', 'Фольпан', 'Фольпан Голд',
  'Аполло', 'Аркеро', 'Галіл', 'Корморан', 'Косейр', 'Ламдекс', 'Маврік', 'Пірімор', 'Пірінекс Супер', 'Рімон Фаст', 'Цезар',
];

export const isAdamaProductName = (productName: string): boolean => {
  const lower = productName.trim().toLowerCase();
  return ADAMA_PRODUCTS.some((adamaName) => lower.includes(adamaName.toLowerCase()));
};

export const isAktaraProductName = (name: string): boolean => {
  const n = name.trim().toLowerCase();
  return n === 'актара' || n.startsWith('актара ');
};

export const isPirinexProductName = (name: string): boolean => {
  const n = name.trim().toLowerCase();
  return n === 'пірінекс супер' || n === 'пірінекс' || n.startsWith('пірінекс ');
};

const SOIL_FUNGICIDES = new Set([
  'превікур енерджі',
  'магнікур енерджи',
  'юніформ',
  'веранго',
  'селест топ',
]);

const SOIL_INSECTICIDES = new Set([
  'верімарк',
  'регент',
  'форс',
  'актара',
  'пірінекс супер',
]);

const SPECIAL_SYSTEMIC_FUNGICIDES = new Set([
  'ридоміл голд р',
  'ридоміл голд',
  'акробат мц',
]);

const DELAYED_INSECTICIDES = new Set(['мовенто', 'кораген']);
const END_SEASON_RESTRICTED_INSECTICIDES = new Set(['ексірель', 'лірум']);

const COPPER_INGREDIENTS = [
  'міді гідроксид',
  'гідроокис міді',
  'міді хлорокис',
  'хлорокис міді',
  'оксихлорид міді',
  'міді сульфат',
  'міді оксид',
  'оксид міді',
  'фосфат міді',
  'copper',
];

export const isCopperBasedProduct = (product: Product): boolean => {
  if (product.type !== 'fungicide') return false;
  const text = `${product.activeIngredient || ''} ${product.activeIngredientEN || ''}`.toLowerCase();
  return COPPER_INGREDIENTS.some((ci) => text.includes(ci));
};

export type OperationalRuleCategory =
  | 'compatibility'
  | 'resistance'
  | 'rotation'
  | 'precare'
  | 'adama'
  | 'stage'
  | 'composition';

export interface OperationalRuleViolation {
  category: OperationalRuleCategory;
  severity: 'error' | 'warning';
  treatmentIndex: number;
  ruleKey: string;
  messageUK: string;
  messageEN: string;
  productName?: string;
}

export interface ChronologicalTreatmentItem {
  tr: OperationalTreatment;
  origIdx: number;
  effectiveProducts: Product[];
  effectiveDateISO: string | null;
}

export function getEffectiveTreatmentProducts(tr: OperationalTreatment): Product[] {
  return tr.status === 'executed_modified' && tr.actualProducts && tr.actualProducts.length > 0
    ? tr.actualProducts
    : tr.products || [];
}

export function getEffectiveTreatmentDateISO(
  operationalPlan: OperationalPlan,
  origIdx: number,
  tr: OperationalTreatment
): string | null {
  if ((tr.status === 'executed' || tr.status === 'executed_modified') && tr.actualDate) {
    const parsed = parseLocalDate(tr.actualDate);
    if (parsed) return formatDateISO(parsed);
  }
  return resolveOperationalTreatmentDate(operationalPlan, origIdx).dateISO;
}

export function buildChronologicalActiveTreatments(
  operationalPlan: OperationalPlan
): ChronologicalTreatmentItem[] {
  const active: ChronologicalTreatmentItem[] = (operationalPlan.plan || [])
    .map((tr, origIdx) => ({
      tr,
      origIdx,
      effectiveProducts: getEffectiveTreatmentProducts(tr),
      effectiveDateISO: getEffectiveTreatmentDateISO(operationalPlan, origIdx, tr),
    }))
    .filter((item) => item.tr && !item.tr.isCancelled);

  return active.sort((a, b) => {
    if (a.effectiveDateISO && b.effectiveDateISO && a.effectiveDateISO !== b.effectiveDateISO) {
      return a.effectiveDateISO.localeCompare(b.effectiveDateISO);
    }
    if (a.tr.treatmentNumber !== b.tr.treatmentNumber) {
      return a.tr.treatmentNumber - b.tr.treatmentNumber;
    }
    return a.origIdx - b.origIdx;
  });
}

function buildKnownPreCareSet(effectiveCropData?: Record<CropType, CropData>): Set<string> {
  const set = new Set<string>();
  if (!effectiveCropData) return set;
  Object.values(effectiveCropData).forEach((crop) => {
    (crop.insecticides || []).forEach((ins) => {
      if (ins.preCare) {
        set.add(ins.productName.trim().toLowerCase());
      }
    });
  });
  return set;
}

function buildCropProductNameSet(
  cropType: CropType,
  effectiveCropData?: Record<CropType, CropData>
): Set<string> | null {
  if (!effectiveCropData || !effectiveCropData[cropType]) return null;
  const crop = effectiveCropData[cropType];
  const set = new Set<string>();
  (crop.fungicides || []).forEach((f) => set.add(f.productName.trim().toLowerCase()));
  (crop.insecticides || []).forEach((i) => set.add(i.productName.trim().toLowerCase()));
  (crop.herbicides || []).forEach((h) => set.add(h.productName.trim().toLowerCase()));
  return set;
}

function isProductPreCareCompliant(
  product: Product,
  cropType: CropType,
  treatmentNumber: number,
  knownPreCareSet: Set<string>
): { ok: boolean; reasonKey?: 'precare_non_precare' | 'precare_aktara_non_seedling' | 'precare_pirinex_non_fertigation' } {
  if (product.type !== 'insecticide') {
    return { ok: true };
  }
  const nameKey = product.productName.trim().toLowerCase();
  if (isPirinexProductName(nameKey)) {
    if (treatmentNumber === 0) return { ok: true };
    return { ok: false, reasonKey: 'precare_pirinex_non_fertigation' };
  }
  if (isAktaraProductName(nameKey)) {
    if (isSeedlingTreatmentStage(cropType, treatmentNumber)) return { ok: true };
    return { ok: false, reasonKey: 'precare_aktara_non_seedling' };
  }
  if ((product as Insecticide).preCare || knownPreCareSet.has(nameKey)) {
    return { ok: true };
  }
  return { ok: false, reasonKey: 'precare_non_precare' };
}

function getNormalizedActiveTokens(product: Product): string[] {
  const source = product.activeIngredient || product.activeIngredientEN || '';
  return splitActiveIngredients(source)
    .map((part) => normalizeActiveIngredientToken(part))
    .filter(Boolean);
}

export interface FullOperationalRulesResult {
  compatibilityIssuesByTreatment: Record<number, CompatibilityIssueDetail[]>;
  compatibilityErrorCount: number;
  compatibilityWarningCount: number;
  resistanceIssuesByTreatment: Record<number, ResistanceIssue[]>;
  resistanceErrorCount: number;
  resistanceWarningCount: number;
  rotationViolationsByTreatment: Record<
    number,
    Array<{ productName: string; count: number; maxAllowed: number }>
  >;
  rotationViolationCount: number;
  systemRuleIssues: OperationalRuleViolation[];
  systemRuleIssuesByTreatment: Record<number, OperationalRuleViolation[]>;
  ruleErrorCount: number;
  ruleWarningCount: number;
  totalErrorCount: number;
  totalWarningCount: number;
  isVerified: boolean;
}

export function analyzeOperationalSystemRules(
  operationalPlan: OperationalPlan,
  compatibilityDb?: TankMixCompatibilityDatabase,
  effectiveCropData?: Record<CropType, CropData>
): FullOperationalRulesResult {
  const chronoItems = buildChronologicalActiveTreatments(operationalPlan);
  const effectiveTreatments: Plan[] = chronoItems.map((item) => ({
    ...item.tr,
    products: item.effectiveProducts,
  }));

  const compat = analyzePlanCompatibility(effectiveTreatments, compatibilityDb);
  const resistance = analyzePlanResistance(effectiveTreatments);
  const rotation = analyzePlanRotationLimits(effectiveTreatments, compatibilityDb);

  const compatibilityIssuesByTreatment: Record<number, CompatibilityIssueDetail[]> = {};
  const resistanceIssuesByTreatment: Record<number, ResistanceIssue[]> = {};
  const rotationViolationsByTreatment: Record<
    number,
    Array<{ productName: string; count: number; maxAllowed: number }>
  > = {};

  chronoItems.forEach(({ origIdx }, chronoIdx) => {
    if (compat.issuesByTreatment[chronoIdx]) {
      compatibilityIssuesByTreatment[origIdx] = compat.issuesByTreatment[chronoIdx];
    }
    if (resistance.issuesByTreatment[chronoIdx]) {
      resistanceIssuesByTreatment[origIdx] = resistance.issuesByTreatment[chronoIdx].map((ri) => ({
        ...ri,
        treatmentIndex: origIdx,
      }));
    }
    if (rotation.exceededByTreatment[chronoIdx]) {
      rotationViolationsByTreatment[origIdx] = rotation.exceededByTreatment[chronoIdx];
    }
  });

  const systemRuleIssues: OperationalRuleViolation[] = [];
  const pushIssue = (issue: OperationalRuleViolation) => {
    systemRuleIssues.push(issue);
  };

  const knownPreCareSet = buildKnownPreCareSet(effectiveCropData);
  const cropRegisteredNames = buildCropProductNameSet(operationalPlan.cropType, effectiveCropData);

  const foliarChrono = chronoItems.filter((item) => item.tr.treatmentNumber > 0);
  const totalFoliar = foliarChrono.length;
  const foliarPositionByOrigIdx = new Map<number, number>();
  foliarChrono.forEach((item, idx) => {
    foliarPositionByOrigIdx.set(item.origIdx, idx + 1);
  });

  // Track chronological foliar resistance/copper windows & FRAC 1 seasonal count
  let prev1Irac = new Set<string>();
  let prev2Irac = new Set<string>();
  const fertigationChrono = chronoItems.find((item) => item.tr.treatmentNumber === 0);
  if (fertigationChrono) {
    fertigationChrono.effectiveProducts.forEach((p) => {
      if (p.type === 'insecticide') {
        const res = getProductResistanceSummary(p);
        res.codeStrings.forEach((c) => prev1Irac.add(c));
      }
    });
  }
  let prevFoliarUsedCopper = false;
  let frac1Count = 0;

  chronoItems.forEach((item) => {
    const { tr, origIdx, effectiveProducts } = item;
    const trNum = tr.treatmentNumber;
    const isFoliar = trNum > 0;
    const foliarPos = foliarPositionByOrigIdx.get(origIdx) || 0;

    // 1. Duplicate active ingredients within the same tank mix (planService:480)
    const tokenOwners = new Map<string, string>();
    effectiveProducts.forEach((p) => {
      const tokens = getNormalizedActiveTokens(p);
      tokens.forEach((tok) => {
        const existingOwner = tokenOwners.get(tok);
        if (existingOwner && existingOwner !== p.productName) {
          pushIssue({
            category: 'compatibility',
            severity: 'error',
            treatmentIndex: origIdx,
            ruleKey: 'duplicate_active_ingredient',
            productName: p.productName,
            messageUK: `Дублювання діючої речовини «${tok}» у баковій суміші (${existingOwner} та ${p.productName}).`,
            messageEN: `Duplicate active ingredient "${tok}" in tank mix (${existingOwner} & ${p.productName}).`,
          });
        } else if (!existingOwner) {
          tokenOwners.set(tok, p.productName);
        }
      });
    });

    // 2. Per-product compliance checks (PreCare, Pirinex stage, ADAMA-only, Stage suitability, Crop registration)
    effectiveProducts.forEach((p) => {
      const nameKey = p.productName.trim().toLowerCase();

      // Пірінекс Супер strictly fertigation only (even when !isPreCare)
      if (p.type === 'insecticide' && isPirinexProductName(nameKey) && trNum !== 0) {
        pushIssue({
          category: 'stage',
          severity: 'error',
          treatmentIndex: origIdx,
          ruleKey: 'pirinex_fertigation_only',
          productName: p.productName,
          messageUK: `${p.productName} дозволено застосовувати виключно у фазу фертигації (обробка №0).`,
          messageEN: `${p.productName} is strictly permitted only in fertigation (Stage 0).`,
        });
      }

      // PreCare Mode compliance
      if (operationalPlan.isPreCare) {
        const pcCheck = isProductPreCareCompliant(
          p,
          operationalPlan.cropType,
          trNum,
          knownPreCareSet
        );
        if (!pcCheck.ok) {
          if (pcCheck.reasonKey === 'precare_aktara_non_seedling') {
            pushIssue({
              category: 'precare',
              severity: 'error',
              treatmentIndex: origIdx,
              ruleKey: 'precare_aktara_seedling_only',
              productName: p.productName,
              messageUK: `Режим PreCare: ${p.productName} дозволена лише при обробці розсади.`,
              messageEN: `PreCare mode: ${p.productName} is allowed only for seedling treatment.`,
            });
          } else if (pcCheck.reasonKey === 'precare_pirinex_non_fertigation') {
            pushIssue({
              category: 'precare',
              severity: 'error',
              treatmentIndex: origIdx,
              ruleKey: 'precare_pirinex_fertigation_only',
              productName: p.productName,
              messageUK: `Режим PreCare: ${p.productName} дозволений лише у фертигацію.`,
              messageEN: `PreCare mode: ${p.productName} is allowed only for fertigation.`,
            });
          } else {
            pushIssue({
              category: 'precare',
              severity: 'error',
              treatmentIndex: origIdx,
              ruleKey: 'precare_forbidden_insecticide',
              productName: p.productName,
              messageUK: `Режим PreCare: інсектицид «${p.productName}» не належить до дозволеного переліку PreCare.`,
              messageEN: `PreCare mode: insecticide "${p.productName}" is not PreCare compliant.`,
            });
          }
        }
      }

      // ADAMA-Only Mode compliance
      if (operationalPlan.isAdamaOnly && !isAdamaProductName(p.productName)) {
        pushIssue({
          category: 'adama',
          severity: 'error',
          treatmentIndex: origIdx,
          ruleKey: 'adama_only_violation',
          productName: p.productName,
          messageUK: `Режим «Тільки ADAMA»: препарат «${p.productName}» не належить до лінійки ADAMA.`,
          messageEN: `ADAMA-only mode: "${p.productName}" is not an ADAMA product.`,
        });
      }

      // Foliar-only stage checks
      if (isFoliar) {
        if (
          (p.type === 'fungicide' && SOIL_FUNGICIDES.has(nameKey)) ||
          (p.type === 'insecticide' && SOIL_INSECTICIDES.has(nameKey) && !isPirinexProductName(nameKey))
        ) {
          pushIssue({
            category: 'stage',
            severity: 'warning',
            treatmentIndex: origIdx,
            ruleKey: 'soil_product_in_foliar',
            productName: p.productName,
            messageUK: `«${p.productName}» призначений для ґрунтового / розсадного / краплинного внесення, а не для листкової обробки.`,
            messageEN: `"${p.productName}" is intended for soil/seedling/drip application rather than foliar spray.`,
          });
        }

        if (p.type === 'insecticide' && DELAYED_INSECTICIDES.has(nameKey) && foliarPos <= 2) {
          pushIssue({
            category: 'stage',
            severity: 'warning',
            treatmentIndex: origIdx,
            ruleKey: 'delayed_insecticide_too_early',
            productName: p.productName,
            messageUK: `«${p.productName}» за правилами формування системи застосовують після 2-ї листкової обробки (поточна — ${foliarPos}-тя).`,
            messageEN: `"${p.productName}" is restricted to foliar spray #3+ (currently #${foliarPos}).`,
          });
        }

        if (
          p.type === 'insecticide' &&
          END_SEASON_RESTRICTED_INSECTICIDES.has(nameKey) &&
          totalFoliar >= 3 &&
          foliarPos >= totalFoliar - 1
        ) {
          pushIssue({
            category: 'stage',
            severity: 'warning',
            treatmentIndex: origIdx,
            ruleKey: 'end_season_insecticide_restriction',
            productName: p.productName,
            messageUK: `«${p.productName}» не рекомендовано у двох останніх обробках сезону перед збиранням врожаю.`,
            messageEN: `"${p.productName}" is not recommended in the last 2 sprays before harvest.`,
          });
        }

        if (
          operationalPlan.cropType === CropType.Tomato &&
          foliarPos < 6 &&
          p.type === 'insecticide' &&
          p.controls?.mites &&
          !p.controls?.aphids &&
          !p.controls?.thrips &&
          !p.controls?.whiteflies
        ) {
          pushIssue({
            category: 'stage',
            severity: 'warning',
            treatmentIndex: origIdx,
            ruleKey: 'tomato_early_miticide',
            productName: p.productName,
            messageUK: `Спеціалізований акарицид «${p.productName}» на томаті за базовою схемою застосовують з 6-ї листкової обробки.`,
            messageEN: `Specialized miticide "${p.productName}" on Tomato is normally scheduled from spray #6+.`,
          });
        }
      }

      // Crop catalog registration advisory
      const effectiveTrCrop = (tr.isInterimTreatment && tr.interimCropType) || operationalPlan.cropType;
      const trCropRegisteredNames =
        effectiveTrCrop === operationalPlan.cropType
          ? cropRegisteredNames
          : buildCropProductNameSet(effectiveTrCrop, effectiveCropData);
      if (trCropRegisteredNames && !trCropRegisteredNames.has(nameKey)) {
        pushIssue({
          category: 'stage',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'not_registered_for_crop',
          productName: p.productName,
          messageUK: `Препарат «${p.productName}» відсутній у базовому каталозі культури «${effectiveTrCrop}» — перевірте реєстрацію.`,
          messageEN: `"${p.productName}" is not listed in the base catalog for ${effectiveTrCrop} — verify registration.`,
        });
      }
    });

    // 3. Foliar tank-mix composition & chronological anti-resistance extensions
    if (isFoliar) {
      if (effectiveProducts.length > 4) {
        pushIssue({
          category: 'composition',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'mix_size_exceeded',
          messageUK: `У баковій суміші ${effectiveProducts.length} препаратів (базовий стандарт формування — до 4 препаратів).`,
          messageEN: `Tank mix contains ${effectiveProducts.length} products (standard formation limit is 4).`,
        });
      }

      const fungicides = effectiveProducts.filter((p): p is Fungicide & { type: 'fungicide' } => p.type === 'fungicide');
      const insecticides = effectiveProducts.filter((p): p is Insecticide & { type: 'insecticide' } => p.type === 'insecticide');

      const contactFungicides = fungicides.filter((f) => f.category === 1);
      const systemicFungicides = fungicides.filter((f) => f.category === 2);
      const specialSystemicFungicides = fungicides.filter((f) =>
        SPECIAL_SYSTEMIC_FUNGICIDES.has(f.productName.trim().toLowerCase())
      );

      if (contactFungicides.length > 1) {
        pushIssue({
          category: 'composition',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'multiple_contact_fungicides',
          messageUK: `У суміші ${contactFungicides.length} контактні фунгіциди (допускається не більше 1 на обробку).`,
          messageEN: `${contactFungicides.length} contact fungicides in one mix (max 1 recommended).`,
        });
      }

      if (contactFungicides.length > 0 && specialSystemicFungicides.length > 0) {
        pushIssue({
          category: 'composition',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'contact_plus_special_systemic',
          messageUK: `Спеціальний системний фунгіцид (${specialSystemicFungicides.map((s) => s.productName).join(', ')}) не поєднується з контактним фунгіцидом (${contactFungicides.map((c) => c.productName).join(', ')}).`,
          messageEN: `Special systemic fungicide (${specialSystemicFungicides.map((s) => s.productName).join(', ')}) should not be tank-mixed with contact fungicide.`,
        });
      }

      if (foliarPos <= 3 && totalFoliar > 3 && systemicFungicides.length > 0) {
        pushIssue({
          category: 'composition',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'early_foliar_systemic_fungicide',
          messageUK: `Системний фунгіцид (${systemicFungicides.map((s) => s.productName).join(', ')}) у перших 3 листкових обробках (за базовим правилом — контактні).`,
          messageEN: `Systemic fungicide used in early foliar spray #${foliarPos} (contact fungicides preferred in sprays 1–3).`,
        });
      }

      if (foliarPos > 3 && contactFungicides.length > 0 && systemicFungicides.length === 0) {
        pushIssue({
          category: 'composition',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'late_foliar_contact_without_systemic',
          messageUK: `У листковій обробці #${foliarPos} контактний фунгіцид без системного партнера.`,
          messageEN: `Foliar spray #${foliarPos} uses contact fungicide without a systemic partner.`,
        });
      }

      if (insecticides.length > 2) {
        pushIssue({
          category: 'composition',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'too_many_insecticides',
          messageUK: `У баковій суміші ${insecticides.length} інсектициди (рекомендовано до 2).`,
          messageEN: `${insecticides.length} insecticides in one spray (max 2 recommended).`,
        });
      }

      const contactInsecticides = insecticides.filter((ins) => ins.systemicType === 'контактний');
      if (contactInsecticides.length > 1) {
        pushIssue({
          category: 'composition',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'multiple_contact_insecticides',
          messageUK: `У суміші ${contactInsecticides.length} контактні інсектициди (допускається не більше 1).`,
          messageEN: `${contactInsecticides.length} strictly contact insecticides in one mix (max 1 recommended).`,
        });
      }

      // Two multi-site fungicides of same FRAC code in mix + FRAC 1 count
      const multiSiteInMix = new Map<string, string>();
      const currIrac = new Set<string>();
      let currUsedCopper = false;

      effectiveProducts.forEach((p) => {
        const res = getProductResistanceSummary(p);
        if (res.system === 'FRAC') {
          if (res.codeStrings.includes('1')) {
            frac1Count += 1;
            if (frac1Count > 2) {
              pushIssue({
                category: 'resistance',
                severity: 'warning',
                treatmentIndex: origIdx,
                ruleKey: 'frac1_seasonal_limit',
                productName: p.productName,
                messageUK: `FRAC 1 (${p.productName}) застосовано ${frac1Count}-й раз за сезон (рекомендовано максимум 2 рази).`,
                messageEN: `FRAC 1 (${p.productName}) used ${frac1Count} times this season (max 2 recommended).`,
              });
            }
          }
          if (res.isMultiSiteOnly) {
            res.codeStrings.forEach((code) => {
              const prevOwner = multiSiteInMix.get(code);
              if (prevOwner && prevOwner !== p.productName) {
                pushIssue({
                  category: 'resistance',
                  severity: 'warning',
                  treatmentIndex: origIdx,
                  ruleKey: 'duplicate_multisite_frac_mix',
                  productName: p.productName,
                  messageUK: `У баковій суміші два мультисайтові фунгіциди однієї групи FRAC ${code} (${prevOwner} та ${p.productName}).`,
                  messageEN: `Two multi-site fungicides with FRAC ${code} in one tank mix.`,
                });
              } else if (!prevOwner) {
                multiSiteInMix.set(code, p.productName);
              }
            });
          }
        } else if (res.system === 'IRAC') {
          res.codeStrings.forEach((c) => currIrac.add(c));
        }

        if (isCopperBasedProduct(p)) {
          currUsedCopper = true;
        }
      });

      // Consecutive copper check
      if (currUsedCopper && prevFoliarUsedCopper) {
        pushIssue({
          category: 'resistance',
          severity: 'warning',
          treatmentIndex: origIdx,
          ruleKey: 'consecutive_copper',
          messageUK: `Мідьвмісний фунгіцид застосовано у двох послідовних обробках — рекомендоване чергування.`,
          messageEN: `Copper-based fungicide used in two consecutive sprays — alternation recommended.`,
        });
      }

      // 2-treatment IRAC window check (skip-1 spray, i.e., prev2Irac)
      currIrac.forEach((code) => {
        if (prev2Irac.has(code) && !prev1Irac.has(code)) {
          pushIssue({
            category: 'resistance',
            severity: 'warning',
            treatmentIndex: origIdx,
            ruleKey: 'irac_two_step_window',
            messageUK: `Антирезистентне вікно IRAC ${code}: повтор діючого механізму через 1 обробку (~14–21 день покоління шкідника).`,
            messageEN: `IRAC ${code} reused within a 2-spray (~21-day) pest generation window.`,
          });
        }
      });

      prev2Irac = prev1Irac;
      prev1Irac = currIrac;
      prevFoliarUsedCopper = currUsedCopper;
    }
  });

  const systemRuleIssuesByTreatment: Record<number, OperationalRuleViolation[]> = {};
  systemRuleIssues.forEach((iss) => {
    if (!systemRuleIssuesByTreatment[iss.treatmentIndex]) {
      systemRuleIssuesByTreatment[iss.treatmentIndex] = [];
    }
    systemRuleIssuesByTreatment[iss.treatmentIndex].push(iss);
  });

  const resistanceErrorCount = resistance.issues.filter((i) => i.severity === 'error').length;
  const resistanceWarningCount = resistance.issues.filter((i) => i.severity === 'warning').length;
  const rotationViolationCount = rotation.exceededProducts.length;
  const ruleErrorCount = systemRuleIssues.filter((i) => i.severity === 'error').length;
  const ruleWarningCount = systemRuleIssues.filter((i) => i.severity === 'warning').length;

  const totalErrorCount =
    compat.errorCount + resistanceErrorCount + rotationViolationCount + ruleErrorCount;
  const totalWarningCount =
    compat.warningCount + resistanceWarningCount + ruleWarningCount;

  return {
    compatibilityIssuesByTreatment,
    compatibilityErrorCount: compat.errorCount,
    compatibilityWarningCount: compat.warningCount,
    resistanceIssuesByTreatment,
    resistanceErrorCount,
    resistanceWarningCount,
    rotationViolationsByTreatment,
    rotationViolationCount,
    systemRuleIssues,
    systemRuleIssuesByTreatment,
    ruleErrorCount,
    ruleWarningCount,
    totalErrorCount,
    totalWarningCount,
    isVerified: totalErrorCount === 0,
  };
}

export interface CandidateEvaluationResult {
  compatResult: PairCompatibilityResult;
  hasDuplicateAiInMix: boolean;
  duplicateAiTokens: string[];
  hasMixFracIracConflict: boolean;
  hasAdjacentFracIracConflict: boolean;
  hasConsecutiveCopper: boolean;
  rotationUsed: number;
  rotationMax: number;
  isRotationReached: boolean;
  isBlockedByPreCare: boolean;
  isBlockedByPirinexStage: boolean;
  isBlockedByAdama: boolean;
  hasHardBlock: boolean;
  isRegisteredForCrop: boolean;
  blockReasons: Array<{ messageUK: string; messageEN: string }>;
  warnings: Array<{ messageUK: string; messageEN: string }>;
}

export function evaluateOperationalCandidate(params: {
  candidate: Product;
  operationalPlan: OperationalPlan;
  mode: 'edit' | 'add' | 'execution';
  treatmentIndex: number | null;
  treatmentNumber: number;
  effectiveDateISO: string;
  currentMix: Product[];
  compatibilityDb?: TankMixCompatibilityDatabase;
  effectiveCropData?: Record<CropType, CropData>;
  cropTypeOverride?: CropType;
}): CandidateEvaluationResult {
  const {
    candidate,
    operationalPlan,
    mode,
    treatmentIndex,
    treatmentNumber,
    effectiveDateISO,
    currentMix,
    compatibilityDb,
    effectiveCropData,
    cropTypeOverride,
  } = params;

  const activeCropType = cropTypeOverride || operationalPlan.cropType;
  const knownPreCareSet = buildKnownPreCareSet(effectiveCropData);
  const cropRegisteredNames = buildCropProductNameSet(activeCropType, effectiveCropData);
  const nameKey = candidate.productName.trim().toLowerCase();

  const isRegisteredForCrop =
    !cropRegisteredNames || cropRegisteredNames.has(nameKey);

  // Build simulated chronological list WITHOUT candidate to inspect chronological neighbors & rotation counts
  const simulatedTreatments: OperationalTreatment[] = (operationalPlan.plan || []).map(
    (tr, idx) => {
      if (mode !== 'add' && treatmentIndex === idx) {
        return {
          ...tr,
          treatmentNumber,
          scheduledDateOverride: effectiveDateISO || tr.scheduledDateOverride,
          actualDate:
            mode === 'execution' ? effectiveDateISO || tr.actualDate : tr.actualDate,
          products: currentMix,
          actualProducts: mode === 'execution' ? currentMix : tr.actualProducts,
        };
      }
      return tr;
    }
  );

  const previewMarkerIdx =
    mode !== 'add' && treatmentIndex !== null ? treatmentIndex : simulatedTreatments.length;

  if (mode === 'add') {
    simulatedTreatments.push({
      operationalId: '__candidate_preview__',
      treatmentNumber,
      products: currentMix,
      uncoveredTargets: [],
      interval: 0,
      scheduledDateOverride: effectiveDateISO || undefined,
      status: 'planned_modified',
      isAddedOperationally: true,
    });
  }

  const simulatedPlan: OperationalPlan = {
    ...operationalPlan,
    plan: simulatedTreatments,
  };
  const chrono = buildChronologicalActiveTreatments(simulatedPlan);
  const chronoPos = chrono.findIndex((item) => item.origIdx === previewMarkerIdx);

  const adjacentProducts: Product[] = [];
  if (chronoPos > 0) {
    adjacentProducts.push(...chrono[chronoPos - 1].effectiveProducts);
  }
  if (chronoPos >= 0 && chronoPos < chrono.length - 1) {
    adjacentProducts.push(...chrono[chronoPos + 1].effectiveProducts);
  }
  // If current is foliar #1, also include stage 0 fertigation insecticide if not already in chronoPos - 1
  if (treatmentNumber > 0) {
    const fert = chrono.find((c) => c.tr.treatmentNumber === 0);
    if (fert && chronoPos > 0 && chrono[chronoPos - 1].origIdx !== fert.origIdx) {
      const foliarBefore = chrono.slice(0, chronoPos).filter((c) => c.tr.treatmentNumber > 0);
      if (foliarBefore.length === 0) {
        adjacentProducts.push(...fert.effectiveProducts);
      }
    }
  }

  // Rotation count across all OTHER treatments + current mix
  let rotationUsed = 0;
  chrono.forEach((item) => {
    item.effectiveProducts.forEach((p) => {
      if (p.productName.trim().toLowerCase() === nameKey) {
        rotationUsed += 1;
      }
    });
  });
  const rotationMax = getProductMaxApplications(candidate.productName, compatibilityDb);
  const isRotationReached = rotationUsed >= rotationMax;

  // Duplicate active ingredient in current mix
  const currentMixTokens = new Set<string>();
  currentMix.forEach((p) => getNormalizedActiveTokens(p).forEach((t) => currentMixTokens.add(t)));
  const duplicateAiTokens = getNormalizedActiveTokens(candidate).filter((t) =>
    currentMixTokens.has(t)
  );
  const hasDuplicateAiInMix = duplicateAiTokens.length > 0;

  // Tank-mix compatibility
  const compatResult = checkCandidateAgainstMix(candidate, currentMix, compatibilityDb);

  // FRAC / IRAC mix & adjacent checks
  const res = getProductResistanceSummary(candidate);
  const mixSingleFrac = new Set<string>();
  const mixIrac = new Set<string>();
  currentMix.forEach((p) => {
    const r = getProductResistanceSummary(p);
    if (r.system === 'FRAC') r.singleSiteCodes.forEach((c) => mixSingleFrac.add(c));
    if (r.system === 'IRAC') r.codeStrings.forEach((c) => mixIrac.add(c));
  });

  const adjSingleFrac = new Set<string>();
  const adjIrac = new Set<string>();
  adjacentProducts.forEach((p) => {
    const r = getProductResistanceSummary(p);
    if (r.system === 'FRAC') r.singleSiteCodes.forEach((c) => adjSingleFrac.add(c));
    if (r.system === 'IRAC') r.codeStrings.forEach((c) => adjIrac.add(c));
  });

  const hasMixFracIracConflict =
    (res.system === 'FRAC' && res.singleSiteCodes.some((c) => mixSingleFrac.has(c))) ||
    (res.system === 'IRAC' && res.codeStrings.some((c) => mixIrac.has(c)));

  const hasAdjacentFracIracConflict =
    (res.system === 'FRAC' && res.singleSiteCodes.some((c) => adjSingleFrac.has(c))) ||
    (res.system === 'IRAC' && res.codeStrings.some((c) => adjIrac.has(c)));

  const hasConsecutiveCopper =
    isCopperBasedProduct(candidate) && adjacentProducts.some((p) => isCopperBasedProduct(p));

  const blockReasons: Array<{ messageUK: string; messageEN: string }> = [];
  const warnings: Array<{ messageUK: string; messageEN: string }> = [];

  // Hard blocks (PreCare, Pirinex outside fertigation, ADAMA-only)
  let isBlockedByPirinexStage = false;
  if (candidate.type === 'insecticide' && isPirinexProductName(nameKey) && treatmentNumber !== 0) {
    isBlockedByPirinexStage = true;
    blockReasons.push({
      messageUK: `${candidate.productName} дозволено лише у фертигацію (етап №0).`,
      messageEN: `${candidate.productName} is permitted only in fertigation (Stage 0).`,
    });
  }

  let isBlockedByPreCare = false;
  if (operationalPlan.isPreCare) {
    const pc = isProductPreCareCompliant(
      candidate,
      operationalPlan.cropType,
      treatmentNumber,
      knownPreCareSet
    );
    if (!pc.ok) {
      isBlockedByPreCare = true;
      if (pc.reasonKey === 'precare_aktara_non_seedling') {
        blockReasons.push({
          messageUK: `PreCare: Актара дозволена лише при обробці розсади.`,
          messageEN: `PreCare: Aktara allowed only on seedling treatment.`,
        });
      } else if (pc.reasonKey === 'precare_pirinex_non_fertigation') {
        blockReasons.push({
          messageUK: `PreCare: Пірінекс дозволений лише у фертигацію.`,
          messageEN: `PreCare: Pirinex allowed only on fertigation.`,
        });
      } else {
        blockReasons.push({
          messageUK: `Не відповідає режиму PreCare.`,
          messageEN: `Not PreCare compliant.`,
        });
      }
    }
  }

  let isBlockedByAdama = false;
  if (operationalPlan.isAdamaOnly && !isAdamaProductName(candidate.productName)) {
    isBlockedByAdama = true;
    blockReasons.push({
      messageUK: `Обмеження «Тільки ADAMA».`,
      messageEN: `ADAMA-only mode restriction.`,
    });
  }

  if (hasDuplicateAiInMix) {
    blockReasons.push({
      messageUK: `Дублює ДР у суміші: ${duplicateAiTokens.join(', ')}.`,
      messageEN: `Duplicate AI in mix: ${duplicateAiTokens.join(', ')}.`,
    });
  }
  if (compatResult.status === 'incompatible') {
    blockReasons.push({
      messageUK: `Несумісна бакова суміш.`,
      messageEN: `Incompatible tank mix.`,
    });
  }
  if (hasMixFracIracConflict) {
    blockReasons.push({
      messageUK: `Дублює код ${res.displayBadge} у суміші.`,
      messageEN: `Duplicates ${res.displayBadge} in mix.`,
    });
  }
  if (hasAdjacentFracIracConflict) {
    blockReasons.push({
      messageUK: `Повтор ${res.displayBadge} у суміжній обробці.`,
      messageEN: `Consecutive ${res.displayBadge} repetition.`,
    });
  }
  if (isRotationReached) {
    blockReasons.push({
      messageUK: `Перевищує ліміт ротації (${rotationUsed}/${rotationMax}).`,
      messageEN: `Exceeds rotation limit (${rotationUsed}/${rotationMax}).`,
    });
  }

  // Stage / Composition warnings
  const foliarList = chrono.filter((c) => c.tr.treatmentNumber > 0);
  const foliarIdx = foliarList.findIndex((c) => c.origIdx === previewMarkerIdx);
  const foliarPos = foliarIdx >= 0 ? foliarIdx + 1 : 0;
  const totalFoliar = foliarList.length;

  if (treatmentNumber > 0) {
    if (
      (candidate.type === 'fungicide' && SOIL_FUNGICIDES.has(nameKey)) ||
      (candidate.type === 'insecticide' && SOIL_INSECTICIDES.has(nameKey) && !isPirinexProductName(nameKey))
    ) {
      warnings.push({
        messageUK: `Ґрунтовий / краплинний препарат у листковій обробці.`,
        messageEN: `Soil/drip product in foliar treatment.`,
      });
    }
    if (candidate.type === 'insecticide' && DELAYED_INSECTICIDES.has(nameKey) && foliarPos > 0 && foliarPos <= 2) {
      warnings.push({
        messageUK: `Застосовується лише з 3-ї листкової обробки.`,
        messageEN: `Recommended from foliar spray #3+.`,
      });
    }
    if (
      candidate.type === 'insecticide' &&
      END_SEASON_RESTRICTED_INSECTICIDES.has(nameKey) &&
      totalFoliar >= 3 &&
      foliarPos >= totalFoliar - 1
    ) {
      warnings.push({
        messageUK: `Не рекомендовано в останніх 2 обробках.`,
        messageEN: `Not recommended in last 2 sprays.`,
      });
    }
    if (candidate.type === 'fungicide' && candidate.category === 1 && currentMix.some((m) => m.type === 'fungicide' && m.category === 1)) {
      warnings.push({
        messageUK: `У суміші вже є контактний фунгіцид.`,
        messageEN: `Contact fungicide already in mix.`,
      });
    }
    if (
      (candidate.type === 'fungicide' &&
        candidate.category === 1 &&
        currentMix.some((m) => SPECIAL_SYSTEMIC_FUNGICIDES.has(m.productName.trim().toLowerCase()))) ||
      (SPECIAL_SYSTEMIC_FUNGICIDES.has(nameKey) &&
        currentMix.some((m) => m.type === 'fungicide' && m.category === 1))
    ) {
      warnings.push({
        messageUK: `Не поєднується з контактним/спеціальним системним фунгіцидом.`,
        messageEN: `Avoid mixing contact + special systemic fungicide.`,
      });
    }
    if (hasConsecutiveCopper) {
      warnings.push({
        messageUK: `Мідь у двох послідовних обробках.`,
        messageEN: `Consecutive copper spray.`,
      });
    }
  }

  if (!isRegisteredForCrop) {
    warnings.push({
      messageUK: `Відсутній у довіднику культури ${activeCropType}.`,
      messageEN: `Not in ${activeCropType} base catalog.`,
    });
  }

  return {
    compatResult,
    hasDuplicateAiInMix,
    duplicateAiTokens,
    hasMixFracIracConflict,
    hasAdjacentFracIracConflict,
    hasConsecutiveCopper,
    rotationUsed,
    rotationMax,
    isRotationReached,
    isBlockedByPreCare,
    isBlockedByPirinexStage,
    isBlockedByAdama,
    hasHardBlock: isBlockedByPreCare || isBlockedByPirinexStage || isBlockedByAdama,
    isRegisteredForCrop,
    blockReasons,
    warnings,
  };
}
