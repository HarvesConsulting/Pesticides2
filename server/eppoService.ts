import { GoogleGenAI } from '@google/genai';

export type EppoThreatCategory = 'diseases' | 'pests' | 'weeds';

export interface EppoSearchCandidate {
  eppoCode: string;
  scientificName: string;
  matchedLabel: string;
  taxonType: string;
  isPreferred: boolean;
  eppoUrl: string;
}

export interface EppoPhotoItem {
  fullPath: string;
  thumbPath: string;
  caption: string;
  courtesy: string;
  dataUrl?: string;
}

export interface EppoTaxonProfile {
  eppoCode: string;
  eppoUrl: string;
  scientificName: string;
  authority?: string;
  commonNameEn?: string;
  taxonomySummary?: string;
  subTypeUk: string;
  subTypeEn: string;
  descriptionUk: string;
  descriptionEn: string;
  identificationUk: string[];
  identificationEn: string[];
  differentialTipUk: string;
  differentialTipEn: string;
  hosts: string[];
  hasDatasheet: boolean;
  photos: EppoPhotoItem[];
}

export interface EppoLookupResult {
  queryUsed: string;
  candidates: EppoSearchCandidate[];
  profile: EppoTaxonProfile | null;
}

const EPPO_BASE_URL = 'https://gd.eppo.int';
const EPPO_REQUEST_TIMEOUT_MS = 10_000;
const EPPO_PHOTO_TIMEOUT_MS = 10_000;
const EPPO_MAX_PHOTO_BYTES = 1_500_000;
const EPPO_PREFER_THUMB_ABOVE_BYTES = 850_000;
const EPPO_CODE_REGEX = /^[A-Z0-9]{4,8}$/;
const EPPO_PHOTO_PATH_REGEX =
  /^\/media\/data\/taxon\/[A-Z0-9]\/[A-Z0-9]{4,8}\/pics\/(?:1024x0|220x130)\/\d+\.(?:jpg|jpeg|png)$/i;

const EPPO_USER_AGENT =
  'Mozilla/5.0 (compatible; CropProtectionBot/1.0; +https://gd.eppo.int/)';

const GEMINI_MODEL = 'gemini-4-hydrogen';

interface RawAjaxItem {
  i?: number;
  e?: string;
  f?: string;
  p?: boolean;
  t?: string;
  l?: string;
  sc?: boolean;
}

