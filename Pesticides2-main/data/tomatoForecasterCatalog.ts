export type TomatoDiseaseKey =
  | 'Phytophthora infestans'
  | 'Alternaria solani'
  | 'Septoria lycopersici'
  | 'Colletotrichum spp.'
  | 'Xanthomonas campestris'
  | 'Pseudomonas syringae pv. tomato'
  | 'Botrytis cinerea'
  | 'Passalora fulva'
  | 'Leveillula taurica';

export interface TomatoDiseaseMeta {
  key: TomatoDiseaseKey;
  nameUK: string;
  nameEN: string;
  modelName: string;
  modelId:
    | 'blitecast'
    | 'tomcast'
    | 'bacterial_spot_marcuzzo'
    | 'bacterial_speck_heuristic'
    | 'botrytis_48h'
    | 'leaf_mold_48h'
    | 'powdery_mildew_48h';
  scientificTier: 'validated_model' | 'adapted_model' | 'heuristic_model';
}

export const TOMATO_FORECASTER_DISEASES: TomatoDiseaseMeta[] = [
  {
    key: 'Phytophthora infestans',
    nameUK: 'Фітофтороз',
    nameEN: 'Late Blight',
    modelName: 'BLITECAST (Wallin SV + Hyre)',
    modelId: 'blitecast',
    scientificTier: 'adapted_model',
  },
  {
    key: 'Alternaria solani',
    nameUK: 'Альтернаріоз',
    nameEN: 'Early Blight',
    modelName: 'TOM-CAST (DSV)',
    modelId: 'tomcast',
    scientificTier: 'validated_model',
  },
  {
    key: 'Septoria lycopersici',
    nameUK: 'Септоріоз',
    nameEN: 'Septoria Leaf Spot',
    modelName: 'TOM-CAST (DSV)',
    modelId: 'tomcast',
    scientificTier: 'validated_model',
  },
  {
    key: 'Colletotrichum spp.',
    nameUK: 'Антракноз',
    nameEN: 'Anthracnose',
    modelName: 'TOM-CAST (DSV)',
    modelId: 'tomcast',
    scientificTier: 'validated_model',
  },
  {
    key: 'Xanthomonas campestris',
    nameUK: 'Бактеріальна плямистість',
    nameEN: 'Bacterial Spot',
    modelName: 'Marcuzzo, Fernandes & Becker (2009/2015)',
    modelId: 'bacterial_spot_marcuzzo',
    scientificTier: 'validated_model',
  },
  {
    key: 'Pseudomonas syringae pv. tomato',
    nameUK: 'Бактеріальна крапчастість',
    nameEN: 'Bacterial Speck',
    modelName: 'Tomato Disease Forecaster 48h Cool-Wet',
    modelId: 'bacterial_speck_heuristic',
    scientificTier: 'heuristic_model',
  },
  {
    key: 'Botrytis cinerea',
    nameUK: 'Сіра гниль',
    nameEN: 'Gray Mold',
    modelName: 'Tomato Disease Forecaster 48h (UC IPM)',
    modelId: 'botrytis_48h',
    scientificTier: 'heuristic_model',
  },
  {
    key: 'Passalora fulva',
    nameUK: 'Кладоспоріоз (бура плямистість)',
    nameEN: 'Leaf Mold',
    modelName: 'Tomato Disease Forecaster 48h (UC IPM)',
    modelId: 'leaf_mold_48h',
    scientificTier: 'heuristic_model',
  },
  {
    key: 'Leveillula taurica',
    nameUK: 'Борошниста роса',
    nameEN: 'Powdery Mildew',
    modelName: 'Tomato Disease Forecaster 48h (UC IPM)',
    modelId: 'powdery_mildew_48h',
    scientificTier: 'heuristic_model',
  },
];

export type FungicideMobility =
  | 'contact'
  | 'translaminar'
  | 'systemic_acropetal'
  | 'systemic_ambimobile'
  | 'mixed';

export interface TomatoForecasterCatalogEntry {
  catalogId: string;
  source: 'harvest_consulting_catalog';
  productName: string;
  aliases: string[];
  activeIngredients: string[];
  targetDiseases: TomatoDiseaseKey[];
  mobility: FungicideMobility;
  expectedProtectionDays: number;
  rainfastnessHours: number;
  minRetreatmentIntervalDays: number;
  preHarvestIntervalDays: number;
  maxApplicationsPerSeason: number;
  fracGroups: string[];
}

/**
 * Official verified Harvest Consulting tomato fungicide catalog synchronized
 * with Tomato Disease Forecaster (tomato-disease-forecaster.vercel.app).
 * Parameters come strictly from product label specifications — never fabricated.
 */
