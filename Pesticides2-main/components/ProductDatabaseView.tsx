import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CompatibilityRule,
  CropType,
  CustomProductEntry,
  CustomProductType,
  FungicideRotDetails,
  MonitoringSiteInfo,
  ProductControlsMap,
  ProductPriceEntry,
  ProductStockEntry,
  RotDiseaseKey,
  ScrapedProductCandidate,
  SoilApplicationCapability,
  SoilApplicationMethodKey,
  SoilApplicationProfile,
  SystemicType,
  TankMixCompatibilityDatabase,
  UnifiedCatalogProduct,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  ROT_DISEASE_DEFINITIONS,
  getEffectiveFungicideRotDetails,
} from '../data/fungicideRotDetails';
import {
  SOIL_APPLICATION_METHOD_DEFINITIONS,
  getEffectiveSoilApplicationProfile,
  getSoilCapabilityLabel,
  getSoilCapabilityShortLabel,
  getSoilMethodLabel,
  supportsSoilApplication,
} from '../data/soilApplicationDetails';
import {
  ALL_CROP_TYPES,
  CORE_VEGETABLE_CROPS,
  getUnifiedCatalogProducts,
  isBuiltInCatalogProduct,
} from '../services/productCatalogService';
import { SaveCustomProductInput } from '../services/productDbService';
import { getSafeExternalHref } from '../utils/safeUrl';
import {
  parseCustomProductsUrl,
  parseProductDetailFromUrl,
  parseProductsByNameFromSites,
  parseVegetableProductsFromSites,
} from '../services/productMonitoringApi';
import {
  activeIngredientMatchesRuleItem,
  getEffectiveCompatibilityRules,
  getFormulationLabel,
  getProductFormulation,
  getProductMaxApplications,
  isNotApplicableGranularRule,
  normalizeFormulationCode,
  STANDARD_FORMULATIONS,
} from '../services/compatibilityService';
import {
  getProductResistanceSummary,
  splitActiveIngredients,
} from '../services/resistanceService';
import {
  computeNormalizedUnitPrice,
  findProductPriceEntry,
  formatMoney,
} from '../services/priceCalculationService';
import { findProductStockEntry } from '../services/systemsAnalyticsService';
import { localizeRate } from '../services/calculationService';
import ResistanceClassBadge from './ResistanceClassBadge';
import CollapsibleInfo from './CollapsibleInfo';
import EuSubstanceInspectorModal from './EuSubstanceInspectorModal';
import {
  checkProductEuRegistration,
  EuActiveSubstance,
  loadEuActiveSubstances,
  ProductEuCheckStatus,
  ProductEuRegistrationResult,
} from '../services/euPesticidesService';

interface ProductDatabaseViewProps {
  customProducts: CustomProductEntry[];
  compatibilityDb?: TankMixCompatibilityDatabase;
  productPrices?: ProductPriceEntry[];
  productStock?: ProductStockEntry[];
  firebaseUser: User | null;
  isLoading: boolean;
  dbError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  onSaveCustomProduct: (input: SaveCustomProductInput, existingId?: string) => Promise<void>;
  onSaveCustomProductsBatch: (items: SaveCustomProductInput[]) => Promise<number>;
  onDeleteCustomProduct: (productId: string) => Promise<void>;
  onSaveProductFormulation?: (productName: string, formulation: string) => Promise<void>;
  onDeleteProductFormulation?: (mappingId: string) => Promise<void>;
  onSaveProductRotationLimit?: (productName: string, maxApplications: number) => Promise<void>;
  onOpenEuRegistryDb?: (initialQuery?: string) => void;
}

type ViewTab = 'catalog' | 'parse' | 'manual';

interface ParsedCandidateReviewState {
  candidate: ScrapedProductCandidate;
  selected: boolean;
  productName: string;
  productType: CustomProductType;
  manufacturer: string;
  formulation: string;
  activeIngredient: string;
  resistanceCode: string;
  rateField: string;
  rateHome: string;
  applicationType: 'soil' | 'foliar';
  category: 1 | 2 | 3;
  systemicType: SystemicType;
  preCare: boolean;
  controls: ProductControlsMap;
  crops: CropType[];
}

const SITE_CHOICES: Array<{ id: MonitoringSiteInfo['id']; label: string; hint: string }> = [
  { id: 'agriks', label: 'Agriks', hint: 'Овочеві ЗЗР, д.р. та спектри' },
  { id: 'syngenta', label: 'Syngenta Store', hint: 'Офіційний каталог Syngenta' },
  { id: 'agro-trade', label: 'Agro-Trade', hint: 'Мультибренд, норми та культури' },
  { id: 'fermercenter', label: 'Фермер Центр', hint: 'Оригінальні ЗЗР для овочів' },
];

const FUNGICIDE_CONTROLS: Array<{ key: keyof ProductControlsMap; uk: string; en: string }> = [
  { key: 'phytophthora', uk: 'Фітофтороз / пероноспороз', en: 'Phytophthora / Downy mildew' },
  { key: 'rots', uk: 'Гнилі', en: 'Rots' },
  { key: 'bacteriosis', uk: 'Бактеріоз', en: 'Bacteriosis' },
  { key: 'rootRots', uk: 'Кореневі гнилі', en: 'Root rots' },
];

const INSECTICIDE_CONTROLS: Array<{ key: keyof ProductControlsMap; uk: string; en: string }> = [
  { key: 'aphids', uk: 'Попелиці', en: 'Aphids' },
  { key: 'thrips', uk: 'Трипси', en: 'Thrips' },
  { key: 'whiteflies', uk: 'Білокрилка', en: 'Whiteflies' },
  { key: 'mites', uk: 'Кліщі', en: 'Mites' },
  { key: 'lepidoptera', uk: 'Совки / лускокрилі', en: 'Lepidoptera' },
  { key: 'coleoptera', uk: 'Жуки', en: 'Beetles' },
];

const SYSTEMIC_OPTIONS: SystemicType[] = [
  'системно-контактний',
  'системний',
  'контактний',
  'шлунковий',
  'гормональний',
  'грунтовий',
];

const ALLOWED_CROP_SET = new Set<string>(ALL_CROP_TYPES);

function toReviewItem(candidate: ScrapedProductCandidate, autoSelectNew = false): ParsedCandidateReviewState {
  const validSuggested = (candidate.suggestedCrops || []).filter((c): c is CropType =>
    ALLOWED_CROP_SET.has(c)
  );
  return {
    candidate,
    selected: autoSelectNew && !candidate.alreadyInCatalog && Boolean(candidate.activeIngredient),
    productName: candidate.productName,
    productType: candidate.productType,
    manufacturer: candidate.manufacturer || '',
    formulation: candidate.formulation || '',
    activeIngredient: candidate.activeIngredient || '',
    resistanceCode: candidate.resistanceCode || '',
    rateField: candidate.rateField || '',
    rateHome: candidate.rateHome || '',
    applicationType: candidate.applicationType || 'foliar',
    category: candidate.category || 2,
    systemicType: candidate.systemicType || 'системно-контактний',
    preCare: Boolean(candidate.preCare),
    controls: candidate.controls || {},
    crops: validSuggested,
  };
}

