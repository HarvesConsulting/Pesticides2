import {
  CompatibilityRule,
  CompatibilityStatus,
  CropData,
  CustomProductEntry,
  Plan,
  Product,
  ProductFormulationMapping,
  TankMixCompatibilityDatabase,
} from '../types';
import { cropData } from '../data/cropData';
import { getEffectiveCropData } from './productCatalogService';
import { getManufacturer } from '../data/manufacturers';
import { getDefaultFormulation } from '../data/formulations';
import {
  DEFAULT_FORMULATION_MATRIX_RULES,
  buildFormulationPairKey,
} from '../data/formulationMatrix';
import { DEFAULT_ACTIVE_INGREDIENT_RULES } from '../data/activeIngredientRules';
import { ResistanceClassMeta } from '../data/resistanceClasses';
import {
  getFungicideFracInfos,
  getInsecticideIracInfos,
  splitActiveIngredients,
} from './resistanceService';

export const DEFAULT_MAX_APPLICATIONS_PER_ROTATION = 2;
export const MAX_ALLOWED_APPLICATIONS_LIMIT = 50;

export interface FormulationOption {
  code: string;
  nameUK: string;
  nameEN: string;
}

export const STANDARD_FORMULATIONS: FormulationOption[] = [
  { code: 'КС', nameUK: 'КС — Концентрат суспензії (SC)', nameEN: 'SC — Suspension Concentrate' },
  { code: 'КЕ', nameUK: 'КЕ — Концентрат емульсії (EC)', nameEN: 'EC — Emulsifiable Concentrate' },
  { code: 'ВГ', nameUK: 'ВГ — Водорозчинні гранули (WG / WDG)', nameEN: 'WG — Water-Dispersible Granules' },
  { code: 'ЗП', nameUK: 'ЗП — Змочуваний порошок (WP)', nameEN: 'WP — Wettable Powder' },
  { code: 'ВП', nameUK: 'ВП — Водорозчинний порошок (SP)', nameEN: 'SP — Water-Soluble Powder' },
  { code: 'РК', nameUK: 'РК — Розчинний концентрат (SL)', nameEN: 'SL — Soluble Concentrate' },
  { code: 'ВРК', nameUK: 'ВРК — Водорозчинний концентрат (WSC)', nameEN: 'WSC — Water-Soluble Concentrate' },
  { code: 'ВРГ', nameUK: 'ВРГ — Водорозчинні гранули (SG)', nameEN: 'SG — Water-Soluble Granules' },
  { code: 'МКС', nameUK: 'МКС — Мікрокапсульована суспензія (CS / ZC)', nameEN: 'CS — Capsule Suspension' },
  { code: 'МД', nameUK: 'МД — Масляна дисперсія (OD / ОД)', nameEN: 'OD — Oil Dispersion' },
  { code: 'ЕВ', nameUK: 'ЕВ — Емульсія, масло у воді (EW)', nameEN: 'EW — Oil-in-Water Emulsion' },
  { code: 'СЕ', nameUK: 'СЕ — Суспо-емульсія (SE)', nameEN: 'SE — Suspo-Emulsion' },
  { code: 'ДК', nameUK: 'ДК — Дисперсійний концентрат (DC)', nameEN: 'DC — Dispersible Concentrate' },
  { code: 'КМ', nameUK: 'КМ — Концентрат мікроемульсії (ME)', nameEN: 'ME — Micro-Emulsion' },
  { code: 'ТК', nameUK: 'ТК — Текучий концентрат (FS)', nameEN: 'FS — Flowable Concentrate' },
  { code: 'Г', nameUK: 'Г — Гранули (GR)', nameEN: 'GR — Granules' },
];

const FORMULATION_SYNONYMS: Record<string, string> = {
  SC: 'КС',
  EC: 'КЕ',
  WG: 'ВГ',
  WDG: 'ВГ',
  ВДГ: 'ВГ',
  DF: 'ВГ',
  WP: 'ЗП',
  SL: 'РК',
  WSC: 'ВРК',
  SG: 'ВРГ',
  SP: 'ВП',
  CS: 'МКС',
  ZC: 'МКС',
  OD: 'МД',
  ОД: 'МД',
  EW: 'ЕВ',
  SE: 'СЕ',
  DC: 'ДК',
  ME: 'КМ',
  FS: 'ТК',
  GR: 'Г',
};

