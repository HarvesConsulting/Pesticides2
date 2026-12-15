import * as cheerio from 'cheerio/slim';
import dns from 'node:dns/promises';
import net from 'node:net';

export type PackUnit = 'л' | 'кг' | 'г' | 'мл';

export interface MonitoringSiteInfo {
  id: 'syngenta' | 'agro-trade' | 'agriks' | 'fermercenter' | 'hectare';
  name: string;
  baseUrl: string;
  catalogUrl: string;
  descriptionUK: string;
  descriptionEN: string;
  brandsCovered: string[];
  supportsBulkCatalog: boolean;
  supportsDirectSearch: boolean;
}

export interface ScrapedPriceOffer {
  matchedProductName?: string;
  rawTitle: string;
  price: number;
  currency: 'UAH';
  packAmount: number;
  packUnit: PackUnit;
  unitPricePerStandard: number;
  standardUnit: 'л' | 'кг';
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  inStock?: boolean;
  packInferred?: boolean;
}

export const MONITORING_SITES: MonitoringSiteInfo[] = [
  {
    id: 'syngenta',
    name: 'Syngenta Store (Офіційний)',
    baseUrl: 'https://store.syngenta.ua',
    catalogUrl:
      'https://store.syngenta.ua/zzr?utm_source=syngenta.ua&utm_medium=organic&utm_campaign=zzr_agrohimikaty&utm_content=store_button',
    descriptionUK: 'Офіційний інтернет-магазин Syngenta Україна — актуальні ціни виробника з ПДВ та фасуванням.',
    descriptionEN: 'Official Syngenta Ukraine store with manufacturer VAT prices and pack sizes.',
    brandsCovered: ['SYNGENTA'],
    supportsBulkCatalog: true,
    supportsDirectSearch: true,
  },
  {
    id: 'agro-trade',
    name: 'Agro-Trade',
    baseUrl: 'https://agro-trade.com.ua',
    catalogUrl: 'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/insekticidy/',
    descriptionUK: 'Мультибрендовий дистриб’ютор ЗЗР (інсектициди, фунгіциди, гербіциди, протруйники).',
    descriptionEN: 'Multi-brand crop protection distributor (insecticides, fungicides, herbicides).',
    brandsCovered: ['SYNGENTA', 'BAYER', 'BASF', 'ADAMA', 'CORTEVA', 'FMC', 'SAMMIT-AGRO'],
    supportsBulkCatalog: true,
    supportsDirectSearch: true,
  },
  {
    id: 'agriks',
    name: 'Agriks',
    baseUrl: 'https://agriks.com.ua',
    catalogUrl: 'https://agriks.com.ua/insekticidy/',
    descriptionUK: 'Професійні ЗЗР для овочевих культур та дрібна фасовка для присадибних ділянок.',
    descriptionEN: 'Professional vegetable crop protection & small packs for home gardens.',
    brandsCovered: ['SYNGENTA', 'BAYER', 'BASF', 'ADAMA', 'FMC', 'SAMMIT-AGRO', 'CORTEVA'],
    supportsBulkCatalog: true,
    supportsDirectSearch: true,
  },
  {
    id: 'fermercenter',
    name: 'Фермер Центр',
    baseUrl: 'https://fermercenter.com',
    catalogUrl: 'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/',
    descriptionUK: 'Агромагазин із широким асортиментом оригінальних препаратів для овочівництва.',
    descriptionEN: 'Agricultural store with wide coverage of original vegetable protection products.',
    brandsCovered: ['BAYER', 'BASF', 'SYNGENTA', 'ADAMA', 'CORTEVA', 'FMC', 'NUFARM'],
    supportsBulkCatalog: true,
    supportsDirectSearch: true,
  },
  {
    id: 'hectare',
    name: 'Hectare (Гектар)',
    baseUrl: 'https://hectare.ua',
    catalogUrl: 'https://hectare.ua/internet-magazin/zasobi-zakhistu-roslin',
    descriptionUK:
      'Всеукраїнський агромаркетплейс ЗЗР — фунгіциди, інсектициди, гербіциди провідних світових і вітчизняних брендів.',
    descriptionEN:
      'Ukrainian agricultural marketplace for fungicides, insecticides, and herbicides from leading brands.',
    brandsCovered: ['SYNGENTA', 'BAYER', 'BASF', 'ADAMA', 'CORTEVA', 'FMC', 'ALFA SMART AGRO', 'UKRAVIT'],
    supportsBulkCatalog: true,
    supportsDirectSearch: true,
  },
];

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7',
};

const MAX_RESPONSE_BYTES = 3 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8500;

function isPrivateIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '');
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark 198.18.0.0/15
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === '::' ||
      lower === '::1' ||
      /^0{1,4}(?::0{1,4}){6}:0{0,3}[01]$/.test(lower)
    ) {
      return true;
    }
    if (
      lower.startsWith('fe80:') ||
      /^fe[89ab]/.test(lower) || // Link-local fe80::/10
      /^fe[c-f]/.test(lower) || // Site-local fec0::/10
      lower.startsWith('fc') ||
      lower.startsWith('fd') || // Unique local fc00::/7
      lower.startsWith('ff') || // Multicast ff00::/8
      lower.startsWith('100::') || // Discard prefix
      lower.startsWith('2001:db8:') // Documentation prefix
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateIpAddress(lower.slice(7));
    }
    return false;
  }
  return true;
}

