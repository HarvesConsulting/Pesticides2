import {
  FRAC_CLASSES,
  IRAC_CLASSES,
  FUNGICIDE_AI_TO_FRAC,
  INSECTICIDE_AI_TO_IRAC,
  ResistanceClassMeta,
} from '../data/resistanceClasses';
import { Plan, Product } from '../types';

const EN_FRAC_FALLBACK: Record<string, string> = {
  'azoxystrobin': '11',
  'pyraclostrobin': '11',
  'trifloxystrobin': '11',
  'famoxadone': '11',
  'picoxystrobin': '11',
  'ametoctradin': '45',
  'benomyl': '1',
  'carbendazim': '1',
  'thiophanate-methyl': '1',
  'boscalid': '7',
  'fluopyram': '7',
  'penthiopyrad': '7',
  'fluxapyroxad': '7',
  'pydiflumetofen': '7',
  'dimethomorph': '40',
  'mandipropamid': '40',
  'iprovalicarb': '40',
  'difenoconazole': '3',
  'penconazole': '3',
  'propiconazole': '3',
  'tebuconazole': '3',
  'cyproconazole': '3',
  'epoxiconazole': '3',
  'prothioconazole': '3',
  'flutriafol': '3',
  'mefentrifluconazole': '3',
  'iprodione': '2',
  'mancozeb': 'M03',
  'propineb': 'M03',
  'metiram': 'M03',
  'metalaxyl': '4',
  'metalaxyl-m': '4',
  'mefenoxam': '4',
  'copper': 'M01',
  'sulfur': 'M02',
  'folpet': 'M04',
  'chlorothalonil': 'M05',
  'propamocarb': '28',
  'fenhexamid': '17',
  'fludioxonil': '12',
  'fluazinam': '29',
  'fluopicolide': '43',
  'fosetyl': 'P07',
  'cymoxanil': '27',
  'cyprodinil': '9',
  'pyrimethanil': '9',
  'oxathiapiprolin': '49',
  'cyazofamid': '21',
  'kasugamycin': '24',
  'streptomyces kasugaensis': '24',
  'bacillus amyloliquefaciens': 'BM02',
  'trichoderma viride': 'BM02',
};

const EN_IRAC_FALLBACK: Record<string, string> = {
  'abamectin': '6',
  'emamectin': '6',
  'acetamiprid': '4A',
  'imidacloprid': '4A',
  'thiamethoxam': '4A',
  'thiacloprid': '4A',
  'sulfoxaflor': '4C',
  'flupyradifurone': '23',
  'bifenthrin': '3A',
  'deltamethrin': '3A',
  'lambda-cyhalothrin': '3A',
  'gamma-cyhalothrin': '3A',
  'beta-cyfluthrin': '3A',
  'cypermethrin': '3A',
  'tefluthrin': '3A',
  'buprofezin': '16',
  'hexythiazox': '10A',
  'dimethoate': '1B',
  'pirimiphos-methyl': '1B',
  'chlorpyrifos': '1B',
  'indoxacarb': '22A',
  'lufenuron': '15',
  'teflubenzuron': '15',
  'novaluron': '15',
  'pymetrozine': '9B',
  'pirimicarb': '9B',
  'flonicamid': '9C',
  'pyriproxyfen': '7C',
  'pyridaben': '21A',
  'fenpyroximate': '21A',
  'spinetoram': '5',
  'spirotetramat': '23',
  'spiromesifen': '23',
  'fipronil': '2B',
  'flubendiamide': '28',
  'chlorantraniliprole': '28',
  'cyantraniliprole': '28',
  'tetraniliprole': '28',
};

export const splitActiveIngredients = (aiString: string): string[] => {
  if (!aiString) return [];
  return aiString
    .split(/\+|,(?!\d)/)
    .map((part) => part.trim().toLowerCase().replace(/\s+/g, ' '))
    .filter(Boolean);
};