export interface CatalogProductEntry {
  productName: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  formulation: string;
  type: 'fungicide' | 'insecticide' | 'herbicide';
  manufacturer: string;
  product: Product;
}

export interface CatalogActiveIngredientEntry {
  name: string;
  normalized: string;
  nameEN?: string;
  types: Array<'fungicide' | 'insecticide' | 'herbicide'>;
  fracCodes: ResistanceClassMeta[];
  iracCodes: ResistanceClassMeta[];
  products: Array<{
    productName: string;
    type: 'fungicide' | 'insecticide' | 'herbicide';
    formulation: string;
  }>;
}

export interface CompatibilityIssueDetail {
  ruleId: string;
  direction: 'formulation' | 'active_ingredient';
  status: CompatibilityStatus;
  matchedA: string;
  matchedB: string;
  productAName: string;
  productBName: string;
  note?: string;
}

export interface PairCompatibilityResult {
  status: CompatibilityStatus;
  issues: CompatibilityIssueDetail[];
}

export interface PlanCompatibilityAnalysis {
  isCompatible: boolean;
  errorCount: number;
  warningCount: number;
  activeRulesCount: number;
  issuesByTreatment: Record<number, CompatibilityIssueDetail[]>;
  allIssues: Array<CompatibilityIssueDetail & { treatmentIndex: number; treatmentNumber: number }>;
}

export function normalizeFormulationCode(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  return FORMULATION_SYNONYMS[cleaned] || cleaned;
}

export function normalizeActiveIngredientToken(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getProductActiveIngredientTokens(product: Product): Array<{ raw: string; normalized: string }> {
  const tokens: Array<{ raw: string; normalized: string }> = [];
  const seen = new Set<string>();

  const pushParts = (source?: string) => {
    if (!source) return;
    splitActiveIngredients(source).forEach((part) => {
      const norm = normalizeActiveIngredientToken(part);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        tokens.push({ raw: part.trim(), normalized: norm });
      }
    });
  };

  pushParts(product.activeIngredient);
  pushParts(product.activeIngredientEN);
  return tokens;
}

export function activeIngredientMatchesRuleItem(productToken: string, ruleItem: string): boolean {
  const normToken = normalizeActiveIngredientToken(productToken);
  const normRule = normalizeActiveIngredientToken(ruleItem);
  if (!normToken || !normRule) return false;
  if (normToken === normRule) return true;

  // Allow broader family matches like "мідь" / "міді" matching "міді гідроксид"
  if (normRule.length >= 4 && normToken.includes(normRule)) return true;
  if (normToken.length >= 4 && normRule.includes(normToken)) return true;

  // Handle "мідь" stem ("мід") matching "міді ..."
  if ((normRule === 'мідь' || normRule === 'міді') && normToken.includes('мід')) return true;
  if ((normToken === 'мідь' || normToken === 'міді') && normRule.includes('мід')) return true;

  return false;
}

export function getFormulationMap(
  mappings: ProductFormulationMapping[]
): Map<string, ProductFormulationMapping> {
  const map = new Map<string, ProductFormulationMapping>();
  mappings.forEach((m) => {
    map.set(m.productName.trim().toLowerCase(), m);
  });
  return map;
}

export function getProductFormulation(
  productName: string,
  db?: TankMixCompatibilityDatabase,
  explicitFormulation?: string
): string {
  const key = productName.trim().toLowerCase();
  if (db && db.productFormulations && db.productFormulations.length > 0) {
    const match = db.productFormulations.find(
      (m) => m.productName.trim().toLowerCase() === key
    );
    if (match && match.formulation) return match.formulation;
  }
  if (explicitFormulation && explicitFormulation.trim()) {
    return explicitFormulation.trim();
  }
  return getDefaultFormulation(productName);
}

