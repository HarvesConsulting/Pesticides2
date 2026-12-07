import { CropType, CustomProductType, Plan } from '../types';
import { SaveCustomProductInput } from './productDbService';

export type RegistryPeriod = '2020-2024' | '2008-2019';
export type RegistryStatus = 'active' | 'expired' | 'cancelled';
export type RegistryCategory =
  | 'fungicide'
  | 'insecticide'
  | 'herbicide'
  | 'growth_regulator'
  | 'fertilizer'
  | 'other';

export interface StateRegistryEntry {
  id: string;
  period: RegistryPeriod;
  regNumber: string;
  certificate: string;
  issueDateRaw: string;
  issueDateDisplay: string;
  issueTimestamp: number | null;
  expirationDateRaw: string;
  expirationDateDisplay: string;
  expirationTimestamp: number | null;
  cancellationDate: string;
  status: RegistryStatus;
  rawName: string;
  tradeName: string;
  formulation: string;
  activeIngredient: string;
  category: RegistryCategory;
  toxicityClass: string;
  applicant: string;
  producer: string;
  aiProducer: string;
  scope: string;
  notes: string;
  matchedVegetableCrops: CropType[];
  searchText: string;
}

export const TOTAL_STATE_REGISTRY_COUNT = 13360;
const REGISTRY_ASSET_URL = '/assets/aistudio/localization_04fbf9cd.json';

interface Raw2020Record {
  'реєстраційний номер препарату'?: unknown;
  'дата видачі'?: unknown;
  'серія'?: unknown;
  'найменування та вміст діючої речовини'?: unknown;
  'торгова назва препарату та позначення його препаративної форми'?: unknown;
  'класифікація препарату'?: unknown;
  'найменування заявника та його адреса'?: unknown;
  'найменування виробника препарату'?: unknown;
  'виробник діючої речовини препарату'?: unknown;
  'сфера застосування (перелік сільськогосподарських культур), норми витрати препарату (грамів, кілограмів, літрів/гектарів, кв. метрів, тонн)'?: unknown;
  'строк реєстрації препарату'?: unknown;
  'примітки'?: unknown;
  'дата скасування (призупинення) державної реєстрації препарату'?: unknown;
}

interface Raw2008Record {
  registration_number?: unknown;
  registration_date?: unknown;
  registration_certificate?: unknown;
  name?: unknown;
  class?: unknown;
  applicant?: unknown;
  producer?: unknown;
  scope?: unknown;
  expiration_date?: unknown;
  примітки?: unknown;
}

interface RawRegistryPayload {
  '2008-2019'?: Raw2008Record[];
  '2020-2024'?: Raw2020Record[];
}

function cleanStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim();
}

function parseRegistryDate(raw: string): { display: string; timestamp: number | null } {
  const s = raw.trim();
  if (!s) return { display: '', timestamp: null };

  // M/D/YY or M/D/YYYY (main format in both datasets)
  const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slashMatch) {
    const month = parseInt(slashMatch[1], 10);
    const day = parseInt(slashMatch[2], 10);
    let year = parseInt(slashMatch[3], 10);
    if (year < 100) {
      year += year >= 70 ? 1900 : 2000;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      return {
        display: `${dd}.${mm}.${year}`,
        timestamp: Date.UTC(year, month - 1, day, 23, 59, 59),
      };
    }
  }

  // DD.MM.YYYY or DD.MM.YY
  const dotMatch = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (dotMatch) {
    const day = parseInt(dotMatch[1], 10);
    const month = parseInt(dotMatch[2], 10);
    let year = parseInt(dotMatch[3], 10);
    if (year < 100) {
      year += year >= 70 ? 1900 : 2000;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      return {
        display: `${dd}.${mm}.${year}`,
        timestamp: Date.UTC(year, month - 1, day, 23, 59, 59),
      };
    }
  }

  return { display: s, timestamp: null };
}

const FORMULATION_REGEX =
  /(?:\b|^)(к\.?\s*е\.?|з\.?\s*п\.?|к\.?\s*с\.?|в\.?\s*г\.?|в\.?\s*р\.?\s*к\.?|в\.?\s*р\.?\s*г\.?|в\.?\s*д\.?\s*г\.?|в\.?\s*е\.?|р\.?\s*к\.?|р\.?\s*п\.?|т\.?\s*к\.?\s*с\.?|м\.?\s*к\.?\s*с\.?|с\.?\s*е\.?|к\.?\s*н\.?|е\.?\s*м\.?\s*в\.?|о\.?\s*д\.?|EC|SC|WP|WG|WDG|SL|SP|FS|CS|OD|SE|EW|ME|DS|GR)(?=$|[\s,.;()])/i;