const lookupFracCode = (part: string): string | null => {
  if (FUNGICIDE_AI_TO_FRAC[part]) return FUNGICIDE_AI_TO_FRAC[part];
  // Partial / prefix fallback for copper or phosphonate variants
  if (part.includes('міді') || part.includes('мідь') || part.includes('copper')) return 'M01';
  if (part.includes('фосетил') || part.includes('фосфіт') || part.includes('фосфорист') || part.includes('fosetyl')) return 'P07';
  if (part.includes('streptomyces kasugaensis')) return '24';
  if (part.includes('bacillus amyloliquefaciens') || part.includes('trichoderma')) return 'BM02';
  if (part.includes('металаксил') || part.includes('мефеноксам')) return '4';
  if (part.includes('пропамокарб')) return '28';
  for (const [enKey, code] of Object.entries(EN_FRAC_FALLBACK)) {
    if (part.includes(enKey)) return code;
  }
  return null;
};

const lookupIracCode = (part: string): string | null => {
  if (INSECTICIDE_AI_TO_IRAC[part]) return INSECTICIDE_AI_TO_IRAC[part];
  if (part.includes('емамектин')) return '6';
  for (const [enKey, code] of Object.entries(EN_IRAC_FALLBACK)) {
    if (part.includes(enKey)) return code;
  }
  return null;
};

export const getFungicideFracInfos = (
  activeIngredient: string,
  explicitCode?: string
): ResistanceClassMeta[] => {
  const parts = splitActiveIngredients(activeIngredient);
  const seen = new Set<string>();
  const result: ResistanceClassMeta[] = [];

  for (const part of parts) {
    // Skip insecticidal component in seed treatments like Селест Топ (тіаметоксам + флудіоксоніл + дифеноконазол)
    if (INSECTICIDE_AI_TO_IRAC[part] && !FUNGICIDE_AI_TO_FRAC[part]) continue;
    const code = lookupFracCode(part);
    if (code && FRAC_CLASSES[code] && !seen.has(code)) {
      seen.add(code);
      result.push(FRAC_CLASSES[code]);
    }
  }

  if (result.length === 0 && explicitCode && FRAC_CLASSES[explicitCode]) {
    result.push(FRAC_CLASSES[explicitCode]);
  }

  return result;
};

export const getInsecticideIracInfos = (
  activeIngredient: string,
  explicitCode?: string
): ResistanceClassMeta[] => {
  const parts = splitActiveIngredients(activeIngredient);
  const seen = new Set<string>();
  const result: ResistanceClassMeta[] = [];

  for (const part of parts) {
    const code = lookupIracCode(part);
    if (code && IRAC_CLASSES[code] && !seen.has(code)) {
      seen.add(code);
      result.push(IRAC_CLASSES[code]);
    }
  }

  if (result.length === 0 && explicitCode && IRAC_CLASSES[explicitCode]) {
    result.push(IRAC_CLASSES[explicitCode]);
  }

  return result;
};

export interface ProductResistanceSummary {
  system: 'FRAC' | 'IRAC' | null;
  codes: ResistanceClassMeta[];
  codeStrings: string[];
  singleSiteCodes: string[];
  isMixture: boolean;
  isMultiSiteOnly: boolean;
  displayBadge: string;
}

