import { FungicideRotDetails, RotDiseaseKey } from '../types';

export interface RotDiseaseDefinition {
  key: RotDiseaseKey;
  uk: string;
  en: string;
  latin: string;
}

export const ROT_DISEASE_DEFINITIONS: RotDiseaseDefinition[] = [
  { key: 'alternaria', uk: 'Альтернаріоз', en: 'Alternaria', latin: 'Alternaria spp.' },
  { key: 'grayMold', uk: 'Сіра гниль', en: 'Gray mold', latin: 'Botrytis cinerea' },
  { key: 'anthracnose', uk: 'Антракноз', en: 'Anthracnose', latin: 'Colletotrichum spp.' },
  { key: 'septoria', uk: 'Септоріоз', en: 'Septoria', latin: 'Septoria spp.' },
  { key: 'stemphylium', uk: 'Стемпфіліоз', en: 'Stemphylium', latin: 'Stemphylium spp.' },
  { key: 'fusarium', uk: 'Фузаріоз', en: 'Fusarium', latin: 'Fusarium spp.' },
  { key: 'powderyMildew', uk: 'Борошниста роса', en: 'Powdery mildew', latin: 'Erysiphales' },
  { key: 'whiteMold', uk: 'Біла гниль', en: 'White mold', latin: 'Sclerotinia sclerotiorum' },
  { key: 'phoma', uk: 'Фомоз', en: 'Phoma', latin: 'Phoma spp.' },
  { key: 'cladosporium', uk: 'Кладоспоріоз', en: 'Cladosporium', latin: 'Cladosporium spp.' },
];

export const ROT_DISEASE_KEYS: RotDiseaseKey[] = ROT_DISEASE_DEFINITIONS.map((d) => d.key);

const rotSet = (...keys: RotDiseaseKey[]): FungicideRotDetails => {
  const map: FungicideRotDetails = {};
  keys.forEach((k) => {
    map[k] = true;
  });
  return map;
};