function extractTradeNameAndFormulation2020(raw: string): {
  tradeName: string;
  formulation: string;
} {
  const cleaned = raw
    .replace(
      /,?\s*(фунгіцид|інсектицид|гербіцид|протруйник|акарицид|інсекто-акарицид|десикант|регулятор росту рослин|регулятор росту|прилипач|ад.?ювант|добриво|біопрепарат|родентицид|молюскоцид)\b/gi,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();

  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (last.length <= 16 && (FORMULATION_REGEX.test(last) || /^[А-ЯІЇЄҐA-Z0-9.\s/-]{1,12}$/.test(last))) {
      return {
        tradeName: parts.slice(0, -1).join(', ').trim(),
        formulation: last,
      };
    }
  }

  const inlineMatch = cleaned.match(FORMULATION_REGEX);
  if (inlineMatch && inlineMatch[1]) {
    return {
      tradeName: cleaned,
      formulation: inlineMatch[1].replace(/\s+/g, '').toUpperCase(),
    };
  }

  return { tradeName: cleaned || raw, formulation: '' };
}

function extractNameAiFormulation2008(raw: string): {
  tradeName: string;
  activeIngredient: string;
  formulation: string;
} {
  let text = raw.trim();
  let activeIngredient = '';

  const parenMatch = text.match(/\(([^()]{3,})\)\s*\)?\s*$/);
  if (parenMatch) {
    activeIngredient = parenMatch[1].trim();
    text = text.slice(0, parenMatch.index).trim();
  }

  let formulation = '';
  const formMatch = text.match(FORMULATION_REGEX);
  if (formMatch && formMatch[1]) {
    formulation = formMatch[1].replace(/\s+/g, '');
  }

  const tradeName = text.replace(/[,;:\s]+$/, '').trim() || raw;
  return { tradeName, activeIngredient, formulation };
}

function detectCategory(rawName: string, scope: string, activeIngredient: string): RegistryCategory {
  const combined = `${rawName} ${scope} ${activeIngredient}`.toLowerCase();
  if (/фунгіцид|протруйник|фунгіцидн/i.test(combined)) return 'fungicide';
  if (/інсектицид|акарицид|інсекто-?акарицид|нематицид|родентицид|молюскоцид|інсектицидн/i.test(combined)) {
    return 'insecticide';
  }
  if (/гербіцид|десикант|дефоліант/i.test(combined)) return 'herbicide';
  if (/регулятор\s*росту|стимулятор\s*росту|ретардант/i.test(combined)) return 'growth_regulator';
  if (/добрив|мікродобрив|агрохімікат|гумат|підживлен|хелат/i.test(combined)) return 'fertilizer';
  if (/прилипач|ад.?ювант|сурфактант|пар\b/i.test(combined)) return 'other';
  return 'other';
}

const CROP_MATCHERS: Array<{ crop: CropType; regex: RegExp }> = [
  { crop: CropType.Tomato, regex: /томат|помідор/i },
  { crop: CropType.Pepper, regex: /перець|перц/i },
  { crop: CropType.Cabbage, regex: /капуст/i },
  { crop: CropType.Onion, regex: /цибул/i },
  { crop: CropType.Carrot, regex: /моркв/i },
  { crop: CropType.Pumpkin, regex: /огір|кабач|гарбуз|баштан/i },
  { crop: CropType.Eggplant, regex: /баклажан/i },
  { crop: CropType.Beet, regex: /буряк/i },
  { crop: CropType.Celery, regex: /селер/i },
  { crop: CropType.Leek, regex: /порей/i },
  { crop: CropType.Daikon, regex: /дайкон|редьк/i },
  { crop: CropType.Garlic, regex: /часник/i },
  { crop: CropType.Watermelon, regex: /кавун/i },
  { crop: CropType.Melon, regex: /дин[яіь]/i },
  { crop: CropType.Potato, regex: /картопл/i },
  { crop: CropType.IcebergLettuce, regex: /салат/i },
  { crop: CropType.Corn, regex: /кукурудз/i },
];

export function detectVegetableCropsFromScope(scope: string): CropType[] {
  if (!scope) return [];
  const matched: CropType[] = [];
  for (const item of CROP_MATCHERS) {
    if (item.regex.test(scope)) {
      matched.push(item.crop);
    }
  }
  return matched;
}

function resolveStatus(
  expirationTimestamp: number | null,
  cancellationDate: string,
  notes: string,
  nowMs: number
): RegistryStatus {
  if (cancellationDate || /анульован|скасован|призупинен/i.test(notes)) {
    return 'cancelled';
  }
  if (expirationTimestamp !== null && expirationTimestamp < nowMs) {
    return 'expired';
  }
  return 'active';
}

function normalizeToxicityClass(raw: string): string {
  const s = raw.trim();
  if (!s || s === '-' || s.toUpperCase() === 'NA') return '—';
  return s;
}

