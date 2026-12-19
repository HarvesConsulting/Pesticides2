import {
  CustomProductType,
  SoilApplicationCapability,
  SoilApplicationMethodKey,
  SoilApplicationProfile,
} from '../types';

export interface SoilMethodDefinition {
  key: SoilApplicationMethodKey;
  uk: string;
  en: string;
  shortUk: string;
  shortEn: string;
}

export const SOIL_APPLICATION_METHOD_DEFINITIONS: SoilMethodDefinition[] = [
  {
    key: 'fertigation',
    uk: 'Фертигація (крапельне зрошення)',
    en: 'Fertigation (drip irrigation)',
    shortUk: 'Фертигація',
    shortEn: 'Fertigation',
  },
  {
    key: 'seedlingDrench',
    uk: 'Пролив / обробка розсади',
    en: 'Seedling drench / tray treatment',
    shortUk: 'Пролив розсади',
    shortEn: 'Seedling drench',
  },
  {
    key: 'inFurrow',
    uk: 'Внесення в рядок / ґрунт при посадці',
    en: 'In-furrow / soil application at planting',
    shortUk: 'У рядок / ґрунт',
    shortEn: 'In-furrow',
  },
  {
    key: 'soilSpray',
    uk: 'Обприскування поверхні ґрунту',
    en: 'Soil surface spray (pre-emergence)',
    shortUk: 'Обприскування ґрунту',
    shortEn: 'Soil spray',
  },
  {
    key: 'incorporation',
    uk: 'Внесення із заробкою в ґрунт',
    en: 'Pre-plant soil incorporation',
    shortUk: 'Із заробкою в ґрунт',
    shortEn: 'Soil incorporation',
  },
  {
    key: 'tuberTreatment',
    uk: 'Обробка бульб / насіння',
    en: 'Tuber / seed treatment',
    shortUk: 'Обробка бульб',
    shortEn: 'Tuber treatment',
  },
];

export const ALLOWED_SOIL_METHOD_KEYS = new Set<SoilApplicationMethodKey>(
  SOIL_APPLICATION_METHOD_DEFINITIONS.map((d) => d.key)
);

export const ALLOWED_SOIL_CAPABILITIES = new Set<SoilApplicationCapability>([
  'none',
  'soil_only',
  'dual',
]);