export function resolveSafeHttpUrl(rawHref: string, baseUrl: string): string | null {
  if (!rawHref || typeof rawHref !== 'string') return null;
  try {
    const parsed = new URL(rawHref.trim(), baseUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function assertSafePublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Некоректний формат URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Дозволено лише безпечні URL-адреси з протоколом https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL не повинен містити облікових даних.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Дозволено лише стандартний HTTPS-порт.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Локальні та внутрішні адреси заборонені.');
  }
  if (net.isIP(host) && isPrivateIpAddress(host)) {
    throw new Error('Приватні IP-адреси заборонені.');
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    throw new Error('Не вдалося визначити IP-адресу хоста.');
  }
  for (const rec of records) {
    if (isPrivateIpAddress(rec.address)) {
      throw new Error('Домен вказує на приватну або локальну мережу.');
    }
  }

  return parsed;
}

export async function fetchSafeHtml(rawUrl: string): Promise<{ html: string; finalUrl: string }> {
  let currentUrl = await assertSafePublicHttpsUrl(rawUrl);

  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(currentUrl.toString(), {
        headers: DEFAULT_HEADERS,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error(`HTTP redirect ${res.status} without location`);
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertSafePublicHttpsUrl(nextUrl);
        continue;
      }

      if (!res.ok) {
        const cfMitigated = (res.headers.get('cf-mitigated') || '').toLowerCase();
        const serverHeader = (res.headers.get('server') || '').toLowerCase();
        if (res.status === 403 && (cfMitigated === 'challenge' || serverHeader.includes('cloudflare'))) {
          throw new Error(
            `Сайт ${currentUrl.hostname} захищено Cloudflare (HTTP 403) — автоматичний серверний запит заблоковано.`
          );
        }
        throw new Error(`HTTP ${res.status} (${currentUrl.hostname})`);
      }

      const contentLengthHeader = res.headers.get('content-length');
      if (contentLengthHeader && Number(contentLengthHeader) > MAX_RESPONSE_BYTES) {
        throw new Error('Відповідь сайту перевищує допустимий ліміт розміру.');
      }

      let bytes: Uint8Array;
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value) continue;
            totalBytes += value.byteLength;
            if (totalBytes > MAX_RESPONSE_BYTES) {
              await reader.cancel().catch(() => {});
              throw new Error('Відповідь сайту перевищує допустимий ліміт розміру.');
            }
            chunks.push(value);
          }
        } finally {
          reader.releaseLock();
        }
        bytes = new Uint8Array(totalBytes);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
      } else {
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > MAX_RESPONSE_BYTES) {
          throw new Error('Відповідь сайту перевищує допустимий ліміт розміру.');
        }
        bytes = new Uint8Array(buffer);
      }

      const html = new TextDecoder('utf-8').decode(bytes);
      return { html, finalUrl: currentUrl.toString() };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Забагато перенаправлень при завантаженні сторінки.');
}