function normalizeRegistryData(payload: RawRegistryPayload): StateRegistryEntry[] {
  const nowMs = Date.now();
  const entries: StateRegistryEntry[] = [];

  const list2020 = Array.isArray(payload['2020-2024']) ? payload['2020-2024'] : [];
  for (let i = list2020.length - 1; i >= 0; i--) {
    const r = list2020[i];
    const regNumber = cleanStr(r['реєстраційний номер препарату']);
    const certificate = cleanStr(r['серія']);
    const issueRaw = cleanStr(r['дата видачі']);
    const expRaw = cleanStr(r['строк реєстрації препарату']);
    const cancellationDate = cleanStr(
      r['дата скасування (призупинення) державної реєстрації препарату']
    );
    const notes = cleanStr(r['примітки']);
    const rawName = cleanStr(r['торгова назва препарату та позначення його препаративної форми']);
    const activeIngredient = cleanStr(r['найменування та вміст діючої речовини']);
    const scope = cleanStr(
      r[
        'сфера застосування (перелік сільськогосподарських культур), норми витрати препарату (грамів, кілограмів, літрів/гектарів, кв. метрів, тонн)'
      ]
    );
    const applicant = cleanStr(r['найменування заявника та його адреса']);
    const producer = cleanStr(r['найменування виробника препарату']);
    const aiProducer = cleanStr(r['виробник діючої речовини препарату']);
    const toxicityClass = normalizeToxicityClass(cleanStr(r['класифікація препарату']));

    const issueParsed = parseRegistryDate(issueRaw);
    const expParsed = parseRegistryDate(expRaw);
    const { tradeName, formulation } = extractTradeNameAndFormulation2020(rawName);
    const category = detectCategory(rawName, scope, activeIngredient);
    const matchedVegetableCrops = detectVegetableCropsFromScope(scope);
    const status = resolveStatus(expParsed.timestamp, cancellationDate, notes, nowMs);

    entries.push({
      id: `2020_${regNumber || i}_${i}`,
      period: '2020-2024',
      regNumber,
      certificate,
      issueDateRaw: issueRaw,
      issueDateDisplay: issueParsed.display,
      issueTimestamp: issueParsed.timestamp,
      expirationDateRaw: expRaw,
      expirationDateDisplay: expParsed.display,
      expirationTimestamp: expParsed.timestamp,
      cancellationDate,
      status,
      rawName,
      tradeName,
      formulation,
      activeIngredient,
      category,
      toxicityClass,
      applicant,
      producer,
      aiProducer,
      scope,
      notes,
      matchedVegetableCrops,
      searchText: `${regNumber} ${certificate} ${rawName} ${tradeName} ${activeIngredient} ${applicant} ${producer} ${scope}`.toLowerCase(),
    });
  }

  const list2008 = Array.isArray(payload['2008-2019']) ? payload['2008-2019'] : [];
  for (let i = list2008.length - 1; i >= 0; i--) {
    const r = list2008[i];
    const regNumber = cleanStr(r.registration_number);
    const certificate = cleanStr(r.registration_certificate);
    const issueRaw = cleanStr(r.registration_date);
    const expRaw = cleanStr(r.expiration_date);
    const notes = cleanStr(r.примітки);
    const rawName = cleanStr(r.name);
    const scope = cleanStr(r.scope);
    const applicant = cleanStr(r.applicant);
    const producer = cleanStr(r.producer);
    const toxicityClass = normalizeToxicityClass(cleanStr(r.class));

    const issueParsed = parseRegistryDate(issueRaw);
    const expParsed = parseRegistryDate(expRaw);
    const { tradeName, activeIngredient, formulation } = extractNameAiFormulation2008(rawName);
    const category = detectCategory(rawName, scope, activeIngredient);
    const matchedVegetableCrops = detectVegetableCropsFromScope(scope);
    const status = resolveStatus(expParsed.timestamp, '', notes, nowMs);

    entries.push({
      id: `2008_${regNumber || i}_${i}`,
      period: '2008-2019',
      regNumber,
      certificate,
      issueDateRaw: issueRaw,
      issueDateDisplay: issueParsed.display,
      issueTimestamp: issueParsed.timestamp,
      expirationDateRaw: expRaw,
      expirationDateDisplay: expParsed.display,
      expirationTimestamp: expParsed.timestamp,
      cancellationDate: '',
      status,
      rawName,
      tradeName,
      formulation,
      activeIngredient,
      category,
      toxicityClass,
      applicant,
      producer,
      aiProducer: '',
      scope,
      notes,
      matchedVegetableCrops,
      searchText: `${regNumber} ${certificate} ${rawName} ${tradeName} ${activeIngredient} ${applicant} ${producer} ${scope}`.toLowerCase(),
    });
  }

  return entries;
}

let cachedEntries: StateRegistryEntry[] | null = null;
let cachedPromise: Promise<StateRegistryEntry[]> | null = null;

