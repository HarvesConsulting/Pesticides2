import * as cheerio from 'cheerio/slim';
import {
  fetchSafeHtml,
  matchCatalogProduct,
  type MonitoringSiteInfo,
  MONITORING_SITES,
  normalizeForMatch,
  resolveSafeHttpUrl,
} from './priceScraper.ts';

export type ProductCategoryType = 'fungicide' | 'insecticide' | 'herbicide';

export interface ScrapedProductCandidate {
  candidateKey: string;
  productName: string;
  rawTitle: string;
  productType: ProductCategoryType;
  manufacturer: string;
  formulation: string;
  activeIngredient: string;
  resistanceCode?: string;
  applicationType: 'soil' | 'foliar';
  category?: 1 | 2 | 3;
  systemicType?:
    | 'системний'
    | 'контактний'
    | 'системно-контактний'
    | 'шлунковий'
    | 'гормональний'
    | 'грунтовий';
  preCare?: boolean;
  rateHome?: string;
  rateField?: string;
  suggestedCrops: string[];
  controls: Record<string, boolean>;
  description?: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  alreadyInCatalog: boolean;
  matchedCatalogName?: string;
  detailsLoaded: boolean;
}

const KNOWN_MANUFACTURERS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bsyngenta\b|сингента/i, label: 'SYNGENTA' },
  { pattern: /\bbayer\b|байєр|байер/i, label: 'BAYER' },
  { pattern: /\bbasf\b|басф/i, label: 'BASF' },
  { pattern: /\badama\b|адама|makhteshim[\s-]*agan|махтешим/i, label: 'ADAMA' },
  { pattern: /\bcorteva\b|кортева|dupont|du\s*pont|дюпон|\bdow\b/i, label: 'CORTEVA' },
  { pattern: /\bfmc\b|фмс/i, label: 'FMC' },
  { pattern: /summit[\s-]*agro|sammit[\s-]*agro|самміт[\s-]*агро|саммит[\s-]*агро/i, label: 'SAMMIT-AGRO' },
  { pattern: /\bupl\b|юпіел|ариста|arysta/i, label: 'UPL' },
  { pattern: /\bnufarm\b|нуфарм/i, label: 'NUFARM' },
  { pattern: /\balfahim|alfa\s*smart\s*agro|альфа\s*смарт\s*агро/i, label: 'ALFA SMART AGRO' },
  { pattern: /\bukravit\b|укравіт|укравит/i, label: 'UKRAVIT' },
  { pattern: /\bdefenda\b|дефенда/i, label: 'DEFENDA' },
  { pattern: /агрохімічні\s*технології|агрохимические\s*технологии|(?:^|\s)ахт(?=$|\s)/i, label: 'АХТ' },
  { pattern: /х[іiи]магромаркет[іи]нг|himagromarketing/i, label: 'ХІМАГРОМАРКЕТИНГ' },
  { pattern: /\bnertus\b|нертус/i, label: 'НЕРТУС' },
  { pattern: /\brangoli\b|рангол[іи]/i, label: 'RANGOLI' },
  { pattern: /кем[іи]лайн|kemilain|chemiline/i, label: 'КЕМІЛАЙН АГРО' },
  { pattern: /бту[\s-]*центр|btu[\s-]*center/i, label: 'БТУ-ЦЕНТР' },
  { pattern: /\bbelchim\b|белхім/i, label: 'BELCHIM' },
  { pattern: /\binnvigo\b|іннвіго/i, label: 'INNVIGO' },
  { pattern: /\bsbm\b|сбм/i, label: 'SBM' },
  { pattern: /\bterra\s*vita\b|терра\s*віта/i, label: 'TERRA VITA' },
  { pattern: /\bavgust\b|август/i, label: 'АВГУСТ' },
  { pattern: /\bbest\b|бест\s*агро/i, label: 'BEST' },
  { pattern: /\bagrosfera\b|агросфера/i, label: 'АГРОСФЕРА' },
  { pattern: /sumi\s*agro|сумі\s*агро/i, label: 'SUMI AGRO' },
];

const CROP_MATCHERS: Array<{ crop: string; patterns: RegExp[] }> = [
  { crop: 'Томат', patterns: [/томат/i, /помідор/i, /помидор/i] },
  { crop: 'Перець', patterns: [/перец/i, /перц/i] },
  { crop: 'Капуста', patterns: [/капуст/i] },
  { crop: 'Цибуля', patterns: [/цибул/i, /лук(?!ович)/i] },
  { crop: 'Морква', patterns: [/моркв/i, /морков/i] },
  { crop: 'Гарбузові', patterns: [/огір/i, /огур/i, /гарбуз/i, /тыкв/i, /кабач/i, /баштан/i] },
  { crop: 'Баклажан', patterns: [/баклажан/i] },
  { crop: 'Буряк', patterns: [/буряк/i, /свекл/i] },
  { crop: 'Селера', patterns: [/селер/i, /сельдер/i] },
  { crop: 'Порей', patterns: [/поре/i] },
  { crop: 'Дайкон', patterns: [/дайкон/i, /редьк/i, /редис/i] },
  { crop: 'Часник', patterns: [/часник/i, /чеснок/i] },
  { crop: 'Кавун', patterns: [/кавун/i, /арбуз/i] },
  { crop: 'Диня', patterns: [/дин[яію]/i, /дын/i] },
  { crop: 'Картопля', patterns: [/картоп/i, /картоф/i] },
  { crop: 'Салат Айсберг', patterns: [/салат/i, /айсберг/i] },
  { crop: 'Кукурудза', patterns: [/кукуруз/i, /кукурудз/i] },
];

const CORE_VEGETABLE_CROPS = ['Томат', 'Перець', 'Капуста', 'Цибуля', 'Гарбузові', 'Картопля'];

function detectCropsFromText(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const m of CROP_MATCHERS) {
    if (m.patterns.some((re) => re.test(text))) {
      found.push(m.crop);
    }
  }
  if (found.length === 0 && /овочев|овощн|закрит\w*\s+ґрунт|теплиц/i.test(text)) {
    return [...CORE_VEGETABLE_CROPS];
  }
  return found;
}

function detectManufacturer(text: string, fallbackDomain?: string): string {
  for (const m of KNOWN_MANUFACTURERS) {
    if (m.pattern.test(text)) return m.label;
  }
  if (fallbackDomain?.includes('syngenta')) return 'SYNGENTA';
  return '';
}

function detectFormulation(text: string): string {
  const norm = text.replace(/\s+/g, ' ');
  const rules: Array<[RegExp, string]> = [
    [/концентрат\s+суспензії|концентрат\s+суспензии|(?:^|[\s,(/])(?:sc|кс|к\.?\s*с\.?)(?=$|[\s.,)/])/i, 'КС'],
    [/концентрат\s+емульсії|концентрат\s+эмульсии|(?:^|[\s,(/])(?:ec|ке|к\.?\s*е\.?)(?=$|[\s.,)/])/i, 'КЕ'],
    [/вододисперсн\w+\s+гранул|водорозчинн\w+\s+гранул|водно-диспергируемые\s+гранулы|(?:^|[\s,(/])(?:wg|wdg|вг|вдг|в\.?\s*г\.?|в\.?\s*д\.?\s*г\.?)(?=$|[\s.,)/])/i, 'ВГ'],
    [/змочуван\w+\s+порошок|смачивающийся\s+порошок|(?:^|[\s,(/])(?:wp|зп|сп|з\.?\s*п\.?)(?=$|[\s.,)/])/i, 'ЗП'],
    [/водорозчинн\w+\s+порошок|водорастворимый\s+порошок|(?:^|[\s,(/])(?:sp|вп|в\.?\s*п\.?)(?=$|[\s.,)/])/i, 'ВП'],
    [/розчинн\w+\s+концентрат|растворимый\s+концентрат|(?:^|[\s,(/])(?:sl|рк|р\.?\s*к\.?)(?=$|[\s.,)/])/i, 'РК'],
    [/водорозчинн\w+\s+концентрат|(?:^|[\s,(/])(?:wsc|врк)(?=$|[\s.,)/])/i, 'ВРК'],
    [/мікрокапсульован|микрокапсулирован|(?:^|[\s,(/])(?:cs|zc|мкс)(?=$|[\s.,)/])/i, 'МКС'],
    [/маслян\w+\s+дисперс|(?:^|[\s,(/])(?:od|мд|од)(?=$|[\s.,)/])/i, 'МД'],
    [/суспо[\s-]*емульс|(?:^|[\s,(/])(?:se|се)(?=$|[\s.,)/])/i, 'СЕ'],
    [/емульсі\w+.*воді|(?:^|[\s,(/])(?:ew|ев)(?=$|[\s.,)/])/i, 'ЕВ'],
    [/дисперсійн\w+\s+концентрат|(?:^|[\s,(/])(?:dc|дк)(?=$|[\s.,)/])/i, 'ДК'],
    [/текуч\w+\s+концентрат|(?:^|[\s,(/])(?:fs|тк)(?=$|[\s.,)/])/i, 'ТК'],
    [/гранул\w*|(?:^|[\s,(/])(?:gr)(?=$|[\s.,)/])/i, 'Г'],
  ];

  for (const [re, code] of rules) {
    if (re.test(norm)) return code;
  }
  return '';
}