export function getProductMaxApplications(
  productName: string,
  db?: TankMixCompatibilityDatabase
): number {
  const key = productName.trim().toLowerCase();
  if (key && db && db.productRotationLimits && db.productRotationLimits.length > 0) {
    const match = db.productRotationLimits.find(
      (m) => m.productName.trim().toLowerCase() === key
    );
    if (match && Number.isFinite(match.maxApplications) && match.maxApplications >= 1) {
      return Math.min(MAX_ALLOWED_APPLICATIONS_LIMIT, Math.round(match.maxApplications));
    }
  }
  return DEFAULT_MAX_APPLICATIONS_PER_ROTATION;
}

export interface ProductRotationViolation {
  productName: string;
  count: number;
  maxAllowed: number;
  treatmentIndices: number[];
}

export interface PlanRotationAnalysis {
  isCompliant: boolean;
  countsByProduct: Record<string, number>;
  exceededProducts: ProductRotationViolation[];
  exceededByTreatment: Record<number, Array<{ productName: string; count: number; maxAllowed: number }>>;
}

export function getPlanProductUsageCounts(plan: Plan[]): Record<string, number> {
  const counts: Record<string, number> = {};
  (plan || []).forEach((treatment) => {
    if (!treatment || !treatment.products) return;
    treatment.products.forEach((p) => {
      const key = p.productName.trim().toLowerCase();
      if (key) {
        counts[key] = (counts[key] || 0) + 1;
      }
    });
  });
  return counts;
}

export function analyzePlanRotationLimits(
  plan: Plan[],
  db?: TankMixCompatibilityDatabase
): PlanRotationAnalysis {
  const countsByProduct: Record<string, number> = {};
  const displayNameByKey: Record<string, string> = {};
  const treatmentIndicesByKey: Record<string, number[]> = {};

  (plan || []).forEach((treatment, treatmentIndex) => {
    if (!treatment || !treatment.products) return;
    treatment.products.forEach((p) => {
      const key = p.productName.trim().toLowerCase();
      if (!key) return;
      countsByProduct[key] = (countsByProduct[key] || 0) + 1;
      if (!displayNameByKey[key]) {
        displayNameByKey[key] = p.productName;
      }
      if (!treatmentIndicesByKey[key]) {
        treatmentIndicesByKey[key] = [];
      }
      if (!treatmentIndicesByKey[key].includes(treatmentIndex)) {
        treatmentIndicesByKey[key].push(treatmentIndex);
      }
    });
  });

  const exceededProducts: ProductRotationViolation[] = [];
  const exceededByTreatment: Record<number, Array<{ productName: string; count: number; maxAllowed: number }>> = {};

  Object.entries(countsByProduct).forEach(([key, count]) => {
    const productName = displayNameByKey[key];
    const maxAllowed = getProductMaxApplications(productName, db);
    if (count > maxAllowed) {
      const indices = treatmentIndicesByKey[key] || [];
      exceededProducts.push({
        productName,
        count,
        maxAllowed,
        treatmentIndices: indices,
      });
      indices.forEach((tIdx) => {
        if (!exceededByTreatment[tIdx]) {
          exceededByTreatment[tIdx] = [];
        }
        exceededByTreatment[tIdx].push({ productName, count, maxAllowed });
      });
    }
  });

  return {
    isCompliant: exceededProducts.length === 0,
    countsByProduct,
    exceededProducts,
    exceededByTreatment,
  };
}

export function getFormulationLabel(code: string, language: string = 'uk'): string {
  if (!code) return '';
  const norm = normalizeFormulationCode(code);
  const found = STANDARD_FORMULATIONS.find((f) => f.code === norm || f.code === code.trim().toUpperCase());
  if (!found) return code;
  return language === 'uk' ? found.nameUK : found.nameEN;
}

const STATUS_SEVERITY: Record<CompatibilityStatus, number> = {
  compatible: 0,
  conditional: 1,
  incompatible: 2,
};

function mergeStatus(a: CompatibilityStatus, b: CompatibilityStatus): CompatibilityStatus {
  return STATUS_SEVERITY[a] >= STATUS_SEVERITY[b] ? a : b;
}

export function getFormulationPairKey(itemA: string, itemB: string): string {
  const normA = normalizeFormulationCode(itemA) || itemA.trim().toUpperCase();
  const normB = normalizeFormulationCode(itemB) || itemB.trim().toUpperCase();
  return buildFormulationPairKey(normA, normB);
}