export async function loadStateRegistry(): Promise<StateRegistryEntry[]> {
  if (cachedEntries) {
    return cachedEntries;
  }
  if (!cachedPromise) {
    cachedPromise = fetch(REGISTRY_ASSET_URL)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: не вдалося завантажити Державний реєстр пестицидів.`);
        }
        const json = (await response.json()) as RawRegistryPayload;
        const normalized = normalizeRegistryData(json);
        cachedEntries = normalized;
        return normalized;
      })
      .catch((error) => {
        cachedPromise = null;
        throw error;
      });
  }
  return cachedPromise;
}

export function isCompatibleProductCategory(
  category: RegistryCategory
): category is CustomProductType {
  return category === 'fungicide' || category === 'insecticide' || category === 'herbicide';
}

export function extractFirstManufacturerName(rawProducerOrApplicant: string): string {
  if (!rawProducerOrApplicant) return '';
  const firstSegment = rawProducerOrApplicant.split(/[;]/)[0]?.trim() || rawProducerOrApplicant;
  return firstSegment.split(',')[0]?.trim().slice(0, 120) || '';
}

export function toSaveCustomProductInput(
  entry: StateRegistryEntry,
  crops: CropType[]
): SaveCustomProductInput | null {
  if (!isCompatibleProductCategory(entry.category)) {
    return null;
  }
  const effectiveCrops =
    crops.length > 0
      ? crops
      : entry.matchedVegetableCrops.length > 0
        ? entry.matchedVegetableCrops
        : [CropType.Tomato];

  const manufacturer =
    extractFirstManufacturerName(entry.producer) ||
    extractFirstManufacturerName(entry.applicant) ||
    undefined;

  const rateSnippet = entry.scope.slice(0, 140);

  return {
    productName: entry.tradeName.slice(0, 120),
    productType: entry.category,
    manufacturer,
    formulation: entry.formulation ? entry.formulation.slice(0, 32) : undefined,
    activeIngredient: (entry.activeIngredient || entry.rawName).slice(0, 220),
    applicationType: 'foliar',
    category: entry.category === 'fungicide' ? 2 : undefined,
    systemicType: entry.category === 'insecticide' ? 'системно-контактний' : undefined,
    rateField: entry.category !== 'herbicide' ? rateSnippet : undefined,
    applicationInfo: entry.category === 'herbicide' ? rateSnippet : undefined,
    description: `Держреєстр № ${entry.regNumber || '—'}${entry.certificate ? ` (${entry.certificate})` : ''}`,
    crops: effectiveCrops,
    sourceType: 'manual',
    sourceName: 'Державний реєстр пестицидів',
  };
}

function escapeCsvCell(val: string): string {
  const safe = val.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportStateRegistryToCsv(
  entries: StateRegistryEntry[],
  filename = 'derzhavnyi-reiestr-pestytsydiv.csv'
): void {
  const headers = [
    'Період',
    'Реєстраційний номер',
    'Посвідчення / серія',
    'Статус',
    'Торгова назва',
    'Препаративна форма',
    'Категорія',
    'Діюча речовина',
    'Клас небезпечності',
    'Дата видачі',
    'Строк реєстрації',
    'Дата скасування',
    'Заявник',
    'Виробник препарату',
    'Виробник д.р.',
    'Сфера застосування та норми витрати',
    'Примітки',
  ];

  const statusLabels: Record<RegistryStatus, string> = {
    active: 'Діюча',
    expired: 'Термін дії минув',
    cancelled: 'Анульовано',
  };

  const categoryLabels: Record<RegistryCategory, string> = {
    fungicide: 'Фунгіцид / протруйник',
    insecticide: 'Інсектицид / акарицид',
    herbicide: 'Гербіцид / десикант',
    growth_regulator: 'Регулятор росту',
    fertilizer: 'Агрохімікат / добриво',
    other: 'Інше',
  };

  const rows = entries.map((e) => [
    e.period,
    e.regNumber,
    e.certificate,
    statusLabels[e.status],
    e.tradeName,
    e.formulation,
    categoryLabels[e.category],
    e.activeIngredient,
    e.toxicityClass,
    e.issueDateDisplay,
    e.expirationDateDisplay,
    e.cancellationDate,
    e.applicant,
    e.producer,
    e.aiProducer,
    e.scope,
    e.notes,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(String(cell ?? ''))).join(';'))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// --- Integrated Protection System: Crop Registration Verification ---

export type ProductRegistryCheckStatus =
  | 'registered_active'
  | 'registered_expired'
  | 'registered_cancelled'
  | 'other_crops'
  | 'not_found';

export interface ProductRegistryCheckResult {
  productName: string;
  productKey: string;
  status: ProductRegistryCheckStatus;
  cropType: CropType;
  matchedEntry: StateRegistryEntry | null;
  matchedEntriesCount: number;
  activeEntriesCount: number;
  otherCropsList: CropType[];
  searchQuerySuggestion: string;
}

export interface PlanRegistryReport {
  cropType: CropType;
  totalUniqueProducts: number;
  registeredActiveCount: number;
  otherCropsCount: number;
  expiredCount: number;
  cancelledCount: number;
  notFoundCount: number;
  issueCount: number;
  isFullyCompliant: boolean;
  resultsByProductKey: Record<string, ProductRegistryCheckResult>;
  flaggedResults: ProductRegistryCheckResult[];
}

const REGISTRY_HOMOGLYPHS: Record<string, string> = {
  a: 'а',
  b: 'в',
  c: 'с',
  e: 'е',
  h: 'н',
  i: 'і',
  k: 'к',
  m: 'м',
  o: 'о',
  p: 'р',
  t: 'т',
  x: 'х',
  r: 'р',
  f: 'ф',
  d: 'д',
  g: 'г',
  l: 'л',
  n: 'н',
  s: 'с',
  u: 'у',
  v: 'в',
  w: 'в',
  y: 'у',
  z: 'з',
};

const REGISTRY_PHONETIC: Record<string, string> = {
  и: 'і',
  ї: 'і',
  є: 'е',
  ґ: 'г',
  й: 'і',
};

function normalizeRegistryScript(str: string, phonetic = false): string {
  const s = str.toLowerCase();
  let out = '';
  for (const ch of s) {
    let mapped = REGISTRY_HOMOGLYPHS[ch] || ch;
    if (phonetic) {
      mapped = REGISTRY_PHONETIC[mapped] || mapped;
    }
    out += mapped;
  }
  return out;
}

const CATEGORY_STOP_WORDS = new Set([
  'фунгіцид',
  'фунгицид',
  'інсектицид',
  'инсектицид',
  'гербіцид',
  'гербицид',
  'протруйник',
  'акарицид',
  'інсектоакарицид',
  'десикант',
  'біопрепарат',
  'добриво',
  'прилипач',
  'адювант',
  'регулятор',
  'родентицид',
  'молюскоцид',
]);

// Multi-character formulation codes (never single uppercase brand suffixes like R/Р or M/М)
const MULTI_CHAR_FORMULATION_CODES = new Set([
  'ке',
  'зп',
  'кс',
  'вг',
  'врк',
  'врг',
  'вдг',
  'ве',
  'рк',
  'рп',
  'ткс',
  'мкс',
  'се',
  'кн',
  'емв',
  'од',
  'кд',
  'вр',
  'дг',
  'сп',
  'пм',
  'вп',
  'рг',
  'фк',
  'тн',
  'ев',
  'ес',
  'ск',
  'мд',
  'сг',
  'зс',
  'вс',
  'гр',
  'мс',
  'таб',
  'ec',
  'sc',
  'wp',
  'wg',
  'wdg',
  'sl',
  'sp',
  'fs',
  'cs',
  'od',
  'se',
  'ew',
  'me',
  'ds',
  'gr',
  'dc',
  'ls',
  'df',
  'zc',
  'fw',
  'sg',
  'kc',
  'ce',
  'pe',
  'ca',
  'th',
  'ke',
]);

const MULTI_CHAR_FORM_NORM = new Set(
  Array.from(MULTI_CHAR_FORMULATION_CODES).map((c) => normalizeRegistryScript(c, false))
);

const SINGLE_LETTER_FORM_TOKENS = new Set(['к', 'е', 'з', 'п', 'с', 'в', 'г', 'р', 'д', 'т', 'м', 'н', 'о', 'а', 'ф', 'g']);

interface ParsedBrandStem {
  withNum: string;
  withNumPhon: string;
  base: string;
  basePhon: string;
  displaySuggestion: string;
}

function parseBrandStem(raw: string): ParsedBrandStem {
  const cleaned = String(raw || '')
    .replace(/[®™©«»"„“”*]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/['’`]/g, '')
    .replace(/[-–—/+,.;:!?]+/g, ' ')
    .replace(/(\d+)\s*([а-яіїєґa-z%]+)/gi, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return { withNum: '', withNumPhon: '', base: '', basePhon: '', displaySuggestion: '' };
  }

  const rawTokens = cleaned.split(' ').filter(Boolean);
  const tokens: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];
    const lower = tok.toLowerCase();
    const norm = normalizeRegistryScript(lower, false);

    if (tokens.length >= 1) {
      if (CATEGORY_STOP_WORDS.has(lower)) break;
      if (MULTI_CHAR_FORMULATION_CODES.has(lower) || MULTI_CHAR_FORM_NORM.has(norm)) break;
      // Handle spaced Cyrillic formulation like "к с" or "в г" at the end
      if (
        SINGLE_LETTER_FORM_TOKENS.has(lower) &&
        i + 1 < rawTokens.length &&
        SINGLE_LETTER_FORM_TOKENS.has(rawTokens[i + 1].toLowerCase())
      ) {
        break;
      }
    }
    tokens.push(tok);
  }

  while (tokens.length > 1) {
    const last = tokens[tokens.length - 1].toLowerCase();
    if (last === '%') {
      tokens.pop();
    } else {
      break;
    }
  }

  const withNum = tokens.map((t) => normalizeRegistryScript(t, false)).join(' ');
  const withNumPhon = tokens.map((t) => normalizeRegistryScript(t, true)).join(' ');

  const baseTokens = [...tokens];
  while (baseTokens.length > 1) {
    const last = baseTokens[baseTokens.length - 1];
    if (/^\d+([.,]\d+)?$/.test(last)) {
      baseTokens.pop();
    } else {
      break;
    }
  }

  const base = baseTokens.map((t) => normalizeRegistryScript(t, false)).join(' ');
  const basePhon = baseTokens.map((t) => normalizeRegistryScript(t, true)).join(' ');
  const displaySuggestion = baseTokens.join(' ');

  return { withNum, withNumPhon, base, basePhon, displaySuggestion };
}