function detectProductType(
  text: string,
  urlHint?: string,
  defaultType: ProductCategoryType = 'fungicide'
): ProductCategoryType {
  const combined = `${text} ${urlHint || ''}`.toLowerCase();
  if (/інсектицид|инсектицид|акарицид|insectic|insektic|інсекто-?акарицид|проти\s+шкідник/i.test(combined)) {
    return 'insecticide';
  }
  if (/гербіцид|гербицид|herbic|gerbic|десикант/i.test(combined)) {
    return 'herbicide';
  }
  if (/фунгіцид|фунгицид|fungic|протруйник|протравител/i.test(combined)) {
    return 'fungicide';
  }
  return defaultType;
}

function isLikelyNonPesticide(title: string, url?: string): boolean {
  const combined = `${title} ${url || ''}`.toLowerCase();
  const hasExplicitPesticideHint =
    /фунгіцид|фунгицид|інсектицид|инсектицид|гербіцид|гербицид|акарицид|протруйник|протравитель|ротентицид|молюскоцид|десикант|прилипач|ад'ювант|біопрепарат|sredstva-zashchity-rasteniy|\/fungicid|\/insekticid|\/gerbicid|\/fungi\/|\/insect\/|\/herbicidu\//i.test(
      combined
    );
  const hasSeedOrNonPesticideTerm =
    /насіння|семена|\/semena|\/nasinnya|\bf1\b|саджанц|саженц|розсад|рассад|касет[аи]\s+для|субстрат|торф|агроволокн|плівка|сітка|добрив|удобрен|селітр|карбамід|нітроамофос|мікродобрив|гумат|стимулятор\s+рост|обприскувач|опрыскивател|крапельн\w*\s+стрічк|шланг|фітинг/i.test(
      combined
    );
  if (hasSeedOrNonPesticideTerm && !/фунгіцид|фунгицид|інсектицид|инсектицид|гербіцид|гербицид|протруйник|акарицид/i.test(title)) {
    return true;
  }
  if (/насіння|семена|\/semena|\/nasinnya/i.test(combined) && !hasExplicitPesticideHint) {
    return true;
  }
  return false;
}

function detectControls(
  productType: ProductCategoryType,
  text: string
): Record<string, boolean> {
  const lower = text.toLowerCase();
  if (productType === 'fungicide') {
    const phytophthora = /фітофтор|фитофтор|пероноспор|мілдью|милдью|альтернарі|альтернари|борошнист|мучнист|антракноз|септорі|церкоспор|плямист/i.test(
      lower
    );
    const rots = /гнил|склеротин|сір\w+\s+гнил|серая\s+гнил|ботрит|альтернарі|біл\w+\s+гнил|плодов\w+\s+гнил/i.test(
      lower
    );
    const bacteriosis = /бактеріоз|бактериоз|бактеріальн|бактериальн|мідь|медь|хлорокис|гідроксид\s+міді/i.test(
      lower
    );
    const rootRots = /коренев\w*\s+гнил|корнев\w*\s+гнил|пітіум|питиум|фузаріоз|ризоктоні|чорн\w+\s+ніжк/i.test(
      lower
    );
    return {
      bacteriosis,
      phytophthora: phytophthora || (!rots && !bacteriosis && !rootRots),
      rots,
      rootRots,
    };
  }
  if (productType === 'insecticide') {
    const aphids = /попелиц|тл[яі]|сисн/i.test(lower);
    const thrips = /трипс/i.test(lower);
    const whiteflies = /білокрил|белокрыл/i.test(lower);
    const mites = /кліщ|клещ|акарицид/i.test(lower);
    const lepidoptera = /совк|міль|моль|плодожер|листовій|листоверт|лускокрил|гусен|білан|огнівк/i.test(
      lower
    );
    const coleoptera = /колорад|жук|блішк|блошк|довгоносик|дротяник|хрущ|підгризаюч/i.test(lower);
    const anyHit = aphids || thrips || whiteflies || mites || lepidoptera || coleoptera;
    return {
      aphids: anyHit ? aphids : true,
      thrips,
      whiteflies,
      mites,
      lepidoptera,
      coleoptera,
    };
  }
  return {};
}

function cleanProductTitle(rawTitle: string): string {
  let cleaned = rawTitle
    .replace(/\u00a0/g, ' ')
    .replace(/регламент\s+(?:использования|застосування).*$/i, '')
    .replace(/^(?:фунгіцид|фунгицид|інсектицид|инсектицид|гербіцид|гербицид|інсекто-?акарицид|акарицид|протруйник|протравитель)\s+/i, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+(?:від|от)\s+\d+(?:[.,]\d+)?\s*(?:л|кг|мл|г|l|kg|ml|g)(?=$|[\s.,/])/i, '')
    .replace(/\s*[-–—]\s*(?:фунгіцид|фунгицид|інсектицид|инсектицид|гербіцид|гербицид).*$/i, '')
    .replace(/\s+\d+(?:[.,]\d+)?\s*(?:л|кг|мл|г|l|kg|ml|g)(?=$|[\s.,/]).*$/i, '')
    .replace(/\s+(?:syngenta|сингента|bayer|байєр|байер|basf|басф|adama|адама|corteva|fmc|sammit-?agro|summit-?agro|upl|nufarm|ukravit|укравіт|defenda|nertus|нертус|rangoli|рангол[іи]|agrosfera|агросфера|alfa\s*smart\s*agro|х[іiи]магромаркет[іи]нг|агрохімічні\s+технології).*$/i, '')
    .replace(/(?:^|\s)(?:к\.?\s*с\.?|к\.?\s*е\.?|в\.?\s*г\.?|в\.?\s*д\.?\s*г\.?|з\.?\s*п\.?|в\.?\s*п\.?|р\.?\s*к\.?|в\.?\s*р\.?\s*к\.?|м\.?\s*к\.?\s*с\.?|кс|ке|вг|вдг|зп|вп|рк|врк|мкс|мд|се|sc|ec|wg|wdg|wp|sl|cs|od|fs)(?=$|[\s.,)/])/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[,.\-–—\s]+$/g, '')
    .trim();

  // Strip trailing concentration numbers if they look like leftover formulation numbers (e.g. "250", "400", "25")
  cleaned = cleaned.replace(/\s+\d{2,4}(?:\s+(?:sc|ec|wg|wp|sl|cs))?$/i, '').trim();

  return cleaned || rawTitle.trim().slice(0, 120);
}