export function normalizeSoilProductKey(productName: string): string {
  return (productName || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getSoilCapabilityLabel(
  capability: SoilApplicationCapability,
  language: 'uk' | 'en'
): string {
  const isUk = language === 'uk';
  if (capability === 'soil_only') {
    return isUk ? 'Лише ґрунтове внесення' : 'Soil application only';
  }
  if (capability === 'dual') {
    return isUk ? 'Ґрунтове та листкове внесення' : 'Soil & foliar application';
  }
  return isUk ? 'Не застосовується у ґрунт' : 'Not for soil application';
}

export function getSoilCapabilityShortLabel(
  capability: SoilApplicationCapability,
  language: 'uk' | 'en'
): string {
  const isUk = language === 'uk';
  if (capability === 'soil_only') {
    return isUk ? 'Ґрунтове внесення' : 'Soil only';
  }
  if (capability === 'dual') {
    return isUk ? 'Ґрунтове + листкове' : 'Soil + foliar';
  }
  return isUk ? 'Лише листкове' : 'Foliar only';
}

export function getSoilMethodLabel(
  key: SoilApplicationMethodKey,
  language: 'uk' | 'en',
  short: boolean = false
): string {
  const def = SOIL_APPLICATION_METHOD_DEFINITIONS.find((d) => d.key === key);
  if (!def) return key;
  if (short) return language === 'uk' ? def.shortUk : def.shortEn;
  return language === 'uk' ? def.uk : def.en;
}

/**
 * Curated agronomic soil-application profiles for built-in fungicides,
 * insecticides, and herbicides. Users can override any product's soil profile
 * in the Selected Products Database editor.
 */
export const SOIL_APPLICATION_DEFAULTS_BY_NAME: Record<string, SoilApplicationProfile> = {
  // --- Fungicides: Soil-only ---
  'превікур енерджі': {
    capability: 'soil_only',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '0,5–3 л/га (пролив розсади / фертигація)',
    soilNote: 'Захист розсади та кореневої системи від пітіозу й кореневих гнилей через полив або крапельну стрічку.',
  },
  'магнікур енерджи': {
    capability: 'soil_only',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '30 мл/10 л або 3 л/га',
    soilNote: 'Полив субстрату/розсади та внесення під корінь проти кореневих гнилей і несправжньої борошнистої роси.',
  },
  'юніформ': {
    capability: 'soil_only',
    methods: ['fertigation', 'inFurrow'],
    soilRate: '0,9–1,5 л/га',
    soilNote: 'Системний ґрунтовий фунгіцид для крапельного зрошення або внесення в борозну при посадці.',
  },
  'веранго': {
    capability: 'soil_only',
    methods: ['inFurrow', 'fertigation'],
    soilRate: '0,5–0,625 л/га',
    soilNote: 'Ґрунтовий фунгіцид-нематицид; вноситься у ґрунт перед висівом/посадкою або через крапельне зрошення.',
  },
  'велум': {
    capability: 'soil_only',
    methods: ['fertigation', 'inFurrow'],
    soilRate: '0,625 л/га',
    soilNote: 'Вноситься через фертигацію або в борозну для контролю ґрунтових патогенів та нематод.',
  },
  'селест топ': {
    capability: 'soil_only',
    methods: ['tuberTreatment'],
    soilRate: '0,5–0,7 л/т бульб',
    soilNote: 'Інсекто-фунгіцидний протруйник бульб картоплі перед посадкою проти ґрунтових шкідників та ризоктоніозу.',
  },
  'триховерин': {
    capability: 'soil_only',
    methods: ['seedlingDrench', 'fertigation', 'inFurrow'],
    soilRate: '2–5 л/га',
    soilNote: 'Біологічний ґрунтовий препарат для оздоровлення прикореневої зони та профілактики кореневих гнилей.',
  },

  // --- Fungicides: Dual (Soil + Foliar) ---
  'квадріс': {
    capability: 'dual',
    methods: ['inFurrow', 'fertigation'],
    soilRate: '0,8–3 л/га (у борозну при посадці)',
    soilNote: 'Окрім листкових обробок, застосовується у борозну під час посадки картоплі та овочів проти ризоктоніозу й сріблястої парші.',
  },
  'серенада': {
    capability: 'dual',
    methods: ['fertigation', 'seedlingDrench', 'inFurrow'],
    soilRate: '2–4 л/га',
    soilNote: 'Може вноситися в ґрунт або через фертигацію для колонізації ризосфери та пригнічення ґрунтових збудників.',
  },
  'топсин м': {
    capability: 'dual',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '1–1,5 л/га',
    soilNote: 'Можливий пролив під корінь проти фузаріозного та вертицильозного в’янення.',
  },
  'топсін м': {
    capability: 'dual',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '1–1,5 л/га',
    soilNote: 'Можливий пролив під корінь проти фузаріозного та вертицильозного в’янення.',
  },
  'альєтт': {
    capability: 'dual',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '2–3 кг/га',
    soilNote: 'Має висхідну й низхідну системну дію; допускається пролив розсади проти ооміцетів.',
  },
  'альєтт 80': {
    capability: 'dual',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '2–3 кг/га',
    soilNote: 'Має висхідну й низхідну системну дію; допускається пролив розсади проти ооміцетів.',
  },
  'фітал': {
    capability: 'dual',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '2–3 л/га',
    soilNote: 'Окрім обприскування по листку, може застосовуватися через полив для профілактики кореневих гнилей.',
  },
  'бенлат': {
    capability: 'dual',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '0,6–1 кг/га',
    soilNote: 'Допускається кореневий пролив проти судинних фузаріозних в’янень.',
  },
  'дерозал': {
    capability: 'dual',
    methods: ['seedlingDrench'],
    soilRate: '0,5–1 л/га',
    soilNote: 'Можливе застосування для проливу прикореневої зони проти кореневих гнилей.',
  },

  // --- Insecticides: Soil-only ---
  'верімарк': {
    capability: 'soil_only',
    methods: ['seedlingDrench', 'fertigation'],
    soilRate: '0,375–0,5 л/га',
    soilNote: 'Системний інсектицид для замочування/проливу касетної розсади (особливо капусти) та крапельного зрошення.',
  },
  'регент': {
    capability: 'soil_only',
    methods: ['inFurrow', 'incorporation'],
    soilRate: '5 кг/га',
    soilNote: 'Гранульований ґрунтовий інсектицид у рядок при посадці/посіві проти дротяників, личинок хрущів та підгризаючих совок.',
  },
  'форс': {
    capability: 'soil_only',
    methods: ['inFurrow', 'incorporation'],
    soilRate: '10–15 кг/га',
    soilNote: 'Ґрунтовий гранульований інсектицид з газовою фазою для внесення в рядок при посіві/посадці.',
  },
  'пірінекс супер': {
    capability: 'soil_only',
    methods: ['fertigation', 'soilSpray', 'incorporation'],
    soilRate: '1,5–2,5 л/га',
    soilNote: 'Внесення у ґрунт або через фертигацію для контролю ґрунтових шкідників (дротяників, підгризаючих совок).',
  },

  // --- Insecticides: Dual (Soil + Foliar) ---
  'актара': {
    capability: 'dual',
    methods: ['seedlingDrench', 'fertigation', 'tuberTreatment'],
    soilRate: '0,4–0,8 кг/га (полив/фертигація); 0,3 кг/т (бульби)',
    soilNote: 'Базовий системний інсектицид для проливу розсади, внесення через крапельну стрічку та обробки бульб, а також листкових обробок.',
  },
  'конфідор': {
    capability: 'dual',
    methods: ['fertigation', 'seedlingDrench'],
    soilRate: '0,5–1 л/га (фертигація)',
    soilNote: 'Високосистемний препарат; ефективно працює через крапельне зрошення та полив під корінь.',
  },
  'воліам флексі': {
    capability: 'dual',
    methods: ['fertigation', 'seedlingDrench'],
    soilRate: '0,4–0,5 л/га',
    soilNote: 'Допускається крапельне внесення та замочування розсади для пролонгованого захисту від сисних і гризучих шкідників.',
  },
  'кораген': {
    capability: 'dual',
    methods: ['fertigation'],
    soilRate: '0,2–0,3 л/га',
    soilNote: 'Окрім листкового обприскування, в окремих регламентах допускається внесення через крапельне зрошення проти лускокрилих.',
  },
  'сіванто прайм': {
    capability: 'dual',
    methods: ['fertigation', 'seedlingDrench'],
    soilRate: '0,75–1 л/га',
    soilNote: 'Системний інсектицид з можливістю кореневого внесення проти попелиць і білокрилки (безпечний для бджіл).',
  },

  // --- Herbicides: Soil-only (Pre-emergence / Pre-plant soil residual) ---
  'дуал голд': {
    capability: 'soil_only',
    methods: ['soilSpray', 'incorporation'],
    soilRate: '1,2–1,6 л/га',
    soilNote: 'Ґрунтовий гербіцид до висадки розсади або до сходів культури; потребує достатньої вологості верхнього шару ґрунту.',
  },
  'стомп': {
    capability: 'soil_only',
    methods: ['soilSpray', 'incorporation'],
    soilRate: '2,5–4,5 л/га',
    soilNote: 'Ґрунтовий гербіцид; вноситься до сходів або до висадки розсади по дрібногрудкуватому вологому ґрунту.',
  },
  'стомп 330': {
    capability: 'soil_only',
    methods: ['soilSpray', 'incorporation'],
    soilRate: '2,5–4,5 л/га',
    soilNote: 'Ґрунтовий гербіцид; вноситься до посіву, до сходів або до висадки розсади.',
  },
  'стомп аква': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '2–3,5 л/га',
    soilNote: 'Мікрокапсульований ґрунтовий гербіцид для поверхневого обприскування ґрунту до сходів/висадки без обов’язкової заробки.',
  },
  'трифлурекс': {
    capability: 'soil_only',
    methods: ['incorporation'],
    soilRate: '1,5–2,5 л/га',
    soilNote: 'Ґрунтовий гербіцид; потребує обов’язкової негайної заробки у ґрунт на глибину 5–8 см до висадки розсади.',
  },
  'комманд': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '0,2 л/га',
    soilNote: 'Досходовий ґрунтовий гербіцид для створення захисного екрану на поверхні ґрунту.',
  },
  'деврінол': {
    capability: 'soil_only',
    methods: ['soilSpray', 'incorporation'],
    soilRate: '2–4 л/га',
    soilNote: 'Ґрунтовий гербіцид до висадки розсади або сходів; за посухи рекомендується неглибока заробка.',
  },
  'бутізан 400': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '1,75–2,5 л/га',
    soilNote: 'Ґрунтовий гербіцид для капусти; вноситься до висадки або після вкорінення розсади до появи сходів бур’янів.',
  },
  'султан': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '1,5–2 л/га',
    soilNote: 'Ґрунтовий гербіцид на основі метазахлору; застосовується по чистому вологому ґрунту.',
  },
  'фронтьєр оптіма': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '0,8–1,4 л/га',
    soilNote: 'Ґрунтовий досходовий гербіцид, активний навіть за помірної вологості ґрунту.',
  },
  'гезагард': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '2–3 л/га',
    soilNote: 'Класичний ґрунтовий гербіцид до появи сходів культури по якісно підготовленому ґрунту.',
  },
  'прометрекс': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '2–3 л/га',
    soilNote: 'Ґрунтовий гербіцид; обприскування поверхні ґрунту до появи сходів культури.',
  },
  'рейсер': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '2–3 л/га',
    soilNote: 'Ґрунтовий гербіцид; створює тривалий захисний екран при внесенні до сходів культури.',
  },
  'харнес': {
    capability: 'soil_only',
    methods: ['soilSpray', 'incorporation'],
    soilRate: '1,5–3 л/га',
    soilNote: 'Ґрунтовий гербіцид до або одразу після посіву; у сухих умовах ефективна легка заробка.',
  },
  'акваті': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '3–4 л/га',
    soilNote: 'Ґрунтовий гербіцид для досходового внесення по вологому ґрунту.',
  },
  'примекстра tz голд': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '3,5–4,5 л/га',
    soilNote: 'Ґрунтовий комбінований гербіцид тривалої захисної дії.',
  },
  'примекстра голд': {
    capability: 'soil_only',
    methods: ['soilSpray'],
    soilRate: '2,5–3,5 л/га',
    soilNote: 'Ґрунтовий комбінований гербіцид для внесення до сівби, до сходів або у ранні фази.',
  },

  // --- Herbicides: Dual (Soil residual + Post-emergence foliar) ---
  'зенкор ліквід': {
    capability: 'dual',
    methods: ['soilSpray'],
    soilRate: '0,5–0,75 л/га',
    soilNote: 'Має виражену ґрунтову (до сходів/висадки) та листкову післясходову дію.',
  },
  'містраль': {
    capability: 'dual',
    methods: ['soilSpray'],
    soilRate: '0,5–1,1 кг/га',
    soilNote: 'Діє як через ґрунт (до сходів), так і через листя бур’янів по вегетації.',
  },
  'челендж': {
    capability: 'dual',
    methods: ['soilSpray'],
    soilRate: '2–4 л/га (досходово) / 0,5–1 л/га (дробно)',
    soilNote: 'Застосовується як ґрунтовий досходовий екран і дробно по ранніх сходах бур’янів.',
  },
  'галіган': {
    capability: 'dual',
    methods: ['soilSpray'],
    soilRate: '0,5–1 л/га (досходово)',
    soilNote: 'Утворює ґрунтовий екран до висадки розсади, а також працює контактно по сходах бур’янів.',
  },
  'голтікс голд': {
    capability: 'dual',
    methods: ['soilSpray'],
    soilRate: '1–2 л/га',
    soilNote: 'Ґрунтова дія через корені + післясходова контактно-системна дія.',
  },
  'каллісто': {
    capability: 'dual',
    methods: ['soilSpray'],
    soilRate: '0,2–0,25 л/га',
    soilNote: 'Поєднує ґрунтову післядію проти нових хвиль бур’янів із післясходовою дією.',
  },
  'старес': {
    capability: 'dual',
    methods: ['soilSpray'],
    soilRate: 'За регламентом культури',
    soilNote: 'Має ґрунтову та післясходову активність.',
  },
};