export const getProductResistanceSummary = (
  product: Partial<Product> & { activeIngredient: string; type?: string; fracCode?: string; iracCode?: string; category?: number; systemicType?: string }
): ProductResistanceSummary => {
  let inferredType = product.type;
  if (!inferredType) {
    if ('category' in product && product.category !== undefined) inferredType = 'fungicide';
    else if ('systemicType' in product || ('controls' in product && product.controls && 'aphids' in (product.controls as any))) inferredType = 'insecticide';
    else if ('controls' in product && product.controls && 'phytophthora' in (product.controls as any)) inferredType = 'fungicide';
  }

  if (inferredType === 'fungicide') {
    const codes = getFungicideFracInfos(product.activeIngredient, product.fracCode);
    const codeStrings = codes.map((c) => c.code);
    const singleSiteCodes = codes.filter((c) => !c.isMultiSite).map((c) => c.code);
    const isMultiSiteOnly = codes.length > 0 && singleSiteCodes.length === 0;
    return {
      system: codes.length > 0 ? 'FRAC' : null,
      codes,
      codeStrings,
      singleSiteCodes,
      isMixture: codes.length > 1,
      isMultiSiteOnly,
      displayBadge: codeStrings.length > 0 ? `FRAC ${codeStrings.join(' + ')}` : '',
    };
  }

  if (inferredType === 'insecticide') {
    const codes = getInsecticideIracInfos(product.activeIngredient, product.iracCode);
    const codeStrings = codes.map((c) => c.code);
    return {
      system: codes.length > 0 ? 'IRAC' : null,
      codes,
      codeStrings,
      singleSiteCodes: codeStrings,
      isMixture: codes.length > 1,
      isMultiSiteOnly: false,
      displayBadge: codeStrings.length > 0 ? `IRAC ${codeStrings.join(' + ')}` : '',
    };
  }

  return {
    system: null,
    codes: [],
    codeStrings: [],
    singleSiteCodes: [],
    isMixture: false,
    isMultiSiteOnly: false,
    displayBadge: '',
  };
};

export interface ResistanceIssue {
  treatmentIndex: number;
  system: 'FRAC' | 'IRAC';
  code: string;
  severity: 'error' | 'warning';
  messageUK: string;
  messageEN: string;
}

export interface PlanResistanceReport {
  issues: ResistanceIssue[];
  issuesByTreatment: Record<number, ResistanceIssue[]>;
  fracUsage: Array<{ code: string; meta: ResistanceClassMeta; count: number }>;
  iracUsage: Array<{ code: string; meta: ResistanceClassMeta; count: number }>;
  isCompliant: boolean;
}