// Curated Ukrainian / Russian -> Latin scientific terms for vegetable diseases, pests & weeds
const UK_TO_LATIN_HINTS: Array<{ keywords: string[]; latin: string[]; category?: EppoThreatCategory }> = [
  // Diseases
  { keywords: ['фітофтороз', 'фитофтороз', 'фітофтора'], latin: ['Phytophthora infestans'], category: 'diseases' },
  { keywords: ['альтернаріоз', 'альтернариоз', 'суха плямистість'], latin: ['Alternaria solani', 'Alternaria dauci', 'Alternaria brassicicola'], category: 'diseases' },
  { keywords: ['пероноспороз', 'несправжня борошниста роса', 'ложная мучнистая роса'], latin: ['Pseudoperonospora cubensis', 'Peronospora destructor', 'Hyaloperonospora parasitica'], category: 'diseases' },
  { keywords: ['борошниста роса', 'мучнистая роса', 'оїдіум'], latin: ['Podosphaera xanthii', 'Erysiphe cichoracearum', 'Leveillula taurica'], category: 'diseases' },
  { keywords: ['кладоспоріоз', 'кладоспориоз', 'бура плямистість', 'оливкова плямистість'], latin: ['Fulvia fulva', 'Passalora fulva', 'Cladosporium cucumerinum'], category: 'diseases' },
  { keywords: ['септоріоз', 'септориоз', 'біла плямистість'], latin: ['Septoria lycopersici', 'Septoria apiicola'], category: 'diseases' },
  { keywords: ['фузаріоз', 'фузариоз', 'фузаріозне в’янення', 'фузаріозне в\'янення'], latin: ['Fusarium oxysporum'], category: 'diseases' },
  { keywords: ['вертицильоз', 'вертициллез', 'вертицильозне в’янення'], latin: ['Verticillium dahliae', 'Verticillium albo-atrum'], category: 'diseases' },
  { keywords: ['біла гниль', 'белая гниль', 'склеротиніоз', 'склеротиниоз'], latin: ['Sclerotinia sclerotiorum'], category: 'diseases' },
  { keywords: ['сіра гниль', 'серая гниль', 'ботритис', 'ботрітіс'], latin: ['Botrytis cinerea'], category: 'diseases' },
  { keywords: ['шийкова гниль', 'шейковая гниль'], latin: ['Botrytis allii', 'Botrytis aclada'], category: 'diseases' },
  { keywords: ['антракноз'], latin: ['Colletotrichum coccodes', 'Colletotrichum orbiculare'], category: 'diseases' },
  { keywords: ['фомоз', 'суха гниль капусти'], latin: ['Plenodomus lingam', 'Leptosphaeria maculans', 'Phoma'], category: 'diseases' },
  { keywords: ['кила капусти', 'кила'], latin: ['Plasmodiophora brassicae'], category: 'diseases' },
  { keywords: ['бактеріальний рак'], latin: ['Clavibacter michiganensis'], category: 'diseases' },
  { keywords: ['чорна бактеріальна плямистість', 'бактеріальна плямистість'], latin: ['Xanthomonas vesicatoria', 'Pseudomonas syringae'], category: 'diseases' },
  { keywords: ['судинний бактеріоз'], latin: ['Xanthomonas campestris'], category: 'diseases' },
  { keywords: ['м’яка бактеріальна гниль', 'мокра гниль', 'бактеріальна гниль'], latin: ['Pectobacterium carotovorum'], category: 'diseases' },
  { keywords: ['чорна ніжка', 'черная ножка'], latin: ['Rhizoctonia solani', 'Pythium ultimum', 'Pectobacterium atrosepticum'], category: 'diseases' },
  { keywords: ['ризоктоніоз', 'ризоктониоз'], latin: ['Rhizoctonia solani'], category: 'diseases' },
  { keywords: ['парша звичайна', 'парша картоплі'], latin: ['Streptomyces scabies'], category: 'diseases' },
  { keywords: ['срібляста парша'], latin: ['Helminthosporium solani'], category: 'diseases' },
  { keywords: ['порошиста парша'], latin: ['Spongospora subterranea'], category: 'diseases' },
  { keywords: ['рак картоплі'], latin: ['Synchytrium endobioticum'], category: 'diseases' },
  { keywords: ['церкоспороз'], latin: ['Cercospora beticola', 'Cercospora capsici'], category: 'diseases' },
  { keywords: ['стемфіліоз', 'стемфилиоз'], latin: ['Stemphylium vesicarium', 'Stemphylium solani'], category: 'diseases' },
  { keywords: ['аскохітоз', 'аскохитоз'], latin: ['Didymella bryoniae', 'Ascochyta'], category: 'diseases' },
  { keywords: ['іржа', 'ржавчина'], latin: ['Puccinia allii', 'Puccinia porri'], category: 'diseases' },
  { keywords: ['пітіоз', 'питиоз', 'коренева гниль'], latin: ['Pythium ultimum', 'Pythium aphanidermatum'], category: 'diseases' },
  { keywords: ['мозаїка томатів', 'вірус тютюнової мозаїки'], latin: ['Tobacco mosaic virus', 'Tomato mosaic virus'], category: 'diseases' },
  { keywords: ['мозаїка огірка', 'огіркова мозаїка'], latin: ['Cucumber mosaic virus'], category: 'diseases' },
  { keywords: ['бронзовість томатів', 'вірус бронзовості'], latin: ['Tomato spotted wilt virus'], category: 'diseases' },
  { keywords: ['жовте скручування листя'], latin: ['Tomato yellow leaf curl virus'], category: 'diseases' },
  { keywords: ['столбур', 'фітоплазмоз'], latin: ['Candidatus Phytoplasma solani'], category: 'diseases' },
  { keywords: ['рожева гниль коренів', 'рожева гниль'], latin: ['Setophoma terrestris', 'Phytophthora erythroseptica'], category: 'diseases' },

  // Pests (foliar & soil)
  { keywords: ['колорадський жук', 'колорадский жук'], latin: ['Leptinotarsa decemlineata'], category: 'pests' },
  { keywords: ['томатна міль', 'томатная моль', 'тута абсолюта'], latin: ['Phthorimaea absoluta', 'Tuta absoluta'], category: 'pests' },
  { keywords: ['картопляна міль'], latin: ['Phthorimaea operculella'], category: 'pests' },
  { keywords: ['капустяна міль', 'капустная моль'], latin: ['Plutella xylostella'], category: 'pests' },
  { keywords: ['цибулева міль'], latin: ['Acrolepiopsis assectella'], category: 'pests' },
  { keywords: ['білокрилка теплична', 'теплична білокрилка'], latin: ['Trialeurodes vaporariorum'], category: 'pests' },
  { keywords: ['тютюнова білокрилка', 'білокрилка', 'белокрылка'], latin: ['Bemisia tabaci', 'Trialeurodes vaporariorum'], category: 'pests' },
  { keywords: ['капустяна білокрилка'], latin: ['Aleyrodes proletella'], category: 'pests' },
  { keywords: ['тютюновий трипс', 'цибулевий трипс', 'трипс'], latin: ['Thrips tabaci', 'Frankliniella occidentalis'], category: 'pests' },
  { keywords: ['західний квітковий трипс', 'каліфорнійський трипс'], latin: ['Frankliniella occidentalis'], category: 'pests' },
  { keywords: ['павутинний кліщ', 'паутинный клещ', 'кліщ'], latin: ['Tetranychus urticae'], category: 'pests' },
  { keywords: ['іржевий кліщ', 'томатний іржавий кліщ'], latin: ['Aculops lycopersici'], category: 'pests' },
  { keywords: ['персикова попелиця', 'зелена персикова попелиця'], latin: ['Myzus persicae'], category: 'pests' },
  { keywords: ['баштанна попелиця', 'попелиця', 'тля'], latin: ['Aphis gossypii', 'Myzus persicae', 'Brevicoryne brassicae'], category: 'pests' },
  { keywords: ['капустяна попелиця'], latin: ['Brevicoryne brassicae'], category: 'pests' },
  { keywords: ['бобова попелиця', 'бурякова попелиця'], latin: ['Aphis fabae'], category: 'pests' },
  { keywords: ['бавовникова совка', 'хлопковая совка'], latin: ['Helicoverpa armigera'], category: 'pests' },
  { keywords: ['озима совка', 'підгризаюча совка', 'озимая совка'], latin: ['Agrotis segetum', 'Agrotis ipsilon'], category: 'pests' },
  { keywords: ['капустяна совка', 'совка'], latin: ['Mamestra brassicae', 'Helicoverpa armigera'], category: 'pests' },
  { keywords: ['дротяник', 'дротяники', 'проволочник', 'ковалик'], latin: ['Agriotes lineatus', 'Agriotes obscurus', 'Agriotes sputator'], category: 'pests' },
  { keywords: ['травневий хрущ', 'личинка хруща', 'хрущ', 'майский жук'], latin: ['Melolontha melolontha'], category: 'pests' },
  { keywords: ['капустянка', 'вовчок', 'медведка'], latin: ['Gryllotalpa gryllotalpa'], category: 'pests' },
  { keywords: ['цибулева муха', 'луковая муха'], latin: ['Delia antiqua'], category: 'pests' },
  { keywords: ['капустяна муха', 'весняна капустяна муха'], latin: ['Delia radicum'], category: 'pests' },
  { keywords: ['морквяна муха', 'морковная муха'], latin: ['Chamaepsila rosae', 'Psila rosae'], category: 'pests' },
  { keywords: ['паросткова муха'], latin: ['Delia platura'], category: 'pests' },
  { keywords: ['мінуюча муха', 'мінер', 'пасленовий мінер'], latin: ['Liriomyza huidobrensis', 'Liriomyza trifolii', 'Liriomyza bryoniae'], category: 'pests' },
  { keywords: ['хрестоцвіта блішка', 'хрестоцвіті блішки', 'блішка', 'блошка'], latin: ['Phyllotreta nemorum', 'Phyllotreta undulata', 'Phyllotreta atra'], category: 'pests' },
  { keywords: ['капустяний білан', 'білан', 'білани'], latin: ['Pieris brassicae', 'Pieris rapae'], category: 'pests' },
  { keywords: ['прихованохоботник', 'капустяний прихованохоботник', 'скрытнохоботник'], latin: ['Ceutorhynchus pallidactylus', 'Ceutorhynchus obstrictus', 'Ceutorhynchus assimilis'], category: 'pests' },
  { keywords: ['цибулевий прихованохоботник'], latin: ['Ceutorhynchus suturalis'], category: 'pests' },
  { keywords: ['галова нематода', 'нематода'], latin: ['Meloidogyne incognita', 'Meloidogyne hapla', 'Globodera rostochiensis'], category: 'pests' },
  { keywords: ['золотиста картопляна нематода', 'картопляна нематода'], latin: ['Globodera rostochiensis'], category: 'pests' },
  { keywords: ['стеблова нематода'], latin: ['Ditylenchus dipsaci'], category: 'pests' },
  { keywords: ['слимак', 'слимаки', 'слизни'], latin: ['Deroceras reticulatum', 'Arion vulgaris'], category: 'pests' },
  { keywords: ['хрестоцвітий клоп', 'капустяний клоп', 'клоп'], latin: ['Eurydema oleracea', 'Lygus rugulipennis', 'Nezara viridula'], category: 'pests' },
  { keywords: ['буряковий довгоносик', 'довгоносик'], latin: ['Asproparthenis punctiventris', 'Bothynoderes punctiventris'], category: 'pests' },
  { keywords: ['бурякова щитоноска', 'щитоноска'], latin: ['Cassida nebulosa'], category: 'pests' },
  { keywords: ['цикадка'], latin: ['Hyalesthes obsoletus', 'Empoasca decipiens'], category: 'pests' },
  { keywords: ['кукурудзяний метелик', 'стебловий метелик'], latin: ['Ostrinia nubilalis'], category: 'pests' },

  // Weeds
  { keywords: ['амброзія', 'амброзия'], latin: ['Ambrosia artemisiifolia'], category: 'weeds' },
  { keywords: ['лобода біла', 'лобода', 'марь белая'], latin: ['Chenopodium album'], category: 'weeds' },
  { keywords: ['щириця', 'щирица'], latin: ['Amaranthus retroflexus'], category: 'weeds' },
  { keywords: ['пирій повзучий', 'пирій', 'пырей'], latin: ['Elytrigia repens', 'Elymus repens'], category: 'weeds' },
  { keywords: ['березка польова', 'березка', 'вьюнок'], latin: ['Convolvulus arvensis'], category: 'weeds' },
  { keywords: ['осот рожевий', 'осот польовий', 'осот'], latin: ['Cirsium arvense', 'Sonchus arvensis'], category: 'weeds' },
  { keywords: ['паслін чорний', 'паслен черный'], latin: ['Solanum nigrum'], category: 'weeds' },
  { keywords: ['куряче просо', 'плоскуха', 'ежовник'], latin: ['Echinochloa crus-galli'], category: 'weeds' },
  { keywords: ['мишій', 'щетинник'], latin: ['Setaria viridis', 'Setaria pumila'], category: 'weeds' },
  { keywords: ['дурман звичайний', 'дурман'], latin: ['Datura stramonium'], category: 'weeds' },
  { keywords: ['портулак городній', 'портулак'], latin: ['Portulaca oleracea'], category: 'weeds' },
  { keywords: ['зірочник середній', 'мокриця'], latin: ['Stellaria media'], category: 'weeds' },
  { keywords: ['галінсога', 'галинсога', 'американка'], latin: ['Galinsoga parviflora'], category: 'weeds' },
  { keywords: ['гірчак', 'горец'], latin: ['Persicaria maculosa', 'Polygonum aviculare'], category: 'weeds' },
  { keywords: ['талабан польовий', 'талабан'], latin: ['Thlaspi arvense'], category: 'weeds' },
  { keywords: ['грицики звичайні', 'грицики'], latin: ['Capsella bursa-pastoris'], category: 'weeds' },
  { keywords: ['підмаренник чіпкий', 'підмаренник'], latin: ['Galium aparine'], category: 'weeds' },
  { keywords: ['вовчок соняшниковий', 'заразиха'], latin: ['Phelipanche ramosa', 'Orobanche cumana'], category: 'weeds' },
  { keywords: ['повитиця', 'повилика'], latin: ['Cuscuta campestris'], category: 'weeds' },
];