function extractRatesFromText(text: string): { rateField?: string; rateHome?: string } {
  const norm = text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  let rateField: string | undefined;
  let rateHome: string | undefined;

  const fieldMatch = norm.match(
    /(\d+(?:[.,]\d+)?(?:\s*[-–—]\s*\d+(?:[.,]\d+)?)?\s*(?:л\/га|кг\/га|г\/га|мл\/га))/i
  );
  if (fieldMatch) {
    rateField = fieldMatch[1].replace(/\s+/g, ' ').trim();
  }

  const homeMatch = norm.match(
    /(\d+(?:[.,]\d+)?(?:\s*[-–—]\s*\d+(?:[.,]\d+)?)?\s*(?:мл|г)\s*(?:\/|на)\s*(?:5|8|10|1)\s*л)/i
  );
  if (homeMatch) {
    rateHome = homeMatch[1].replace(/\s+/g, ' ').trim();
  }

  return { rateField, rateHome };
}

function isLikelySentenceNotSubstance(val: string): boolean {
  const hasConcentration = /\d+(?:[.,]\d+)?\s*(?:г\s*\/\s*(?:л|кг)|%|л\/т)/i.test(val);
  if (hasConcentration) return false;
  return /утримується|проникає|забезпечує|потрапляючи|впливає|порушує|блокує|знищує|контролює|розкладається|поглинається|розподіляється|характеризується|рекомендується|надійно|ефективно|препарату\s+не/i.test(
    val
  );
}

function cleanActiveIngredientValue(raw: string): string {
  return raw
    .replace(/^(?:[:\-–—\s])+/, '')
    .replace(
      /(?:хімічна\s+група|клас\s+токсичності|препаративна\s+форма|форма\s+препарату|виробник|способ\w*\s+дії|спосіб\s+дії|призначення|механізм\s+дії|норма\s+витрат\w*|упаковка|тара|реєстраційн\w*\s+номер|реєстрант|сумісність|період\s+захист).*$/i,
      ''
    )
    .replace(/[;,\s]+$/g, '')
    .trim();
}

function extractActiveIngredientFromDom($: cheerio.CheerioAPI): string {
  // Always strip navigation, header, footer, menus BEFORE attribute extraction so menu items like "Дрібна розфасовка" never interfere
  const $clean = cheerio.load($.html());
  $clean('script, style, header, footer, nav, .menu, .pr-menu, #menu, .top_menu, .category_menu, .nav, .navbar').remove();

  const candidates: string[] = [];

  // 1. Explicit attribute rows across all 4 stores (including Agro-Trade .pr-module-attributes-item)
  $clean(
    'tr, .pr-module-attributes-item, .ty-product-feature, .characteristic, .characteristics__item, .char_item, .attribute, li'
  ).each((_, el) => {
    const txt = $clean(el).text().replace(/\s+/g, ' ').trim();
    if (!txt || txt.length > 260) return;
    // Require label at the START of the attribute node, and require dot for "д.р." so "Дрібна" never matches
    const m = txt.match(
      /^(?:вміст\s+діюч\w+\s+речовин\w*|діюч[аі]\s+речовин[аи]|действующ(?:ее|ие)\s+веществ[оа]|активн[аі]\s+речовин[аи]|активн\w+\s+інгредієнт\w*|склад\s+діючих\s+речовин|д\.\s*р\.?(?=$|[\s:;\-–—]))\s*[:\-–—]?\s*(.+)$/i
    );
    if (m && m[1]) {
      const cleaned = cleanActiveIngredientValue(m[1]);
      if (cleaned.length >= 3 && cleaned.length <= 200 && !isLikelySentenceNotSubstance(cleaned)) {
        candidates.push(cleaned);
      }
    }
  });

  // 2. <dt> / <dd> pairs
  $clean('dt').each((_, el) => {
    const label = $clean(el).text().replace(/\s+/g, ' ').trim();
    if (
      /^(?:вміст\s+діюч\w+\s+речовин\w*|діюч[аі]\s+речовин[аи]|действующ(?:ее|ие)\s+веществ[оа]|д\.\s*р\.?(?=$|[\s:;\-–—]))/i.test(
        label
      )
    ) {
      const ddVal = cleanActiveIngredientValue($clean(el).next('dd').text().replace(/\s+/g, ' ').trim());
      if (ddVal.length >= 3 && ddVal.length <= 200 && !isLikelySentenceNotSubstance(ddVal)) {
        candidates.push(ddVal);
      }
    }
  });

  if (candidates.length > 0) {
    return candidates[0].slice(0, 220);
  }

  // 3. Inline structured headings / descriptions (FermerCenter #tab1 & Agro-Trade paragraphs)
  const bodyText = (
    $clean('#tab1, #content, main, #content_description, .ty-product-block__description, #tab-description, .description, .product-description, .product_info, body')
      .map((_, el) => $clean(el).text())
      .get()
      .join(' ') || $clean('body').text()
  )
    .replace(/\s+/g, ' ')
    .trim();

  // Pattern A: "ДІЮЧА РЕЧОВИНА Цимоксаніл, 125 г/л, диметоморф, 180 г/л. ФОРМА ПРЕПАРАТУ..."
  const headingMatch = bodyText.match(
    /(?:ВМІСТ\s+ДІЮЧ\w+\s+РЕЧОВИН\w*|ДІЮЧ[АІ]\s+РЕЧОВИН[АИ]|ДЕЙСТВУЮЩ(?:ЕЕ|ИЕ)\s+ВЕЩЕСТВ[ОА]|СКЛАД\s+ДІЮЧИХ\s+РЕЧОВИН)\s*[:\-–—]?\s*([А-ЯІЇЄҐA-Z0-9][^.!?\n]{2,180}?)(?=\s*(?:ФОРМА\s+ПРЕПАРАТУ|ПРЕПАРАТИВНА\s+ФОРМА|ХІМІЧНА\s+ГРУПА|КЛАС\s+ТОКСИЧНОСТІ|ПРИЗНАЧЕННЯ|МЕХАНІЗМ|НОРМА|СПОСІБ|ПЕРЕВАГИ|ОСОБЛИВОСТІ|УПАКОВКА|ТАРА|ОПИС|СПЕКТР|ЗАСТОСУВАННЯ|\.\s|$))/i
  );
  if (headingMatch && headingMatch[1]) {
    const cleaned = cleanActiveIngredientValue(headingMatch[1]);
    if (cleaned.length >= 3 && !isLikelySentenceNotSubstance(cleaned)) {
      return cleaned.slice(0, 220);
    }
  }

  // Pattern B: "на основі <речовини>, 250 г/л" or "діюча речовина ... — <речовина>, 175 г/л"
  const inlineBasisMatch = bodyText.match(
    /(?:на\s+основі|діюча\s+речовина\s+(?:фунгіциду|інсектициду|гербіциду|препарату)[^—:\-–]{0,40}[—:\-–]|містить\s+(?:у\s+своєму\s+складі\s+)?діючу\s+речовину\s*[:\-–—]?)\s*([а-яіїєґa-z0-9][^.;!\n]{3,160})/i
  );
  if (inlineBasisMatch && inlineBasisMatch[1]) {
    const cleaned = cleanActiveIngredientValue(inlineBasisMatch[1]);
    if (cleaned.length >= 3 && !isLikelySentenceNotSubstance(cleaned)) {
      return cleaned.slice(0, 220);
    }
  }

  // Pattern C: "<речовина>, 250 г/л" or "<речовина> (500 г/кг)" near "містить" or "склад:"
  const containsConcMatch = bodyText.match(
    /(?:містить|склад\s*[:\-–—])\s*([а-яіїєґa-z0-9\s,\-+()]+\d+(?:[.,]\d+)?\s*(?:г\s*\/\s*(?:л|кг)|%))/i
  );
  if (containsConcMatch && containsConcMatch[1]) {
    const cleaned = cleanActiveIngredientValue(containsConcMatch[1]);
    if (cleaned.length >= 3 && cleaned.length <= 180 && !isLikelySentenceNotSubstance(cleaned)) {
      return cleaned.slice(0, 220);
    }
  }

  return '';
}