interface IndexedRegistryItem {
  entry: StateRegistryEntry;
  stem: ParsedBrandStem;
  aiNormalized: string;
}

interface RegistryLookupIndex {
  byWithNum: Map<string, IndexedRegistryItem[]>;
  byWithNumPhon: Map<string, IndexedRegistryItem[]>;
  byBase: Map<string, IndexedRegistryItem[]>;
  byBasePhon: Map<string, IndexedRegistryItem[]>;
  byFirstWordPhon: Map<string, IndexedRegistryItem[]>;
}

const registryIndexCache = new WeakMap<StateRegistryEntry[], RegistryLookupIndex>();

function addToIndexMap(map: Map<string, IndexedRegistryItem[]>, key: string, item: IndexedRegistryItem) {
  if (!key) return;
  const arr = map.get(key);
  if (arr) arr.push(item);
  else map.set(key, [item]);
}

function getRegistryIndex(entries: StateRegistryEntry[]): RegistryLookupIndex {
  const cached = registryIndexCache.get(entries);
  if (cached) return cached;

  const index: RegistryLookupIndex = {
    byWithNum: new Map(),
    byWithNumPhon: new Map(),
    byBase: new Map(),
    byBasePhon: new Map(),
    byFirstWordPhon: new Map(),
  };

  for (const entry of entries) {
    const stem = parseBrandStem(entry.tradeName || entry.rawName);
    if (!stem.base) continue;
    const aiNormalized = normalizeRegistryScript(entry.activeIngredient || '', true);
    const item: IndexedRegistryItem = { entry, stem, aiNormalized };

    addToIndexMap(index.byWithNum, stem.withNum, item);
    addToIndexMap(index.byWithNumPhon, stem.withNumPhon, item);
    addToIndexMap(index.byBase, stem.base, item);
    addToIndexMap(index.byBasePhon, stem.basePhon, item);
    const firstWord = stem.basePhon.split(' ')[0];
    if (firstWord && firstWord.length >= 3) {
      addToIndexMap(index.byFirstWordPhon, firstWord, item);
    }
  }

  registryIndexCache.set(entries, index);
  return index;
}