export const analyzePlanResistance = (plan: Plan[]): PlanResistanceReport => {
  const issues: ResistanceIssue[] = [];
  const fracCounts: Record<string, number> = {};
  const iracCounts: Record<string, number> = {};

  const foliarTreatments = plan
    .map((t, idx) => ({ treatment: t, index: idx }))
    .filter(({ treatment }) => treatment && treatment.treatmentNumber > 0);

  const totalFoliar = foliarTreatments.length;

  let prevSingleSiteFrac = new Set<string>();
  let prevIrac = new Set<string>();

  // Also check Stage 0 (fertigation) IRAC so foliar #1 is warned if immediately repeating fertigation IRAC
  const fertigation = plan.find((t) => t && t.treatmentNumber === 0);
  if (fertigation) {
    for (const p of fertigation.products || []) {
      if (p.type === 'insecticide') {
        const summary = getProductResistanceSummary(p);
        summary.codeStrings.forEach((c) => prevIrac.add(c));
      }
    }
  }

  for (const { treatment, index } of foliarTreatments) {
    const currSingleSiteFrac = new Set<string>();
    const currIrac = new Set<string>();
    const seenFracInMix = new Set<string>();
    const seenIracInMix = new Set<string>();

    for (const p of treatment.products || []) {
      const summary = getProductResistanceSummary(p);

      if (summary.system === 'FRAC') {
        summary.codeStrings.forEach((code) => {
          fracCounts[code] = (fracCounts[code] || 0) + 1;
        });

        for (const code of summary.singleSiteCodes) {
          if (seenFracInMix.has(code)) {
            issues.push({
              treatmentIndex: index,
              system: 'FRAC',
              code,
              severity: 'error',
              messageUK: `У баковій суміші дублюється FRAC ${code} (${FRAC_CLASSES[code]?.groupNameUK || code}).`,
              messageEN: `Duplicate FRAC ${code} in the same tank mix.`,
            });
          }
          seenFracInMix.add(code);
          if (FRAC_CLASSES[code]?.strictAlternation !== false) {
            currSingleSiteFrac.add(code);
          }
        }
      }

      if (summary.system === 'IRAC') {
        summary.codeStrings.forEach((code) => {
          iracCounts[code] = (iracCounts[code] || 0) + 1;
          if (seenIracInMix.has(code)) {
            issues.push({
              treatmentIndex: index,
              system: 'IRAC',
              code,
              severity: 'error',
              messageUK: `У баковій суміші дублюється IRAC ${code} (${IRAC_CLASSES[code]?.groupNameUK || code}).`,
              messageEN: `Duplicate IRAC ${code} in the same tank mix.`,
            });
          }
          seenIracInMix.add(code);
          currIrac.add(code);
        });
      }
    }

    // Check consecutive single-site FRAC repetitions
    currSingleSiteFrac.forEach((code) => {
      if (prevSingleSiteFrac.has(code)) {
        issues.push({
          treatmentIndex: index,
          system: 'FRAC',
          code,
          severity: 'error',
          messageUK: `Повтор коду FRAC ${code} (${FRAC_CLASSES[code]?.groupNameUK || code}) у послідовній обробці — ризик резистентності.`,
          messageEN: `Consecutive use of FRAC ${code} — resistance risk.`,
        });
      }
    });

    // Check consecutive IRAC repetitions (including combination products)
    currIrac.forEach((code) => {
      if (prevIrac.has(code)) {
        issues.push({
          treatmentIndex: index,
          system: 'IRAC',
          code,
          severity: 'error',
          messageUK: `Повтор коду IRAC ${code} (${IRAC_CLASSES[code]?.groupNameUK || code}) у послідовній обробці (враховуйте комбіновані препарати).`,
          messageEN: `Consecutive use of IRAC ${code} (check combination products).`,
        });
      }
    });

    prevSingleSiteFrac = currSingleSiteFrac;
    prevIrac = currIrac;
  }

  // Seasonal limits checks
  if (fracCounts['4'] && fracCounts['4'] > 1) {
    const lastIdx = foliarTreatments[foliarTreatments.length - 1]?.index ?? 0;
    issues.push({
      treatmentIndex: lastIdx,
      system: 'FRAC',
      code: '4',
      severity: 'error',
      messageUK: `FRAC 4 (феніламіди, напр. Ридоміл Голд) застосовано ${fracCounts['4']} рази за сезон (максимум 1 раз за сезон).`,
      messageEN: `FRAC 4 (Phenylamides) used ${fracCounts['4']} times per season (max 1 recommended).`,
    });
  }

  if (totalFoliar >= 4) {
    for (const highRiskCode of ['7', '11', '40', '49']) {
      const count = fracCounts[highRiskCode] || 0;
      const limit = Math.max(2, Math.floor(totalFoliar / 2));
      if (count > limit) {
        const lastIdx = foliarTreatments[foliarTreatments.length - 1]?.index ?? 0;
        issues.push({
          treatmentIndex: lastIdx,
          system: 'FRAC',
          code: highRiskCode,
          severity: 'warning',
          messageUK: `Перевищено сезонну частку FRAC ${highRiskCode} (${count} з ${totalFoliar} обробок; рекомендовано ≤ 1/2).`,
          messageEN: `Seasonal share of FRAC ${highRiskCode} exceeded (${count}/${totalFoliar} sprays; ≤ 1/2 recommended).`,
        });
      }
    }
  }

  const issuesByTreatment: Record<number, ResistanceIssue[]> = {};
  for (const issue of issues) {
    if (!issuesByTreatment[issue.treatmentIndex]) {
      issuesByTreatment[issue.treatmentIndex] = [];
    }
    issuesByTreatment[issue.treatmentIndex].push(issue);
  }

  const fracUsage = Object.entries(fracCounts)
    .map(([code, count]) => ({ code, meta: FRAC_CLASSES[code], count }))
    .filter((item) => Boolean(item.meta))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  const iracUsage = Object.entries(iracCounts)
    .map(([code, count]) => ({ code, meta: IRAC_CLASSES[code], count }))
    .filter((item) => Boolean(item.meta))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  const hasErrors = issues.some((i) => i.severity === 'error');

  return {
    issues,
    issuesByTreatment,
    fracUsage,
    iracUsage,
    isCompliant: !hasErrors,
  };
};