const NON_SOIL_BURNDOWN_HERBICIDES = new Set([
  'раундап',
  'раундап макс',
  'реглон',
  'реглон супер',
]);

export function sanitizeSoilApplicationProfile(
  raw?: SoilApplicationProfile | null
): SoilApplicationProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const capability: SoilApplicationCapability = ALLOWED_SOIL_CAPABILITIES.has(raw.capability)
    ? raw.capability
    : 'none';
  if (capability === 'none') {
    const soilNote = raw.soilNote?.trim().slice(0, 300) || undefined;
    return soilNote ? { capability: 'none', soilNote } : { capability: 'none' };
  }
  const methods = Array.isArray(raw.methods)
    ? Array.from(
        new Set(
          raw.methods.filter((m): m is SoilApplicationMethodKey =>
            ALLOWED_SOIL_METHOD_KEYS.has(m as SoilApplicationMethodKey)
          )
        )
      ).slice(0, 6)
    : undefined;
  const soilRate = raw.soilRate?.trim().slice(0, 120) || undefined;
  const soilNote = raw.soilNote?.trim().slice(0, 300) || undefined;

  const out: SoilApplicationProfile = { capability };
  if (methods && methods.length > 0) out.methods = methods;
  if (soilRate) out.soilRate = soilRate;
  if (soilNote) out.soilNote = soilNote;
  return out;
}

