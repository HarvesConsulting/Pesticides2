import { Plan } from '../types';

export type EuSubstanceStatus = 'Approved' | 'Not approved' | 'Pending';

export interface EuActiveSubstance {
  id: number;
  name: string;
  status: EuSubstanceStatus;
  cas?: string;
  approvalDate?: string;
  expiryDate?: string;
  category?: string;
  riskAssessment?: string;
  rms?: string;
  corms?: string;
  countries?: string[];
  adi?: string;
  arfd?: string;
  aoel?: string;
  aaoel?: string;
  clp?: string;
  basic?: boolean;
  lowRisk?: boolean;
  cfs?: boolean;
  cfsType?: string;
  micro?: boolean;
  isGroup?: boolean;
  legislation?: string;
  remark?: string;
  residues?: string[];
  mrlUrl?: string;
}

export interface EuDatasetMetadata {
  sourceUrl: string;
  apiEndpoint: string;
  sourceMode: 'live' | 'snapshot';
  fetchedAt: string;
  count: number;
}

export interface EuDatasetPayload extends EuDatasetMetadata {
  items: EuActiveSubstance[];
}

export type ProductEuCheckStatus =
  | 'approved'
  | 'approved_warning'
  | 'pending'
  | 'not_approved'
  | 'not_found';

export interface EuIngredientMatchResult {
  rawToken: string;
  resolvedEnQuery: string;
  matchedSubstance: EuActiveSubstance | null;
  status: ProductEuCheckStatus;
  daysUntilExpiry: number | null;
  isExpiringSoon: boolean;
  isExpiredDate: boolean;
}

export interface ProductEuRegistrationResult {
  productName: string;
  productKey: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  overallStatus: ProductEuCheckStatus;
  ingredients: EuIngredientMatchResult[];
  hasNotApproved: boolean;
  hasPending: boolean;
  hasCandidateForSubstitution: boolean;
  hasExpiringSoon: boolean;
  hasNotFound: boolean;
}

export interface PlanEuComplianceReport {
  totalUniqueProducts: number;
  approvedCount: number;
  approvedWarningCount: number;
  pendingCount: number;
  notApprovedCount: number;
  notFoundCount: number;
  issueCount: number;
  isEuCompliant: boolean;
  resultsByProductKey: Record<string, ProductEuRegistrationResult>;
  flaggedResults: ProductEuRegistrationResult[];
}

export const TOTAL_EU_SUBSTANCES_COUNT = 1486;
export const EU_DATASET_URL = 'https://data.europa.eu/data/datasets/pesticides?locale=en';
const EU_SNAPSHOT_ASSET_URL = '/assets/aistudio/eu_active_substances.json';
const EU_API_ENDPOINT = '/api/eu-pesticides/active-substances';
const EU_SYNC_ENDPOINT = '/api/eu-pesticides/sync';

let cachedDataset: EuDatasetPayload | null = null;
let cachedPromise: Promise<EuDatasetPayload> | null = null;