function extractProductJsonLd($: cheerio.CheerioAPI): { brand?: string; manufacturer?: string; description?: string } {
  let brand = '';
  let manufacturer = '';
  let description = '';

  const inspectObj = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      obj.forEach(inspectObj);
      return;
    }
    const rec = obj as Record<string, unknown>;
    const typeVal = String(rec['@type'] || '').toLowerCase();
    if (typeVal.includes('product')) {
      if (typeof rec.manufacturer === 'string' && rec.manufacturer.trim()) {
        manufacturer = rec.manufacturer.trim();
      } else if (
        rec.manufacturer &&
        typeof rec.manufacturer === 'object' &&
        typeof (rec.manufacturer as Record<string, unknown>).name === 'string'
      ) {
        manufacturer = String((rec.manufacturer as Record<string, unknown>).name).trim();
      }
      if (typeof rec.brand === 'string' && rec.brand.trim()) {
        brand = rec.brand.trim();
      } else if (
        rec.brand &&
        typeof rec.brand === 'object' &&
        typeof (rec.brand as Record<string, unknown>).name === 'string'
      ) {
        brand = String((rec.brand as Record<string, unknown>).name).trim();
      }
      if (typeof rec.description === 'string' && rec.description.trim()) {
        description = rec.description.trim();
      }
    }
    if (rec['@graph']) inspectObj(rec['@graph']);
  };

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text());
      inspectObj(parsed);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  return { brand: brand || undefined, manufacturer: manufacturer || undefined, description: description || undefined };
}

function extractManufacturerFromDom(
  $: cheerio.CheerioAPI,
  titleText: string,
  bodyFallbackText: string,
  jsonLdMeta?: { brand?: string; manufacturer?: string }
): string {
  // 1. JSON-LD manufacturer / brand (Agro-Trade provides exact schema.org Product.brand/manufacturer)
  const ldRaw = jsonLdMeta?.manufacturer || jsonLdMeta?.brand || '';
  if (ldRaw) {
    const normalizedLd = detectManufacturer(ldRaw) || ldRaw.trim();
    if (normalizedLd && !/агротрейд|agriks|фермер\s*центр/i.test(normalizedLd)) {
      return normalizedLd.slice(0, 80);
    }
  }

  // 2. Explicit manufacturer DOM node (FermerCenter .product_brand, Agriks .ty-product-feature, Agro-Trade .pr-module-attributes-item)
  let explicitFound = '';
  $(
    '.product_brand, .pr-module-attributes-item, .ty-product-feature, .characteristic, .characteristics__item, tr, li'
  ).each((_, el) => {
    if (explicitFound) return;
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (!txt || txt.length > 160) return;
    if (/країна\s+виробник|страна\s+производитель/i.test(txt)) return;
    const m = txt.match(/^(?:виробник|производитель|бренд|торгова\s+марка)\s*[:\-–—]?\s*(.+)$/i);
    if (m && m[1]) {
      const val = m[1]
        .replace(/^(?:[:\-–—\s])+/, '')
        .replace(/(?:країна|страна|препаративна|діюча|купити).*$/i, '')
        .trim();
      if (val && val.length >= 2 && val.length <= 60) {
        explicitFound = detectManufacturer(val) || val;
      }
    }
  });
  if (explicitFound) return explicitFound;

  // 3. Brand explicitly mentioned in product title / H1
  const fromTitle = detectManufacturer(titleText);
  if (fromTitle) return fromTitle;

  // 4. Inline "Виробник — Хімагромаркетинг" in product description paragraphs
  const inlineMfrMatch = bodyFallbackText.match(
    /(?:^|[.\n!;])\s*(?:виробник|производитель|бренд)\s*[:\-–—]\s*([А-ЯІЇЄҐA-Z0-9][А-ЯІЇЄҐа-яіїєґA-Za-z0-9\s\-&"«»]{1,50})/i
  );
  if (inlineMfrMatch && inlineMfrMatch[1]) {
    const val = inlineMfrMatch[1].trim();
    return detectManufacturer(val) || val;
  }

  // 5. Fallback scan across cleaned product body
  return detectManufacturer(bodyFallbackText);
}

export async function enrichProductDetailFromUrl(
  rawUrl: string,
  catalogProductNames: string[] = [],
  baseCandidate?: Partial<ScrapedProductCandidate>
): Promise<ScrapedProductCandidate> {
  const { html, finalUrl } = await fetchSafeHtml(rawUrl);
  const $ = cheerio.load(html);

  const jsonLdMeta = extractProductJsonLd($);
  const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim();
  const titleTag = $('title').first().text().replace(/\s+/g, ' ').trim();
  const metaDesc = $('meta[name="description"]').attr('content')?.trim() || '';
  const rawTitle = baseCandidate?.rawTitle || h1 || titleTag || finalUrl;

  const $cleanBody = cheerio.load(html);
  $cleanBody('script, style, header, footer, nav, .menu, .pr-menu, #menu, .top_menu, .category_menu').remove();

  const fullText = [
    h1,
    metaDesc,
    jsonLdMeta.description || '',
    $cleanBody(
      '.ty-product-feature, .ut2-features-list, .pr-module-attributes-item, .characteristic, .characteristics, table'
    ).text(),
    $cleanBody(
      '#tab1, #content, #content_description, .ty-product-block__description, #tab-description, .description, .product-description, .product_info, main'
    )
      .text()
      .slice(0, 5000),
  ]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const hostname = new URL(finalUrl).hostname.toLowerCase();
  const sourceSite = MONITORING_SITES.find((s) => finalUrl.startsWith(s.baseUrl));
  const sourceId = baseCandidate?.sourceId || sourceSite?.id || hostname;
  const sourceName = baseCandidate?.sourceName || sourceSite?.name || hostname;

  const manufacturer =
    extractManufacturerFromDom($, `${rawTitle} ${h1}`, fullText, jsonLdMeta) ||
    baseCandidate?.manufacturer ||
    detectManufacturer('', hostname) ||
    'Інше';

  const productName = baseCandidate?.productName || cleanProductTitle(rawTitle);
  const productType = detectProductType(
    `${rawTitle} ${fullText.slice(0, 600)}`,
    finalUrl,
    baseCandidate?.productType || 'fungicide'
  );
  const activeIngredient =
    extractActiveIngredientFromDom($) || baseCandidate?.activeIngredient || '';
  const formulation =
    detectFormulation(`${rawTitle} ${fullText.slice(0, 1200)}`) ||
    baseCandidate?.formulation ||
    '';

  const { rateField, rateHome } = extractRatesFromText(fullText);
  const suggestedCrops = detectCropsFromText(`${rawTitle} ${fullText}`);
  const controls = detectControls(productType, `${rawTitle} ${fullText.slice(0, 2000)}`);

  let systemicType: ScrapedProductCandidate['systemicType'] = baseCandidate?.systemicType;
  if (productType === 'insecticide') {
    if (/системно[\s-]*контактн/i.test(fullText)) systemicType = 'системно-контактний';
    else if (/системн/i.test(fullText)) systemicType = 'системний';
    else if (/контактн/i.test(fullText)) systemicType = 'контактний';
    else if (/ґрунтов|грунтов/i.test(fullText)) systemicType = 'грунтовий';
  }

  let category: 1 | 2 | 3 | undefined = baseCandidate?.category;
  if (productType === 'fungicide') {
    if (/біолог|биолог|триходерм|сенн\w+\s+палочк|bacillus/i.test(fullText)) category = 3;
    else if (/системн/i.test(fullText)) category = 2;
    else if (/контактн/i.test(fullText)) category = 1;
    else category = 2;
  }

  const applicationType: 'soil' | 'foliar' = /фертигац|крапельн|внесення\s+в\s+ґрунт|в\s+лунк|протру|обробка\s+бульб/i.test(
    fullText.slice(0, 1200)
  )
    ? 'soil'
    : 'foliar';

  const matchedCatalogName = matchCatalogProduct(productName, catalogProductNames) ||
    matchCatalogProduct(rawTitle, catalogProductNames);

  return {
    candidateKey: baseCandidate?.candidateKey || `${sourceId}::${normalizeForMatch(productName)}::${productType}`,
    productName,
    rawTitle: rawTitle.slice(0, 220),
    productType,
    manufacturer,
    formulation,
    activeIngredient,
    applicationType,
    category,
    systemicType,
    preCare: productType === 'insecticide' ? /малонебезпечн\w+\s+для\s+бджіл|безпечн\w+\s+для\s+бджіл/i.test(fullText) : undefined,
    rateField: rateField || baseCandidate?.rateField,
    rateHome: rateHome || baseCandidate?.rateHome,
    suggestedCrops:
      suggestedCrops.length > 0
        ? suggestedCrops
        : baseCandidate?.suggestedCrops || [],
    controls,
    description: metaDesc.slice(0, 320) || undefined,
    sourceId,
    sourceName,
    sourceUrl: finalUrl,
    alreadyInCatalog: Boolean(matchedCatalogName),
    matchedCatalogName,
    detailsLoaded: true,
  };
}

function buildListingCandidate(params: {
  rawTitle: string;
  productType: ProductCategoryType;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  snippet?: string;
  catalogProductNames: string[];
}): ScrapedProductCandidate {
  const productName = cleanProductTitle(params.rawTitle);
  const combined = `${params.rawTitle} ${params.snippet || ''}`;
  const manufacturer =
    detectManufacturer(combined, params.sourceUrl) || 'Інше';
  const formulation = detectFormulation(combined);
  const suggestedCrops = detectCropsFromText(combined);
  const controls = detectControls(params.productType, combined);
  const { rateField, rateHome } = extractRatesFromText(combined);

  const matchedCatalogName =
    matchCatalogProduct(productName, params.catalogProductNames) ||
    matchCatalogProduct(params.rawTitle, params.catalogProductNames);

  return {
    candidateKey: `${params.sourceId}::${normalizeForMatch(productName)}::${params.productType}`,
    productName,
    rawTitle: params.rawTitle.trim().slice(0, 220),
    productType: params.productType,
    manufacturer,
    formulation,
    activeIngredient: '',
    applicationType: 'foliar',
    category: params.productType === 'fungicide' ? 2 : undefined,
    systemicType: params.productType === 'insecticide' ? 'системно-контактний' : undefined,
    rateField,
    rateHome,
    suggestedCrops,
    controls,
    sourceId: params.sourceId,
    sourceName: params.sourceName,
    sourceUrl: params.sourceUrl,
    alreadyInCatalog: Boolean(matchedCatalogName),
    matchedCatalogName,
    detailsLoaded: false,
  };
}

async function scrapeSyngentaCatalogCandidates(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedProductCandidate[]> {
  const pages = query && query.trim() ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4];
  const results = await Promise.allSettled(
    pages.map((p) => fetchSafeHtml(`https://store.syngenta.ua/zzr/page=${p}`))
  );
  const list: ScrapedProductCandidate[] = [];
  const qNorm = query ? normalizeForMatch(query) : '';
  const qTokens = qNorm ? qNorm.split(/\s+/).filter((t) => t.length >= 2) : [];

  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    const $ = cheerio.load(res.value.html);
    $('.product').each((_, el) => {
      const card = $(el);
      const link = card.find('a.product__title').first();
      const title = link.text().trim();
      const href = link.attr('href') || '';
      const desc = card.find('.product__desc').text().trim();
      if (!title || !href) return;

      if (qNorm) {
        const hay = normalizeForMatch(`${title} ${desc}`);
        const matchesQuery =
          hay.includes(qNorm) ||
          (qTokens.length > 0 && qTokens.every((tok) => hay.includes(tok)));
        if (!matchesQuery) return;
      }
      const fullUrl = resolveSafeHttpUrl(href, 'https://store.syngenta.ua');
      if (!fullUrl || isLikelyNonPesticide(`${title} ${desc}`, fullUrl)) return;
      const productType = detectProductType(`${title} ${desc}`, fullUrl, 'fungicide');
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType,
          sourceId: 'syngenta',
          sourceName: 'Syngenta Store',
          sourceUrl: fullUrl,
          snippet: desc,
          catalogProductNames,
        })
      );
    });
  }
  return list;
}