export function getDefaultSoilApplicationProfile(params: {
  productName: string;
  productType: CustomProductType;
  applicationType?: 'soil' | 'foliar';
  applicationTime?: 'до' | 'після' | 'до/після';
}): SoilApplicationProfile {
  const norm = normalizeSoilProductKey(params.productName);
  const curated = SOIL_APPLICATION_DEFAULTS_BY_NAME[norm];
  if (curated) {
    return {
      capability: curated.capability,
      ...(curated.methods ? { methods: [...curated.methods] } : {}),
      ...(curated.soilRate ? { soilRate: curated.soilRate } : {}),
      ...(curated.soilNote ? { soilNote: curated.soilNote } : {}),
    };
  }

  if (params.productType === 'herbicide') {
    if (NON_SOIL_BURNDOWN_HERBICIDES.has(norm)) {
      return { capability: 'none' };
    }
    if (params.applicationTime === 'до') {
      return {
        capability: 'soil_only',
        methods: ['soilSpray'],
      };
    }
    if (params.applicationTime === 'до/після') {
      return {
        capability: 'dual',
        methods: ['soilSpray'],
      };
    }
    return { capability: 'none' };
  }

  if (params.applicationType === 'soil') {
    return {
      capability: 'soil_only',
      methods: ['fertigation', 'inFurrow'],
    };
  }

  return { capability: 'none' };
}

export function getEffectiveSoilApplicationProfile(params: {
  productName: string;
  productType: CustomProductType;
  applicationType?: 'soil' | 'foliar';
  applicationTime?: 'до' | 'після' | 'до/після';
  soilApplication?: SoilApplicationProfile;
}): SoilApplicationProfile {
  if (params.soilApplication && ALLOWED_SOIL_CAPABILITIES.has(params.soilApplication.capability)) {
    return sanitizeSoilApplicationProfile(params.soilApplication) || { capability: 'none' };
  }
  return getDefaultSoilApplicationProfile(params);
}

export function supportsSoilApplication(profile?: SoilApplicationProfile | null): boolean {
  return Boolean(profile && (profile.capability === 'soil_only' || profile.capability === 'dual'));
}