export function getActiveIngredientPairKey(itemA: string, itemB: string): string {
  const normA = normalizeActiveIngredientToken(itemA) || itemA.trim().toLowerCase();
  const normB = normalizeActiveIngredientToken(itemB) || itemB.trim().toLowerCase();
  return normA <= normB ? `${normA}::${normB}` : `${normB}::${normA}`;
}

export function getEffectiveCompatibilityRules(
  db?: TankMixCompatibilityDatabase
): CompatibilityRule[] {
  const userRules = db?.rules || [];
  const formulationPairMap = new Map<string, CompatibilityRule>();
  const aiPairMap = new Map<string, CompatibilityRule>();

  DEFAULT_FORMULATION_MATRIX_RULES.forEach((rule) => {
    const key = getFormulationPairKey(rule.itemA, rule.itemB);
    formulationPairMap.set(key, rule);
  });

  DEFAULT_ACTIVE_INGREDIENT_RULES.forEach((rule) => {
    const key = getActiveIngredientPairKey(rule.itemA, rule.itemB);
    aiPairMap.set(key, rule);
  });

  userRules.forEach((rule) => {
    if (rule.ruleType === 'formulation') {
      const key = getFormulationPairKey(rule.itemA, rule.itemB);
      if (key) {
        formulationPairMap.set(key, rule);
      }
    } else if (rule.ruleType === 'active_ingredient') {
      const key = getActiveIngredientPairKey(rule.itemA, rule.itemB);
      if (key) {
        aiPairMap.set(key, rule);
      }
    }
  });

  return [...Array.from(aiPairMap.values()), ...Array.from(formulationPairMap.values())];
}

export function isNotApplicableGranularRule(rule: CompatibilityRule): boolean {
  if (rule.ruleType !== 'formulation' || rule.status !== 'incompatible') return false;
  const normA = normalizeFormulationCode(rule.itemA);
  const normB = normalizeFormulationCode(rule.itemB);
  return normA === 'Г' || normB === 'Г';
}

export interface PairFormulationSummary {
  productAName: string;
  productBName: string;
  formA: string;
  formB: string;
  status: CompatibilityStatus;
  isNotApplicable: boolean;
  note?: string;
}

export function getMixFormulationPairSummaries(
  products: Product[],
  db?: TankMixCompatibilityDatabase
): PairFormulationSummary[] {
  if (products.length < 2) return [];
  const effectiveRules = getEffectiveCompatibilityRules(db);
  const formRulesByPair = new Map<string, CompatibilityRule>();
  effectiveRules.forEach((r) => {
    if (r.ruleType === 'formulation') {
      formRulesByPair.set(getFormulationPairKey(r.itemA, r.itemB), r);
    }
  });

  const summaries: PairFormulationSummary[] = [];
  for (let i = 0; i < products.length; i++) {
    for (let j = i + 1; j < products.length; j++) {
      const pA = products[i];
      const pB = products[j];
      const formA = getProductFormulation(pA.productName, db, pA.formulation);
      const formB = getProductFormulation(pB.productName, db, pB.formulation);
      if (!formA || !formB) continue;
      const matchedRule = formRulesByPair.get(getFormulationPairKey(formA, formB));
      summaries.push({
        productAName: pA.productName,
        productBName: pB.productName,
        formA,
        formB,
        status: matchedRule ? matchedRule.status : 'compatible',
        isNotApplicable: matchedRule ? isNotApplicableGranularRule(matchedRule) : false,
        note: matchedRule?.note,
      });
    }
  }
  return summaries;
}