const SAFE_BRAND_SUFFIX_TOKENS = new Set([
  'r',
  'р',
  'mz',
  'мц',
  'мз',
  'асо',
  'супер',
  'преміум',
  'екстра',
  'макс',
  'зеон',
]);

function hasActiveIngredientOverlap(queryAi: string | undefined, entryAiNormalized: string): boolean {
  if (!queryAi || !entryAiNormalized) return false;
  const qNorm = normalizeRegistryScript(queryAi, true);
  const tokens = qNorm
    .split(/[^а-яa-z0-9]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 5);
  return tokens.some((tok) => entryAiNormalized.includes(tok.slice(0, Math.min(tok.length, 6))));
}

function findMatchingEntriesForSingleProduct(
  productName: string,
  index: RegistryLookupIndex,
  activeIngredient?: string
): { entries: StateRegistryEntry[]; suggestion: string } {
  const q = parseBrandStem(productName);
  if (!q.base) return { entries: [], suggestion: productName.trim() };

  const exactNum = index.byWithNum.get(q.withNum) || index.byWithNumPhon.get(q.withNumPhon);
  if (exactNum && exactNum.length > 0) {
    return { entries: exactNum.map((i) => i.entry), suggestion: q.displaySuggestion || productName.trim() };
  }

  // Exact brand base match when query didn't specify a conflicting concentration number
  const queryHasNumber = q.withNum !== q.base;
  const baseMatches = index.byBase.get(q.base) || index.byBasePhon.get(q.basePhon);
  if (baseMatches && baseMatches.length > 0) {
    if (!queryHasNumber) {
      return { entries: baseMatches.map((i) => i.entry), suggestion: q.displaySuggestion || productName.trim() };
    }
    // If query had a number (e.g. "Бутізан 400") and registry had no number ("Бутізан КС"), allow match
    // only if registry entry also had no conflicting distinct number
    const compatible = baseMatches.filter(
      (i) => i.stem.withNumPhon === i.stem.basePhon || i.stem.withNumPhon === q.withNumPhon
    );
    if (compatible.length > 0) {
      return { entries: compatible.map((i) => i.entry), suggestion: q.displaySuggestion || productName.trim() };
    }
  }

  // Controlled prefix fallback for short brand references (e.g. "Пергадо" -> "Пергадо R", "Серенада" -> "Серенада АСО")
  const firstWord = q.basePhon.split(' ')[0];
  const candidates = firstWord ? index.byFirstWordPhon.get(firstWord) || [] : [];
  if (candidates.length > 0 && q.basePhon.length >= 4) {
    const prefixMatches = candidates.filter((item) => {
      if (item.stem.basePhon.startsWith(`${q.basePhon} `)) {
        const remainder = item.stem.basePhon.slice(q.basePhon.length + 1).trim();
        const remPhon = normalizeRegistryScript(remainder, true);
        if (SAFE_BRAND_SUFFIX_TOKENS.has(remainder) || SAFE_BRAND_SUFFIX_TOKENS.has(remPhon)) {
          return true;
        }
        return hasActiveIngredientOverlap(activeIngredient, item.aiNormalized);
      }
      // Reverse short-form fallback (e.g., "Карате Зеон" -> "Карате 050 ЕС" when AI overlaps)
      if (q.basePhon.startsWith(`${item.stem.basePhon} `) && item.stem.basePhon.length >= 5) {
        return hasActiveIngredientOverlap(activeIngredient, item.aiNormalized);
      }
      return false;
    });

    if (prefixMatches.length > 0) {
      return { entries: prefixMatches.map((i) => i.entry), suggestion: q.displaySuggestion || productName.trim() };
    }
  }

  return { entries: [], suggestion: q.displaySuggestion || productName.trim() };
}