export async function loadEuActiveSubstances(forceRefresh = false): Promise<EuDatasetPayload> {
  if (!forceRefresh && cachedDataset) {
    return cachedDataset;
  }
  if (!forceRefresh && cachedPromise) {
    return cachedPromise;
  }

  const runner = (async (): Promise<EuDatasetPayload> => {
    try {
      const apiUrl = forceRefresh ? EU_SYNC_ENDPOINT : EU_API_ENDPOINT;
      const response = await fetch(apiUrl, {
        method: forceRefresh ? 'POST' : 'GET',
        headers: { Accept: 'application/json' },
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const json = (await response.json()) as Partial<EuDatasetPayload>;
        if (Array.isArray(json.items) && json.items.length > 0) {
          const normalized: EuDatasetPayload = {
            sourceUrl: json.sourceUrl || EU_DATASET_URL,
            apiEndpoint: json.apiEndpoint || '',
            sourceMode: json.sourceMode === 'live' ? 'live' : 'snapshot',
            fetchedAt: json.fetchedAt || new Date().toISOString(),
            count: json.items.length,
            items: json.items,
          };
          cachedDataset = normalized;
          return normalized;
        }
      }
      if (forceRefresh) {
        const errBody = await response.json().catch(() => ({}));
        const msg =
          errBody && typeof errBody.error === 'string'
            ? errBody.error
            : `HTTP ${response.status}: не вдалося оновити базу ЄС із data.europa.eu.`;
        throw new Error(msg);
      }
    } catch (err) {
      if (forceRefresh) {
        throw err;
      }
    }

    const fallbackRes = await fetch(EU_SNAPSHOT_ASSET_URL);
    if (!fallbackRes.ok) {
      throw new Error(
        `HTTP ${fallbackRes.status}: не вдалося завантажити базу активних речовин ЄС.`
      );
    }
    const json = (await fallbackRes.json()) as Partial<EuDatasetPayload>;
    const items = Array.isArray(json.items) ? json.items : [];
    const payload: EuDatasetPayload = {
      sourceUrl: json.sourceUrl || EU_DATASET_URL,
      apiEndpoint: json.apiEndpoint || '',
      sourceMode: 'snapshot',
      fetchedAt: json.fetchedAt || new Date().toISOString(),
      count: items.length,
      items,
    };
    cachedDataset = payload;
    return payload;
  })();

  if (!forceRefresh) {
    cachedPromise = runner;
    try {
      return await runner;
    } finally {
      cachedPromise = null;
    }
  }

  return runner;
}

export function getCachedEuActiveSubstances(): EuActiveSubstance[] | null {
  return cachedDataset?.items || null;
}

export function parseEuDateDDMMYYYY(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day, 23, 59, 59);
}

export function getDaysUntilEuExpiry(expiryDate?: string, nowMs = Date.now()): number | null {
  const ts = parseEuDateDDMMYYYY(expiryDate);
  if (ts === null) return null;
  return Math.ceil((ts - nowMs) / (1000 * 60 * 60 * 24));
}