export function checkPairCompatibility(
  productA: Product,
  productB: Product,
  db?: TankMixCompatibilityDatabase
): PairCompatibilityResult {
  const effectiveRules = getEffectiveCompatibilityRules(db);
  if (effectiveRules.length === 0) {
    return { status: 'compatible', issues: [] };
  }

  let overallStatus: CompatibilityStatus = 'compatible';
  const issues: CompatibilityIssueDetail[] = [];

  const formA = getProductFormulation(productA.productName, db, productA.formulation);
  const formB = getProductFormulation(productB.productName, db, productB.formulation);
  const normFormA = normalizeFormulationCode(formA);
  const normFormB = normalizeFormulationCode(formB);

  const aiTokensA = getProductActiveIngredientTokens(productA);
  const aiTokensB = getProductActiveIngredientTokens(productB);

  effectiveRules.forEach((rule: CompatibilityRule) => {
    if (rule.ruleType === 'formulation') {
      if (!normFormA || !normFormB) return;
      const ruleA = normalizeFormulationCode(rule.itemA);
      const ruleB = normalizeFormulationCode(rule.itemB);
      if (!ruleA || !ruleB) return;

      const directMatch = normFormA === ruleA && normFormB === ruleB;
      const reverseMatch = normFormA === ruleB && normFormB === ruleA;

      if (directMatch || reverseMatch) {
        overallStatus = mergeStatus(overallStatus, rule.status);
        if (rule.status !== 'compatible') {
          issues.push({
            ruleId: rule.id,
            direction: 'formulation',
            status: rule.status,
            matchedA: formA,
            matchedB: formB,
            productAName: productA.productName,
            productBName: productB.productName,
            note: rule.note,
          });
        }
      }
    } else if (rule.ruleType === 'active_ingredient') {
      const directMatch =
        aiTokensA.some((tA) => activeIngredientMatchesRuleItem(tA.normalized, rule.itemA)) &&
        aiTokensB.some((tB) => activeIngredientMatchesRuleItem(tB.normalized, rule.itemB));
      const reverseMatch =
        aiTokensA.some((tA) => activeIngredientMatchesRuleItem(tA.normalized, rule.itemB)) &&
        aiTokensB.some((tB) => activeIngredientMatchesRuleItem(tB.normalized, rule.itemA));

      if (directMatch || reverseMatch) {
        overallStatus = mergeStatus(overallStatus, rule.status);
        if (rule.status !== 'compatible') {
          issues.push({
            ruleId: rule.id,
            direction: 'active_ingredient',
            status: rule.status,
            matchedA: directMatch ? rule.itemA : rule.itemB,
            matchedB: directMatch ? rule.itemB : rule.itemA,
            productAName: productA.productName,
            productBName: productB.productName,
            note: rule.note,
          });
        }
      }
    }
  });

  return { status: overallStatus, issues };
}

export function checkCandidateAgainstMix(
  candidate: Product,
  currentMix: Product[],
  db?: TankMixCompatibilityDatabase
): PairCompatibilityResult {
  if (currentMix.length === 0) {
    return { status: 'compatible', issues: [] };
  }

  let overallStatus: CompatibilityStatus = 'compatible';
  const allIssues: CompatibilityIssueDetail[] = [];

  for (const partner of currentMix) {
    if (partner.productName === candidate.productName) continue;
    const pairResult = checkPairCompatibility(candidate, partner, db);
    overallStatus = mergeStatus(overallStatus, pairResult.status);
    pairResult.issues.forEach((issue) => allIssues.push(issue));
  }

  return { status: overallStatus, issues: allIssues };
}

export function checkMultiProductMixCompatibility(
  products: Product[],
  db?: TankMixCompatibilityDatabase
): PairCompatibilityResult {
  if (products.length < 2) {
    return { status: 'compatible', issues: [] };
  }

  let overallStatus: CompatibilityStatus = 'compatible';
  const issues: CompatibilityIssueDetail[] = [];
  const seenRulePairs = new Set<string>();

  for (let i = 0; i < products.length; i++) {
    for (let j = i + 1; j < products.length; j++) {
      const pairRes = checkPairCompatibility(products[i], products[j], db);
      overallStatus = mergeStatus(overallStatus, pairRes.status);
      pairRes.issues.forEach((issue) => {
        const dedupKey = `${issue.ruleId}::${[issue.productAName, issue.productBName].sort().join('::')}`;
        if (!seenRulePairs.has(dedupKey)) {
          seenRulePairs.add(dedupKey);
          issues.push(issue);
        }
      });
    }
  }

  return { status: overallStatus, issues };
}