const HOST_UK_NAMES: Record<string, string> = {
  'solanum lycopersicum': 'Томат',
  'solanum tuberosum': 'Картопля',
  'solanum melongena': 'Баклажан',
  'capsicum annuum': 'Перець солодкий',
  'cucumis sativus': 'Огірок',
  'cucurbita pepo': 'Кабачок / гарбуз',
  'citrullus lanatus': 'Кавун',
  'cucumis melo': 'Диня',
  'brassica oleracea': 'Капуста',
  'brassica rapa': 'Пекінська капуста / ріпа',
  'brassica napus': 'Ріпак',
  'allium cepa': 'Цибуля ріпчаста',
  'allium sativum': 'Часник',
  'allium porrum': 'Цибуля-порей',
  'daucus carota': 'Морква',
  'beta vulgaris': 'Буряк',
  'lactuca sativa': 'Салат',
  'pisum sativum': 'Горох',
  'phaseolus vulgaris': 'Квасоля',
  'zea mays': 'Кукурудза',
  'raphanus sativus': 'Редис',
  'apium graveolens': 'Селера',
  'petroselinum crispum': 'Петрушка',
  'spinacia oleracea': 'Шпинат',
};

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    });
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|tr|h1|h2|h3|h4|h5|h6)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function cleanSingleLine(text: string): string {
  return stripHtml(text).replace(/\s+/g, ' ').trim();
}

function categoryToEppoTypeParam(category?: EppoThreatCategory): string {
  if (category === 'diseases') return '3'; // Microorganisms (fungi, bacteria, viruses, oomycetes)
  if (category === 'pests') return '2'; // Animals (insects, mites, nematodes, molluscs)
  if (category === 'weeds') return '1'; // Plants
  return '0';
}

export function isValidEppoCode(code: string): boolean {
  return EPPO_CODE_REGEX.test(code.trim().toUpperCase());
}

export function isValidEppoPhotoPath(photoPath: string): boolean {
  return EPPO_PHOTO_PATH_REGEX.test(photoPath.trim());
}