// Comprehensive Ukrainian -> English EU Pesticides Database canonical dictionary
export const UK_TO_EU_SUBSTANCE_NAME: Record<string, string> = {
  // Fungicides & Bactericides
  'азоксистробін': 'azoxystrobin',
  'азоксистробин': 'azoxystrobin',
  'піраклостробін': 'pyraclostrobin',
  'трифлоксистробін': 'trifloxystrobin',
  'трифлоксістробін': 'trifloxystrobin',
  'фамоксадон': 'famoxadone',
  'пікоксистробін': 'picoxystrobin',
  'аметоктрадин': 'ametoctradin',
  'боскалід': 'boscalid',
  'флуопірам': 'fluopyram',
  'флуопирам': 'fluopyram',
  'пентіопірад': 'penthiopyrad',
  'флуксапіроксад': 'fluxapyroxad',
  'підифлуметофен': 'pydiflumetofen',
  'адепідин': 'pydiflumetofen',
  'дифеноконазол': 'difenoconazole',
  'пенконазол': 'penconazole',
  'пропіконазол': 'propiconazole',
  'тебуконазол': 'tebuconazole',
  'ципроконазол': 'cyproconazole',
  'епоксиконазол': 'epoxiconazole',
  'протіоконазол': 'prothioconazole',
  'протіконазол': 'prothioconazole',
  'флутріафол': 'flutriafol',
  'флутриафол': 'flutriafol',
  'мефентрифлуконазол': 'mefentrifluconazole',
  'тріадименол': 'triadimenol',
  'металаксил': 'metalaxyl',
  'металаксил-м': 'metalaxyl-m',
  'мефеноксам': 'metalaxyl-m',
  'диметоморф': 'dimethomorph',
  'мандіпропамід': 'mandipropamid',
  'мандипропамід': 'mandipropamid',
  'іпровалікарб': 'iprovalicarb',
  'бентіавалікарб': 'benthiavalicarb',
  'цимоксаніл': 'cymoxanil',
  'пропамокарб': 'propamocarb',
  'пропамокарб гідрохлорид': 'propamocarb',
  'пропамокарб-гідрохлорид': 'propamocarb',
  'фосетил алюмінію': 'fosetyl',
  'фосетил-алюмінію': 'fosetyl',
  'фосетил': 'fosetyl',
  'алюмінію фосфіт': 'potassium phosphonates',
  'фосфіт алюмінію': 'potassium phosphonates',
  'фосфориста кислота': 'disodium phosphonate',
  'фосфонати калію': 'potassium phosphonates',
  'флуазинам': 'fluazinam',
  'флуопіколід': 'fluopicolide',
  'оксатіопіпролін': 'oxathiapiprolin',
  'ціазофамід': 'cyazofamid',
  'амісулбром': 'amisulbrom',
  'ципродиніл': 'cyprodinil',
  'піриметаніл': 'pyrimethanil',
  'піриметанил': 'pyrimethanil',
  'флудіоксоніл': 'fludioxonil',
  'флудиоксонил': 'fludioxonil',
  'фенгексамід': 'fenhexamid',
  'іпродіон': 'iprodione',
  'беноміл': 'benomyl',
  'карбендазим': 'carbendazim',
  'тіофанат-метил': 'thiophanate-methyl',
  'тиофанат-метил': 'thiophanate-methyl',
  'тиофанат метил': 'thiophanate-methyl',
  'манкоцеб': 'mancozeb',
  'пропінеб': 'propineb',
  'метирам': 'metiram',
  'фолпет': 'folpet',
  'каптан': 'captan',
  'хлороталоніл': 'chlorothalonil',
  'фенпропіморф': 'fenpropimorph',
  'цифлуфенамід': 'cyflufenamid',
  'метрифлозин': 'metrafenone',
  'метрафенон': 'metrafenone',
  'квіноксіфен': 'quinoxyfen',
  'казугаміцин': 'kasugamycin',
  'streptomyces kasugaensis': 'kasugamycin',
  'продукт ферментації гриба streptomyces kasugaensis': 'kasugamycin',
  'міді гідроксид': 'copper hydroxide',
  'гідроксид міді': 'copper hydroxide',
  'гідроокис міді': 'copper hydroxide',
  'міді хлорокис': 'copper oxychloride',
  'хлорокис міді': 'copper oxychloride',
  'оксихлорид міді': 'copper oxychloride',
  'міді оксид': 'copper oxide',
  'оксид міді': 'copper oxide',
  'міді сульфат': 'tribasic copper sulphate',
  'сульфат міді': 'tribasic copper sulphate',
  'бордоська суміш': 'bordeaux mixture',
  'фосфат міді': 'copper compounds',
  'сірка': 'sulphur',
  'бікарбонат калію': 'potassium hydrogen carbonate',
  'ламінарин': 'laminarin',
  'bacillus amyloliquefaciens': 'bacillus amyloliquefaciens strain mbi 600',
  'bacillus subtilis': 'bacillus amyloliquefaciens (formerly subtilis) str. qst 713',
  'trichoderma viride': 'trichoderma asperellum (formerly t. viride) strain t-25',
  'trichoderma harzianum': 'trichoderma afroharzianum (formerly t. harzianum) strain t-22 and atrobrunneum (formerly t. harzianum) strain item 908',

  // Insecticides & Acaricides
  'імідаклоприд': 'imidacloprid',
  'тіаметоксам': 'thiamethoxam',
  'тіаклоприд': 'thiacloprid',
  'клотіанідин': 'clothianidin',
  'ацетаміприд': 'acetamiprid',
  'ацетамиприд': 'acetamiprid',
  'сульфоксафлор': 'sulfoxaflor',
  'флупірадифурон': 'flupyradifurone',
  'флонікамід': 'flonicamid (iki-220)',
  'піметрозин': 'pymetrozine',
  'піримікарб': 'pirimicarb',
  'абамектин': 'abamectin (aka avermectin)',
  'емамектин': 'emamectin',
  'емамектину бензоат': 'emamectin',
  'мілбемектин': 'milbemectin',
  'спінеторам': 'spinetoram',
  'спіносад': 'spinosad',
  'хлорантраніліпрол': 'chlorantraniliprole',
  'ціантраніліпрол': 'cyantraniliprole',
  'флубендіамід': 'flubendiamide',
  'тетраніліпрол': 'tetraniliprole',
  'дельтаметрин': 'deltamethrin',
  'лямбда-цигалотрин': 'lambda-cyhalothrin',
  'гамма-цигалотрин': 'gamma-cyhalothrin',
  'бета-цифлутрин': 'beta-cyfluthrin',
  'цифлутрин': 'cyfluthrin',
  'альфа-циперметрин': 'alpha-cypermethrin',
  'зета-циперметрин': 'zeta-cypermethrin',
  'циперметрин': 'cypermethrin',
  'біфентрин': 'bifenthrin',
  'тефлутрин': 'tefluthrin',
  'тау-флювалінат': 'tau-fluvalinate',
  'есфенвалерат': 'esfenvalerate',
  'диметоат': 'dimethoate',
  'піриміфос-метил': 'pirimiphos-methyl',
  'хлорпірифос': 'chlorpyrifos',
  'хлорпірифос-метил': 'chlorpyrifos-methyl',
  'малатіон': 'malathion',
  'діазинон': 'diazinon',
  'спіротетрамат': 'spirotetramat',
  'спіромезифен': 'spiromesifen',
  'спіродиклофен': 'spirodiclofen',
  'пірипроксифен': 'pyriproxyfen',
  'бупрофезин': 'buprofezin',
  'індоксакарб': 'indoxacarb',
  'люфенурон': 'lufenuron',
  'тефлубензурон': 'teflubenzuron',
  'новалурон': 'novaluron',
  'дифлубензурон': 'diflubenzuron',
  'метоксифенозид': 'methoxyfenozide',
  'піридабен': 'pyridaben',
  'фенпіроксимат': 'fenpyroximate',
  'гекситіазокс': 'hexythiazox',
  'клофентезин': 'clofentezine',
  'біфеназат': 'bifenazate',
  'ацеквіноцил': 'acequinocyl',
  'флометоквін': 'flometoquin',
  'ціанопірафен': 'cyenopyrafen',
  'фіпроніл': 'fipronil',
  'оксаміл': 'oxamyl',
  'фостіазат': 'fosthiazate',
  'азадірахтин': 'azadirachtin (margosa extract)',

  // Herbicides & Desiccants
  'гліфосат': 'glyphosate',
  'гліфосати': 'glyphosate',
  'дикват': 'diquat',
  'глюфосинат амонію': 'glufosinate',
  'глюфосинат': 'glufosinate',
  's-метолахлор': 's-metolachlor',
  'с-метолахлор': 's-metolachlor',
  'метолахлор': 'metolachlor',
  'пропізохлор': 'propisochlor',
  'ацетохлор': 'acetochlor',
  'диметенамід-п': 'dimethenamid-p',
  'диметенамід': 'dimethenamid',
  'пендиметалін': 'pendimethalin',
  'трифлуралін': 'trifluralin',
  'метамітрон': 'metamitron',
  'метрибузин': 'metribuzin',
  'метазахлор': 'metazachlor',
  'тербутилазин': 'terbuthylazine',
  'атразин': 'atrazine',
  'прометрин': 'prometryn',
  'лінурон': 'linuron',
  'аклоніфен': 'aclonifen',
  'оксифлуорфен': 'oxyfluorfen',
  'флурохлоридон': 'flurochloridone',
  'кломазон': 'clomazone',
  'напропамід': 'napropamide',
  'напромід': 'napropamide',
  'просульфокарб': 'prosulfocarb',
  'піридат': 'pyridate',
  'бентазон': 'bentazone',
  'фенмедифам': 'phenmedipham',
  'десмедифам': 'desmedipham',
  'етофумезат': 'ethofumesate',
  'клопіралід': 'clopyralid',
  'флуроксипір': 'fluroxypyr',
  'трисульфурон-метил': 'triflusulfuron',
  'трифлусульфурон-метил': 'triflusulfuron',
  'римсульфурон': 'rimsulfuron',
  'нікосульфурон': 'nicosulfuron',
  'амідосульфурон': 'amidosulfuron',
  'йодсульфурон': 'iodosulfuron',
  'форамсульфурон': 'foramsulfuron',
  'трибенурон-метил': 'tribenuron (aka tribenuron-methyl)',
  'тифенсульфурон-метил': 'thifensulfuron-methyl',
  'пропахізафоп': 'propaquizafop',
  'флуазифоп-п-бутил': 'fluazifop-p',
  'хізалофоп-п-етил': 'quizalofop-p-ethyl',
  'хізалофоп-п-тефурил': 'quizalofop-p-tefuryl',
  'клетодим': 'clethodim',
  'циклоксидим': 'cycloxydim',
  'мезотріон': 'mesotrione',
  'темботріон': 'tembotrione',
  'тієнкарбазон': 'thiencarbazone-methyl',
  'тієнкарбазон-метил': 'thiencarbazone-methyl',
  '2,4-д': '2,4-d',
  '2,4 д': '2,4-d',
  'дикамба': 'dicamba',
  'мцпа': 'mcpa',
};

