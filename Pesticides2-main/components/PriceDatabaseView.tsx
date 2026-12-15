import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CustomProductEntry,
  MonitoringSiteInfo,
  PriceCurrency,
  PricePackUnit,
  ProductPriceEntry,
  ScrapedPriceOffer,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { getCatalogCompatibilityMetadata } from '../services/compatibilityService';
import { getUnifiedCatalogProducts } from '../services/productCatalogService';
import { SaveProductPriceInput } from '../services/priceDbService';
import {
  computeNormalizedUnitPrice,
  convertMismatchedPackUnit,
  findProductPriceEntry,
  formatMoney,
  getCurrencySymbol,
  getExpectedStandardUnitForProduct,
  isPackUnitMismatched,
} from '../services/priceCalculationService';
import {
  fetchMonitoringSources,
  monitorAllSites,
  parseCustomPriceUrl,
  scrapeSourcePrices,
} from '../services/priceMonitoringApi';
import CollapsibleInfo from './CollapsibleInfo';
import { getSafeExternalHref } from '../utils/safeUrl';

interface PriceDatabaseViewProps {
  productPrices: ProductPriceEntry[];
  customProducts?: CustomProductEntry[];
  firebaseUser: User | null;
  isLoading: boolean;
  dbError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  onSaveProductPrice: (input: SaveProductPriceInput, existingId?: string) => Promise<void>;
  onSaveProductPricesBatch: (items: SaveProductPriceInput[]) => Promise<number>;
  onDeleteProductPrice: (priceId: string) => Promise<void>;
  highlightProducts?: string[];
  onBackToPlan?: () => void;
}