const ProductDatabaseView: React.FC<ProductDatabaseViewProps> = ({
  customProducts,
  compatibilityDb,
  productPrices = [],
  productStock = [],
  firebaseUser,
  isLoading,
  dbError,
  onSignInGoogle,
  onSaveCustomProduct,
  onSaveCustomProductsBatch,
  onDeleteCustomProduct,
  onSaveProductFormulation,
  onDeleteProductFormulation,
  onSaveProductRotationLimit,
  onOpenEuRegistryDb,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [activeTab, setActiveTab] = useState<ViewTab>('catalog');
  const [euSubstances, setEuSubstances] = useState<EuActiveSubstance[] | null>(null);
  const [euInspectorResult, setEuInspectorResult] = useState<ProductEuRegistrationResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadEuActiveSubstances(false)
      .then((dataset) => {
        if (!cancelled) setEuSubstances(dataset.items);
      })
      .catch(() => {
        // Non-blocking: EU badges stay hidden if dataset cannot be fetched
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const unifiedProducts = useMemo(
    () => getUnifiedCatalogProducts(customProducts),
    [customProducts]
  );
  const allCatalogNames = useMemo(
    () => Array.from(new Set(unifiedProducts.map((p) => p.productName))),
    [unifiedProducts]
  );

  const effectiveCompatibilityRules = useMemo(
    () => getEffectiveCompatibilityRules(compatibilityDb),
    [compatibilityDb]
  );

  const getProductCatalogMeta = useMemo(() => {
    const cache = new Map<
      string,
      {
        formulation: string;
        formulationFull: string;
        resistance: ReturnType<typeof getProductResistanceSummary>;
        maxApplications: number;
        priceEntry?: ProductPriceEntry;
        normalizedUnitPrice?: { pricePerStandard: number; standardUnit: 'л' | 'кг' };
        stockEntry?: ProductStockEntry;
        compatibilityWarnings: CompatibilityRule[];
      }
    >();

    unifiedProducts.forEach((item) => {
      const key = `${item.productName}::${item.productType}`;
      const formulation = getProductFormulation(item.productName, compatibilityDb, item.formulation);
      const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
      const resistance = getProductResistanceSummary({
        productName: item.productName,
        activeIngredient: item.activeIngredient,
        activeIngredientEN: item.activeIngredientEN,
        type: item.productType,
        fracCode: item.productType === 'fungicide' ? item.resistanceCode : undefined,
        iracCode: item.productType === 'insecticide' ? item.resistanceCode : undefined,
        category: item.category,
        systemicType: item.systemicType,
        controls: item.controls as any,
      });
      const maxApplications = getProductMaxApplications(item.productName, compatibilityDb);
      const priceEntry = findProductPriceEntry(item.productName, productPrices);
      const normalizedUnitPrice = priceEntry
        ? computeNormalizedUnitPrice(priceEntry.price, priceEntry.packAmount, priceEntry.packUnit)
        : undefined;
      const stockEntry = findProductStockEntry(item.productName, productStock);

      const normForm = normalizeFormulationCode(formulation);
      const aiTokens = Array.from(
        new Set([
          ...splitActiveIngredients(item.activeIngredient),
          ...splitActiveIngredients(item.activeIngredientEN || ''),
        ])
      );

      const compatibilityWarnings = effectiveCompatibilityRules.filter((rule) => {
        if (rule.status === 'compatible' || isNotApplicableGranularRule(rule)) return false;
        if (rule.ruleType === 'formulation') {
          if (!normForm) return false;
          return (
            normalizeFormulationCode(rule.itemA) === normForm ||
            normalizeFormulationCode(rule.itemB) === normForm
          );
        }
        return aiTokens.some(
          (tok) =>
            activeIngredientMatchesRuleItem(tok, rule.itemA) ||
            activeIngredientMatchesRuleItem(tok, rule.itemB)
        );
      });

      cache.set(key, {
        formulation,
        formulationFull,
        resistance,
        maxApplications,
        priceEntry,
        normalizedUnitPrice,
        stockEntry,
        compatibilityWarnings,
      });
    });

    return cache;
  }, [
    unifiedProducts,
    compatibilityDb,
    language,
    productPrices,
    productStock,
    effectiveCompatibilityRules,
  ]);

  const stats = useMemo(() => {
    let fungicides = 0;
    let insecticides = 0;
    let herbicides = 0;
    let custom = 0;
    unifiedProducts.forEach((p) => {
      if (p.productType === 'fungicide') fungicides += 1;
      else if (p.productType === 'insecticide') insecticides += 1;
      else herbicides += 1;
      if (p.isCustom) custom += 1;
    });
    return {
      total: unifiedProducts.length,
      fungicides,
      insecticides,
      herbicides,
      custom,
    };
  }, [unifiedProducts]);

  // Catalog Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CustomProductType>('all');
  const [rotDiseaseFilter, setRotDiseaseFilter] = useState<'all' | RotDiseaseKey>('all');
  const [soilFilter, setSoilFilter] = useState<'all' | 'any_soil' | 'soil_only' | 'dual' | 'none'>('all');
  const [cropFilter, setCropFilter] = useState<'all' | CropType>('all');
  const [originFilter, setOriginFilter] = useState<'all' | 'custom' | 'builtin'>('all');
  const [euFilter, setEuFilter] = useState<'all' | ProductEuCheckStatus>('all');
  const [expandedRowKeys, setExpandedRowKeys] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null);

  const euCheckByRowKey = useMemo(() => {
    const map = new Map<string, ProductEuRegistrationResult>();
    if (!euSubstances) return map;
    unifiedProducts.forEach((p) => {
      const key = `${p.productName}::${p.productType}`;
      map.set(
        key,
        checkProductEuRegistration(
          p.productName,
          p.activeIngredient || '',
          p.activeIngredientEN,
          euSubstances
        )
      );
    });
    return map;
  }, [unifiedProducts, euSubstances]);

  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return unifiedProducts.filter((p) => {
      if (typeFilter !== 'all' && p.productType !== typeFilter) return false;
      if (rotDiseaseFilter !== 'all') {
        if (p.productType !== 'fungicide') return false;
        const effRots = getEffectiveFungicideRotDetails(p.productName, p.rotDetails);
        if (!effRots[rotDiseaseFilter]) return false;
      }
      const soilProfile = getEffectiveSoilApplicationProfile({
        productName: p.productName,
        productType: p.productType,
        applicationType: p.applicationType,
        applicationTime: p.applicationTime,
        soilApplication: p.soilApplication,
      });
      if (soilFilter === 'any_soil' && !supportsSoilApplication(soilProfile)) return false;
      if (soilFilter === 'soil_only' && soilProfile.capability !== 'soil_only') return false;
      if (soilFilter === 'dual' && soilProfile.capability !== 'dual') return false;
      if (soilFilter === 'none' && soilProfile.capability !== 'none') return false;
      if (cropFilter !== 'all' && !p.crops.includes(cropFilter)) return false;
      if (originFilter === 'custom' && !p.isCustom) return false;
      if (originFilter === 'builtin' && p.isCustom) return false;
      if (euFilter !== 'all') {
        const euCheck = euCheckByRowKey.get(`${p.productName}::${p.productType}`);
        if (!euCheck || euCheck.overallStatus !== euFilter) return false;
      }
      if (!q) return true;
      const meta = getProductCatalogMeta.get(`${p.productName}::${p.productType}`);
      const weedMatch = p.spectrum
        ? [...p.spectrum.sensitive, ...p.spectrum.moderatelySensitive, ...p.spectrum.resistant].some(
            (w) => w.toLowerCase().includes(q)
          )
        : false;
      const rotMatch =
        p.productType === 'fungicide'
          ? (() => {
              const effRots = getEffectiveFungicideRotDetails(p.productName, p.rotDetails);
              return ROT_DISEASE_DEFINITIONS.some(
                (def) =>
                  Boolean(effRots[def.key]) &&
                  (def.uk.toLowerCase().includes(q) ||
                    def.en.toLowerCase().includes(q) ||
                    def.latin.toLowerCase().includes(q))
              );
            })()
          : false;
      const soilMatch =
        getSoilCapabilityLabel(soilProfile.capability, 'uk').toLowerCase().includes(q) ||
        getSoilCapabilityLabel(soilProfile.capability, 'en').toLowerCase().includes(q) ||
        (soilProfile.soilRate || '').toLowerCase().includes(q) ||
        (soilProfile.soilNote || '').toLowerCase().includes(q) ||
        (soilProfile.methods || []).some(
          (m) =>
            getSoilMethodLabel(m, 'uk').toLowerCase().includes(q) ||
            getSoilMethodLabel(m, 'en').toLowerCase().includes(q)
        );
      return (
        p.productName.toLowerCase().includes(q) ||
        p.activeIngredient.toLowerCase().includes(q) ||
        (p.activeIngredientEN || '').toLowerCase().includes(q) ||
        p.manufacturer.toLowerCase().includes(q) ||
        (meta?.formulation || p.formulation || '').toLowerCase().includes(q) ||
        (meta?.resistance.displayBadge || p.resistanceCode || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.applicationInfo || '').toLowerCase().includes(q) ||
        weedMatch ||
        rotMatch ||
        soilMatch
      );
    });
  }, [unifiedProducts, searchTerm, typeFilter, rotDiseaseFilter, soilFilter, cropFilter, originFilter, euFilter, euCheckByRowKey, getProductCatalogMeta]);

  const areAllVisibleExpanded = useMemo(() => {
    if (filteredCatalog.length === 0) return false;
    return filteredCatalog.every((item) => Boolean(expandedRowKeys[`${item.productName}::${item.productType}`]));
  }, [filteredCatalog, expandedRowKeys]);

  const toggleExpandRow = (key: string) => {
    setExpandedRowKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleExpandAllVisible = () => {
    if (areAllVisibleExpanded) {
      setExpandedRowKeys({});
      return;
    }
    const next: Record<string, boolean> = { ...expandedRowKeys };
    filteredCatalog.forEach((item) => {
      next[`${item.productName}::${item.productType}`] = true;
    });
    setExpandedRowKeys(next);
  };

  // Manual Add / Edit Form & Modal State
  const [editingProductTarget, setEditingProductTarget] = useState<UnifiedCatalogProduct | null>(null);
  const [editingCustomId, setEditingCustomId] = useState<string | undefined>(undefined);
  const [editingSourceType, setEditingSourceType] = useState<'manual' | 'parsed'>('manual');
  const [editingSourceName, setEditingSourceName] = useState<string | undefined>(undefined);
  const [editingSourceUrl, setEditingSourceUrl] = useState<string | undefined>(undefined);
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<CustomProductType>('fungicide');
  const [formManufacturer, setFormManufacturer] = useState('');
  const [formFormulation, setFormFormulation] = useState('');
  const [formAI, setFormAI] = useState('');
  const [formAIEn, setFormAIEn] = useState('');
  const [formResistanceCode, setFormResistanceCode] = useState('');
  const [formMaxApplications, setFormMaxApplications] = useState('2');
  const [formCategory, setFormCategory] = useState<1 | 2 | 3>(2);
  const [formApplicationType, setFormApplicationType] = useState<'soil' | 'foliar'>('foliar');
  const [formSystemicType, setFormSystemicType] = useState<SystemicType>('системно-контактний');
  const [formPreCare, setFormPreCare] = useState(false);
  const [formRateField, setFormRateField] = useState('');
  const [formRateHome, setFormRateHome] = useState('');
  const [formControls, setFormControls] = useState<ProductControlsMap>({ phytophthora: true });
  const [formRotDetails, setFormRotDetails] = useState<FungicideRotDetails>({});
  const [formSoilCapability, setFormSoilCapability] = useState<SoilApplicationCapability>('none');
  const [formSoilMethods, setFormSoilMethods] = useState<SoilApplicationMethodKey[]>([]);
  const [formSoilRate, setFormSoilRate] = useState('');
  const [formSoilNote, setFormSoilNote] = useState('');
  const [formApplicationTime, setFormApplicationTime] = useState<'до' | 'після' | 'до/після'>('після');
  const [formDescription, setFormDescription] = useState('');
  const [formCrops, setFormCrops] = useState<CropType[]>([CropType.Tomato, CropType.Pepper, CropType.Pumpkin]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);

  const resetManualForm = () => {
    setEditingProductTarget(null);
    setEditingCustomId(undefined);
    setEditingSourceType('manual');
    setEditingSourceName(undefined);
    setEditingSourceUrl(undefined);
    setFormName('');
    setFormType('fungicide');
    setFormManufacturer('');
    setFormFormulation('');
    setFormAI('');
    setFormAIEn('');
    setFormResistanceCode('');
    setFormMaxApplications('2');
    setFormCategory(2);
    setFormApplicationType('foliar');
    setFormSystemicType('системно-контактний');
    setFormPreCare(false);
    setFormRateField('');
    setFormRateHome('');
    setFormControls({ phytophthora: true });
    setFormRotDetails({});
    setFormSoilCapability('none');
    setFormSoilMethods([]);
    setFormSoilRate('');
    setFormSoilNote('');
    setFormApplicationTime('після');
    setFormDescription('');
    setFormCrops([CropType.Tomato, CropType.Pepper, CropType.Pumpkin]);
    setFormError(null);
  };

  useEffect(() => {
    if (!editingProductTarget) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingForm) {
        resetManualForm();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [editingProductTarget, isSavingForm]);

  const openEditOrExtendProduct = (item: UnifiedCatalogProduct) => {
    const meta = getProductCatalogMeta.get(`${item.productName}::${item.productType}`);
    const effSoil = getEffectiveSoilApplicationProfile({
      productName: item.productName,
      productType: item.productType,
      applicationType: item.applicationType,
      applicationTime: item.applicationTime,
      soilApplication: item.soilApplication,
    });
    setEditingProductTarget(item);
    setEditingCustomId(item.customEntry?.id);
    setEditingSourceType(item.customEntry?.sourceType || 'manual');
    setEditingSourceName(item.customEntry?.sourceName);
    setEditingSourceUrl(item.customEntry?.sourceUrl);
    setFormName(item.productName);
    setFormType(item.productType);
    setFormManufacturer(item.manufacturer === 'Інше' ? '' : item.manufacturer);
    setFormFormulation(meta?.formulation || item.formulation || '');
    setFormAI(item.activeIngredient || '');
    setFormAIEn(item.activeIngredientEN || '');
    setFormResistanceCode(item.resistanceCode || '');
    setFormMaxApplications(String(meta?.maxApplications ?? 2));
    setFormCategory(item.category || 2);
    setFormApplicationType(item.applicationType || 'foliar');
    setFormSystemicType(item.systemicType || 'системно-контактний');
    setFormPreCare(Boolean(item.preCare));
    setFormRateField(item.rateField || item.applicationInfo || '');
    setFormRateHome(item.rateHome || '');
    setFormControls(item.controls ? { ...item.controls } : {});
    setFormRotDetails(
      item.productType === 'fungicide'
        ? { ...getEffectiveFungicideRotDetails(item.productName, item.rotDetails) }
        : {}
    );
    setFormSoilCapability(effSoil.capability);
    setFormSoilMethods(effSoil.methods ? [...effSoil.methods] : []);
    setFormSoilRate(effSoil.soilRate || '');
    setFormSoilNote(effSoil.soilNote || '');
    setFormApplicationTime(item.applicationTime || item.customEntry?.applicationTime || 'після');
    setFormDescription(item.description || item.customEntry?.description || '');
    setFormCrops(item.crops.length > 0 ? [...item.crops] : [CropType.Tomato]);
    setFormError(null);
  };

  const handleChangeFormSoilCapability = (nextCap: SoilApplicationCapability) => {
    setFormSoilCapability(nextCap);
    if (nextCap === 'none') {
      setFormSoilMethods([]);
      setFormSoilRate('');
    }
    if (formType !== 'herbicide') {
      if (nextCap === 'soil_only') {
        setFormApplicationType('soil');
      } else {
        setFormApplicationType('foliar');
      }
    }
  };

  const handleChangeFormApplicationType = (nextAppType: 'soil' | 'foliar') => {
    setFormApplicationType(nextAppType);
    if (nextAppType === 'soil' && formSoilCapability === 'none') {
      setFormSoilCapability('soil_only');
    } else if (nextAppType === 'foliar' && formSoilCapability === 'soil_only') {
      setFormSoilCapability('dual');
    }
  };

  const handleToggleFormSoilMethod = (key: SoilApplicationMethodKey, checked: boolean) => {
    setFormSoilMethods((prev) =>
      checked ? (prev.includes(key) ? prev : [...prev, key]) : prev.filter((m) => m !== key)
    );
  };

  const handleToggleFormRotDisease = (key: RotDiseaseKey, checked: boolean) => {
    setFormRotDetails((prev) => ({ ...prev, [key]: checked }));
    if (checked) {
      setFormControls((prev) => ({ ...prev, rots: true }));
    }
  };

  const handleSelectAllFormRotDiseases = () => {
    const allTrue: FungicideRotDetails = {};
    ROT_DISEASE_DEFINITIONS.forEach((def) => {
      allTrue[def.key] = true;
    });
    setFormRotDetails(allTrue);
    setFormControls((prev) => ({ ...prev, rots: true }));
  };

  const handleClearFormRotDiseases = () => {
    setFormRotDetails({});
  };

  const handleToggleFormCrop = (crop: CropType) => {
    setFormCrops((prev) =>
      prev.includes(crop) ? prev.filter((c) => c !== crop) : [...prev, crop]
    );
  };

  const handleSubmitManualForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSavingForm(true);
    const trimmedName = formName.trim();
    const trimmedFormulation = formFormulation.trim();
    const parsedMaxApps = parseInt(formMaxApplications, 10);
    const prevMeta = editingProductTarget
      ? getProductCatalogMeta.get(`${editingProductTarget.productName}::${editingProductTarget.productType}`)
      : undefined;

    const preservedSourceType: 'manual' | 'parsed' =
      editingSourceType === 'parsed' ? 'parsed' : 'manual';
    const preservedSourceName =
      preservedSourceType === 'parsed'
        ? editingSourceName
        : editingSourceName === 'Державний реєстр пестицидів'
          ? undefined
          : editingSourceName;
    const preservedSourceUrl = preservedSourceType === 'parsed' ? editingSourceUrl : undefined;

    const soilApplicationPayload: SoilApplicationProfile = {
      capability: formSoilCapability,
      ...(formSoilCapability !== 'none' && formSoilMethods.length > 0
        ? { methods: formSoilMethods }
        : {}),
      ...(formSoilCapability !== 'none' && formSoilRate.trim()
        ? { soilRate: formSoilRate.trim() }
        : {}),
      ...(formSoilNote.trim() ? { soilNote: formSoilNote.trim() } : {}),
    };

    try {
      await onSaveCustomProduct(
        {
          id: editingCustomId,
          productName: trimmedName,
          productType: formType,
          manufacturer: formManufacturer.trim() || undefined,
          formulation: trimmedFormulation || undefined,
          activeIngredient: formAI,
          activeIngredientEN: formAIEn.trim() || undefined,
          resistanceCode: formResistanceCode.trim() || undefined,
          category: formType === 'fungicide' ? formCategory : undefined,
          applicationType: formType !== 'herbicide' ? formApplicationType : undefined,
          systemicType: formType === 'insecticide' ? formSystemicType : undefined,
          preCare: formType === 'insecticide' ? formPreCare : undefined,
          rateField: formRateField.trim() || undefined,
          rateHome: formRateHome.trim() || undefined,
          controls: formType !== 'herbicide' ? formControls : undefined,
          rotDetails: formType === 'fungicide' ? formRotDetails : undefined,
          soilApplication: soilApplicationPayload,
          applicationTime: formType === 'herbicide' ? formApplicationTime : undefined,
          description: formType === 'herbicide' ? formDescription.trim() || undefined : undefined,
          applicationInfo: formType === 'herbicide' ? formRateField.trim() || undefined : undefined,
          crops: formCrops,
          sourceType: preservedSourceType,
          sourceName: preservedSourceName,
          sourceUrl: preservedSourceUrl,
        },
        editingCustomId
      );

      // Sync custom formulation override if changed and callbacks are provided
      if (trimmedFormulation && trimmedFormulation !== (prevMeta?.formulation || editingProductTarget?.formulation || '')) {
        await onSaveProductFormulation?.(trimmedName, trimmedFormulation);
      } else if (!trimmedFormulation && prevMeta?.formulation && onDeleteProductFormulation) {
        const existingFormulationMapping = compatibilityDb?.productFormulations.find(
          (m) => m.productName.trim().toLowerCase() === trimmedName.toLowerCase()
        );
        if (existingFormulationMapping) {
          await onDeleteProductFormulation(existingFormulationMapping.id);
        }
      }

      // Sync rotation limit override if changed
      if (
        Number.isFinite(parsedMaxApps) &&
        parsedMaxApps >= 1 &&
        parsedMaxApps <= 50 &&
        parsedMaxApps !== (prevMeta?.maxApplications ?? 2)
      ) {
        await onSaveProductRotationLimit?.(trimmedName, parsedMaxApps);
      }

      setCatalogNotice(
        isUk
          ? `Препарат «${trimmedName}» збережено для ${formCrops.length} культур.`
          : `Saved "${trimmedName}" across ${formCrops.length} crop(s).`
      );
      resetManualForm();
      setActiveTab('catalog');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Помилка збереження препарату.');
    } finally {
      setIsSavingForm(false);
    }
  };

  // Parsing Workflow State
  const [selectedSourceIds, setSelectedSourceIds] = useState<MonitoringSiteInfo['id'][]>([
    'agriks',
    'syngenta',
    'agro-trade',
    'fermercenter',
  ]);
  const [parseQuery, setParseQuery] = useState('');
  const [nameParseInput, setNameParseInput] = useState('');
  const [enrichDetails, setEnrichDetails] = useState(true);
  const [customUrl, setCustomUrl] = useState('');
  const [isParsingSites, setIsParsingSites] = useState(false);
  const [isParsingByName, setIsParsingByName] = useState(false);
  const [isParsingUrl, setIsParsingUrl] = useState(false);
  const [enrichingKey, setEnrichingKey] = useState<string | null>(null);
  const [isBatchEnriching, setIsBatchEnriching] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [siteStats, setSiteStats] = useState<
    Array<{ sourceId: string; sourceName: string; count: number; newCount: number; error?: string }>
  >([]);
  const [reviewItems, setReviewItems] = useState<ParsedCandidateReviewState[]>([]);
  const [parsedFilterMode, setParsedFilterMode] = useState<'new' | 'all' | 'veg'>('new');
  const [parsedSearch, setParsedSearch] = useState('');
  const [bulkCrops, setBulkCrops] = useState<CropType[]>([
    CropType.Tomato,
    CropType.Pepper,
    CropType.Pumpkin,
  ]);
  const [isSavingParsedBatch, setIsSavingParsedBatch] = useState(false);

  const toggleSourceSite = (id: MonitoringSiteInfo['id']) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleRunVegetableParsing = async () => {
    if (selectedSourceIds.length === 0) {
      setParseError(isUk ? 'Оберіть хоча б один сайт для парсингу.' : 'Select at least one site.');
      return;
    }
    setIsParsingSites(true);
    setParseError(null);
    setParseNotice(null);
    try {
      const res = await parseVegetableProductsFromSites({
        sourceIds: selectedSourceIds,
        catalogProductNames: allCatalogNames,
        query: parseQuery.trim() || undefined,
        enrichDetails,
      });
      setSiteStats(res.siteStats);
      const mapped = res.candidates.map((c) => toReviewItem(c, false));
      setReviewItems(mapped);
      const newCount = res.candidates.filter((c) => !c.alreadyInCatalog).length;
      setParsedFilterMode(newCount > 0 ? 'new' : 'all');
      setParseNotice(
        isUk
          ? `Знайдено ${res.candidates.length} препаратів (нових, яких немає в базі: ${newCount}). Оберіть потрібні препарати та культури нижче.`
          : `Found ${res.candidates.length} products (${newCount} new). Select products and crops below.`
      );
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Помилка парсингу сайтів.');
    } finally {
      setIsParsingSites(false);
    }
  };

  const handleParseByName = async (e: React.FormEvent) => {
    e.preventDefault();
    const names = nameParseInput
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (names.length === 0) {
      setParseError(
        isUk
          ? 'Введіть назву препарату (мінімум 2 символи) для парсингу.'
          : 'Enter at least one product name (min 2 chars).'
      );
      return;
    }
    if (selectedSourceIds.length === 0) {
      setParseError(isUk ? 'Оберіть хоча б один сайт для пошуку.' : 'Select at least one site.');
      return;
    }

    setIsParsingByName(true);
    setParseError(null);
    setParseNotice(null);
    try {
      const res = await parseProductsByNameFromSites({
        names,
        sourceIds: selectedSourceIds,
        catalogProductNames: allCatalogNames,
        enrichDetails,
        includeAgrox: true,
      });
      setSiteStats(res.siteStats);
      setParsedSearch('');
      if (res.candidates.length === 0) {
        setParseNotice(
          isUk
            ? `За назвою «${res.searchedNames.join(', ')}» на обраних сайтах препарати не знайдено. Спробуйте коротшу назву або вставте пряме посилання нижче.`
            : `No products found matching "${res.searchedNames.join(', ')}". Try a shorter name or paste a direct product URL below.`
        );
      } else {
        const mapped = res.candidates.map((c) => toReviewItem(c, !c.alreadyInCatalog));
        setReviewItems(mapped);
        setParsedFilterMode('all');
        const newCount = res.candidates.filter((c) => !c.alreadyInCatalog).length;
        setParseNotice(
          isUk
            ? `За запитом «${res.searchedNames.join(', ')}» знайдено ${res.candidates.length} варіант(ів) (нових у базі: ${newCount}). Перевірте характеристики та культури нижче.`
            : `Found ${res.candidates.length} match(es) for "${res.searchedNames.join(', ')}" (${newCount} new). Review details and crops below.`
        );
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Помилка парсингу препарату за назвою.');
    } finally {
      setIsParsingByName(false);
    }
  };

  const handleParseCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUrl.trim();
    if (!trimmed) return;
    setIsParsingUrl(true);
    setParseError(null);
    setParseNotice(null);
    try {
      const res = await parseCustomProductsUrl(trimmed, allCatalogNames);
      if (res.candidates.length === 0) {
        setParseError(
          isUk
            ? 'На вказаній сторінці не вдалося розпізнати препарати.'
            : 'No pesticide products recognized on this URL.'
        );
      } else {
        const mapped = res.candidates.map((c) => toReviewItem(c, true));
        setReviewItems((prev) => {
          const existingKeys = new Set(prev.map((x) => x.candidate.candidateKey));
          const fresh = mapped.filter((m) => !existingKeys.has(m.candidate.candidateKey));
          return [...fresh, ...prev];
        });
        setParsedFilterMode('all');
        setCustomUrl('');
        setParseNotice(
          isUk
            ? `Зі сторінки розпарсено ${res.candidates.length} поз. Оберіть культури для додавання.`
            : `Parsed ${res.candidates.length} product(s) from the custom URL.`
        );
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Помилка парсингу URL.');
    } finally {
      setIsParsingUrl(false);
    }
  };

  const handleEnrichSingleRow = async (candidateKey: string, sourceUrl: string) => {
    setEnrichingKey(candidateKey);
    setParseError(null);
    try {
      const res = await parseProductDetailFromUrl(sourceUrl, allCatalogNames);
      const c = res.candidate;
      setReviewItems((prev) =>
        prev.map((item) => {
          if (item.candidate.candidateKey !== candidateKey) return item;
          const suggested = (c.suggestedCrops || []).filter((crop): crop is CropType =>
            ALLOWED_CROP_SET.has(crop)
          );
          return {
            ...item,
            candidate: { ...c, candidateKey },
            productName: item.productName || c.productName,
            productType: c.productType,
            manufacturer: c.manufacturer || item.manufacturer,
            formulation: c.formulation || item.formulation,
            activeIngredient: c.activeIngredient || item.activeIngredient,
            rateField: c.rateField || item.rateField,
            rateHome: c.rateHome || item.rateHome,
            applicationType: c.applicationType || item.applicationType,
            category: c.category || item.category,
            systemicType: c.systemicType || item.systemicType,
            preCare: c.preCare ?? item.preCare,
            controls: Object.keys(c.controls || {}).length > 0 ? c.controls : item.controls,
            crops: item.crops.length > 0 ? item.crops : suggested,
          };
        })
      );
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Не вдалося завантажити характеристики.');
    } finally {
      setEnrichingKey(null);
    }
  };

  const updateReviewItem = (
    candidateKey: string,
    updater: (prev: ParsedCandidateReviewState) => ParsedCandidateReviewState
  ) => {
    setReviewItems((prev) =>
      prev.map((item) => (item.candidate.candidateKey === candidateKey ? updater(item) : item))
    );
  };

  const visibleReviewItems = useMemo(() => {
    const q = parsedSearch.trim().toLowerCase();
    return reviewItems.filter((item) => {
      if (parsedFilterMode === 'new' && item.candidate.alreadyInCatalog) return false;
      if (parsedFilterMode === 'veg' && item.candidate.suggestedCrops.length === 0) return false;
      if (!q) return true;
      return (
        item.productName.toLowerCase().includes(q) ||
        item.activeIngredient.toLowerCase().includes(q) ||
        item.manufacturer.toLowerCase().includes(q) ||
        item.candidate.sourceName.toLowerCase().includes(q)
      );
    });
  }, [reviewItems, parsedFilterMode, parsedSearch]);

  const visibleUnenrichedItems = useMemo(
    () =>
      visibleReviewItems.filter(
        (item) =>
          !item.candidate.detailsLoaded ||
          !item.activeIngredient.trim() ||
          !item.manufacturer.trim() ||
          item.manufacturer === 'Інше'
      ),
    [visibleReviewItems]
  );

  const handleEnrichVisibleRows = async () => {
    const targets = visibleUnenrichedItems.slice(0, 15);
    if (targets.length === 0) return;
    setIsBatchEnriching(true);
    setParseError(null);
    try {
      const CONCURRENCY = 5;
      for (let i = 0; i < targets.length; i += CONCURRENCY) {
        const chunk = targets.slice(i, i + CONCURRENCY);
        const results = await Promise.allSettled(
          chunk.map(async (item) => {
            const res = await parseProductDetailFromUrl(item.candidate.sourceUrl, allCatalogNames);
            return { key: item.candidate.candidateKey, c: res.candidate };
          })
        );
        const updates = new Map<string, ScrapedProductCandidate>();
        results.forEach((r) => {
          if (r.status === 'fulfilled') {
            updates.set(r.value.key, r.value.c);
          }
        });
        if (updates.size > 0) {
          setReviewItems((prev) =>
            prev.map((item) => {
              const c = updates.get(item.candidate.candidateKey);
              if (!c) return item;
              const suggested = (c.suggestedCrops || []).filter((crop): crop is CropType =>
                ALLOWED_CROP_SET.has(crop)
              );
              return {
                ...item,
                candidate: { ...c, candidateKey: item.candidate.candidateKey },
                productName: item.productName || c.productName,
                productType: c.productType,
                manufacturer:
                  c.manufacturer && c.manufacturer !== 'Інше'
                    ? c.manufacturer
                    : item.manufacturer || c.manufacturer,
                formulation: c.formulation || item.formulation,
                activeIngredient: c.activeIngredient || item.activeIngredient,
                rateField: c.rateField || item.rateField,
                rateHome: c.rateHome || item.rateHome,
                applicationType: c.applicationType || item.applicationType,
                category: c.category || item.category,
                systemicType: c.systemicType || item.systemicType,
                preCare: c.preCare ?? item.preCare,
                controls: Object.keys(c.controls || {}).length > 0 ? c.controls : item.controls,
                crops: item.crops.length > 0 ? item.crops : suggested,
              };
            })
          );
        }
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Помилка пакетного завантаження деталей.');
    } finally {
      setIsBatchEnriching(false);
    }
  };

  const parsedCounts = useMemo(() => {
    return {
      all: reviewItems.length,
      newCount: reviewItems.filter((i) => !i.candidate.alreadyInCatalog).length,
      vegCount: reviewItems.filter((i) => i.candidate.suggestedCrops.length > 0).length,
      selectedCount: reviewItems.filter((i) => i.selected).length,
      readyToSave: reviewItems.filter(
        (i) =>
          i.selected &&
          i.productName.trim().length > 0 &&
          i.activeIngredient.trim().length > 0 &&
          i.crops.length > 0
      ),
    };
  }, [reviewItems]);

  const handleApplyBulkCropsToSelected = (cropsToApply: CropType[]) => {
    if (cropsToApply.length === 0) return;
    setReviewItems((prev) =>
      prev.map((item) =>
        item.selected
          ? {
              ...item,
              crops: Array.from(new Set([...item.crops, ...cropsToApply])),
            }
          : item
      )
    );
  };

  const handleSaveSelectedParsed = async () => {
    const selected = reviewItems.filter((i) => i.selected);
    if (selected.length === 0) return;

    const incomplete = selected.filter(
      (i) => !i.productName.trim() || !i.activeIngredient.trim() || i.crops.length === 0
    );
    if (incomplete.length > 0) {
      setParseError(
        isUk
          ? `У ${incomplete.length} обраних препаратах бракує діючої речовини або не вибрано жодної культури (наприклад: «${incomplete[0].productName}»). Натисніть «Деталі зі сторінки» або заповніть вручну.`
          : `${incomplete.length} selected item(s) are missing active ingredient or crops (e.g. "${incomplete[0].productName}").`
      );
      return;
    }

    setIsSavingParsedBatch(true);
    setParseError(null);
    try {
      const payload: SaveCustomProductInput[] = selected.map((item) => ({
        productName: item.productName.trim(),
        productType: item.productType,
        manufacturer: item.manufacturer.trim() || undefined,
        formulation: item.formulation.trim() || undefined,
        activeIngredient: item.activeIngredient.trim(),
        resistanceCode: item.resistanceCode.trim() || undefined,
        category: item.productType === 'fungicide' ? item.category : undefined,
        applicationType: item.productType !== 'herbicide' ? item.applicationType : undefined,
        systemicType: item.productType === 'insecticide' ? item.systemicType : undefined,
        preCare: item.productType === 'insecticide' ? item.preCare : undefined,
        rateField: item.rateField.trim() || undefined,
        rateHome: item.rateHome.trim() || undefined,
        controls: item.productType !== 'herbicide' ? item.controls : undefined,
        applicationInfo: item.productType === 'herbicide' ? item.rateField.trim() || undefined : undefined,
        crops: item.crops,
        sourceType: 'parsed',
        sourceName: item.candidate.sourceName,
        sourceUrl: item.candidate.sourceUrl,
      }));

      const savedCount = await onSaveCustomProductsBatch(payload);
      setReviewItems((prev) => prev.filter((i) => !i.selected));
      setCatalogNotice(
        isUk
          ? `Додано/оновлено ${savedCount} нових препаратів у базі даних та прив’язано до вибраних культур.`
          : `Saved ${savedCount} product(s) to the database and assigned to chosen crops.`
      );
      setActiveTab('catalog');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Помилка збереження обраних препаратів.');
    } finally {
      setIsSavingParsedBatch(false);
    }
  };

  const handleDeleteCustom = async (productId: string, name: string) => {
    setDeletingId(productId);
    try {
      await onDeleteCustomProduct(productId);
      setCatalogNotice(
        isUk ? `Користувацький запис «${name}» видалено.` : `Removed custom entry "${name}".`
      );
    } finally {
      setDeletingId(null);
    }
  };

  const typeLabel = (type: CustomProductType) => {
    if (type === 'fungicide') return isUk ? 'Фунгіцид' : 'Fungicide';
    if (type === 'insecticide') return isUk ? 'Інсектицид' : 'Insecticide';
    return isUk ? 'Гербіцид' : 'Herbicide';
  };

  const renderSoilApplicationEditor = () => (
    <div className="pt-3 border-t border-slate-100 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">
          {isUk ? 'Характеристика ґрунтового внесення:' : 'Soil Application Characteristic:'}
        </span>
        <span className="text-[11px] font-medium text-amber-800">
          {getSoilCapabilityLabel(formSoilCapability, language)}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {isUk ? 'Можливість внесення у ґрунт' : 'Soil Application Support'}
          </label>
          <select
            value={formSoilCapability}
            onChange={(e) =>
              handleChangeFormSoilCapability(e.target.value as SoilApplicationCapability)
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="none">
              {getSoilCapabilityLabel('none', language)}
            </option>
            <option value="soil_only">
              {getSoilCapabilityLabel('soil_only', language)}
            </option>
            <option value="dual">
              {getSoilCapabilityLabel('dual', language)}
            </option>
          </select>
        </div>

        {formSoilCapability !== 'none' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isUk ? 'Норма для ґрунтового внесення' : 'Soil Application Rate'}
            </label>
            <input
              type="text"
              maxLength={120}
              value={formSoilRate}
              onChange={(e) => setFormSoilRate(e.target.value)}
              placeholder={
                isUk
                  ? 'Напр.: 0,5–1,5 л/га (фертигація / у борозну)'
                  : 'e.g. 0.5–1.5 L/ha (fertigation / in-furrow)'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
            />
          </div>
        )}
      </div>

      {formSoilCapability !== 'none' && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-700">
            {isUk ? 'Способи ґрунтового внесення:' : 'Soil Application Methods:'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
            {SOIL_APPLICATION_METHOD_DEFINITIONS.map((def) => {
              const checked = formSoilMethods.includes(def.key);
              return (
                <label
                  key={def.key}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                    checked
                      ? 'border-amber-300 bg-amber-50/80 text-amber-950 font-medium'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => handleToggleFormSoilMethod(def.key, e.target.checked)}
                    className="rounded border-slate-300 text-amber-600"
                  />
                  <span className="leading-tight">{isUk ? def.uk : def.en}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          {isUk
            ? 'Регламент / примітка щодо ґрунтового внесення'
            : 'Soil Application Notes / Restrictions'}
        </label>
        <input
          type="text"
          maxLength={300}
          value={formSoilNote}
          onChange={(e) => setFormSoilNote(e.target.value)}
          placeholder={
            isUk
              ? 'Напр.: вносити через крапельне зрошення або у вологий ґрунт перед висадкою розсади'
              : 'e.g. Apply via drip irrigation or to moist soil before transplanting'
          }
          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {isUk ? 'База даних обраних препаратів' : 'Selected Pesticide Products Database'}
            </h2>
            <CollapsibleInfo variant="inline" className="mt-1.5">
              <p className="text-sm text-slate-600 max-w-2xl">
                {isUk
                  ? 'Єдиний довідник обраних препаратів бази даних із підтримкою ручного додавання, парсингу нових препаратів для овочів та прив’язки до конкретних культур.'
                  : 'Centralized directory of selected pesticides supporting manual additions, live vegetable pesticide scraping, and selective crop assignment.'}
              </p>
            </CollapsibleInfo>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('parse');
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {isUk ? 'Парсинг нових препаратів' : 'Parse New Pesticides'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetManualForm();
                setActiveTab('manual');
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {isUk ? '+ Додати вручну' : '+ Add Manually'}
            </button>
          </div>
        </div>

        {/* Metrics Strip (tabular-nums, unboxed subtle separators) */}
        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm tabular-nums">
          <div>
            <div className="text-xs text-slate-500">{isUk ? 'Усього в базі' : 'Total Products'}</div>
            <div className="text-xl font-bold text-slate-900">{stats.total}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{isUk ? 'Фунгіциди' : 'Fungicides'}</div>
            <div className="text-xl font-bold text-blue-700">{stats.fungicides}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{isUk ? 'Інсектициди' : 'Insecticides'}</div>
            <div className="text-xl font-bold text-rose-700">{stats.insecticides}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{isUk ? 'Гербіциди' : 'Herbicides'}</div>
            <div className="text-xl font-bold text-amber-700">{stats.herbicides}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{isUk ? 'Додані / спарсені' : 'Custom / Parsed'}</div>
            <div className="text-xl font-bold text-emerald-700">{stats.custom}</div>
          </div>
        </div>

        {/* Auth Sync Notice */}
        {!firebaseUser && (
          <CollapsibleInfo
            variant="banner"
            tone="neutral"
            className="mt-4"
            title={t('dbAuthRequiredTitle')}
            actionSlot={
              <button
                type="button"
                onClick={() => void onSignInGoogle().catch(() => {})}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {isUk ? 'Увійти через Google' : 'Sign in with Google'}
              </button>
            }
          >
            <p className="text-xs text-slate-600">
              {isUk
                ? 'Ви працюєте у локальній сесії. Увійдіть через Google, щоб нові та спарсені препарати зберігалися у хмарній базі Firestore постійно.'
                : 'Working in local session. Sign in with Google to persist custom and parsed products in Firestore.'}
            </p>
          </CollapsibleInfo>
        )}

        {dbError && (
          <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {dbError}
          </div>
        )}

        {catalogNotice && (
          <div className="mt-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
            <span>{catalogNotice}</span>
            <button
              type="button"
              onClick={() => setCatalogNotice(null)}
              className="text-emerald-700 font-semibold hover:underline shrink-0"
            >
              {isUk ? 'Приховати' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'catalog'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {isUk ? `Усі препарати (${stats.total})` : `All Products (${stats.total})`}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('parse')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'parse'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {isUk ? 'Парсинг для овочів' : 'Parse Vegetable Products'}
            {reviewItems.length > 0 ? ` (${reviewItems.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              resetManualForm();
              setActiveTab('manual');
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'manual'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {isUk ? 'Додати вручну' : 'Add Manually'}
          </button>
        </div>
      </div>

      {/* TAB 1: UNIFIED PRODUCTS CATALOG */}
      {activeTab === 'catalog' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col lg:flex-row gap-3">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                isUk
                  ? 'Пошук за назвою, діючою речовиною, виробником або FRAC/IRAC...'
                  : 'Search by product name, active ingredient, manufacturer, or FRAC/IRAC...'
              }
              className="flex-grow px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <select
              value={typeFilter}
              onChange={(e) => {
                const nextType = e.target.value as 'all' | CustomProductType;
                setTypeFilter(nextType);
                if (nextType !== 'all' && nextType !== 'fungicide') {
                  setRotDiseaseFilter('all');
                }
              }}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="all">{isUk ? 'Усі типи' : 'All types'}</option>
              <option value="fungicide">{isUk ? 'Фунгіциди' : 'Fungicides'}</option>
              <option value="insecticide">{isUk ? 'Інсектициди' : 'Insecticides'}</option>
              <option value="herbicide">{isUk ? 'Гербіциди' : 'Herbicides'}</option>
            </select>
            {(typeFilter === 'all' || typeFilter === 'fungicide') && (
              <select
                value={rotDiseaseFilter}
                onChange={(e) => setRotDiseaseFilter(e.target.value as 'all' | RotDiseaseKey)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="all">{isUk ? 'Гнилі: Усі види' : 'Rots: All types'}</option>
                {ROT_DISEASE_DEFINITIONS.map((def) => (
                  <option key={def.key} value={def.key}>
                    {isUk ? def.uk : def.en}
                  </option>
                ))}
              </select>
            )}
            <select
              value={soilFilter}
              onChange={(e) =>
                setSoilFilter(e.target.value as 'all' | 'any_soil' | 'soil_only' | 'dual' | 'none')
              }
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="all">{isUk ? 'Ґрунтове: Усі' : 'Soil: All'}</option>
              <option value="any_soil">
                {isUk ? 'Допускає ґрунтове внесення' : 'Supports soil application'}
              </option>
              <option value="soil_only">
                {isUk ? 'Лише ґрунтове внесення' : 'Soil application only'}
              </option>
              <option value="dual">
                {isUk ? 'Ґрунтове + листкове' : 'Soil + foliar'}
              </option>
              <option value="none">
                {isUk ? 'Не вноситься у ґрунт' : 'Not for soil'}
              </option>
            </select>
            <select
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value as 'all' | CropType)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="all">{isUk ? 'Усі культури' : 'All crops'}</option>
              {ALL_CROP_TYPES.map((c) => (
                <option key={c} value={c}>
                  {t(c)}
                </option>
              ))}
            </select>
            <select
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value as 'all' | 'custom' | 'builtin')}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="all">{isUk ? 'Усі джерела' : 'All sources'}</option>
              <option value="custom">{isUk ? 'Додані / спарсені' : 'Custom / Parsed'}</option>
              <option value="builtin">{isUk ? 'Базовий каталог' : 'Built-in catalog'}</option>
            </select>
            {euSubstances && (
              <select
                value={euFilter}
                onChange={(e) => setEuFilter(e.target.value as 'all' | ProductEuCheckStatus)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="all">{isUk ? 'ЄС: Усі статуси' : 'EU: All statuses'}</option>
                <option value="approved">{t('euBadgeApproved')}</option>
                <option value="approved_warning">{t('euBadgeWarning')}</option>
                <option value="pending">{t('euBadgePending')}</option>
                <option value="not_approved">{t('euBadgeNotApproved')}</option>
                <option value="not_found">{t('euBadgeNotFound')}</option>
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500 tabular-nums">
              {isUk
                ? `Показано ${filteredCatalog.length} з ${unifiedProducts.length} препаратів`
                : `Showing ${filteredCatalog.length} of ${unifiedProducts.length} products`}
            </div>
            {filteredCatalog.length > 0 && (
              <button
                type="button"
                onClick={toggleExpandAllVisible}
                className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 transition-colors"
              >
                {areAllVisibleExpanded
                  ? isUk
                    ? 'Згорнути повні характеристики'
                    : 'Collapse full details'
                  : isUk
                    ? 'Розгорнути повні характеристики всіх'
                    : 'Expand all product details'}
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-2 py-4">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div key={idx} className="h-11 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-slate-200 rounded-lg">
              <p className="text-sm text-slate-600 mb-3">
                {isUk ? 'Препаратів за заданим фільтром не знайдено.' : 'No matching products found.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setTypeFilter('all');
                  setRotDiseaseFilter('all');
                  setSoilFilter('all');
                  setCropFilter('all');
                  setOriginFilter('all');
                  setEuFilter('all');
                }}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {isUk ? 'Скинути фільтри' : 'Reset filters'}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-3">{isUk ? 'Препарат і виробник' : 'Product & Manufacturer'}</th>
                    <th className="py-2.5 pr-3">{isUk ? 'Тип, дія і спосіб' : 'Type, Mode & Timing'}</th>
                    <th className="py-2.5 pr-3">{isUk ? 'Форма / FRAC-IRAC / Ліміт' : 'Form / FRAC-IRAC / Limit'}</th>
                    <th className="py-2.5 pr-3">{isUk ? 'Діюча речовина' : 'Active Ingredient'}</th>
                    <th className="py-2.5 pr-3">{isUk ? 'Спектр дії' : 'Control Spectrum'}</th>
                    <th className="py-2.5 pr-3">{isUk ? 'Норми витрати' : 'Application Rates'}</th>
                    <th className="py-2.5 pr-3">{isUk ? 'Культури' : 'Crops'}</th>
                    <th className="py-2.5 pr-3">{isUk ? 'Ціна, склад і сумісність' : 'Price, Stock & Mix'}</th>
                    <th className="py-2.5 text-right">{isUk ? 'Дії' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredCatalog.map((item) => {
                    const rowKey = `${item.productName}::${item.productType}`;
                    const meta = getProductCatalogMeta.get(rowKey);
                    const isExpanded = Boolean(expandedRowKeys[rowKey]);
                    const effFormulation = meta?.formulation || item.formulation;
                    const effFormulationFull = meta?.formulationFull || '';
                    const resistance = meta?.resistance;
                    const maxApps = meta?.maxApplications ?? 2;
                    const priceEntry = meta?.priceEntry;
                    const normalizedUnitPrice = meta?.normalizedUnitPrice;
                    const stockEntry = meta?.stockEntry;
                    const compatWarnings = meta?.compatibilityWarnings || [];

                    const fungicideCategoryText =
                      item.productType === 'fungicide'
                        ? item.category === 1
                          ? isUk ? 'Контактний' : 'Contact'
                          : item.category === 3
                            ? isUk ? 'Біологічний' : 'Biological'
                            : isUk ? 'Системний' : 'Systemic'
                        : '';

                    const applicationMethodText =
                      item.productType !== 'herbicide'
                        ? item.applicationType === 'soil'
                          ? isUk ? 'Ґрунтовий / під корінь' : 'Soil / drench'
                          : isUk ? 'Листковий' : 'Foliar'
                        : '';

                    const herbicideTimeText =
                      item.productType === 'herbicide'
                        ? item.applicationTime === 'до'
                          ? isUk ? 'До сходів' : 'Pre-emergence'
                          : item.applicationTime === 'до/після'
                            ? isUk ? 'До / після сходів' : 'Pre / Post-emergence'
                            : isUk ? 'Після сходів' : 'Post-emergence'
                        : '';

                    const activeControlsList =
                      item.productType === 'fungicide'
                        ? FUNGICIDE_CONTROLS.filter((c) => Boolean(item.controls?.[c.key])).map((c) =>
                            isUk ? c.uk : c.en
                          )
                        : item.productType === 'insecticide'
                          ? INSECTICIDE_CONTROLS.filter((c) => Boolean(item.controls?.[c.key])).map((c) =>
                              isUk ? c.uk : c.en
                            )
                          : [];

                    const effectiveRotDetails =
                      item.productType === 'fungicide'
                        ? getEffectiveFungicideRotDetails(item.productName, item.rotDetails)
                        : {};
                    const activeRotDefs =
                      item.productType === 'fungicide'
                        ? ROT_DISEASE_DEFINITIONS.filter((def) => Boolean(effectiveRotDetails[def.key]))
                        : [];

                    const cropDetails = item.cropDetails || [];
                    const hasPerCropRateDifferences =
                      cropDetails.length > 1 &&
                      new Set(
                        cropDetails.map(
                          (cd) =>
                            `${cd.rateField || cd.applicationInfo || ''}||${cd.rateHome || ''}`
                        )
                      ).size > 1;

                    const localizedRateField = item.rateField
                      ? localizeRate(item.rateField, language)
                      : '';
                    const localizedRateHome = item.rateHome
                      ? localizeRate(item.rateHome, language)
                      : '';

                    const soilProfile = getEffectiveSoilApplicationProfile({
                      productName: item.productName,
                      productType: item.productType,
                      applicationType: item.applicationType,
                      applicationTime: item.applicationTime,
                      soilApplication: item.soilApplication,
                    });
                    const soilSupported = supportsSoilApplication(soilProfile);
                    const soilShortLabel = getSoilCapabilityShortLabel(soilProfile.capability, language);
                    const soilMethodsShort = (soilProfile.methods || [])
                      .map((m) => getSoilMethodLabel(m, language, true))
                      .join(', ');

                    const allCropsLabel = item.crops.map((c) => t(c)).join(', ');

                    return (
                      <React.Fragment key={rowKey}>
                        <tr className="hover:bg-slate-50/70 transition-colors align-top">
                          {/* 1. Product & Manufacturer */}
                          <td className="py-3 pr-3 min-w-[160px]">
                            <div className="font-semibold text-slate-900">{item.productName}</div>
                            <div className="text-xs text-slate-500 mt-0.5 space-y-0.5">
                              <div>{item.manufacturer || (isUk ? 'Інше' : 'Other')}</div>
                              <div className={item.isCustom ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                                {item.isCustom
                                  ? isBuiltInCatalogProduct(item.productName, item.productType)
                                    ? isUk
                                      ? 'Базовий · змінено користувачем'
                                      : 'Built-in · User edited'
                                    : item.sourceType === 'parsed'
                                      ? isUk
                                        ? `Спарсено (${item.sourceName || 'сайт'})`
                                        : `Parsed (${item.sourceName || 'web'})`
                                      : isUk
                                        ? 'Додано вручну'
                                        : 'Custom'
                                  : isUk
                                    ? 'Базовий каталог'
                                    : 'Built-in'}
                              </div>
                            </div>
                          </td>

                          {/* 2. Type, Mode, Application Method, Soil Characteristic, PreCare, Registration */}
                          <td className="py-3 pr-3 text-xs text-slate-700 min-w-[165px]">
                            <div className="font-semibold text-slate-900">{typeLabel(item.productType)}</div>
                            {item.productType === 'fungicide' && (
                              <div className="text-slate-600 mt-0.5 space-y-0.5">
                                <div>{fungicideCategoryText}</div>
                                <div className="text-slate-500">{applicationMethodText}</div>
                              </div>
                            )}
                            {item.productType === 'insecticide' && (
                              <div className="text-slate-600 mt-0.5 space-y-0.5">
                                <div>{item.systemicType || (isUk ? 'контактний' : 'contact')}</div>
                                <div className="text-slate-500">{applicationMethodText}</div>
                                {item.preCare && (
                                  <div className="text-emerald-700 font-semibold">
                                    {isUk ? 'PreCare (безпечний для бджіл)' : 'PreCare (pollinator-safe)'}
                                  </div>
                                )}
                              </div>
                            )}
                            {item.productType === 'herbicide' && (
                              <div className="text-slate-600 mt-0.5 space-y-0.5">
                                <div>{herbicideTimeText}</div>
                                <div className="text-slate-500 tabular-nums">
                                  {isUk ? 'Реєстр. UA:' : 'Reg. UA:'}{' '}
                                  <span className="font-semibold text-slate-800">
                                    {item.registrationUA || '+'}
                                  </span>
                                  {item.registrationWorld && (
                                    <>
                                      {' · '}
                                      {isUk ? 'Світ:' : 'World:'}{' '}
                                      <span className="font-semibold text-slate-800">
                                        {item.registrationWorld}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            )}
                            <div className="mt-1.5 pt-1 border-t border-slate-100 space-y-0.5">
                              <div
                                className={`font-semibold ${
                                  soilProfile.capability === 'soil_only'
                                    ? 'text-amber-800'
                                    : soilProfile.capability === 'dual'
                                      ? 'text-teal-700'
                                      : 'text-slate-400 font-normal'
                                }`}
                              >
                                {soilShortLabel}
                              </div>
                              {soilSupported && soilMethodsShort && (
                                <div
                                  className="text-[11px] text-slate-500 line-clamp-2"
                                  title={soilMethodsShort}
                                >
                                  {soilMethodsShort}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* 3. Formulation, FRAC/IRAC & Rotation Limit */}
                          <td className="py-3 pr-3 text-xs text-slate-700 min-w-[140px]">
                            <div className="font-medium text-slate-800">
                              {effFormulation ? (
                                <span title={effFormulationFull}>{effFormulation}</span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>
                            {resistance && resistance.displayBadge && resistance.system && (
                              <div className="mt-1">
                                <ResistanceClassBadge
                                  system={resistance.system}
                                  codes={resistance.codes}
                                  label={resistance.displayBadge}
                                />
                              </div>
                            )}
                            {!resistance?.displayBadge && item.resistanceCode && (
                              <div className="font-mono text-slate-700 mt-0.5">{item.resistanceCode}</div>
                            )}
                            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                              {isUk ? `Ротація: макс. ${maxApps}×` : `Rotation: max ${maxApps}×`}
                            </div>
                          </td>

                          {/* 4. Active Ingredient (UK + EN) & EU Status */}
                          <td className="py-3 pr-3 text-xs text-slate-700 max-w-[215px]">
                            <div className="font-medium text-slate-800">{item.activeIngredient || '—'}</div>
                            {item.activeIngredientEN && (
                              <div className="text-slate-400 mt-0.5">{item.activeIngredientEN}</div>
                            )}
                            {(() => {
                              const euCheck = euCheckByRowKey.get(rowKey);
                              if (!euCheck) return null;
                              const badgeCls =
                                euCheck.overallStatus === 'approved'
                                  ? 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                                  : euCheck.overallStatus === 'approved_warning'
                                    ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                    : euCheck.overallStatus === 'pending'
                                      ? 'bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100'
                                      : euCheck.overallStatus === 'not_approved'
                                        ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                                        : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200';
                              const badgeText =
                                euCheck.overallStatus === 'approved'
                                  ? t('euBadgeApproved')
                                  : euCheck.overallStatus === 'approved_warning'
                                    ? t('euBadgeWarning')
                                    : euCheck.overallStatus === 'pending'
                                      ? t('euBadgePending')
                                      : euCheck.overallStatus === 'not_approved'
                                        ? t('euBadgeNotApproved')
                                        : t('euBadgeNotFound');
                              return (
                                <button
                                  type="button"
                                  onClick={() => setEuInspectorResult(euCheck)}
                                  className={`mt-1.5 inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors whitespace-nowrap ${badgeCls}`}
                                  title={t('euReportTitle')}
                                >
                                  {badgeText}
                                </button>
                              );
                            })()}
                          </td>

                          {/* 5. Control Spectrum / Herbicide Target */}
                          <td className="py-3 pr-3 text-xs text-slate-700 max-w-[210px]">
                            {item.productType !== 'herbicide' ? (
                              <div className="space-y-1">
                                {activeControlsList.length > 0 ? (
                                  <div>{activeControlsList.join(', ')}</div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                                {item.productType === 'fungicide' && activeRotDefs.length > 0 && (
                                  <div
                                    className="text-[11px] text-emerald-800 leading-snug"
                                    title={activeRotDefs.map((d) => (isUk ? d.uk : d.en)).join(', ')}
                                  >
                                    <span className="font-semibold">
                                      {isUk
                                        ? `Гнилі (${activeRotDefs.length}/${ROT_DISEASE_DEFINITIONS.length}): `
                                        : `Rots (${activeRotDefs.length}/${ROT_DISEASE_DEFINITIONS.length}): `}
                                    </span>
                                    <span className="text-slate-600">
                                      {activeRotDefs
                                        .slice(0, 3)
                                        .map((d) => (isUk ? d.uk : d.en))
                                        .join(', ')}
                                      {activeRotDefs.length > 3 ? ` +${activeRotDefs.length - 3}` : ''}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {item.spectrum ? (
                                  <div className="tabular-nums text-slate-700">
                                    {isUk
                                      ? `Чутл.: ${item.spectrum.sensitive.length} · Помір.: ${item.spectrum.moderatelySensitive.length} · Стійк.: ${item.spectrum.resistant.length}`
                                      : `Sens.: ${item.spectrum.sensitive.length} · Mod.: ${item.spectrum.moderatelySensitive.length} · Res.: ${item.spectrum.resistant.length}`}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                                {item.description && (
                                  <div className="text-slate-500 line-clamp-2" title={item.description}>
                                    {item.description}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* 6. Application Rates */}
                          <td className="py-3 pr-3 text-xs text-slate-700 tabular-nums max-w-[190px]">
                            {localizedRateField && (
                              <div className={item.productType === 'herbicide' ? 'line-clamp-2' : ''}>
                                <span className="text-slate-500">{isUk ? 'Поле: ' : 'Field: '}</span>
                                <span className="font-medium text-slate-800">{localizedRateField}</span>
                              </div>
                            )}
                            {localizedRateHome && (
                              <div className="text-slate-600 mt-0.5">
                                <span className="text-slate-400">{isUk ? 'Дім: ' : 'Home: '}</span>
                                {localizedRateHome}
                              </div>
                            )}
                            {!localizedRateField && !localizedRateHome && (
                              <span className="text-slate-400">—</span>
                            )}
                            {hasPerCropRateDifferences && (
                              <div className="text-[11px] text-amber-700 font-medium mt-0.5">
                                {isUk ? 'Є норми по культурах' : 'Varies by crop'}
                              </div>
                            )}
                          </td>

                          {/* 7. Crops */}
                          <td className="py-3 pr-3 text-xs text-slate-700 max-w-[180px]">
                            <div className="font-medium text-slate-800 tabular-nums">
                              {item.crops.length} {isUk ? 'культ.' : 'crops'}
                            </div>
                            <div className="text-slate-500 mt-0.5 line-clamp-2" title={allCropsLabel}>
                              {allCropsLabel}
                            </div>
                          </td>

                          {/* 8. Price, Warehouse Stock & Tank-Mix Compatibility */}
                          <td className="py-3 pr-3 text-xs text-slate-700 tabular-nums min-w-[155px]">
                            <div>
                              {priceEntry ? (
                                <div>
                                  <span className="font-semibold text-slate-900">
                                    {formatMoney(priceEntry.price, priceEntry.currency, language)}
                                  </span>
                                  <span className="text-slate-500">
                                    {' '}
                                    / {priceEntry.packAmount} {priceEntry.packUnit}
                                  </span>
                                  {normalizedUnitPrice && (
                                    <div className="text-[11px] text-emerald-700">
                                      {formatMoney(
                                        normalizedUnitPrice.pricePerStandard,
                                        priceEntry.currency,
                                        language
                                      )}{' '}
                                      / {normalizedUnitPrice.standardUnit}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">
                                  {isUk ? 'Ціна: —' : 'Price: —'}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5">
                              {stockEntry && stockEntry.quantity > 0 ? (
                                <span className="text-sky-700 font-medium">
                                  {isUk ? 'Склад: ' : 'Stock: '}
                                  {stockEntry.quantity} {stockEntry.unit}
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  {isUk ? 'Склад: 0' : 'Stock: 0'}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {compatWarnings.length > 0
                                ? isUk
                                  ? `Сумісність: ${compatWarnings.length} застер.`
                                  : `Mix alerts: ${compatWarnings.length}`
                                : isUk
                                  ? 'Сумісність: без зауваж.'
                                  : 'Mix: no alerts'}
                            </div>
                          </td>

                          {/* 9. Actions */}
                          <td className="py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleExpandRow(rowKey)}
                                aria-expanded={isExpanded}
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                  isExpanded
                                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                {isExpanded ? t('collapseAction') : t('expandAction')}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditOrExtendProduct(item)}
                                className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
                              >
                                {isUk ? 'Редагувати' : 'Edit'}
                              </button>
                              {item.customEntry && (
                                <button
                                  type="button"
                                  disabled={deletingId === item.customEntry.id}
                                  onClick={() =>
                                    void handleDeleteCustom(item.customEntry!.id, item.productName)
                                  }
                                  className="px-2.5 py-1 rounded-md border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                                >
                                  {isBuiltInCatalogProduct(item.productName, item.productType)
                                    ? isUk ? 'Скинути' : 'Reset'
                                    : isUk ? 'Видалити' : 'Delete'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Expanded Full Product Characteristics Passport */}
                        {isExpanded && (
                          <tr className="bg-slate-50/80">
                            <td colSpan={9} className="px-4 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200">
                                <div className="text-xs font-semibold text-slate-700">
                                  {item.productName} · {typeLabel(item.productType)}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openEditOrExtendProduct(item)}
                                  className="px-3 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors"
                                >
                                  {isUk ? 'Редагувати характеристики' : 'Edit Specifications'}
                                </button>
                              </div>
                              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs text-slate-700">
                                {/* Block A: Identity, Formulation, Resistance & Registration */}
                                <div className="space-y-2.5">
                                  <div className="font-bold text-slate-900 text-xs pb-1 border-b border-slate-200">
                                    {isUk ? 'Загальні характеристики та резистентність' : 'General Specifications & Resistance'}
                                  </div>
                                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                                    <dt className="text-slate-500">{isUk ? 'Виробник:' : 'Manufacturer:'}</dt>
                                    <dd className="font-medium text-slate-900">{item.manufacturer || '—'}</dd>

                                    <dt className="text-slate-500">{isUk ? 'Форма:' : 'Formulation:'}</dt>
                                    <dd className="font-medium text-slate-900">
                                      {effFormulationFull || effFormulation || '—'}
                                    </dd>

                                    <dt className="text-slate-500">{isUk ? 'Діюча речовина:' : 'Active ingredient:'}</dt>
                                    <dd className="font-medium text-slate-900">
                                      {item.activeIngredient}
                                      {item.activeIngredientEN ? ` (${item.activeIngredientEN})` : ''}
                                    </dd>

                                    {item.productType === 'fungicide' && (
                                      <>
                                        <dt className="text-slate-500">{isUk ? 'Категорія дії:' : 'Action category:'}</dt>
                                        <dd className="font-medium text-slate-900">{fungicideCategoryText}</dd>
                                        <dt className="text-slate-500">{isUk ? 'Спосіб внесення:' : 'Application:'}</dt>
                                        <dd className="font-medium text-slate-900">{applicationMethodText}</dd>
                                      </>
                                    )}

                                    {item.productType === 'insecticide' && (
                                      <>
                                        <dt className="text-slate-500">{isUk ? 'Механізм дії:' : 'Action type:'}</dt>
                                        <dd className="font-medium text-slate-900">{item.systemicType || '—'}</dd>
                                        <dt className="text-slate-500">{isUk ? 'Спосіб внесення:' : 'Application:'}</dt>
                                        <dd className="font-medium text-slate-900">{applicationMethodText}</dd>
                                        <dt className="text-slate-500">{isUk ? 'Запилювачі (PreCare):' : 'Pollinator safety:'}</dt>
                                        <dd className="font-medium text-slate-900">
                                          {item.preCare
                                            ? isUk ? 'Так (безпечний)' : 'Yes (safe)'
                                            : isUk ? 'Ні / стандартний регламент' : 'No / standard precautions'}
                                        </dd>
                                      </>
                                    )}

                                    {item.productType === 'herbicide' && (
                                      <>
                                        <dt className="text-slate-500">{isUk ? 'Період внесення:' : 'Timing:'}</dt>
                                        <dd className="font-medium text-slate-900">{herbicideTimeText}</dd>
                                        <dt className="text-slate-500">{isUk ? 'Реєстрація:' : 'Registration:'}</dt>
                                        <dd className="font-medium text-slate-900 tabular-nums">
                                          UA: {item.registrationUA || '+'}
                                          {item.registrationWorld ? ` · ${isUk ? 'Світ' : 'World'}: ${item.registrationWorld}` : ''}
                                        </dd>
                                      </>
                                    )}

                                    <dt className="text-slate-500">{isUk ? 'Ґрунтове внесення:' : 'Soil application:'}</dt>
                                    <dd className="space-y-1">
                                      <div
                                        className={`font-semibold ${
                                          soilProfile.capability === 'soil_only'
                                            ? 'text-amber-800'
                                            : soilProfile.capability === 'dual'
                                              ? 'text-teal-700'
                                              : 'text-slate-500 font-medium'
                                        }`}
                                      >
                                        {getSoilCapabilityLabel(soilProfile.capability, language)}
                                      </div>
                                      {soilSupported && soilProfile.methods && soilProfile.methods.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                          {soilProfile.methods.map((methodKey) => (
                                            <span
                                              key={methodKey}
                                              className="inline-flex items-center px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-900 text-[10px] font-medium"
                                            >
                                              {getSoilMethodLabel(methodKey, language, true)}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                      {soilSupported && soilProfile.soilRate && (
                                        <div className="text-[11px] text-slate-700 tabular-nums">
                                          <span className="text-slate-500">
                                            {isUk ? 'Норма у ґрунт: ' : 'Soil rate: '}
                                          </span>
                                          <span className="font-semibold">{soilProfile.soilRate}</span>
                                        </div>
                                      )}
                                      {soilProfile.soilNote && (
                                        <div className="text-[11px] text-slate-600 leading-snug">
                                          {soilProfile.soilNote}
                                        </div>
                                      )}
                                    </dd>

                                    <dt className="text-slate-500">{isUk ? 'Ліміт у ротації:' : 'Rotation limit:'}</dt>
                                    <dd className="font-medium text-slate-900 tabular-nums">
                                      {isUk ? `${maxApps}× за систему захисту` : `${maxApps}× per protection plan`}
                                    </dd>

                                    {getSafeExternalHref(item.sourceUrl) && (
                                      <>
                                        <dt className="text-slate-500">{isUk ? 'Джерело:' : 'Source URL:'}</dt>
                                        <dd>
                                          <a
                                            href={getSafeExternalHref(item.sourceUrl)!}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-emerald-700 hover:underline break-all"
                                          >
                                            {item.sourceName || item.sourceUrl} ↗
                                          </a>
                                        </dd>
                                      </>
                                    )}
                                  </dl>

                                  {/* FRAC / IRAC Details */}
                                  {resistance && resistance.codes.length > 0 && (
                                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                                      <div className="font-semibold text-slate-900">
                                        {resistance.displayBadge}
                                        {resistance.isMultiSiteOnly
                                          ? isUk ? ' · Багатосайтова дія' : ' · Multi-site'
                                          : isUk ? ' · Односайтова дія' : ' · Single-site'}
                                      </div>
                                      {resistance.codes.map((metaCode) => (
                                        <div key={metaCode.code} className="text-[11px] text-slate-600 space-y-0.5">
                                          <div>
                                            <span className="font-semibold text-slate-800">
                                              {resistance.system} {metaCode.code}:
                                            </span>{' '}
                                            {isUk ? metaCode.groupNameUK : metaCode.groupNameEN}
                                            {' · '}
                                            <span>
                                              {isUk ? 'Ризик:' : 'Risk:'}{' '}
                                              {metaCode.risk === 'high'
                                                ? isUk ? 'високий' : 'high'
                                                : metaCode.risk === 'medium'
                                                  ? isUk ? 'середній' : 'medium'
                                                  : isUk ? 'низький' : 'low'}
                                            </span>
                                            {metaCode.maxPerSeason && (
                                              <span>
                                                {' · '}
                                                {isUk
                                                  ? `макс. ${metaCode.maxPerSeason}×/сезон`
                                                  : `max ${metaCode.maxPerSeason}×/season`}
                                              </span>
                                            )}
                                          </div>
                                          {metaCode.noteUK && isUk && (
                                            <div className="text-amber-800">{metaCode.noteUK}</div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* Block B: Full Control Spectrum / Herbicide Description & Weed Spectrum */}
                                <div className="space-y-2.5">
                                  <div className="font-bold text-slate-900 text-xs pb-1 border-b border-slate-200">
                                    {item.productType === 'herbicide'
                                      ? isUk ? 'Опис, регламент та спектр бур’янів' : 'Description, Usage & Weed Spectrum'
                                      : isUk ? 'Повний спектр контрольованих об’єктів' : 'Full Control Spectrum'}
                                  </div>

                                  {item.productType === 'fungicide' && (
                                    <div className="space-y-3">
                                      <div className="grid grid-cols-2 gap-2">
                                        {FUNGICIDE_CONTROLS.map((ctrl) => {
                                          const isOn = Boolean(item.controls?.[ctrl.key]);
                                          return (
                                            <div
                                              key={ctrl.key}
                                              className={`flex items-center gap-1.5 ${
                                                isOn ? 'text-slate-900 font-medium' : 'text-slate-400'
                                              }`}
                                            >
                                              <span>{isOn ? '✓' : '—'}</span>
                                              <span>{isUk ? ctrl.uk : ctrl.en}</span>
                                            </div>
                                          );
                                        })}
                                      </div>

                                      <div className="pt-2.5 border-t border-slate-200 space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-semibold text-slate-800 text-[11px]">
                                            {isUk
                                              ? 'Деталізація контролю гнилей та плямистостей'
                                              : 'Detailed Rot & Foliar Disease Control'}
                                          </span>
                                          <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                                            {activeRotDefs.length}/{ROT_DISEASE_DEFINITIONS.length}
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                                          {ROT_DISEASE_DEFINITIONS.map((def) => {
                                            const isOn = Boolean(effectiveRotDetails[def.key]);
                                            return (
                                              <div
                                                key={def.key}
                                                title={def.latin}
                                                className={`flex items-center gap-1.5 ${
                                                  isOn ? 'text-emerald-900 font-medium' : 'text-slate-400'
                                                }`}
                                              >
                                                <span className={isOn ? 'text-emerald-600 font-bold' : ''}>
                                                  {isOn ? '✓' : '—'}
                                                </span>
                                                <span className="truncate">{isUk ? def.uk : def.en}</span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                        <p className="text-[11px] text-slate-500">
                                          {isUk
                                            ? 'Відсутні або специфічні позиції можна додати вручну через «Редагувати».'
                                            : 'Missing or custom disease entries can be edited manually via "Edit".'}
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                  {item.productType === 'insecticide' && (
                                    <div className="grid grid-cols-2 gap-2">
                                      {INSECTICIDE_CONTROLS.map((ctrl) => {
                                        const isOn = Boolean(item.controls?.[ctrl.key]);
                                        return (
                                          <div
                                            key={ctrl.key}
                                            className={`flex items-center gap-1.5 ${
                                              isOn ? 'text-slate-900 font-medium' : 'text-slate-400'
                                            }`}
                                          >
                                            <span>{isOn ? '✓' : '—'}</span>
                                            <span>{isUk ? ctrl.uk : ctrl.en}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {item.productType === 'herbicide' && (
                                    <div className="space-y-2">
                                      {item.description && (
                                        <div>
                                          <div className="text-[11px] font-semibold text-slate-500">
                                            {isUk ? 'Характеристика:' : 'Description:'}
                                          </div>
                                          <p className="text-slate-700 leading-relaxed mt-0.5">
                                            {item.description}
                                          </p>
                                        </div>
                                      )}
                                      {item.applicationInfo && (
                                        <div>
                                          <div className="text-[11px] font-semibold text-slate-500">
                                            {isUk ? 'Рекомендації застосування:' : 'Application guidelines:'}
                                          </div>
                                          <p className="text-slate-700 leading-relaxed mt-0.5">
                                            {localizeRate(item.applicationInfo, language)}
                                          </p>
                                        </div>
                                      )}
                                      {item.spectrum && (
                                        <div className="space-y-1.5 pt-1">
                                          {item.spectrum.sensitive.length > 0 && (
                                            <div>
                                              <span className="font-semibold text-emerald-800">
                                                {isUk ? `Чутливі (${item.spectrum.sensitive.length}): ` : `Sensitive (${item.spectrum.sensitive.length}): `}
                                              </span>
                                              <span className="text-slate-600">
                                                {item.spectrum.sensitive.join(', ')}
                                              </span>
                                            </div>
                                          )}
                                          {item.spectrum.moderatelySensitive.length > 0 && (
                                            <div>
                                              <span className="font-semibold text-amber-800">
                                                {isUk
                                                  ? `Середньочутливі (${item.spectrum.moderatelySensitive.length}): `
                                                  : `Moderately sensitive (${item.spectrum.moderatelySensitive.length}): `}
                                              </span>
                                              <span className="text-slate-600">
                                                {item.spectrum.moderatelySensitive.join(', ')}
                                              </span>
                                            </div>
                                          )}
                                          {item.spectrum.resistant.length > 0 && (
                                            <div>
                                              <span className="font-semibold text-rose-800">
                                                {isUk
                                                  ? `Стійкі (${item.spectrum.resistant.length}): `
                                                  : `Resistant (${item.spectrum.resistant.length}): `}
                                              </span>
                                              <span className="text-slate-600">
                                                {item.spectrum.resistant.join(', ')}
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Block C: Per-Crop Rates, Price/Stock & Tank-Mix Compatibility */}
                                <div className="space-y-3">
                                  <div>
                                    <div className="font-bold text-slate-900 text-xs pb-1 border-b border-slate-200 mb-2">
                                      {isUk
                                        ? `Норми та культури (${cropDetails.length || item.crops.length})`
                                        : `Rates & Crops (${cropDetails.length || item.crops.length})`}
                                    </div>
                                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/70 border border-slate-200 rounded-md bg-white">
                                      {(cropDetails.length > 0
                                        ? cropDetails
                                        : item.crops.map((crop) => ({
                                            crop,
                                            rateField: item.rateField,
                                            rateHome: item.rateHome,
                                            applicationInfo: item.applicationInfo,
                                          }))
                                      ).map((cd) => (
                                        <div
                                          key={cd.crop}
                                          className="px-2.5 py-1.5 flex items-start justify-between gap-2 text-[11px] tabular-nums"
                                        >
                                          <span className="font-semibold text-slate-800 shrink-0">
                                            {t(cd.crop)}
                                          </span>
                                          <span className="text-slate-600 text-right">
                                            {item.productType === 'herbicide'
                                              ? localizeRate(cd.applicationInfo || '', language) || '—'
                                              : [
                                                  cd.rateField
                                                    ? `${isUk ? 'Поле' : 'Field'}: ${localizeRate(cd.rateField, language)}`
                                                    : null,
                                                  cd.rateHome
                                                    ? `${isUk ? 'Дім' : 'Home'}: ${localizeRate(cd.rateHome, language)}`
                                                    : null,
                                                ]
                                                  .filter(Boolean)
                                                  .join(' · ') || '—'}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Price & Warehouse Stock */}
                                  <div className="pt-2 border-t border-slate-200 space-y-1 tabular-nums">
                                    <div className="font-bold text-slate-900 text-xs">
                                      {isUk ? 'Економіка та склад' : 'Pricing & Stock'}
                                    </div>
                                    <div>
                                      <span className="text-slate-500">{isUk ? 'Ціна: ' : 'Price: '}</span>
                                      {priceEntry ? (
                                        <span className="text-slate-800">
                                          {formatMoney(priceEntry.price, priceEntry.currency, language)} /{' '}
                                          {priceEntry.packAmount} {priceEntry.packUnit}
                                          {normalizedUnitPrice
                                            ? ` (${formatMoney(
                                                normalizedUnitPrice.pricePerStandard,
                                                priceEntry.currency,
                                                language
                                              )} / ${normalizedUnitPrice.standardUnit})`
                                            : ''}
                                          {priceEntry.sourceName ? ` · ${priceEntry.sourceName}` : ''}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">
                                          {isUk ? 'не задано в БД цін' : 'not set'}
                                        </span>
                                      )}
                                    </div>
                                    <div>
                                      <span className="text-slate-500">{isUk ? 'Залишок на складі: ' : 'Warehouse stock: '}</span>
                                      {stockEntry && stockEntry.quantity > 0 ? (
                                        <span className="text-slate-800 font-medium">
                                          {stockEntry.quantity} {stockEntry.unit}
                                          {stockEntry.batchNote ? ` · ${stockEntry.batchNote}` : ''}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">0</span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Compatibility Rules Affecting This Product */}
                                  {compatWarnings.length > 0 && (
                                    <div className="pt-2 border-t border-slate-200 space-y-1">
                                      <div className="font-bold text-slate-900 text-xs">
                                        {isUk
                                          ? `Застереження бакових сумішей (${compatWarnings.length})`
                                          : `Tank-Mix Alerts (${compatWarnings.length})`}
                                      </div>
                                      <ul className="space-y-1 max-h-28 overflow-y-auto text-[11px]">
                                        {compatWarnings.slice(0, 8).map((rule) => (
                                          <li key={rule.id} className="text-slate-700">
                                            <span
                                              className={
                                                rule.status === 'incompatible'
                                                  ? 'font-semibold text-red-700'
                                                  : 'font-semibold text-amber-800'
                                              }
                                            >
                                              {rule.status === 'incompatible'
                                                ? isUk ? 'Несумісно' : 'Incompatible'
                                                : isUk ? 'Умовно' : 'Conditional'}
                                            </span>
                                            {`: ${rule.itemA} + ${rule.itemB}`}
                                            {rule.note ? ` — ${rule.note}` : ''}
                                          </li>
                                        ))}
                                        {compatWarnings.length > 8 && (
                                          <li className="text-slate-500">
                                            {isUk
                                              ? `…та ще ${compatWarnings.length - 8} правил(а) у Базі сумісності`
                                              : `…and ${compatWarnings.length - 8} more in Compatibility DB`}
                                          </li>
                                        )}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PARSE VEGETABLE PESTICIDES & ASSIGN TO CROPS */}
      {activeTab === 'parse' && (
        <div className="space-y-5">
          {/* Step 1: Launch Parsing */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {isUk
                  ? '1. Запуск парсингу нових препаратів для овочів'
                  : '1. Launch Vegetable Pesticide Parsing'}
              </h3>
              <CollapsibleInfo variant="inline" className="mt-1">
                <p className="text-xs text-slate-500">
                  {isUk
                    ? 'Оберіть сайти або введіть ключове слово (наприклад, «томат», «огірок», «фітофтороз»), запустіть парсинг, а потім виберіть зі списку потрібні препарати та культури.'
                    : 'Select websites or enter a crop/target keyword, run parsing, then choose which products and crops to add.'}
                </p>
              </CollapsibleInfo>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {SITE_CHOICES.map((site) => {
                const checked = selectedSourceIds.includes(site.id);
                return (
                  <label
                    key={site.id}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors flex items-start gap-2.5 ${
                      checked
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSourceSite(site.id)}
                      className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{site.label}</div>
                      <div className="text-xs text-slate-500">{site.hint}</div>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Parse by exact/partial product name(s) */}
            <form
              onSubmit={(e) => void handleParseByName(e)}
              className="p-4 rounded-lg bg-emerald-50/50 border border-emerald-200 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <label
                  htmlFor="parse-by-name-input"
                  className="text-sm font-bold text-slate-900"
                >
                  {isUk ? 'Парсинг за назвою препарату' : 'Parse by Product Name'}
                </label>
                <span className="text-xs text-slate-500">
                  {isUk
                    ? 'Можна вказати кілька назв через кому (пошук по магазинах та Agrox)'
                    : 'Comma-separated names supported (searches agro stores & Agrox)'}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="parse-by-name-input"
                  type="text"
                  value={nameParseInput}
                  onChange={(e) => setNameParseInput(e.target.value)}
                  placeholder={
                    isUk
                      ? 'Введіть назву препарату (напр.: Луна Експіріенс, Ревус Топ, Світч)...'
                      : 'Enter product name(s) (e.g. Luna Experience, Revus Top, Switch)...'
                  }
                  className="flex-grow px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  disabled={isParsingByName || isParsingSites || !nameParseInput.trim()}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  {isParsingByName
                    ? isUk
                      ? 'Пошук за назвою...'
                      : 'Searching by name...'
                    : isUk
                      ? 'Парсити за назвою'
                      : 'Parse by Name'}
                </button>
              </div>
            </form>

            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
              <input
                type="text"
                value={parseQuery}
                onChange={(e) => setParseQuery(e.target.value)}
                placeholder={
                  isUk
                    ? 'Фільтр каталогу сайтів за культурою чи об’єктом (напр.: томат, огірок, тріпс)...'
                    : 'Optional catalog filter by crop/pest (e.g. tomato, cucumber, thrips)...'
                }
                className="flex-grow px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none px-2">
                <input
                  type="checkbox"
                  checked={enrichDetails}
                  onChange={(e) => setEnrichDetails(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  {isUk
                    ? 'Завантажувати д.р., норми та культури зі сторінок нових товарів'
                    : 'Auto-fetch active ingredient, rates & crops from product pages'}
                </span>
              </label>
              <button
                type="button"
                disabled={isParsingSites || isParsingByName}
                onClick={() => void handleRunVegetableParsing()}
                className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {isParsingSites
                  ? isUk
                    ? 'Парсинг сайтів...'
                    : 'Scraping sites...'
                  : isUk
                    ? 'Запустити парсинг препаратів'
                    : 'Start Product Parsing'}
              </button>
            </div>

            {/* Custom URL parser */}
            <form
              onSubmit={(e) => void handleParseCustomUrl(e)}
              className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder={
                  isUk
                    ? 'Або вставте HTTPS-посилання на каталог чи конкретний препарат (https://...)'
                    : 'Or paste an HTTPS product or catalog URL (https://...)'
                }
                className="flex-grow px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={isParsingUrl || !customUrl.trim()}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                {isParsingUrl
                  ? isUk
                    ? 'Завантаження...'
                    : 'Loading...'
                  : isUk
                    ? 'Парсити за URL'
                    : 'Parse URL'}
              </button>
            </form>

            {siteStats.length > 0 && (
              <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-600 tabular-nums">
                {siteStats.map((st) => (
                  <div key={st.sourceId}>
                    <span className="font-semibold text-slate-800">{st.sourceName}:</span>{' '}
                    {st.error ? (
                      <span className="text-red-600">{st.error}</span>
                    ) : (
                      <span>
                        {st.count} {isUk ? 'знайдено' : 'found'} ·{' '}
                        <span className="text-emerald-700 font-semibold">
                          {st.newCount} {isUk ? 'нових' : 'new'}
                        </span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {parseError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {parseError}
              </div>
            )}
            {parseNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {parseNotice}
              </div>
            )}
          </div>

          {/* Step 2: Review List + Selective Crop Assignment */}
          {reviewItems.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {isUk
                      ? '2. Вибір препаратів та культур для додавання'
                      : '2. Select Parsed Products & Assign Crops'}
                  </h3>
                  <CollapsibleInfo variant="inline" className="mt-1">
                    <p className="text-xs text-slate-500">
                      {isUk
                        ? 'Поставте галочку біля потрібного препарату, перевірте діючу речовину і відмітьте культури, на які його додати.'
                        : 'Check the products to import, verify the active ingredient, and select which vegetable crops each product applies to.'}
                    </p>
                  </CollapsibleInfo>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setParsedFilterMode('new')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold tabular-nums whitespace-nowrap ${
                        parsedFilterMode === 'new'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {isUk ? `Лише нові (${parsedCounts.newCount})` : `New only (${parsedCounts.newCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setParsedFilterMode('veg')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold tabular-nums whitespace-nowrap ${
                        parsedFilterMode === 'veg'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {isUk ? `Овочеві (${parsedCounts.vegCount})` : `Vegetables (${parsedCounts.vegCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setParsedFilterMode('all')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold tabular-nums whitespace-nowrap ${
                        parsedFilterMode === 'all'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {isUk ? `Усі (${parsedCounts.all})` : `All (${parsedCounts.all})`}
                    </button>
                  </div>
                </div>
              </div>

              {/* Search & Bulk Crop Assignment Bar */}
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                  <input
                    type="text"
                    value={parsedSearch}
                    onChange={(e) => setParsedSearch(e.target.value)}
                    placeholder={
                      isUk
                        ? 'Фільтрувати знайдені препарати...'
                        : 'Filter parsed products...'
                    }
                    className="flex-grow px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {visibleUnenrichedItems.length > 0 && (
                      <button
                        type="button"
                        disabled={isBatchEnriching}
                        onClick={() => void handleEnrichVisibleRows()}
                        className="px-3 py-1.5 rounded-md border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-xs font-semibold text-emerald-800 whitespace-nowrap tabular-nums"
                      >
                        {isBatchEnriching
                          ? isUk
                            ? 'Завантаження деталей...'
                            : 'Loading details...'
                          : isUk
                            ? `Дозавантажити д.р. і виробника (${Math.min(15, visibleUnenrichedItems.length)} з ${visibleUnenrichedItems.length})`
                            : `Fetch AI & manufacturer (${Math.min(15, visibleUnenrichedItems.length)}/${visibleUnenrichedItems.length})`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const visibleKeys = new Set(
                          visibleReviewItems.map((v) => v.candidate.candidateKey)
                        );
                        setReviewItems((prev) =>
                          prev.map((item) =>
                            visibleKeys.has(item.candidate.candidateKey)
                              ? { ...item, selected: true }
                              : item
                          )
                        );
                      }}
                      className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap"
                    >
                      {isUk ? 'Обрати видимі' : 'Select visible'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReviewItems((prev) => prev.map((item) => ({ ...item, selected: false })))
                      }
                      className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap"
                    >
                      {isUk ? 'Зняти вибір' : 'Clear selection'}
                    </button>
                  </div>
                </div>

                {/* Quick Bulk Crop Picker */}
                <div className="pt-2 border-t border-slate-200 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      {isUk
                        ? 'Масове призначення культур для обраних препаратів:'
                        : 'Bulk crop assignment for selected products:'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBulkCrops([...CORE_VEGETABLE_CROPS])}
                        className="text-xs text-slate-600 hover:text-slate-900 underline"
                      >
                        {isUk ? 'Основні овочі' : 'Core vegetables'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkCrops([...ALL_CROP_TYPES])}
                        className="text-xs text-slate-600 hover:text-slate-900 underline"
                      >
                        {isUk ? 'Усі 17 культур' : 'All 17 crops'}
                      </button>
                      <button
                        type="button"
                        disabled={parsedCounts.selectedCount === 0 || bulkCrops.length === 0}
                        onClick={() => handleApplyBulkCropsToSelected(bulkCrops)}
                        className="px-3 py-1 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        {isUk
                          ? `Додати культури до обраних (${parsedCounts.selectedCount})`
                          : `Apply crops to selected (${parsedCounts.selectedCount})`}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_CROP_TYPES.map((crop) => {
                      const active = bulkCrops.includes(crop);
                      return (
                        <button
                          key={crop}
                          type="button"
                          onClick={() =>
                            setBulkCrops((prev) =>
                              prev.includes(crop)
                                ? prev.filter((c) => c !== crop)
                                : [...prev, crop]
                            )
                          }
                          className={`px-2 py-1 rounded text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {t(crop)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Review Items List */}
              <div className="space-y-3">
                {visibleReviewItems.map((item) => {
                  const key = item.candidate.candidateKey;
                  const targetControls =
                    item.productType === 'fungicide'
                      ? FUNGICIDE_CONTROLS
                      : item.productType === 'insecticide'
                        ? INSECTICIDE_CONTROLS
                        : [];

                  return (
                    <div
                      key={key}
                      className={`rounded-xl border p-4 transition-colors ${
                        item.selected
                          ? 'border-emerald-500 bg-emerald-50/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) =>
                              updateReviewItem(key, (prev) => ({
                                ...prev,
                                selected: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="font-bold text-slate-900 text-base">
                            {item.productName}
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span>{item.candidate.sourceName}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              item.candidate.alreadyInCatalog
                                ? 'text-amber-700 font-medium'
                                : 'text-emerald-700 font-semibold'
                            }
                          >
                            {item.candidate.alreadyInCatalog
                              ? isUk
                                ? `Є в базі (${item.candidate.matchedCatalogName})`
                                : `In catalog (${item.candidate.matchedCatalogName})`
                              : isUk
                                ? 'Новий препарат'
                                : 'New product'}
                          </span>
                          <span aria-hidden="true">·</span>
                          {!item.candidate.detailsLoaded && (
                            <>
                              <span className="text-amber-700 font-medium">
                                {isUk ? 'Деталі не завантажено' : 'Listing only'}
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          {getSafeExternalHref(item.candidate.sourceUrl) && (
                            <a
                              href={getSafeExternalHref(item.candidate.sourceUrl)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:underline font-medium"
                            >
                              {isUk ? 'Сторінка ↗' : 'Page ↗'}
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={enrichingKey === key || isBatchEnriching}
                            onClick={() =>
                              void handleEnrichSingleRow(key, item.candidate.sourceUrl)
                            }
                            className={`px-2.5 py-1 rounded border font-semibold disabled:opacity-50 ${
                              item.candidate.detailsLoaded
                                ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                                : 'border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {enrichingKey === key
                              ? isUk
                                ? 'Оновлення...'
                                : 'Loading...'
                              : item.candidate.detailsLoaded
                                ? isUk
                                  ? 'Оновити деталі'
                                  : 'Refresh details'
                                : isUk
                                  ? 'Деталі зі сторінки'
                                  : 'Fetch details'}
                          </button>
                        </div>
                      </div>

                      {/* Editable product metadata grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 mt-3 text-xs">
                        <div>
                          <label className="block text-slate-500 mb-1">
                            {isUk ? 'Назва препарату *' : 'Product Name *'}
                          </label>
                          <input
                            type="text"
                            value={item.productName}
                            onChange={(e) =>
                              updateReviewItem(key, (p) => ({ ...p, productName: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 mb-1">
                            {isUk ? 'Категорія' : 'Type'}
                          </label>
                          <select
                            value={item.productType}
                            onChange={(e) =>
                              updateReviewItem(key, (p) => ({
                                ...p,
                                productType: e.target.value as CustomProductType,
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                          >
                            <option value="fungicide">{isUk ? 'Фунгіцид' : 'Fungicide'}</option>
                            <option value="insecticide">{isUk ? 'Інсектицид' : 'Insecticide'}</option>
                            <option value="herbicide">{isUk ? 'Гербіцид' : 'Herbicide'}</option>
                          </select>
                        </div>
                        <div className="lg:col-span-2">
                          <label className="block text-slate-500 mb-1">
                            {isUk ? 'Діюча речовина *' : 'Active Ingredient *'}
                          </label>
                          <input
                            type="text"
                            value={item.activeIngredient}
                            onChange={(e) =>
                              updateReviewItem(key, (p) => ({
                                ...p,
                                activeIngredient: e.target.value,
                              }))
                            }
                            placeholder={
                              isUk
                                ? 'Напр.: азоксистробін 250 г/л'
                                : 'e.g. azoxystrobin 250 g/L'
                            }
                            className={`w-full px-2.5 py-1.5 rounded border bg-white text-slate-900 ${
                              item.selected && !item.activeIngredient.trim()
                                ? 'border-amber-400 bg-amber-50/40'
                                : 'border-slate-300'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-slate-500 mb-1">
                            {isUk ? 'Виробник / Форма' : 'Manufacturer / Form'}
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={item.manufacturer}
                              onChange={(e) =>
                                updateReviewItem(key, (p) => ({
                                  ...p,
                                  manufacturer: e.target.value,
                                }))
                              }
                              placeholder="Виробник"
                              className="w-2/3 px-2 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                            />
                            <input
                              type="text"
                              value={item.formulation}
                              onChange={(e) =>
                                updateReviewItem(key, (p) => ({
                                  ...p,
                                  formulation: e.target.value,
                                }))
                              }
                              placeholder="КС"
                              className="w-1/3 px-2 py-1.5 rounded border border-slate-300 bg-white text-slate-900"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-slate-500 mb-1">
                            {isUk ? 'Норма (поле / дім)' : 'Rate (field / home)'}
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={item.rateField}
                              onChange={(e) =>
                                updateReviewItem(key, (p) => ({ ...p, rateField: e.target.value }))
                              }
                              placeholder="1,0 л/га"
                              className="w-1/2 px-2 py-1.5 rounded border border-slate-300 bg-white text-slate-900 tabular-nums"
                            />
                            <input
                              type="text"
                              value={item.rateHome}
                              onChange={(e) =>
                                updateReviewItem(key, (p) => ({ ...p, rateHome: e.target.value }))
                              }
                              placeholder="10 мл/10л"
                              className="w-1/2 px-2 py-1.5 rounded border border-slate-300 bg-white text-slate-900 tabular-nums"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Target Spectrum */}
                      {targetControls.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                          <span className="text-slate-500 font-medium">
                            {isUk ? 'Спектр дії:' : 'Targets:'}
                          </span>
                          {targetControls.map((ctrl) => (
                            <label
                              key={ctrl.key}
                              className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(item.controls[ctrl.key])}
                                onChange={(e) =>
                                  updateReviewItem(key, (p) => ({
                                    ...p,
                                    controls: {
                                      ...p.controls,
                                      [ctrl.key]: e.target.checked,
                                    },
                                  }))
                                }
                                className="rounded border-slate-300 text-emerald-600"
                              />
                              <span>{isUk ? ctrl.uk : ctrl.en}</span>
                            </label>
                          ))}
                        </div>
                      )}

                      {/* Crop Assignment Picker */}
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              item.selected && item.crops.length === 0
                                ? 'text-amber-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {isUk
                              ? `Культури для додавання (${item.crops.length}):`
                              : `Assign to crops (${item.crops.length}):`}
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                updateReviewItem(key, (p) => ({
                                  ...p,
                                  selected: true,
                                  crops: [...CORE_VEGETABLE_CROPS],
                                }))
                              }
                              className="text-slate-600 hover:text-slate-900 underline"
                            >
                              {isUk ? 'Основні овочі' : 'Core vegetables'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateReviewItem(key, (p) => ({
                                  ...p,
                                  selected: true,
                                  crops: [...ALL_CROP_TYPES],
                                }))
                              }
                              className="text-slate-600 hover:text-slate-900 underline"
                            >
                              {isUk ? 'Усі' : 'All'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateReviewItem(key, (p) => ({ ...p, crops: [] }))
                              }
                              className="text-slate-500 hover:text-slate-800 underline"
                            >
                              {isUk ? 'Очистити' : 'Clear'}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {ALL_CROP_TYPES.map((crop) => {
                            const active = item.crops.includes(crop);
                            return (
                              <button
                                key={crop}
                                type="button"
                                onClick={() =>
                                  updateReviewItem(key, (p) => {
                                    const nextCrops = p.crops.includes(crop)
                                      ? p.crops.filter((c) => c !== crop)
                                      : [...p.crops, crop];
                                    return {
                                      ...p,
                                      crops: nextCrops,
                                      selected: nextCrops.length > 0 ? true : p.selected,
                                    };
                                  })
                                }
                                className={`px-2 py-1 rounded text-xs font-medium border transition-colors ${
                                  active
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {t(crop)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Sticky Save Action Bar */}
              <div className="sticky bottom-3 z-20 p-4 rounded-xl bg-slate-900 text-white shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-sm tabular-nums">
                  {isUk
                    ? `Обрано препаратів: ${parsedCounts.selectedCount} · Готові до збереження: ${parsedCounts.readyToSave.length}`
                    : `Selected: ${parsedCounts.selectedCount} · Ready to save: ${parsedCounts.readyToSave.length}`}
                </div>
                <button
                  type="button"
                  disabled={parsedCounts.selectedCount === 0 || isSavingParsedBatch}
                  onClick={() => void handleSaveSelectedParsed()}
                  className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap"
                >
                  {isSavingParsedBatch
                    ? isUk
                      ? 'Збереження в базу...'
                      : 'Saving...'
                    : isUk
                      ? `Додати обрані препарати в базу (${parsedCounts.selectedCount})`
                      : `Add Selected Products (${parsedCounts.selectedCount})`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MANUAL ADD FORM */}
      {activeTab === 'manual' && (
        <form
          onSubmit={(e) => void handleSubmitManualForm(e)}
          className="bg-white rounded-xl border border-slate-200 p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {isUk ? 'Додати новий препарат вручну' : 'Add New Pesticide Manually'}
              </h3>
              <CollapsibleInfo variant="inline" className="mt-1">
                <p className="text-xs text-slate-500">
                  {isUk
                    ? 'Заповніть характеристики препарату та вкажіть овочеві культури, для яких він буде доступний при побудові системи захисту.'
                    : 'Enter product specifications and choose which vegetable crops it can be used on.'}
                </p>
              </CollapsibleInfo>
            </div>
          </div>

          <datalist id="product-formulations-list">
            {STANDARD_FORMULATIONS.map((f) => (
              <option key={f.code} value={f.code}>
                {isUk ? f.nameUK : f.nameEN}
              </option>
            ))}
          </datalist>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Назва препарату *' : 'Product Name *'}
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={isUk ? 'Напр.: Світч 62.5 WG' : 'e.g. Switch 62.5 WG'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Тип препарату *' : 'Product Type *'}
              </label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as CustomProductType)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="fungicide">{isUk ? 'Фунгіцид' : 'Fungicide'}</option>
                <option value="insecticide">{isUk ? 'Інсектицид' : 'Insecticide'}</option>
                <option value="herbicide">{isUk ? 'Гербіцид' : 'Herbicide'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Виробник' : 'Manufacturer'}
              </label>
              <input
                type="text"
                value={formManufacturer}
                onChange={(e) => setFormManufacturer(e.target.value)}
                placeholder="SYNGENTA / BAYER / BASF..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Діюча речовина (укр) *' : 'Active Ingredient (UK) *'}
              </label>
              <input
                type="text"
                required
                value={formAI}
                onChange={(e) => setFormAI(e.target.value)}
                placeholder={isUk ? 'Напр.: ципродиніл + флудіоксоніл' : 'e.g. cyprodinil + fludioxonil'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Діюча речовина (англ)' : 'Active Ingredient (EN)'}
              </label>
              <input
                type="text"
                value={formAIEn}
                onChange={(e) => setFormAIEn(e.target.value)}
                placeholder="e.g. cyprodinil + fludioxonil"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Препаративна форма' : 'Formulation'}
              </label>
              <input
                type="text"
                list="product-formulations-list"
                maxLength={40}
                value={formFormulation}
                onChange={(e) => setFormFormulation(e.target.value)}
                placeholder={isUk ? 'КС, ВГ, КЕ, ЗП...' : 'SC, WG, EC, WP...'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Норма витрати (поле)' : 'Field Rate'}
              </label>
              <input
                type="text"
                value={formRateField}
                onChange={(e) => setFormRateField(e.target.value)}
                placeholder="0,8–1,0 л/га"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Норма витрати (присадибна)' : 'Home Rate'}
              </label>
              <input
                type="text"
                value={formRateHome}
                onChange={(e) => setFormRateHome(e.target.value)}
                placeholder="10 г / 10л"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isUk ? 'Ліміт внесень у ротації (1–50)' : 'Rotation Limit (1–50)'}
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={formMaxApplications}
                onChange={(e) => setFormMaxApplications(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {formType === 'fungicide'
                  ? 'FRAC код'
                  : formType === 'insecticide'
                    ? 'IRAC код'
                    : isUk
                      ? 'Строк внесення'
                      : 'Timing'}
              </label>
              {formType === 'herbicide' ? (
                <select
                  value={formApplicationTime}
                  onChange={(e) =>
                    setFormApplicationTime(e.target.value as 'до' | 'після' | 'до/після')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="до">{isUk ? 'До сходів' : 'Pre-emergence'}</option>
                  <option value="після">{isUk ? 'Після сходів' : 'Post-emergence'}</option>
                  <option value="до/після">{isUk ? 'До / після сходів' : 'Pre / Post'}</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={formResistanceCode}
                  onChange={(e) => setFormResistanceCode(e.target.value)}
                  placeholder={formType === 'fungicide' ? 'Напр.: 7+11' : 'Напр.: 28'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              )}
            </div>

            {formType !== 'herbicide' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isUk ? 'Спосіб внесення' : 'Application Method'}
                </label>
                <select
                  value={formApplicationType}
                  onChange={(e) =>
                    handleChangeFormApplicationType(e.target.value as 'soil' | 'foliar')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="foliar">{isUk ? 'По вегетації (листкове)' : 'Foliar spray'}</option>
                  <option value="soil">{isUk ? 'Ґрунтове / фертигація' : 'Soil / fertigation'}</option>
                </select>
              </div>
            )}

            {formType === 'fungicide' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isUk ? 'Тип дії фунгіциду' : 'Fungicide Action'}
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(Number(e.target.value) as 1 | 2 | 3)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value={1}>{isUk ? 'Контактний' : 'Contact'}</option>
                  <option value={2}>{isUk ? 'Системний / комбінований' : 'Systemic / Combined'}</option>
                  <option value={3}>{isUk ? 'Біологічний' : 'Biological'}</option>
                </select>
              </div>
            )}

            {formType === 'insecticide' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Механізм дії' : 'Systemic Mode'}
                  </label>
                  <select
                    value={formSystemicType}
                    onChange={(e) => setFormSystemicType(e.target.value as SystemicType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {SYSTEMIC_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formPreCare}
                      onChange={(e) => setFormPreCare(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span>
                      {isUk ? 'Безпечний для бджіл (PreCare)' : 'Pollinator-safe (PreCare)'}
                    </span>
                  </label>
                </div>
              </>
            )}

            {formType === 'herbicide' && (
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isUk ? 'Опис та спектр бур’янів' : 'Description & Weed Spectrum'}
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder={isUk ? 'Однорічні злакові та дводольні бур’яни...' : 'Annual grasses and broadleaf weeds...'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            )}
          </div>

          {/* Target Spectrum */}
          {formType !== 'herbicide' && (
            <div className="pt-2 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 mb-2">
                {isUk ? 'Контрольовані об’єкти:' : 'Controlled Targets:'}
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                {(formType === 'fungicide' ? FUNGICIDE_CONTROLS : INSECTICIDE_CONTROLS).map(
                  (ctrl) => (
                    <label
                      key={ctrl.key}
                      className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(formControls[ctrl.key])}
                        onChange={(e) =>
                          setFormControls((prev) => ({
                            ...prev,
                            [ctrl.key]: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>{isUk ? ctrl.uk : ctrl.en}</span>
                    </label>
                  )
                )}
              </div>

              {formType === 'fungicide' && (
                <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      {isUk
                        ? `Деталізація боротьби з гнилями (${ROT_DISEASE_DEFINITIONS.filter((d) => Boolean(formRotDetails[d.key])).length}/${ROT_DISEASE_DEFINITIONS.length}):`
                        : `Detailed rot & foliar disease control (${ROT_DISEASE_DEFINITIONS.filter((d) => Boolean(formRotDetails[d.key])).length}/${ROT_DISEASE_DEFINITIONS.length}):`}
                    </span>
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={handleSelectAllFormRotDiseases}
                        className="text-emerald-700 hover:text-emerald-900 underline"
                      >
                        {isUk ? 'Обрати всі' : 'Select all'}
                      </button>
                      <button
                        type="button"
                        onClick={handleClearFormRotDiseases}
                        className="text-slate-500 hover:text-slate-800 underline"
                      >
                        {isUk ? 'Очистити' : 'Clear'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                    {ROT_DISEASE_DEFINITIONS.map((def) => {
                      const checked = Boolean(formRotDetails[def.key]);
                      return (
                        <label
                          key={def.key}
                          className={`flex items-start gap-2 px-2.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                            checked
                              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => handleToggleFormRotDisease(def.key, e.target.checked)}
                            className="mt-0.5 rounded border-slate-300 text-emerald-600"
                          />
                          <span className="leading-tight">
                            <span className="font-medium block">{isUk ? def.uk : def.en}</span>
                            <span className="text-[10px] text-slate-400 italic">{def.latin}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Soil Application Characteristic */}
          {renderSoilApplicationEditor()}

          {/* Crop Assignment */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                {isUk
                  ? `Овочеві культури, для яких активний препарат * (${formCrops.length}):`
                  : `Vegetable crops where this product applies * (${formCrops.length}):`}
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setFormCrops([...CORE_VEGETABLE_CROPS])}
                  className="text-slate-600 hover:text-slate-900 underline"
                >
                  {isUk ? 'Основні овочі' : 'Core vegetables'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormCrops([...ALL_CROP_TYPES])}
                  className="text-slate-600 hover:text-slate-900 underline"
                >
                  {isUk ? 'Усі культури' : 'All crops'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormCrops([])}
                  className="text-slate-500 hover:text-slate-800 underline"
                >
                  {isUk ? 'Очистити' : 'Clear'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {ALL_CROP_TYPES.map((crop) => {
                const active = formCrops.includes(crop);
                return (
                  <button
                    key={crop}
                    type="button"
                    onClick={() => handleToggleFormCrop(crop)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {t(crop)}
                  </button>
                );
              })}
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                resetManualForm();
                setActiveTab('catalog');
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {isUk ? 'Скасувати' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isSavingForm}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {isSavingForm
                ? isUk
                  ? 'Збереження...'
                  : 'Saving...'
                : isUk
                  ? 'Зберегти препарат'
                  : 'Save Product'}
            </button>
          </div>
        </form>
      )}

      {/* EDIT PRODUCT MODAL (preserves catalog filters and scroll position) */}
      {editingProductTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-catalog-product-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingForm) {
              resetManualForm();
            }
          }}
        >
          <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h3 id="edit-catalog-product-title" className="text-lg font-bold text-slate-900 truncate">
                  {isUk
                    ? `Редагувати препарат: ${editingProductTarget.productName}`
                    : `Edit Product: ${editingProductTarget.productName}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isBuiltInCatalogProduct(editingProductTarget.productName, editingProductTarget.productType)
                    ? isUk
                      ? 'Редагування запису базового каталогу — зміни застосуються в усіх розрахунках і можуть бути скинуті у будь-який момент.'
                      : 'Editing built-in catalog item — overrides apply to all calculations and can be reset anytime.'
                    : isUk
                      ? 'Оновіть характеристики, норми, формуляцію, ліміт ротації та привʼязку до культур.'
                      : 'Update specifications, rates, formulation, rotation limit, and assigned crops.'}
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingForm}
                onClick={resetManualForm}
                aria-label={t('close')}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitManualForm(e)}
              className="overflow-y-auto px-6 py-5 space-y-5"
            >
              <datalist id="modal-product-formulations-list">
                {STANDARD_FORMULATIONS.map((f) => (
                  <option key={f.code} value={f.code}>
                    {isUk ? f.nameUK : f.nameEN}
                  </option>
                ))}
              </datalist>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Назва препарату *' : 'Product Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    readOnly={isBuiltInCatalogProduct(editingProductTarget.productName, editingProductTarget.productType)}
                    className={`w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                      isBuiltInCatalogProduct(editingProductTarget.productName, editingProductTarget.productType)
                        ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                        : ''
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Тип препарату *' : 'Product Type *'}
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as CustomProductType)}
                    disabled={isBuiltInCatalogProduct(editingProductTarget.productName, editingProductTarget.productType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    <option value="fungicide">{isUk ? 'Фунгіцид' : 'Fungicide'}</option>
                    <option value="insecticide">{isUk ? 'Інсектицид' : 'Insecticide'}</option>
                    <option value="herbicide">{isUk ? 'Гербіцид' : 'Herbicide'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Виробник' : 'Manufacturer'}
                  </label>
                  <input
                    type="text"
                    value={formManufacturer}
                    onChange={(e) => setFormManufacturer(e.target.value)}
                    placeholder="SYNGENTA / BAYER / BASF..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Діюча речовина (укр) *' : 'Active Ingredient (UK) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formAI}
                    onChange={(e) => setFormAI(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Діюча речовина (англ)' : 'Active Ingredient (EN)'}
                  </label>
                  <input
                    type="text"
                    value={formAIEn}
                    onChange={(e) => setFormAIEn(e.target.value)}
                    placeholder="e.g. propamocarb + fosetyl-Al"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Препаративна форма' : 'Formulation'}
                  </label>
                  <input
                    type="text"
                    list="modal-product-formulations-list"
                    maxLength={40}
                    value={formFormulation}
                    onChange={(e) => setFormFormulation(e.target.value)}
                    placeholder={isUk ? 'КС, ВГ, КЕ, ЗП...' : 'SC, WG, EC, WP...'}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Норма витрати (поле)' : 'Field Rate'}
                  </label>
                  <input
                    type="text"
                    value={formRateField}
                    onChange={(e) => setFormRateField(e.target.value)}
                    placeholder="0,8–1,0 л/га"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Норма витрати (присадибна)' : 'Home Rate'}
                  </label>
                  <input
                    type="text"
                    value={formRateHome}
                    onChange={(e) => setFormRateHome(e.target.value)}
                    placeholder="10 г / 10л"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isUk ? 'Ліміт внесень у ротації (1–50)' : 'Rotation Limit (1–50)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={formMaxApplications}
                    onChange={(e) => setFormMaxApplications(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {formType === 'fungicide'
                      ? 'FRAC код'
                      : formType === 'insecticide'
                        ? 'IRAC код'
                        : isUk
                          ? 'Строк внесення'
                          : 'Timing'}
                  </label>
                  {formType === 'herbicide' ? (
                    <select
                      value={formApplicationTime}
                      onChange={(e) =>
                        setFormApplicationTime(e.target.value as 'до' | 'після' | 'до/після')
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="до">{isUk ? 'До сходів' : 'Pre-emergence'}</option>
                      <option value="після">{isUk ? 'Після сходів' : 'Post-emergence'}</option>
                      <option value="до/після">{isUk ? 'До / після сходів' : 'Pre / Post'}</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={formResistanceCode}
                      onChange={(e) => setFormResistanceCode(e.target.value)}
                      placeholder={formType === 'fungicide' ? 'Напр.: 7+11' : 'Напр.: 28'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                    />
                  )}
                </div>

                {formType !== 'herbicide' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isUk ? 'Спосіб внесення' : 'Application Method'}
                    </label>
                    <select
                      value={formApplicationType}
                      onChange={(e) =>
                        handleChangeFormApplicationType(e.target.value as 'soil' | 'foliar')
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="foliar">{isUk ? 'По вегетації (листкове)' : 'Foliar spray'}</option>
                      <option value="soil">{isUk ? 'Ґрунтове / фертигація' : 'Soil / fertigation'}</option>
                    </select>
                  </div>
                )}

                {formType === 'fungicide' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isUk ? 'Тип дії фунгіциду' : 'Fungicide Action'}
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(Number(e.target.value) as 1 | 2 | 3)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value={1}>{isUk ? 'Контактний' : 'Contact'}</option>
                      <option value={2}>{isUk ? 'Системний / комбінований' : 'Systemic / Combined'}</option>
                      <option value={3}>{isUk ? 'Біологічний' : 'Biological'}</option>
                    </select>
                  </div>
                )}

                {formType === 'insecticide' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isUk ? 'Механізм дії' : 'Systemic Mode'}
                      </label>
                      <select
                        value={formSystemicType}
                        onChange={(e) => setFormSystemicType(e.target.value as SystemicType)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      >
                        {SYSTEMIC_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formPreCare}
                          onChange={(e) => setFormPreCare(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        <span>
                          {isUk ? 'Безпечний для бджіл (PreCare)' : 'Pollinator-safe (PreCare)'}
                        </span>
                      </label>
                    </div>
                  </>
                )}

                {formType === 'herbicide' && (
                  <div className="md:col-span-2 lg:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isUk ? 'Опис та спектр бур’янів' : 'Description & Weed Spectrum'}
                    </label>
                    <input
                      type="text"
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                )}
              </div>

              {formType !== 'herbicide' && (
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    {isUk ? 'Контрольовані об’єкти:' : 'Controlled Targets:'}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    {(formType === 'fungicide' ? FUNGICIDE_CONTROLS : INSECTICIDE_CONTROLS).map(
                      (ctrl) => (
                        <label
                          key={ctrl.key}
                          className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(formControls[ctrl.key])}
                            onChange={(e) =>
                              setFormControls((prev) => ({
                                ...prev,
                                [ctrl.key]: e.target.checked,
                              }))
                            }
                            className="rounded border-slate-300 text-emerald-600"
                          />
                          <span>{isUk ? ctrl.uk : ctrl.en}</span>
                        </label>
                      )
                    )}
                  </div>

                  {formType === 'fungicide' && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700">
                          {isUk
                            ? `Деталізація боротьби з гнилями (${ROT_DISEASE_DEFINITIONS.filter((d) => Boolean(formRotDetails[d.key])).length}/${ROT_DISEASE_DEFINITIONS.length}):`
                            : `Detailed rot & foliar disease control (${ROT_DISEASE_DEFINITIONS.filter((d) => Boolean(formRotDetails[d.key])).length}/${ROT_DISEASE_DEFINITIONS.length}):`}
                        </span>
                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={handleSelectAllFormRotDiseases}
                            className="text-emerald-700 hover:text-emerald-900 underline"
                          >
                            {isUk ? 'Обрати всі' : 'Select all'}
                          </button>
                          <button
                            type="button"
                            onClick={handleClearFormRotDiseases}
                            className="text-slate-500 hover:text-slate-800 underline"
                          >
                            {isUk ? 'Очистити' : 'Clear'}
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                        {ROT_DISEASE_DEFINITIONS.map((def) => {
                          const checked = Boolean(formRotDetails[def.key]);
                          return (
                            <label
                              key={def.key}
                              className={`flex items-start gap-2 px-2.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                                checked
                                  ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => handleToggleFormRotDisease(def.key, e.target.checked)}
                                className="mt-0.5 rounded border-slate-300 text-emerald-600"
                              />
                              <span className="leading-tight">
                                <span className="font-medium block">{isUk ? def.uk : def.en}</span>
                                <span className="text-[10px] text-slate-400 italic">{def.latin}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {renderSoilApplicationEditor()}

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    {isUk
                      ? `Овочеві культури, для яких активний препарат * (${formCrops.length}):`
                      : `Vegetable crops where this product applies * (${formCrops.length}):`}
                  </span>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setFormCrops([...CORE_VEGETABLE_CROPS])}
                      className="text-slate-600 hover:text-slate-900 underline"
                    >
                      {isUk ? 'Основні овочі' : 'Core vegetables'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormCrops([...ALL_CROP_TYPES])}
                      className="text-slate-600 hover:text-slate-900 underline"
                    >
                      {isUk ? 'Усі культури' : 'All crops'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormCrops([])}
                      className="text-slate-500 hover:text-slate-800 underline"
                    >
                      {isUk ? 'Очистити' : 'Clear'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {ALL_CROP_TYPES.map((crop) => {
                    const active = formCrops.includes(crop);
                    return (
                      <button
                        key={crop}
                        type="button"
                        onClick={() => handleToggleFormCrop(crop)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {t(crop)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                {editingCustomId ? (
                  <button
                    type="button"
                    disabled={isSavingForm}
                    onClick={async () => {
                      const targetId = editingCustomId;
                      const targetName = editingProductTarget.productName;
                      resetManualForm();
                      await handleDeleteCustom(targetId, targetName);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 transition-colors"
                  >
                    {isBuiltInCatalogProduct(editingProductTarget.productName, editingProductTarget.productType)
                      ? isUk ? 'Скинути до базових даних' : 'Reset to built-in defaults'
                      : isUk ? 'Видалити запис' : 'Delete entry'}
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isSavingForm}
                    onClick={resetManualForm}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {isUk ? 'Скасувати' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingForm}
                    className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    {isSavingForm
                      ? isUk ? 'Збереження...' : 'Saving...'
                      : isUk ? 'Зберегти зміни' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <EuSubstanceInspectorModal
        isOpen={Boolean(euInspectorResult)}
        result={euInspectorResult}
        onClose={() => setEuInspectorResult(null)}
        onOpenInEuDb={
          onOpenEuRegistryDb
            ? (query) => {
                setEuInspectorResult(null);
                onOpenEuRegistryDb(query);
              }
            : undefined
        }
      />
    </div>
  );
};

export default ProductDatabaseView;
