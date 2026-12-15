import * as cheerio from 'cheerio/slim';
import {
  fetchSafeHtml,
  type MonitoringSiteInfo,
  normalizeForMatch,
  resolveSafeHttpUrl,
} from './priceScraper.ts';
import {
  parseVegetableProductsAcrossSites,
  type ProductCategoryType,
} from './productScraper.ts';

export interface AnalogCandidate {
  productName: string;
  activeIngredient: string;
  manufacturer: string;
  formulation: string;
  productType: ProductCategoryType;
  matchLevel: 'exact' | 'partial';
  matchedTokens: string[];
  packInfo?: string;
  priceHint?: string;
  rateForCrop?: string;
  cropsSummary?: string;
  registeredCrops: string[];
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  inLocalCatalog: boolean;
}

export interface AnalogWebReference {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}

export interface FindAnalogsResult {
  queryProductName: string;
  queryActiveIngredient: string;
  aiTokens: string[];
  analogs: AnalogCandidate[];
  webReferences: AnalogWebReference[];
  sourcesChecked: string[];
}

const EXCLUDED_DOMAINS = ['lnzweb.com', 'lnzweb.ua'];

function isExcludedUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (host.endsWith('.ru') || host.endsWith('.by') || host.endsWith('.su')) return true;
    return EXCLUDED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return true;
  }
}

const UK_TO_LATIN_MAP: Record<string, string> = {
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

function transliterateToSlugTokens(text: string): string[] {
  const lower = text
    .toLowerCase()
    .replace(/[®™©]/g, '')
    .replace(/[^a-zа-яіїєґ0-9\s-]+/g, ' ')
    .trim();

  const words = lower.split(/[\s-]+/).filter((w) => w.length >= 2);
  const variants = new Set<string>();

  for (const w of words) {
    let primary = '';
    for (const ch of w) {
      primary += UK_TO_LATIN_MAP[ch] ?? ch;
    }
    if (primary.length >= 2) {
      variants.add(primary);
      // Common alternative transliterations used on Ukrainian agro sites (g/h, j/y, i/y, ks/x, c/k)
      variants.add(primary.replace(/h/g, 'g'));
      variants.add(primary.replace(/g/g, 'h'));
      variants.add(primary.replace(/ks/g, 'x'));
      variants.add(primary.replace(/ts/g, 'c'));
      variants.add(primary.replace(/y/g, 'i'));
      variants.add(primary.replace(/i/g, 'y'));
    }
  }

  return Array.from(variants).filter((v) => v.length >= 3);
}

export function splitActiveIngredientTokens(rawAi: string): string[] {
  if (!rawAi) return [];
  const cleaned = rawAi
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /(?:,?\s*)\d+(?:[.,]\d+)?\s*(?:г\/л|г\/кг|мг\/кг|мг\/л|мл\/л|%|g\/l|g\/kg|mg\/kg|г|кг)(?=$|\s|,|;|\+|\))/gi,
      ' '
    );
  return cleaned
    .split(/\+|,|;/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 3 && !/^\d+(?:[.,]\d+)?$/.test(p));
}

function normalizeAiTokenForCompare(token: string): string {
  return token
    .toLowerCase()
    .replace(/[іїыи]/g, 'и')
    .replace(/[єеэ]/g, 'е')
    .replace(/-[мm]$/i, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-zа-я0-9]/g, '');
}

function extractFormulationFromTitle(title: string): string {
  const m = title.match(
    /(?:^|[\s,(])(КС|КЕ|ВГ|ВДГ|ЗП|ВП|РК|ВРК|МКС|МД|СЕ|ЕВ|ДК|ТК|РП|Г|SC|EC|WG|WDG|WP|SP|SL|CS|OD|SE|FS)(?=$|[\s.,)/])/i
  );
  if (!m) return '';
  const code = m[1].toUpperCase();
  const syn: Record<string, string> = {
    SC: 'КС',
    EC: 'КЕ',
    WG: 'ВГ',
    WDG: 'ВГ',
    ВДГ: 'ВГ',
    WP: 'ЗП',
    SP: 'ВП',
    SL: 'РК',
    CS: 'МКС',
    OD: 'МД',
    SE: 'СЕ',
    FS: 'ТК',
  };
  return syn[code] || code;
}