export const TOMATO_FORECASTER_CATALOG: TomatoForecasterCatalogEntry[] = [
  {
    catalogId: 'hc-ridomil-gold',
    source: 'harvest_consulting_catalog',
    productName: 'Ридоміл Голд',
    aliases: ['ридоміл голд', 'ридоміл голд мц', 'ридомил голд', 'ridomil gold', 'ridomil gold mz'],
    activeIngredients: ['мефеноксам (металаксил-М)', 'манкоцеб'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Passalora fulva',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 10,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['4', 'M03'],
  },
  {
    catalogId: 'hc-ridomil-gold-r',
    source: 'harvest_consulting_catalog',
    productName: 'Ридоміл Голд Р',
    aliases: ['ридоміл голд р', 'ридомил голд р', 'ridomil gold r'],
    activeIngredients: ['мефеноксам (металаксил-М)', 'оксихлорид міді'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Xanthomonas campestris',
      'Pseudomonas syringae pv. tomato',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 10,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['4', 'M01'],
  },
  {
    catalogId: 'hc-revus-top',
    source: 'harvest_consulting_catalog',
    productName: 'Ревус Топ',
    aliases: ['ревус топ', 'revus top'],
    activeIngredients: ['мандипропамід', 'дифеноконазол'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Leveillula taurica',
      'Passalora fulva',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 1,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['40', '3'],
  },
  {
    catalogId: 'hc-revus-250',
    source: 'harvest_consulting_catalog',
    productName: 'Ревус 250',
    aliases: ['ревус', 'ревус 250', 'revus', 'revus 250'],
    activeIngredients: ['мандипропамід'],
    targetDiseases: ['Phytophthora infestans'],
    mobility: 'translaminar',
    expectedProtectionDays: 7,
    rainfastnessHours: 1,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['40'],
  },
  {
    catalogId: 'hc-infinito',
    source: 'harvest_consulting_catalog',
    productName: 'Інфініто',
    aliases: ['інфініто', 'инфинито', 'infinito', 'магнікур фіно'],
    activeIngredients: ['флуопіколід', 'пропамокарб гідрохлорид'],
    targetDiseases: ['Phytophthora infestans'],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 1,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['43', '28'],
  },
  {
    catalogId: 'hc-quadris',
    source: 'harvest_consulting_catalog',
    productName: 'Квадріс',
    aliases: ['квадріс', 'квадрис', 'quadris', 'квадріс 250 sc'],
    activeIngredients: ['азоксистробін'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Leveillula taurica',
      'Passalora fulva',
    ],
    mobility: 'translaminar',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 5,
    maxApplicationsPerSeason: 2,
    fracGroups: ['11'],
  },
  {
    catalogId: 'hc-quadris-top',
    source: 'harvest_consulting_catalog',
    productName: 'Квадріс Топ',
    aliases: ['квадріс топ', 'квадрис топ', 'quadris top'],
    activeIngredients: ['азоксистробін', 'дифеноконазол'],
    targetDiseases: [
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Leveillula taurica',
      'Passalora fulva',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 10,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 2,
    fracGroups: ['11', '3'],
  },
  {
    catalogId: 'hc-score',
    source: 'harvest_consulting_catalog',
    productName: 'Скор',
    aliases: ['скор', 'скор 250 ec', 'score'],
    activeIngredients: ['дифеноконазол'],
    targetDiseases: [
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Leveillula taurica',
      'Passalora fulva',
    ],
    mobility: 'systemic_acropetal',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 10,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['3'],
  },
  {
    catalogId: 'hc-switch',
    source: 'harvest_consulting_catalog',
    productName: 'Світч',
    aliases: ['світч', 'свитч', 'switch', 'світч 62.5 wg'],
    activeIngredients: ['ципродиніл', 'флудіоксоніл'],
    targetDiseases: [
      'Botrytis cinerea',
      'Alternaria solani',
      'Colletotrichum spp.',
      'Passalora fulva',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 2,
    fracGroups: ['9', '12'],
  },
  {
    catalogId: 'hc-luna-experience',
    source: 'harvest_consulting_catalog',
    productName: 'Луна Експірієнс',
    aliases: ['луна експірієнс', 'луна экспириенс', 'luna experience'],
    activeIngredients: ['флуопірам', 'тебуконазол'],
    targetDiseases: [
      'Alternaria solani',
      'Botrytis cinerea',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Leveillula taurica',
      'Passalora fulva',
    ],
    mobility: 'systemic_acropetal',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 10,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 2,
    fracGroups: ['7', '3'],
  },
  {
    catalogId: 'hc-signum',
    source: 'harvest_consulting_catalog',
    productName: 'Сігнум',
    aliases: ['сігнум', 'сигнум', 'signum'],
    activeIngredients: ['боскалід', 'піраклостробін'],
    targetDiseases: [
      'Alternaria solani',
      'Botrytis cinerea',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Leveillula taurica',
      'Passalora fulva',
    ],
    mobility: 'translaminar',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 2,
    fracGroups: ['7', '11'],
  },
  {
    catalogId: 'hc-teldor',
    source: 'harvest_consulting_catalog',
    productName: 'Тельдор',
    aliases: ['тельдор', 'teldor'],
    activeIngredients: ['фенгексамід'],
    targetDiseases: ['Botrytis cinerea'],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 3,
    maxApplicationsPerSeason: 3,
    fracGroups: ['17'],
  },
  {
    catalogId: 'hc-orvego',
    source: 'harvest_consulting_catalog',
    productName: 'Орвего',
    aliases: ['орвего', 'orvego'],
    activeIngredients: ['аметоктрадин', 'диметоморф'],
    targetDiseases: ['Phytophthora infestans'],
    mobility: 'mixed',
    expectedProtectionDays: 7,
    rainfastnessHours: 1,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 10,
    maxApplicationsPerSeason: 3,
    fracGroups: ['45', '40'],
  },
  {
    catalogId: 'hc-ranman-top',
    source: 'harvest_consulting_catalog',
    productName: 'Ранман Топ',
    aliases: ['ранман топ', 'ranman top'],
    activeIngredients: ['ціазофамід'],
    targetDiseases: ['Phytophthora infestans'],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 1,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 7,
    maxApplicationsPerSeason: 4,
    fracGroups: ['21'],
  },
  {
    catalogId: 'hc-zorvec-incantia',
    source: 'harvest_consulting_catalog',
    productName: 'Зорвек Інкантія',
    aliases: ['зорвек інкантія', 'зорвек инкантия', 'zorvec incantia', 'zorvec'],
    activeIngredients: ['оксатіапіпролін', 'фамоксадон'],
    targetDiseases: ['Phytophthora infestans', 'Alternaria solani', 'Septoria lycopersici'],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 1,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 10,
    maxApplicationsPerSeason: 2,
    fracGroups: ['49', '11'],
  },
  {
    catalogId: 'hc-orondis-ultra',
    source: 'harvest_consulting_catalog',
    productName: 'Орондіс Ультра',
    aliases: ['орондіс ультра', 'орондис ультра', 'orondis ultra'],
    activeIngredients: ['оксатіапіпролін', 'мандипропамід'],
    targetDiseases: ['Phytophthora infestans'],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 1,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 2,
    fracGroups: ['49', '40'],
  },
  {
    catalogId: 'hc-acrobat-mc',
    source: 'harvest_consulting_catalog',
    productName: 'Акробат МЦ',
    aliases: ['акробат мц', 'acrobat mz', 'acrobat mc'],
    activeIngredients: ['диметоморф', 'манкоцеб'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 10,
    preHarvestIntervalDays: 20,
    maxApplicationsPerSeason: 3,
    fracGroups: ['40', 'M03'],
  },
  {
    catalogId: 'hc-kurzat-r',
    source: 'harvest_consulting_catalog',
    productName: 'Курзат Р',
    aliases: ['курзат р', 'курзат м', 'curzate r', 'curzate'],
    activeIngredients: ['цимоксаніл', 'хлорокис міді'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Xanthomonas campestris',
      'Pseudomonas syringae pv. tomato',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 4,
    fracGroups: ['27', 'M01'],
  },
  {
    catalogId: 'hc-kocide-2000',
    source: 'harvest_consulting_catalog',
    productName: 'Косайд 2000',
    aliases: ['косайд 2000', 'косайд', 'kocide 2000', 'kocide'],
    activeIngredients: ['гідроксид міді'],
    targetDiseases: [
      'Xanthomonas campestris',
      'Pseudomonas syringae pv. tomato',
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
    ],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 4,
    fracGroups: ['M01'],
  },
  {
    catalogId: 'hc-champion',
    source: 'harvest_consulting_catalog',
    productName: 'Чемпіон',
    aliases: ['чемпіон', 'чемпион', 'champion'],
    activeIngredients: ['гідроксид міді'],
    targetDiseases: [
      'Xanthomonas campestris',
      'Pseudomonas syringae pv. tomato',
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
    ],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 4,
    fracGroups: ['M01'],
  },
  {
    catalogId: 'hc-medyan-extra',
    source: 'harvest_consulting_catalog',
    productName: 'Медян Екстра',
    aliases: ['медян екстра', 'медян экстра', 'medyan extra', 'медян екстра 350 sc'],
    activeIngredients: ['хлорокис міді'],
    targetDiseases: [
      'Xanthomonas campestris',
      'Pseudomonas syringae pv. tomato',
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
    ],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 4,
    fracGroups: ['M01'],
  },
  {
    catalogId: 'hc-kasumin',
    source: 'harvest_consulting_catalog',
    productName: 'Казумін 2Л',
    aliases: ['казумін 2л', 'казумін', 'казумин', 'kasumin', 'kasumin 2l'],
    activeIngredients: ['казугаміцин'],
    targetDiseases: ['Xanthomonas campestris', 'Pseudomonas syringae pv. tomato'],
    mobility: 'systemic_acropetal',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 7,
    maxApplicationsPerSeason: 3,
    fracGroups: ['24'],
  },
  {
    catalogId: 'hc-thanos',
    source: 'harvest_consulting_catalog',
    productName: 'Танос',
    aliases: ['танос', 'thanos', 'tanos'],
    activeIngredients: ['фамоксадон', 'цимоксаніл'],
    targetDiseases: ['Phytophthora infestans', 'Alternaria solani', 'Septoria lycopersici'],
    mobility: 'mixed',
    expectedProtectionDays: 8,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 8,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 4,
    fracGroups: ['11', '27'],
  },
  {
    catalogId: 'hc-antracol',
    source: 'harvest_consulting_catalog',
    productName: 'Антракол',
    aliases: ['антракол', 'antracol'],
    activeIngredients: ['пропінеб'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
    ],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['M03'],
  },
  {
    catalogId: 'hc-polyram-df',
    source: 'harvest_consulting_catalog',
    productName: 'Полірам ДФ',
    aliases: ['полірам дф', 'полирам дф', 'polyram df', 'polyram'],
    activeIngredients: ['метирам'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
    ],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['M03'],
  },
  {
    catalogId: 'hc-cabrio-duo',
    source: 'harvest_consulting_catalog',
    productName: 'Кабріо Дуо',
    aliases: ['кабріо дуо', 'кабрио дуо', 'cabrio duo'],
    activeIngredients: ['піраклостробін', 'диметоморф'],
    targetDiseases: [
      'Phytophthora infestans',
      'Alternaria solani',
      'Septoria lycopersici',
      'Colletotrichum spp.',
      'Leveillula taurica',
      'Passalora fulva',
    ],
    mobility: 'mixed',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['11', '40'],
  },
  {
    catalogId: 'hc-topas-100',
    source: 'harvest_consulting_catalog',
    productName: 'Топаз 100',
    aliases: ['топаз 100', 'топаз', 'topas 100', 'topas'],
    activeIngredients: ['пенконазол'],
    targetDiseases: ['Leveillula taurica'],
    mobility: 'systemic_acropetal',
    expectedProtectionDays: 10,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 10,
    preHarvestIntervalDays: 14,
    maxApplicationsPerSeason: 3,
    fracGroups: ['3'],
  },
  {
    catalogId: 'hc-thiovit-jet',
    source: 'harvest_consulting_catalog',
    productName: 'Тіовіт Джет',
    aliases: ['тіовіт джет', 'тиовит джет', 'thiovit jet'],
    activeIngredients: ['сірка'],
    targetDiseases: ['Leveillula taurica'],
    mobility: 'contact',
    expectedProtectionDays: 7,
    rainfastnessHours: 2,
    minRetreatmentIntervalDays: 7,
    preHarvestIntervalDays: 1,
    maxApplicationsPerSeason: 4,
    fracGroups: ['M02'],
  },
];

function normalizeLookupToken(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/[®™«»"']/g, '')
    .replace(/\s+/g, ' ');
}

export function findTomatoForecasterCatalogEntry(
  productName?: string
): TomatoForecasterCatalogEntry | null {
  const norm = normalizeLookupToken(productName);
  if (!norm) return null;

  for (const entry of TOMATO_FORECASTER_CATALOG) {
    if (normalizeLookupToken(entry.productName) === norm) {
      return entry;
    }
    if (entry.aliases.some((alias) => normalizeLookupToken(alias) === norm)) {
      return entry;
    }
  }

  for (const entry of TOMATO_FORECASTER_CATALOG) {
    const entryNorm = normalizeLookupToken(entry.productName);
    if (norm.startsWith(entryNorm) && entryNorm.length >= 4) {
      return entry;
    }
  }

  return null;
}

export function getTomatoDiseaseMeta(key: TomatoDiseaseKey): TomatoDiseaseMeta {
  return (
    TOMATO_FORECASTER_DISEASES.find((d) => d.key === key) || {
      key,
      nameUK: key,
      nameEN: key,
      modelName: 'Tomato Disease Forecaster',
      modelId: 'tomcast',
      scientificTier: 'heuristic_model',
    }
  );
}