const EN_CANONICAL_ALIASES: Record<string, string> = {
  'fosetyl-aluminium': 'fosetyl',
  'fosetyl aluminium': 'fosetyl',
  'aluminum phosphide': 'potassium phosphonates',
  'aluminium phosphide': 'potassium phosphonates',
  'phosphorous acid': 'disodium phosphonate',
  'mefenoxam': 'metalaxyl-m',
  'propamocarb hydrochloride': 'propamocarb',
  'emamectin benzoate': 'emamectin',
  'copper sulfate': 'tribasic copper sulphate',
  'copper sulphate': 'tribasic copper sulphate',
  'copper phosphate': 'copper compounds',
  'streptomyces kasugaensis': 'kasugamycin',
  'product of fermentation of streptomyces kasugaensis fungus': 'kasugamycin',
  'sulfur': 'sulphur',
  'flonicamid': 'flonicamid (iki-220)',
  'abamectin': 'abamectin (aka avermectin)',
  'bacillus amyloliquefaciens': 'bacillus amyloliquefaciens strain mbi 600',
  'trichoderma viride': 'trichoderma asperellum (formerly t. viride) strain t-25',
  'triflusulfuron-methyl': 'triflusulfuron',
  'thiencarbazone': 'thiencarbazone-methyl',
  'tribenuron-methyl': 'tribenuron (aka tribenuron-methyl)',
  'propisochlor': 'propisochlor',
};