async function scrapeAgroTradeCatalogCandidates(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedProductCandidate[]> {
  const urls: Array<{ url: string; type: ProductCategoryType }> =
    query && query.trim()
      ? [
          {
            url: `https://agro-trade.com.ua/index.php?route=product/search&search=${encodeURIComponent(
              query.trim()
            )}`,
            type: 'fungicide',
          },
        ]
      : [
          { url: 'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/fungicidy/', type: 'fungicide' },
          { url: 'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/fungicidy/?page=2', type: 'fungicide' },
          { url: 'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/insekticidy/', type: 'insecticide' },
          { url: 'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/insekticidy/?page=2', type: 'insecticide' },
          { url: 'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/gerbicidy/', type: 'herbicide' },
        ];

  const results = await Promise.allSettled(urls.map((u) => fetchSafeHtml(u.url)));
  const list: ScrapedProductCandidate[] = [];

  results.forEach((r, idx) => {
    if (r.status !== 'fulfilled') return;
    const defaultType = urls[idx].type;
    const $ = cheerio.load(r.value.html);
    $('.pr-module-item.product-layout').each((_, el) => {
      const card = $(el);
      const link = card.find('a.pr-module-item-title').first();
      const title = link.text().trim();
      const href = link.attr('href') || '';
      if (!title || !href) return;
      const fullUrl = resolveSafeHttpUrl(href, 'https://agro-trade.com.ua');
      if (!fullUrl || isLikelyNonPesticide(title, fullUrl)) return;
      const productType = detectProductType(title, fullUrl, defaultType);
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType,
          sourceId: 'agro-trade',
          sourceName: 'Agro-Trade',
          sourceUrl: fullUrl,
          catalogProductNames,
        })
      );
    });
  });

  return list;
}

async function scrapeAgriksCatalogCandidates(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedProductCandidate[]> {
  const urls: Array<{ url: string; type: ProductCategoryType }> =
    query && query.trim()
      ? [
          {
            url: `https://agriks.com.ua/?subcats=Y&pcode_from_q=Y&pshort=Y&pfull=Y&pname=Y&pkeywords=Y&search_performed=Y&q=${encodeURIComponent(
              query.trim()
            )}&dispatch=products.search`,
            type: 'fungicide',
          },
        ]
      : [
          { url: 'https://agriks.com.ua/fungicidy/', type: 'fungicide' },
          { url: 'https://agriks.com.ua/fungicidy/page-2/', type: 'fungicide' },
          { url: 'https://agriks.com.ua/insekticidy/', type: 'insecticide' },
          { url: 'https://agriks.com.ua/insekticidy/page-2/', type: 'insecticide' },
          { url: 'https://agriks.com.ua/gerbicidy/', type: 'herbicide' },
        ];

  const results = await Promise.allSettled(urls.map((u) => fetchSafeHtml(u.url)));
  const list: ScrapedProductCandidate[] = [];

  results.forEach((r, idx) => {
    if (r.status !== 'fulfilled') return;
    const defaultType = urls[idx].type;
    const $ = cheerio.load(r.value.html);
    $('.ut2-gl__body').each((_, el) => {
      const card = $(el);
      const link = card.find('a.product-title').first();
      const imgAlt = card.find('img.ty-pict').first().attr('alt') || '';
      const title = link.text().trim() || imgAlt.trim();
      const href = link.attr('href') || card.find('a.product_icon_lnk').attr('href') || '';
      if (!title || !href) return;
      const fullUrl = resolveSafeHttpUrl(href, 'https://agriks.com.ua');
      if (!fullUrl || isLikelyNonPesticide(`${title} ${imgAlt}`, fullUrl)) return;
      const productType = detectProductType(`${title} ${imgAlt}`, fullUrl, defaultType);
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType,
          sourceId: 'agriks',
          sourceName: 'Agriks',
          sourceUrl: fullUrl,
          snippet: imgAlt,
          catalogProductNames,
        })
      );
    });
  });

  return list;
}