export function analyzePlanCompatibility(
  plan: Plan[],
  db?: TankMixCompatibilityDatabase
): PlanCompatibilityAnalysis {
  const effectiveRules = getEffectiveCompatibilityRules(db);
  const activeRulesCount = effectiveRules.length;
  const issuesByTreatment: Record<number, CompatibilityIssueDetail[]> = {};
  const allIssues: Array<CompatibilityIssueDetail & { treatmentIndex: number; treatmentNumber: number }> = [];
  let errorCount = 0;
  let warningCount = 0;

  if (activeRulesCount === 0 || !plan || plan.length === 0) {
    return {
      isCompatible: true,
      errorCount: 0,
      warningCount: 0,
      activeRulesCount,
      issuesByTreatment,
      allIssues,
    };
  }

  plan.forEach((treatment, treatmentIndex) => {
    if (!treatment || !treatment.products || treatment.products.length < 2) return;
    const mixRes = checkMultiProductMixCompatibility(treatment.products, db);
    if (mixRes.issues.length > 0) {
      issuesByTreatment[treatmentIndex] = mixRes.issues;
      mixRes.issues.forEach((issue) => {
        if (issue.status === 'incompatible') errorCount += 1;
        else if (issue.status === 'conditional') warningCount += 1;
        allIssues.push({
          ...issue,
          treatmentIndex,
          treatmentNumber: treatment.treatmentNumber,
        });
      });
    }
  });

  return {
    isCompatible: errorCount === 0,
    errorCount,
    warningCount,
    activeRulesCount,
    issuesByTreatment,
    allIssues,
  };
}

let cachedCatalogSummary: {
  allProducts: CatalogProductEntry[];
  allActiveIngredients: string[];
  allActiveIngredientEntries: CatalogActiveIngredientEntry[];
} | null = null;