async function fetchEppoText(pathWithQuery: string): Promise<{ ok: boolean; status: number; text: string }> {
  if (!pathWithQuery.startsWith('/')) {
    throw new Error('Некоректний шлях до ресурсу EPPO.');
  }
  const url = `${EPPO_BASE_URL}${pathWithQuery}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': EPPO_USER_AGENT,
      Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(EPPO_REQUEST_TIMEOUT_MS),
  });

  // Verify redirect stayed strictly on gd.eppo.int
  const finalHost = new URL(response.url).hostname.toLowerCase();
  if (finalHost !== 'gd.eppo.int') {
    throw new Error('Заборонене перенаправлення за межі gd.eppo.int.');
  }

  const text = await response.text();
  return { ok: response.ok, status: response.status, text };
}

async function queryEppoAjax(
  term: string,
  typeParam: string,
  matchMode: '1' | '3'
): Promise<RawAjaxItem[]> {
  const cleaned = term.trim().slice(0, 120);
  if (cleaned.length < 2) return [];
  const qs = new URLSearchParams({
    k: cleaned,
    s: '1',
    m: matchMode,
    t: typeParam,
    l: '',
  });
  try {
    const res = await fetchEppoText(`/ajax/search?${qs.toString()}`);
    if (!res.ok) return [];
    const parsed = JSON.parse(res.text);
    return Array.isArray(parsed) ? (parsed as RawAjaxItem[]) : [];
  } catch {
    return [];
  }
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’'`]/g, "'")
    .replace(/[()[\],.;:!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferLatinFromDictionary(
  query: string,
  category?: EppoThreatCategory
): string[] {
  const norm = normalizeQuery(query);
  if (!norm) return [];

  const matches: Array<{ score: number; latin: string[] }> = [];
  for (const entry of UK_TO_LATIN_HINTS) {
    for (const kw of entry.keywords) {
      const nkw = normalizeQuery(kw);
      if (norm === nkw) {
        matches.push({ score: 100 + (entry.category === category ? 10 : 0), latin: entry.latin });
      } else if (norm.includes(nkw) || (nkw.length >= 5 && nkw.includes(norm))) {
        matches.push({
          score: nkw.length + (entry.category === category ? 10 : 0),
          latin: entry.latin,
        });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  const out: string[] = [];
  for (const m of matches) {
    for (const l of m.latin) {
      if (!out.includes(l)) out.push(l);
    }
  }
  return out.slice(0, 5);
}

function hasLatinLetters(text: string): boolean {
  return /[a-zA-Z]{3,}/.test(text);
}

function hasCyrillicLetters(text: string): boolean {
  return /[а-яА-ЯіІїЇєЄґҐ]{2,}/.test(text);
}

function getOptionalGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function resolveLatinTermsWithGemini(
  nameUk: string,
  category?: EppoThreatCategory
): Promise<string[]> {
  const ai = getOptionalGeminiClient();
  if (!ai) return [];
  const catHint =
    category === 'diseases'
      ? 'plant disease / pathogen (fungus, oomycete, bacterium, virus)'
      : category === 'pests'
      ? 'agricultural pest (insect, mite, nematode, slug)'
      : category === 'weeds'
      ? 'agricultural weed plant'
      : 'agricultural pest, plant disease, or weed';

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Given the Ukrainian/Russian agricultural ${catHint} name: "${nameUk.slice(0, 120)}". Return ONLY up to 3 most likely scientific Latin binomial names (one per line, no numbering, no extra text) suitable for searching in the EPPO Global Database (gd.eppo.int).`,
            },
          ],
        },
      ],
    });
    const text = (response.text || '').trim();
    if (!text) return [];
    return text
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').replace(/[^a-zA-Z\s-]/g, '').trim())
      .filter((line) => line.length >= 4 && line.length <= 80)
      .slice(0, 3);
  } catch {
    return [];
  }
}

function mapRawAjaxToCandidates(items: RawAjaxItem[]): EppoSearchCandidate[] {
  const byCode = new Map<string, EppoSearchCandidate>();
  for (const item of items) {
    const code = typeof item.e === 'string' ? item.e.trim().toUpperCase() : '';
    const label = typeof item.f === 'string' ? cleanSingleLine(item.f) : '';
    if (!code || !isValidEppoCode(code) || !label) continue;

    const existing = byCode.get(code);
    const candidate: EppoSearchCandidate = {
      eppoCode: code,
      scientificName: item.sc ? label : existing?.scientificName || label,
      matchedLabel: label,
      taxonType: typeof item.t === 'string' ? item.t : existing?.taxonType || '',
      isPreferred: Boolean(item.p),
      eppoUrl: `${EPPO_BASE_URL}/taxon/${code}`,
    };

    if (!existing || (candidate.isPreferred && !existing.isPreferred)) {
      byCode.set(code, candidate);
    }
  }
  return Array.from(byCode.values());
}

function extractLatinSpeciesVariants(input: string): string[] {
  const results: string[] = [];
  const push = (term: string) => {
    const cleaned = term.replace(/\s+/g, ' ').trim();
    if (cleaned.length >= 2 && !results.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      results.push(cleaned);
    }
  };

  const withoutParens = input.replace(/\([^)]*\)/g, ' ');
  const parts = withoutParens
    .split(/[/,;|]+/)
    .map((p) =>
      p
        .replace(/\b(?:spp?|f\.\s*sp|var|subsp|syn)\.?\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((p) => p.length >= 2 && /[A-Za-z]{2,}/.test(p));

  for (const part of parts) {
    const words = part.split(' ').filter((w) => /^[A-Za-z][A-Za-z-]*$/.test(w) && w.length >= 2);
    if (words.length >= 2) {
      push(`${words[0]} ${words[1]}`);
    }
    push(part);
  }

  return results;
}

export async function resolveLatinCandidatesForQuery(params: {
  query?: string;
  latinName?: string;
  category?: EppoThreatCategory;
}): Promise<string[]> {
  const rawQuery = (params.query || '').trim().slice(0, 140);
  const rawLatin = (params.latinName || '').trim().slice(0, 140);
  const out: string[] = [];
  const push = (term: string) => {
    const cleaned = term.trim();
    if (cleaned.length >= 2 && !out.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      out.push(cleaned);
    }
  };

  if (rawLatin) {
    for (const variant of extractLatinSpeciesVariants(rawLatin)) {
      push(variant);
    }
  }

  if (rawQuery) {
    for (const latin of inferLatinFromDictionary(rawQuery, params.category)) {
      push(latin);
    }
    if (hasLatinLetters(rawQuery)) {
      for (const variant of extractLatinSpeciesVariants(rawQuery)) {
        push(variant);
      }
      const latinMatches = rawQuery.match(/[A-Za-z][A-Za-z\s-]{2,}/g) || [];
      for (const lm of latinMatches) {
        push(lm.trim());
      }
    }
  }

  if (out.length === 0 && rawQuery && hasCyrillicLetters(rawQuery)) {
    const aiLatin = await resolveLatinTermsWithGemini(rawQuery, params.category);
    for (const term of aiLatin) {
      push(term);
    }
  }

  return out.slice(0, 6);
}

export async function searchEppoTaxa(params: {
  query?: string;
  latinName?: string;
  category?: EppoThreatCategory;
  limit?: number;
}): Promise<{ queryUsed: string; candidates: EppoSearchCandidate[] }> {
  const rawQuery = (params.query || '').trim().slice(0, 140);
  const rawLatin = (params.latinName || '').trim().slice(0, 140);
  const limit = Math.max(1, Math.min(12, Number(params.limit) || 8));
  const preferredType = categoryToEppoTypeParam(params.category);

  // Build ordered list of search terms
  const searchTerms: string[] = [];
  const pushTerm = (term: string) => {
    const cleaned = term.trim();
    if (cleaned.length >= 2 && !searchTerms.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      searchTerms.push(cleaned);
    }
  };

  // 1. Direct EPPO code if user typed one (e.g. PHYTIN, LPTNDE)
  if (rawLatin && isValidEppoCode(rawLatin) && !rawLatin.includes(' ')) {
    pushTerm(rawLatin.toUpperCase());
  }
  if (rawQuery && isValidEppoCode(rawQuery) && !rawQuery.includes(' ')) {
    pushTerm(rawQuery.toUpperCase());
  }

  // 2. Explicit Latin name (split multi-species strings cleanly first)
  if (rawLatin) {
    for (const variant of extractLatinSpeciesVariants(rawLatin)) {
      pushTerm(variant);
    }
  }

  // 3. Dictionary hits from Ukrainian/Russian name
  if (rawQuery) {
    for (const latin of inferLatinFromDictionary(rawQuery, params.category)) {
      pushTerm(latin);
    }
    // If query itself contains Latin words, extract clean species variants first
    if (hasLatinLetters(rawQuery)) {
      for (const variant of extractLatinSpeciesVariants(rawQuery)) {
        pushTerm(variant);
      }
      const latinMatches = rawQuery.match(/[A-Za-z][A-Za-z\s-]{2,}/g) || [];
      for (const lm of latinMatches) {
        pushTerm(lm.trim());
      }
    }
    // Also try raw query directly (handles English or Russian common names in EPPO)
    if (!rawQuery.includes('/')) {
      pushTerm(rawQuery);
    }
    const strippedParens = rawQuery.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (strippedParens && strippedParens !== rawQuery && !strippedParens.includes('/')) {
      pushTerm(strippedParens);
    }
  }

  const collected: RawAjaxItem[] = [];
  let queryUsed = searchTerms[0] || rawLatin || rawQuery;

  const tryTerm = async (term: string) => {
    // First try starting-with in target category
    let items = await queryEppoAjax(term, preferredType, '1');
    if (items.length === 0) {
      // Then containing-word in target category
      items = await queryEppoAjax(term, preferredType, '3');
    }
    if (items.length === 0 && preferredType !== '0') {
      // Fallback across all taxon types (e.g. viruses/oomycetes/nematodes may be under another bucket)
      items = await queryEppoAjax(term, '0', '1');
      if (items.length === 0) {
        items = await queryEppoAjax(term, '0', '3');
      }
    }
    if (items.length > 0 && collected.length === 0) {
      queryUsed = term;
    }
    collected.push(...items);
  };

  for (const term of searchTerms.slice(0, 5)) {
    await tryTerm(term);
    if (mapRawAjaxToCandidates(collected).length >= 5) break;
  }

  // Optional Gemini fallback if Cyrillic name wasn't in our dictionary and EPPO returned nothing
  if (collected.length === 0 && rawQuery && hasCyrillicLetters(rawQuery)) {
    const aiLatinTerms = await resolveLatinTermsWithGemini(rawQuery, params.category);
    for (const aiTerm of aiLatinTerms) {
      await tryTerm(aiTerm);
      if (collected.length > 0) break;
    }
  }

  // Last fallback: if multi-word Latin name had no hits, try genus alone
  if (collected.length === 0 && rawLatin) {
    const genus = rawLatin.trim().split(/\s+/)[0];
    if (genus && genus.length >= 4) {
      await tryTerm(genus);
    }
  }

  const candidates = mapRawAjaxToCandidates(collected)
    .sort((a, b) => {
      // Prefer exact prefix match on preferred scientific name
      const qLower = queryUsed.toLowerCase();
      const aExact = a.scientificName.toLowerCase() === qLower ? 2 : a.scientificName.toLowerCase().startsWith(qLower) ? 1 : 0;
      const bExact = b.scientificName.toLowerCase() === qLower ? 2 : b.scientificName.toLowerCase().startsWith(qLower) ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
      return a.scientificName.localeCompare(b.scientificName);
    })
    .slice(0, limit);

  return { queryUsed, candidates };
}

interface ParsedOverview {
  scientificName: string;
  authority: string;
  commonNameEn: string;
  taxonomy: Array<{ rank: string; name: string }>;
  hasDatasheet: boolean;
  overviewPhotoPath?: string;
}

function parseEppoOverviewHtml(html: string, fallbackCode: string): ParsedOverview {
  let scientificName = '';
  let authority = '';

  // 1. Primary source: "Preferred name:</strong> ... </li>"
  const prefMatch = html.match(/Preferred\s+name:\s*<\/strong>([\s\S]{1,200}?)<\/li>/i);
  if (prefMatch) {
    scientificName = cleanSingleLine(prefMatch[1]);
  }

  // 2. Secondary source: <h2><span><i>Scientific name</i></span><small>(CODE)</small></h2>
  if (!scientificName) {
    const h2Match = html.match(/<h2[^>]*>([\s\S]{1,300}?)<\/h2>/i);
    if (h2Match) {
      const italicMatch = h2Match[1].match(/<(?:i|em)[^>]*>([\s\S]*?)<\/(?:i|em)>/i);
      scientificName = cleanSingleLine(italicMatch ? italicMatch[1] : h2Match[1])
        .replace(/\([A-Z0-9]{4,8}\)\s*$/i, '')
        .trim();
    }
  }

  // 3. Fallback from <title>Name (CODE)[Overview]| EPPO Global Database</title>
  if (!scientificName) {
    const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleTagMatch) {
      scientificName = cleanSingleLine(titleTagMatch[1])
        .replace(/\([A-Z0-9]{4,8}\)[\s\S]*$/i, '')
        .replace(/\|\s*EPPO[\s\S]*$/i, '')
        .trim();
    }
  }

  const authMatch = html.match(/Authority:\s*<\/strong>([\s\S]{1,160}?)<\/li>/i);
  if (authMatch) {
    authority = cleanSingleLine(authMatch[1]);
  }

  // Extract English common name from #tbcommon table
  let commonNameEn = '';
  const tbCommonMatch = html.match(/<table[^>]*id=["']tbcommon["'][^>]*>([\s\S]*?)<\/table>/i);
  if (tbCommonMatch) {
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRegex.exec(tbCommonMatch[1])) !== null) {
      const cells = Array.from(rowMatch[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
        cleanSingleLine(m[1])
      );
      if (cells.length >= 2 && /^english$/i.test(cells[1])) {
        commonNameEn = cells[0];
        break;
      }
      if (cells.length >= 2 && /^english$/i.test(cells[0])) {
        commonNameEn = cells[1];
        break;
      }
    }
  }

  // Extract taxonomy hierarchy from the dedicated Taxonomy card (avoid nav/footer links)
  const taxonomy: Array<{ rank: string; name: string }> = [];
  const taxSection = html.match(
    /<div[^>]*class=["'][^"']*process-meta[^"']*["'][^>]*>\s*<span>\s*Taxonomy\s*<\/span>\s*<\/div>([\s\S]{0,4000}?)(?:<div[^>]*class=["'][^"']*process-meta|$)/i
  );
  if (taxSection) {
    const liMatches = taxSection[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi);
    for (const m of liMatches) {
      const line = cleanSingleLine(m[1]);
      if (
        !line ||
        line.length > 100 ||
        /contact\s+eppo|user\s+guide|taxonomy\s+explorer|home|about|menu/i.test(line)
      ) {
        continue;
      }
      const parts = line.split(/[:–-]/);
      if (parts.length >= 2) {
        taxonomy.push({ rank: parts[0].trim(), name: parts.slice(1).join(' ').trim() });
      } else {
        taxonomy.push({ rank: '', name: line });
      }
      if (taxonomy.length >= 8) break;
    }
  }

  const hasDatasheet = new RegExp(`/taxon/${fallbackCode}/datasheet`, 'i').test(html);

  // Check if there's an overview thumbnail image
  let overviewPhotoPath: string | undefined;
  const imgMatch = html.match(/\/media\/data\/taxon\/[A-Z0-9]\/[A-Z0-9]{4,8}\/pics\/(?:1024x0|220x130)\/\d+\.(?:jpg|jpeg|png)/i);
  if (imgMatch && isValidEppoPhotoPath(imgMatch[0])) {
    overviewPhotoPath = imgMatch[0];
  }

  return {
    scientificName: scientificName || fallbackCode,
    authority,
    commonNameEn,
    taxonomy,
    hasDatasheet,
    overviewPhotoPath,
  };
}

function parseEppoPhotosHtml(html: string): EppoPhotoItem[] {
  const photos: EppoPhotoItem[] = [];
  const seen = new Set<string>();

  const elementRegex = /<div[^>]*class=["'][^"']*\belement\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
  let match: RegExpExecArray | null;
  while ((match = elementRegex.exec(html)) !== null) {
    const block = match[1];
    const fullMatch = block.match(
      /href=["'](\/media\/data\/taxon\/[A-Z0-9]\/[A-Z0-9]{4,8}\/pics\/1024x0\/\d+\.(?:jpg|jpeg|png))["']/i
    );
    const thumbMatch = block.match(
      /src=["'](\/media\/data\/taxon\/[A-Z0-9]\/[A-Z0-9]{4,8}\/pics\/220x130\/\d+\.(?:jpg|jpeg|png))["']/i
    );
    const fullPath = fullMatch?.[1] || '';
    const thumbPath = thumbMatch?.[1] || fullPath.replace('/pics/1024x0/', '/pics/220x130/');
    if (!fullPath || !isValidEppoPhotoPath(fullPath) || seen.has(fullPath)) continue;
    seen.add(fullPath);

    const pMatch = block.match(/<div[^>]*class=["'][^"']*pcap[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
    const courtesyMatch = block.match(/Courtesy:<\/strong>([\s\S]*?)<\/small>/i);

    const caption = pMatch ? cleanSingleLine(pMatch[1]).slice(0, 200) : '';
    const courtesy = courtesyMatch ? cleanSingleLine(courtesyMatch[1]).slice(0, 120) : '';

    photos.push({
      fullPath,
      thumbPath: isValidEppoPhotoPath(thumbPath) ? thumbPath : fullPath,
      caption,
      courtesy,
    });
    if (photos.length >= 9) break;
  }

  // Fallback generic scan for 1024x0 paths if portfolio HTML structure differs
  if (photos.length === 0) {
    const allFull = html.matchAll(
      /(\/media\/data\/taxon\/[A-Z0-9]\/[A-Z0-9]{4,8}\/pics\/1024x0\/\d+\.(?:jpg|jpeg|png))/gi
    );
    for (const m of allFull) {
      const fullPath = m[1];
      if (!isValidEppoPhotoPath(fullPath) || seen.has(fullPath)) continue;
      seen.add(fullPath);
      const thumbPath = fullPath.replace('/pics/1024x0/', '/pics/220x130/');
      photos.push({
        fullPath,
        thumbPath: isValidEppoPhotoPath(thumbPath) ? thumbPath : fullPath,
        caption: '',
        courtesy: 'EPPO Global Database',
      });
      if (photos.length >= 6) break;
    }
  }

  return photos;
}

interface ParsedDatasheet {
  symptoms: string;
  morphology: string;
  biology: string;
  detection: string;
  economicImpact: string;
  control: string;
}

function extractDatasheetSection(html: string, headings: string[]): string {
  for (const heading of headings) {
    const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      `<h[2-5][^>]*>\\s*(?:<[^>]+>\\s*)*${escaped}[\\s\\S]{0,140}?<\\/h[2-5]>([\\s\\S]{10,4800}?)(?=<h[2-5][^>]*>|<\\/section>|$)`,
      'i'
    );
    const match = html.match(regex);
    if (match) {
      const text = stripHtml(match[1])
        .replace(/\n+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text.length >= 20) {
        return text.slice(0, 1600);
      }
    }
  }
  return '';
}

function parseEppoDatasheetHtml(html: string): ParsedDatasheet | null {
  if (!html || html.length < 500 || /no\s+datasheet\s+available/i.test(html)) {
    return null;
  }
  const symptoms = extractDatasheetSection(html, ['Symptoms', 'Damage', 'Symptoms and damage']);
  const morphology = extractDatasheetSection(html, ['Morphology', 'Description']);
  const biology = extractDatasheetSection(html, ['Biology', 'Life cycle']);
  const detection = extractDatasheetSection(html, [
    'Detection and inspection methods',
    'Detection and identification',
    'Identification',
  ]);
  const economicImpact = extractDatasheetSection(html, ['Economic Impact', 'Impact']);
  const control = extractDatasheetSection(html, ['Control', 'Management']);

  if (!symptoms && !morphology && !biology && !detection && !economicImpact) {
    return null;
  }
  return { symptoms, morphology, biology, detection, economicImpact, control };
}

function parseEppoHostsHtml(html: string): string[] {
  const hosts: string[] = [];
  const seen = new Set<string>();
  const tableMatch = html.match(/<table[^>]*id=["']dttable["'][^>]*>([\s\S]*?)<\/table>/i);
  const scope = tableMatch ? tableMatch[1] : html;
  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let m: RegExpExecArray | null;
  while ((m = rowRegex.exec(scope)) !== null) {
    const firstTd = m[1].match(/<td[^>]*>([\s\S]*?)<\/td>/i);
    if (!firstTd) continue;
    const hostName = cleanSingleLine(firstTd[1]);
    if (!hostName || hostName.length < 3 || hostName.length > 80) continue;
    const key = hostName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    hosts.push(hostName);
    if (hosts.length >= 25) break;
  }
  return hosts;
}

function inferSubTypeFromTaxonomy(
  taxonomy: Array<{ rank: string; name: string }>,
  category?: EppoThreatCategory
): { uk: string; en: string } {
  const joined = taxonomy.map((t) => t.name.toLowerCase()).join(' ');
  if (joined.includes('oomycota') || joined.includes('chromista') || joined.includes('peronospor')) {
    return { uk: 'Ооміцети (несправжні гриби)', en: 'Oomycetes' };
  }
  if (joined.includes('bacteria') || joined.includes('proteobacteria') || joined.includes('actinobacteria')) {
    return { uk: 'Бактеріоз', en: 'Bacterial disease' };
  }
  if (joined.includes('virus') || joined.includes('viridae') || joined.includes('viroid')) {
    return { uk: 'Вірусне захворювання', en: 'Viral disease' };
  }
  if (joined.includes('fungi') || joined.includes('ascomycota') || joined.includes('basidiomycota')) {
    return { uk: 'Грибкова хвороба', en: 'Fungal disease' };
  }
  if (joined.includes('lepidoptera')) {
    return { uk: 'Лускокрилі (гусениці / молі / совки)', en: 'Lepidoptera (moths / caterpillars)' };
  }
  if (joined.includes('coleoptera')) {
    return { uk: 'Жорсткокрилі (жуки / личинки)', en: 'Coleoptera (beetles / larvae)' };
  }
  if (joined.includes('hemiptera') || joined.includes('homoptera')) {
    return { uk: 'Сисні шкідники (попелиці / білокрилки / клопи)', en: 'Hemiptera (sucking pests)' };
  }
  if (joined.includes('thysanoptera')) {
    return { uk: 'Трипси', en: 'Thrips (Thysanoptera)' };
  }
  if (joined.includes('diptera')) {
    return { uk: 'Двокрилі (мухи / мінери)', en: 'Diptera (flies / leafminers)' };
  }
  if (joined.includes('arachnida') || joined.includes('acari') || joined.includes('trombidiformes')) {
    return { uk: 'Кліщі', en: 'Mites (Acari)' };
  }
  if (joined.includes('nematoda')) {
    return { uk: 'Нематоди', en: 'Nematodes' };
  }
  if (joined.includes('mollusca') || joined.includes('gastropoda')) {
    return { uk: 'Молюски (слимаки)', en: 'Molluscs (slugs)' };
  }
  if (joined.includes('plantae') || joined.includes('magnoliophyta') || category === 'weeds') {
    return { uk: 'Бур’ян (EPPO)', en: 'Weed plant' };
  }
  if (category === 'pests') return { uk: 'Шкідник (EPPO)', en: 'Agricultural pest' };
  return { uk: 'Хвороба рослин (EPPO)', en: 'Plant disease' };
}

function splitIntoSentences(text: string, maxItems: number): string[] {
  if (!text) return [];
  const raw = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18 && s.length <= 360);
  return raw.slice(0, maxItems);
}

function formatVegetableHostsUk(hosts: string[]): string[] {
  const mapped: string[] = [];
  for (const h of hosts) {
    const key = h.toLowerCase();
    const uk = HOST_UK_NAMES[key];
    if (uk && !mapped.includes(uk)) {
      mapped.push(uk);
    }
  }
  if (mapped.length > 0) return mapped.slice(0, 8);
  return hosts.slice(0, 6);
}

async function synthesizeUkrainianWithGemini(params: {
  scientificName: string;
  commonNameEn?: string;
  preferredNameUk?: string;
  eppoCode: string;
  taxonomySummary: string;
  hosts: string[];
  datasheet: ParsedDatasheet | null;
  photoCaptions: string[];
  category?: EppoThreatCategory;
}): Promise<{
  descriptionUk: string;
  identificationUk: string[];
  differentialTipUk: string;
} | null> {
  const ai = getOptionalGeminiClient();
  if (!ai) return null;

  const sourceContext = [
    `Scientific name: ${params.scientificName} (EPPO code: ${params.eppoCode})`,
    params.commonNameEn ? `English common name: ${params.commonNameEn}` : '',
    params.preferredNameUk ? `Ukrainian name: ${params.preferredNameUk}` : '',
    params.taxonomySummary ? `Taxonomy: ${params.taxonomySummary}` : '',
    params.hosts.length > 0 ? `EPPO host plants: ${params.hosts.slice(0, 10).join(', ')}` : '',
    params.datasheet?.biology ? `EPPO Biology: ${params.datasheet.biology.slice(0, 900)}` : '',
    params.datasheet?.economicImpact ? `EPPO Impact: ${params.datasheet.economicImpact.slice(0, 500)}` : '',
    params.datasheet?.symptoms ? `EPPO Symptoms: ${params.datasheet.symptoms.slice(0, 900)}` : '',
    params.datasheet?.morphology ? `EPPO Morphology: ${params.datasheet.morphology.slice(0, 700)}` : '',
    params.datasheet?.detection ? `EPPO Detection: ${params.datasheet.detection.slice(0, 500)}` : '',
    params.photoCaptions.length > 0
      ? `EPPO Photo captions: ${params.photoCaptions.slice(0, 5).join(' | ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `You are an agronomist preparing a concise Ukrainian field reference card from EPPO Global Database data.
Using ONLY the EPPO facts below (and standard agronomic facts about this exact taxon), return a STRICT valid JSON object (no markdown fences) with keys:
- "descriptionUk": concise, informative Ukrainian agronomic description (2-4 sentences, max 600 chars) covering harmfulness, biology/conditions, and host plants.
- "identificationUk": array of 3-4 short Ukrainian bullet strings (max 220 chars each) describing key visual symptoms / morphology to identify in the field.
- "differentialTipUk": 1 short Ukrainian diagnostic tip (max 260 chars) on field inspection or distinguishing signs.

EPPO Data:
${sourceContext}`,
            },
          ],
        },
      ],
    });

    const raw = (response.text || '').trim();
    if (!raw) return null;
    const jsonText = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(jsonText) as {
      descriptionUk?: unknown;
      identificationUk?: unknown;
      differentialTipUk?: unknown;
    };

    const descriptionUk =
      typeof parsed.descriptionUk === 'string' ? parsed.descriptionUk.trim().slice(0, 2200) : '';
    const identificationUk = Array.isArray(parsed.identificationUk)
      ? parsed.identificationUk
          .filter((item): item is string => typeof item === 'string' && item.trim().length >= 5)
          .map((item) => item.trim().slice(0, 380))
          .slice(0, 6)
      : [];
    const differentialTipUk =
      typeof parsed.differentialTipUk === 'string'
        ? parsed.differentialTipUk.trim().slice(0, 750)
        : '';

    if (!descriptionUk || identificationUk.length === 0) return null;
    return { descriptionUk, identificationUk, differentialTipUk };
  } catch {
    return null;
  }
}

export async function fetchEppoPhotoAsDataUrl(photoPath: string): Promise<{
  dataUrl: string;
  byteLength: number;
  usedPath: string;
}> {
  const cleaned = photoPath.trim();
  if (!isValidEppoPhotoPath(cleaned)) {
    throw new Error('Некоректний шлях до фотографії EPPO.');
  }

  const downloadOne = async (pathToFetch: string) => {
    const url = `${EPPO_BASE_URL}${pathToFetch}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': EPPO_USER_AGENT,
        Accept: 'image/jpeg,image/png,image/webp,*/*;q=0.5',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(EPPO_PHOTO_TIMEOUT_MS),
    });

    const finalHost = new URL(response.url).hostname.toLowerCase();
    if (finalHost !== 'gd.eppo.int') {
      throw new Error('Заборонене перенаправлення фото за межі gd.eppo.int.');
    }
    if (!response.ok) {
      throw new Error(`EPPO повернув статус ${response.status} при завантаженні фото.`);
    }

    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (contentType !== 'image/jpeg' && contentType !== 'image/png' && contentType !== 'image/webp') {
      throw new Error('Отримано некоректний формат зображення з EPPO.');
    }

    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > EPPO_MAX_PHOTO_BYTES) {
      throw new Error('Розмір зображення EPPO перевищує допустимий ліміт.');
    }

    const base64 = Buffer.from(arrayBuf).toString('base64');
    return {
      dataUrl: `data:${contentType};base64,${base64}`,
      byteLength: arrayBuf.byteLength,
      usedPath: pathToFetch,
    };
  };

  try {
    const result = await downloadOne(cleaned);
    if (
      result.byteLength > EPPO_PREFER_THUMB_ABOVE_BYTES &&
      cleaned.includes('/pics/1024x0/')
    ) {
      const thumbPath = cleaned.replace('/pics/1024x0/', '/pics/220x130/');
      if (isValidEppoPhotoPath(thumbPath)) {
        try {
          return await downloadOne(thumbPath);
        } catch {
          return result;
        }
      }
    }
    return result;
  } catch (err) {
    if (cleaned.includes('/pics/1024x0/')) {
      const thumbPath = cleaned.replace('/pics/1024x0/', '/pics/220x130/');
      if (isValidEppoPhotoPath(thumbPath)) {
        return await downloadOne(thumbPath);
      }
    }
    throw err;
  }
}

export async function fetchEppoTaxonProfile(params: {
  eppoCode: string;
  preferredNameUk?: string;
  category?: EppoThreatCategory;
  maxPhotos?: number;
}): Promise<EppoTaxonProfile> {
  const code = params.eppoCode.trim().toUpperCase();
  if (!isValidEppoCode(code)) {
    throw new Error('Некоректний код EPPO.');
  }

  const maxPhotos = Math.max(0, Math.min(3, params.maxPhotos ?? 3));

  const [overviewRes, photosRes, datasheetRes, hostsRes] = await Promise.all([
    fetchEppoText(`/taxon/${code}`),
    fetchEppoText(`/taxon/${code}/photos`).catch(() => ({ ok: false, status: 404, text: '' })),
    fetchEppoText(`/taxon/${code}/datasheet`).catch(() => ({ ok: false, status: 404, text: '' })),
    fetchEppoText(`/taxon/${code}/hosts`).catch(() => ({ ok: false, status: 404, text: '' })),
  ]);

  if (!overviewRes.ok) {
    throw new Error(`Не вдалося отримати картку EPPO для коду ${code}.`);
  }

  const overview = parseEppoOverviewHtml(overviewRes.text, code);
  let photos = photosRes.ok ? parseEppoPhotosHtml(photosRes.text) : [];
  if (photos.length === 0 && overview.overviewPhotoPath) {
    const fullPath = overview.overviewPhotoPath.replace('/pics/220x130/', '/pics/1024x0/');
    const thumbPath = overview.overviewPhotoPath.replace('/pics/1024x0/', '/pics/220x130/');
    photos = [
      {
        fullPath: isValidEppoPhotoPath(fullPath) ? fullPath : overview.overviewPhotoPath,
        thumbPath: isValidEppoPhotoPath(thumbPath) ? thumbPath : overview.overviewPhotoPath,
        caption: overview.scientificName,
        courtesy: 'EPPO Global Database',
      },
    ];
  }

  const datasheet = datasheetRes.ok ? parseEppoDatasheetHtml(datasheetRes.text) : null;
  const hosts = hostsRes.ok ? parseEppoHostsHtml(hostsRes.text) : [];
  const taxonomySummary = overview.taxonomy
    .map((t) => (t.rank ? `${t.rank}: ${t.name}` : t.name))
    .slice(0, 5)
    .join(' › ');
  const subType = inferSubTypeFromTaxonomy(overview.taxonomy, params.category);

  // Build English description & identification signs from datasheet / overview
  const descEnParts: string[] = [];
  if (datasheet?.biology) {
    descEnParts.push(splitIntoSentences(datasheet.biology, 2).join(' '));
  }
  if (datasheet?.economicImpact) {
    descEnParts.push(splitIntoSentences(datasheet.economicImpact, 1).join(' '));
  }
  if (descEnParts.length === 0) {
    const hostListEn = hosts.length > 0 ? ` Main hosts: ${hosts.slice(0, 6).join(', ')}.` : '';
    descEnParts.push(
      `${overview.scientificName}${overview.commonNameEn ? ` (${overview.commonNameEn})` : ''} — EPPO Global Database entry (${code}).${taxonomySummary ? ` Taxonomy: ${taxonomySummary}.` : ''}${hostListEn}`
    );
  }
  const descriptionEn = descEnParts.join(' ').trim().slice(0, 2200);

  const identEnCandidates: string[] = [];
  if (datasheet?.symptoms) {
    identEnCandidates.push(...splitIntoSentences(datasheet.symptoms, 3));
  }
  if (datasheet?.morphology && identEnCandidates.length < 4) {
    identEnCandidates.push(...splitIntoSentences(datasheet.morphology, 2));
  }
  if (identEnCandidates.length === 0) {
    for (const p of photos.slice(0, 3)) {
      if (p.caption && p.caption.length >= 10) {
        identEnCandidates.push(p.caption);
      }
    }
  }
  if (identEnCandidates.length === 0) {
    identEnCandidates.push(
      `Inspect host plants (${hosts.slice(0, 4).join(', ') || 'susceptible crops'}) for characteristic symptoms of ${overview.scientificName} (EPPO ${code}).`
    );
  }
  const identificationEn = identEnCandidates.slice(0, 5);

  const differentialTipEn = (
    datasheet?.detection
      ? splitIntoSentences(datasheet.detection, 1)[0] || ''
      : `EPPO Global Database reference: https://gd.eppo.int/taxon/${code}`
  ).slice(0, 750);

  // Download up to maxPhotos binaries from gd.eppo.int in parallel while optionally synthesizing Ukrainian text
  const photoCaptions = photos.map((p) => p.caption).filter(Boolean);
  const [aiUk, downloadedPhotos] = await Promise.all([
    synthesizeUkrainianWithGemini({
      scientificName: overview.scientificName,
      commonNameEn: overview.commonNameEn,
      preferredNameUk: params.preferredNameUk,
      eppoCode: code,
      taxonomySummary,
      hosts,
      datasheet,
      photoCaptions,
      category: params.category,
    }),
    Promise.all(
      photos.slice(0, maxPhotos).map(async (photo) => {
        try {
          const fetched = await fetchEppoPhotoAsDataUrl(photo.fullPath);
          return { ...photo, dataUrl: fetched.dataUrl };
        } catch {
          return photo;
        }
      })
    ),
  ]);

  const mergedPhotos: EppoPhotoItem[] = [
    ...downloadedPhotos,
    ...photos.slice(maxPhotos),
  ];

  // Deterministic Ukrainian fallback when Gemini is not configured or unavailable
  const ukHosts = formatVegetableHostsUk(hosts);
  const fallbackDescUkParts = [
    `${params.preferredNameUk ? `${params.preferredNameUk} (` : ''}${overview.scientificName}${params.preferredNameUk ? ')' : ''}${overview.commonNameEn ? ` — ${overview.commonNameEn}` : ''} (код EPPO: ${code}).`,
    taxonomySummary ? `Систематика EPPO: ${taxonomySummary}.` : '',
    ukHosts.length > 0 ? `Основні рослини-живителі за EPPO: ${ukHosts.join(', ')}.` : '',
    datasheet?.symptoms ? `Симптоми (EPPO): ${splitIntoSentences(datasheet.symptoms, 2).join(' ')}` : '',
  ].filter(Boolean);

  const descriptionUk = (aiUk?.descriptionUk || fallbackDescUkParts.join(' ')).slice(0, 2200);

  const fallbackIdentUk: string[] = [];
  if (datasheet?.symptoms) {
    fallbackIdentUk.push(...splitIntoSentences(datasheet.symptoms, 2));
  }
  if (datasheet?.morphology && fallbackIdentUk.length < 3) {
    fallbackIdentUk.push(...splitIntoSentences(datasheet.morphology, 1));
  }
  if (fallbackIdentUk.length === 0) {
    for (const p of photos.slice(0, 3)) {
      if (p.caption && p.caption.length >= 8) {
        fallbackIdentUk.push(`Фото EPPO: ${p.caption}`);
      }
    }
  }
  if (fallbackIdentUk.length === 0) {
    fallbackIdentUk.push(
      `Діагностика за довідником EPPO Global Database (${code}) — огляд уражених органів на рослинах-живителях (${ukHosts.slice(0, 4).join(', ') || 'овочеві культури'}).`
    );
  }

  const identificationUk =
    aiUk && aiUk.identificationUk.length > 0 ? aiUk.identificationUk : fallbackIdentUk.slice(0, 5);

  const differentialTipUk = (
    aiUk?.differentialTipUk ||
    `Джерело діагностики: EPPO Global Database (код ${code}, gd.eppo.int/taxon/${code}).`
  ).slice(0, 750);

  return {
    eppoCode: code,
    eppoUrl: `${EPPO_BASE_URL}/taxon/${code}`,
    scientificName: overview.scientificName,
    authority: overview.authority || undefined,
    commonNameEn: overview.commonNameEn || undefined,
    taxonomySummary: taxonomySummary || undefined,
    subTypeUk: subType.uk,
    subTypeEn: subType.en,
    descriptionUk,
    descriptionEn,
    identificationUk,
    identificationEn,
    differentialTipUk,
    differentialTipEn,
    hosts: hosts.slice(0, 12),
    hasDatasheet: overview.hasDatasheet || Boolean(datasheet),
    photos: mergedPhotos,
  };
}

export async function lookupEppoForThreat(params: {
  nameUk?: string;
  nameEn?: string;
  latinName?: string;
  category?: EppoThreatCategory;
  maxPhotos?: number;
}): Promise<EppoLookupResult> {
  const query = (params.nameUk || params.nameEn || '').trim();
  const latinName = (params.latinName || '').trim();

  if (!query && !latinName) {
    throw new Error('Вкажіть назву або латинську назву для пошуку в EPPO.');
  }

  const { queryUsed, candidates } = await searchEppoTaxa({
    query: query || latinName,
    latinName: latinName || undefined,
    category: params.category,
    limit: 8,
  });

  if (candidates.length === 0) {
    return { queryUsed, candidates: [], profile: null };
  }

  // Pick best candidate (try top candidate; if it has no photos and 2nd candidate is closely related, keep 1st unless 1st fails)
  const top = candidates[0];
  try {
    const profile = await fetchEppoTaxonProfile({
      eppoCode: top.eppoCode,
      preferredNameUk: params.nameUk?.trim() || undefined,
      category: params.category,
      maxPhotos: params.maxPhotos ?? 3,
    });
    return { queryUsed, candidates, profile };
  } catch {
    return { queryUsed, candidates, profile: null };
  }
}