async function scrapeFermerCenterCatalogCandidates(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedProductCandidate[]> {
  const urls: Array<{ url: string; type: ProductCategoryType }> =
    query && query.trim()
      ? [
          {
            url: `https://fermercenter.com/ua/index.php?route=product/search&search=${encodeURIComponent(
              query.trim()
            )}`,
            type: 'fungicide',
          },
        ]
      : [
          { url: 'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/fungi/', type: 'fungicide' },
          { url: 'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/insect/', type: 'insecticide' },
          { url: 'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/herbicidu/', type: 'herbicide' },
        ];

  const results = await Promise.allSettled(urls.map((u) => fetchSafeHtml(u.url)));
  const list: ScrapedProductCandidate[] = [];

  results.forEach((r, idx) => {
    if (r.status !== 'fulfilled') return;
    const defaultType = urls[idx].type;
    const $ = cheerio.load(r.value.html);
    $('.item_prod, .product-layout, .product-thumb').each((_, el) => {
      const card = $(el);
      const link = card.find('a.link, .name a, .product-name a, .caption a, h4 a').first();
      const title = link.text().trim();
      const href = link.attr('href') || '';
      if (!title || !href) return;
      const fullUrl = resolveSafeHttpUrl(href, 'https://fermercenter.com');
      if (!fullUrl || isLikelyNonPesticide(title, fullUrl)) return;
      const productType = detectProductType(title, fullUrl, defaultType);
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType,
          sourceId: 'fermercenter',
          sourceName: 'Фермер Центр',
          sourceUrl: fullUrl,
          catalogProductNames,
        })
      );
    });
  });

  return list;
}

export async function parseCustomVegetableProductsUrl(
  rawUrl: string,
  catalogProductNames: string[] = []
): Promise<ScrapedProductCandidate[]> {
  const { html, finalUrl } = await fetchSafeHtml(rawUrl);
  const $ = cheerio.load(html);
  const hostname = new URL(finalUrl).hostname.toLowerCase();
  const list: ScrapedProductCandidate[] = [];

  if (hostname.includes('store.syngenta.ua') && $('.product').length > 0) {
    $('.product').each((_, el) => {
      const link = $(el).find('a.product__title').first();
      const title = link.text().trim();
      const href = link.attr('href') || '';
      const desc = $(el).find('.product__desc').text().trim();
      if (!title || !href) return;
      const fullUrl = resolveSafeHttpUrl(href, 'https://store.syngenta.ua');
      if (!fullUrl) return;
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType: detectProductType(`${title} ${desc}`, fullUrl),
          sourceId: 'syngenta',
          sourceName: 'Syngenta Store',
          sourceUrl: fullUrl,
          snippet: desc,
          catalogProductNames,
        })
      );
    });
  } else if (hostname.includes('agro-trade.com.ua') && $('.pr-module-item.product-layout').length > 0) {
    $('.pr-module-item.product-layout').each((_, el) => {
      const link = $(el).find('a.pr-module-item-title').first();
      const title = link.text().trim();
      const href = link.attr('href') || '';
      if (!title || !href) return;
      const fullUrl = resolveSafeHttpUrl(href, 'https://agro-trade.com.ua');
      if (!fullUrl) return;
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType: detectProductType(title, fullUrl),
          sourceId: 'agro-trade',
          sourceName: 'Agro-Trade',
          sourceUrl: fullUrl,
          catalogProductNames,
        })
      );
    });
  } else if (hostname.includes('agriks.com.ua') && $('.ut2-gl__body').length > 0) {
    $('.ut2-gl__body').each((_, el) => {
      const link = $(el).find('a.product-title').first();
      const imgAlt = $(el).find('img.ty-pict').first().attr('alt') || '';
      const title = link.text().trim() || imgAlt.trim();
      const href = link.attr('href') || '';
      if (!title || !href) return;
      const fullUrl = resolveSafeHttpUrl(href, 'https://agriks.com.ua');
      if (!fullUrl) return;
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType: detectProductType(`${title} ${imgAlt}`, fullUrl),
          sourceId: 'agriks',
          sourceName: 'Agriks',
          sourceUrl: fullUrl,
          snippet: imgAlt,
          catalogProductNames,
        })
      );
    });
  } else if (hostname.includes('fermercenter.com') && $('.item_prod, .product-layout, .product-thumb').length > 0) {
    $('.item_prod, .product-layout, .product-thumb').each((_, el) => {
      const link = $(el).find('a.link, .name a, .product-name a, .caption a, h4 a').first();
      const title = link.text().trim();
      const href = link.attr('href') || '';
      if (!title || !href) return;
      const fullUrl = resolveSafeHttpUrl(href, 'https://fermercenter.com');
      if (!fullUrl) return;
      list.push(
        buildListingCandidate({
          rawTitle: title,
          productType: detectProductType(title, fullUrl),
          sourceId: 'fermercenter',
          sourceName: 'Фермер Центр',
          sourceUrl: fullUrl,
          catalogProductNames,
        })
      );
    });
  }

  if (list.length > 0) {
    const deduped = deduplicateCandidates(list);
    // Enrich up to 12 new candidates from custom catalog page
    return enrichCandidatesBatch(deduped, catalogProductNames, 12);
  }

  // Otherwise treat the URL as a single product page and extract full details directly
  const single = await enrichProductDetailFromUrl(finalUrl, catalogProductNames);
  return [single];
}