function pickBestRegistryEntry(entries: StateRegistryEntry[]): StateRegistryEntry | null {
  if (entries.length === 0) return null;
  const statusWeight: Record<RegistryStatus, number> = {
    active: 3,
    expired: 2,
    cancelled: 1,
  };
  const periodWeight: Record<RegistryPeriod, number> = {
    '2020-2024': 2,
    '2008-2019': 1,
  };
  return [...entries].sort((a, b) => {
    const sw = statusWeight[b.status] - statusWeight[a.status];
    if (sw !== 0) return sw;
    const pw = periodWeight[b.period] - periodWeight[a.period];
    if (pw !== 0) return pw;
    return (b.expirationTimestamp ?? 0) - (a.expirationTimestamp ?? 0);
  })[0];
}

function evaluateMatchedEntriesForCrop(
  productName: string,
  cropType: CropType,
  matched: StateRegistryEntry[],
  suggestion: string
): ProductRegistryCheckResult {
  const productKey = productName.trim().toLowerCase();
  if (matched.length === 0) {
    return {
      productName,
      productKey,
      status: 'not_found',
      cropType,
      matchedEntry: null,
      matchedEntriesCount: 0,
      activeEntriesCount: 0,
      otherCropsList: [],
      searchQuerySuggestion: suggestion,
    };
  }

  const activeEntries = matched.filter((e) => e.status === 'active');
  const onCropEntries = matched.filter((e) => e.matchedVegetableCrops.includes(cropType));

  if (onCropEntries.length > 0) {
    const onCropActive = onCropEntries.filter((e) => e.status === 'active');
    if (onCropActive.length > 0) {
      return {
        productName,
        productKey,
        status: 'registered_active',
        cropType,
        matchedEntry: pickBestRegistryEntry(onCropActive),
        matchedEntriesCount: matched.length,
        activeEntriesCount: activeEntries.length,
        otherCropsList: [],
        searchQuerySuggestion: suggestion,
      };
    }

    const onCropExpired = onCropEntries.filter((e) => e.status === 'expired');
    if (onCropExpired.length > 0) {
      return {
        productName,
        productKey,
        status: 'registered_expired',
        cropType,
        matchedEntry: pickBestRegistryEntry(onCropExpired),
        matchedEntriesCount: matched.length,
        activeEntriesCount: activeEntries.length,
        otherCropsList: [],
        searchQuerySuggestion: suggestion,
      };
    }

    return {
      productName,
      productKey,
      status: 'registered_cancelled',
      cropType,
      matchedEntry: pickBestRegistryEntry(onCropEntries),
      matchedEntriesCount: matched.length,
      activeEntriesCount: activeEntries.length,
      otherCropsList: [],
      searchQuerySuggestion: suggestion,
    };
  }

  const cropSource = activeEntries.length > 0 ? activeEntries : matched;
  const cropSet = new Set<CropType>();
  for (const entry of cropSource) {
    for (const c of entry.matchedVegetableCrops) {
      cropSet.add(c);
    }
  }

  return {
    productName,
    productKey,
    status: 'other_crops',
    cropType,
    matchedEntry: pickBestRegistryEntry(matched),
    matchedEntriesCount: matched.length,
    activeEntriesCount: activeEntries.length,
    otherCropsList: Array.from(cropSet),
    searchQuerySuggestion: suggestion,
  };
}