export function normalizeFungicideRotKey(productName: string): string {
  return (productName || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Curated rot & foliar fungal disease spectrum per fungicide product.
 * Compiled from manufacturer labels (Syngenta, Bayer, BASF, Corteva, ADAMA, UPL)
 * and university extension fungicide efficacy matrices (MW Veg Guide / UC IPM / FRAC).
 * Users can override or fill in missing diseases manually via the product editor.
 */
export const FUNGICIDE_ROT_DETAILS_BY_NAME: Record<string, FungicideRotDetails> = {
  // Strobilurins + Triazoles / SDHIs / Broad-spectrum premixes
  'абакус': rotSet('alternaria', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'phoma', 'cladosporium'),
  'абруста': rotSet('alternaria', 'grayMold', 'septoria', 'stemphylium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'аканто плюс': rotSet('alternaria', 'anthracnose', 'septoria', 'powderyMildew', 'phoma', 'cladosporium'),
  'акробат мц': rotSet('alternaria', 'anthracnose', 'septoria', 'phoma', 'cladosporium'),
  'альєтт': rotSet(),
  'альєтт 80': rotSet(),
  'альто 400 sc': rotSet('septoria', 'powderyMildew', 'phoma'),
  'альто супер': rotSet('septoria', 'fusarium', 'powderyMildew', 'phoma'),
  'антракол': rotSet('alternaria', 'anthracnose', 'septoria', 'phoma', 'cladosporium'),
  'банджо': rotSet('alternaria', 'grayMold', 'anthracnose', 'whiteMold', 'phoma'),
  'банджо кс': rotSet('alternaria', 'grayMold', 'anthracnose', 'whiteMold', 'phoma'),
  'банджо форте': rotSet('alternaria', 'grayMold', 'anthracnose', 'whiteMold', 'phoma'),
  'белліс': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'whiteMold', 'cladosporium'),
  'бенлат': rotSet('grayMold', 'anthracnose', 'septoria', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'блу голд': rotSet('alternaria', 'anthracnose', 'septoria'),
  'бордо мк': rotSet('alternaria', 'anthracnose', 'septoria'),
  'веранго': rotSet(),
  'дерозал': rotSet('grayMold', 'anthracnose', 'septoria', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'ескада': rotSet('alternaria', 'anthracnose', 'septoria'),
  'зорвек вінабрія': rotSet('alternaria', 'grayMold', 'anthracnose', 'cladosporium'),
  'зорвек інкантія': rotSet('alternaria', 'septoria', 'phoma'),
  'ікарус турбо': rotSet('alternaria', 'septoria', 'fusarium', 'powderyMildew', 'phoma'),
  'імпакт': rotSet('septoria', 'fusarium', 'powderyMildew', 'phoma'),
  'імпакт 25 sc': rotSet('septoria', 'fusarium', 'powderyMildew', 'phoma'),
  'імпакт к': rotSet('grayMold', 'septoria', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma'),
  'інфініто': rotSet(),
  'кабріо дуо': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'cladosporium'),
  'казумін 2л': rotSet(),
  'квадріс': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'phoma', 'cladosporium'),
  'квадріс топ': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'phoma', 'cladosporium'),
  'кієр 450': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'phoma', 'cladosporium'),
  'косайд 2000': rotSet('alternaria', 'anthracnose', 'septoria'),
  'купроксат': rotSet('alternaria', 'anthracnose', 'septoria'),
  'курзат р': rotSet('alternaria', 'anthracnose', 'septoria'),
  'кустодія': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'луна експірієнс': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'магнікур енерджи': rotSet(),
  'магнікур фіно': rotSet(),
  'манзат': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'phoma', 'cladosporium'),
  'медян екстра': rotSet('alternaria', 'anthracnose', 'septoria'),
  'мелоді компакт': rotSet(),
  'міравіс 200 sc': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'міравіс® прайм 400 sc, к. с.': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'натіво': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'phoma', 'cladosporium'),
  'нордокс': rotSet('alternaria', 'anthracnose', 'septoria'),
  'орвего': rotSet(),
  'ордан': rotSet('alternaria'),
  'орондіс ево': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'cladosporium'),
  'орондіс ультра': rotSet(),
  'пергадо': rotSet('alternaria', 'anthracnose', 'septoria'),
  'полірам дф': rotSet('alternaria', 'anthracnose', 'septoria', 'phoma', 'cladosporium'),
  'превікур енерджі': rotSet(),
  'пропульс': rotSet('alternaria', 'grayMold', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'пропульс 250': rotSet('alternaria', 'grayMold', 'septoria', 'stemphylium', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'ранман топ': rotSet(),
  'ревіона': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'ревус 250': rotSet(),
  'ревус топ': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'phoma', 'cladosporium'),
  'рекванс флекс': rotSet(),
  'рекс дуо': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'phoma', 'cladosporium'),
  'ретенго': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'cladosporium'),
  'ридоміл голд': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'phoma', 'cladosporium'),
  'ридоміл голд р': rotSet('alternaria', 'anthracnose', 'septoria'),
  'ровраль+фезан плюс': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'whiteMold', 'phoma', 'cladosporium'),
  'світч': rotSet('alternaria', 'grayMold', 'anthracnose', 'powderyMildew', 'whiteMold', 'cladosporium'),
  'селест топ': rotSet('alternaria', 'anthracnose', 'septoria', 'fusarium', 'powderyMildew', 'phoma'),
  'серенада': rotSet('alternaria', 'grayMold', 'anthracnose', 'powderyMildew', 'whiteMold'),
  'серкадіс плюс': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'сігнум': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'whiteMold', 'cladosporium'),
  'скор': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'phoma', 'cladosporium'),
  'танго': rotSet('septoria', 'fusarium', 'powderyMildew', 'phoma'),
  'танос': rotSet('alternaria', 'septoria', 'phoma'),
  'тельдор': rotSet('grayMold'),
  'тілт': rotSet('septoria', 'powderyMildew', 'phoma'),
  'тіовіт джет': rotSet('powderyMildew'),
  'топаз 100': rotSet('powderyMildew'),
  'топсин м': rotSet('grayMold', 'anthracnose', 'septoria', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'топсін м': rotSet('grayMold', 'anthracnose', 'septoria', 'fusarium', 'powderyMildew', 'whiteMold', 'phoma', 'cladosporium'),
  'триховерин': rotSet('grayMold', 'fusarium', 'whiteMold'),
  'фезан плюс': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'stemphylium', 'phoma', 'cladosporium'),
  'фітал': rotSet('alternaria', 'septoria', 'fusarium', 'powderyMildew'),
  'флінт стар': rotSet('alternaria', 'grayMold', 'anthracnose', 'septoria', 'powderyMildew', 'cladosporium'),
  'флітч голд': rotSet('alternaria', 'grayMold', 'anthracnose', 'powderyMildew', 'whiteMold', 'cladosporium'),
  'фолікур': rotSet('alternaria', 'septoria', 'fusarium', 'powderyMildew', 'phoma'),
  'циделі топ': rotSet('alternaria', 'anthracnose', 'septoria', 'stemphylium', 'powderyMildew', 'phoma', 'cladosporium'),
  'чемпіон': rotSet('alternaria', 'anthracnose', 'septoria'),
  'юніформ': rotSet('alternaria', 'anthracnose', 'fusarium', 'phoma'),
};

export function getDefaultFungicideRotDetails(productName: string): FungicideRotDetails {
  const key = normalizeFungicideRotKey(productName);
  const matched = FUNGICIDE_ROT_DETAILS_BY_NAME[key];
  return matched ? { ...matched } : {};
}

export function getEffectiveFungicideRotDetails(
  productName: string,
  explicitDetails?: FungicideRotDetails
): FungicideRotDetails {
  if (explicitDetails !== undefined) {
    return { ...explicitDetails };
  }
  return getDefaultFungicideRotDetails(productName);
}

export function getActiveRotDiseaseKeys(details?: FungicideRotDetails): RotDiseaseKey[] {
  if (!details) return [];
  return ROT_DISEASE_KEYS.filter((k) => Boolean(details[k]));
}

export function hasAnyRotDetails(details?: FungicideRotDetails): boolean {
  return getActiveRotDiseaseKeys(details).length > 0;
}

export function mergeRotDetails(
  base?: FungicideRotDetails,
  incoming?: FungicideRotDetails
): FungicideRotDetails | undefined {
  if (!base && !incoming) return undefined;
  const merged: FungicideRotDetails = { ...(base || {}) };
  if (incoming) {
    ROT_DISEASE_KEYS.forEach((key) => {
      if (incoming[key]) {
        merged[key] = true;
      } else if (merged[key] === undefined && incoming[key] === false) {
        merged[key] = false;
      }
    });
  }
  return merged;
}