function deduplicateCandidates(items: ScrapedProductCandidate[]): ScrapedProductCandidate[] {
  const byKey = new Map<string, ScrapedProductCandidate>();
  for (const item of items) {
    const normName = normalizeForMatch(item.productName);
    if (!normName || normName.length < 2) continue;
    const key = `${normName}::${item.productType}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      continue;
    }
    // Prefer candidate from Agriks (richest vegetable crop/AI metadata) or one with more details
    const score = (c: ScrapedProductCandidate) =>
      (c.sourceId === 'agriks' ? 10 : 0) +
      (c.activeIngredient ? 5 : 0) +
      c.suggestedCrops.length +
      (c.formulation ? 2 : 0);
    if (score(item) > score(existing)) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values());
}

async function enrichCandidatesBatch(
  candidates: ScrapedProductCandidate[],
  catalogProductNames: string[],
  limit = 48
): Promise<ScrapedProductCandidate[]> {
  // Round-robin across sourceIds so ALL selected stores get detail enrichment (never starved by the first store)
  const bucketsBySource = new Map<string, number[]>();
  const sourceOrder: string[] = [];

  const pushToBucket = (idx: number, sourceId: string) => {
    let arr = bucketsBySource.get(sourceId);
    if (!arr) {
      arr = [];
      bucketsBySource.set(sourceId, arr);
      sourceOrder.push(sourceId);
    }
    arr.push(idx);
  };

  // Pass 1: new products not yet in catalog
  candidates.forEach((c, idx) => {
    if (!c.alreadyInCatalog) pushToBucket(idx, c.sourceId);
  });
  // Pass 2: existing catalog items (if slots remain)
  candidates.forEach((c, idx) => {
    if (c.alreadyInCatalog) pushToBucket(idx, c.sourceId);
  });

  const indicesToEnrich: number[] = [];
  let cursor = 0;
  while (indicesToEnrich.length < limit) {
    let addedInRound = false;
    for (const sId of sourceOrder) {
      const bucket = bucketsBySource.get(sId);
      if (bucket && cursor < bucket.length) {
        indicesToEnrich.push(bucket[cursor]);
        addedInRound = true;
        if (indicesToEnrich.length >= limit) break;
      }
    }
    if (!addedInRound) break;
    cursor += 1;
  }

  const enriched = [...candidates];
  const CONCURRENCY = 12;
  for (let i = 0; i < indicesToEnrich.length; i += CONCURRENCY) {
    const chunk = indicesToEnrich.slice(i, i + CONCURRENCY);
    await Promise.allSettled(
      chunk.map(async (targetIdx) => {
        const base = candidates[targetIdx];
        try {
          const full = await enrichProductDetailFromUrl(base.sourceUrl, catalogProductNames, base);
          enriched[targetIdx] = full;
        } catch {
          // Keep listing-level candidate if detail page fetch fails
        }
      })
    );
  }

  return enriched;
}

export async function parseVegetableProductsAcrossSites(params: {
  sourceIds?: MonitoringSiteInfo['id'][];
  catalogProductNames?: string[];
  query?: string;
  enrichDetails?: boolean;
  maxEnrich?: number;
}): Promise<{
  candidates: ScrapedProductCandidate[];
  siteStats: Array<{ sourceId: string; sourceName: string; count: number; newCount: number; error?: string }>;
}> {
  const sourceIds: MonitoringSiteInfo['id'][] =
    params.sourceIds && params.sourceIds.length > 0
      ? params.sourceIds
      : ['agriks', 'syngenta', 'agro-trade', 'fermercenter'];
  const catalogNames = params.catalogProductNames || [];
  const rawQuery = params.query?.trim() || undefined;
  const queryMatchedCrops = rawQuery ? detectCropsFromText(rawQuery) : [];
  // When searching by crop name (e.g. "томат"), scan pesticide categories instead of store search (which mostly returns seeds),
  // then filter enriched pesticides by matching crop after enrichment.
  const storeSearchQuery = rawQuery && queryMatchedCrops.length === 0 ? rawQuery : undefined;

  const rawAll: ScrapedProductCandidate[] = [];
  const siteStats: Array<{
    sourceId: string;
    sourceName: string;
    count: number;
    newCount: number;
    error?: string;
  }> = [];

  await Promise.all(
    sourceIds.map(async (sourceId) => {
      const meta = MONITORING_SITES.find((s) => s.id === sourceId);
      try {
        let items: ScrapedProductCandidate[] = [];
        switch (sourceId) {
          case 'agriks':
            items = await scrapeAgriksCatalogCandidates(storeSearchQuery, catalogNames);
            break;
          case 'syngenta':
            items = await scrapeSyngentaCatalogCandidates(storeSearchQuery, catalogNames);
            break;
          case 'agro-trade':
            items = await scrapeAgroTradeCatalogCandidates(storeSearchQuery, catalogNames);
            break;
          case 'fermercenter':
            items = await scrapeFermerCenterCatalogCandidates(storeSearchQuery, catalogNames);
            break;
        }
        const dedupedSite = deduplicateCandidates(items);
        siteStats.push({
          sourceId,
          sourceName: meta?.name || sourceId,
          count: dedupedSite.length,
          newCount: dedupedSite.filter((i) => !i.alreadyInCatalog).length,
        });
        rawAll.push(...dedupedSite);
      } catch (err) {
        siteStats.push({
          sourceId,
          sourceName: meta?.name || sourceId,
          count: 0,
          newCount: 0,
          error: err instanceof Error ? err.message : 'Помилка завантаження',
        });
      }
    })
  );

  let merged = deduplicateCandidates(rawAll);
  if (params.enrichDetails !== false && merged.length > 0) {
    const defaultLimit = Math.max(40, sourceIds.length * 20);
    const requestedLimit =
      typeof params.maxEnrich === 'number' && params.maxEnrich > 0
        ? params.maxEnrich
        : defaultLimit;
    const enrichLimit = Math.min(merged.length, requestedLimit);
    merged = await enrichCandidatesBatch(merged, catalogNames, enrichLimit);
  }

  if (queryMatchedCrops.length > 0) {
    const cropFiltered = merged.filter((item) =>
      item.suggestedCrops.some((c) => queryMatchedCrops.includes(c))
    );
    if (cropFiltered.length > 0) {
      merged = cropFiltered;
    }
  }

  // Sort: new products first, then vegetable-matched products, then alphabetically
  merged.sort((a, b) => {
    if (a.alreadyInCatalog !== b.alreadyInCatalog) {
      return a.alreadyInCatalog ? 1 : -1;
    }
    if ((a.suggestedCrops.length > 0) !== (b.suggestedCrops.length > 0)) {
      return a.suggestedCrops.length > 0 ? -1 : 1;
    }
    return a.productName.localeCompare(b.productName, 'uk');
  });

  return { candidates: merged, siteStats };
}

const UK_TO_LATIN_SLUG: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'h',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'ye',
  ж: 'zh',
  з: 'z',
  и: 'y',
  і: 'i',
  ї: 'yi',
  й: 'y',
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
  х: 'kh',
  ц: 'ts',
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

const GENERIC_SLUG_NOISE = new Set([
  'top', 'super', 'gold', 'plus', 'pro', 'extra', 'ekstra', 'ultra',
  'forte', 'maxi', 'maksi', 'duo', 'trio', 'neo', 'new', 'agro',
]);

let agroxProductUrlsCache: { urls: string[]; expiresAt: number } | null = null;

async function getAgroxProductUrls(): Promise<string[]> {
  const now = Date.now();
  if (agroxProductUrlsCache && agroxProductUrlsCache.expiresAt > now) {
    return agroxProductUrlsCache.urls;
  }
  const { html } = await fetchSafeHtml('https://agrox.com.ua/sitemap-products.xml');
  const urls = [...html.matchAll(/<loc>(https:\/\/agrox\.com\.ua\/[^<]+)<\/loc>/g)]
    .map((m) => m[1])
    .filter((u) => !u.endsWith('/analog'));
  agroxProductUrlsCache = { urls, expiresAt: now + 30 * 60 * 1000 };
  return urls;
}

function transliterateWordVariants(word: string): string[] {
  const clean = word.toLowerCase().replace(/[^a-zа-яіїєґ0-9]/g, '');
  if (clean.length < 2) return [];
  let primary = '';
  for (const ch of clean) {
    primary += UK_TO_LATIN_SLUG[ch] ?? ch;
  }
  if (primary.length < 2) return [];
  const variants = new Set<string>([
    primary,
    primary.replace(/h/g, 'g'),
    primary.replace(/g/g, 'h'),
    primary.replace(/ks/g, 'x'),
    primary.replace(/ts/g, 'c'),
    primary.replace(/y/g, 'i'),
    primary.replace(/i/g, 'y'),
    primary.replace(/yi/g, 'i'),
    primary.replace(/ya/g, 'ia'),
    primary.replace(/yu/g, 'iu'),
  ]);
  return Array.from(variants).filter((v) => v.length >= 3);
}

function findMatchingAgroxUrlsForName(urls: string[], rawName: string, limit = 3): string[] {
  const words = rawName
    .toLowerCase()
    .replace(/[®™©«»"'`]/g, '')
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !/^\d+(?:[.,]\d+)?$/.test(w));

  const wordVariants = words
    .map((w) => transliterateWordVariants(w).filter((v) => !GENERIC_SLUG_NOISE.has(v)))
    .filter((arr) => arr.length > 0);
  if (wordVariants.length === 0) return [];

  const scored: Array<{ url: string; score: number }> = [];
  for (const url of urls) {
    const slug = url.toLowerCase().replace(/^https?:\/\/[^/]+\/[^/]+\//, '');
    if (!slug) continue;

    let score = 0;
    let matchedWords = 0;
    for (let i = 0; i < wordVariants.length; i++) {
      const variants = wordVariants[i];
      let bestForWord = 0;
      for (const v of variants) {
        if (new RegExp(`(?:^|-)${v}(?:$|-)`).test(slug)) {
          bestForWord = Math.max(bestForWord, i === 0 ? 18 : 12);
        } else if (slug.startsWith(v) || slug.includes(`-${v}`)) {
          bestForWord = Math.max(bestForWord, i === 0 ? 12 : 8);
        } else if (v.length >= 5 && slug.includes(v)) {
          bestForWord = Math.max(bestForWord, 6);
        }
      }
      if (bestForWord > 0) {
        matchedWords += 1;
        score += bestForWord;
      }
    }

    if (matchedWords === 0) continue;
    if (matchedWords === wordVariants.length && wordVariants.length > 1) {
      score += 15;
    }
    if (score >= 12) {
      scored.push({ url, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.url.length - b.url.length);
  return scored.slice(0, limit).map((s) => s.url);
}

function scoreNameRelevance(candidateName: string, searchedNames: string[]): number {
  const candNorm = normalizeForMatch(candidateName);
  if (!candNorm) return 0;
  let best = 0;
  for (const raw of searchedNames) {
    const qNorm = normalizeForMatch(raw);
    if (!qNorm) continue;
    if (candNorm === qNorm) {
      best = Math.max(best, 100);
      continue;
    }
    if (candNorm.startsWith(qNorm) || qNorm.startsWith(candNorm)) {
      best = Math.max(best, 75);
      continue;
    }
    if (candNorm.includes(qNorm) || qNorm.includes(candNorm)) {
      best = Math.max(best, 60);
      continue;
    }
    const qWords = qNorm.split(/\s+/).filter((w) => w.length >= 3);
    if (qWords.length > 0) {
      const hits = qWords.filter((w) => candNorm.includes(w)).length;
      if (hits === qWords.length) {
        best = Math.max(best, 50);
      } else if (hits > 0) {
        best = Math.max(best, hits * 20);
      }
    }
  }
  return best;
}

export async function parseProductsByName(params: {
  names: string[];
  sourceIds?: MonitoringSiteInfo['id'][];
  catalogProductNames?: string[];
  enrichDetails?: boolean;
  includeAgrox?: boolean;
}): Promise<{
  candidates: ScrapedProductCandidate[];
  siteStats: Array<{ sourceId: string; sourceName: string; count: number; newCount: number; error?: string }>;
  searchedNames: string[];
}> {
  const searchedNames = Array.from(
    new Set(
      params.names
        .map((n) => n.trim().slice(0, 120))
        .filter((n) => n.length >= 2)
    )
  ).slice(0, 10);

  const sourceIds: MonitoringSiteInfo['id'][] =
    params.sourceIds && params.sourceIds.length > 0
      ? params.sourceIds
      : ['agriks', 'syngenta', 'agro-trade', 'fermercenter'];
  const catalogNames = params.catalogProductNames || [];
  const includeAgrox = params.includeAgrox !== false;

  if (searchedNames.length === 0) {
    return { candidates: [], siteStats: [], searchedNames: [] };
  }

  const rawAll: ScrapedProductCandidate[] = [];
  const siteStatsMap = new Map<
    string,
    { sourceId: string; sourceName: string; count: number; newCount: number; error?: string }
  >();

  for (const sId of sourceIds) {
    const meta = MONITORING_SITES.find((s) => s.id === sId);
    siteStatsMap.set(sId, {
      sourceId: sId,
      sourceName: meta?.name || sId,
      count: 0,
      newCount: 0,
    });
  }

  const agroxUrlsPromise = includeAgrox
    ? getAgroxProductUrls().catch(() => [] as string[])
    : Promise.resolve([] as string[]);

  const storeFetchPromises = searchedNames.flatMap((name) => {
    const firstWord = name
      .split(/[\s-]+/)
      .map((w) => w.trim())
      .find((w) => w.length >= 3);

    return sourceIds.map(async (sourceId) => {
      const fetchForTerm = async (term: string): Promise<ScrapedProductCandidate[]> => {
        switch (sourceId) {
          case 'agriks':
            return scrapeAgriksCatalogCandidates(term, catalogNames);
          case 'syngenta':
            return scrapeSyngentaCatalogCandidates(term, catalogNames);
          case 'agro-trade':
            return scrapeAgroTradeCatalogCandidates(term, catalogNames);
          case 'fermercenter':
            return scrapeFermerCenterCatalogCandidates(term, catalogNames);
        }
      };

      try {
        let items = await fetchForTerm(name);
        if (items.length === 0 && firstWord && normalizeForMatch(firstWord) !== normalizeForMatch(name)) {
          items = await fetchForTerm(firstWord);
        }
        const relevant = items.filter((item) => scoreNameRelevance(item.productName, [name]) >= 20);
        return { sourceId, items: relevant, error: undefined as string | undefined };
      } catch (err) {
        return {
          sourceId,
          items: [] as ScrapedProductCandidate[],
          error: err instanceof Error ? err.message : 'Помилка завантаження',
        };
      }
    });
  });

  const [agroxUrls, storeResults] = await Promise.all([
    agroxUrlsPromise,
    Promise.all(storeFetchPromises),
  ]);

  const perSourceBuckets = new Map<string, ScrapedProductCandidate[]>();
  for (const res of storeResults) {
    const list = perSourceBuckets.get(res.sourceId) || [];
    list.push(...res.items);
    perSourceBuckets.set(res.sourceId, list);
    if (res.error) {
      const st = siteStatsMap.get(res.sourceId);
      if (st) st.error = res.error;
    }
  }

  perSourceBuckets.forEach((items, sourceId) => {
    const dedupedSite = deduplicateCandidates(items);
    const st = siteStatsMap.get(sourceId);
    if (st) {
      st.count = dedupedSite.length;
      st.newCount = dedupedSite.filter((i) => !i.alreadyInCatalog).length;
    }
    rawAll.push(...dedupedSite);
  });

  // Also check Agrox product catalog sitemap for matching product pages
  const agroxMatchedUrls = Array.from(
    new Set(searchedNames.flatMap((name) => findMatchingAgroxUrlsForName(agroxUrls, name, 2)))
  ).slice(0, 8);

  let agroxEnriched: ScrapedProductCandidate[] = [];
  if (agroxMatchedUrls.length > 0) {
    const agroxResults = await Promise.allSettled(
      agroxMatchedUrls.map((u) => enrichProductDetailFromUrl(u, catalogNames))
    );
    agroxEnriched = agroxResults
      .filter((r): r is PromiseFulfilledResult<ScrapedProductCandidate> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((c) => scoreNameRelevance(c.productName, searchedNames) >= 20);
  }

  let mergedStores = deduplicateCandidates(rawAll);
  if (params.enrichDetails !== false && mergedStores.length > 0) {
    // Prioritize most relevant store matches for enrichment
    mergedStores.sort(
      (a, b) =>
        scoreNameRelevance(b.productName, searchedNames) -
        scoreNameRelevance(a.productName, searchedNames)
    );
    mergedStores = await enrichCandidatesBatch(mergedStores, catalogNames, Math.min(mergedStores.length, 24));
  }

  const combined = deduplicateCandidates([...mergedStores, ...agroxEnriched]);
  combined.sort((a, b) => {
    const relDiff =
      scoreNameRelevance(b.productName, searchedNames) -
      scoreNameRelevance(a.productName, searchedNames);
    if (relDiff !== 0) return relDiff;
    if (a.alreadyInCatalog !== b.alreadyInCatalog) {
      return a.alreadyInCatalog ? 1 : -1;
    }
    const aRich = (a.activeIngredient ? 2 : 0) + (a.suggestedCrops.length > 0 ? 1 : 0);
    const bRich = (b.activeIngredient ? 2 : 0) + (b.suggestedCrops.length > 0 ? 1 : 0);
    if (aRich !== bRich) return bRich - aRich;
    return a.productName.localeCompare(b.productName, 'uk');
  });

  const siteStats = Array.from(siteStatsMap.values());
  if (includeAgrox && agroxMatchedUrls.length > 0) {
    siteStats.push({
      sourceId: 'agrox.com.ua',
      sourceName: 'Agrox (Каталог ЗЗР)',
      count: agroxEnriched.length,
      newCount: agroxEnriched.filter((c) => !c.alreadyInCatalog).length,
    });
  }

  return {
    candidates: combined,
    siteStats,
    searchedNames,
  };
}