export function getCatalogCompatibilityMetadata(
  customProducts?: CustomProductEntry[]
): {
  allProducts: CatalogProductEntry[];
  allActiveIngredients: string[];
  allActiveIngredientEntries: CatalogActiveIngredientEntry[];
} {
  const hasCustomProducts = Boolean(customProducts && customProducts.length > 0);
  if (!hasCustomProducts && cachedCatalogSummary) return cachedCatalogSummary;

  const productMap = new Map<string, CatalogProductEntry>();
  const aiMap = new Map<string, string>();
  const aiEntryMap = new Map<
    string,
    {
      name: string;
      normalized: string;
      nameEN?: string;
      types: Set<'fungicide' | 'insecticide' | 'herbicide'>;
      fracMap: Map<string, ResistanceClassMeta>;
      iracMap: Map<string, ResistanceClassMeta>;
      productsMap: Map<
        string,
        {
          productName: string;
          type: 'fungicide' | 'insecticide' | 'herbicide';
          formulation: string;
        }
      >;
    }
  >();

  const registerAiFromProduct = (
    productName: string,
    activeIngredient: string,
    activeIngredientEN: string | undefined,
    type: 'fungicide' | 'insecticide' | 'herbicide',
    formulation: string,
    explicitCode?: string
  ) => {
    const ukParts = splitActiveIngredients(activeIngredient);
    const enParts = activeIngredientEN ? splitActiveIngredients(activeIngredientEN) : [];
    const alignedEn = ukParts.length === enParts.length;

    ukParts.forEach((part, idx) => {
      const norm = normalizeActiveIngredientToken(part);
      if (!norm) return;
      if (!aiMap.has(norm)) {
        aiMap.set(norm, part.trim());
      }

      let entry = aiEntryMap.get(norm);
      if (!entry) {
        entry = {
          name: part.trim(),
          normalized: norm,
          nameEN: alignedEn ? enParts[idx]?.trim() : undefined,
          types: new Set(),
          fracMap: new Map(),
          iracMap: new Map(),
          productsMap: new Map(),
        };
        aiEntryMap.set(norm, entry);
      } else if (!entry.nameEN && alignedEn && enParts[idx]) {
        entry.nameEN = enParts[idx].trim();
      }

      entry.types.add(type);
      if (!entry.productsMap.has(productName)) {
        entry.productsMap.set(productName, {
          productName,
          type,
          formulation,
        });
      }

      if (type === 'fungicide') {
        getFungicideFracInfos(part, ukParts.length === 1 ? explicitCode : undefined).forEach(
          (meta) => {
            if (!entry!.fracMap.has(meta.code)) {
              entry!.fracMap.set(meta.code, meta);
            }
          }
        );
      } else if (type === 'insecticide') {
        getInsecticideIracInfos(part, ukParts.length === 1 ? explicitCode : undefined).forEach(
          (meta) => {
            if (!entry!.iracMap.has(meta.code)) {
              entry!.iracMap.set(meta.code, meta);
            }
          }
        );
      }
    });
  };

  const sourceCropData = hasCustomProducts ? getEffectiveCropData(customProducts) : cropData;

  Object.values(sourceCropData).forEach((data: CropData) => {
    data.fungicides.forEach((f) => {
      const defaultForm = f.formulation || getDefaultFormulation(f.productName);
      if (!productMap.has(f.productName)) {
        productMap.set(f.productName, {
          productName: f.productName,
          activeIngredient: f.activeIngredient,
          activeIngredientEN: f.activeIngredientEN,
          formulation: defaultForm,
          type: 'fungicide',
          manufacturer: f.manufacturer || getManufacturer(f.productName),
          product: { ...f, formulation: defaultForm, type: 'fungicide' },
        });
      }
      registerAiFromProduct(
        f.productName,
        f.activeIngredient,
        f.activeIngredientEN,
        'fungicide',
        defaultForm,
        f.fracCode
      );
    });

    data.insecticides.forEach((i) => {
      const defaultForm = i.formulation || getDefaultFormulation(i.productName);
      if (!productMap.has(i.productName)) {
        productMap.set(i.productName, {
          productName: i.productName,
          activeIngredient: i.activeIngredient,
          activeIngredientEN: i.activeIngredientEN,
          formulation: defaultForm,
          type: 'insecticide',
          manufacturer: i.manufacturer || getManufacturer(i.productName),
          product: { ...i, formulation: defaultForm, type: 'insecticide' },
        });
      }
      registerAiFromProduct(
        i.productName,
        i.activeIngredient,
        i.activeIngredientEN,
        'insecticide',
        defaultForm,
        i.iracCode
      );
    });

    data.herbicides.forEach((h) => {
      if (!h.productName.trim()) return;
      const defaultForm = h.formulation || getDefaultFormulation(h.productName);
      if (!productMap.has(h.productName)) {
        productMap.set(h.productName, {
          productName: h.productName,
          activeIngredient: h.activeIngredient,
          activeIngredientEN: h.activeIngredientEN,
          formulation: defaultForm,
          type: 'herbicide',
          manufacturer: h.manufacturer || getManufacturer(h.productName),
          product: {
            ...h,
            formulation: defaultForm,
            type: 'herbicide',
            rateHome: h.applicationInfo,
            rateField: h.applicationInfo,
            controls: { bacteriosis: false, phytophthora: false, rots: false, rootRots: false },
          },
        });
      }
      registerAiFromProduct(
        h.productName,
        h.activeIngredient,
        h.activeIngredientEN,
        'herbicide',
        defaultForm
      );
    });
  });

  const allProducts = Array.from(productMap.values()).sort((a, b) =>
    a.productName.localeCompare(b.productName, 'uk')
  );
  const allActiveIngredients = Array.from(aiMap.values()).sort((a, b) =>
    a.localeCompare(b, 'uk')
  );
  const allActiveIngredientEntries: CatalogActiveIngredientEntry[] = Array.from(
    aiEntryMap.values()
  )
    .map((item) => ({
      name: item.name,
      normalized: item.normalized,
      nameEN: item.nameEN,
      types: Array.from(item.types),
      fracCodes: Array.from(item.fracMap.values()),
      iracCodes: Array.from(item.iracMap.values()),
      products: Array.from(item.productsMap.values()).sort((a, b) =>
        a.productName.localeCompare(b.productName, 'uk')
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));

  const result = {
    allProducts,
    allActiveIngredients,
    allActiveIngredientEntries,
  };
  if (!hasCustomProducts) {
    cachedCatalogSummary = result;
  }
  return result;
}