const UK_TO_LATIN_CHAR: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'e',
  ж: 'zh',
  з: 'z',
  и: 'y',
  і: 'i',
  ї: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ь: '',
  ю: 'yu',
  я: 'ya',
  ы: 'y',
  э: 'e',
  ъ: '',
  ё: 'e',
};

function cleanIngredientString(raw: string): string {
  return String(raw || '')
    .replace(/2\s*,\s*4\s*[-–—]?\s*[дd]/gi, '2,4-D')
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /,?\s*\d+(?:[.,]\d+)?\s*(?:г\/л|г\/кг|г\/т|мг\/кг|мг\/л|мл\/л|%|g\/l|g\/kg|mg\/kg|г|кг)(?=$|\s|,|;|\+|\))/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitActiveIngredientsForEu(rawAi: string): string[] {
  const cleaned = cleanIngredientString(rawAi);
  if (!cleaned) return [];
  return cleaned
    .split(/\+|;|,(?!\d)/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => part.length >= 2 && !/^\d+(?:[.,]\d+)?$/.test(part));
}

function transliterateUkToAscii(ukStr: string): string {
  let out = '';
  for (const ch of ukStr.toLowerCase()) {
    out += UK_TO_LATIN_CHAR[ch] ?? ch;
  }
  return out;
}

