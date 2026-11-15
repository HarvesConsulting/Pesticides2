import { CompatibilityRule, CompatibilityStatus } from '../types';

export type MatrixSymbol = 'G' | 'Y' | 'R' | 'X';

export interface MatrixFormulationMeta {
  code: string;
  ascii: string;
  shortLabel: string;
  nameUK: string;
  nameEN: string;
}

export const FORMULATION_MATRIX_ORDER: MatrixFormulationMeta[] = [
  { code: 'КС', ascii: 'SC', shortLabel: 'КС (SC)', nameUK: 'Концентрат суспензії (SC)', nameEN: 'Suspension Concentrate (SC)' },
  { code: 'КЕ', ascii: 'EC', shortLabel: 'КЕ (EC)', nameUK: 'Концентрат емульсії (EC)', nameEN: 'Emulsifiable Concentrate (EC)' },
  { code: 'ВГ', ascii: 'WG', shortLabel: 'ВГ (WG)', nameUK: 'Водорозчинні гранули (WG)', nameEN: 'Water-Dispersible Granules (WG)' },
  { code: 'ЗП', ascii: 'WP', shortLabel: 'ЗП (WP)', nameUK: 'Змочуваний порошок (WP)', nameEN: 'Wettable Powder (WP)' },
  { code: 'ВП', ascii: 'SP', shortLabel: 'ВП (SP)', nameUK: 'Водорозчинний порошок (SP)', nameEN: 'Water-Soluble Powder (SP)' },
  { code: 'РК', ascii: 'SL', shortLabel: 'РК (SL)', nameUK: 'Розчинний концентрат (SL)', nameEN: 'Soluble Concentrate (SL)' },
  { code: 'ВРК', ascii: 'WSC', shortLabel: 'ВРК (WSC)', nameUK: 'Водорозчинний концентрат (WSC)', nameEN: 'Water-Soluble Concentrate (WSC)' },
  { code: 'ВРГ', ascii: 'SG', shortLabel: 'ВРГ (SG)', nameUK: 'Водорозчинні гранули (SG)', nameEN: 'Water-Soluble Granules (SG)' },
  { code: 'МКС', ascii: 'CS', shortLabel: 'МКС (CS)', nameUK: 'Мікрокапсульована суспензія (CS)', nameEN: 'Capsule Suspension (CS)' },
  { code: 'МД', ascii: 'OD', shortLabel: 'МД (OD)', nameUK: 'Масляна дисперсія (OD)', nameEN: 'Oil Dispersion (OD)' },
  { code: 'ЕВ', ascii: 'EW', shortLabel: 'ЕВ (EW)', nameUK: 'Емульсія, масло у воді (EW)', nameEN: 'Oil-in-Water Emulsion (EW)' },
  { code: 'СЕ', ascii: 'SE', shortLabel: 'СЕ (SE)', nameUK: 'Суспо-емульсія (SE)', nameEN: 'Suspo-Emulsion (SE)' },
  { code: 'ДК', ascii: 'DC', shortLabel: 'ДК (DC)', nameUK: 'Дисперсійний концентрат (DC)', nameEN: 'Dispersible Concentrate (DC)' },
  { code: 'КМ', ascii: 'ME', shortLabel: 'КМ (ME)', nameUK: 'Концентрат мікроемульсії (ME)', nameEN: 'Micro-Emulsion (ME)' },
  { code: 'ТК', ascii: 'FS', shortLabel: 'ТК (FS)', nameUK: 'Текучий концентрат (FS)', nameEN: 'Flowable Concentrate (FS)' },
  { code: 'Г', ascii: 'GR', shortLabel: 'Г (GR)', nameUK: 'Гранули (GR)', nameEN: 'Granules (GR)' },
];

// Exact 16x16 formulation compatibility matrix rows corresponding to FORMULATION_MATRIX_ORDER
// G = Compatible, Y = Conditional (jar test required), R = Incompatible, X = Not applicable (granules)
const RAW_MATRIX_ROWS: MatrixSymbol[][] = [
  // КС   КЕ   ВГ   ЗП   ВП   РК   ВРК  ВРГ  МКС  МД   ЕВ   СЕ   ДК   КМ   ТК   Г
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'Y', 'G', 'G', 'G', 'X'], // КС (SC)
  ['Y', 'G', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'R', 'Y', 'Y', 'Y', 'Y', 'G', 'Y', 'X'], // КЕ (EC)
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'G', 'X'], // ВГ (WG)
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'G', 'X'], // ЗП (WP)
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'G', 'X'], // ВП (SP)
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'G', 'G', 'G', 'X'], // РК (SL)
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'G', 'G', 'G', 'X'], // ВРК (WSC)
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'G', 'X'], // ВРГ (SG)
  ['G', 'R', 'Y', 'Y', 'Y', 'G', 'G', 'Y', 'G', 'Y', 'Y', 'Y', 'G', 'G', 'G', 'X'], // МКС (CS)
  ['Y', 'Y', 'Y', 'Y', 'Y', 'G', 'G', 'Y', 'Y', 'G', 'Y', 'Y', 'Y', 'Y', 'G', 'X'], // МД (OD)
  ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'G', 'Y', 'Y', 'G', 'Y', 'X'], // ЕВ (EW)
  ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'G', 'Y', 'Y', 'Y', 'X'], // СЕ (SE)
  ['G', 'Y', 'Y', 'Y', 'Y', 'G', 'G', 'Y', 'G', 'Y', 'Y', 'Y', 'G', 'G', 'G', 'X'], // ДК (DC)
  ['G', 'G', 'Y', 'Y', 'Y', 'G', 'G', 'Y', 'G', 'Y', 'G', 'Y', 'G', 'G', 'G', 'X'], // КМ (ME)
  ['G', 'Y', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'Y', 'Y', 'G', 'G', 'G', 'X'], // ТК (FS)
  ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'], // Г (GR)
];