export function checkProductCropRegistration(
  productName: string,
  cropType: CropType,
  entries: StateRegistryEntry[],
  activeIngredient?: string
): ProductRegistryCheckResult {
  const index = getRegistryIndex(entries);
  const direct = findMatchingEntriesForSingleProduct(productName, index, activeIngredient);

  if (direct.entries.length > 0 || !productName.includes('+')) {
    return evaluateMatchedEntriesForCrop(productName, cropType, direct.entries, direct.suggestion);
  }

  // Handle combined product strings such as "Ровраль+Фезан плюс"
  const parts = productName
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) {
    return evaluateMatchedEntriesForCrop(productName, cropType, direct.entries, direct.suggestion);
  }

  const partResults = parts.map((part) => {
    const match = findMatchingEntriesForSingleProduct(part, index, activeIngredient);
    return evaluateMatchedEntriesForCrop(part, cropType, match.entries, match.suggestion);
  });

  const severityOrder: Record<ProductRegistryCheckStatus, number> = {
    not_found: 5,
    registered_cancelled: 4,
    registered_expired: 3,
    other_crops: 2,
    registered_active: 1,
  };

  const worst = [...partResults].sort(
    (a, b) => severityOrder[b.status] - severityOrder[a.status]
  )[0];
  const mergedCrops = new Set<CropType>();
  partResults.forEach((r) => r.otherCropsList.forEach((c) => mergedCrops.add(c)));

  return {
    productName,
    productKey: productName.trim().toLowerCase(),
    status: worst.status,
    cropType,
    matchedEntry: worst.matchedEntry,
    matchedEntriesCount: partResults.reduce((sum, r) => sum + r.matchedEntriesCount, 0),
    activeEntriesCount: partResults.reduce((sum, r) => sum + r.activeEntriesCount, 0),
    otherCropsList: Array.from(mergedCrops),
    searchQuerySuggestion: worst.searchQuerySuggestion || parts[0],
  };
}

export function analyzePlanStateRegistry(
  plan: Plan[],
  cropType: CropType,
  entries: StateRegistryEntry[]
): PlanRegistryReport {
  const resultsByProductKey: Record<string, ProductRegistryCheckResult> = {};

  for (const treatment of plan || []) {
    if (!treatment) continue;
    for (const product of treatment.products || []) {
      const name = product?.productName?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (resultsByProductKey[key]) continue;
      resultsByProductKey[key] = checkProductCropRegistration(
        name,
        cropType,
        entries,
        product.activeIngredient
      );
    }
  }

  const allResults = Object.values(resultsByProductKey);
  let registeredActiveCount = 0;
  let otherCropsCount = 0;
  let expiredCount = 0;
  let cancelledCount = 0;
  let notFoundCount = 0;
  const flaggedResults: ProductRegistryCheckResult[] = [];

  for (const res of allResults) {
    switch (res.status) {
      case 'registered_active':
        registeredActiveCount += 1;
        break;
      case 'other_crops':
        otherCropsCount += 1;
        flaggedResults.push(res);
        break;
      case 'registered_expired':
        expiredCount += 1;
        flaggedResults.push(res);
        break;
      case 'registered_cancelled':
        cancelledCount += 1;
        flaggedResults.push(res);
        break;
      case 'not_found':
        notFoundCount += 1;
        flaggedResults.push(res);
        break;
    }
  }

  const sortPriority: Record<ProductRegistryCheckStatus, number> = {
    not_found: 0,
    registered_cancelled: 1,
    registered_expired: 2,
    other_crops: 3,
    registered_active: 4,
  };
  flaggedResults.sort((a, b) => sortPriority[a.status] - sortPriority[b.status]);

  const issueCount = otherCropsCount + expiredCount + cancelledCount + notFoundCount;

  return {
    cropType,
    totalUniqueProducts: allResults.length,
    registeredActiveCount,
    otherCropsCount,
    expiredCount,
    cancelledCount,
    notFoundCount,
    issueCount,
    isFullyCompliant: issueCount === 0,
    resultsByProductKey,
    flaggedResults,
  };
}