const DEFAULT_MONITORING_SITES: MonitoringSiteInfo[] = [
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

interface ParsedOfferSelection {
  offerKey: string;
  offer: ScrapedPriceOffer;
  assignedProductName: string;
  selected: boolean;
}

const PACK_UNITS: PricePackUnit[] = ['л', 'кг', 'г', 'мл'];
const CURRENCIES: PriceCurrency[] = ['UAH', 'USD', 'EUR'];

const PriceDatabaseView: React.FC<PriceDatabaseViewProps> = ({
  productPrices,
  customProducts = [],
  firebaseUser,
  isLoading,
  dbError,
  onSignInGoogle,
  onSaveProductPrice,
  onSaveProductPricesBatch,
  onDeleteProductPrice,
  highlightProducts = [],
  onBackToPlan,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const catalog = useMemo(
    () => getCatalogCompatibilityMetadata(customProducts).allProducts,
    [customProducts]
  );
  const unifiedCatalog = useMemo(
    () => getUnifiedCatalogProducts(customProducts),
    [customProducts]
  );
  const expectedUnitMap = useMemo(() => {
    const map = new Map<string, 'кг' | 'л'>();
    unifiedCatalog.forEach((item) => {
      const expected = getExpectedStandardUnitForProduct(
        item.productName,
        [item.rateField, item.rateHome],
        item.formulation
      );
      if (expected) {
        map.set(item.productName.trim().toLowerCase(), expected);
      }
    });
    return map;
  }, [unifiedCatalog]);
  const catalogNames = useMemo(() => catalog.map((c) => c.productName), [catalog]);
  const highlightSet = useMemo(
    () => new Set(highlightProducts.map((n) => n.trim().toLowerCase())),
    [highlightProducts]
  );

  const [sites, setSites] = useState<MonitoringSiteInfo[]>(DEFAULT_MONITORING_SITES);
  const [siteStatsMap, setSiteStatsMap] = useState<
    Record<string, { count: number; error?: string; updatedAt?: string }>
  >({});

  // Filtering & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'priced' | 'missing' | 'plan'>(
    highlightProducts.length > 0 ? 'plan' : 'all'
  );
  const [typeFilter, setTypeFilter] = useState<'all' | 'fungicide' | 'insecticide' | 'herbicide'>('all');

  useEffect(() => {
    if (highlightProducts.length > 0) {
      setPriceFilter('plan');
    }
  }, [highlightProducts]);

  useEffect(() => {
    void fetchMonitoringSources()
      .then((list) => {
        if (list.length > 0) setSites(list);
      })
      .catch(() => {
        // Fallback to built-in default sites list silently
      });
  }, []);

  // Scraping state
  const [isMonitoringAll, setIsMonitoringAll] = useState(false);
  const [scrapingSourceId, setScrapingSourceId] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState('');
  const [isParsingUrl, setIsParsingUrl] = useState(false);
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [scrapeNotice, setScrapeNotice] = useState<string | null>(null);

  // Parsed offers review queue
  const [parsedSelections, setParsedSelections] = useState<ParsedOfferSelection[]>([]);
  const [showUnmatchedOffers, setShowUnmatchedOffers] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);

  // Inline product row editing & per-product live search
  const [editingProductName, setEditingProductName] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editPackAmount, setEditPackAmount] = useState('1');
  const [editPackUnit, setEditPackUnit] = useState<PricePackUnit>('л');
  const [editCurrency, setEditCurrency] = useState<PriceCurrency>('UAH');
  const [editSourceUrl, setEditSourceUrl] = useState('');
  const [editSourceName, setEditSourceName] = useState('');
  const [isSavingRow, setIsSavingRow] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  // Manual quick-add modal/drawer
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);
  const [manualProductName, setManualProductName] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualPackAmount, setManualPackAmount] = useState('1');
  const [manualPackUnit, setManualPackUnit] = useState<PricePackUnit>('л');
  const [manualCurrency, setManualCurrency] = useState<PriceCurrency>('UAH');
  const [manualSourceName, setManualSourceName] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  // Per-product store comparison lookup
  const [searchingProduct, setSearchingProduct] = useState<string | null>(null);
  const [productLookupOffers, setProductLookupOffers] = useState<{
    productName: string;
    offers: ScrapedPriceOffer[];
    error?: string;
  } | null>(null);

  const [isFixingUnits, setIsFixingUnits] = useState(false);

  // Catalog + custom priced entries not in catalog
  const allRows = useMemo(() => {
    const map = new Map<
      string,
      {
        productName: string;
        activeIngredient: string;
        manufacturer: string;
        type: 'fungicide' | 'insecticide' | 'herbicide';
        priceEntry?: ProductPriceEntry;
        inCurrentPlan: boolean;
        expectedUnit: 'кг' | 'л' | null;
        hasUnitMismatch: boolean;
      }
    >();

    catalog.forEach((item) => {
      const key = item.productName.trim().toLowerCase();
      const priceEntry = findProductPriceEntry(item.productName, productPrices);
      const expectedUnit = expectedUnitMap.get(key) || null;
      const hasUnitMismatch = Boolean(
        priceEntry && isPackUnitMismatched(priceEntry.packUnit, expectedUnit)
      );
      map.set(key, {
        productName: item.productName,
        activeIngredient: item.activeIngredient,
        manufacturer: item.manufacturer,
        type: item.type,
        priceEntry,
        inCurrentPlan: highlightSet.has(key),
        expectedUnit,
        hasUnitMismatch,
      });
    });

    productPrices.forEach((p) => {
      const key = p.productName.trim().toLowerCase();
      if (!map.has(key)) {
        const expectedUnit = expectedUnitMap.get(key) || null;
        map.set(key, {
          productName: p.productName,
          activeIngredient: '',
          manufacturer: p.sourceName || '-',
          type: 'fungicide',
          priceEntry: p,
          inCurrentPlan: highlightSet.has(key),
          expectedUnit,
          hasUnitMismatch: isPackUnitMismatched(p.packUnit, expectedUnit),
        });
      }
    });

    return Array.from(map.values());
  }, [catalog, productPrices, highlightSet, expectedUnitMap]);

  const mismatchedRows = useMemo(
    () => allRows.filter((r) => r.hasUnitMismatch && r.priceEntry && r.expectedUnit),
    [allRows]
  );

  const stats = useMemo(() => {
    const pricedCount = allRows.filter((r) => Boolean(r.priceEntry)).length;
    const missingCount = allRows.length - pricedCount;
    return {
      total: allRows.length,
      priced: pricedCount,
      missing: missingCount,
      sitesCount: sites.length,
    };
  }, [allRows, sites.length]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allRows.filter((row) => {
      if (priceFilter === 'priced' && !row.priceEntry) return false;
      if (priceFilter === 'missing' && row.priceEntry) return false;
      if (priceFilter === 'plan' && !row.inCurrentPlan) return false;
      if (typeFilter !== 'all' && row.type !== typeFilter) return false;
      if (q) {
        const hay = `${row.productName} ${row.activeIngredient} ${row.manufacturer}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, searchTerm, priceFilter, typeFilter]);

  const normalizeOfferWithExpectedUnit = (offer: ScrapedPriceOffer): ScrapedPriceOffer => {
    if (!offer.matchedProductName) return offer;
    const expected = expectedUnitMap.get(offer.matchedProductName.trim().toLowerCase()) || null;
    if (!expected || !isPackUnitMismatched(offer.packUnit, expected)) return offer;
    // Only auto-adjust if pack wasn't explicitly written with opposite units in title (or server inferred it)
    const explicitVolumeInTitle = /\d\s*(?:л|мл|l|ml)(?=$|[\s.,);/\-])/i.test(offer.rawTitle);
    const explicitMassInTitle = /\d\s*(?:кг|г|kg|g)(?=$|[\s.,);/\-])/i.test(offer.rawTitle);
    if ((offer.packInferred || (!explicitVolumeInTitle && !explicitMassInTitle))) {
      const fixedUnit = convertMismatchedPackUnit(offer.packUnit, expected);
      const norm = computeNormalizedUnitPrice(offer.price, offer.packAmount, fixedUnit);
      return {
        ...offer,
        packUnit: fixedUnit,
        unitPricePerStandard: norm.pricePerStandard,
        standardUnit: norm.standardUnit,
      };
    }
    return offer;
  };

  const hydrateParsedOffers = (offers: ScrapedPriceOffer[]) => {
    // Keep best (in-stock + matching unit dimension + lowest standard unit price) selection auto-checked per catalog product
    const normalizedOffers = offers.map(normalizeOfferWithExpectedUnit);
    const bestPerProduct = new Map<string, string>();
    const sorted = [...normalizedOffers].sort((a, b) => {
      const stockScore = (b.inStock ? 1 : 0) - (a.inStock ? 1 : 0);
      if (stockScore !== 0) return stockScore;
      const aExp = a.matchedProductName
        ? expectedUnitMap.get(a.matchedProductName.trim().toLowerCase()) || null
        : null;
      const bExp = b.matchedProductName
        ? expectedUnitMap.get(b.matchedProductName.trim().toLowerCase()) || null
        : null;
      const aMatchScore = isPackUnitMismatched(a.packUnit, aExp) ? 0 : 1;
      const bMatchScore = isPackUnitMismatched(b.packUnit, bExp) ? 0 : 1;
      if (aMatchScore !== bMatchScore) return bMatchScore - aMatchScore;
      return a.unitPricePerStandard - b.unitPricePerStandard;
    });

    const list: ParsedOfferSelection[] = sorted.map((offer, idx) => {
      const key = `${offer.sourceId}_${idx}_${offer.sourceUrl}`;
      const matched = offer.matchedProductName || '';
      let autoSelect = false;
      if (matched && !bestPerProduct.has(matched)) {
        bestPerProduct.set(matched, key);
        autoSelect = true;
      }
      return {
        offerKey: key,
        offer,
        assignedProductName: matched,
        selected: autoSelect,
      };
    });

    setParsedSelections(list);
    setShowUnmatchedOffers(list.every((i) => !i.assignedProductName));
  };

  const handleMonitorAll = async (onlyMissing: boolean) => {
    setIsMonitoringAll(true);
    setScrapeError(null);
    setScrapeNotice(null);
    try {
      const targetNames = onlyMissing
        ? allRows.filter((r) => !r.priceEntry).map((r) => r.productName)
        : catalogNames;

      if (onlyMissing && targetNames.length === 0) {
        setScrapeNotice(isUk ? 'Усі препарати з каталогу вже мають ціну.' : 'All catalog products already have prices.');
        setIsMonitoringAll(false);
        return;
      }

      const result = await monitorAllSites(targetNames, catalogNames);
      const offers = Array.isArray(result?.offers) ? result.offers : [];
      const siteStats = Array.isArray(result?.siteStats) ? result.siteStats : [];
      const updatedAtLabel = new Date(result?.scrapedAt || Date.now()).toLocaleTimeString(
        isUk ? 'uk-UA' : 'en-US',
        {
          hour: '2-digit',
          minute: '2-digit',
        }
      );
      const nextStats: Record<string, { count: number; error?: string; updatedAt?: string }> = {};
      siteStats.forEach((st) => {
        nextStats[st.sourceId] = {
          count: st.count,
          error: st.error,
          updatedAt: updatedAtLabel,
        };
      });
      setSiteStatsMap((prev) => ({ ...prev, ...nextStats }));
      hydrateParsedOffers(offers);
      const matchedCount = new Set(
        offers.map((o) => o.matchedProductName).filter(Boolean)
      ).size;
      setScrapeNotice(
        isUk
          ? `Знайдено ${offers.length} товарних пропозицій; зіставлено з ${matchedCount} препаратами каталогу.`
          : `Found ${offers.length} listings matched to ${matchedCount} catalog products.`
      );
    } catch (err) {
      setScrapeError(err instanceof Error ? err.message : 'Помилка моніторингу сайтів.');
    } finally {
      setIsMonitoringAll(false);
    }
  };

  const handleScrapeSingleSite = async (sourceId: MonitoringSiteInfo['id']) => {
    setScrapingSourceId(sourceId);
    setScrapeError(null);
    setScrapeNotice(null);
    try {
      const result = await scrapeSourcePrices(sourceId, catalogNames);
      const offers = Array.isArray(result?.offers) ? result.offers : [];
      const updatedAt = new Date(result?.scrapedAt || Date.now()).toLocaleTimeString(
        isUk ? 'uk-UA' : 'en-US',
        {
          hour: '2-digit',
          minute: '2-digit',
        }
      );
      const offersCount = offers.length;
      setSiteStatsMap((prev) => ({
        ...prev,
        [sourceId]: {
          count: offersCount,
          updatedAt,
        },
      }));
      hydrateParsedOffers(offers);
      const matchedCount = new Set(
        offers.map((o) => o.matchedProductName).filter(Boolean)
      ).size;
      setScrapeNotice(
        isUk
          ? `Отримано ${offersCount} позицій; зіставлено з ${matchedCount} препаратами каталогу.`
          : `Loaded ${offersCount} listings (${matchedCount} matched).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Помилка парсингу сайту.';
      setSiteStatsMap((prev) => ({ ...prev, [sourceId]: { count: 0, error: msg } }));
      setScrapeError(msg);
    } finally {
      setScrapingSourceId(null);
    }
  };

  const handleParseCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim()) return;
    setIsParsingUrl(true);
    setScrapeError(null);
    setScrapeNotice(null);
    try {
      const res = await parseCustomPriceUrl(customUrl.trim(), catalogNames);
      const offers = Array.isArray(res?.offers) ? res.offers : [];
      if (offers.length === 0) {
        setScrapeError(
          isUk
            ? 'На вказаній сторінці не вдалося автоматично розпізнати ціну товару.'
            : 'Could not extract structured product pricing from this URL.'
        );
      } else {
        hydrateParsedOffers(offers);
        setScrapeNotice(
          isUk
            ? `Розпізнано ${offers.length} позицій зі сторінки.`
            : `Extracted ${offers.length} offers from URL.`
        );
      }
    } catch (err) {
      setScrapeError(err instanceof Error ? err.message : 'Помилка завантаження URL.');
    } finally {
      setIsParsingUrl(false);
    }
  };

  const handleSearchSingleProductOnline = async (productName: string) => {
    if (searchingProduct === productName) {
      setSearchingProduct(null);
      return;
    }
    setSearchingProduct(productName);
    setProductLookupOffers(null);
    try {
      const result = await monitorAllSites([productName], [productName]);
      const offers = Array.isArray(result?.offers) ? result.offers : [];
      const queryTokens = productName
        .toLowerCase()
        .replace(/[®™©]/g, '')
        .split(/[\s,]+/)
        .filter((w) => w.length >= 4);
      const expectedForProduct = expectedUnitMap.get(productName.trim().toLowerCase()) || null;
      const relevant = offers
        .filter((o) => {
          if (o.matchedProductName) return true;
          const tLower = o.rawTitle.toLowerCase();
          return queryTokens.some((tok) => tLower.includes(tok));
        })
        .map((o) =>
          normalizeOfferWithExpectedUnit(
            o.matchedProductName ? o : { ...o, matchedProductName: productName }
          )
        )
        .sort((a, b) => {
          const aMatchScore = isPackUnitMismatched(a.packUnit, expectedForProduct) ? 0 : 1;
          const bMatchScore = isPackUnitMismatched(b.packUnit, expectedForProduct) ? 0 : 1;
          if (aMatchScore !== bMatchScore) return bMatchScore - aMatchScore;
          return a.unitPricePerStandard - b.unitPricePerStandard;
        });

      setProductLookupOffers({
        productName,
        offers: relevant.slice(0, 15),
      });
    } catch (err) {
      setProductLookupOffers({
        productName,
        offers: [],
        error: err instanceof Error ? err.message : 'Помилка пошуку на сайтах.',
      });
    } finally {
      setSearchingProduct(null);
    }
  };

  const handleApplySingleScrapedOffer = async (productName: string, offer: ScrapedPriceOffer) => {
    const existing = findProductPriceEntry(productName, productPrices);
    await onSaveProductPrice(
      {
        productName,
        price: offer.price,
        currency: 'UAH',
        packAmount: offer.packAmount,
        packUnit: offer.packUnit,
        sourceType: 'parsed',
        sourceName: offer.sourceName,
        sourceUrl: offer.sourceUrl,
        matchedTitle: offer.rawTitle,
      },
      existing?.id
    );
    setProductLookupOffers(null);
  };

  const selectedOffersToSave = useMemo(
    () => parsedSelections.filter((s) => s.selected && s.assignedProductName.trim().length > 0),
    [parsedSelections]
  );

  const visibleParsedSelections = useMemo(
    () => (showUnmatchedOffers ? parsedSelections : parsedSelections.filter((s) => Boolean(s.assignedProductName))),
    [parsedSelections, showUnmatchedOffers]
  );

  const handleSaveSelectedBatch = async () => {
    if (selectedOffersToSave.length === 0) return;
    setIsSavingBatch(true);
    setScrapeError(null);
    try {
      const items: SaveProductPriceInput[] = selectedOffersToSave.map((sel) => ({
        productName: sel.assignedProductName.trim(),
        price: sel.offer.price,
        currency: 'UAH',
        packAmount: sel.offer.packAmount,
        packUnit: sel.offer.packUnit,
        sourceType: 'parsed',
        sourceName: sel.offer.sourceName,
        sourceUrl: sel.offer.sourceUrl,
        matchedTitle: sel.offer.rawTitle,
      }));
      const savedCount = await onSaveProductPricesBatch(items);
      setScrapeNotice(
        isUk
          ? `Успішно збережено ${savedCount} цін у базу даних!`
          : `Saved ${savedCount} product prices to database.`
      );
      setParsedSelections([]);
    } catch (err) {
      setScrapeError(err instanceof Error ? err.message : 'Не вдалося зберегти обрані ціни.');
    } finally {
      setIsSavingBatch(false);
    }
  };

  const handleFixMismatchedUnits = async () => {
    if (mismatchedRows.length === 0) return;
    setIsFixingUnits(true);
    setScrapeError(null);
    try {
      const items: SaveProductPriceInput[] = mismatchedRows.map((row) => {
        const entry = row.priceEntry!;
        const fixedUnit = convertMismatchedPackUnit(entry.packUnit, row.expectedUnit!);
        return {
          productName: entry.productName,
          price: entry.price,
          currency: entry.currency,
          packAmount: entry.packAmount,
          packUnit: fixedUnit,
          sourceType: entry.sourceType,
          sourceName: entry.sourceName,
          sourceUrl: entry.sourceUrl,
          matchedTitle: entry.matchedTitle,
        };
      });
      const count = await onSaveProductPricesBatch(items);
      setScrapeNotice(
        isUk
          ? `Одиниці фасування автоматично узгоджено з нормами для ${count} препаратів.`
          : `Fixed pack units to match application rates for ${count} product(s).`
      );
    } catch (err) {
      setScrapeError(err instanceof Error ? err.message : 'Не вдалося оновити одиниці фасування.');
    } finally {
      setIsFixingUnits(false);
    }
  };

  const handleFixSingleRowUnit = async (
    entry: ProductPriceEntry,
    expectedUnit: 'кг' | 'л'
  ) => {
    const fixedUnit = convertMismatchedPackUnit(entry.packUnit, expectedUnit);
    await onSaveProductPrice(
      {
        productName: entry.productName,
        price: entry.price,
        currency: entry.currency,
        packAmount: entry.packAmount,
        packUnit: fixedUnit,
        sourceType: entry.sourceType,
        sourceName: entry.sourceName,
        sourceUrl: entry.sourceUrl,
        matchedTitle: entry.matchedTitle,
      },
      entry.id
    );
  };

  const startEditingRow = (productName: string, entry?: ProductPriceEntry) => {
    const expected = expectedUnitMap.get(productName.trim().toLowerCase()) || 'л';
    setEditingProductName(productName);
    setEditPrice(entry ? String(entry.price) : '');
    setEditPackAmount(entry ? String(entry.packAmount) : '1');
    setEditPackUnit(entry ? entry.packUnit : expected);
    setEditCurrency(entry ? entry.currency : 'UAH');
    setEditSourceUrl(entry?.sourceUrl || '');
    setEditSourceName(entry?.sourceName || '');
    setRowError(null);
  };

  const handleSaveInlineRow = async (productName: string, existing?: ProductPriceEntry) => {
    const numPrice = parseFloat(editPrice.replace(',', '.'));
    const numPack = parseFloat(editPackAmount.replace(',', '.'));
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setRowError(isUk ? 'Вкажіть коректну додатну ціну.' : 'Enter a valid positive price.');
      return;
    }
    if (!Number.isFinite(numPack) || numPack <= 0) {
      setRowError(isUk ? 'Вкажіть коректне фасування (> 0).' : 'Enter a valid pack size.');
      return;
    }

    setIsSavingRow(true);
    setRowError(null);
    try {
      await onSaveProductPrice(
        {
          productName,
          price: numPrice,
          currency: editCurrency,
          packAmount: numPack,
          packUnit: editPackUnit,
          sourceType: 'manual',
          sourceName: editSourceName.trim() || (isUk ? 'Ручне внесення' : 'Manual entry'),
          sourceUrl: editSourceUrl.trim().startsWith('https://') ? editSourceUrl.trim() : undefined,
        },
        existing?.id
      );
      setEditingProductName(null);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Помилка збереження ціни.');
    } finally {
      setIsSavingRow(false);
    }
  };

  const handleSaveManualModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = manualProductName.trim();
    const numPrice = parseFloat(manualPrice.replace(',', '.'));
    const numPack = parseFloat(manualPackAmount.replace(',', '.'));

    if (!cleanName) {
      setManualError(isUk ? 'Оберіть або введіть назву препарату.' : 'Enter product name.');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setManualError(isUk ? 'Вкажіть додатну ціну.' : 'Enter positive price.');
      return;
    }
    if (!Number.isFinite(numPack) || numPack <= 0) {
      setManualError(isUk ? 'Вкажіть додатне фасування.' : 'Enter positive pack size.');
      return;
    }

    setManualError(null);
    try {
      const existing = findProductPriceEntry(cleanName, productPrices);
      await onSaveProductPrice(
        {
          productName: cleanName,
          price: numPrice,
          currency: manualCurrency,
          packAmount: numPack,
          packUnit: manualPackUnit,
          sourceType: 'manual',
          sourceName: manualSourceName.trim() || (isUk ? 'Ручне внесення' : 'Manual entry'),
        },
        existing?.id
      );
      setIsManualAddOpen(false);
      setManualProductName('');
      setManualPrice('');
      setManualPackAmount('1');
      setManualSourceName('');
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Помилка збереження.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Summary Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              {t('priceDbTitle')}
            </h2>
            <CollapsibleInfo variant="inline" className="mt-1.5">
              <p className="text-sm text-slate-600 max-w-2xl">
                {t('priceDbSubtitle')}
              </p>
            </CollapsibleInfo>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onBackToPlan && (
              <button
                type="button"
                onClick={onBackToPlan}
                className="px-4 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold text-sm transition-colors"
              >
                ← {isUk ? 'До оцінки системи захисту' : 'Back to System Cost'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsManualAddOpen((v) => !v)}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 font-semibold text-sm transition-colors"
            >
              {t('priceDbManualAddBtn')}
            </button>
            <button
              type="button"
              onClick={() => void handleMonitorAll(false)}
              disabled={isMonitoringAll}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-semibold text-sm shadow-sm transition-colors"
            >
              {isMonitoringAll ? t('priceDbMonitoringBusy') : t('priceDbMonitorAllBtn')}
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-500">{t('priceDbStatCatalog')}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</div>
          </div>
          <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <div className="text-xs font-medium text-emerald-700">{t('priceDbStatPriced')}</div>
            <div className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">{stats.priced}</div>
          </div>
          <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200">
            <div className="text-xs font-medium text-amber-800">{t('priceDbStatMissing')}</div>
            <div className="text-2xl font-bold text-amber-900 mt-1 tabular-nums">{stats.missing}</div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-500">{t('priceDbStatSites')}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.sitesCount}</div>
          </div>
        </div>

        {!firebaseUser && (
          <CollapsibleInfo
            variant="banner"
            tone="amber"
            className="mt-4"
            title={t('dbAuthRequiredTitle')}
            actionSlot={
              <button
                type="button"
                onClick={() => void onSignInGoogle().catch(() => {})}
                className="px-3 py-1.5 rounded-md bg-white border border-amber-300 font-semibold text-amber-900 hover:bg-amber-100 text-xs whitespace-nowrap"
              >
                {isUk ? 'Увійти через Google' : 'Sign in with Google'}
              </button>
            }
          >
            <span className="text-xs text-amber-900">{t('priceDbAuthNotice')}</span>
          </CollapsibleInfo>
        )}

        {dbError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
            {dbError}
          </div>
        )}
      </div>

      {/* Quick Manual Entry Panel */}
      {isManualAddOpen && (
        <form
          onSubmit={handleSaveManualModal}
          className="bg-white rounded-xl border border-emerald-300 p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              {isUk ? 'Ручне внесення або оновлення ціни' : 'Manual Price Entry'}
            </h3>
            <button
              type="button"
              onClick={() => setIsManualAddOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {t('close')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Назва препарату' : 'Product name'}
              </label>
              <input
                type="text"
                list="catalog-products-datalist"
                value={manualProductName}
                onChange={(e) => {
                  const val = e.target.value;
                  setManualProductName(val);
                  const expected = expectedUnitMap.get(val.trim().toLowerCase());
                  if (expected) {
                    setManualPackUnit(expected);
                  }
                }}
                placeholder={isUk ? 'Оберіть або введіть препарат...' : 'Select or type product...'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <datalist id="catalog-products-datalist">
                {catalogNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Ціна упаковки' : 'Pack price'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Валюта' : 'Currency'}
              </label>
              <select
                value={manualCurrency}
                onChange={(e) => setManualCurrency(e.target.value as PriceCurrency)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c} ({getCurrencySymbol(c)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Фасування (кількість)' : 'Pack amount'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={manualPackAmount}
                  onChange={(e) => setManualPackAmount(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                />
                <select
                  value={manualPackUnit}
                  onChange={(e) => setManualPackUnit(e.target.value as PricePackUnit)}
                  className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {PACK_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Постачальник (необов’яз.)' : 'Supplier (optional)'}
              </label>
              <input
                type="text"
                value={manualSourceName}
                onChange={(e) => setManualSourceName(e.target.value)}
                placeholder={isUk ? 'напр., Дистриб’ютор' : 'e.g., Local dealer'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {manualError && <p className="text-xs font-semibold text-red-600">{manualError}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsManualAddOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
            >
              {isUk ? 'Зберегти ціну' : 'Save Price'}
            </button>
          </div>
        </form>
      )}

      {/* Monitoring Websites Panel */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {isUk ? 'Сайти для моніторингу та парсингу цін' : 'Monitoring Websites for Live Price Scraping'}
            </h3>
            <CollapsibleInfo variant="inline" className="mt-1">
              <p className="text-xs text-slate-500">
                {isUk
                  ? `Прямий парсинг каталогів ${sites.length} перевірених українських агромагазинів, що охоплюють усі бренди бази даних.`
                  : `Direct catalog scraping across ${sites.length} Ukrainian crop-protection stores covering all catalog manufacturers.`}
              </p>
            </CollapsibleInfo>
          </div>
          <button
            type="button"
            onClick={() => void handleMonitorAll(true)}
            disabled={isMonitoringAll || stats.missing === 0}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {t('priceDbMonitorMissingBtn')} ({stats.missing})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {sites.map((site) => {
            const stat = siteStatsMap[site.id];
            const isSiteBusy = scrapingSourceId === site.id || isMonitoringAll;
            return (
              <div
                key={site.id}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    {getSafeExternalHref(site.catalogUrl) ? (
                      <a
                        href={getSafeExternalHref(site.catalogUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-sm text-slate-900 hover:text-emerald-700 underline decoration-slate-300 underline-offset-2"
                      >
                        {site.name} ↗
                      </a>
                    ) : (
                      <span className="font-bold text-sm text-slate-900">{site.name}</span>
                    )}
                  </div>
                  <CollapsibleInfo variant="inline" className="mt-2">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {isUk ? site.descriptionUK : site.descriptionEN}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 mt-1.5">
                      {site.brandsCovered.join(' · ')}
                    </p>
                  </CollapsibleInfo>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {stat?.error ? (
                      <span className="text-red-600 font-medium">{stat.error}</span>
                    ) : stat ? (
                      <span>
                        {isUk ? `Позицій: ${stat.count}` : `Items: ${stat.count}`}
                        {stat.updatedAt ? ` · ${stat.updatedAt}` : ''}
                      </span>
                    ) : (
                      <span>{site.baseUrl.replace('https://', '')}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleScrapeSingleSite(site.id)}
                    disabled={isSiteBusy}
                    className="px-3 py-1.5 rounded-md bg-white border border-slate-300 hover:border-emerald-500 hover:text-emerald-700 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-50"
                  >
                    {scrapingSourceId === site.id
                      ? isUk
                        ? 'Парсинг...'
                        : 'Parsing...'
                      : t('priceDbParseSiteBtn')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Custom HTTPS URL Input */}
        <form onSubmit={handleParseCustomUrl} className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="https://agro-trade.com.ua/..."
            aria-label={t('priceDbCustomUrlLabel')}
            className="flex-grow px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
          />
          <button
            type="submit"
            disabled={isParsingUrl || !customUrl.trim()}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            {isParsingUrl ? (isUk ? 'Завантаження...' : 'Parsing...') : t('priceDbCustomUrlBtn')}
          </button>
        </form>

        {scrapeError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
            {scrapeError}
          </div>
        )}
        {scrapeNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
            {scrapeNotice}
          </div>
        )}
      </div>

      {/* Parsed Offers Review Panel */}
      {parsedSelections.length > 0 && (
        <div className="bg-white rounded-xl border border-emerald-300 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {t('priceDbOffersFoundTitle')}
              </h3>
              <CollapsibleInfo variant="inline" className="mt-1">
                <p className="text-xs text-slate-500">
                  {isUk
                    ? 'Перевірте автоматично зіставлені препарати та фасування перед записом у базу цін.'
                    : 'Review matched products and pack sizes before saving into your price database.'}
                </p>
              </CollapsibleInfo>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUnmatchedOffers(false)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border ${
                  !showUnmatchedOffers
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {t('priceDbOffersMatchedOnly', {
                  count: parsedSelections.filter((s) => Boolean(s.assignedProductName)).length,
                })}
              </button>
              <button
                type="button"
                onClick={() => setShowUnmatchedOffers(true)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border ${
                  showUnmatchedOffers
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {t('priceDbOffersAll', { count: parsedSelections.length })}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSelectedBatch()}
                disabled={isSavingBatch || selectedOffersToSave.length === 0}
                className="px-4 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition-colors"
              >
                {isSavingBatch
                  ? isUk
                    ? 'Збереження...'
                    : 'Saving...'
                  : t('priceDbApplySelectedBtn', { count: selectedOffersToSave.length })}
              </button>
              <button
                type="button"
                onClick={() => setParsedSelections([])}
                className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto overflow-x-auto border border-slate-200 rounded-lg">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold text-slate-600 w-8">✓</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-600">
                    {isUk ? 'Препарат у нашому каталозі' : 'Catalog Product'}
                  </th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-600">
                    {isUk ? 'Назва на сайті' : 'Listing Title'}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-slate-600">
                    {isUk ? 'Ціна упаковки' : 'Pack Price'}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-slate-600">
                    {isUk ? 'За 1 л / кг' : 'Unit Rate'}
                  </th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-600">
                    {isUk ? 'Магазин' : 'Store'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleParsedSelections.map((sel) => (
                  <tr key={sel.offerKey} className="hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={sel.selected}
                        disabled={!sel.assignedProductName}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setParsedSelections((prev) =>
                            prev.map((item) =>
                              item.offerKey === sel.offerKey ? { ...item, selected: checked } : item
                            )
                          );
                        }}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                    </td>
                    <td className="px-3 py-2 min-w-[200px]">
                      <select
                        value={sel.assignedProductName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setParsedSelections((prev) =>
                            prev.map((item) =>
                              item.offerKey === sel.offerKey
                                ? { ...item, assignedProductName: val, selected: Boolean(val) }
                                : item
                            )
                          );
                        }}
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs text-slate-800"
                      >
                        <option value="">{isUk ? '— Не зіставлено —' : '— Unassigned —'}</option>
                        {catalogNames.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2 max-w-xs text-slate-700">{sel.offer.rawTitle}</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMoney(sel.offer.price, 'UAH', language)} / {sel.offer.packAmount}{' '}
                      {sel.offer.packUnit}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatMoney(sel.offer.unitPricePerStandard, 'UAH', language)} /{' '}
                      {sel.offer.standardUnit}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {getSafeExternalHref(sel.offer.sourceUrl) ? (
                        <a
                          href={getSafeExternalHref(sel.offer.sourceUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 hover:underline font-medium"
                        >
                          {sel.offer.sourceName} ↗
                        </a>
                      ) : (
                        <span className="text-slate-600 font-medium">{sel.offer.sourceName}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mismatched Unit Alert Banner */}
      {mismatchedRows.length > 0 && (
        <CollapsibleInfo
          variant="banner"
          tone="amber"
          title={
            isUk
              ? `Виявлено невідповідність одиниць фасування (${mismatchedRows.length} поз.)`
              : `Pack unit mismatch detected (${mismatchedRows.length} item(s))`
          }
          actionSlot={
            <button
              type="button"
              disabled={isFixingUnits}
              onClick={() => void handleFixMismatchedUnits()}
              className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              {isFixingUnits
                ? isUk
                  ? 'Виправлення...'
                  : 'Fixing...'
                : isUk
                  ? `Виправити одиниці (${mismatchedRows.length})`
                  : `Fix Units (${mismatchedRows.length})`}
            </button>
          }
        >
          <p className="text-xs text-amber-900">
            {isUk
              ? `Для препаратів (${mismatchedRows.slice(0, 5).map((r) => r.productName).join(', ')}${mismatchedRows.length > 5 ? '…' : ''}) вказані одиниці не збігаються з нормою витрати (напр., л замість кг), через що не рахується вартість у плані.`
              : `Saved pack units do not match application rate units for ${mismatchedRows.slice(0, 5).map((r) => r.productName).join(', ')}.`}
          </p>
        </CollapsibleInfo>
      )}

      {/* Main Price Catalog Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {highlightProducts.length > 0 && (
              <button
                type="button"
                onClick={() => setPriceFilter('plan')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  priceFilter === 'plan'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                {t('priceDbFilterPlan', { count: highlightProducts.length })}
              </button>
            )}
            {(['all', 'priced', 'missing'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setPriceFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  priceFilter === f
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {f === 'all'
                  ? t('priceDbFilterAll')
                  : f === 'priced'
                    ? t('priceDbFilterPriced')
                    : t('priceDbFilterMissing')}
              </button>
            ))}

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700"
            >
              <option value="all">{isUk ? 'Усі категорії' : 'All categories'}</option>
              <option value="fungicide">{t('fungicides')}</option>
              <option value="insecticide">{t('insecticides')}</option>
              <option value="herbicide">{isUk ? 'Гербіциди' : 'Herbicides'}</option>
            </select>
          </div>

          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('searchByNameOrAI')}
            className="w-full lg:w-72 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {isUk ? 'Завантаження бази цін...' : 'Loading price database...'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    {t('priceDbColProduct')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    {t('priceDbColPackPrice')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    {t('priceDbColUnitPrice')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    {t('priceDbColSource')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    {t('priceDbColActions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => {
                  const isEditing = editingProductName === row.productName;
                  const entry = row.priceEntry;
                  const norm = entry
                    ? computeNormalizedUnitPrice(entry.price, entry.packAmount, entry.packUnit)
                    : null;
                  const showingOffers =
                    productLookupOffers && productLookupOffers.productName === row.productName;

                  return (
                    <React.Fragment key={row.productName}>
                      <tr className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 align-top">
                          <div className="font-semibold text-slate-900">{row.productName}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {row.manufacturer}
                            {row.activeIngredient ? ` · ${row.activeIngredient}` : ''}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top">
                          {isEditing ? (
                            <div className="space-y-2 max-w-sm">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  value={editPrice}
                                  onChange={(e) => setEditPrice(e.target.value)}
                                  placeholder={isUk ? 'Ціна' : 'Price'}
                                  className="w-24 px-2 py-1 text-sm border border-emerald-400 rounded focus:outline-none tabular-nums"
                                  autoFocus
                                />
                                <select
                                  value={editCurrency}
                                  onChange={(e) => setEditCurrency(e.target.value as PriceCurrency)}
                                  className="px-2 py-1 text-sm border border-slate-300 rounded bg-white"
                                >
                                  {CURRENCIES.map((c) => (
                                    <option key={c} value={c}>
                                      {getCurrencySymbol(c)}
                                    </option>
                                  ))}
                                </select>
                                <span className="text-slate-400">/</span>
                                <input
                                  type="number"
                                  step="0.001"
                                  min="0.001"
                                  value={editPackAmount}
                                  onChange={(e) => setEditPackAmount(e.target.value)}
                                  className="w-20 px-2 py-1 text-sm border border-slate-300 rounded tabular-nums"
                                />
                                <select
                                  value={editPackUnit}
                                  onChange={(e) => setEditPackUnit(e.target.value as PricePackUnit)}
                                  className="px-2 py-1 text-sm border border-slate-300 rounded bg-white"
                                >
                                  {PACK_UNITS.map((u) => (
                                    <option key={u} value={u}>
                                      {u}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              {rowError && (
                                <div className="text-xs font-medium text-red-600">{rowError}</div>
                              )}
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isSavingRow}
                                  onClick={() => void handleSaveInlineRow(row.productName, entry)}
                                  className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                >
                                  {isSavingRow ? '...' : isUk ? 'Зберегти' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingProductName(null)}
                                  className="px-2.5 py-1 rounded border border-slate-300 text-xs text-slate-600 hover:bg-slate-100"
                                >
                                  {t('cancel')}
                                </button>
                              </div>
                            </div>
                          ) : entry ? (
                            <div>
                              <div className="font-semibold text-slate-900 tabular-nums">
                                {formatMoney(entry.price, entry.currency, language)}{' '}
                                <span
                                  className={
                                    row.hasUnitMismatch
                                      ? 'text-amber-700 font-bold'
                                      : 'text-slate-500 font-normal'
                                  }
                                >
                                  / {entry.packAmount} {entry.packUnit}
                                </span>
                              </div>
                              {row.hasUnitMismatch && row.expectedUnit && (
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="text-amber-700 font-medium">
                                    {isUk
                                      ? `Норма в ${row.expectedUnit} — змініть одиниці`
                                      : `Rate uses ${row.expectedUnit}`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleFixSingleRowUnit(entry, row.expectedUnit!)
                                    }
                                    className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold border border-amber-300"
                                  >
                                    {isUk
                                      ? `Змінити на ${convertMismatchedPackUnit(entry.packUnit, row.expectedUnit)}`
                                      : `Switch to ${convertMismatchedPackUnit(entry.packUnit, row.expectedUnit)}`}
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-amber-700 font-medium">
                              {t('systemCostNoPriceShort')}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-right tabular-nums whitespace-nowrap">
                          {entry && norm ? (
                            <span className="font-bold text-emerald-700">
                              {formatMoney(norm.pricePerStandard, entry.currency, language)} /{' '}
                              {norm.standardUnit}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-xs text-slate-600">
                          {entry ? (
                            <div>
                              <span className="font-medium text-slate-800">
                                {entry.sourceType === 'parsed'
                                  ? t('priceDbSourceParsed')
                                  : t('priceDbSourceManual')}
                              </span>
                              {entry.sourceName && ` · ${entry.sourceName}`}
                              {getSafeExternalHref(entry.sourceUrl) && (
                                <div>
                                  <a
                                    href={getSafeExternalHref(entry.sourceUrl)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-emerald-700 hover:underline"
                                  >
                                    {isUk ? 'Сторінка товару ↗' : 'Store link ↗'}
                                  </a>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSearchSingleProductOnline(row.productName)}
                              disabled={searchingProduct === row.productName}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:border-emerald-500 hover:text-emerald-700 text-xs font-semibold text-slate-700 transition-colors"
                            >
                              {searchingProduct === row.productName
                                ? isUk
                                  ? 'Пошук...'
                                  : 'Searching...'
                                : t('priceDbFindOnlineBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditingRow(row.productName, entry)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors"
                            >
                              {entry ? t('priceDbEditBtn') : t('priceDbSetPriceBtn')}
                            </button>
                            {entry && (
                              <button
                                type="button"
                                onClick={() => void onDeleteProductPrice(entry.id)}
                                className="px-2 py-1 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
                                title={t('delete')}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {showingOffers && (
                        <tr className="bg-emerald-50/40">
                          <td colSpan={5} className="px-4 py-3 border-t border-emerald-200">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-bold text-slate-800">
                                {isUk
                                  ? `Пропозиції з агромагазинів для «${row.productName}»:`
                                  : `Live store offers for "${row.productName}":`}
                              </span>
                              <button
                                type="button"
                                onClick={() => setProductLookupOffers(null)}
                                className="text-xs text-slate-500 hover:text-slate-800"
                              >
                                {t('close')}
                              </button>
                            </div>
                            {productLookupOffers.error ? (
                              <p className="text-xs text-red-600">{productLookupOffers.error}</p>
                            ) : productLookupOffers.offers.length === 0 ? (
                              <p className="text-xs text-slate-600">{t('priceDbNoOffersForProduct')}</p>
                            ) : (
                              <div className="space-y-1.5">
                                {productLookupOffers.offers.map((offer, i) => (
                                  <div
                                    key={`${offer.sourceUrl}-${i}`}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-slate-200 text-xs"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-900 truncate">
                                        {offer.rawTitle}
                                      </div>
                                      <div className="text-slate-500">
                                        {getSafeExternalHref(offer.sourceUrl) ? (
                                          <a
                                            href={getSafeExternalHref(offer.sourceUrl)!}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-emerald-700 hover:underline font-medium"
                                          >
                                            {offer.sourceName} ↗
                                          </a>
                                        ) : (
                                          <span className="text-slate-600 font-medium">
                                            {offer.sourceName}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                      <div className="text-right">
                                        <div className="font-bold text-slate-900">
                                          {formatMoney(offer.price, 'UAH', language)} / {offer.packAmount}{' '}
                                          {offer.packUnit}
                                        </div>
                                        <div className="text-emerald-700 font-medium">
                                          {formatMoney(offer.unitPricePerStandard, 'UAH', language)} /{' '}
                                          {offer.standardUnit}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleApplySingleScrapedOffer(row.productName, offer)
                                        }
                                        className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                                      >
                                        {t('priceDbPickOfferBtn')}
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      {t('noFilteredProducts')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default PriceDatabaseView;