const MATRIX_SYMBOL_META: Record<
  MatrixSymbol,
  { status: CompatibilityStatus; isNotApplicable: boolean; noteUK: string; noteEN: string }
> = {
  G: {
    status: 'compatible',
    isNotApplicable: false,
    noteUK: 'Сумісні (дотримуйтесь порядку змішування)',
    noteEN: 'Compatible (follow mixing order)',
  },
  Y: {
    status: 'conditional',
    isNotApplicable: false,
    noteUK: 'Умовно сумісні (обов’язковий баковий тест)',
    noteEN: 'Conditionally compatible (jar test required)',
  },
  R: {
    status: 'incompatible',
    isNotApplicable: false,
    noteUK: 'Несумісні (хімічне руйнування / високий ризик)',
    noteEN: 'Incompatible (chemical breakdown / high risk)',
  },
  X: {
    status: 'incompatible',
    isNotApplicable: true,
    noteUK: 'Не застосовується (форми, які фізично неможливо або недоцільно змішувати в баку)',
    noteEN: 'Not applicable (granular form cannot be mixed in spray tank)',
  },
};

const CODE_TO_INDEX = new Map<string, number>(
  FORMULATION_MATRIX_ORDER.map((item, idx) => [item.code, idx])
);

const CODE_TO_META = new Map<string, MatrixFormulationMeta>(
  FORMULATION_MATRIX_ORDER.map((item) => [item.code, item])
);

export function getMatrixFormulationMeta(code: string): MatrixFormulationMeta | undefined {
  return CODE_TO_META.get(code.trim().toUpperCase());
}

export function buildFormulationPairKey(codeA: string, codeB: string): string {
  const a = codeA.trim().toUpperCase();
  const b = codeB.trim().toUpperCase();
  return a <= b ? `${a}::${b}` : `${b}::${a}`;
}

export function isBuiltInMatrixRuleId(ruleId: string): boolean {
  return ruleId.startsWith('matrix_');
}

export function getFirestoreMatrixRuleId(uid: string, asciiA: string, asciiB: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'user';
  const safeA = asciiA.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeB = asciiB.replace(/[^a-zA-Z0-9_-]/g, '');
  return `fm_${safeUid}_${safeA}_${safeB}`;
}

export interface MatrixCellInfo {
  id: string;
  codeA: string;
  codeB: string;
  asciiA: string;
  asciiB: string;
  symbol: MatrixSymbol;
  status: CompatibilityStatus;
  isNotApplicable: boolean;
  noteUK: string;
  noteEN: string;
}

export function getMatrixCellInfo(codeA: string, codeB: string): MatrixCellInfo | null {
  const idxA = CODE_TO_INDEX.get(codeA.trim().toUpperCase());
  const idxB = CODE_TO_INDEX.get(codeB.trim().toUpperCase());
  if (idxA === undefined || idxB === undefined) return null;

  const metaA = FORMULATION_MATRIX_ORDER[idxA];
  const metaB = FORMULATION_MATRIX_ORDER[idxB];
  const symbol = RAW_MATRIX_ROWS[idxA][idxB];
  const symbolMeta = MATRIX_SYMBOL_META[symbol];

  const [first, second] = idxA <= idxB ? [metaA, metaB] : [metaB, metaA];

  return {
    id: `matrix_${first.ascii}_${second.ascii}`,
    codeA: first.code,
    codeB: second.code,
    asciiA: first.ascii,
    asciiB: second.ascii,
    symbol,
    status: symbolMeta.status,
    isNotApplicable: symbolMeta.isNotApplicable,
    noteUK: symbolMeta.noteUK,
    noteEN: symbolMeta.noteEN,
  };
}

export interface MatrixRuleSeedEntry {
  rule: CompatibilityRule;
  asciiA: string;
  asciiB: string;
  symbol: MatrixSymbol;
  isNotApplicable: boolean;
}

export const DEFAULT_FORMULATION_MATRIX_ENTRIES: MatrixRuleSeedEntry[] = (() => {
  const entries: MatrixRuleSeedEntry[] = [];
  for (let i = 0; i < FORMULATION_MATRIX_ORDER.length; i++) {
    for (let j = i; j < FORMULATION_MATRIX_ORDER.length; j++) {
      const metaA = FORMULATION_MATRIX_ORDER[i];
      const metaB = FORMULATION_MATRIX_ORDER[j];
      const symbol = RAW_MATRIX_ROWS[i][j];
      const symbolMeta = MATRIX_SYMBOL_META[symbol];

      entries.push({
        rule: {
          id: `matrix_${metaA.ascii}_${metaB.ascii}`,
          ruleType: 'formulation',
          itemA: metaA.code,
          itemB: metaB.code,
          status: symbolMeta.status,
          note: symbolMeta.noteUK,
        },
        asciiA: metaA.ascii,
        asciiB: metaB.ascii,
        symbol,
        isNotApplicable: symbolMeta.isNotApplicable,
      });
    }
  }
  return entries;
})();

export const DEFAULT_FORMULATION_MATRIX_RULES: CompatibilityRule[] =
  DEFAULT_FORMULATION_MATRIX_ENTRIES.map((entry) => entry.rule);