export function parsePriceNumber(raw: string): number | null {
  if (!raw) return null;
  // Normalize spaces and remove currency words (including trailing dots like "грн.")
  const cleaned = raw
    .replace(/\u00a0/g, ' ')
    .replace(/(?:грн\.?|uah\.?|₴)/gi, ' ')
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1')
    .replace(/(\d),(?=\d{1,2}(?:\D|$))/g, '$1.')
    .replace(/(\d)\.(?=\d{3}(?:\D|$))/g, '$1')
    .replace(/(\d)\s+(?=\d)/g, '$1')
    .trim();
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function normalizePackUnit(unitRaw: string): PackUnit {
  const u = unitRaw.trim().toLowerCase();
  if (u === 'l' || u === 'л' || u.startsWith('літ') || u.startsWith('лит')) return 'л';
  if (u === 'kg' || u === 'кг' || u.startsWith('кіло') || u.startsWith('кило')) return 'кг';
  if (u === 'ml' || u === 'мл') return 'мл';
  if (u === 'g' || u === 'г' || u === 'гр') return 'г';
  return 'л';
}

export function computeStandardUnitPrice(
  price: number,
  packAmount: number,
  packUnit: PackUnit
): { unitPricePerStandard: number; standardUnit: 'л' | 'кг' } {
  const safeAmount = packAmount > 0 ? packAmount : 1;
  if (packUnit === 'мл') {
    return {
      unitPricePerStandard: Math.round((price / (safeAmount / 1000)) * 100) / 100,
      standardUnit: 'л',
    };
  }
  if (packUnit === 'г') {
    return {
      unitPricePerStandard: Math.round((price / (safeAmount / 1000)) * 100) / 100,
      standardUnit: 'кг',
    };
  }
  return {
    unitPricePerStandard: Math.round((price / safeAmount) * 100) / 100,
    standardUnit: packUnit,
  };
}

export function inferPackUnitFromContext(text: string): PackUnit {
  const norm = text.replace(/\u00a0/g, ' ').toLowerCase();
  if (
    /(?:^|[\s,(/])(?:вг|вдг|зп|вп|врг|рг|сп|п|wg|wdg|wp|sp|sg|df|gr|ws|ds)(?=$|[\s.,)/\-])|вододисперсн\w*\s+гранул|водорозчинн\w*\s+(?:гранул|порош)|змочуван\w*\s+порош|смачива\w*\s+порош|гранул[аи]|порошок|\d\s*(?:кг|г)\s*\/\s*(?:га|ga|т|\d+\s*л|сотку)/i.test(
      norm
    )
  ) {
    return 'кг';
  }
  return 'л';
}

export function parsePackFromText(
  text: string,
  fallbackSlug?: string,
  defaultUnitHintText?: string
): { packAmount: number; packUnit: PackUnit; explicitPackFound: boolean } {
  const normalizedText = text.replace(/\u00a0/g, ' ').replace(/(\d),(\d)/g, '$1.$2');
  const patterns: RegExp[] = [
    /(?:тарн[ао]\s+одиниц[яі]|тарная\s+единица|фасовка|фасування|тара|упаковка|об'?єм|вага|маса|вес|каністра|пакет|флакон|ампула)[^0-9]{0,20}(\d+(?:\.\d+)?)\s*(л|кг|мл|г|l|kg|ml|g)(?![а-яіїєґa-z])(?!\s*\/\s*(?:га|ga|л|l|кг|kg|т|t))/i,
    /(\d+(?:\.\d+)?)\s*(мл|кг|л|г|ml|kg|l|g)(?=\s*(?:$|[.,);\-|]|та|від|для|в\s|у\s))(?!\s*\/\s*(?:га|ga|л|l|кг|kg|т|t|\d+\s*л))/i,
  ];

  for (const re of patterns) {
    const m = normalizedText.match(re);
    if (m) {
      const amount = parseFloat(m[1]);
      if (Number.isFinite(amount) && amount > 0 && amount <= 1000) {
        return { packAmount: amount, packUnit: normalizePackUnit(m[2]), explicitPackFound: true };
      }
    }
  }

  if (fallbackSlug) {
    const slugMatch = fallbackSlug.match(/-(\d+(?:-\d+)?)-(kg|l|g|ml)(?:$|[/?#\-])/i);
    if (slugMatch) {
      let numStr = slugMatch[1];
      let amount: number;
      if (numStr.includes('-')) {
        amount = parseFloat(numStr.replace('-', '.'));
      } else if (numStr.length >= 2 && numStr.startsWith('0')) {
        amount = parseFloat(`0.${numStr.slice(1)}`);
      } else {
        amount = parseFloat(numStr);
      }
      if (Number.isFinite(amount) && amount > 0 && amount <= 1000) {
        return { packAmount: amount, packUnit: normalizePackUnit(slugMatch[2]), explicitPackFound: true };
      }
    }
  }

  const inferredUnit = inferPackUnitFromContext(`${text} ${defaultUnitHintText || ''}`);
  return { packAmount: 1, packUnit: inferredUnit, explicitPackFound: false };
}

export function normalizeForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[®™©"'«»().,/\\+]/g, ' ')
    .replace(/ё/g, 'е')
    .replace(/э/g, 'е')
    .replace(/ы/g, 'и')
    .replace(/і/g, 'и')
    .replace(/ї/g, 'и')
    .replace(/є/g, 'е')
    .replace(/ґ/g, 'г')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC_FORMULATION_TOKENS = new Set([
  'кс', 'ке', 'вг', 'зп', 'вп', 'рк', 'врк', 'врг', 'мкс', 'мд', 'ев', 'се', 'дк', 'км', 'тк', 'г',
  'sc', 'ec', 'wg', 'wdg', 'wp', 'sl', 'sp', 'cs', 'zc', 'od', 'ew', 'se', 'dc', 'me', 'fs', 'gr',
  'к', 'с', 'фунгіцид', 'фунгицид', 'інсектицид', 'инсектицид', 'гербіцид', 'гербицид', 'протруйник',
  'протравитель', 'акарицид', 'адювант', 'syngenta', 'bayer', 'basf', 'adama', 'corteva', 'fmc',
]);

function stripProductNoiseTokens(raw: string): string {
  return normalizeForMatch(raw)
    .split(' ')
    .filter((tok) => tok && !GENERIC_FORMULATION_TOKENS.has(tok) && !/^\d+(?:\.\d+)?$/.test(tok))
    .join(' ');
}

const SPECIFIC_VARIANTS = ['топ', 'голд', 'р', 'прайм', 'плюс', 'супер', 'екстра', 'ультра', 'максі', 'макси', 'аква', 'форте', 'дуо', 'нео', 'про', 'турбо', 'рапід', 'рапид', 'компакт', 'твін', 'твин', 'гранд', 'мікс', 'микс', 'стар'];

export function matchCatalogProduct(rawTitle: string, catalogProductNames: string[]): string | undefined {
  const normTitle = normalizeForMatch(rawTitle);
  const strippedTitle = stripProductNoiseTokens(rawTitle);
  if (!normTitle) return undefined;

  let bestName: string | undefined;
  let bestScore = 0;

  for (const productName of catalogProductNames) {
    const normProduct = normalizeForMatch(productName);
    const strippedProduct = stripProductNoiseTokens(productName);
    if (!normProduct || normProduct.length < 3) continue;

    let score = 0;
    const targetPhrase = strippedProduct || normProduct;
    const tokens = targetPhrase.split(' ').filter(Boolean);
    if (tokens.length === 0) continue;

    const paddedTitle = ` ${normTitle} `;
    const paddedStripped = ` ${strippedTitle} `;

    if (paddedTitle.includes(` ${normProduct} `)) {
      score = 100 + normProduct.length;
    } else if (targetPhrase.length >= 4 && paddedStripped.includes(` ${targetPhrase} `)) {
      score = 90 + targetPhrase.length;
    } else if (
      tokens.every((t) => t.length >= 3 && paddedStripped.includes(` ${t} `))
    ) {
      score = 75 + targetPhrase.length;
    } else if (tokens.length === 1 && tokens[0].length >= 5) {
      // Prefix token match inside title words (e.g. Вертімек vs Вертимек® Нео — lower priority)
      const titleWords = normTitle.split(' ');
      if (titleWords.some((w) => w === tokens[0])) {
        score = 80 + tokens[0].length;
      }
    }

    if (score === 0) continue;

    // Variant conflict penalty: e.g. don't match "Квадріс Топ" to "Квадріс" if "Квадріс Топ" exists or vice versa
    const titleWordsSet = new Set(normTitle.split(' '));
    const prodWordsSet = new Set(normProduct.split(' '));
    for (const v of SPECIFIC_VARIANTS) {
      const inTitle = titleWordsSet.has(v);
      const inProd = prodWordsSet.has(v);
      if (inTitle !== inProd) {
        score -= 35;
      }
    }

    if (score > bestScore && score >= 50) {
      bestScore = score;
      bestName = productName;
    }
  }

  return bestName;
}

function buildOffer(params: {
  rawTitle: string;
  price: number;
  packAmount: number;
  packUnit: PackUnit;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  inStock?: boolean;
  catalogProductNames?: string[];
  packInferred?: boolean;
}): ScrapedPriceOffer {
  const { unitPricePerStandard, standardUnit } = computeStandardUnitPrice(
    params.price,
    params.packAmount,
    params.packUnit
  );
  const matchedProductName = params.catalogProductNames
    ? matchCatalogProduct(params.rawTitle, params.catalogProductNames)
    : undefined;

  return {
    matchedProductName,
    rawTitle: params.rawTitle.trim().slice(0, 240),
    price: Math.round(params.price * 100) / 100,
    currency: 'UAH',
    packAmount: params.packAmount,
    packUnit: params.packUnit,
    unitPricePerStandard,
    standardUnit,
    sourceId: params.sourceId,
    sourceName: params.sourceName,
    sourceUrl: params.sourceUrl,
    inStock: params.inStock,
    packInferred: params.packInferred,
  };
}

export async function scrapeSyngentaStore(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedPriceOffer[]> {
  const offers: ScrapedPriceOffer[] = [];
  const seenUrls = new Set<string>();
  const qNorm = query ? normalizeForMatch(query) : '';

  const pages = [1, 2, 3, 4];
  const results = await Promise.allSettled(
    pages.map((p) => fetchSafeHtml(`https://store.syngenta.ua/zzr/page=${p}`))
  );

  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    const $ = cheerio.load(res.value.html);
    $('.product').each((_, el) => {
      const card = $(el);
      const link = card.find('a.product__title').first();
      const title = link.text().trim();
      const href = link.attr('href') || '';
      const priceText = card.find('.product__basket_sum').first().text().trim();
      const price = parsePriceNumber(priceText);
      if (!title || !price || !href) return;

      const fullUrl = resolveSafeHttpUrl(href, 'https://store.syngenta.ua');
      if (!fullUrl || seenUrls.has(fullUrl)) return;
      seenUrls.add(fullUrl);

      if (qNorm) {
        const desc = card.find('.product__desc').text().trim();
        const combined = normalizeForMatch(`${title} ${desc}`);
        if (!combined.includes(qNorm)) return;
      }

      const desc = card.find('.product__desc').text().trim();
      const { packAmount, packUnit, explicitPackFound } = parsePackFromText(title, href, desc);
      offers.push(
        buildOffer({
          rawTitle: title,
          price,
          packAmount,
          packUnit,
          sourceId: 'syngenta',
          sourceName: 'Syngenta Store',
          sourceUrl: fullUrl,
          inStock: true,
          catalogProductNames,
          packInferred: !explicitPackFound,
        })
      );
    });
  }

  return offers;
}

function parseAgroTradeHtml(
  html: string,
  catalogProductNames: string[]
): ScrapedPriceOffer[] {
  const $ = cheerio.load(html);
  const offers: ScrapedPriceOffer[] = [];
  const seenUrls = new Set<string>();

  $('.pr-module-item.product-layout').each((_, el) => {
    const card = $(el);
    const link = card.find('a.pr-module-item-title').first();
    const title = link.text().trim();
    const href = link.attr('href') || '';
    const priceText = card.find('.pr-price-new').first().text().trim();
    const price = parsePriceNumber(priceText);
    const stockText = card.find('.pr-stock-sticker').first().text().trim().toLowerCase();

    if (!title || !price || !href) return;
    const fullUrl = resolveSafeHttpUrl(href, 'https://agro-trade.com.ua');
    if (!fullUrl || seenUrls.has(fullUrl)) return;
    seenUrls.add(fullUrl);

    const cardExtraText = card.find('.pr-module-attributes-item, .pr-module-item-desc, .caption').text().replace(/\s+/g, ' ').trim();
    const { packAmount, packUnit, explicitPackFound } = parsePackFromText(
      title,
      href,
      cardExtraText || card.text()
    );
    offers.push(
      buildOffer({
        rawTitle: title,
        price,
        packAmount,
        packUnit,
        sourceId: 'agro-trade',
        sourceName: 'Agro-Trade',
        sourceUrl: fullUrl,
        inStock: !stockText.includes('немає') && !stockText.includes('нет'),
        catalogProductNames,
        packInferred: !explicitPackFound,
      })
    );
  });

  return offers;
}

export async function scrapeAgroTrade(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedPriceOffer[]> {
  if (query && query.trim()) {
    const searchUrl = `https://agro-trade.com.ua/index.php?route=product/search&search=${encodeURIComponent(
      query.trim()
    )}`;
    const { html } = await fetchSafeHtml(searchUrl);
    return parseAgroTradeHtml(html, catalogProductNames);
  }

  const urls = [
    'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/insekticidy/',
    'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/insekticidy/?page=2',
    'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/fungicidy/',
    'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/fungicidy/?page=2',
    'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/gerbicidy/',
    'https://agro-trade.com.ua/sredstva-zashchity-rasteniy/protraviteli/',
  ];

  const results = await Promise.allSettled(urls.map((u) => fetchSafeHtml(u)));
  const merged = new Map<string, ScrapedPriceOffer>();

  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const offer of parseAgroTradeHtml(r.value.html, catalogProductNames)) {
      if (!merged.has(offer.sourceUrl)) merged.set(offer.sourceUrl, offer);
    }
  }
  return Array.from(merged.values());
}

function parseAgriksHtml(
  html: string,
  catalogProductNames: string[]
): ScrapedPriceOffer[] {
  const $ = cheerio.load(html);
  const offers: ScrapedPriceOffer[] = [];
  const seen = new Set<string>();

  $('.ut2-gl__body').each((_, el) => {
    const card = $(el);
    const link = card.find('a.product-title').first();
    const imgAlt = card.find('img.ty-pict').first().attr('alt') || '';
    const title = link.text().trim() || imgAlt.trim();
    const href = link.attr('href') || card.find('a.product_icon_lnk').attr('href') || '';
    const priceText = card.find('.ty-price-num').first().text().trim();
    const price = parsePriceNumber(priceText);
    if (!title || !price || !href) return;

    const fullUrl = resolveSafeHttpUrl(href, 'https://agriks.com.ua');
    if (!fullUrl || seen.has(fullUrl)) return;
    seen.add(fullUrl);

    const { packAmount, packUnit, explicitPackFound } = parsePackFromText(`${title} ${imgAlt}`, href);
    offers.push(
      buildOffer({
        rawTitle: title,
        price,
        packAmount,
        packUnit,
        sourceId: 'agriks',
        sourceName: 'Agriks',
        sourceUrl: fullUrl,
        inStock: true,
        catalogProductNames,
        packInferred: !explicitPackFound,
      })
    );
  });

  return offers;
}

export async function scrapeAgriks(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedPriceOffer[]> {
  if (query && query.trim()) {
    const searchUrl = `https://agriks.com.ua/?subcats=Y&pcode_from_q=Y&pshort=Y&pfull=Y&pname=Y&pkeywords=Y&search_performed=Y&q=${encodeURIComponent(
      query.trim()
    )}&dispatch=products.search`;
    const { html } = await fetchSafeHtml(searchUrl);
    return parseAgriksHtml(html, catalogProductNames);
  }

  const urls = [
    'https://agriks.com.ua/insekticidy/',
    'https://agriks.com.ua/fungicidy/',
    'https://agriks.com.ua/gerbicidy/',
  ];
  const results = await Promise.allSettled(urls.map((u) => fetchSafeHtml(u)));
  const merged = new Map<string, ScrapedPriceOffer>();
  let firstError: unknown = null;
  let fulfilledCount = 0;
  for (const r of results) {
    if (r.status !== 'fulfilled') {
      if (!firstError) firstError = r.reason;
      continue;
    }
    fulfilledCount++;
    for (const o of parseAgriksHtml(r.value.html, catalogProductNames)) {
      if (!merged.has(o.sourceUrl)) merged.set(o.sourceUrl, o);
    }
  }
  if (fulfilledCount === 0 && firstError) {
    throw firstError instanceof Error ? firstError : new Error(String(firstError));
  }
  return Array.from(merged.values());
}

function parseFermerCenterHtml(
  html: string,
  catalogProductNames: string[]
): ScrapedPriceOffer[] {
  const $ = cheerio.load(html);
  const offers: ScrapedPriceOffer[] = [];
  const seen = new Set<string>();

  $('.item_prod, .product-layout, .product-thumb').each((_, el) => {
    const card = $(el);
    const link = card.find('a.link, .name a, .product-name a, .caption a, h4 a').first();
    const title = link.text().trim();
    const href = link.attr('href') || '';
    const priceNode = card.find('.new-price, .price-new, .price').first().clone();
    priceNode.find('del, s, .old-price, .price-old').remove();
    const priceText = priceNode.text().trim();
    const price = parsePriceNumber(priceText);
    if (!title || !price || !href) return;

    const fullUrl = resolveSafeHttpUrl(href, 'https://fermercenter.com');
    if (!fullUrl || seen.has(fullUrl)) return;
    seen.add(fullUrl);

    const { packAmount, packUnit, explicitPackFound } = parsePackFromText(title, href, card.text());
    offers.push(
      buildOffer({
        rawTitle: title,
        price,
        packAmount,
        packUnit,
        sourceId: 'fermercenter',
        sourceName: 'Фермер Центр',
        sourceUrl: fullUrl,
        inStock: !card.find('.zero-price-disabled').length,
        catalogProductNames,
        packInferred: !explicitPackFound,
      })
    );
  });

  return offers;
}

export async function scrapeFermerCenter(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedPriceOffer[]> {
  if (query && query.trim()) {
    try {
      const searchUrl = `https://fermercenter.com/ua/index.php?route=product/search&search=${encodeURIComponent(
        query.trim()
      )}`;
      const { html } = await fetchSafeHtml(searchUrl);
      return parseFermerCenterHtml(html, catalogProductNames);
    } catch {
      return [];
    }
  }

  const urls = [
    'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/insect/',
    'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/insect/page-2',
    'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/fungi/',
    'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/fungi/page-2',
    'https://fermercenter.com/ua/sredstva-zashchity-rasteniy/herbicidu/',
  ];
  const results = await Promise.allSettled(urls.map((u) => fetchSafeHtml(u)));
  const merged = new Map<string, ScrapedPriceOffer>();
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const o of parseFermerCenterHtml(r.value.html, catalogProductNames)) {
      if (!merged.has(o.sourceUrl)) merged.set(o.sourceUrl, o);
    }
  }
  return Array.from(merged.values());
}

function parseHectareHtml(
  html: string,
  catalogProductNames: string[],
  pageUrl = 'https://hectare.ua/internet-magazin/zasobi-zakhistu-roslin'
): ScrapedPriceOffer[] {
  const $ = cheerio.load(html);
  const offers: ScrapedPriceOffer[] = [];
  const seen = new Set<string>();

  const pushOffer = (params: {
    title: string;
    price: number;
    href: string;
    extraText?: string;
    inStock?: boolean;
  }) => {
    const cleanTitle = params.title.replace(/\s+/g, ' ').trim();
    if (!cleanTitle || !params.price || params.price <= 0) return;
    const fullUrl = resolveSafeHttpUrl(params.href || pageUrl, 'https://hectare.ua') || pageUrl;
    const dedupeKey = `${fullUrl}::${cleanTitle.toLowerCase()}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const { packAmount, packUnit, explicitPackFound } = parsePackFromText(
      cleanTitle,
      fullUrl,
      params.extraText
    );
    offers.push(
      buildOffer({
        rawTitle: cleanTitle,
        price: params.price,
        packAmount,
        packUnit,
        sourceId: 'hectare',
        sourceName: 'Hectare (Гектар)',
        sourceUrl: fullUrl,
        inStock: params.inStock ?? true,
        catalogProductNames,
        packInferred: !explicitPackFound,
      })
    );
  };

  // 1. Parse JSON-LD structured Product / ItemList data if present
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).html();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson);
      const nodes: Record<string, unknown>[] = [];
      const collect = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(collect);
          return;
        }
        const rec = node as Record<string, unknown>;
        if (rec['@type'] === 'Product') {
          nodes.push(rec);
        } else if (rec['@type'] === 'ItemList' && Array.isArray(rec.itemListElement)) {
          for (const entry of rec.itemListElement) {
            if (entry && typeof entry === 'object') {
              const entryRec = entry as Record<string, unknown>;
              collect(entryRec.item || entryRec);
            }
          }
        } else if (Array.isArray(rec['@graph'])) {
          collect(rec['@graph']);
        }
      };
      collect(parsed);

      for (const item of nodes) {
        const title = typeof item.name === 'string' ? item.name : '';
        const rawOffers = item.offers;
        const offerObj = (Array.isArray(rawOffers) ? rawOffers[0] : rawOffers) as
          | Record<string, unknown>
          | undefined;
        const price = parsePriceNumber(String(offerObj?.price ?? offerObj?.lowPrice ?? ''));
        if (!title || !price) continue;
        const href =
          (typeof offerObj?.url === 'string' && offerObj.url) ||
          (typeof item.url === 'string' && item.url) ||
          pageUrl;
        const availability = String(offerObj?.availability || '');
        const inStock = !/OutOfStock|Discontinued/i.test(availability);
        pushOffer({
          title,
          price,
          href,
          extraText: typeof item.description === 'string' ? item.description : undefined,
          inStock,
        });
      }
    } catch {
      // ignore invalid JSON-LD blocks
    }
  });

  // 2. Parse catalog product cards
  const cardSelectors = [
    '[itemtype*="schema.org/Product"]',
    '.product-card',
    '.product-item',
    '.catalog-item',
    '.goods-item',
    '.card-product',
    '.item-product',
    '.products-list .item',
    '.catalog-products .item',
  ].join(', ');

  $(cardSelectors).each((_, el) => {
    const card = $(el);
    const link = card
      .find(
        'a.product-title, a.product-name, .product-title a, .product-name a, .title a, .name a, h3 a, h4 a, a[href*="/internet-magazin/"]'
      )
      .filter((__, aEl) => $(aEl).text().trim().length >= 2)
      .first();
    const title =
      link.text().trim() ||
      card.find('[itemprop="name"]').first().text().trim() ||
      card.find('img').first().attr('alt')?.trim() ||
      '';
    const href =
      link.attr('href') ||
      card.find('a[href*="/internet-magazin/"]').first().attr('href') ||
      card.find('a').first().attr('href') ||
      '';

    const priceNode = card
      .find('.price-new, .new-price, .current-price, .product-price, [itemprop="price"], .price')
      .first()
      .clone();
    priceNode.find('del, s, .old-price, .price-old').remove();
    const priceRaw =
      priceNode.attr('content') ||
      card.find('[itemprop="price"]').first().attr('content') ||
      priceNode.text().trim();
    const price = parsePriceNumber(priceRaw);
    if (!title || !price || !href) return;

    const cardText = card.text().replace(/\s+/g, ' ').trim();
    const outOfStock =
      card.find('.out-of-stock, .not-available, .unavailable').length > 0 ||
      /немає\s+в\s+наявності|нет\s+в\s+наличии|відсутній/i.test(cardText);

    pushOffer({
      title,
      price,
      href,
      extraText: cardText,
      inStock: !outOfStock,
    });
  });

  return offers;
}

export async function scrapeHectare(
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedPriceOffer[]> {
  if (query && query.trim()) {
    const searchUrl = `https://hectare.ua/internet-magazin?search=${encodeURIComponent(
      query.trim()
    )}`;
    const { html, finalUrl } = await fetchSafeHtml(searchUrl);
    return parseHectareHtml(html, catalogProductNames, finalUrl);
  }

  const urls = [
    'https://hectare.ua/internet-magazin/fungitsidi',
    'https://hectare.ua/internet-magazin/fungitsidi/2',
    'https://hectare.ua/internet-magazin/insektitsidi',
    'https://hectare.ua/internet-magazin/insektitsidi/2',
    'https://hectare.ua/internet-magazin/gerbitsidi',
    'https://hectare.ua/internet-magazin/gerbitsidi/2',
    'https://hectare.ua/internet-magazin/zasobi-zakhistu-roslin',
  ];
  const results = await Promise.allSettled(urls.map((u) => fetchSafeHtml(u)));
  const merged = new Map<string, ScrapedPriceOffer>();
  let firstError: unknown = null;
  let fulfilledCount = 0;

  for (const r of results) {
    if (r.status !== 'fulfilled') {
      if (!firstError) firstError = r.reason;
      continue;
    }
    fulfilledCount++;
    for (const o of parseHectareHtml(r.value.html, catalogProductNames, r.value.finalUrl)) {
      if (!merged.has(o.sourceUrl)) merged.set(o.sourceUrl, o);
    }
  }

  if (fulfilledCount === 0 && firstError) {
    throw firstError instanceof Error ? firstError : new Error(String(firstError));
  }

  return Array.from(merged.values());
}

export async function scrapeMonitoringSource(
  sourceId: MonitoringSiteInfo['id'],
  query?: string,
  catalogProductNames: string[] = []
): Promise<ScrapedPriceOffer[]> {
  let offers: ScrapedPriceOffer[];
  switch (sourceId) {
    case 'syngenta':
      offers = await scrapeSyngentaStore(query, catalogProductNames);
      break;
    case 'agro-trade':
      offers = await scrapeAgroTrade(query, catalogProductNames);
      break;
    case 'agriks':
      offers = await scrapeAgriks(query, catalogProductNames);
      break;
    case 'fermercenter':
      offers = await scrapeFermerCenter(query, catalogProductNames);
      break;
    case 'hectare':
      offers = await scrapeHectare(query, catalogProductNames);
      break;
    default:
      throw new Error('Невідомий сайт для парсингу.');
  }
  if (!query) {
    await enrichMatchedOfferPacks(offers);
  }
  return offers;
}

export async function scrapeCustomHttpsUrl(
  rawUrl: string,
  catalogProductNames: string[] = []
): Promise<ScrapedPriceOffer[]> {
  const { html, finalUrl } = await fetchSafeHtml(rawUrl);
  const hostname = new URL(finalUrl).hostname.toLowerCase();

  if (hostname.includes('store.syngenta.ua')) {
    const $ = cheerio.load(html);
    if ($('.product').length > 0) {
      const offers: ScrapedPriceOffer[] = [];
      $('.product').each((_, el) => {
        const card = $(el);
        const link = card.find('a.product__title').first();
        const title = link.text().trim();
        const href = link.attr('href') || finalUrl;
        const price = parsePriceNumber(card.find('.product__basket_sum').first().text());
        if (!title || !price) return;
        const fullUrl = resolveSafeHttpUrl(href, 'https://store.syngenta.ua');
        if (!fullUrl) return;
        const { packAmount, packUnit } = parsePackFromText(title, fullUrl);
        offers.push(
          buildOffer({
            rawTitle: title,
            price,
            packAmount,
            packUnit,
            sourceId: 'syngenta',
            sourceName: 'Syngenta Store',
            sourceUrl: fullUrl,
            inStock: true,
            catalogProductNames,
          })
        );
      });
      if (offers.length > 0) return offers;
    }
  }

  if (hostname.includes('agro-trade.com.ua')) {
    const listOffers = parseAgroTradeHtml(html, catalogProductNames);
    if (listOffers.length > 0) return listOffers;
  }
  if (hostname.includes('agriks.com.ua')) {
    const listOffers = parseAgriksHtml(html, catalogProductNames);
    if (listOffers.length > 0) return listOffers;
  }
  if (hostname.includes('fermercenter.com')) {
    const listOffers = parseFermerCenterHtml(html, catalogProductNames);
    if (listOffers.length > 0) return listOffers;
  }
  if (hostname.includes('hectare.ua')) {
    const listOffers = parseHectareHtml(html, catalogProductNames, finalUrl);
    if (listOffers.length > 0) return listOffers;
  }

  // Generic JSON-LD + single product page fallback for any valid https agro site
  const $ = cheerio.load(html);
  const offers: ScrapedPriceOffer[] = [];
  const seen = new Set<string>();

  $('script[type="application/ld+json"]').each((_, el) => {
    const text = $(el).html();
    if (!text) return;
    try {
      const parsed = JSON.parse(text);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (item && item['@type'] === 'Product' && item.name && item.offers) {
          const offerObj = Array.isArray(item.offers) ? item.offers[0] : item.offers;
          const price = Number(offerObj?.price);
          if (Number.isFinite(price) && price > 0) {
            const title = String(item.name);
            const { packAmount, packUnit } = parsePackFromText(`${title} ${item.description || ''}`, finalUrl);
            const key = `${title}-${price}`;
            if (!seen.has(key)) {
              seen.add(key);
              offers.push(
                buildOffer({
                  rawTitle: title,
                  price,
                  packAmount,
                  packUnit,
                  sourceId: hostname,
                  sourceName: hostname,
                  sourceUrl: finalUrl,
                  inStock: true,
                  catalogProductNames,
                })
              );
            }
          }
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  });

  if (offers.length === 0) {
    const h1Title = $('h1').first().text().trim() || $('title').first().text().trim();
    const priceCandidates = [
      $('.pr-product-price-new').first().text(),
      $('.product__basket_sum').first().text(),
      $('.ty-price-num').first().text(),
      $('.price-new, .new-price, [itemprop="price"], .product-price').first().text() ||
        $('[itemprop="price"]').first().attr('content') ||
        '',
    ];
    for (const candidate of priceCandidates) {
      const price = parsePriceNumber(candidate);
      if (price && h1Title) {
        const attrText = $('.pr-module-attributes-item, .ty-product-feature, .product_weight, tr, dt, dd')
          .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
          .get()
          .join(' ');
        const descText = $('#tab1, #content, #tab-description, .description, .product-description')
          .text()
          .replace(/\s+/g, ' ')
          .slice(0, 2000);
        const { packAmount, packUnit, explicitPackFound } = parsePackFromText(
          `${attrText} ${h1Title}`,
          finalUrl,
          `${attrText} ${descText}`
        );
        offers.push(
          buildOffer({
            rawTitle: h1Title,
            price,
            packAmount,
            packUnit,
            sourceId: hostname,
            sourceName: hostname,
            sourceUrl: finalUrl,
            inStock: true,
            catalogProductNames,
            packInferred: !explicitPackFound,
          })
        );
        break;
      }
    }
  }

  return offers;
}

async function enrichMatchedOfferPacks(offers: ScrapedPriceOffer[]): Promise<void> {
  const candidates = offers
    .filter((o) => Boolean(o.matchedProductName) && o.packInferred)
    .slice(0, 32);

  if (candidates.length === 0) return;

  const CONCURRENCY = 8;
  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    const chunk = candidates.slice(i, i + CONCURRENCY);
    await Promise.allSettled(
      chunk.map(async (offer) => {
        try {
          const { html, finalUrl } = await fetchSafeHtml(offer.sourceUrl);
          const $ = cheerio.load(html);
          const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim();
          const attrTexts = $(
            '.pr-module-attributes-item, .ty-product-feature, .product_weight, tr, dt, dd'
          )
            .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
            .get();

          const packAttr = attrTexts.find((txt) =>
            /тарн[ао]\s+одиниц|тарная\s+единица|упаковка|фасовка|фасування|вага|маса|вес|об'?єм/i.test(
              txt
            )
          );
          const descText = $(
            '#tab1, #content, #tab-description, .description, .product-description, .ty-product-block__description'
          )
            .text()
            .replace(/\s+/g, ' ')
            .slice(0, 2000);

          const parsed = parsePackFromText(
            `${packAttr || ''} ${h1}`,
            finalUrl,
            `${attrTexts.join(' ')} ${descText}`
          );

          offer.packAmount = parsed.packAmount;
          offer.packUnit = parsed.packUnit;
          offer.packInferred = !parsed.explicitPackFound;
          const recalc = computeStandardUnitPrice(offer.price, offer.packAmount, offer.packUnit);
          offer.unitPricePerStandard = recalc.unitPricePerStandard;
          offer.standardUnit = recalc.standardUnit;
        } catch {
          // Keep inferred offer if detail page fetch fails
        }
      })
    );
  }
}

export async function monitorProductsAcrossSites(
  productNames: string[],
  sourceIds: MonitoringSiteInfo['id'][] = ['syngenta', 'agro-trade', 'agriks', 'fermercenter', 'hectare'],
  catalogProductNames: string[] = []
): Promise<{
  offers: ScrapedPriceOffer[];
  siteStats: Array<{ sourceId: string; sourceName: string; count: number; error?: string }>;
}> {
  const safeCatalog = catalogProductNames.length > 0 ? catalogProductNames : productNames;
  const siteStats: Array<{ sourceId: string; sourceName: string; count: number; error?: string }> = [];
  const allOffers: ScrapedPriceOffer[] = [];
  const failedBulkSources = new Set<MonitoringSiteInfo['id']>();

  // Step 1: Run bulk catalog crawls across selected sources in parallel
  const bulkJobs = sourceIds.map(async (sourceId) => {
    const meta = MONITORING_SITES.find((s) => s.id === sourceId);
    try {
      const list = await scrapeMonitoringSource(sourceId, undefined, safeCatalog);
      siteStats.push({
        sourceId,
        sourceName: meta?.name || sourceId,
        count: list.length,
      });
      allOffers.push(...list);
    } catch (err) {
      failedBulkSources.add(sourceId);
      siteStats.push({
        sourceId,
        sourceName: meta?.name || sourceId,
        count: 0,
        error: err instanceof Error ? err.message : 'Помилка завантаження',
      });
    }
  });
  await Promise.all(bulkJobs);

  // Step 2: For requested products not yet matched in bulk catalogs, run targeted search queries on healthy search-capable sites
  const matchedSet = new Set(
    allOffers.map((o) => o.matchedProductName).filter((x): x is string => Boolean(x))
  );
  const missingNames = productNames.filter((n) => !matchedSet.has(n)).slice(0, 75);

  const searchSites = sourceIds.filter(
    (id) =>
      !failedBulkSources.has(id) &&
      (id === 'agro-trade' || id === 'agriks' || id === 'fermercenter' || id === 'hectare')
  );
  if (missingNames.length > 0 && searchSites.length > 0) {
    const CONCURRENCY = 6;
    for (let i = 0; i < missingNames.length; i += CONCURRENCY) {
      const chunk = missingNames.slice(i, i + CONCURRENCY);
      await Promise.all(
        chunk.map(async (prodName) => {
          const cleanQuery = prodName.replace(/[®™]/g, '').split(',')[0].trim();
          const ruAlt = cleanQuery.replace(/і/g, 'и').replace(/І/g, 'И').replace(/ї/g, 'и').replace(/є/g, 'е');
          const queriesToTry = ruAlt !== cleanQuery ? [cleanQuery, ruAlt] : [cleanQuery];

          for (const qStr of queriesToTry) {
            let gotInStockMatch = false;
            await Promise.allSettled(
              searchSites.map(async (sid) => {
                const found = await scrapeMonitoringSource(sid, qStr, safeCatalog);
                found.forEach((offer) => {
                  if (!offer.matchedProductName) {
                    offer.matchedProductName = matchCatalogProduct(offer.rawTitle, safeCatalog);
                  }
                  if (offer.matchedProductName && offer.inStock !== false) {
                    gotInStockMatch = true;
                  }
                  allOffers.push(offer);
                });
              })
            );
            if (gotInStockMatch) break;
          }
        })
      );
    }
  }

  // Step 3: Enrich pack size & unit from product detail pages for matched offers where card title omitted pack weight/volume
  await enrichMatchedOfferPacks(allOffers);

  return { offers: allOffers, siteStats };
}