function cleanAnalogProductName(rawTitle: string): string {
  return rawTitle
    .replace(/\u00a0/g, ' ')
    .replace(/^(?:фунгіцид|фунгицид|інсектицид|инсектицид|гербіцид|гербицид|інсекто-?акарицид|акарицид)\s+/i, '')
    .replace(/\s*[—–-]\s*(?:фунгіцид|фунгицид|інсектицид|инсектицид|гербіцид|гербицид).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getAnalogMergeKey(name: string): string {
  const withoutFormulation = name
    .replace(/,?\s*(?:КС|КЕ|ВГ|ВДГ|ЗП|ВП|РК|ВРК|МКС|МД|СЕ|ЕВ|ДК|ТК|РП|Г|SC|EC|WG|WDG|WP|SP|SL|CS|OD|SE|FS)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalizeForMatch(withoutFormulation) || normalizeForMatch(name);
}

const CROP_SEARCH_ALIASES: Record<string, RegExp[]> = {
  Томат: [/томат/i, /помідор/i],
  Перець: [/перец/i, /перц/i],
  Капуста: [/капуст/i],
  Цибуля: [/цибул/i],
  Морква: [/моркв/i],
  Гарбузові: [/огір/i, /гарбуз/i, /кабач/i],
  Баклажан: [/баклажан/i],
  Буряк: [/буряк/i],
  Селера: [/селер/i],
  Порей: [/поре/i],
  Дайкон: [/дайкон/i, /редьк/i, /редис/i],
  Часник: [/часник/i],
  Кавун: [/кавун/i],
  Диня: [/дин[яі]/i],
  Картопля: [/картоп/i],
  'Салат Айсберг': [/салат/i],
  Кукурудза: [/кукурудз/i],
};

function extractRateForCropFromText(
  cropsAndRatesText: string,
  cropType?: string
): { rateForCrop?: string; registeredCrops: string[] } {
  const text = cropsAndRatesText.replace(/\s+/g, ' ').trim();
  const registeredCrops: string[] = [];
  for (const [crop, res] of Object.entries(CROP_SEARCH_ALIASES)) {
    if (res.some((re) => re.test(text))) {
      registeredCrops.push(crop);
    }
  }

  let rateForCrop: string | undefined;
  if (cropType && CROP_SEARCH_ALIASES[cropType]) {
    const segments = text.split(/[;\n]/);
    for (const seg of segments) {
      if (CROP_SEARCH_ALIASES[cropType].some((re) => re.test(seg))) {
        const rateMatch = seg.match(
          /(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(?:л\/га|кг\/га|г\/га|мл\/га|л\/т|кг\/т))/i
        );
        if (rateMatch) {
          rateForCrop = rateMatch[1].replace(/\s+/g, ' ').trim();
          break;
        }
      }
    }
  }

  if (!rateForCrop) {
    const anyRate = text.match(
      /(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(?:л\/га|кг\/га|г\/га|мл\/га))/i
    );
    if (anyRate) {
      rateForCrop = anyRate[1].replace(/\s+/g, ' ').trim();
    }
  }

  return { rateForCrop, registeredCrops };
}

// 30-minute sitemap caches to avoid fetching XML sitemaps on every click
interface CachedUrls {
  urls: string[];
  expiresAt: number;
}
const CACHE_TTL_MS = 30 * 60 * 1000;
let agroxAnalogsCache: CachedUrls | null = null;
let agrospravkaPagesCache: CachedUrls | null = null;

async function getAgroxAnalogUrls(): Promise<string[]> {
  if (agroxAnalogsCache && agroxAnalogsCache.expiresAt > Date.now()) {
    return agroxAnalogsCache.urls;
  }
  const { html } = await fetchSafeHtml('https://agrox.com.ua/sitemap-analogs.xml');
  const urls = [...html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  agroxAnalogsCache = { urls, expiresAt: Date.now() + CACHE_TTL_MS };
  return urls;
}

async function getAgrospravkaUrls(): Promise<{ pages: string[] }> {
  const now = Date.now();
  if (agrospravkaPagesCache && agrospravkaPagesCache.expiresAt > now) {
    return { pages: agrospravkaPagesCache.urls };
  }
  const { html } = await fetchSafeHtml('https://agrospravka.com.ua/page-sitemap.xml');
  const urls = [...html.matchAll(/<!\[CDATA\[(https:\/\/[^\]]+)\]\]>/g)].map((m) => m[1]);
  agrospravkaPagesCache = { urls, expiresAt: now + CACHE_TTL_MS };
  return { pages: urls };
}

const GENERIC_BRAND_SUFFIXES = new Set([
  'top', 'super', 'gold', 'hold', 'plus', 'plyus', 'pro', 'extra', 'ekstra',
  'ultra', 'forte', 'maksi', 'maxi', 'duo', 'trio', 'neo', 'new',
]);

function findBestSlugUrlMatches(
  urls: string[],
  rawTerms: string[],
  maxMatches = 2
): string[] {
  const tokens = Array.from(
    new Set(rawTerms.flatMap((term) => transliterateToSlugTokens(term)))
  ).filter((t) => !GENERIC_BRAND_SUFFIXES.has(t));
  if (tokens.length === 0) return [];

  const scored: Array<{ url: string; score: number }> = [];
  for (const url of urls) {
    const slug = url.toLowerCase();
    const slugPath = slug.replace(/^https?:\/\/[^/]+/, '');
    let score = 0;
    for (const tok of tokens) {
      if (tok.length < 4) continue;
      if (new RegExp(`(?:^|[/-])${tok}(?:$|[/-]|-\\d)`).test(slugPath)) {
        score += tok.length >= 5 ? 12 : 8;
      } else if (slugPath.includes(`/${tok}`) || slugPath.includes(`-${tok}`)) {
        score += 5;
      }
    }
    if (score >= 8) {
      scored.push({ url, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxMatches).map((s) => s.url);
}

function parseAgroxAnalogPage(
  html: string,
  pageUrl: string,
  queryProductName: string,
  aiTokens: string[],
  defaultType: ProductCategoryType,
  catalogSet: Set<string>
): AnalogCandidate[] {
  const $ = cheerio.load(html);
  const results: AnalogCandidate[] = [];
  const normQueryName = normalizeForMatch(queryProductName);
  const normAiTokens = aiTokens.map(normalizeAiTokenForCompare).filter(Boolean);

  $('a[href*="/funhitsydy/"], a[href*="/insektytsydy/"], a[href*="/herbitsydy/"]').each(
    (_, el) => {
      const card = $(el);
      const href = card.attr('href') || '';
      if (!href || href.endsWith('/analog') || href.split('/').filter(Boolean).length < 2) {
        return;
      }
      const title = card.find('h3').first().text().replace(/\s+/g, ' ').trim();
      if (!title) return;

      const cleanName = cleanAnalogProductName(title);
      if (normQueryName && normalizeForMatch(cleanName) === normQueryName) {
        return;
      }

      const brand = card.find('span.top-2').first().text().replace(/\s+/g, ' ').trim();
      const categoryText = card.find('span.bottom-2').first().text().toLowerCase();
      let productType: ProductCategoryType = defaultType;
      if (categoryText.includes('інсектицид')) productType = 'insecticide';
      else if (categoryText.includes('гербіцид')) productType = 'herbicide';
      else if (categoryText.includes('фунгіцид')) productType = 'fungicide';

      const aiSpans = card
        .find('div.flex.flex-wrap span')
        .map((__, sp) => $(sp).text().replace(/\s+/g, ' ').trim())
        .get()
        .filter(Boolean);

      const packInfo = card.find('p').first().text().replace(/\s+/g, ' ').trim() || undefined;
      const priceHint =
        card
          .find('div.mt-auto span')
          .first()
          .text()
          .replace(/\s+/g, ' ')
          .trim() || undefined;

      const fullUrl = resolveSafeHttpUrl(href, 'https://agrox.com.ua');
      if (!fullUrl || isExcludedUrl(fullUrl)) return;

      const cardNormAis = aiSpans.map(normalizeAiTokenForCompare);
      const matchedTokens: string[] = [];
      aiTokens.forEach((origTok, idx) => {
        const normOrig = normAiTokens[idx];
        if (
          normOrig &&
          cardNormAis.some(
            (ca) => ca.includes(normOrig) || normOrig.includes(ca)
          )
        ) {
          matchedTokens.push(origTok);
        }
      });

      // Skip unrelated cards when active ingredients were parsed from the card and none overlap
      if (normAiTokens.length > 0 && cardNormAis.length > 0 && matchedTokens.length === 0) {
        return;
      }

      const matchLevel: 'exact' | 'partial' =
        normAiTokens.length <= 1 || matchedTokens.length >= normAiTokens.length
          ? 'exact'
          : 'partial';

      results.push({
        productName: cleanName,
        activeIngredient: aiSpans.length > 0 ? aiSpans.join(' + ') : aiTokens.join(' + '),
        manufacturer: brand,
        formulation: extractFormulationFromTitle(title),
        productType,
        matchLevel,
        matchedTokens: matchedTokens.length > 0 ? matchedTokens : aiTokens,
        packInfo,
        priceHint,
        registeredCrops: [],
        sourceId: 'agrox',
        sourceName: 'Agrox',
        sourceUrl: fullUrl,
        inLocalCatalog: catalogSet.has(getAnalogMergeKey(cleanName)) || catalogSet.has(normalizeForMatch(cleanName)),
      });
    }
  );

  // Deduplicate within page
  const unique = new Map<string, AnalogCandidate>();
  for (const r of results) {
    const k = getAnalogMergeKey(r.productName);
    if (k && !unique.has(k)) {
      unique.set(k, r);
    }
  }
  return Array.from(unique.values());
}

interface AgrospravkaRow {
  productName: string;
  manufacturer: string;
  cropsAndRates: string;
  tokenMatched: string;
  sourceUrl: string;
}

function parseAgrospravkaZzrTable(
  html: string,
  pageUrl: string,
  tokenMatched: string
): AgrospravkaRow[] {
  const $ = cheerio.load(html);
  const rows: AgrospravkaRow[] = [];

  $('table tr').each((_, tr) => {
    const cells = $(tr)
      .find('td')
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (cells.length < 2) return;
    const productName = cleanAnalogProductName(cells[0]);
    if (!productName || productName.length < 2) return;
    const manufacturer = (cells[1] || '')
      .replace(/[«»"]/g, '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s*\([^)]*$/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
    const cropsAndRates = (cells[2] || '').trim();
    rows.push({
      productName,
      manufacturer,
      cropsAndRates,
      tokenMatched,
      sourceUrl: pageUrl,
    });
  });

  return rows;
}

async function searchDuckDuckGoForAnalogs(
  productName: string,
  activeIngredient: string
): Promise<{
  webRefs: AnalogWebReference[];
  discoveredAgroxUrls: string[];
  discoveredAgrospravkaUrls: string[];
}> {
  const firstAi = splitActiveIngredientTokens(activeIngredient)[0] || activeIngredient;
  const query = productName
    ? `аналоги ${productName} ${firstAi}`
    : `діюча речовина ${firstAi} препарати аналоги`;

  const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const { html } = await fetchSafeHtml(searchUrl);
  const $ = cheerio.load(html);

  const webRefs: AnalogWebReference[] = [];
  const discoveredAgroxUrls: string[] = [];
  const discoveredAgrospravkaUrls: string[] = [];
  const seenUrls = new Set<string>();

  $('.result').each((_, el) => {
    const a = $(el).find('.result__a').first();
    const title = a.text().replace(/\s+/g, ' ').trim();
    const rawHref = a.attr('href') || '';
    const snippet = $(el).find('.result__snippet').text().replace(/\s+/g, ' ').trim();
    if (!title || !rawHref) return;

    let realUrl = rawHref;
    try {
      const parsed = new URL(rawHref.startsWith('//') ? `https:${rawHref}` : rawHref);
      realUrl = parsed.searchParams.get('uddg') || parsed.toString();
    } catch {
      return;
    }

    const safeRealUrl = resolveSafeHttpUrl(realUrl, 'https://duckduckgo.com');
    if (!safeRealUrl) return;
    realUrl = safeRealUrl;
    if (isExcludedUrl(realUrl)) return;
    if (seenUrls.has(realUrl)) return;
    seenUrls.add(realUrl);

    let domain = '';
    try {
      domain = new URL(realUrl).hostname.replace(/^www\./, '');
    } catch {
      return;
    }

    if (domain === 'agrox.com.ua' && realUrl.includes('/analog')) {
      discoveredAgroxUrls.push(realUrl);
    } else if (domain === 'agrospravka.com.ua' && realUrl.includes('/zzr-')) {
      discoveredAgrospravkaUrls.push(realUrl);
    }

    webRefs.push({
      title,
      url: realUrl,
      snippet: snippet.slice(0, 240),
      domain,
    });
  });

  return {
    webRefs: webRefs.slice(0, 8),
    discoveredAgroxUrls: discoveredAgroxUrls.slice(0, 2),
    discoveredAgrospravkaUrls: discoveredAgrospravkaUrls.slice(0, 2),
  };
}

export async function findAnalogsOnline(params: {
  productName: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  productType?: ProductCategoryType;
  cropType?: string;
  catalogProductNames?: string[];
}): Promise<FindAnalogsResult> {
  const productName = params.productName.trim();
  const activeIngredient = params.activeIngredient.trim();
  const productType: ProductCategoryType = params.productType || 'fungicide';
  const cropType = params.cropType?.trim();
  const catalogNames = params.catalogProductNames || [];
  const catalogSet = new Set(catalogNames.map((n) => normalizeForMatch(n)));
  const normQueryName = normalizeForMatch(productName);

  const aiTokens = splitActiveIngredientTokens(activeIngredient);
  const effectiveTokens = aiTokens.length > 0 ? aiTokens : [activeIngredient].filter(Boolean);
  const sourcesChecked: string[] = [];

  const withSoftTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Source request timeout')), ms);
      promise.then(
        (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
    });

  // Run Sitemap Discovery + DuckDuckGo Web Search + Monitored Agro Store search in parallel
  const primarySearchToken = effectiveTokens[0] || productName;

  const [agroxUrlsRes, agrospravkaUrlsRes, ddgRes, storeSearchRes] = await Promise.allSettled([
    withSoftTimeout(getAgroxAnalogUrls(), 9000),
    withSoftTimeout(getAgrospravkaUrls(), 9000),
    withSoftTimeout(searchDuckDuckGoForAnalogs(productName, activeIngredient), 9000),
    primarySearchToken.length >= 3
      ? withSoftTimeout(
          parseVegetableProductsAcrossSites({
            query: primarySearchToken,
            sourceIds: ['agriks', 'agro-trade', 'fermercenter'] as MonitoringSiteInfo['id'][],
            catalogProductNames: catalogNames,
            enrichDetails: true,
            maxEnrich: 12,
          }),
          14000
        )
      : Promise.resolve({ candidates: [], siteStats: [] }),
  ]);

  const agroxMatchedUrls = new Set<string>();
  if (agroxUrlsRes.status === 'fulfilled') {
    sourcesChecked.push('Agrox (База аналогів)');
    findBestSlugUrlMatches(agroxUrlsRes.value, [productName], 2).forEach((u) =>
      agroxMatchedUrls.add(u)
    );
  }

  const agrospravkaPagesToFetch = new Map<string, string>(); // url -> token
  if (agrospravkaUrlsRes.status === 'fulfilled') {
    sourcesChecked.push('АгроДовідка (Держреєстр ЗЗР)');
    const zzrUrls = agrospravkaUrlsRes.value.pages.filter((u) => u.includes('/zzr-'));
    for (const tok of effectiveTokens.slice(0, 2)) {
      const hits = findBestSlugUrlMatches(zzrUrls, [tok], 1);
      hits.forEach((u) => {
        if (!agrospravkaPagesToFetch.has(u)) {
          agrospravkaPagesToFetch.set(u, tok);
        }
      });
    }
  }

  let webReferences: AnalogWebReference[] = [];
  if (ddgRes.status === 'fulfilled') {
    sourcesChecked.push('Пошук в інтернеті (DuckDuckGo)');
    webReferences = ddgRes.value.webRefs;
    ddgRes.value.discoveredAgroxUrls.forEach((u) => agroxMatchedUrls.add(u));
    ddgRes.value.discoveredAgrospravkaUrls.forEach((u) => {
      if (!agrospravkaPagesToFetch.has(u)) {
        agrospravkaPagesToFetch.set(u, effectiveTokens[0] || activeIngredient);
      }
    });
  }

  // Fetch discovered Agrox /analog pages and Agrospravka /zzr-* pages in parallel
  const agroxFetchList = Array.from(agroxMatchedUrls).slice(0, 2);
  const agrospravkaFetchList = Array.from(agrospravkaPagesToFetch.entries()).slice(0, 2);

  const [agroxPages, agrospravkaPages] = await Promise.all([
    Promise.allSettled(
      agroxFetchList.map(async (u) => ({
        url: u,
        res: await withSoftTimeout(fetchSafeHtml(u), 9000),
      }))
    ),
    Promise.allSettled(
      agrospravkaFetchList.map(async ([u, tok]) => ({
        url: u,
        token: tok,
        res: await withSoftTimeout(fetchSafeHtml(u), 9000),
      }))
    ),
  ]);

  const mergedByKey = new Map<string, AnalogCandidate>();

  const upsertCandidate = (cand: AnalogCandidate) => {
    const key = getAnalogMergeKey(cand.productName);
    if (!key || key.length < 2) return;
    if (normQueryName && (key === normQueryName || key === getAnalogMergeKey(productName) || key.startsWith(`${normQueryName} `))) {
      return;
    }

    const existing = mergedByKey.get(key);
    if (!existing) {
      mergedByKey.set(key, cand);
      return;
    }

    // Combine matched tokens across multi-AI tables
    const combinedTokens = Array.from(
      new Set([...existing.matchedTokens, ...cand.matchedTokens])
    );
    const matchLevel: 'exact' | 'partial' =
      effectiveTokens.length <= 1 || combinedTokens.length >= effectiveTokens.length
        ? 'exact'
        : existing.matchLevel === 'exact' || cand.matchLevel === 'exact'
          ? 'exact'
          : 'partial';

    mergedByKey.set(key, {
      ...existing,
      activeIngredient:
        cand.activeIngredient.length > existing.activeIngredient.length
          ? cand.activeIngredient
          : existing.activeIngredient,
      manufacturer: existing.manufacturer || cand.manufacturer,
      formulation: existing.formulation || cand.formulation,
      matchLevel,
      matchedTokens: combinedTokens,
      packInfo: existing.packInfo || cand.packInfo,
      priceHint: existing.priceHint || cand.priceHint,
      rateForCrop: existing.rateForCrop || cand.rateForCrop,
      cropsSummary: existing.cropsSummary || cand.cropsSummary,
      registeredCrops: Array.from(
        new Set([...existing.registeredCrops, ...cand.registeredCrops])
      ),
      // Prefer Agrox or Agro-Trade/Agriks direct product link over generic AI table if present
      sourceId: existing.sourceId === 'agrox' ? existing.sourceId : cand.sourceId,
      sourceName: existing.sourceId === 'agrox' ? existing.sourceName : cand.sourceName,
      sourceUrl: existing.sourceId === 'agrox' ? existing.sourceUrl : cand.sourceUrl,
      inLocalCatalog: existing.inLocalCatalog || cand.inLocalCatalog,
    });
  };

  // 1. Add Agrox parsed analogs
  for (const r of agroxPages) {
    if (r.status !== 'fulfilled') continue;
    const items = parseAgroxAnalogPage(
      r.value.res.html,
      r.value.url,
      productName,
      effectiveTokens,
      productType,
      catalogSet
    );
    items.forEach(upsertCandidate);
  }

  // 2. Add Agrospravka State Register rows (merging multi-component hits!)
  const rowsByProductKey = new Map<string, AgrospravkaRow[]>();
  for (const r of agrospravkaPages) {
    if (r.status !== 'fulfilled') continue;
    const rows = parseAgrospravkaZzrTable(
      r.value.res.html,
      r.value.url,
      r.value.token
    );
    rows.forEach((row) => {
      const k = normalizeForMatch(row.productName);
      if (!k) return;
      const list = rowsByProductKey.get(k) || [];
      list.push(row);
      rowsByProductKey.set(k, list);
    });
  }

  rowsByProductKey.forEach((rows) => {
    const first = rows[0];
    const matchedTokens = Array.from(new Set(rows.map((r) => r.tokenMatched)));
    const combinedCropsText = rows
      .map((r) => r.cropsAndRates)
      .filter(Boolean)
      .join('; ');
    const { rateForCrop, registeredCrops } = extractRateForCropFromText(
      combinedCropsText,
      cropType
    );

    const matchLevel: 'exact' | 'partial' =
      effectiveTokens.length <= 1 || matchedTokens.length >= effectiveTokens.length
        ? 'exact'
        : 'partial';

    upsertCandidate({
      productName: first.productName,
      activeIngredient: matchedTokens.join(' + '),
      manufacturer: first.manufacturer,
      formulation: extractFormulationFromTitle(first.productName),
      productType,
      matchLevel,
      matchedTokens,
      rateForCrop,
      cropsSummary: combinedCropsText ? combinedCropsText.slice(0, 180) : undefined,
      registeredCrops,
      sourceId: 'agrospravka',
      sourceName: 'АгроДовідка (Держреєстр)',
      sourceUrl: first.sourceUrl,
      inLocalCatalog: catalogSet.has(normalizeForMatch(first.productName)),
    });
  });

  // 3. Add direct Ukrainian agro store search matches (verified by AI token)
  if (storeSearchRes.status === 'fulfilled') {
    sourcesChecked.push('Agriks / Agro-Trade / Фермер Центр');
    const normQueryTokens = effectiveTokens.map(normalizeAiTokenForCompare).filter(Boolean);
    for (const c of storeSearchRes.value.candidates) {
      const candAiNorm = normalizeAiTokenForCompare(c.activeIngredient || '');
      const matchedTokens = effectiveTokens.filter((_, idx) => {
        const nt = normQueryTokens[idx];
        return nt && candAiNorm.includes(nt);
      });
      if (candAiNorm && matchedTokens.length === 0) continue;

      const matchLevel: 'exact' | 'partial' =
        effectiveTokens.length <= 1 || matchedTokens.length >= effectiveTokens.length
          ? 'exact'
          : 'partial';

      const cleanStoreName = cleanAnalogProductName(c.productName);
      const validStoreRate =
        c.rateField && !/^(?:[5-9]\d|[1-9]\d{2,})\s*л\/га/i.test(c.rateField.trim())
          ? c.rateField
          : undefined;

      upsertCandidate({
        productName: cleanStoreName,
        activeIngredient: c.activeIngredient || effectiveTokens.join(' + '),
        manufacturer: c.manufacturer || '',
        formulation: c.formulation || extractFormulationFromTitle(c.productName),
        productType: c.productType || productType,
        matchLevel,
        matchedTokens: matchedTokens.length > 0 ? matchedTokens : effectiveTokens,
        rateForCrop: validStoreRate,
        registeredCrops: c.suggestedCrops || [],
        sourceId: c.sourceId,
        sourceName: c.sourceName,
        sourceUrl: c.sourceUrl,
        inLocalCatalog:
          catalogSet.has(getAnalogMergeKey(cleanStoreName)) ||
          catalogSet.has(normalizeForMatch(cleanStoreName)),
      });
    }
  }

  // Rank candidates
  const analogs = Array.from(mergedByKey.values()).sort((a, b) => {
    if (a.matchLevel !== b.matchLevel) return a.matchLevel === 'exact' ? -1 : 1;
    const aHasCrop = cropType && a.registeredCrops.includes(cropType) ? 1 : 0;
    const bHasCrop = cropType && b.registeredCrops.includes(cropType) ? 1 : 0;
    if (aHasCrop !== bHasCrop) return bHasCrop - aHasCrop;
    const aScore = (a.priceHint ? 2 : 0) + (a.rateForCrop ? 2 : 0) + (a.manufacturer ? 1 : 0);
    const bScore = (b.priceHint ? 2 : 0) + (b.rateForCrop ? 2 : 0) + (b.manufacturer ? 1 : 0);
    if (aScore !== bScore) return bScore - aScore;
    return a.productName.localeCompare(b.productName, 'uk');
  });

  return {
    queryProductName: productName,
    queryActiveIngredient: activeIngredient,
    aiTokens: effectiveTokens,
    analogs: analogs.slice(0, 60),
    webReferences,
    sourcesChecked,
  };
}
