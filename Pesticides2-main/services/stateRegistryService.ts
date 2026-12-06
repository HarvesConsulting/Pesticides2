import { CropType, CustomProductType } from '../types';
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