function normalizeEuCompareKey(str: string): string {
  return str
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/['’`´]/g, '')
    .replace(/[^a-z0-9,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCompactKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

interface EuLookupIndex {
  byExactLower: Map<string, EuActiveSubstance>;
  byBaseLower: Map<string, EuActiveSubstance>;
  byCompact: Map<string, EuActiveSubstance>;
  all: EuActiveSubstance[];
}

const euIndexCache = new WeakMap<EuActiveSubstance[], EuLookupIndex>();

function getEuLookupIndex(substances: EuActiveSubstance[]): EuLookupIndex {
  const cached = euIndexCache.get(substances);
  if (cached) return cached;

  const byExactLower = new Map<string, EuActiveSubstance>();
  const byBaseLower = new Map<string, EuActiveSubstance>();
  const byCompact = new Map<string, EuActiveSubstance>();

  for (const item of substances) {
    const exact = item.name.toLowerCase().trim();
    if (!byExactLower.has(exact)) byExactLower.set(exact, item);

    const base = normalizeEuCompareKey(item.name);
    if (base && !byBaseLower.has(base)) byBaseLower.set(base, item);

    const compact = normalizeCompactKey(base || exact);
    if (compact && !byCompact.has(compact)) byCompact.set(compact, item);
  }

  const index: EuLookupIndex = { byExactLower, byBaseLower, byCompact, all: substances };
  euIndexCache.set(substances, index);
  return index;
}

export function resolveUkrainianToEnSubstanceName(token: string): string {
  const lower = token.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!lower) return '';
  if (UK_TO_EU_SUBSTANCE_NAME[lower]) {
    return UK_TO_EU_SUBSTANCE_NAME[lower];
  }
  if (EN_CANONICAL_ALIASES[lower]) {
    return EN_CANONICAL_ALIASES[lower];
  }
  if (/[а-яіїєґ]/i.test(lower)) {
    const translit = transliterateUkToAscii(lower);
    if (EN_CANONICAL_ALIASES[translit]) return EN_CANONICAL_ALIASES[translit];
    return translit;
  }
  return lower;
}

function levenshteinBounded(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const dp = new Array(b.length + 1).fill(0).map((_, idx) => idx);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    let rowMin = dp[0];
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
      if (dp[j] < rowMin) rowMin = dp[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[b.length];
}

export function findEuSubstanceForToken(
  rawToken: string,
  substances: EuActiveSubstance[]
): { resolvedQuery: string; match: EuActiveSubstance | null } {
  const index = getEuLookupIndex(substances);
  const resolved = resolveUkrainianToEnSubstanceName(rawToken);
  if (!resolved) return { resolvedQuery: '', match: null };

  const candidates = [resolved];
  const canonical = EN_CANONICAL_ALIASES[resolved];
  if (canonical && !candidates.includes(canonical)) {
    candidates.unshift(canonical);
  }

  for (const cand of candidates) {
    const lower = cand.toLowerCase().trim();
    const exact = index.byExactLower.get(lower);
    if (exact) return { resolvedQuery: lower, match: exact };

    const baseKey = normalizeEuCompareKey(lower);
    const baseMatch = index.byBaseLower.get(baseKey);
    if (baseMatch) return { resolvedQuery: lower, match: baseMatch };

    const compact = normalizeCompactKey(baseKey || lower);
    const compactMatch = index.byCompact.get(compact);
    if (compactMatch) return { resolvedQuery: lower, match: compactMatch };

    // Fuzzy phonetic / Cyrillic-to-Latin fallback (e.g. imidacloprid vs imidaklopryd)
    if (compact.length >= 6) {
      const prefix = compact.slice(0, 4);
      let best: EuActiveSubstance | null = null;
      let bestDist = 3;
      for (const item of index.all) {
        const itemCompact = normalizeCompactKey(normalizeEuCompareKey(item.name));
        if (!itemCompact.startsWith(prefix.slice(0, 3))) continue;
        const dist = levenshteinBounded(compact, itemCompact, 2);
        if (dist < bestDist) {
          bestDist = dist;
          best = item;
        }
      }
      if (best) return { resolvedQuery: lower, match: best };
    }
  }

  return { resolvedQuery: resolved, match: null };
}

function evaluateSingleEuSubstance(
  rawToken: string,
  resolvedEnQuery: string,
  matchedSubstance: EuActiveSubstance | null,
  nowMs: number
): EuIngredientMatchResult {
  if (!matchedSubstance) {
    return {
      rawToken,
      resolvedEnQuery,
      matchedSubstance: null,
      status: 'not_found',
      daysUntilExpiry: null,
      isExpiringSoon: false,
      isExpiredDate: false,
    };
  }

  const daysUntilExpiry = getDaysUntilEuExpiry(matchedSubstance.expiryDate, nowMs);
  const isExpiredDate = daysUntilExpiry !== null && daysUntilExpiry < 0;
  const isExpiringSoon = daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 365;

  let status: ProductEuCheckStatus;
  if (matchedSubstance.status === 'Not approved') {
    status = 'not_approved';
  } else if (matchedSubstance.status === 'Pending') {
    status = 'pending';
  } else if (matchedSubstance.cfs || isExpiringSoon || isExpiredDate) {
    status = 'approved_warning';
  } else {
    status = 'approved';
  }

  return {
    rawToken,
    resolvedEnQuery,
    matchedSubstance,
    status,
    daysUntilExpiry,
    isExpiringSoon,
    isExpiredDate,
  };
}

const EU_STATUS_SEVERITY: Record<ProductEuCheckStatus, number> = {
  not_approved: 5,
  not_found: 4,
  pending: 3,
  approved_warning: 2,
  approved: 1,
};

export function checkProductEuRegistration(
  productName: string,
  activeIngredient: string,
  activeIngredientEN: string | undefined,
  substances: EuActiveSubstance[]
): ProductEuRegistrationResult {
  const nowMs = Date.now();
  const ukTokens = splitActiveIngredientsForEu(activeIngredient);
  const enTokens = activeIngredientEN ? splitActiveIngredientsForEu(activeIngredientEN) : [];

  const ingredients: EuIngredientMatchResult[] = [];
  const primaryTokens = ukTokens.length > 0 ? ukTokens : enTokens;

  primaryTokens.forEach((rawToken, idx) => {
    const preferredEn = enTokens.length === ukTokens.length && enTokens[idx] ? enTokens[idx] : undefined;
    // Try exact UK dictionary first (more accurate when old EN translation had typos like aluminum phosphide), then EN token
    let found = findEuSubstanceForToken(rawToken, substances);
    if (!found.match && preferredEn) {
      found = findEuSubstanceForToken(preferredEn, substances);
    }
    ingredients.push(
      evaluateSingleEuSubstance(rawToken, found.resolvedQuery || preferredEn || rawToken, found.match, nowMs)
    );
  });

  if (ingredients.length === 0) {
    return {
      productName,
      productKey: productName.trim().toLowerCase(),
      activeIngredient,
      activeIngredientEN,
      overallStatus: 'not_found',
      ingredients: [],
      hasNotApproved: false,
      hasPending: false,
      hasCandidateForSubstitution: false,
      hasExpiringSoon: false,
      hasNotFound: true,
    };
  }

  const worst = [...ingredients].sort(
    (a, b) => EU_STATUS_SEVERITY[b.status] - EU_STATUS_SEVERITY[a.status]
  )[0];

  return {
    productName,
    productKey: productName.trim().toLowerCase(),
    activeIngredient,
    activeIngredientEN,
    overallStatus: worst.status,
    ingredients,
    hasNotApproved: ingredients.some((i) => i.status === 'not_approved'),
    hasPending: ingredients.some((i) => i.status === 'pending'),
    hasCandidateForSubstitution: ingredients.some((i) => Boolean(i.matchedSubstance?.cfs)),
    hasExpiringSoon: ingredients.some((i) => i.isExpiringSoon || i.isExpiredDate),
    hasNotFound: ingredients.some((i) => i.status === 'not_found'),
  };
}

export function isProductApprovedInEu(
  productName: string,
  activeIngredient: string,
  activeIngredientEN: string | undefined,
  substances: EuActiveSubstance[]
): boolean {
  if (!substances || substances.length === 0) return false;
  const result = checkProductEuRegistration(
    productName,
    activeIngredient,
    activeIngredientEN,
    substances
  );
  return result.overallStatus === 'approved' || result.overallStatus === 'approved_warning';
}

export function analyzePlanEuRegistration(
  plan: Plan[],
  substances: EuActiveSubstance[]
): PlanEuComplianceReport {
  const resultsByProductKey: Record<string, ProductEuRegistrationResult> = {};

  for (const treatment of plan || []) {
    if (!treatment) continue;
    for (const product of treatment.products || []) {
      const name = product?.productName?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (resultsByProductKey[key]) continue;
      resultsByProductKey[key] = checkProductEuRegistration(
        name,
        product.activeIngredient || '',
        product.activeIngredientEN,
        substances
      );
    }
  }

  const allResults = Object.values(resultsByProductKey);
  let approvedCount = 0;
  let approvedWarningCount = 0;
  let pendingCount = 0;
  let notApprovedCount = 0;
  let notFoundCount = 0;
  const flaggedResults: ProductEuRegistrationResult[] = [];

  for (const res of allResults) {
    switch (res.overallStatus) {
      case 'approved':
        approvedCount += 1;
        break;
      case 'approved_warning':
        approvedWarningCount += 1;
        flaggedResults.push(res);
        break;
      case 'pending':
        pendingCount += 1;
        flaggedResults.push(res);
        break;
      case 'not_approved':
        notApprovedCount += 1;
        flaggedResults.push(res);
        break;
      case 'not_found':
        notFoundCount += 1;
        flaggedResults.push(res);
        break;
    }
  }

  flaggedResults.sort(
    (a, b) => EU_STATUS_SEVERITY[b.overallStatus] - EU_STATUS_SEVERITY[a.overallStatus]
  );

  const issueCount = notApprovedCount + pendingCount + notFoundCount;

  return {
    totalUniqueProducts: allResults.length,
    approvedCount,
    approvedWarningCount,
    pendingCount,
    notApprovedCount,
    notFoundCount,
    issueCount,
    isEuCompliant: notApprovedCount === 0 && notFoundCount === 0,
    resultsByProductKey,
    flaggedResults,
  };
}

export function matchesEuSearchQuery(item: EuActiveSubstance, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = [
    item.name,
    item.cas || '',
    item.category || '',
    item.legislation || '',
    ...(item.residues || []),
    ...(item.countries || []),
  ]
    .join(' ')
    .toLowerCase();

  if (tokens.every((tok) => haystack.includes(tok))) {
    return true;
  }

  // Also translate Ukrainian query tokens into English EU substance names
  if (/[а-яіїєґ]/i.test(q)) {
    const resolved = resolveUkrainianToEnSubstanceName(q);
    if (resolved && haystack.includes(resolved)) return true;

    const splitTokens = splitActiveIngredientsForEu(q).map(resolveUkrainianToEnSubstanceName);
    if (splitTokens.length > 0 && splitTokens.every((t) => t && haystack.includes(t))) {
      return true;
    }
  }

  return false;
}

function escapeCsvCell(val: string): string {
  return `"${val.replace(/"/g, '""')}"`;
}

export function exportEuSubstancesToCsv(
  items: EuActiveSubstance[],
  filename = 'eu-pesticides-active-substances.csv'
): void {
  const headers = [
    'ID',
    'Active Substance (EU)',
    'CAS',
    'EU Status',
    'Approval Date',
    'Expiry Date',
    'Category',
    'Basic Substance',
    'Low Risk',
    'Candidate for Substitution',
    'EU Countries Authorised',
    'ADI',
    'ARfD',
    'AOEL',
    'CLP Classification',
    'Legislation',
  ];

  const rows = items.map((s) => [
    String(s.id),
    s.name,
    s.cas || '',
    s.status,
    s.approvalDate || '',
    s.expiryDate || '',
    s.category || '',
    s.basic ? 'Yes' : 'No',
    s.lowRisk ? 'Yes' : 'No',
    s.cfs ? 'Yes' : 'No',
    (s.countries || []).join(', '),
    s.adi || '',
    s.arfd || '',
    s.aoel || '',
    s.clp || '',
    s.legislation || '',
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
