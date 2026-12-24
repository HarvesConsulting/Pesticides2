import {
  CropData,
  CropType,
  Fungicide,
  Herbicide,
  Insecticide,
  RotDiseaseKey,
  SoilApplicationProfile,
} from '../types';
import { cropData } from './cropData';
import { getEffectiveFungicideRotDetails } from './fungicideRotDetails';
import {
  getEffectiveSoilApplicationProfile,
  supportsSoilApplication,
} from './soilApplicationDetails';
import {
  FRAC_CLASSES,
  FUNGICIDE_AI_TO_FRAC,
  INSECTICIDE_AI_TO_IRAC,
  IRAC_CLASSES,
} from './resistanceClasses';

export type CropThreatCategory = 'diseases' | 'pests' | 'weeds';

/**
 * Habitat / localization classification for pests and diseases:
 * - 'foliar' : Листові / надземні (foliar / above-ground)
 * - 'soil'   : Ґрунтові / кореневі (soil-dwelling / soil-borne)
 * - 'both'   : Листові та ґрунтові (combined / both zones)
 */
export type ThreatHabitatZone = 'foliar' | 'soil' | 'both';

export interface ActiveIngredientGuide {
  nameUk: string;
  nameEn: string;
  groupCode?: string;
  noteUk: string;
  noteEn: string;
}

export interface CropThreatEntry {
  id: string;
  category: CropThreatCategory;
  habitatZone?: ThreatHabitatZone;
  nameUk: string;
  nameEn: string;
  latinName: string;
  subTypeUk: string;
  subTypeEn: string;
  riskLevel: 'high' | 'medium';
  descriptionUk: string;
  descriptionEn: string;
  identificationUk: string[];
  identificationEn: string[];
  differentialTipUk: string;
  differentialTipEn: string;
  activeIngredients: ActiveIngredientGuide[];
  imageDataUrls?: string[];
  imageCaptions?: string[];
  // Optional hooks to cross-reference live products in cropData[crop]
  fungicideControlKey?: 'bacteriosis' | 'phytophthora' | 'rots' | 'rootRots';
  rotDetailKey?: RotDiseaseKey;
  insecticideControlKey?: 'aphids' | 'thrips' | 'whiteflies' | 'mites' | 'lepidoptera' | 'coleoptera';
  weedKeywords?: string[];
}

export interface CropReferenceProfile {
  crop: CropType;
  familyUk: string;
  familyEn: string;
  summaryUk: string;
  summaryEn: string;
  diseaseIds: string[];
  pestIds: string[];
  weedIds: string[];
}

export interface MatchedCatalogProduct {
  productName: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  code?: string;
  extraNote?: string;
  soilApplication?: SoilApplicationProfile;
  fromGeneralCatalog?: boolean;
}

// ============================================================================
// DISEASES LIBRARY
// ============================================================================
const DISEASES_LIBRARY: Record<string, CropThreatEntry> = {
  phytophthora: {
    id: 'phytophthora',
    category: 'diseases',
    nameUk: 'Фітофтороз',
    nameEn: 'Late Blight',
    latinName: 'Phytophthora infestans',
    subTypeUk: 'Ооміцети',
    subTypeEn: 'Oomycete',
    riskLevel: 'high',
    descriptionUk:
      'Одна з найнебезпечніших хвороб пасльонових культур, здатна за сприятливої прохолодної вологої погоди знищити насадження за 5–10 днів. Збудник швидко поширюється повітряними потоками і краплями дощу за температури +12…+22 °C та вологості повітря понад 80%. Уражує листя, стебла, черешки, а також зелені плоди й бульби.',
    descriptionEn:
      'One of the most destructive diseases of solanaceous crops, capable of destroying fields within 5–10 days under cool, humid weather (+12–22 °C, >80% RH). Spreads rapidly by windborne sporangia and rain splash across foliage, stems, fruits, and tubers.',
    identificationUk: [
      'На краях і верхівках листків з’являються темно-зелені водянисті плями, що швидко буріють і некротизуються.',
      'На нижньому боці листка по межі плями вранці або після дощу помітний ніжний білий пухнастий наліт спороношення.',
      'На стеблах і черешках утворюються видовжені темно-бурі кільцеві плями, що призводять до їх ламкості.',
      'На зелених плодах формуються тверді бурі розпливчасті плями без чіткої межі, що проникають углиб м’якоті.',
    ],
    identificationEn: [
      'Water-soaked dark green lesions appear at leaf margins and tips, rapidly turning dark brown/black.',
      'Delicate white cottony sporulation rings appear on the underside of leaves during humid mornings.',
      'Elongated dark brown lesions girdle stems and petioles, causing collapse.',
      'Firm, greasy brown patches with diffuse margins develop on green fruits and penetrate into flesh.',
    ],
    differentialTipUk:
      'На відміну від альтернаріозу, плями фітофторозу не мають концентричних кілець і супроводжуються білим нальотом зі споду листка у вологу погоду.',
    differentialTipEn:
      'Unlike early blight (Alternaria), late blight lesions lack concentric target rings and show white downy growth underneath in humidity.',
    activeIngredients: [
      { nameUk: 'Оксатіапіпролін + фамоксадон / амісульбром', nameEn: 'Oxathiapiprolin + famoxadone / amisulbrom', groupCode: 'FRAC 49 + 11 / 21', noteUk: 'Найвища системно-трансламінарна ефективність у період пікового ризику', noteEn: 'Top-tier oomycete activity during peak epidemic risk' },
      { nameUk: 'Мандипропамід', nameEn: 'Mandipropamid', groupCode: 'FRAC 40', noteUk: 'Швидко закріплюється у восковому шарі, висока дощостійкість', noteEn: 'Rapid wax-layer binding with strong rainfastness' },
      { nameUk: 'Пропамокарб гідрохлорид + флуопіколід', nameEn: 'Propamocarb HCl + fluopicolide', groupCode: 'FRAC U / 43', noteUk: 'Сильний захист молодого приросту та лікувальний ефект на ранніх етапах', noteEn: 'Protects new foliage with early curative activity' },
      { nameUk: 'Металаксил-М + мідь / манкоцеб', nameEn: 'Metalaxyl-M + copper / mancozeb', groupCode: 'FRAC 4 + M01/M03', noteUk: 'Системний захист на початку вегетації (чергувати для запобігання резистентності)', noteEn: 'Systemic early-season protection; rotate to prevent resistance' },
      { nameUk: 'Ціазофамід / аметоктрадин + диметоморф', nameEn: 'Cyazofamid / ametoctradin + dimethomorph', groupCode: 'FRAC 21 / 45 + 40', noteUk: 'Надійний захист листя й плодів у другій половині вегетації', noteEn: 'Reliable foliar and fruit protection mid-to-late season' },
      { nameUk: 'Сполуки міді (гідроксид, хлорокис)', nameEn: 'Copper hydroxide / oxychloride', groupCode: 'FRAC M01', noteUk: 'Контактна профілактика та базовий партнер у ротації', noteEn: 'Contact preventive protectant and resistance-management partner' },
    ],
    fungicideControlKey: 'phytophthora',
  },

  alternaria: {
    id: 'alternaria',
    category: 'diseases',
    nameUk: 'Альтернаріоз (суха плямистість)',
    nameEn: 'Early Blight / Alternaria Leaf Spot',
    latinName: 'Alternaria solani / Alternaria spp.',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Поширена грибкова інфекція, що уражує пасльонові, капустяні, цибулеві та коренеплоди. Активно розвивається за теплої погоди (+22…+30 °C) із чергуванням рясних рос, зрошення та сухих днів. Починається з нижніх старих листків і поступово піднімається вгору, знижуючи фотосинтетичну площу та товарність урожаю.',
    descriptionEn:
      'Widespread fungal disease affecting solanaceous crops, brassicas, alliums, and carrots. Thrives in warm temperatures (+22–30 °C) with alternating heavy dew/irrigation and dry spells, starting on lower senescing leaves and moving upward.',
    identificationUk: [
      'Округлі темно-бурі або чорні плями з чіткими концентричними колами («мішень»).',
      'Навколо плям часто формується жовтий хлоротичний ореол, уражене листя жовтіє й засихає.',
      'На стеблах і черешках виникають вдавлені темно-бурі овальні виразки.',
      'На плодах томата й перцю плями з’являються біля плодоніжки — чорні, сухі, шкірясті з оксамитовим темним нальотом.',
    ],
    identificationEn: [
      'Dark brown to black circular lesions with distinctive concentric target-like rings.',
      'Yellow chlorotic halo surrounds lesions; lower leaves turn yellow and senesce early.',
      'Sunken dark oval lesions appear on stems and petioles.',
      'Leathery dark sunken spots near the stem end of fruits covered with velvety black spores.',
    ],
    differentialTipUk:
      'Головна діагностична ознака — концентрична зональність усередині сухої плями та розвиток у теплу погоду, починаючи з нижнього ярусу.',
    differentialTipEn:
      'Key hallmark: concentric target rings inside dry brown lesions starting on lower foliage in warm weather.',
    activeIngredients: [
      { nameUk: 'Дифеноконазол', nameEn: 'Difenoconazole', groupCode: 'FRAC 3', noteUk: 'Еталонний триазол із профілактичною та лікувальною дією проти альтернаріозу', noteEn: 'Benchmark triazole with preventive and curative control' },
      { nameUk: 'Азоксистробін / піраклостробін', nameEn: 'Azoxystrobin / pyraclostrobin', groupCode: 'FRAC 11', noteUk: 'Потужна профілактика та фізіологічний ефект збереження зеленої маси', noteEn: 'Strong preventive protection plus greening effect' },
      { nameUk: 'Боскалід / флуопірам / підіфлуметофен (SDHI)', nameEn: 'Boscalid / fluopyram / pydiflumetofen', groupCode: 'FRAC 7', noteUk: 'Тривалий контроль високої ефективності, найкраще у комбінації з FRAC 3 або 11', noteEn: 'Long-lasting high-efficacy SDHI control, best paired with FRAC 3/11' },
      { nameUk: 'Тебуконазол / мефентрифлуконазол', nameEn: 'Tebuconazole / mefentrifluconazole', groupCode: 'FRAC 3', noteUk: 'Системна зупинка розвитку інфекції при перших плямах', noteEn: 'Systemic arrest of infection at early symptom onset' },
      { nameUk: 'Хлороталоніл / манкоцеб / метирам', nameEn: 'Chlorothalonil / mancozeb / metiram', groupCode: 'FRAC M05 / M03', noteUk: 'Мультисайтовий контактний захист для запобігання резистентності', noteEn: 'Multi-site contact protectants for resistance management' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'alternaria',
  },

  downyMildew: {
    id: 'downyMildew',
    category: 'diseases',
    nameUk: 'Пероноспороз (несправжня борошниста роса)',
    nameEn: 'Downy Mildew',
    latinName: 'Peronospora / Pseudoperonospora / Bremia spp.',
    subTypeUk: 'Ооміцети',
    subTypeEn: 'Oomycete',
    riskLevel: 'high',
    descriptionUk:
      'Швидкоплинна хвороба цибулі, гарбузових, капусти, салату, буряка та шпинату. Масово спалахує при прохолодних ночах, тривалій росі, туманах або дощуванні. За 7–14 днів може призвести до масового відмирання листкового апарату та різкого зниження маси плодів або цибулин.',
    descriptionEn:
      'Fast-spreading oomycete disease of onions, cucurbits, brassicas, lettuce, and beets. Explodes during cool nights, prolonged dew, fog, or overhead irrigation, rapidly destroying foliage within 1–2 weeks.',
    identificationUk: [
      'На верхньому боці листка утворюються світло-зелені або жовтуваті незграбні плями (часто обмежені жилками).',
      'На нижньому боці листка у вологу погоду з’являється сіро-фіолетовий або сірувато-білий наліт спороношення.',
      'На цибулі перо блідне, вкривається сіро-ліловим нальотом, згинається і швидко засихає з верхівки.',
      'Уражені тканини швидко буріють, стають ламкими, на них часто поселяється вторинний альтернаріоз чи стемпфіліоз.',
    ],
    identificationEn: [
      'Pale green to yellow angular spots on upper leaf surfaces, often bounded by veins.',
      'Grayish-purple or downy whitish sporulation on the leaf underside in high humidity.',
      'On onions, leaves turn pale with grayish-violet fuzz, bend over, and die back from tips.',
      'Affected foliage turns brown and brittle, frequently colonized by secondary Alternaria/Stemphylium.',
    ],
    differentialTipUk:
      'На відміну від справжньої борошнистої роси, наліт пероноспорозу розташований переважно зі споду листка і має сіро-фіолетовий, а не сніжно-білий відтінок.',
    differentialTipEn:
      'Unlike powdery mildew, downy mildew growth is mainly on the leaf underside and appears grayish-purple rather than powdery white.',
    activeIngredients: [
      { nameUk: 'Оксатіапіпролін + фамоксадон / мандипропамід', nameEn: 'Oxathiapiprolin + famoxadone / mandipropamid', groupCode: 'FRAC 49 + 11/40', noteUk: 'Еталонний контроль ооміцетів навіть при високому інфекційному фоні', noteEn: 'Reference oomycete control under high pressure' },
      { nameUk: 'Металаксил-М + мідь / манкоцеб', nameEn: 'Metalaxyl-M + copper / mancozeb', groupCode: 'FRAC 4 + M01/M03', noteUk: 'Профілактично у фазі активного росту листя', noteEn: 'Preventive during rapid vegetative growth' },
      { nameUk: 'Пропамокарб гідрохлорид + флуопіколід / фосетил-Al', nameEn: 'Propamocarb HCl + fluopicolide / fosetyl-Al', groupCode: 'FRAC U / 43 / P07', noteUk: 'Системний рух у рослині, захист нового приросту', noteEn: 'Systemic translocation protecting emerging foliage' },
      { nameUk: 'Диметоморф + аметоктрадин / піраклостробін', nameEn: 'Dimethomorph + ametoctradin / pyraclostrobin', groupCode: 'FRAC 40 + 45/11', noteUk: 'Висока стійкість до змивання, добре працює на цибулі та гарбузових', noteEn: 'Rainfast foliar protection strong on onions and cucurbits' },
      { nameUk: 'Цимоксаніл + мідь / фамоксадон', nameEn: 'Cymoxanil + copper / famoxadone', groupCode: 'FRAC 27 + M01/11', noteUk: 'Локально-системний «стоп-ефект» на ранній стадії зараження', noteEn: 'Locally systemic kickback action at early infection' },
    ],
    fungicideControlKey: 'phytophthora',
  },

  powderyMildew: {
    id: 'powderyMildew',
    category: 'diseases',
    nameUk: 'Борошниста роса',
    nameEn: 'Powdery Mildew',
    latinName: 'Podosphaera xanthii / Erysiphe spp. / Leveillula taurica',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Поширена хвороба гарбузових, перцю, томата, моркви, буряка й селери. Особливо небезпечна в суху, спекотну погоду (+20…+30 °C) з різкими перепадами денних і нічних температур, оскільки спорам не потрібна крапельна волога для проростання.',
    descriptionEn:
      'Common fungal disease of cucurbits, pepper, tomato, carrot, beet, and celery. Thrives in warm, dry conditions (+20–30 °C) with day-night temperature swings, as spores do not require free water to germinate.',
    identificationUk: [
      'Білий борошнистий наліт у вигляді окремих округлих «подушечок» на верхньому, а згодом і на нижньому боці листків.',
      'При сильному розвитку наліт зливається у суцільний біло-сірий шар, що легко стирається пальцем.',
      'Листя жовтіє, скручується, засихає; оголені плоди отримують сонячні опіки та втрачають цукристість.',
      'На перці (Leveillula) зверху видно розмиті жовті плями, а білий наліт формується переважно зі споду.',
    ],
    identificationEn: [
      'White talcum-like powdery spots on upper (and later lower) leaf surfaces.',
      'Colonies coalesce into a continuous dusty white coating that rubs off easily.',
      'Infected leaves yellow, curl, and dry prematurely, exposing fruit to sunscald.',
      'On pepper (Leveillula), upper leaves show yellow blotches with whitish growth underneath.',
    ],
    differentialTipUk:
      'Сніжно-білий борошнистий наліт, що легко знімається пальцем, і розвиток у суху спекотну погоду чітко відрізняють її від пероноспорозу.',
    differentialTipEn:
      'Powdery white surface coating that wipes off easily and thrives in dry heat clearly separates it from downy mildew.',
    activeIngredients: [
      { nameUk: 'Сірка колоїдна / дисперсна', nameEn: 'Sulfur', groupCode: 'FRAC M02', noteUk: 'Базова контактна профілактика (уникати внесення при температурі > +30 °C)', noteEn: 'Core contact protectant (avoid spraying above +30 °C)' },
      { nameUk: 'Пенконазол / дифеноконазол / тебуконазол', nameEn: 'Penconazole / difenoconazole / tebuconazole', groupCode: 'FRAC 3', noteUk: 'Системна профілактична та лікувальна дія', noteEn: 'Systemic preventive and curative control' },
      { nameUk: 'Флуопірам / боскалід / підіфлуметофен', nameEn: 'Fluopyram / boscalid / pydiflumetofen', groupCode: 'FRAC 7', noteUk: 'Високоселективні SDHI-фунгіциди тривалого захисту', noteEn: 'High-activity long-residual SDHI fungicides' },
      { nameUk: 'Азоксистробін / трифлоксистробін / піраклостробін', nameEn: 'Azoxystrobin / trifloxystrobin / pyraclostrobin', groupCode: 'FRAC 11', noteUk: 'Профілактичне застосування у чергуванні з FRAC 3 та FRAC 7', noteEn: 'Preventive use in strict rotation with FRAC 3 and 7' },
      { nameUk: 'Цифлуфенамід / проквіназид', nameEn: 'Cyflufenamid / proquinazid', groupCode: 'FRAC U06 / 13', noteUk: 'Спеціалізовані д.р. проти борошнистої роси з газовою фазою', noteEn: 'Dedicated powdery mildew specialists with vapor activity' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'powderyMildew',
  },

  grayMold: {
    id: 'grayMold',
    category: 'diseases',
    nameUk: 'Сіра гниль',
    nameEn: 'Gray Mold (Botrytis)',
    latinName: 'Botrytis cinerea / Botrytis allii',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Поліфагний гриб, що уражує плоди, квітки, стебла, качани капусти, цибулини (шийкова гниль) та розсаду. Швидко розвивається при прохолодній вологій погоді (+15…+22 °C, вологість > 85%), загущених посівах, пошкодженнях від шкідників, граду чи пасинкування, а також під час зберігання.',
    descriptionEn:
      'Broad-host fungal pathogen attacking flowers, fruits, stems, cabbage heads, onion necks, and seedlings. Rapidly intensifies in cool, damp conditions (+15–22 °C, >85% RH), dense canopies, wounds, and post-harvest storage.',
    identificationUk: [
      'Водянисті м’які бурі плями на квітках, плодах або стеблах, що швидко розростаються.',
      'Характерний густий попелясто-сірий пухнастий наліт («пилить» при дотику).',
      'На плодах томата іноді з’являються дрібні світлі кільця («примарна плямистість») від невдалого проникнення спор.',
      'На цибулі — розм’якшення шийки при зберіганні з появою сірої плісняви та чорних склероціїв.',
    ],
    identificationEn: [
      'Water-soaked soft brown lesions on blossoms, fruits, or stems that expand rapidly.',
      'Dense dusty ash-gray fuzzy mold that releases clouds of spores when touched.',
      'Small pale circular "ghost spots" on tomato fruit from aborted spore infections.',
      'On onions, neck softening in storage with gray mold and small black sclerotia.',
    ],
    differentialTipUk:
      'Попелясто-сірий «пилуватий» наліт на м’якій гнилі чітко відрізняє Botrytis від білої гнилі (білий ватоподібний міцелій).',
    differentialTipEn:
      'Dusty ash-gray sporulation clearly distinguishes gray mold from white mold (cottony white mycelium).',
    activeIngredients: [
      { nameUk: 'Ципродиніл + флудиоксоніл', nameEn: 'Cyprodinil + fludioxonil', groupCode: 'FRAC 9 + 12', noteUk: 'Золотий стандарт контролю сірої гнилі та покращення лежкості продукції', noteEn: 'Gold standard for Botrytis control and storage shelf-life' },
      { nameUk: 'Фенгексамід', nameEn: 'Fenhexamid', groupCode: 'FRAC 17', noteUk: 'Спеціалізована д.р. з коротким строком очікування перед збиранням', noteEn: 'Dedicated botryticide with short pre-harvest interval' },
      { nameUk: 'Боскалід + піраклостробін', nameEn: 'Boscalid + pyraclostrobin', groupCode: 'FRAC 7 + 11', noteUk: 'Висока ефективність у період цвітіння та формування плодів', noteEn: 'Strong bloom and fruit-set protection' },
      { nameUk: 'Флуопірам / підіфлуметофен', nameEn: 'Fluopyram / pydiflumetofen', groupCode: 'FRAC 7', noteUk: 'Потужний контроль сірої гнилі та супровідних плямистостей', noteEn: 'Potent control of Botrytis alongside leaf spots' },
      { nameUk: 'Піриметаніл', nameEn: 'Pyrimethanil', groupCode: 'FRAC 9', noteUk: 'Працює навіть за знижених температур (+10…+15 °C)', noteEn: 'Effective even in cool temperatures (+10–15 °C)' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'grayMold',
  },

  whiteMold: {
    id: 'whiteMold',
    category: 'diseases',
    nameUk: 'Біла гниль (склеротиніоз)',
    nameEn: 'White Mold (Sclerotinia)',
    latinName: 'Sclerotinia sclerotiorum',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Небезпечна хвороба моркви, капусти, салату, гарбузових, селери, томата й перцю. Інфекція зберігається в ґрунті у вигляді чорних склероціїв до 5–7 років. Уражує рослини в полі при підвищеній вологості та спричиняє масове загнивання овочів у сховищах.',
    descriptionEn:
      'Serious fungal disease of carrots, cabbage, lettuce, cucurbits, celery, tomato, and pepper. Survives in soil as hard black sclerotia for 5–7 years, causing canopy rot in wet fields and major losses in storage.',
    identificationUk: [
      'Тканини стебла, качана або коренеплоду розм’якшуються, знебарвлюються і стають водянистими без різкого запаху.',
      'На ураженій поверхні з’являється густий сніжно-білий ватоподібний міцелій.',
      'Всередині стебел або на міцелії формуються тверді чорні тіла (склероції), схожі на мишачий послід.',
      'Надземна частина рослини раптово в’яне через кільцеве загнивання основи стебла.',
    ],
    identificationEn: [
      'Stems, heads, or roots soften and turn water-soaked without foul bacterial odor.',
      'Thick, snowy white cottony mycelium blankets affected tissues.',
      'Hard black resting bodies (sclerotia) form on mycelium or inside hollow stems.',
      'Sudden plant wilting due to stem-base girdling.',
    ],
    differentialTipUk:
      'Сніжно-білий ватоподібний міцелій + чорні тверді склероції всередині або на поверхні тканини — безпомилкова ознака склеротиніозу.',
    differentialTipEn:
      'Snow-white cottony mycelium paired with hard black sclerotia is unmistakable for Sclerotinia.',
    activeIngredients: [
      { nameUk: 'Боскалід + піраклостробін', nameEn: 'Boscalid + pyraclostrobin', groupCode: 'FRAC 7 + 11', noteUk: 'Висока ефективність у полі та перед закладанням на зберігання', noteEn: 'High efficacy in-field and pre-storage' },
      { nameUk: 'Флуопірам + тебуконазол / протіоконазол', nameEn: 'Fluopyram + tebuconazole / prothioconazole', groupCode: 'FRAC 7 + 3', noteUk: 'Системна дія проти стеблової та кошикової форми склеротиніозу', noteEn: 'Systemic protection against stem and crown rot' },
      { nameUk: 'Ципродиніл + флудиоксоніл', nameEn: 'Cyprodinil + fludioxonil', groupCode: 'FRAC 9 + 12', noteUk: 'Надійний захист перед збиранням моркви, капусти й салату', noteEn: 'Reliable pre-harvest protection for carrots, cabbage, and lettuce' },
      { nameUk: 'Флуоксастробін / протіоконазол', nameEn: 'Fluoxastrobin / prothioconazole', groupCode: 'FRAC 11 / 3', noteUk: 'Обробка на початку змикання рядків для перекриття зараження', noteEn: 'Apply at row closure to intercept ascospore infection' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'whiteMold',
  },

  bacteriosis: {
    id: 'bacteriosis',
    category: 'diseases',
    nameUk: 'Бактеріальна плямистість та рак',
    nameEn: 'Bacterial Spot, Speck & Canker',
    latinName: 'Xanthomonas spp. / Pseudomonas syringae / Clavibacter michiganensis',
    subTypeUk: 'Бактеріоз',
    subTypeEn: 'Bacterial disease',
    riskLevel: 'high',
    descriptionUk:
      'Група небезпечних бактеріальних інфекцій томата, перцю, капусти (судинний бактеріоз), огірка (кутаста плямистість) та цибулі. Поширюються через насіння, розсаду, краплі дощу, дощування та робочий інструмент. Звичайні фунгіциди на бактерії не діють — потрібні мідьвмісні препарати та спеціалізовані бактерициди.',
    descriptionEn:
      'Destructive bacterial diseases of tomato, pepper, cabbage (black rot), cucumber (angular leaf spot), and onion. Spread via infected seed, transplants, rain splash, overhead irrigation, and tools. Standard fungicides do not control bacteria.',
    identificationUk: [
      'Дрібні водянисті («маслянисті») темно-зелені або чорні плями на листках, часто з яскраво-жовтим ореолом.',
      'На огірку та перці плями кутасті, обмежені жилками; згодом сухий центр випадає, утворюючи дірки.',
      'На капусті — V-подібне пожовтіння від краю листка із почорнінням жилок (судинний бактеріоз).',
      'На плодах томата й перцю — опуклі бородавчасті струпи або темні крапки зі світлою облямівкою («пташине око»).',
    ],
    identificationEn: [
      'Small water-soaked greasy dark spots on leaves, frequently ringed by bright yellow halos.',
      'Angular vein-bounded lesions on cucumber/pepper that dry and tear into shot-holes.',
      'V-shaped yellow lesions from cabbage leaf margins with blackened veins (black rot).',
      'Raised scabby warts or tiny dark specks with pale halos ("bird’s-eye") on fruits.',
    ],
    differentialTipUk:
      'На просвіт свіжі бактеріальні плями виглядають прозоро-водянистими («маслянистими»), а спорового нальоту гриба немає.',
    differentialTipEn:
      'Fresh bacterial spots look translucent/greasy when held to light and lack fungal sporulation.',
    activeIngredients: [
      { nameUk: 'Гідроксид міді / хлорокис міді / оксид міді', nameEn: 'Copper hydroxide / oxychloride / cuprous oxide', groupCode: 'FRAC M01', noteUk: 'Базовий профілактичний бар’єр (вносити до дощу та після граду/механічних пошкоджень)', noteEn: 'Core preventive barrier; spray ahead of rain and after hail/pruning' },
      { nameUk: 'Касугаміцин', nameEn: 'Kasugamycin', groupCode: 'FRAC 24', noteUk: 'Спеціалізований бактерицид системно-локальної дії для зупинки спалахів', noteEn: 'Specialized bactericide to arrest active outbreaks' },
      { nameUk: 'Ацибензолар-S-метил', nameEn: 'Acibenzolar-S-methyl', groupCode: 'FRAC P01', noteUk: 'Індуктор системної стійкості рослин (профілактично в програмах захисту)', noteEn: 'Plant defense activator for preventive bacterial programs' },
      { nameUk: 'Bacillus amyloliquefaciens / Bacillus subtilis', nameEn: 'Bacillus amyloliquefaciens / B. subtilis', groupCode: 'FRAC BM02', noteUk: 'Біологічна профілактика та партнер для зниження мідного навантаження', noteEn: 'Biological protectant and partner to reduce copper load' },
    ],
    fungicideControlKey: 'bacteriosis',
  },

  fusarium: {
    id: 'fusarium',
    category: 'diseases',
    nameUk: 'Фузаріозне в’янення та кореневі гнилі',
    nameEn: 'Fusarium Wilt & Root Rot',
    latinName: 'Fusarium oxysporum / Pythium / Rhizoctonia spp.',
    subTypeUk: 'Ґрунтова інфекція',
    subTypeEn: 'Soilborne disease',
    riskLevel: 'high',
    descriptionUk:
      'Ґрунтові патогени, що проникають через кореневу систему та блокують провідні судини рослини. Особливо шкодять на томаті, перці, баклажані, кавуні, дині, капусті, цибулі й часнику при порушенні сівозміни, перезволоженні або стресах після висадки розсади.',
    descriptionEn:
      'Soilborne pathogens invading roots and plugging vascular xylem vessels. Especially damaging to tomato, pepper, eggplant, watermelon, melon, cabbage, onion, and garlic under tight rotations, waterlogging, or transplant stress.',
    identificationUk: [
      'Поступове пожовтіння та в’янення нижнього листя, часто однобічне (спочатку з одного боку куща).',
      'У спеку рослини прив’ядають, вночі частково відновлюють тургор, а згодом повністю засихають.',
      'На поздовжньому зрізі основи стебла чітко видно побуріння провідних судин.',
      'На розсаді («чорна ніжка») — перетяжка й почорніння кореневої шийки біля поверхні ґрунту.',
    ],
    identificationEn: [
      'Progressive yellowing and wilting of lower leaves, often one-sided at first.',
      'Plants wilt during midday heat, partially recover overnight, then permanently collapse.',
      'Dark brown discoloration of vascular bundles visible when slicing the lower stem lengthwise.',
      'In seedlings ("damping-off"), dark pinched constriction at the soil line.',
    ],
    differentialTipUk:
      'Розріжте нижню частину стебла вздовж: буре кільце судин при здоровій зовні корі вказує на фузаріоз або вертицильоз.',
    differentialTipEn:
      'Slice the lower stem lengthwise: brown vascular streaks beneath healthy green bark signal Fusarium or Verticillium.',
    activeIngredients: [
      { nameUk: 'Пропамокарб гідрохлорид + фосетил-Al', nameEn: 'Propamocarb HCl + fosetyl-Al', groupCode: 'FRAC U / P07', noteUk: 'Полив розсади та фертигація проти пітіозних кореневих гнилей', noteEn: 'Seedling drench / fertigation against Pythium root rots' },
      { nameUk: 'Азоксистробін / флудиоксоніл (ґрунтове внесення / протруювання)', nameEn: 'Azoxystrobin / fludioxonil (soil / seed)', groupCode: 'FRAC 11 / 12', noteUk: 'Профілактика ризоктоніозу, фузаріозу та гнилей донця при посадці', noteEn: 'In-furrow or seed/bulb treatment against Rhizoctonia and Fusarium' },
      { nameUk: 'Тіофанат-метил / прохлораз', nameEn: 'Thiophanate-methyl / prochloraz', groupCode: 'FRAC 1 / 3', noteUk: 'Внесення у прикореневу зону (там, де дозволено регламентом)', noteEn: 'Root-zone drench where registered for vascular Fusarium' },
      { nameUk: 'Trichoderma harzianum / Gliocladium', nameEn: 'Trichoderma harzianum / Gliocladium', groupCode: 'FRAC BM02', noteUk: 'Заселення ризосфери розсади до висадки для біологічного захисту коренів', noteEn: 'Colonize transplant root zone pre-planting for biological suppression' },
    ],
    fungicideControlKey: 'rootRots',
    rotDetailKey: 'fusarium',
  },

  anthracnose: {
    id: 'anthracnose',
    category: 'diseases',
    nameUk: 'Антракноз',
    nameEn: 'Anthracnose',
    latinName: 'Colletotrichum spp.',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Небезпечна хвороба плодів і листя томата, перцю, баклажана, гарбузових, кавуна й дині. Особливо підступна тим, що плоди часто інфікуються ще зеленими, а симптоми проявляються вже при дозріванні й транспортуванні. Активно розвивається за теплої дощової погоди (+22…+28 °C).',
    descriptionEn:
      'Damaging disease of tomato, pepper, eggplant, cucurbits, watermelon, and melon. Often infects green fruits latently and erupts upon ripening or transit under warm, rainy weather (+22–28 °C).',
    identificationUk: [
      'На достиглих плодах утворюються округлі вдавлені водянисті плями з чіткою межею.',
      'У центрі плям формуються темні крапки або концентричні кільця з рожево-оранжевими подушечками спор у вологу погоду.',
      'На листках гарбузових і кавуна — бурі округлі плями, що зливаються та розтріскуються.',
      'На стеблах і черешках виникають видовжені вдавлені виразки, що перекривають живлення батогів.',
    ],
    identificationEn: [
      'Circular, sunken, water-soaked lesions with sharp margins on ripening fruits.',
      'Dark concentric rings or salmon-pink spore masses appear in lesion centers during humidity.',
      'Brown circular leaf spots on melons/cucurbits that coalesce and crack.',
      'Elongated sunken cankers on vines and petioles causing vine dieback.',
    ],
    differentialTipUk:
      'Вдавлені округлі плями на стиглих плодах із рожево-лососевим слизом спор у центрі — класична ознака антракнозу.',
    differentialTipEn:
      'Sunken circular spots on ripe fruit producing salmon-pink spore ooze are diagnostic for anthracnose.',
    activeIngredients: [
      { nameUk: 'Азоксистробін / піраклостробін', nameEn: 'Azoxystrobin / pyraclostrobin', groupCode: 'FRAC 11', noteUk: 'Профілактичні обробки від зав’язування до початку дозрівання плодів', noteEn: 'Preventive sprays from fruit set through early ripening' },
      { nameUk: 'Дифеноконазол / тебуконазол', nameEn: 'Difenoconazole / tebuconazole', groupCode: 'FRAC 3', noteUk: 'Системний захист листя й плодів у сумішах або ротації', noteEn: 'Systemic foliar and fruit protection in mixtures or rotation' },
      { nameUk: 'Флудиоксоніл + ципродиніл', nameEn: 'Fludioxonil + cyprodinil', groupCode: 'FRAC 12 + 9', noteUk: 'Захист плодів на фінальному етапі для високої товарності', noteEn: 'Late-season fruit protection for market quality' },
      { nameUk: 'Сполуки міді / манкоцеб / хлороталоніл', nameEn: 'Copper / mancozeb / chlorothalonil', groupCode: 'FRAC M01/M03/M05', noteUk: 'Контактна профілактика на зелених плодах', noteEn: 'Contact protectant barrier on developing fruits' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'anthracnose',
  },

  septoria: {
    id: 'septoria',
    category: 'diseases',
    nameUk: 'Септоріоз (біла плямистість)',
    nameEn: 'Septoria Leaf Spot / Late Blight of Celery',
    latinName: 'Septoria lycopersici / Septoria apiicola',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'medium',
    descriptionUk:
      'Поширена листкова хвороба томата та селери, що здатна викликати масове опадання листя в середині сезону. Збудник зимує на рослинних рештках і активно поширюється краплями дощу та при поливі дощуванням за температури +18…+25 °C.',
    descriptionEn:
      'Widespread foliar fungal disease of tomato and celery capable of causing severe mid-season defoliation. Overwinters on crop debris and splashes upward via rain or overhead watering at +18–25 °C.',
    identificationUk: [
      'Численні дрібні округлі плями (2–4 мм) зі світло-сірим або майже білим центром і темною облямівкою.',
      'У центрі світлої плями під лупою (або неозброєним оком) видно дрібні чорні крапки — пікніди гриба.',
      'Ураження починається з найнижчого листя після зав’язування перших плодів.',
      'На селері плями вкривають і листя, і черешки, різко знижуючи товарність продукції.',
    ],
    identificationEn: [
      'Numerous small circular spots (2–4 mm) with light gray/white centers and dark borders.',
      'Tiny black pinpoint fruiting bodies (pycnidia) visible inside the pale lesion centers.',
      'Starts on lower leaves right around first fruit set.',
      'On celery, lesions cover both leaflets and stalks, ruining marketability.',
    ],
    differentialTipUk:
      'Дрібні світло-сірі плями з чорними «крапками»-пікнідами в центрі легко відрізнити від більших концентричних плям альтернаріозу.',
    differentialTipEn:
      'Small pale-centered spots dotted with tiny black pycnidia easily distinguish Septoria from larger ringed Alternaria spots.',
    activeIngredients: [
      { nameUk: 'Дифеноконазол / тебуконазол', nameEn: 'Difenoconazole / tebuconazole', groupCode: 'FRAC 3', noteUk: 'Системна зупинка поширення на перших симптомах', noteEn: 'Systemic arrest at first leaf spots' },
      { nameUk: 'Азоксистробін / піраклостробін', nameEn: 'Azoxystrobin / pyraclostrobin', groupCode: 'FRAC 11', noteUk: 'Профілактичний захист нижнього та середнього ярусів', noteEn: 'Preventive protection of lower and mid canopy' },
      { nameUk: 'Флуопірам / боскалід / флуксапіроксад', nameEn: 'Fluopyram / boscalid / fluxapyroxad', groupCode: 'FRAC 7', noteUk: 'Тривалий контроль у поєднанні з триазолами або стробілуринами', noteEn: 'Long residual control combined with FRAC 3 or 11' },
      { nameUk: 'Хлороталоніл / мідь / манкоцеб', nameEn: 'Chlorothalonil / copper / mancozeb', groupCode: 'FRAC M05/M01/M03', noteUk: 'Надійне контактне перекриття після дощів', noteEn: 'Reliable contact barrier after rainfall' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'septoria',
  },

  stemphylium: {
    id: 'stemphylium',
    category: 'diseases',
    nameUk: 'Стемпфіліоз (сіра плямистість)',
    nameEn: 'Stemphylium Leaf Blight',
    latinName: 'Stemphylium vesicarium / S. solani',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Один із головних чинників передчасного засихання пера цибулі, часнику й порею, а також плямистості томата. Часто розвивається в комплексі з пероноспорозом, ушкодженнями від трипсів чи гербіцидним стресом у теплу вологу погоду.',
    descriptionEn:
      'Major cause of premature leaf dieback in onion, garlic, and leek, as well as gray leaf spot in tomato. Frequently follows downy mildew, thrips feeding, or herbicide injury in warm humid weather.',
    identificationUk: [
      'На пері цибулі — дрібні світло-жовті або коричневі видовжені плями, що швидко переходять у бурий некроз верхівок.',
      'У вологу погоду центр плям набуває темно-оливкового або майже чорного оксамитового нальоту.',
      'Старші листки масово відмирають із кінчиків до основи, цибулина не набирає калібр.',
      'На томаті — дрібні сіро-бурі плями, що розтріскуються у центрі, не уражуючи плоди.',
    ],
    identificationEn: [
      'Small light yellow to tan elongated spots on onion leaves rapidly turning into tip dieback.',
      'Dark olive-brown to black velvety sporulation develops in lesion centers during wet spells.',
      'Older leaves die back from tips downward, limiting bulb sizing.',
      'On tomato, small gray-brown spots crack in the center without affecting fruits.',
    ],
    differentialTipUk:
      'Стемпфіліоз часто «сідає» на пошкодження від трипсів і пероноспорозу — тому для успішного контролю важливо поєднувати фунгіциди з контролем трипса.',
    differentialTipEn:
      'Stemphylium readily enters thrips wounds and downy mildew lesions — pair fungicide programs with strict thrips control.',
    activeIngredients: [
      { nameUk: 'Флуопірам + тебуконазол / протіоконазол', nameEn: 'Fluopyram + tebuconazole / prothioconazole', groupCode: 'FRAC 7 + 3', noteUk: 'Найвища доведена ефективність проти стемпфіліозу цибулі', noteEn: 'Top proven efficacy against onion Stemphylium' },
      { nameUk: 'Дифеноконазол + азоксистробін', nameEn: 'Difenoconazole + azoxystrobin', groupCode: 'FRAC 3 + 11', noteUk: 'Широкий спектр контролю плямистостей пера', noteEn: 'Broad-spectrum leaf-blight protection' },
      { nameUk: 'Боскалід + піраклостробін', nameEn: 'Boscalid + pyraclostrobin', groupCode: 'FRAC 7 + 11', noteUk: 'Ефективна ротація у період формування цибулини', noteEn: 'Strong rotation partner during bulbing' },
      { nameUk: 'Флудиоксоніл + ципродиніл', nameEn: 'Fludioxonil + cyprodinil', groupCode: 'FRAC 12 + 9', noteUk: 'Додатковий контроль у завершальних обробках цибулевих', noteEn: 'Additional control in late-season allium sprays' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'stemphylium',
  },

  cercospora: {
    id: 'cercospora',
    category: 'diseases',
    nameUk: 'Церкоспороз',
    nameEn: 'Cercospora Leaf Spot',
    latinName: 'Cercospora beticola / Cercospora carotae',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Головна листкова хвороба столового буряка, а також важлива плямистість моркви, перцю й селери. Спричиняє масове відмирання гички, внаслідок чого рослина витрачає цукри на відростання нового листя, різко втрачаючи урожайність та лежкість.',
    descriptionEn:
      'Primary foliar disease of table beets and significant leaf blight of carrot, pepper, and celery. Causes rapid foliage death, forcing new leaf regrowth at the expense of root size, sugar content, and storability.',
    identificationUk: [
      'На листках буряка — численні дрібні округлі плями (2–5 мм) зі світло-сірим центром і характерною яскравою червоно-бурою або пурпуровою облямівкою.',
      'При сильному ураженні плями зливаються, листя скручується і засихає, починаючи з зовнішніх листків розетки.',
      'На моркві — сіро-бурі плями по краях листків і видовжені світлі виразки на черешках.',
      'На перці — «жаб’яче око» (світло-сірий центр із темним кільцем).',
    ],
    identificationEn: [
      'Numerous small circular spots (2–5 mm) on beet leaves with ash-gray centers and vivid reddish-purple margins.',
      'Spots coalesce, causing outer rosette leaves to curl and die back.',
      'On carrots, tan-brown lesions along leaf edges and elongated spots on petioles.',
      'On pepper, classic "frog-eye" spots with pale gray centers and dark rings.',
    ],
    differentialTipUk:
      'Яскрава червоно-пурпурова облямівка навколо дрібного попелястого центру — візитівка церкоспорозу буряка.',
    differentialTipEn:
      'Vivid reddish-purple borders around tiny ash-gray centers are the signature of beet Cercospora.',
    activeIngredients: [
      { nameUk: 'Дифеноконазол / тебуконазол / епоксиконазол / флутріафол', nameEn: 'Difenoconazole / tebuconazole / flutriafol', groupCode: 'FRAC 3', noteUk: 'Базові системні д.р. проти церкоспорозу при перших ознаках', noteEn: 'Core systemic triazoles at initial symptom threshold' },
      { nameUk: 'Азоксистробін / піраклостробін / трифлоксистробін', nameEn: 'Azoxystrobin / pyraclostrobin / trifloxystrobin', groupCode: 'FRAC 11', noteUk: 'Обов’язково поєднувати або чергувати з FRAC 3/M01 через ризик резистентності', noteEn: 'Always partner or rotate with FRAC 3/M01 due to resistance risk' },
      { nameUk: 'Флуопірам / флуксапіроксад', nameEn: 'Fluopyram / fluxapyroxad', groupCode: 'FRAC 7', noteUk: 'Тривалий захист гички в період інтенсивного наростання коренеплоду', noteEn: 'Extended canopy protection during root bulking' },
      { nameUk: 'Гідроксид міді / хлорокис міді', nameEn: 'Copper hydroxide / oxychloride', groupCode: 'FRAC M01', noteUk: 'Антирезистентний контактний партнер у бакову суміш', noteEn: 'Resistance-management contact tank-mix partner' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'septoria',
  },

  cladosporium: {
    id: 'cladosporium',
    category: 'diseases',
    nameUk: 'Кладоспоріоз (бура плямистість)',
    nameEn: 'Leaf Mold (Cladosporium)',
    latinName: 'Passalora fulva (Cladosporium fulvum)',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'medium',
    descriptionUk:
      'Характерна хвороба томата, особливо в теплицях, плівкових тунелях та загущених посівах із високою вологістю повітря (> 85%) і слабким провітрюванням. Швидко призводить до висихання листя та втрати продуктивності кущів.',
    descriptionEn:
      'Characteristic disease of tomato in greenhouses, high tunnels, and dense plantings with high humidity (>85% RH) and poor ventilation, causing rapid leaf yellowing and loss of vigor.',
    identificationUk: [
      'На верхньому боці нижніх листків з’являються розпливчасті світло-зелені, згодом яскраво-жовті плями.',
      'На нижньому боці точно під плямами формується щільний оксамитовий наліт спочатку сірого, потім оливково-бурого кольору.',
      'Уражене листя скручується і засихає, але не опадає одразу.',
      'Плоди уражуються рідко, але через втрату листя дрібнішають.',
    ],
    identificationEn: [
      'Diffuse pale green to bright yellow patches appear on the upper surface of lower leaves.',
      'Velvety gray-to-olive-brown mold develops directly underneath on the lower leaf surface.',
      'Affected leaves curl and dry up while remaining attached.',
      'Fruit infection is rare, but defoliation reduces fruit size.',
    ],
    differentialTipUk:
      'Оливково-бурий оксамитовий наліт знизу листка під жовтою плямою зверху (без пошкодження стебел) — характерна ознака кладоспоріозу.',
    differentialTipEn:
      'Olive-brown velvety growth strictly on leaf undersides beneath yellow upper blotches distinguishes leaf mold.',
    activeIngredients: [
      { nameUk: 'Дифеноконазол + азоксистробін', nameEn: 'Difenoconazole + azoxystrobin', groupCode: 'FRAC 3 + 11', noteUk: 'Надійний контроль на ранніх етапах ураження', noteEn: 'Strong control at early symptom onset' },
      { nameUk: 'Боскалід + піраклостробін / флуопірам', nameEn: 'Boscalid + pyraclostrobin / fluopyram', groupCode: 'FRAC 7 + 11', noteUk: 'Висока ефективність у захищеному ґрунті', noteEn: 'High efficacy in protected cultivation' },
      { nameUk: 'Ципродиніл + флудиоксоніл', nameEn: 'Cyprodinil + fludioxonil', groupCode: 'FRAC 9 + 12', noteUk: 'Добрий ротаційний варіант при високій вологості', noteEn: 'Good rotation partner in humid conditions' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'cladosporium',
  },

  clubroot: {
    id: 'clubroot',
    category: 'diseases',
    nameUk: 'Кіла хрестоцвітих',
    nameEn: 'Clubroot of Brassicas',
    latinName: 'Plasmodiophora brassicae',
    subTypeUk: 'Ґрунтовий патоген',
    subTypeEn: 'Soilborne protist',
    riskLevel: 'high',
    descriptionUk:
      'Карантинно небезпечна для господарства хвороба капусти, дайкону, редьки й інших хрестоцвітих. Спори зберігаються в ґрунті до 10–15 років. Масово розвивається на кислих (pH < 6,5), перезволожених ґрунтах, викликаючи потворні нарости на коренях і зупинку росту рослин.',
    descriptionEn:
      'Persistent soilborne disease of cabbage, daikon, and other brassicas surviving 10–15 years in soil. Thrives in acidic (pH < 6.5), waterlogged soils, forming distorted root galls that choke water and nutrient uptake.',
    identificationUk: [
      'Рослини відстають у рості, листя набуває синювато-жовтого відтінку і в’яне в сонячні години.',
      'На коренях утворюються характерні веретеноподібні або бульбоподібні здуття й нарости («кіла»).',
      'На відміну від галової нематоди, нарости великі, деформують увесь корінь і згодом загнивають із неприємним запахом.',
      'Качани не зав’язуються або залишаються дрібними й рихлими.',
    ],
    identificationEn: [
      'Stunted plants with bluish-yellow foliage wilting during warm midday sun.',
      'Swollen, club-like or spindle-shaped galls distorting main and lateral roots.',
      'Galls are larger and smoother than nematode knots, later rotting with foul odor.',
      'Cabbage heads fail to form or remain small and loose.',
    ],
    differentialTipUk:
      'Основа контролю — вапнування ґрунту до pH 7,0–7,3, сівозміна не менше 5–6 років, стійкі гібриди та профілактичне замочування/пролив розсади.',
    differentialTipEn:
      'Management relies on liming soil to pH 7.0–7.3, 5–6 year rotations, resistant hybrids, and transplant root dips.',
    activeIngredients: [
      { nameUk: 'Флуазинам', nameEn: 'Fluazinam', groupCode: 'FRAC 29', noteUk: 'Ґрунтове внесення або пролив розсади перед висадкою — найефективніша хімічна д.р. проти кіли', noteEn: 'Soil incorporation or transplant drench — leading chemical active against clubroot' },
      { nameUk: 'Ціазофамід', nameEn: 'Cyazofamid', groupCode: 'FRAC 21', noteUk: 'Профілактичне внесення в рядок / при поливі розсади для стримування зараження', noteEn: 'Preventive drench/in-furrow suppression of root infection' },
      { nameUk: 'Кальційвмісні меліоранти (вапнування / ціанамід кальцію)', nameEn: 'Agricultural lime / calcium cyanamide', groupCode: 'Агротехніка', noteUk: 'Підвищення pH ґрунту вище 7,0 різко пригнічує проростання спор збудника', noteEn: 'Raising soil pH above 7.0 strongly suppresses spore germination' },
    ],
    fungicideControlKey: 'rootRots',
  },

  rust: {
    id: 'rust',
    category: 'diseases',
    nameUk: 'Іржа (цибулевих / кукурудзи)',
    nameEn: 'Rust (Allium / Corn Rust)',
    latinName: 'Puccinia allii / Puccinia sorghi',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'medium',
    descriptionUk:
      'Поширена хвороба часнику, цибулі-порею, цибулі та цукрової кукурудзи. Розвивається при помірній температурі (+15…+22 °C) та рясних росах. Уражене листя передчасно жовтіє й засихає, зменшуючи масу головок часнику, товарність порею та налив качанів кукурудзи.',
    descriptionEn:
      'Fungal disease of garlic, leek, onion, and sweet corn favored by moderate temperatures (+15–22 °C) and heavy dew. Prematurely dries foliage, cutting garlic bulb weight, leek marketability, and corn ear fill.',
    identificationUk: [
      'Дрібні опуклі подушечки (пустули) яскраво-оранжевого або іржаво-коричневого кольору на обох боках листка.',
      'При дотику на пальцях залишається іржавий порошок спор.',
      'Пізніше пустули темнішають (стають чорно-бурими), а тканина навколо них жовтіє.',
      'На пореї навіть поодинокі пустули на верхніх листках різко знижують товарний вигляд.',
    ],
    identificationEn: [
      'Small raised bright orange or rusty-brown pustules scattered across leaf surfaces.',
      'Rubbing pustules leaves rusty orange spore dust on fingers.',
      'Pustules darken to brown-black late in season as surrounding tissue yellows.',
      'On leeks, even light speckling severely downgrades visual market grade.',
    ],
    differentialTipUk:
      'Опуклі яскраво-оранжеві пустули, що «мажуть» пальці іржавим пилом, неможливо сплутати з іншими плямистостями.',
    differentialTipEn:
      'Raised bright orange pustules that smudge fingers with rust-colored dust are unmistakable.',
    activeIngredients: [
      { nameUk: 'Тебуконазол / дифеноконазол / пропіконазол', nameEn: 'Tebuconazole / difenoconazole / propiconazole', groupCode: 'FRAC 3', noteUk: 'Швидка системна зупинка розвитку іржі при перших пустулах', noteEn: 'Fast systemic stop of rust at first pustules' },
      { nameUk: 'Азоксистробін / піраклостробін', nameEn: 'Azoxystrobin / pyraclostrobin', groupCode: 'FRAC 11', noteUk: 'Тривалий профілактичний захист молодого листя', noteEn: 'Extended preventive protection of emerging leaves' },
      { nameUk: 'Флуопірам / боскалід / флуксапіроксад', nameEn: 'Fluopyram / boscalid / fluxapyroxad', groupCode: 'FRAC 7', noteUk: 'Ефективні в комбінованих препаратах для подовження захисту', noteEn: 'Effective in premixes for extended residual control' },
    ],
    fungicideControlKey: 'rots',
  },

  rhizoctoniaPotato: {
    id: 'rhizoctoniaPotato',
    category: 'diseases',
    nameUk: 'Ризоктоніоз (чорна парша) та срібляста парша',
    nameEn: 'Rhizoctonia (Black Scurf) & Silver Scurf',
    latinName: 'Rhizoctonia solani / Helminthosporium solani',
    subTypeUk: 'Ґрунтово-бульбова хвороба',
    subTypeEn: 'Soil & tuber disease',
    riskLevel: 'high',
    descriptionUk:
      'Одна з найпоширеніших хвороб картоплі, що вражає паростки, столони, основи стебел і бульби. Особливо шкодить при холодній і вологій весні: викликає зрідження сходів, утворення «білої ніжки» на стеблах і чорних склероціїв («земля, яка не змивається») на бульбах.',
    descriptionEn:
      'Major potato disease attacking sprouts, stolons, stem bases, and tubers. Worst in cool, wet springs, causing poor emergence, white collar mold on lower stems, and black scurf sclerotia ("dirt that won’t wash off") on tubers.',
    identificationUk: [
      'На бульбах — чорно-бурі горбисті кірочки (склероції), які не змиваються водою, але зшкрібаються нігтем.',
      'На молодих паростках і столонах — вдавлені бурі виразки, через які частина сходів не з’являється.',
      'У вологу погоду біля основи стебла з’являється білувато-сірий повстяний наліт («біла ніжка»).',
      'Верхнє листя скручується «човником», у пазухах листків можуть утворюватися повітряні бульбочки.',
    ],
    identificationEn: [
      'Hard black-brown crusts (sclerotia) on tuber skin that do not wash off with water.',
      'Sunken reddish-brown cankers on emerging sprouts and stolons causing uneven stands.',
      'Whitish-gray felt-like collar ("white leg") at stem base in damp weather.',
      'Upward leaf rolling and occasional aerial green tubers in stem axils.',
    ],
    differentialTipUk:
      'Спробуйте змити чорні цятки на бульбі водою: земля змиється, а склероції ризоктоніозу залишаться, проте легко зішкребуться нігтем без пошкодження м’якоті.',
    differentialTipEn:
      'Rinse tubers: soil washes away, whereas Rhizoctonia sclerotia remain yet scrape off cleanly with a fingernail.',
    activeIngredients: [
      { nameUk: 'Пенфлуфен / флуксапіроксад / седаксан', nameEn: 'Penflufen / fluxapyroxad / sedaxane', groupCode: 'FRAC 7', noteUk: 'Протруювання бульб перед посадкою — основний і найнадійніший метод', noteEn: 'Pre-plant tuber treatment — primary and most reliable control' },
      { nameUk: 'Азоксистробін', nameEn: 'Azoxystrobin', groupCode: 'FRAC 11', noteUk: 'Внесення у борозну під час садіння проти ґрунтової інфекції', noteEn: 'In-furrow spray at planting against soilborne inoculum' },
      { nameUk: 'Флудиоксоніл / пенцикурон', nameEn: 'Fludioxonil / pencycuron', groupCode: 'FRAC 12 / 20', noteUk: 'Високоселективний захист бульб від чорної та сріблястої парші', noteEn: 'Selective tuber protection against black and silver scurf' },
    ],
    fungicideControlKey: 'rootRots',
  },

  cornSmutBlight: {
    id: 'cornSmutBlight',
    category: 'diseases',
    nameUk: 'Гельмінтоспоріоз та пухирчаста сажка',
    nameEn: 'Northern Corn Leaf Blight & Common Smut',
    latinName: 'Exserohilum turcicum / Ustilago maydis',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Головні грибкові загрози цукрової кукурудзи. Гельмінтоспоріоз швидко висушує листковий апарат у період викидання волоті й наливу качана, а пухирчаста сажка утворює здуття на качанах і стеблах (особливо після механічних ушкоджень, граду або пошкоджень шведською мухою чи совками).',
    descriptionEn:
      'Primary fungal threats to sweet corn. Leaf blight rapidly desiccates foliage during tasseling and ear fill, while common smut forms galls on ears and stalks, especially after hail, mechanical injury, or insect feeding.',
    identificationUk: [
      'Гельмінтоспоріоз: великі видовжені «сигароподібні» сіро-зелені, згодом бурі плями довжиною 5–15 см вздовж жилок.',
      'Пухирчаста сажка: сірувато-білі м’ясисті пухирі-нарости на качанах, стеблах або волоті, які згодом розриваються з чорною порошистою масою спор.',
      'Масове підсихання листків починається знизу й піднімається до качана, знижуючи цукристість зерна.',
    ],
    identificationEn: [
      'Leaf blight: long cigar-shaped gray-green to tan lesions (5–15 cm) running parallel to leaf veins.',
      'Common smut: silvery-white fleshy galls on ears, stalks, or tassels that rupture into black spore powder.',
      'Premature foliage blighting reduces ear fill and sweetness.',
    ],
    differentialTipUk:
      'Сигароподібні плями гельмінтоспоріозу контролюють фунгіцидами до викидання волоті; для профілактики сажки критично контролювати шкідників і уникати надлишку азоту.',
    differentialTipEn:
      'Control leaf blight with fungicides before tasseling; smut prevention relies on insect control, resistant hybrids, and avoiding excess nitrogen.',
    activeIngredients: [
      { nameUk: 'Азоксистробін + пропіконазол / ципроконазол', nameEn: 'Azoxystrobin + propiconazole / cyproconazole', groupCode: 'FRAC 11 + 3', noteUk: 'Найкращий захист у фазі 8–10 листків — перед викиданням волоті', noteEn: 'Optimal application at V8–VT (pre-tasseling)' },
      { nameUk: 'Піраклостробін + флуксапіроксад / епоксиконазол', nameEn: 'Pyraclostrobin + fluxapyroxad / epoxiconazole', groupCode: 'FRAC 11 + 7/3', noteUk: 'Тривалий захист листкової поверхні під час наливу качана', noteEn: 'Long-lasting canopy protection during ear fill' },
      { nameUk: 'Тебуконазол / протіоконазол (протруювання насіння та обприскування)', nameEn: 'Tebuconazole / prothioconazole', groupCode: 'FRAC 3', noteUk: 'Системна дія проти плямистостей і часткове стримування сажкових хвороб', noteEn: 'Systemic leaf blight control and seed-stage smut suppression' },
    ],
    fungicideControlKey: 'rots',
  },

  phoma: {
    id: 'phoma',
    category: 'diseases',
    nameUk: 'Фомоз (суха гниль)',
    nameEn: 'Phoma Rot / Blackleg',
    latinName: 'Phoma lingam / Phoma betae / Phoma apiicola',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'medium',
    descriptionUk:
      'Грибкова хвороба капусти, буряка, моркви й селери. Уражує листя, кореневу шийку та коренеплоди. Особливо небезпечна під час зимового зберігання, коли в м’якоті коренеплодів утворюються сухі буро-чорні порожнини.',
    descriptionEn:
      'Fungal disease of brassicas, beet, carrot, and celery attacking leaves, crowns, and roots. Especially damaging during winter storage, forming dry dark-brown cavities inside stored roots.',
    identificationUk: [
      'На листках — округлі світло-бурі плями з концентричними кільцями та дрібними чорними крапками (пікнідами).',
      'На капусті — сухе буро-сіре загнивання основи стебла та кореневої шийки (суха гниль).',
      'На коренеплодах буряка й моркви — вдавлені темні плями, під якими м’якоть суха, чорно-бура, трухлява.',
    ],
    identificationEn: [
      'Circular tan leaf spots with faint rings and tiny black pycnidia.',
      'Dry brownish-gray girdling canker at cabbage stem base (blackleg).',
      'Sunken dark lesions on stored beet/carrot roots with dry, dark-brown internal rot.',
    ],
    differentialTipUk:
      'На буряку дефіцит бору різко провокує розвиток фомозу («гниль сердечка») — поєднуйте фунгіцидний захист із позакореневим внесенням бору.',
    differentialTipEn:
      'In beets, boron deficiency strongly triggers Phoma heart rot — combine fungicide sprays with foliar boron.',
    activeIngredients: [
      { nameUk: 'Дифеноконазол / тебуконазол', nameEn: 'Difenoconazole / tebuconazole', groupCode: 'FRAC 3', noteUk: 'Профілактичні обробки у вегетації та перед збиранням', noteEn: 'Preventive in-season and pre-harvest sprays' },
      { nameUk: 'Азоксистробін / боскалід + піраклостробін', nameEn: 'Azoxystrobin / boscalid + pyraclostrobin', groupCode: 'FRAC 11 / 7 + 11', noteUk: 'Покращують лежкість коренеплодів і качанів у сховищі', noteEn: 'Improves storage longevity of roots and heads' },
      { nameUk: 'Флудиоксоніл (протруювання насіння / обприскування)', nameEn: 'Fludioxonil', groupCode: 'FRAC 12', noteUk: 'Ефективний контроль насіннєвої та передзбиральної інфекції', noteEn: 'Controls seedborne and pre-harvest infection' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'phoma',
  },

  pythiumDampingOff: {
    id: 'pythiumDampingOff',
    category: 'diseases',
    habitatZone: 'soil',
    nameUk: 'Чорна ніжка та пітіозні кореневі гнилі',
    nameEn: 'Damping-Off & Pythium Root Rot',
    latinName: 'Pythium spp. / Olpidium brassicae / Rhizoctonia solani',
    subTypeUk: 'Ґрунтові ооміцети та гриби',
    subTypeEn: 'Soil-borne oomycetes & fungi',
    riskLevel: 'high',
    descriptionUk:
      'Комплекс ґрунтових інфекцій, що уражує проростки, розсаду в касетах і молоді рослини одразу після висадки в поле. Спалахує при перезволоженні субстрату, прохолодному ґрунті (+10…+18 °C), загущених посівах та ущільненні кореневої зони.',
    descriptionEn:
      'Complex of soil-borne pathogens attacking emerging seedlings and young transplants. Intensifies in waterlogged substrates, cool soils (+10–18 °C), overly dense stands, and compacted root zones.',
    identificationUk: [
      'Потемніння, водянисте розм’якшення й перетяжка стебла біля самої поверхні ґрунту («чорна ніжка»).',
      'Полягання та швидке засихання сходів і розсади вогнищами на понижених або перезволожених ділянках.',
      'Буре загнивання тонких всмоктуючих корінців, кора кореня легко знімається («злазить панчохою»).',
      'Затримка приживлення розсади, фіолетовий або хлоротичний відтінок нижніх листків.',
    ],
    identificationEn: [
      'Water-soaked darkening and constriction of the stem base right at the soil line.',
      'Collapse and rapid death of seedlings in patches across wet or low-lying spots.',
      'Brown rotting of feeder roots whose outer cortex sloughs off easily.',
      'Poor transplant establishment with stunted growth and chlorotic or purplish lower leaves.',
    ],
    differentialTipUk:
      'На відміну від фузаріозу, ураження локалізується зовні на корінні й кореневій шийці з водянистою перетяжкою без потемніння судин у верхній частині стебла.',
    differentialTipEn:
      'Unlike Fusarium wilt, damage centers externally on root tips and the stem collar with water-soaked constriction rather than internal vascular browning high up the stem.',
    activeIngredients: [
      { nameUk: 'Пропамокарб гідрохлорид + фосетил-Al', nameEn: 'Propamocarb HCl + fosetyl-Al', groupCode: 'FRAC U / P07', noteUk: 'Еталонний пролив розсади та фертигація проти пітіозу й фітофторозу коренів', noteEn: 'Reference seedling drench and fertigation against Pythium and Phytophthora root rot' },
      { nameUk: 'Металаксил-М (мефеноксам)', nameEn: 'Metalaxyl-M (mefenoxam)', groupCode: 'FRAC 4', noteUk: 'Системний захист кореневої зони від ооміцетів через крапельний полив', noteEn: 'Systemic root-zone oomycete protection via drip irrigation' },
      { nameUk: 'Азоксистробін / флудиоксоніл', nameEn: 'Azoxystrobin / fludioxonil', groupCode: 'FRAC 11 / 12', noteUk: 'Контроль супутнього ризоктоніозу при внесенні в рядок або проливі', noteEn: 'Controls accompanying Rhizoctonia via in-furrow or drench application' },
      { nameUk: 'Trichoderma harzianum / Bacillus subtilis', nameEn: 'Trichoderma harzianum / Bacillus subtilis', groupCode: 'FRAC BM02', noteUk: 'Біологічна колонізація ризосфери в касетах та при висадці', noteEn: 'Biological rhizosphere colonization in trays and at transplanting' },
    ],
    fungicideControlKey: 'rootRots',
  },

  verticilliumWilt: {
    id: 'verticilliumWilt',
    category: 'diseases',
    habitatZone: 'soil',
    nameUk: 'Вертицильозне в’янення',
    nameEn: 'Verticillium Wilt',
    latinName: 'Verticillium dahliae / Verticillium albo-atrum',
    subTypeUk: 'Ґрунтова судинна хвороба',
    subTypeEn: 'Soil-borne vascular disease',
    riskLevel: 'high',
    descriptionUk:
      'Небезпечне ґрунтове судинне захворювання пасльонових (особливо баклажана, томата, перцю, картоплі) та гарбузових. Збудник утворює мікросклероції, які зберігаються в ґрунті до 10 років. Проникає крізь кореневі волоски й закупорює провідні судини, особливо інтенсивно в помірно прохолодну погоду (+18…+24 °C).',
    descriptionEn:
      'Destructive soil-borne vascular wilt of eggplant, tomato, pepper, potato, and cucurbits. Microsclerotia persist in soil up to 10 years, entering via root tips and plugging xylem vessels especially at moderate temperatures (+18–24 °C).',
    identificationUk: [
      'V-подібне пожовтіння і некроз країв нижніх листків, які поступово скручуються та засихають.',
      'Денне підв’ядання рослини у спеку з частковим відновленням тургору вночі на початкових стадіях.',
      'На поздовжньому зрізі нижньої частини стебла судини мають світло-коричневе або буре забарвлення.',
      'Відставання у рості, дрібні плоди, передчасне відмирання куща під час наливу врожаю.',
    ],
    identificationEn: [
      'V-shaped yellowing and marginal necrosis on lower leaves that curl and dry upward.',
      'Daytime wilting under heat with partial overnight turgor recovery in early stages.',
      'Light brown to tan vascular discoloration visible in longitudinal slices near the stem base.',
      'Stunted canopy, undersized fruits, and premature plant decline during fruit bulking.',
    ],
    differentialTipUk:
      'На відміну від фузаріозу, вертицильоз активніший у прохолодніші періоди (+20…+24 °C), найчастіше дає симетричні V-подібні хлорози з краю листка і вражає баклажан сильніше за інші пасльонові.',
    differentialTipEn:
      'Unlike Fusarium wilt, Verticillium favors cooler soils (+20–24 °C), typically produces V-shaped marginal chlorosis, and is especially severe on eggplant.',
    activeIngredients: [
      { nameUk: 'Тиофанат-метил (пролив / фертигація)', nameEn: 'Thiophanate-methyl (drench / fertigation)', groupCode: 'FRAC 1', noteUk: 'Профілактичне внесення у кореневу зону після висадки та на старті цвітіння', noteEn: 'Preventive root-zone drench after transplanting and at early bloom' },
      { nameUk: 'Флутриафол / азоксистробін (фертигація)', nameEn: 'Flutriafol / azoxystrobin (fertigation)', groupCode: 'FRAC 3 / 11', noteUk: 'Стримування розвитку інфекції в прикореневій зоні на ранніх фазах', noteEn: 'Suppresses early root-zone colonization via fertigation' },
      { nameUk: 'Trichoderma spp. / мікоризні біопрепарати', nameEn: 'Trichoderma spp. / bio-antagonists', groupCode: 'FRAC BM02', noteUk: 'Заселення ризосфери в сівозміні з мінімум 4-річним поверненням пасльонових', noteEn: 'Rhizosphere biocontrol combined with 4+ year rotation and resistant rootstocks' },
    ],
    fungicideControlKey: 'rootRots',
  },

  phomopsisEggplant: {
    id: 'phomopsisEggplant',
    category: 'diseases',
    habitatZone: 'both',
    nameUk: 'Фомопсис (суха гниль плодів та плямистість баклажана)',
    nameEn: 'Phomopsis Blight & Fruit Rot of Eggplant',
    latinName: 'Phomopsis vexans (Diaporthe vexans)',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Одна з найпоширеніших і найспецифічніших хвороб баклажана в Україні та світі. Уражує рослину на всіх етапах вегетації — від чорної ніжки на розсаді й раку стебла до плямистості листя та масової гнилі плодів. Спалахує за теплої вологої погоди (+25…+32 °C) після дощів або дощування; зберігається на насінні та рослинних рештках до 2–3 років.',
    descriptionEn:
      'One of the most destructive and specific diseases of eggplant worldwide. Attacks all plant stages from seedling damping-off and stem cankers to leaf spots and severe fruit rot under warm, humid weather (+25–32 °C). Survives on seed and crop debris for 2–3 years.',
    identificationUk: [
      'На розсаді й молодих рослинах — темно-бура суха перетяжка біля основи стебла, що призводить до полягання або ламкості куща.',
      'На нижніх листках — округлі світло-сірі або коричневі плями з чіткою темною облямівкою та дрібними чорними крапками (пікнідами) всередині.',
      'На плодах — світло-бурі вдавлені округлі м’які плями, які швидко збільшуються і вкриваються концентричними колами чорних пікнід.',
      'Уражені плоди муміфікуються на кущі або перетворюються на буро-чорну губчасту гниль під час дозрівання та транспортування.',
    ],
    identificationEn: [
      'Dark brown dry girdling cankers at the stem base of seedlings and transplants causing collapse.',
      'Circular gray-to-tan spots with dark borders and pinpoint black pycnidia on lower leaves.',
      'Sunken pale brown soft spots on fruits that expand rapidly with concentric zones of black pycnidia.',
      'Infected fruits mummify on the plant or turn into brown-black spongy rot during ripening and transit.',
    ],
    differentialTipUk:
      'На відміну від антракнозу, у центрі вдавленої плями фомопсису на плоді баклажана формуються численні чорні крапки-пікніди (без рожевого слизу спор).',
    differentialTipEn:
      'Unlike anthracnose, sunken Phomopsis fruit lesions develop dense rings of black pinpoint pycnidia without salmon-pink spore ooze.',
    activeIngredients: [
      { nameUk: 'Азоксистробін + дифеноконазол', nameEn: 'Azoxystrobin + difenoconazole', groupCode: 'FRAC 11 + 3', noteUk: 'Базовий системно-трансламінарний захист листя й плодів від цвітіння до наливу', noteEn: 'Core systemic/translaminar foliar and fruit protection from bloom through bulking' },
      { nameUk: 'Дифеноконазол / тебуконазол + трифлоксистробін', nameEn: 'Difenoconazole / tebuconazole + trifloxystrobin', groupCode: 'FRAC 3 + 11', noteUk: 'Висока лікувально-профілактична ефективність при перших плямах на нижньому ярусі', noteEn: 'Strong curative and preventive control at first lower-leaf spots' },
      { nameUk: 'Боскалід + піраклостробін', nameEn: 'Boscalid + pyraclostrobin', groupCode: 'FRAC 7 + 11', noteUk: 'Тривалий захист зав’язі й плодів у теплу вологу погоду', noteEn: 'Long residual fruit protection during warm rainy spells' },
      { nameUk: 'Манкоцеб / хлорокис міді / гідроксид міді', nameEn: 'Mancozeb / copper oxychloride / copper hydroxide', groupCode: 'FRAC M03 / M01', noteUk: 'Контактна профілактика на розсаді та в антирезистентному чергуванні', noteEn: 'Contact protectant in seedling stage and resistance rotation' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'phoma',
  },

  stolburPhytoplasma: {
    id: 'stolburPhytoplasma',
    category: 'diseases',
    habitatZone: 'foliar',
    nameUk: 'Стовбур баклажана (фітоплазмоз)',
    nameEn: 'Eggplant Stolbur (Phytoplasma Little Leaf)',
    latinName: 'Candidatus Phytoplasma solani (Stolbur phytoplasma)',
    subTypeUk: 'Фітоплазмова хвороба',
    subTypeEn: 'Phytoplasma disease',
    riskLevel: 'high',
    descriptionUk:
      'Надзвичайно поширене в південних і центральних регіонах України захворювання баклажана, яке переноситься цикадками (насамперед Hyalesthes obsoletus). Збудник зимує в кореневищах багаторічних бур’янів — особливо берізки польової та осоту. У спекотні посушливі роки може уражувати 30–70 % насаджень, роблячи плоди твердими, дерев’янистими та непридатними до споживання.',
    descriptionEn:
      'Widespread phytoplasma disease of eggplant across southern and central Ukraine, vectored by planthoppers and leafhoppers (mainly Hyalesthes obsoletus) from perennial weed hosts like field bindweed. Can devastate 30–70% of stands in hot dry summers, producing hard, woody, unmarketable fruits.',
    identificationUk: [
      'Верхнє листя дрібнішає, деформується, скручується «човником» і набуває характерного фіолетово-червонуватого (антоціанового) забарвлення по краях.',
      'Квітки стають потворними: чашолистки сильно розростаються і зеленіють («великий бутон»), пелюстки бліднуть або зеленіють, квітки часто стерильні.',
      'Стебло та плодоніжки дерев’яніють, кущ набуває щільного «мітлуватого» вигляду через масове відростання дрібних пагонів.',
      'Плоди дрібні, деформовані, викривлені, всередині тверді, волокнисті, сухі й гіркі на смак.',
    ],
    identificationEn: [
      'Upper leaves become small, curled, and take on a purple-reddish anthocyanin tint along margins.',
      'Blossoms deform with hypertrophied green leaf-like sepals ("big bud") and pale/greenish sterile petals.',
      'Stems become stiff and woody with witches’-broom proliferation of tiny axillary shoots.',
      'Fruits stay small, crooked, hard, dry, fibrous inside, and bitter.',
    ],
    differentialTipUk:
      'Прямих хімічних препаратів для лікування фітоплазми не існує — головна стратегія полягає у ранньому захисті від цикадок (червень–липень) та знищенні берізки польової по краях поля.',
    differentialTipEn:
      'No fungicide cures phytoplasmas directly — control hinges on early-summer leafhopper/planthopper vector control and eradicating field bindweed around field borders.',
    activeIngredients: [
      { nameUk: 'Ацетаміприд / тіаметоксам / імідаклоприд (контроль цикадок)', nameEn: 'Acetamiprid / thiamethoxam / imidacloprid (vector control)', groupCode: 'IRAC 4A', noteUk: 'Системні інсектициди проти цикадок-переносників у період їх масового льоту (червень–липень)', noteEn: 'Systemic insecticides targeting planthopper/leafhopper vectors during peak migration' },
      { nameUk: 'Лямбда-цигалотрин / дельтаметрин (крайові та суцільні обробки)', nameEn: 'Lambda-cyhalothrin / deltamethrin', groupCode: 'IRAC 3A', noteUk: 'Швидкий нокдаун-ефект по краях поля та межах із бур’янами при появі цикадок', noteEn: 'Fast knockdown on field borders and stands during vector flights' },
      { nameUk: 'Флонікамід / спіротетрамат / флупірадифурон', nameEn: 'Flonicamid / spirotetramat / flupyradifurone', groupCode: 'IRAC 29 / 23 / 4D', noteUk: 'Ефективна ротація проти сисних переносників без спалаху павутинного кліща', noteEn: 'Selective sucking-vector rotation minimizing spider mite flare-ups' },
      { nameUk: 'Знищення резерваторів (берізка польова) + вибраковування хворих кущів', nameEn: 'Bindweed host eradication + roguing infected plants', groupCode: 'Агротехніка', noteUk: 'Ліквідація багаторічних бур’янів на узбіччях поля різко знижує запас інфекції', noteEn: 'Removing bindweed reservoirs along field margins sharply cuts infection pressure' },
    ],
    insecticideControlKey: 'aphids',
  },

  bacterialWiltEggplant: {
    id: 'bacterialWiltEggplant',
    category: 'diseases',
    habitatZone: 'soil',
    nameUk: 'Бактеріальне в’янення (бура гниль баклажана)',
    nameEn: 'Bacterial Wilt of Eggplant',
    latinName: 'Ralstonia solanacearum',
    subTypeUk: 'Ґрунтовий бактеріоз',
    subTypeEn: 'Soil-borne bacterial disease',
    riskLevel: 'high',
    descriptionUk:
      'Небезпечне ґрунтове судинне захворювання баклажана, що викликає раптове «зелене в’янення» та загибель зовні здорових рослин у спекотну вологу погоду (+28…+35 °C). Бактерія проникає через кореневі ранки (зокрема після пошкодження нематодами або культивації), швидко розмножується у ксилемі та зберігається в ґрунті кілька років.',
    descriptionEn:
      'Destructive soil-borne vascular disease of eggplant causing sudden green wilting of vigorous plants in hot humid weather (+28–35 °C). Enters via root wounds or nematode damage, clogs xylem vessels rapidly, and persists in soil for years.',
    identificationUk: [
      'Раптове в’янення спочатку верхівкових листків, а за 2–4 дні — всього куща без попереднього пожовтіння (листя залишається зеленим).',
      'На поперечному зрізі основи стебла судинне кільце бурого кольору, а при натисканні виділяється мутний білуватий бактеріальний слиз.',
      'Тест у склянці з чистою водою: через 2–5 хвилин зі зрізу зануреного стебла тягнуться тонкі молочно-білі нитки бактеріального ексудату.',
      'Спалахи часто прив’язані до понижених вологих ділянок або поширюються вздовж рядка по лінії крапельного поливу.',
    ],
    identificationEn: [
      'Sudden wilting starting at shoot tips and collapsing the whole plant within 2–4 days while leaves stay green.',
      'Cross-section of the lower stem shows brown vascular ring oozing creamy-white bacterial slime when squeezed.',
      'Water-streaming test: placing a cut stem end in clear water yields milky-white bacterial threads within 2–5 minutes.',
      'Outbreaks cluster in wet depressions or spread down rows along drip lines.',
    ],
    differentialTipUk:
      'Тест зі склянкою води миттєво відрізняє бактеріальне в’янення (молочно-білі нитки слизу у воді та зелене в’янення) від вертицильозу й фузаріозу (слизу немає, листя спершу жовтіє).',
    differentialTipEn:
      'The glass-of-water ooze test instantly separates bacterial wilt (milky threads + green wilt) from Verticillium/Fusarium wilt (no bacterial streaming, progressive yellowing).',
    activeIngredients: [
      { nameUk: 'Гідроксид міді / хлорокис міді (профілактика та санітарія)', nameEn: 'Copper hydroxide / oxychloride (preventive)', groupCode: 'FRAC M01', noteUk: 'Обмеження поверхневого поширення при механічних травмах і після дощу', noteEn: 'Reduces secondary spread after pruning wounds and rain' },
      { nameUk: 'Bacillus amyloliquefaciens / Bacillus subtilis / Pseudomonas fluorescens', nameEn: 'Bacillus amyloliquefaciens / B. subtilis / P. fluorescens', groupCode: 'FRAC BM02', noteUk: 'Заселення ризосфери розсади через крапельний полив для антагоністичного стримування', noteEn: 'Drip-applied rhizosphere bio-antagonists for preventive suppression' },
      { nameUk: 'Щеплення на стійкі підщепи + контроль нематод і дренаж', nameEn: 'Resistant rootstock grafting + nematode & drainage control', groupCode: 'Агротехніка', noteUk: 'Найнадійніший метод на інфікованих полях; уникати перезволоження й повернення пасльонових 4–5 років', noteEn: 'Most reliable defense on infested fields alongside 4–5 year rotation and nematode control' },
    ],
    fungicideControlKey: 'bacteriosis',
  },

  cercosporaEggplant: {
    id: 'cercosporaEggplant',
    category: 'diseases',
    habitatZone: 'foliar',
    nameUk: 'Церкоспороз баклажана (бура плямистість листя)',
    nameEn: 'Cercospora Leaf Spot of Eggplant',
    latinName: 'Cercospora melongenae / Cercospora solani-melongenae',
    subTypeUk: 'Грибкова хвороба',
    subTypeEn: 'Fungal disease',
    riskLevel: 'medium',
    descriptionUk:
      'Поширена листкова грибкова хвороба баклажана у другій половині вегетації за теплої вологої погоди (+24…+30 °C) з рясними росами. Спричиняє передчасне пожовтіння й опадання листя, внаслідок чого плоди дрібнішають і отримують сонячні опіки.',
    descriptionEn:
      'Common mid-to-late season foliar fungal disease of eggplant under warm humid weather (+24–30 °C) and heavy dew. Causes premature defoliation, reduced fruit size, and sunscald on exposed fruit.',
    identificationUk: [
      'На нижніх і середніх листках утворюються дрібні хлоротичні плями, які швидко стають округлими сіро-бурими (4–10 мм) із темним краєм.',
      'Старші плями мають світло-сірий центр і слабку зональність, часто з жовтим ореолом навколо.',
      'На нижньому боці листка у вологу погоду помітний тонкий оливково-сірий наліт конідіального спороношення.',
      'При масовому ураженні листки жовтіють і опадають, оголюючи кущ знизу вгору.',
    ],
    identificationEn: [
      'Small chlorotic spots on lower/mid leaves turning into circular gray-brown lesions (4–10 mm) with darker borders.',
      'Mature spots develop pale ash-gray centers, faint zoning, and surrounding yellow halos.',
      'Fine olive-gray sporulation forms on the leaf underside under humid conditions.',
      'Heavy infection triggers upward yellowing and leaf drop, exposing fruits to sunscald.',
    ],
    differentialTipUk:
      'На відміну від альтернаріозу, плями церкоспорозу баклажана мають світліший попелясто-сірий центр, менш виражені концентричні кільця та оливково-сірий наліт зі споду.',
    differentialTipEn:
      'Compared to Alternaria, eggplant Cercospora lesions have paler ash-gray centers, subtler rings, and olive-gray sporulation underneath.',
    activeIngredients: [
      { nameUk: 'Дифеноконазол / тебуконазол', nameEn: 'Difenoconazole / tebuconazole', groupCode: 'FRAC 3', noteUk: 'Системна зупинка розвитку плямистості на ранніх симптомах', noteEn: 'Systemic arrest of leaf spot at early onset' },
      { nameUk: 'Азоксистробін / піраклостробін / трифлоксистробін', nameEn: 'Azoxystrobin / pyraclostrobin / trifloxystrobin', groupCode: 'FRAC 11', noteUk: 'Профілактичне збереження здорового листкового апарату в чергуванні з FRAC 3/7', noteEn: 'Preventive canopy protection rotated with FRAC 3/7' },
      { nameUk: 'Боскалід + піраклостробін / флуопірам', nameEn: 'Boscalid + pyraclostrobin / fluopyram', groupCode: 'FRAC 7 + 11', noteUk: 'Тривалий захист листя у період масового плодоношення', noteEn: 'Extended foliar protection during peak fruiting' },
      { nameUk: 'Хлорокис міді / манкоцеб', nameEn: 'Copper oxychloride / mancozeb', groupCode: 'FRAC M01 / M03', noteUk: 'Контактна профілактика після дощів та у бакових програмах', noteEn: 'Contact protectant after rain and in resistance management' },
    ],
    fungicideControlKey: 'rots',
    rotDetailKey: 'septoria',
  },

  eggplantMosaicViruses: {
    id: 'eggplantMosaicViruses',
    category: 'diseases',
    habitatZone: 'foliar',
    nameUk: 'Вірусні мозаїки та бронзовість баклажана (ВТМ, ВОМ, TSWV)',
    nameEn: 'Eggplant Mosaic & Spotted Wilt Viruses (TMV, CMV, TSWV)',
    latinName: 'Tobacco mosaic virus (TMV) / Cucumber mosaic virus (CMV) / Tomato spotted wilt virus (TSWV)',
    subTypeUk: 'Вірусна хвороба',
    subTypeEn: 'Viral disease',
    riskLevel: 'high',
    descriptionUk:
      'Комплекс найпоширеніших вірусних інфекцій баклажана у відкритому та закритому ґрунті. ВТМ передається механічно (насіння, руки, ножі при зрізанні плодів), ВОМ переносять попелиці, а вірус бронзовості (TSWV) — трипси. Хворі рослини відстають у рості, скидають зав’язь і формують плямисті нетоварні плоди.',
    descriptionEn:
      'Major viral complex affecting field and greenhouse eggplant. TMV spreads mechanically via seed, hands, and harvest knives; CMV is vectored by aphids; TSWV is transmitted by thrips. Infected bushes stunt, drop blossoms, and yield mottled unmarketable fruit.',
    identificationUk: [
      'Світло- та темно-зелена мозаїчна строкатість листя, пухирчастість, зморшкуватість або ниткоподібне звуження верхніх листків.',
      'При бронзовості (TSWV) — бронзовий або темно-бурий відтінок молодого листя, концентричні некротичні кільця та штрихи на листках і плодах.',
      'На плодах з’являються бліді жовтуваті або вдавлені кільцеві плями, нерівномірне фіолетове забарвлення та деформація.',
      'Загальна карликовість куща та масове опадання квіток при ранньому зараженні розсади.',
    ],
    identificationEn: [
      'Light- and dark-green mosaic mottling, blistering, puckering, or shoestring narrowing of upper foliage.',
      'With TSWV: bronzing of young leaves plus concentric necrotic rings and streaks on foliage and fruits.',
      'Pale chlorotic or sunken ringspots, uneven purple coloration, and deformation on fruits.',
      'Marked plant stunting and blossom drop when infected early.',
    ],
    differentialTipUk:
      'Мозаїчність без некрозів і нальоту часто плутають із дефіцитом мікроелементів (Mg, Fe), але вірус вражає рослини мозаїчно-вогнищево та супроводжується деформацією листкової пластинки.',
    differentialTipEn:
      'Mosaic mottling without sporulation is often confused with nutrient deficiency, but viruses appear sporadically across plants with distinct leaf distortion.',
    activeIngredients: [
      { nameUk: 'Спінеторам / абамектин (контроль трипсів — переносників TSWV)', nameEn: 'Spinetoram / abamectin (thrips vector control)', groupCode: 'IRAC 5 / 6', noteUk: 'Захист від західного квіткового й тютюнового трипса з перших фаз', noteEn: 'Early suppression of thrips vectors of TSWV' },
      { nameUk: 'Флонікамід / спіротетрамат / ацетаміприд (контроль попелиць — переносників ВОМ)', nameEn: 'Flonicamid / spirotetramat / acetamiprid (aphid vector control)', groupCode: 'IRAC 29 / 23 / 4A', noteUk: 'Стримування крилатих попелиць для обмеження рознесення мозаїки', noteEn: 'Suppresses winged aphids to limit CMV spread' },
      { nameUk: 'Дезінфекція інструменту (10 % тринатрійфосфат / Virkon S) + стійкі гібриди', nameEn: 'Tool sanitization (10% TSP / Virkon S) + resistant hybrids', groupCode: 'Санітарія', noteUk: 'Регулярна обробка секаторів при зборі плодів і видалення перших хворих рослин', noteEn: 'Sanitize harvest knives regularly and rogue symptomatic plants early' },
    ],
    insecticideControlKey: 'thrips',
  },

  southernBlightEggplant: {
    id: 'southernBlightEggplant',
    category: 'diseases',
    habitatZone: 'soil',
    nameUk: 'Південна склероціальна гниль (прикоренева гниль баклажана)',
    nameEn: 'Southern Blight (Sclerotium Stem Rot)',
    latinName: 'Athelia rolfsii (Sclerotium rolfsii)',
    subTypeUk: 'Ґрунтова грибкова хвороба',
    subTypeEn: 'Soil-borne fungal disease',
    riskLevel: 'high',
    descriptionUk:
      'Теплолюбна ґрунтова грибкова гниль, що дедалі частіше вражає баклажан у південних областях України, на крапельному зрошенні та під мульчувальною плівкою за спекотної погоди (+27…+35 °C). Гриб перегризає кору біля самої поверхні ґрунту, викликаючи швидке в’янення і загибель куща.',
    descriptionEn:
      'Heat-loving soil-borne fungal rot increasingly damaging eggplant under drip irrigation and plastic mulch at +27–35 °C. Girdles the stem right at the soil line, causing rapid wilting and plant collapse.',
    identificationUk: [
      'Раптове в’янення і пожовтіння куща у спекотну погоду при темно-бурій вдавленій гнилі стебла точно на рівні ґрунту.',
      'Навколо кореневої шийки та на поверхні ґрунту розростається щільний білий віялоподібний міцелій.',
      'На білому міцелії утворюються сотні дрібних круглих склероціїв розміром із гірчичне зерно (1–2 мм), спочатку білих, а згодом світло-коричневих або темно-рудих.',
      'Нижні плоди, що торкаються ґрунту, швидко загнивають із появою такого ж білого нальоту й «гірчичних» склероціїв.',
    ],
    identificationEn: [
      'Sudden wilting and yellowing in hot weather accompanied by dark brown girdling rot at the soil line.',
      'Dense white fan-shaped mycelial mat radiating across the stem collar and surrounding soil.',
      'Hundreds of round mustard-seed-sized sclerotia (1–2 mm), turning from white to tan/reddish-brown.',
      'Low-hanging fruits touching soil rapidly rot with white mycelium and mustard-seed sclerotia.',
    ],
    differentialTipUk:
      'Дрібні круглі коричневі склероції «як насіння гірчиці» на поверхні кореневої шийки в спеку (+30 °C) чітко відрізняють південну гниль від білої гнилі Sclerotinia (великі чорні неправильні склероції у прохолодну погоду).',
    differentialTipEn:
      'Round tan mustard-seed sclerotia at the stem collar in +30 °C heat clearly distinguish Southern blight from Sclerotinia white mold (large irregular black sclerotia in cooler weather).',
    activeIngredients: [
      { nameUk: 'Азоксистробін / пентіопірад / флутоланіл (прикореневий пролив / фертигація)', nameEn: 'Azoxystrobin / penthiopyrad / flutolanil (basal drench)', groupCode: 'FRAC 11 / 7', noteUk: 'Спрямована обробка прикореневої зони після висадки та на початку спеки', noteEn: 'Directed stem-base spray or drip application before hot peak' },
      { nameUk: 'Боскалід + піраклостробін / флудиоксоніл + ципродиніл', nameEn: 'Boscalid + pyraclostrobin / fludioxonil + cyprodinil', groupCode: 'FRAC 7 + 11 / 12 + 9', noteUk: 'Профілактичне змочування нижньої частини стебла й прикореневої шийки', noteEn: 'Preventive drenching of lower stems and crown zone' },
      { nameUk: 'Trichoderma harzianum / Bacillus amyloliquefaciens + глибока оранка', nameEn: 'Trichoderma harzianum / Bacillus amyloliquefaciens + deep plowing', groupCode: 'FRAC BM02', noteUk: 'Загортання склероціїв глибоко в ґрунт та біологічне пригнічення у ризосфері', noteEn: 'Deep burial of sclerotia paired with rhizosphere biocontrol' },
    ],
    fungicideControlKey: 'rootRots',
    rotDetailKey: 'whiteMold',
  },

  blossomEndRotEggplant: {
    id: 'blossomEndRotEggplant',
    category: 'diseases',
    habitatZone: 'foliar',
    nameUk: 'Вершинна гниль плодів баклажана (дефіцит кальцію)',
    nameEn: 'Blossom-End Rot of Eggplant (Calcium Deficiency)',
    latinName: 'Physiological disorder (Ca²⁺ deficiency / Blossom-End Rot)',
    subTypeUk: 'Фізіологічне ураження',
    subTypeEn: 'Physiological disorder',
    riskLevel: 'medium',
    descriptionUk:
      'Поширене неінфекційне порушення плодів баклажана у спекотну погоду, спричинене локальним дефіцитом кальцію в тканинах плода. Виникає через нерівномірний полив (пересушування → різкий залив), високу засоленість ґрунту (EC) або надлишок калію, магнію й амонійного азоту. Часто помилково діагностується як грибкова гниль, хоча фунгіциди проти неї не діють.',
    descriptionEn:
      'Common non-infectious physiological disorder of eggplant fruits in hot weather caused by localized calcium shortage during rapid fruit expansion. Triggered by erratic irrigation, high soil salinity (EC), or excess K⁺/Mg²⁺/NH₄⁺; frequently misdiagnosed as fungal fruit rot.',
    identificationUk: [
      'На нижній (квітковій) частині або збоку молодого плода з’являється світло-бура водяниста пляма, що швидко підсихає й вдавлюється.',
      'Уражена ділянка стає шкірястою, сухою, темно-коричневою або майже чорною з чіткою рівною межею.',
      'На ранній стадії на плямі немає ані міцелію, ані пікнід (вторинно пізніше може заселятися чорний альтернаріоз чи сіра гниль).',
      'Найчастіше уражуються перші швидкоростучі плоди на кущі під час спеки понад +30 °C.',
    ],
    identificationEn: [
      'Pale tan water-soaked patch appears at the blossom end or lower side of expanding fruits, quickly sinking.',
      'Lesion turns dry, leathery, dark brown to black with a sharp, well-defined border.',
      'Initially completely free of mycelium or pycnidia (though secondary Alternaria or Botrytis may colonize later).',
      'Most prevalent on rapidly sizing early fruits during +30 °C heat spells.',
    ],
    differentialTipUk:
      'Суха шкіряста пляма строго біля вершини плода без пікнід і спор — це дефіцит кальцію, а не фомопсис чи фітофтороз; фунгіцидні обприскування проблему не вирішать.',
    differentialTipEn:
      'Dry leathery lesion at the blossom end lacking pycnidia or fungal fuzz indicates calcium deficiency rather than Phomopsis or late blight; fungicides will not cure it.',
    activeIngredients: [
      { nameUk: 'Нітрат кальцію (фертигація у крапельний полив)', nameEn: 'Calcium nitrate (drip fertigation)', groupCode: 'Живлення Ca', noteUk: 'Регулярне внесення кальцію окремо від фосфатів і сульфатів під час наливу плодів', noteEn: 'Regular Ca fertigation separate from phosphates/sulfates during fruit sizing' },
      { nameUk: 'Амінохелат / хелат кальцію + бор (позакоренево)', nameEn: 'Calcium amino-chelate / chelate + boron (foliar)', groupCode: 'Живлення Ca+B', noteUk: 'Швидка профілактика на молодій зав’язі кожні 7–10 днів у спеку (обприскувати ввечері)', noteEn: 'Fast preventive sprays on young fruit set every 7–10 days during heatwaves' },
      { nameUk: 'Стабільна вологість ґрунту + баланс K : Ca : NH₄', nameEn: 'Uniform drip irrigation + balanced K : Ca : NH₄', groupCode: 'Агротехніка', noteUk: 'Не допускати пересихання кореневої зони й уникати надлишку амонійного азоту в спеку', noteEn: 'Maintain steady root-zone moisture and avoid excess ammonium nitrogen in heat' },
    ],
  },
};

// ============================================================================
// PESTS LIBRARY
// ============================================================================
const PESTS_LIBRARY: Record<string, CropThreatEntry> = {
  aphids: {
    id: 'aphids',
    category: 'pests',
    nameUk: 'Попелиці (баштанна, персикова, капустяна та ін.)',
    nameEn: 'Aphids (Green Peach, Melon, Cabbage)',
    latinName: 'Myzus persicae / Aphis gossypii / Brevicoryne brassicae',
    subTypeUk: 'Сисний шкідник',
    subTypeEn: 'Piercing-sucking pest',
    riskLevel: 'high',
    descriptionUk:
      'Дрібні колоніальні сисні комахи, що висмоктують сік із молодих пагонів, верхівок та нижнього боку листя майже всіх овочевих культур. Окрім прямого ослаблення рослин і забруднення сажистим грибом на медвяній росі, попелиці є головними переносниками небезпечних вірусів (мозаїки, Y-вірусу картоплі тощо).',
    descriptionEn:
      'Small colonial sap-sucking insects infesting young shoots and leaf undersides across nearly all vegetables. Beyond stunting and honeydew/sooty mold fouling, aphids are major vectors of destructive plant viruses (CMV, PVY, etc.).',
    identificationUk: [
      'Щільні колонії дрібних (1,5–3 мм) м’якотілих комах зеленого, жовтого, чорного або сірувато-воскового кольору на споді листя й точках росту.',
      'Молоде листя скручується донизу, зморщується та зупиняється в рості.',
      'Липкий блискучий наліт («медвяна роса») на листках і плодах, на якому швидко з’являється чорний сажистий гриб.',
      'Часта присутність мурах, які активно переміщуються по уражених пагонах.',
    ],
    identificationEn: [
      'Dense clusters of tiny (1.5–3 mm) soft-bodied green, yellow, black, or waxy-gray insects on leaf undersides and shoot tips.',
      'Young leaves curl downward, distort, and stunt.',
      'Sticky glossy honeydew coating foliage/fruits, followed by black sooty mold.',
      'Frequent ant activity tending colonies along stems.',
    ],
    differentialTipUk:
      'Завжди оглядайте нижній бік молодого верхівкового листя — попелиці розмножуються партеногенетично і за 7–10 днів збільшують чисельність у десятки разів.',
    differentialTipEn:
      'Always inspect undersides of young terminal leaves — populations multiply exponentially within 7–10 days.',
    activeIngredients: [
      { nameUk: 'Спіротетрамат', nameEn: 'Spirotetramat', groupCode: 'IRAC 23', noteUk: 'Двосторонній системний рух (до верхівок і коренів) — ідеальний для скрученого листя та качанів капусти', noteEn: 'Two-way systemic movement — ideal for curled leaves and tight heads' },
      { nameUk: 'Флонікамід', nameEn: 'Flonicamid', groupCode: 'IRAC 29', noteUk: 'Миттєво блокує живлення попелиць, безпечний для корисних ентомофагів', noteEn: 'Rapidly halts feeding; selective and gentle on beneficials' },
      { nameUk: 'Сульфоксафлор / флупірадифурон', nameEn: 'Sulfoxaflor / flupyradifurone', groupCode: 'IRAC 4C / 4D', noteUk: 'Швидка системна дія проти популяцій, стійких до класичних неонікотиноїдів', noteEn: 'Fast systemic control of neonicotinoid-resistant aphids' },
      { nameUk: 'Ацетаміприд / тіаметоксам / імідаклоприд', nameEn: 'Acetamiprid / thiamethoxam / imidacloprid', groupCode: 'IRAC 4A', noteUk: 'Широкодоступні системні д.р. (для фертигації або обприскування у чергуванні)', noteEn: 'Widely used systemic actives for drench or foliar rotation' },
      { nameUk: 'Піримікарб / афідопіропен', nameEn: 'Pirimicarb / afidopyropen', groupCode: 'IRAC 1A / 9D', noteUk: 'Спеціалізовані афіциди для ротації механізмів дії', noteEn: 'Dedicated aphicides for MoA rotation' },
    ],
    insecticideControlKey: 'aphids',
  },

  thrips: {
    id: 'thrips',
    category: 'pests',
    nameUk: 'Трипси (тютюновий, західний квітковий)',
    nameEn: 'Thrips (Onion & Western Flower Thrips)',
    latinName: 'Thrips tabaci / Frankliniella occidentalis',
    subTypeUk: 'Сисний шкідник',
    subTypeEn: 'Rasping-sucking pest',
    riskLevel: 'high',
    descriptionUk:
      'Надзвичайно шкодочинні дрібні комахи на цибулі, пореї, часнику, перці, огірку, капусті й томаті. Масово розмножуються у спекотну суху погоду (+25…+35 °C). Переховують яйця в тканинах листя, а личинок — у пазухах, тому вимагають парних обробок з інтервалом 5–7 днів. Переносять вірус бронзовості томата (TSWV).',
    descriptionEn:
      'Highly damaging tiny pests of onion, leek, garlic, pepper, cucumber, cabbage, and tomato. Explode in hot, dry weather (+25–35 °C), hiding deep in leaf axils and blossoms, and transmit Tomato Spotted Wilt Virus (TSWV).',
    identificationUk: [
      'Сріблясто-білі штрихи, крапки й плями на листках («сріблястість» пера цибулі або листків огірка/перцю).',
      'Дрібні чорні крапки екскрементів на пошкоджених ділянках.',
      'Внутрішні пазухи листків (цибуля, порей) та квітки (перець, томат) містять рухливих вузьких комах завдовжки 1–1,5 мм жовтого або бурого кольору.',
      'На капусті — шорсткі бородавчасті нарости («бронзові горбики») на верхніх листках качана.',
    ],
    identificationEn: [
      'Silvery-white streaks and blotches on foliage ("silvering" of onion leaves or cucumber/pepper foliage).',
      'Tiny black fecal specks scattered across scarred tissue.',
      'Slender 1–1.5 mm yellow-to-brown insects moving inside onion leaf axils or pepper/tomato flowers.',
      'Rough bronze wart-like calluses on outer cabbage head leaves.',
    ],
    differentialTipUk:
      'Струсіть квітку або розкрийте пазуху пера цибулі над білим аркушем паперу — дрібні «рисочки», що швидко повзуть, це трипси. Через швидкий цикл розвитку в спеку проводьте 2 обробки з інтервалом 5–7 днів.',
    differentialTipEn:
      'Tap blossoms or peel onion leaf axils over white paper to spot fast-moving tiny "slivers". In heat, apply 2 sequential sprays 5–7 days apart.',
    activeIngredients: [
      { nameUk: 'Спінеторам / спіносад', nameEn: 'Spinetoram / spinosad', groupCode: 'IRAC 5', noteUk: 'Найвища еталонна ефективність проти імаго й личинок трипсів', noteEn: 'Benchmark top efficacy against both adults and larvae' },
      { nameUk: 'Ціантраніліпрол', nameEn: 'Cyantraniliprole', groupCode: 'IRAC 28', noteUk: 'Потужний контроль трипса при обприскуванні та краплинному зрошенні, стримує передачу вірусів', noteEn: 'Strong foliar/drip control that helps reduce virus transmission' },
      { nameUk: 'Спіротетрамат', nameEn: 'Spirotetramat', groupCode: 'IRAC 23', noteUk: 'Дістає прихованих личинок у пазухах цибулі та качанах капусти', noteEn: 'Reaches hidden larvae inside onion necks and cabbage heads' },
      { nameUk: 'Ізоциклосерам / абамектин', nameEn: 'Isocycloseram / abamectin', groupCode: 'IRAC 30 / 6', noteUk: 'Сильна контактно-трансламінарна дія в ротації (додавати ад’ювант)', noteEn: 'Strong contact/translaminar rotation actives (use surfactant)' },
      { nameUk: 'Форметанат / акринатрин / ацетаміприд', nameEn: 'Formetanate / acrinathrin / acetamiprid', groupCode: 'IRAC 1A / 3A / 4A', noteUk: 'Швидкий нокдаун-ефект у чергуванні з іншими класами', noteEn: 'Fast knockdown in strict MoA rotation' },
    ],
    insecticideControlKey: 'thrips',
  },

  whiteflies: {
    id: 'whiteflies',
    category: 'pests',
    nameUk: 'Білокрилка (теплична, тютюнова, капустяна)',
    nameEn: 'Whiteflies (Greenhouse, Silverleaf, Cabbage)',
    latinName: 'Trialeurodes vaporariorum / Bemisia tabaci / Aleyrodes proletella',
    subTypeUk: 'Сисний шкідник',
    subTypeEn: 'Piercing-sucking pest',
    riskLevel: 'high',
    descriptionUk:
      'Один із найскладніших у контролі шкідників томата, огірка, перцю, баклажана й капусти. На рослині одночасно присутні яйця, нерухомі личинки-пупарії (вкриті воском) і крилаті імаго, тому одноразова обробка не вирішує проблему — потрібна система з чергуванням системних д.р. і регуляторів росту.',
    descriptionEn:
      'One of the toughest pests on tomato, cucumber, pepper, eggplant, and cabbage. Overlapping eggs, wax-shielded nymphs/pupae, and winged adults require sequential programs combining systemic actives and insect growth regulators.',
    identificationUk: [
      'При легкому струшуванні куща з нижнього боку листків здіймається хмарка дрібних білих «метеликів» (1,5–2 мм).',
      'На нижній поверхні листя видно прозорі або жовтуваті плоскі овальні личинки (пупарії) та кільця дрібних яєць.',
      'Листя й плоди вкриваються липкою падевою росою, яка швидко чорніє від сажистого гриба.',
      'На томаті при масовому ураженні Bemisia tabaci плоди дозрівають нерівномірно (світлі тверді ділянки).',
    ],
    identificationEn: [
      'A cloud of tiny white moth-like flies (1.5–2 mm) flutters up when foliage is disturbed.',
      'Flat translucent/yellowish oval nymphs and tiny eggs line leaf undersides.',
      'Heavy sticky honeydew coats leaves and fruits, turning black with sooty mold.',
      'Irregular tomato fruit ripening occurs under heavy Bemisia tabaci pressure.',
    ],
    differentialTipUk:
      'Оглядайте нижній бік листя на наявність нерухомих пупаріїв. Найефективніше поєднувати д.р. по імаго з регуляторами росту (пірипроксифен / спіротетрамат) проти яєць і личинок.',
    differentialTipEn:
      'Inspect leaf undersides for immobile nymphs. Combine adulticides with IGRs/systemics (pyriproxyfen / spirotetramat) to break the life cycle.',
    activeIngredients: [
      { nameUk: 'Спіротетрамат', nameEn: 'Spirotetramat', groupCode: 'IRAC 23', noteUk: 'Знищує всі личинкові стадії та стерилізує самок завдяки двосторонній системності', noteEn: 'Eliminates all nymphal stages and reduces adult fecundity' },
      { nameUk: 'Ціантраніліпрол', nameEn: 'Cyantraniliprole', groupCode: 'IRAC 28', noteUk: 'Висока ефективність по імаго та личинках (обприскування або фертигація)', noteEn: 'High efficacy on adults and nymphs via spray or drip' },
      { nameUk: 'Пірипроксифен / бупрофезин', nameEn: 'Pyriproxyfen / buprofezin', groupCode: 'IRAC 7C / 16', noteUk: 'Регулятори росту: блокують вилуплення яєць і линьку личинок', noteEn: 'IGRs blocking egg hatch and nymphal molting' },
      { nameUk: 'Флупірадифурон / сульфоксафлор / ацетаміприд', nameEn: 'Flupyradifurone / sulfoxaflor / acetamiprid', groupCode: 'IRAC 4D / 4C / 4A', noteUk: 'Швидка системна дія проти дорослої білокрилки', noteEn: 'Fast systemic control of adult whiteflies' },
      { nameUk: 'Спіромезифен', nameEn: 'Spiromesifen', groupCode: 'IRAC 23', noteUk: 'Контактна дія проти яєць і личинок білокрилки + кліщів', noteEn: 'Contact control of whitefly eggs/nymphs plus mites' },
    ],
    insecticideControlKey: 'whiteflies',
  },

  mites: {
    id: 'mites',
    category: 'pests',
    nameUk: 'Павутинний та іржавий кліщ',
    nameEn: 'Two-Spotted Spider Mite & Russet Mite',
    latinName: 'Tetranychus urticae / Aculops lycopersici',
    subTypeUk: 'Кліщі (не комахи)',
    subTypeEn: 'Mites (Arachnids)',
    riskLevel: 'high',
    descriptionUk:
      'Мікроскопічні рослиноїдні кліщі, що масово спалахують у суху спекотну погоду (+28…+38 °C) на баклажані, огірку, кавуні, дині, перці, томаті й селері. Звичайні інсектициди (особливо піретроїди) на кліщів не діють, а навпаки знищують їхніх природних ворогів — потрібні спеціалізовані акарициди.',
    descriptionEn:
      'Microscopic mites that erupt in hot, dry weather (+28–38 °C) on eggplant, cucumber, watermelon, melon, pepper, tomato, and celery. Standard insecticides (especially pyrethroids) fail against mites and flare outbreaks — dedicated acaricides are required.',
    identificationUk: [
      'Дрібна світло-жовта «мармуровість» (тисячі проколів) на верхньому боці листя, яке згодом буріє і засихає.',
      'На нижньому боці листя помітна тонка павутинка та мікроскопічні (0,3–0,5 мм) рухливі кліщі з двома темними плямами на спині.',
      'Вогнища починаються з країв поля біля доріг, лісосмуг та бур’янів.',
      'Іржавий томатний кліщ викликає характерне бронзово-іржаве забарвлення стебел і нижнього листя знизу вгору.',
    ],
    identificationEn: [
      'Fine yellow stippling ("marbling") on upper leaf surfaces that progresses to bronzing and drying.',
      'Fine webbing and tiny (0.3–0.5 mm) moving mites with two dark dorsal spots on leaf undersides.',
      'Outbreaks typically begin along dusty field edges and roadsides.',
      'Tomato russet mite causes distinct bronze/rusty sheen climbing from lower stems upward.',
    ],
    differentialTipUk:
      'Перевіряйте нижній бік листя через 10× лупу. Для повного знищення комбінуйте овіцид (по яйцях) з імагоцидом або повторіть обробку іншим класом через 5–7 днів.',
    differentialTipEn:
      'Check leaf undersides with a 10× hand lens. Pair ovicides with adulticides or repeat with a different IRAC group 5–7 days later.',
    activeIngredients: [
      { nameUk: 'Абамектин', nameEn: 'Abamectin', groupCode: 'IRAC 6', noteUk: 'Трансламінарний стандарт по рухомих стадіях (працювати ввечері, чутливий до УФ)', noteEn: 'Translaminar standard on motile stages (spray at dusk; UV-sensitive)' },
      { nameUk: 'Спіродиклофен / спіромезифен', nameEn: 'Spirodiclofen / spiromesifen', groupCode: 'IRAC 23', noteUk: 'Тривала дія по яйцях, личинках і самках кліща', noteEn: 'Long-residual control of eggs, nymphs, and adult females' },
      { nameUk: 'Гекситіазокс / етоксазол / клофентезин', nameEn: 'Hexythiazox / etoxazole / clofentezine', groupCode: 'IRAC 10A / 10B', noteUk: 'Овіциди-ларвіциди: знищують яйця та молодих личинок (вносити на початку заселення)', noteEn: 'Ovicides/larvicides stopping eggs and young nymphs at early buildup' },
      { nameUk: 'Біфеназат / цифлуметофен / фенпіроксимат', nameEn: 'Bifenazate / cyflumetofen / fenpyroximate', groupCode: 'IRAC 20D / 25A / 21A', noteUk: 'Швидкий нокдаун дорослих кліщів у ротації', noteEn: 'Rapid knockdown of motile mites in rotation' },
      { nameUk: 'Піридабен / тебуфенпірад', nameEn: 'Pyridaben / tebufenpyrad', groupCode: 'IRAC 21A', noteUk: 'Швидка контактна дія при високій чисельності вогнища', noteEn: 'Fast contact knockdown in hot spots' },
    ],
    insecticideControlKey: 'mites',
  },

  lepidopteraNoctuids: {
    id: 'lepidopteraNoctuids',
    category: 'pests',
    nameUk: 'Совки (бавовникова, капустяна, підгризаючі)',
    nameEn: 'Bollworm, Armyworm & Cutworms',
    latinName: 'Helicoverpa armigera / Mamestra brassicae / Agrotis segetum',
    subTypeUk: 'Лускокрилі (гусениці)',
    subTypeEn: 'Lepidoptera (Caterpillars)',
    riskLevel: 'high',
    descriptionUk:
      'Надзвичайно небезпечні гусениці для томата, перцю, кукурудзи, капусти, буряка, моркви й гарбузових. Бавовникова совка вгризається прямо всередину плодів і качанів, спричиняючи їх загнивання; підгризаючі совки перегризають молоду розсаду на рівні ґрунту вночі.',
    descriptionEn:
      'Highly destructive caterpillars attacking tomato, pepper, sweet corn, cabbage, beet, carrot, and cucurbits. Bollworms bore straight into fruits and corn ears causing secondary rots; cutworms sever young transplants at soil level overnight.',
    identificationUk: [
      'Круглі вхідні отвори у плодах томата, перцю або качанах кукурудзи, часто з грубими екскрементами біля отвору.',
      'Великі неправильні дірки у листках капусти й буряка; всередині качана — ходи, забиті вологими екскрементами.',
      'Уночі підгризаючі совки перекушують стебла розсади біля землі — вдень сіро-землиста гусениця скручена кільцем у ґрунті на глибині 2–5 см.',
      'Світлі кулясті яйця, відкладені поодинці на верхівках, квітках, обгортках качанів або споді листя.',
    ],
    identificationEn: [
      'Round entry boreholes in tomato/pepper fruits or sweet corn ears with coarse frass.',
      'Large irregular leaf holes on cabbage/beet and fouled tunnels deep inside heads.',
      'Cutworms clip seedling stems at soil level overnight; gray curled larvae hide 2–5 cm in soil by day.',
      'Tiny spherical pale eggs laid singly on blossoms, silk, or young foliage.',
    ],
    differentialTipUk:
      'Найкраща ефективність досягається при обробці в момент масового відродження гусениць 1–2 віку (до їхнього вгризання всередину плода чи качана).',
    differentialTipEn:
      'Optimal timing is egg-hatch / 1st–2nd instar before larvae bore inside fruits or heads where sprays cannot reach.',
    activeIngredients: [
      { nameUk: 'Хлорантраніліпрол / ціантраніліпрол', nameEn: 'Chlorantraniliprole / cyantraniliprole', groupCode: 'IRAC 28', noteUk: 'Золотий стандарт тривалого (14–21 день) контролю гусениць та ові-ларвіцидної дії', noteEn: 'Gold standard 14–21 day residual larval and ovi-larvicidal control' },
      { nameUk: 'Емамектин бензоат', nameEn: 'Emamectin benzoate', groupCode: 'IRAC 6', noteUk: 'Швидка паралізуюча трансламінарна дія, працює навіть по старших віках гусениць', noteEn: 'Fast translaminar knockdown effective even on larger instars' },
      { nameUk: 'Флубендіамід / індоксакарб', nameEn: 'Flubendiamide / indoxacarb', groupCode: 'IRAC 28 / 22A', noteUk: 'Надійні кишково-контактні д.р. проти бавовникової та капустяної совки', noteEn: 'Reliable ingestion/contact control of bollworm and armyworm' },
      { nameUk: 'Спінеторам / спіносад', nameEn: 'Spinetoram / spinosad', groupCode: 'IRAC 5', noteUk: 'Швидкий контроль гусениць молодших віків + одночасна дія на трипса', noteEn: 'Fast early-instar larval control with concurrent thrips efficacy' },
      { nameUk: 'Люфенурон / метоксифенозид', nameEn: 'Lufenuron / methoxyfenozide', groupCode: 'IRAC 15 / 18', noteUk: 'Інгібітори линьки й овіциди для внесення по яйцекладці', noteEn: 'Molting disruptors/ovicides timed at egg laying' },
    ],
    insecticideControlKey: 'lepidoptera',
  },

  tutaAbsoluta: {
    id: 'tutaAbsoluta',
    category: 'pests',
    nameUk: 'Південноамериканська томатна міль (Tuta absoluta)',
    nameEn: 'Tomato Leafminer (Tuta absoluta)',
    latinName: 'Phthorimaea (Tuta) absoluta',
    subTypeUk: 'Карантинний мінуючий шкідник',
    subTypeEn: 'Invasive leafminer',
    riskLevel: 'high',
    descriptionUk:
      'Надзвичайно агресивний шкідник томата, баклажана, перцю та картоплі, здатний знищити до 80–100% урожаю за відсутності системи захисту. За сезон дає до 8–10 поколінь і дуже швидко формує резистентність — вимагає феромонного моніторингу та суворої ротації інсектицидів.',
    descriptionEn:
      'Highly aggressive pest of tomato, eggplant, pepper, and potato capable of causing 80–100% crop loss. Produces 8–10 generations per season and rapidly develops resistance — requires pheromone trapping and strict IRAC rotation.',
    identificationUk: [
      'Широкі прозорі світлі «міни» неправильної форми в м’якоті листка (епідерміс зверху й знизу залишається цілим), усередині яких видно темні крупинки екскрементів.',
      'Дрібна (до 8 мм) зеленувато-кремова гусениця з характерною темною смужкою позаду голови.',
      'Ходи в точках росту, черешках і зелених/стиглих плодах (зазвичай біля чашолистка).',
      'Дрібні сріблясто-сірі нічні метелики (6–7 мм) у феромонних пастках.',
    ],
    identificationEn: [
      'Broad, irregular translucent blotch mines inside leaf mesophyll containing dark frass pellets.',
      'Small (up to 8 mm) greenish-cream larvae with a dark band behind the head.',
      'Tunnels into growing tips, stems, and green/ripe fruits near the calyx.',
      'Tiny silvery-gray moths (6–7 mm) caught in pheromone traps.',
    ],
    differentialTipUk:
      'На відміну від вузьких звивистих «змійок» мінуючих мух, Tuta absoluta виїдає широкі плямисті міни і переходить на плоди.',
    differentialTipEn:
      'Unlike narrow serpentine mines of leafminer flies, Tuta absoluta carves broad blotch mines and invades fruits.',
    activeIngredients: [
      { nameUk: 'Емамектин бензоат', nameEn: 'Emamectin benzoate', groupCode: 'IRAC 6', noteUk: 'Проникає в тканину листка й знищує гусениць прямо в мінах', noteEn: 'Translaminar penetration killing larvae inside leaf mines' },
      { nameUk: 'Хлорантраніліпрол / ціантраніліпрол', nameEn: 'Chlorantraniliprole / cyantraniliprole', groupCode: 'IRAC 28', noteUk: 'Потужний контроль при обприскуванні та фертигації (не застосовувати понад 2 рази поспіль)', noteEn: 'Strong foliar/drip control (limit to max 2 consecutive sprays)' },
      { nameUk: 'Спінеторам / спіносад', nameEn: 'Spinetoram / spinosad', groupCode: 'IRAC 5', noteUk: 'Обов’язковий блок у ротації проти томатної молі', noteEn: 'Essential rotation block against Tuta absoluta' },
      { nameUk: 'Індоксакарб / метафлумізон / абамектин', nameEn: 'Indoxacarb / metaflumizone / abamectin', groupCode: 'IRAC 22A / 22B / 6', noteUk: 'Додаткові механізми дії для антирезистентної схеми', noteEn: 'Additional MoA blocks for resistance management' },
      { nameUk: 'Bacillus thuringiensis (Bt)', nameEn: 'Bacillus thuringiensis var. kurstaki', groupCode: 'IRAC 11A', noteUk: 'Біологічний захист у період збирання врожаю без строку очікування', noteEn: 'Zero-PHI biological control during harvest' },
    ],
    insecticideControlKey: 'lepidoptera',
  },

  cabbageMoth: {
    id: 'cabbageMoth',
    category: 'pests',
    nameUk: 'Капустяна міль та білани',
    nameEn: 'Diamondback Moth & Cabbage White',
    latinName: 'Plutella xylostella / Pieris brassicae / Pieris rapae',
    subTypeUk: 'Лускокрилі хрестоцвітих',
    subTypeEn: 'Brassica caterpillars',
    riskLevel: 'high',
    descriptionUk:
      'Найнебезпечніші листогризучі шкідники всіх видів капусти та дайкону. Капустяна міль дає 4–6 поколінь за сезон, швидко набуває стійкості до піретроїдів і здатна перетворити листя на «мереживо» за лічені дні, особливо в спекотну погоду.',
    descriptionEn:
      'Primary foliage-eating pests of all brassicas and daikon. Diamondback moth produces 4–6 generations/year, rapidly resists pyrethroids, and skeletons leaves within days in warm weather.',
    identificationUk: [
      'Капустяна міль: дрібні (до 10 мм) веретеноподібні світло-зелені гусениці, які при дотику різко звиваються і спускаються на павутинці.',
      'Характерні «віконця» на листках (гусениці виїдають м’якоть, залишаючи тонку верхню плівку).',
      'Білани: більші оксамитово-зелені або жовто-зелені з чорними крапками гусениці, що виїдають грубі дірки аж до жилок.',
      'Пошкодження точки росту молодої капусти призводить до формування «сліпих» рослин без качана.',
    ],
    identificationEn: [
      'Diamondback moth: tiny (10 mm) pale green spindle-shaped larvae that wriggle violently and drop on silk threads when touched.',
      'Characteristic translucent "windowpane" feeding scars where upper epidermis remains intact.',
      'Cabbage white: larger velvety green or yellow-spotted caterpillars chewing rough holes down to veins.',
      'Feeding on young hearts causes blind plants without heads.',
    ],
    differentialTipUk:
      'Обов’язково додавайте якісний поверхнево-активний прилипач (ад’ювант) — восковий наліт капусти відштовхує робочий розчин без ПАР.',
    differentialTipEn:
      'Always include a quality surfactant/spreader — waxy brassica leaves shed spray droplets without an adjuvant.',
    activeIngredients: [
      { nameUk: 'Хлорантраніліпрол / ціантраніліпрол / флубендіамід', nameEn: 'Chlorantraniliprole / cyantraniliprole / flubendiamide', groupCode: 'IRAC 28', noteUk: 'Тривалий надійний контроль навіть при високому тиску молі', noteEn: 'Long-residual benchmark control under heavy moth pressure' },
      { nameUk: 'Емамектин бензоат', nameEn: 'Emamectin benzoate', groupCode: 'IRAC 6', noteUk: 'Швидка зупинка живлення гусениць за 1–2 години', noteEn: 'Halts caterpillar feeding within 1–2 hours' },
      { nameUk: 'Спінеторам / спіносад', nameEn: 'Spinetoram / spinosad', groupCode: 'IRAC 5', noteUk: 'Висока ефективність проти резистентних популяцій капустяної молі', noteEn: 'High efficacy against resistant diamondback moth populations' },
      { nameUk: 'Індоксакарб / люфенурон', nameEn: 'Indoxacarb / lufenuron', groupCode: 'IRAC 22A / 15', noteUk: 'Обов’язкові класи для антирезистентного чергування', noteEn: 'Essential MoA blocks for resistance rotation' },
      { nameUk: 'Bacillus thuringiensis (Bt)', nameEn: 'Bacillus thuringiensis', groupCode: 'IRAC 11A', noteUk: 'Безпечна біологічна альтернатива перед збиранням', noteEn: 'Safe biological option close to harvest' },
    ],
    insecticideControlKey: 'lepidoptera',
  },

  coloradoBeetle: {
    id: 'coloradoBeetle',
    category: 'pests',
    nameUk: 'Колорадський жук',
    nameEn: 'Colorado Potato Beetle',
    latinName: 'Leptinotarsa decemlineata',
    subTypeUk: 'Жуки (твердокрилі)',
    subTypeEn: 'Coleoptera (Beetles)',
    riskLevel: 'high',
    descriptionUk:
      'Головний шкідник картоплі, баклажана й томата. І дорослі жуки, і особливо ненажерливі личинки 3–4 віку здатні повністю об’їсти кущі за кілька днів, спричиняючи втрату понад 50% урожаю. Має високу здатність виробляти стійкість до одноманітних інсектицидів.',
    descriptionEn:
      'Major defoliator of potato, eggplant, and tomato. Both adults and voracious 3rd–4th instar larvae can strip plants completely in days, causing >50% yield loss, and rapidly develop insecticide resistance.',
    identificationUk: [
      'Овальні жуки (9–11 мм) з 10 чорними поздовжніми смужками на жовто-оранжевих надкрилах.',
      'Кладки яскраво-оранжевих довгастих яєць купками по 20–40 шт. на нижньому боці листя.',
      'М’ясисті червоно-оранжеві (згодом рожеві) горбаті личинки з двома рядами чорних крапок по боках.',
      'Масове об’їдання листя з країв аж до голих стебел.',
    ],
    identificationEn: [
      'Oval beetles (9–11 mm) with 10 black longitudinal stripes on yellow-orange wing covers.',
      'Clusters of 20–40 bright orange upright eggs on leaf undersides.',
      'Plump reddish-orange to pinkish humpbacked larvae with two rows of black side spots.',
      'Heavy defoliation progressing rapidly from margins to bare stems.',
    ],
    differentialTipUk:
      'Найефективніше працювати при масовому відродженні личинок 1–2 віку або захищати культуру ще на старті протруюванням бульб / замочуванням розсади.',
    differentialTipEn:
      'Target newly hatched 1st–2nd instar larvae, or protect crops from emergence using tuber/transplant treatments.',
    activeIngredients: [
      { nameUk: 'Хлорантраніліпрол / ціантраніліпрол', nameEn: 'Chlorantraniliprole / cyantraniliprole', groupCode: 'IRAC 28', noteUk: 'Потужна тривала дія навіть проти популяцій, стійких до неонікотиноїдів і піретроїдів', noteEn: 'Long-residual control even on neonicotinoid/pyrethroid-resistant populations' },
      { nameUk: 'Тіаметоксам / імідаклоприд / клотіанідин / ацетаміприд', nameEn: 'Thiamethoxam / imidacloprid / clothianidin / acetamiprid', groupCode: 'IRAC 4A', noteUk: 'Протруювання бульб картоплі та обприскування у чергуванні', noteEn: 'Potato tuber treatments and rotational foliar sprays' },
      { nameUk: 'Спіносад / спінеторам', nameEn: 'Spinosad / spinetoram', groupCode: 'IRAC 5', noteUk: 'Висока ефективність по личинках і жуках з іншим механізмом дії', noteEn: 'High larval and adult activity with distinct MoA' },
      { nameUk: 'Абамектин / бенсултап / індоксакарб', nameEn: 'Abamectin / bensultap / indoxacarb', groupCode: 'IRAC 6 / 14 / 22A', noteUk: 'Відмінні ротаційні рішення при резистентності', noteEn: 'Effective rotation options against resistant beetles' },
    ],
    insecticideControlKey: 'coleoptera',
  },

  fleaBeetles: {
    id: 'fleaBeetles',
    category: 'pests',
    nameUk: 'Хрестоцвіті та бурякові блішки',
    nameEn: 'Flea Beetles (Crucifer & Beet)',
    latinName: 'Phyllotreta spp. / Chaetocnema concinna',
    subTypeUk: 'Жуки (твердокрилі)',
    subTypeEn: 'Coleoptera (Beetles)',
    riskLevel: 'high',
    descriptionUk:
      'Дрібні стрибаючі жучки (2–3 мм), критично небезпечні для сходів і щойно висадженої розсади капусти, дайкону, буряка, а також картоплі й баклажана у суху теплу весняну погоду. За 2–3 дні здатні повністю знищити сім’ядолі та точку росту.',
    descriptionEn:
      'Tiny jumping beetles (2–3 mm) critically dangerous to emerging seedlings and fresh transplants of cabbage, daikon, beet, eggplant, and potato in warm, dry spring weather — capable of wiping out stands in 2–3 days.',
    identificationUk: [
      'Множинні дрібні наскрізні круглі отвори («постріл дробом») або вигризені виразки на сім’ядолях і молодих листках.',
      'Крихітні блискучі чорні, синюваті або чорні з жовтими смужками жучки, що миттєво відстрибують при наближенні руки.',
      'Найбільша активність у теплі сонячні години з 10:00 до 17:00.',
    ],
    identificationEn: [
      'Numerous tiny circular "shot-holes" or pits across cotyledons and young leaves.',
      'Tiny shiny black, metallic blue, or yellow-striped beetles that leap away immediately when approached.',
      'Peak feeding activity during warm sunny midday hours.',
    ],
    differentialTipUk:
      'Найкращий захист — обробка насіння або замочування касет розсади системним інсектицидом до висадки, щоб не пропустити першу атаку.',
    differentialTipEn:
      'Seed treatment or pre-transplant tray drench provides crucial day-one protection during vulnerable emergence.',
    activeIngredients: [
      { nameUk: 'Ціантраніліпрол (пролив розсади)', nameEn: 'Cyantraniliprole (tray drench)', groupCode: 'IRAC 28', noteUk: 'Профілактичний захист розсади капусти на перші 2–3 тижні після висадки', noteEn: 'Protects brassica transplants for 2–3 weeks post-planting' },
      { nameUk: 'Тіаметоксам / імідаклоприд / ацетаміприд', nameEn: 'Thiamethoxam / imidacloprid / acetamiprid', groupCode: 'IRAC 4A', noteUk: 'Системний захист сходів і молодого листя', noteEn: 'Systemic protection of seedlings and young foliage' },
      { nameUk: 'Лямбда-цигалотрин / дельтаметрин / альфа-циперметрин', nameEn: 'Lambda-cyhalothrin / deltamethrin / alpha-cypermethrin', groupCode: 'IRAC 3A', noteUk: 'Швидка контактна «швидка допомога» при масовому нальоті блішок', noteEn: 'Fast contact knockdown during sudden beetle invasion' },
    ],
    insecticideControlKey: 'coleoptera',
  },

  rootFlies: {
    id: 'rootFlies',
    category: 'pests',
    nameUk: 'Цибулева, морквяна та капустяна мухи',
    nameEn: 'Onion, Carrot & Cabbage Root Flies',
    latinName: 'Delia antiqua / Psila rosae / Delia radicum',
    subTypeUk: 'Двокрилі (личинки у ґрунті)',
    subTypeEn: 'Diptera (Root maggots)',
    riskLevel: 'high',
    descriptionUk:
      'Небезпечні спеціалізовані шкідники цибулевих, моркви, селери, капусти та дайкону. Дорослі мухи відкладають яйця біля основи рослин, а безногі білі личинки вгризаються в цибулину, коренеплід або корінь, викликаючи в’янення рослин, іржаві ходи та вторинну бактеріальну гниль.',
    descriptionEn:
      'Specialized pests of alliums, carrot, celery, cabbage, and daikon. Adult flies lay eggs at plant bases; legless white maggots tunnel into bulbs, taproots, or stems, causing wilting, rusty tunnels, and soft rot.',
    identificationUk: [
      'Молоді рослини цибулі або капусти раптово бліднуть, набувають синюватого відтінку, в’януть і легко витягуються з ґрунту.',
      'У моркви та селери гичка набуває червоно-фіолетового відтінку, а коренеплоди порізані іржаво-бурими ходами.',
      'Усередині підгнилої цибулини або кореневої шийки видно дрібних білих безногих личинок (5–8 мм).',
      'Літ першого покоління збігається з цвітінням вишні/бузку, другого — у липні–серпні.',
    ],
    identificationEn: [
      'Young onion or cabbage plants pale, turn bluish, wilt, and pull effortlessly from the soil.',
      'Carrot/celery tops turn reddish-purple while taproots show rusty-brown surface and internal tunnels.',
      'Small white legless maggots (5–8 mm) feed inside decaying bulbs, stems, or roots.',
      'First flight coincides with cherry/lilac bloom; second flight peaks in July–August.',
    ],
    differentialTipUk:
      'Коли личинка вже вгризлася глибоко в коренеплід, дістати її майже неможливо — обробки планують за жовтими клейовими пастками в період масового льоту мухи або проливом розсади.',
    differentialTipEn:
      'Once maggots tunnel inside roots they are hard to reach — time sprays by yellow sticky traps during adult flight or use transplant drenches.',
    activeIngredients: [
      { nameUk: 'Ціантраніліпрол', nameEn: 'Cyantraniliprole', groupCode: 'IRAC 28', noteUk: 'Пролив розсади капусти або обприскування в період льоту мух — надійна системна дія', noteEn: 'Brassica transplant drench or flight-timed sprays with strong systemic control' },
      { nameUk: 'Тіаметоксам / ацетаміприд', nameEn: 'Thiamethoxam / acetamiprid', groupCode: 'IRAC 4A', noteUk: 'Захист розсади та обприскування по дорослих мухах і молодих личинках', noteEn: 'Transplant protection and adult/early-larval sprays' },
      { nameUk: 'Лямбда-цигалотрин / дельтаметрин / тау-флувалінат', nameEn: 'Lambda-cyhalothrin / deltamethrin / tau-fluvalinate', groupCode: 'IRAC 3A', noteUk: 'Обприскування у вечірні години по літаючих імаго в пік льоту', noteEn: 'Evening sprays targeting adult flies at peak flight' },
      { nameUk: 'Спіносад', nameEn: 'Spinosad', groupCode: 'IRAC 5', noteUk: 'Ефективний проти личинок мух у прикореневій зоні та на старті відкладання яєць', noteEn: 'Effective against root maggots at egg-hatch' },
    ],
    insecticideControlKey: 'coleoptera',
  },

  wireworms: {
    id: 'wireworms',
    category: 'pests',
    nameUk: 'Дротяники та личинки хрущів',
    nameEn: 'Wireworms & White Grubs',
    latinName: 'Agriotes spp. / Melolontha melolontha',
    subTypeUk: 'Ґрунтові шкідники',
    subTypeEn: 'Soilborne pests',
    riskLevel: 'high',
    descriptionUk:
      'Тверді жовто-коричневі личинки жуків-коваликів (дротяники) та товсті С-подібні білі личинки хрущів живуть у ґрунті 3–5 років. Проробляють наскрізні ходи у бульбах картоплі, коренеплодах моркви й буряка, підгризають коріння розсади томата, перцю, капусти й кукурудзи.',
    descriptionEn:
      'Hard wire-like yellow-brown click beetle larvae (wireworms) and plump C-shaped white grubs live 3–5 years in soil, boring through potato tubers and root crops and chewing roots of transplants and sweet corn.',
    identificationUk: [
      'Вузькі рівні круглі отвори й наскрізні ходи у бульбах картоплі, моркві та столовому буряку (різка втрата товарності).',
      'Молода розсада раптово в’яне — при викопуванні в основі стебла видно наскрізний прокол і жорстку жовто-буру личинку (15–25 мм).',
      'Найвища чисельність після багаторічних трав, цілини та на забур’янених пирієм ділянках.',
    ],
    identificationEn: [
      'Clean narrow circular tunnels boring straight through potato tubers, carrots, and beets.',
      'Freshly planted transplants wilt suddenly with pierced lower stems and wiry yellow-brown larvae (15–25 mm).',
      'Heaviest populations follow pasture, perennial grasses, or couch grass infestations.',
    ],
    differentialTipUk:
      'Перевіряйте ґрунт перед посадкою (приманки з розрізаної картоплі на глибині 10 см). Вносьте ґрунтові препарати строго під час посадки/посіву у рядок.',
    differentialTipEn:
      'Scout soil pre-plant using cut-potato bait traps at 10 cm depth. Apply soil insecticides strictly in-furrow at planting.',
    activeIngredients: [
      { nameUk: 'Тефлутрин', nameEn: 'Tefluthrin', groupCode: 'IRAC 3A', noteUk: 'Ґрунтові гранули з газовою фазою — еталонний захист картоплі, кукурудзи й овочів у рядку', noteEn: 'Soil granules with vapor phase — reference in-furrow protection' },
      { nameUk: 'Біфентрин / лямбда-цигалотрин (ґрунтова форма)', nameEn: 'Bifenthrin / lambda-cyhalothrin (soil)', groupCode: 'IRAC 3A', noteUk: 'Внесення у рядок при сівбі або садінні', noteEn: 'In-furrow application at sowing or planting' },
      { nameUk: 'Тіаметоксам / імідаклоприд / клотіанідин', nameEn: 'Thiamethoxam / imidacloprid / clothianidin', groupCode: 'IRAC 4A', noteUk: 'Протруювання бульб картоплі та насіння, пролив розсади', noteEn: 'Seed/tuber treatment and transplant root drench' },
      { nameUk: 'Хлорантраніліпрол (ґрунтове внесення)', nameEn: 'Chlorantraniliprole (soil)', groupCode: 'IRAC 28', noteUk: 'Висока ефективність проти личинок хрущів у прикореневій зоні', noteEn: 'Strong control of white grubs in the root zone' },
    ],
    insecticideControlKey: 'coleoptera',
  },

  cornBorer: {
    id: 'cornBorer',
    category: 'pests',
    nameUk: 'Стебловий кукурудзяний метелик',
    nameEn: 'European Corn Borer',
    latinName: 'Ostrinia nubilalis',
    subTypeUk: 'Лускокрилі (стеблоїд)',
    subTypeEn: 'Lepidoptera (Stalk borer)',
    riskLevel: 'high',
    descriptionUk:
      'Ключовий шкідник цукрової кукурудзи (також пошкоджує перець). Гусениці спочатку живляться у пазухах листків, а потім вгризаються в стебло, ніжку качана та сам качан, викликаючи обламування стебел і зараження фузаріозом.',
    descriptionEn:
      'Key pest of sweet corn (also attacks pepper). Larvae feed briefly in leaf whorls before boring into stalks, ear shanks, and ears, causing stalk breakage and Fusarium ear rot.',
    identificationUk: [
      'Дрібні ряди прогризених отворів («перфорація») на розгорнутих молодих листках кукурудзи.',
      'Вхідні отвори у стеблах і ніжках качанів із характерною світлою «тирсою» (екскрементами) зовні.',
      'Обламування волоті або стебла у місцях ходів; жовтувато-сіра гусениця (20–25 мм) із темною головою всередині качана чи стебла.',
    ],
    identificationEn: [
      'Rows of small "shot-hole" perforations across unfurling whorl leaves.',
      'Entry holes in stalks and ear shanks ringed with pale sawdust-like frass.',
      'Broken tassels or lodged stalks; 20–25 mm pale gray-tan caterpillar with dark head inside stalk/ear.',
    ],
    differentialTipUk:
      'Критичне вікно обробки — від початку масового відродження гусениць (викидання волоті — початок цвітіння), поки вони не вгризлися у стебло.',
    differentialTipEn:
      'Critical spray window is egg-hatch around tasseling/silking before larvae tunnel inside stalks.',
    activeIngredients: [
      { nameUk: 'Хлорантраніліпрол', nameEn: 'Chlorantraniliprole', groupCode: 'IRAC 28', noteUk: 'Найкраща тривала дія (до 21 дня) по яйцекладці й новонародженим гусеницям', noteEn: 'Top 21-day residual control on egg-hatch and young larvae' },
      { nameUk: 'Емамектин бензоат / індоксакарб', nameEn: 'Emamectin benzoate / indoxacarb', groupCode: 'IRAC 6 / 22A', noteUk: 'Потужний контроль по гусеницях у період викидання волоті', noteEn: 'Strong larval control during tasseling' },
      { nameUk: 'Спінеторам / метоксифенозид', nameEn: 'Spinetoram / methoxyfenozide', groupCode: 'IRAC 5 / 18', noteUk: 'Ефективні в ротації, безпечні для трихограми', noteEn: 'Strong rotation options compatible with Trichogramma' },
    ],
    insecticideControlKey: 'lepidoptera',
  },

  moleCricket: {
    id: 'moleCricket',
    category: 'pests',
    habitatZone: 'soil',
    nameUk: 'Вовчок звичайний (капустянка)',
    nameEn: 'European Mole Cricket',
    latinName: 'Gryllotalpa gryllotalpa',
    subTypeUk: 'Ґрунтовий поліфаг (прямокрилі)',
    subTypeEn: 'Soil polyphagous pest (Orthoptera)',
    riskLevel: 'high',
    descriptionUk:
      'Великий ґрунтовий шкідник (35–50 мм) з потужними копальними передніми ногами. Живе у верхньому шарі вологого, багатого на перегній ґрунту. Перегризає підземні частини стебел розсади, виїдає насіння, вигризає глибокі порожнини в бульбах картоплі та коренеплодах моркви й буряка.',
    descriptionEn:
      'Large soil-dwelling insect (35–50 mm) with powerful digging forelegs inhabiting moist, humus-rich soils. Cuts transplant stems below ground, consumes germinating seeds, and chews large cavities into potato tubers and root vegetables.',
    identificationUk: [
      'Характерні звивисті поверхневі ходи-валики пухкого ґрунту після поливу або дощу та круглі вхідні отвори діаметром 1–1,5 см.',
      'Раптове в’янення та випадання свіжовисадженої розсади — стебло перегризене на глибині 1–3 см під землею.',
      'Грубі вигризені дупла з нерівними краями у бульбах картоплі, коренеплодах моркви й буряка.',
      'Виявлення дорослих темно-бурих комах або личинок у гніздових камерах на глибині 10–20 см.',
    ],
    identificationEn: [
      'Distinctive raised sinuous soil ridges after rain or irrigation with 1–1.5 cm round burrow openings.',
      'Sudden wilting and collapse of freshly transplanted seedlings with stems severed 1–3 cm below ground.',
      'Large jagged cavities chewed into potato tubers, carrots, and table beets.',
      'Presence of 35–50 mm brown adults or nymphs in underground brood chambers at 10–20 cm depth.',
    ],
    differentialTipUk:
      'На відміну від дротяників, які роблять вузькі наскрізні ходи, капустянка вигризає широкі дупла і завжди залишає поверхневі валики розпушеної землі.',
    differentialTipEn:
      'Unlike wireworms that bore narrow tunnels, mole crickets chew wide cavities and leave raised surface burrows across damp beds.',
    activeIngredients: [
      { nameUk: 'Тефлутрин (гранули в ґрунт)', nameEn: 'Tefluthrin (soil granules)', groupCode: 'IRAC 3A', noteUk: 'Внесення в рядок при посіві або висадці розсади із газовою фазою в ґрунті', noteEn: 'In-furrow soil granules with protective soil-vapor halo' },
      { nameUk: 'Тіаметоксам / імідаклоприд (принади та пролив)', nameEn: 'Thiamethoxam / imidacloprid (baits & drench)', groupCode: 'IRAC 4A', noteUk: 'Протруєння принад, замочування коріння розсади або фертигація в осередках', noteEn: 'Treated baits, root dips, or targeted drip fertigation' },
      { nameUk: 'Фіпроніл / біфентрин (ґрунтове внесення)', nameEn: 'Fipronil / bifenthrin (soil)', groupCode: 'IRAC 2B / 3A', noteUk: 'Бар’єрний захист прикореневої зони у вогнищах високої чисельності', noteEn: 'Root-zone barrier treatment in high-infestation hotspots' },
    ],
    insecticideControlKey: 'coleoptera',
  },

  cutworms: {
    id: 'cutworms',
    category: 'pests',
    habitatZone: 'soil',
    nameUk: 'Підгризаючі совки (озима, оклична, іпсилон)',
    nameEn: 'Cutworms (Turnip Moth, Black Cutworm)',
    latinName: 'Agrotis segetum / Agrotis exclamationis / Agrotis ipsilon',
    subTypeUk: 'Ґрунтові лускокрилі (гусениці)',
    subTypeEn: 'Soil-dwelling Lepidoptera larvae',
    riskLevel: 'high',
    descriptionUk:
      'Небезпечні ґрунтові гусениці, що ведуть нічний спосіб життя: вдень ховаються у верхньому шарі ґрунту на глибині 2–5 см біля рослин, а вночі підгризають стебла сходів і розсади на рівні ґрунту або вигризають ямки в коренеплодах та бульбах.',
    descriptionEn:
      'Nocturnal soil-dwelling caterpillars that hide 2–5 cm deep in soil near plants during daytime and emerge at night to sever seedling stems at ground level or gouge tubers and root crops.',
    identificationUk: [
      'Свіжовисаджена розсада або сходи зрізані вночі біля самої кореневої шийки (часто зрізані листки частково затягнуті в норку).',
      'Землисто-сірі або оливково-бурі «жирні» гусениці довжиною до 40–50 мм, які при дотику миттєво скручуються в щільне кільце.',
      'Глибокі округлі виїмки у верхній частині коренеплодів моркви, буряка та бульб картоплі.',
      'Масові випади рослин на забур’янених ділянках (особливо після лободи, березки, щириці).',
    ],
    identificationEn: [
      'Seedlings or transplants cleanly severed at the soil line overnight, sometimes pulled partly into burrows.',
      'Smooth, greasy gray-brown caterpillars (up to 40–50 mm) curling tightly into a C-shape when disturbed.',
      'Deep rounded feeding pits gouged near the crowns of carrots, beets, and potato tubers.',
      'Clustered stand losses especially on weedy fields or after dense weed flushes.',
    ],
    differentialTipUk:
      'На відміну від листогризучих совок (бавовникової, капустяної), підгризаючі гусениці не сидять удень на листках — шукайте їх у ґрунті в радіусі 5–10 см від зрізаної рослини.',
    differentialTipEn:
      'Unlike foliar armyworms/bollworms, cutworms hide underground by day — dig 2–5 cm deep within 10 cm of freshly cut stems to confirm.',
    activeIngredients: [
      { nameUk: 'Тефлутрин / лямбда-цигалотрин (ґрунтове та вечірнє внесення)', nameEn: 'Tefluthrin / lambda-cyhalothrin', groupCode: 'IRAC 3A', noteUk: 'Внесення гранул у рядок або вечірнє обприскування по основі стебел і ґрунту', noteEn: 'In-furrow granules or dusk spray directed at stem bases and soil surface' },
      { nameUk: 'Хлорантраніліпрол / ціантраніліпрол', nameEn: 'Chlorantraniliprole / cyantraniliprole', groupCode: 'IRAC 28', noteUk: 'Пролив розсади, фертигація або обприскування проти молодих гусениць', noteEn: 'Transplant drench, fertigation, or foliar spray targeting young larvae' },
      { nameUk: 'Емамектин бензоат / індоксакарб', nameEn: 'Emamectin benzoate / indoxacarb', groupCode: 'IRAC 6 / 22A', noteUk: 'Вечірня обробка при виході гусениць на поверхню ґрунту', noteEn: 'Evening application when larvae surface to feed' },
    ],
    insecticideControlKey: 'lepidoptera',
  },

  rootKnotNematode: {
    id: 'rootKnotNematode',
    category: 'pests',
    habitatZone: 'soil',
    nameUk: 'Галлова та стеблова нематоди',
    nameEn: 'Root-Knot & Stem Nematodes',
    latinName: 'Meloidogyne spp. / Ditylenchus dipsaci',
    subTypeUk: 'Ґрунтові фітонематоди',
    subTypeEn: 'Soil-dwelling plant nematodes',
    riskLevel: 'high',
    descriptionUk:
      'Мікроскопічні ґрунтові черви, що паразитують на кореневій системі томата, огірка, перцю, моркви, картоплі (галлові нематоди) та у тканинах цибулі й часнику (стеблова нематода). Порушують водопостачання, викликають деформацію коренеплодів і відкривають ворота для фузаріозу.',
    descriptionEn:
      'Microscopic soil roundworms parasitizing roots of tomato, cucumber, pepper, carrot, and potato (root-knot nematodes) or bulbs of onion and garlic (stem nematode). Disrupt water uptake, deform marketable roots, and predispose crops to Fusarium.',
    identificationUk: [
      'Характерні округлі або веретеноподібні здуття — галли («вузлики») на корінні, що не знімаються руками (на відміну від бульбочок бобових).',
      'Вогнищеве пригнічення росту («лисини» на полі), хлороз та денне в’янення рослин навіть за достатньої вологості ґрунту.',
      'На моркві — розгалуження («бородатість») і горбкуватість коренеплодів, повна втрата товарності.',
      'На цибулі й часнику — потовщення й скручування пера, розтріскування донця, трухляве руйнування зубків при зберіганні.',
    ],
    identificationEn: [
      'Characteristic knotted swellings (galls) integrated directly into root tissue that do not rub off.',
      'Patchy stunting and midday wilting even in well-irrigated beds.',
      'Forked, hairy, knobby carrot roots losing marketable shape.',
      'Swollen twisted allium leaves, cracked basal plates, and mealy decay of garlic cloves in storage.',
    ],
    differentialTipUk:
      'На капусті здуття коренів частіше спричиняє кіла (суцільні м’ясисті нарости), тоді як галли нематод дрібніші, чоткоподібні й трапляються на томаті, огірку, моркві й перці.',
    differentialTipEn:
      'On brassicas large clubbed roots indicate clubroot disease, whereas nematode galls are bead-like root knots common on tomato, cucurbits, carrot, and pepper.',
    activeIngredients: [
      { nameUk: 'Флуопірам (нематицидне внесення в ґрунт / фертигація)', nameEn: 'Fluopyram (nematicide soil / drip)', groupCode: 'FRAC 7 / Nematicide', noteUk: 'Сучасне крапельне внесення перед висадкою та на старті вегетації', noteEn: 'Modern drip-irrigation nematicide applied at planting and early establishment' },
      { nameUk: 'Оксаміл / фостіазат (ґрунтове внесення)', nameEn: 'Oxamyl / fosthiazate (soil)', groupCode: 'IRAC 1A / 1B', noteUk: 'Професійний ґрунтовий контроль нематод при високій щільності популяції', noteEn: 'Professional soil nematicide control under high soil populations' },
      { nameUk: 'Paecilomyces lilacinus / Bacillus firmus (біонематициди)', nameEn: 'Purpureocillium lilacinum / Bacillus firmus', groupCode: 'Bio-nematicide', noteUk: 'Зниження запасу яєць і личинок нематод у ґрунті в інтегрованих системах', noteEn: 'Reduces nematode egg and juvenile load in integrated soil programs' },
    ],
  },
};

// ============================================================================
// WEEDS LIBRARY
// ============================================================================
const WEEDS_LIBRARY: Record<string, CropThreatEntry> = {
  chenopodium: {
    id: 'chenopodium',
    category: 'weeds',
    nameUk: 'Лобода біла',
    nameEn: 'Common Lambsquarters',
    latinName: 'Chenopodium album',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Один із найбільш конкурентних однорічних дводольних бур’янів на всіх овочевих полях. Одна рослина утворює до 100 000 насінин, які зберігають схожість у ґрунті десятиліттями. Завдяки восковому борошнистому нальоту на листках доросла лобода важко змочується післясходовими гербіцидами.',
    descriptionEn:
      'One of the most competitive annual broadleaf weeds across all vegetable fields, producing up to 100,000 long-lived seeds per plant. Waxy mealy leaf coating makes older plants hard to wet with post-emergence sprays.',
    identificationUk: [
      'Сім’ядолі вузькі, довгасті, знизу часто фіолетові; справжні листки ромбічно-яйцеподібні з зубчастим краєм.',
      'Характерний сірувато-білий борошнистий наліт на молодому листі та точці росту.',
      'Прямостояче розгалужене стебло висотою до 1–1,5 м із дрібними зеленуватими клубочками квіток.',
    ],
    identificationEn: [
      'Narrow oblong cotyledons often purplish underneath; diamond-ovate toothed true leaves.',
      'Distinctive powdery white-gray mealy coating on young leaves and growing tips.',
      'Upright branched stem up to 1–1.5 m tall with dense greenish flower clusters.',
    ],
    differentialTipUk:
      'Післясходові гербіциди працюють по лободі найкраще у фазі сім’ядоль — 2 справжніх листків; переросла лобода (> 4 листків) різко підвищує стійкість.',
    differentialTipEn:
      'Post-emergence herbicides are most effective at cotyledon to 2-leaf stage; beyond 4 leaves waxy cuticles sharply reduce uptake.',
    activeIngredients: [
      { nameUk: 'Пендиметалін / трифлуралін', nameEn: 'Pendimethalin / trifluralin', groupCode: 'HRAC 3', noteUk: 'Базовий ґрунтовий контроль до сходів / до висадки розсади', noteEn: 'Core pre-emergence / pre-transplant soil control' },
      { nameUk: 'Метрибузин / прометрин / лінурон', nameEn: 'Metribuzin / prometryn / linuron', groupCode: 'HRAC 5 / 7', noteUk: 'Висока ефективність на томаті, картоплі, моркві, селері (за регламентом культури)', noteEn: 'High efficacy on tomato, potato, carrot, celery per crop label' },
      { nameUk: 'Аклоніфен / оксифлуорфен', nameEn: 'Aclonifen / oxyfluorfen', groupCode: 'HRAC 32 / 14', noteUk: 'Надійний контроль на моркві, цибулі, картоплі, часнику', noteEn: 'Reliable control in carrot, onion, potato, garlic' },
      { nameUk: 'Фенмедифам + десмедифам + етофумезат / метамітрон', nameEn: 'Phenmedipham + ethofumesate / metamitron', groupCode: 'HRAC 5 + 15', noteUk: 'Стандарт для столового буряка у фазі сім’ядоль лободи', noteEn: 'Table beet standard timed at weed cotyledons' },
    ],
    weedKeywords: ['лобода', 'лобода біла'],
  },

  amaranthus: {
    id: 'amaranthus',
    category: 'weeds',
    nameUk: 'Щириця звичайна (запрокинута)',
    nameEn: 'Redroot Pigweed',
    latinName: 'Amaranthus retroflexus',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Теплолюбний швидкорослий бур’ян, що масово проростає кількома хвилями після поливів і дощів із травня до серпня. Швидко випереджає овочеві культури, затінює посіви та споживає величезну кількість азоту й вологи.',
    descriptionEn:
      'Heat-loving fast-growing weed emerging in multiple flushes after rains and irrigation from May through August, rapidly overtopping vegetables and depleting nitrogen and moisture.',
    identificationUk: [
      'Червонувато-рожеве підсім’ядольне колінце та рожевий корінь на стадії сходів.',
      'Сім’ядолі довгасті, червонуваті знизу; листки ромбічно-овальні з чіткими світлими жилками зі споду.',
      'Стебло густо опушене, світло-зелене або червонувате; суцвіття — щільна колюча зеленувата волоть на верхівці.',
    ],
    identificationEn: [
      'Reddish-pink hypocotyl stem and pink taproot at seedling stage.',
      'Oblong cotyledons purplish underneath; oval-diamond leaves with prominent pale underside veins.',
      'Hairy upright stem topped by dense bristly greenish flower spikes.',
    ],
    differentialTipUk:
      'Щириця проростає пізніше за лободу (при прогріванні ґрунту вище +15 °C), тому часто дає «другу хвилю» після ослаблення ґрунтового екрана.',
    differentialTipEn:
      'Pigweed germinates warmer (>15 °C) than lambsquarters, often creating a second flush as soil residuals fade.',
    activeIngredients: [
      { nameUk: 'С-метолахлор / диметенамід-П', nameEn: 'S-metolachlor / dimethenamid-P', groupCode: 'HRAC 15', noteUk: 'Стримує дрібнонасінну щирицю в ґрунтовому екрані', noteEn: 'Suppresses small-seeded pigweed in soil residual programs' },
      { nameUk: 'Метрибузин / римсульфурон', nameEn: 'Metribuzin / rimsulfuron', groupCode: 'HRAC 5 / 2', noteUk: 'Висока ефективність на томаті, картоплі, кукурудзі', noteEn: 'High efficacy in tomato, potato, and corn' },
      { nameUk: 'Пендиметалін / аклоніфен / оксифлуорфен', nameEn: 'Pendimethalin / aclonifen / oxyfluorfen', groupCode: 'HRAC 3 / 32 / 14', noteUk: 'Досходовий та дробний післясходовий контроль на цибулі, моркві, капусті', noteEn: 'Pre-emergence and split post control in onion, carrot, cabbage' },
      { nameUk: 'Метазолахлор / напропамід / кломазон', nameEn: 'Metazachlor / napropamide / clomazone', groupCode: 'HRAC 15 / 13', noteUk: 'Ефективні на капусті та овочевих культурах за регламентом', noteEn: 'Effective in cabbage and labeled vegetable crops' },
    ],
    weedKeywords: ['щириця'],
  },

  echinochloa: {
    id: 'echinochloa',
    category: 'weeds',
    nameUk: 'Просо куряче (плоскуха)',
    nameEn: 'Barnyardgrass',
    latinName: 'Echinochloa crus-galli',
    subTypeUk: 'Однорічний злаковий',
    subTypeEn: 'Annual grass',
    riskLevel: 'high',
    descriptionUk:
      'Головний однорічний злаковий бур’ян зрошуваних овочевих полів. Потужно кущиться на родючих вологих ґрунтах, забирає вологу й живлення, ускладнює збирання врожаю. Сходить кількома хвилями протягом усього літа.',
    descriptionEn:
      'Primary annual grass weed of irrigated vegetable fields. Tillers aggressively on fertile moist soils, competes fiercely for water and nutrients, and emerges in multiple summer flushes.',
    identificationUk: [
      'Сплющена біля основи листкова піхва, часто з червонувато-фіолетовим відтінком.',
      'Головна ознака: повна відсутність язичка (лігули) та вушок у місці переходу листка в піхву!',
      'Широка плоска листкова пластинка з чіткою білою центральною жилкою.',
      'Волоть зелена або фіолетова, однобічна, з грубими колосками.',
    ],
    identificationEn: [
      'Flattened lower leaf sheath, frequently tinted reddish-purple at the base.',
      'Key hallmark: complete absence of both ligule and auricles at the collar!',
      'Broad flat leaf blades with a crisp white midrib.',
      'Coarse green-to-purplish panicle seedhead.',
    ],
    differentialTipUk:
      'Відігніть листок від стебла: у курячого проса немає ні язичка, ні волосків у місці кріплення (на відміну від мишію, де є віночок волосків).',
    differentialTipEn:
      'Pull back the leaf collar: barnyardgrass has no ligule or hairs at all, unlike foxtails which have a fringe of hairs.',
    activeIngredients: [
      { nameUk: 'С-метолахлор / пендиметалін / пропізохлор', nameEn: 'S-metolachlor / pendimethalin / propisochlor', groupCode: 'HRAC 15 / 3', noteUk: 'Ґрунтовий екран проти першої та другої хвилі злаків', noteEn: 'Soil residual barrier against early and mid-season flushes' },
      { nameUk: 'Флуазифоп-П-бутил / хізалофоп-П-етил / пропахізафоп', nameEn: 'Fluazifop-P-butyl / quizalofop-P-ethyl / propaquizafop', groupCode: 'HRAC 1', noteUk: 'Селективні грамініциди для всіх дводольних овочевих (фаза 2–4 листків бур’яну)', noteEn: 'Selective post-emergence grass herbicides for all broadleaf vegetables (2–4 leaf stage)' },
      { nameUk: 'Клетодим / циклоксидим', nameEn: 'Clethodim / cycloxydim', groupCode: 'HRAC 1', noteUk: 'Потужні грамініциди класу ДІМ для ротації та контролю перерослого проса', noteEn: 'Potent DIM graminicides for rotation and larger barnyardgrass' },
      { nameUk: 'Нікосульфурон / римсульфурон (на кукурудзі)', nameEn: 'Nicosulfuron / rimsulfuron (corn)', groupCode: 'HRAC 2', noteUk: 'Селективний післясходовий контроль на цукровій кукурудзі', noteEn: 'Selective post-emergence grass control in sweet corn' },
    ],
    weedKeywords: ['просо куряче', 'плоскуха', 'куряче просо'],
  },

  setaria: {
    id: 'setaria',
    category: 'weeds',
    nameUk: 'Мишій сизий і зелений',
    nameEn: 'Yellow & Green Foxtail',
    latinName: 'Setaria pumila / Setaria viridis',
    subTypeUk: 'Однорічний злаковий',
    subTypeEn: 'Annual grass',
    riskLevel: 'high',
    descriptionUk:
      'Поширені однорічні злакові бур’яни, які рясно засмічують посіви моркви, цибулі, буряка, картоплі, томата й кукурудзи. Добре переносять посуху та швидко утворюють «щітку» в міжряддях і рядках.',
    descriptionEn:
      'Widespread annual grass weeds heavily infesting carrot, onion, beet, potato, tomato, and corn fields. Drought-tolerant and quick to form dense mats inside rows.',
    identificationUk: [
      'Замість плівчастого язичка у місці кріплення листка розташований чіткий ряд дрібних білих волосків.',
      'У мишію сизого біля основи листка помітні довгі м’які волоски; суцвіття — щільний циліндричний «колосок» із рудуватими щетинками.',
      'У мишію зеленого листя голе, а колосок зелений із м’якими щетинками.',
    ],
    identificationEn: [
      'Collar features a distinct fringe of short white hairs instead of a membranous ligule.',
      'Yellow foxtail has long wispy hairs near the leaf base and a dense cylindrical reddish-bristled seedhead.',
      'Green foxtail has hairless blades and a soft green bristled spike.',
    ],
    differentialTipUk:
      'Обробляйте грамініцидами у фазі 2–5 листків мишію до початку кущіння — після викидання колоска ефективність різко падає.',
    differentialTipEn:
      'Spray graminicides at the 2–5 leaf stage prior to tillering; efficacy drops sharply once seedheads emerge.',
    activeIngredients: [
      { nameUk: 'Флуазифоп-П-бутил / хізалофоп-П-етил', nameEn: 'Fluazifop-P-butyl / quizalofop-P-ethyl', groupCode: 'HRAC 1', noteUk: 'Селективне знищення на всіх дводольних овочах без шкоди для культури', noteEn: 'Selective post-emergence control across all broadleaf vegetables' },
      { nameUk: 'Клетодим / циклоксидим', nameEn: 'Clethodim / cycloxydim', groupCode: 'HRAC 1', noteUk: 'Стабільна ефективність навіть за посушливої погоди', noteEn: 'Consistent efficacy even in dry conditions' },
      { nameUk: 'С-метолахлор / пендиметалін / трифлуралін', nameEn: 'S-metolachlor / pendimethalin / trifluralin', groupCode: 'HRAC 15 / 3', noteUk: 'Ґрунтовий контроль сходів мишію', noteEn: 'Pre-emergence soil control of germinating foxtail' },
    ],
    weedKeywords: ['мишій'],
  },

  solanumNigrum: {
    id: 'solanumNigrum',
    category: 'weeds',
    nameUk: 'Паслін чорний',
    nameEn: 'Black Nightshade',
    latinName: 'Solanum nigrum',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Один із найпроблемніших бур’янів на томаті, перці, баклажані, картоплі та інших овочах. Належить до родини пасльонових, тому стійкий до більшості гербіцидів на пасльонових культурах і додатково є резерватором фітофторозу, колорадського жука й вірусів.',
    descriptionEn:
      'One of the toughest weeds in tomato, pepper, eggplant, potato, and vegetables. Being solanaceous itself, it tolerates many tomato/potato herbicides and acts as an alternate host for late blight, Colorado potato beetle, and viruses.',
    identificationUk: [
      'Сім’ядолі дрібні, яйцеподібно-загострені; молоді сходи дуже схожі на сходи перцю чи томата.',
      'Листки темно-зелені, яйцеподібні, з хвилясто-виїмчастим краєм; нижній бік часто фіолетовий.',
      'Дрібні білі зірчасті квітки з жовтою серединкою; плоди — кулясті ягоди, спочатку зелені, згодом блискучо-чорні (отруйні).',
    ],
    identificationEn: [
      'Small pointed-ovate cotyledons; seedlings closely resemble pepper or tomato.',
      'Dark green ovate leaves with wavy/toothed margins, often purplish underneath.',
      'Small white star-shaped flowers with yellow centers producing glossy green-to-black berries.',
    ],
    differentialTipUk:
      'Не допускайте переростання пасльону: ґрунтові препарати на основі с-метолахлору, тербутилазину, пендиметаліну або оксифлуорфену (залежно від культури) працюють найкраще до сходів.',
    differentialTipEn:
      'Prevent establishment pre-emergence using labeled s-metolachlor, terbuthylazine, pendimethalin, or oxyfluorfen depending on the crop.',
    activeIngredients: [
      { nameUk: 'С-метолахлор + тербутилазин / просульфокарб', nameEn: 'S-metolachlor + terbuthylazine / prosulfocarb', groupCode: 'HRAC 15 + 5 / 15', noteUk: 'Сильний ґрунтовий контроль на розсадних томатах, картоплі й кукурудзі', noteEn: 'Strong soil control on transplanted tomato, potato, and corn' },
      { nameUk: 'Оксифлуорфен / аклоніфен', nameEn: 'Oxyfluorfen / aclonifen', groupCode: 'HRAC 14 / 32', noteUk: 'Висока ефективність на цибулі, часнику, моркві й картоплі', noteEn: 'High efficacy in onion, garlic, carrot, and potato' },
      { nameUk: 'Римсульфурон / мезотріон', nameEn: 'Rimsulfuron / mesotrione', groupCode: 'HRAC 2 / 27', noteUk: 'Контроль пасльону на кукурудзі (мезотріон — один із найкращих)', noteEn: 'Effective nightshade control in corn (mesotrione excels)' },
      { nameUk: 'Пендиметалін / флурохлоридон', nameEn: 'Pendimethalin / flurochloridone', groupCode: 'HRAC 3 / 12', noteUk: 'Часткове стримування сходів у ґрунтових схемах', noteEn: 'Soil-applied suppression in pre-emergence programs' },
    ],
    weedKeywords: ['паслін чорний', 'паслін'],
  },

  ambrosia: {
    id: 'ambrosia',
    category: 'weeds',
    nameUk: 'Амброзія полинолиста',
    nameEn: 'Common Ragweed',
    latinName: 'Ambrosia artemisiifolia',
    subTypeUk: 'Карантинний однорічний дводольний',
    subTypeEn: 'Invasive annual broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Агресивний карантинний бур’ян, який висушує ґрунт, формує потужну надземну масу і затінює овочеві культури. Потужна коренева система проникає на глибину до 4 м, а пилок є сильним алергеном.',
    descriptionEn:
      'Aggressive invasive annual broadleaf that depletes deep soil moisture, forms dense canopies shading vegetables, and produces highly allergenic pollen.',
    identificationUk: [
      'Сім’ядолі округлі, м’ясисті, часто з темними цяточками по краю.',
      'Справжні листки глибоко перисторозсічені, зверху темно-зелені, знизу світліші з легким опушенням — нагадують листя чорнобривців або полину, але без різкого полинового запаху.',
      'Стебло прямостояче, шорстко-опушене, сильно розгалужене.',
    ],
    identificationEn: [
      'Thick rounded cotyledons often with dark edge flecks.',
      'Deeply lobed fern-like leaves, dark green above and paler/hairy beneath, lacking wormwood odor.',
      'Upright hairy, heavily branched stem.',
    ],
    differentialTipUk:
      'Амброзія чутлива лише у фазі сім’ядоль — 2 справжніх листків; на культурах із вузьким вибором гербіцидів обов’язково поєднуйте ґрунтовий захист із міжрядними культиваціями.',
    differentialTipEn:
      'Ragweed is only vulnerable at cotyledon to 2-leaf stage; combine soil residuals with inter-row cultivation on sensitive vegetables.',
    activeIngredients: [
      { nameUk: 'Аклоніфен / флурохлоридон / прометрин', nameEn: 'Aclonifen / flurochloridone / prometryn', groupCode: 'HRAC 32 / 12 / 5', noteUk: 'Сильний ґрунтовий контроль на моркві, картоплі, селері, цибулі', noteEn: 'Strong soil control in carrot, potato, celery, onion' },
      { nameUk: 'Метрибузин / с-метолахлор + тербутилазин', nameEn: 'Metribuzin / s-metolachlor + terbuthylazine', groupCode: 'HRAC 5 / 15 + 5', noteUk: 'Контроль на томаті, картоплі, кукурудзі', noteEn: 'Effective in tomato, potato, and corn' },
      { nameUk: 'Клопіралід', nameEn: 'Clopyralid', groupCode: 'HRAC 4', noteUk: 'Селективний післясходовий контроль на капусті, буряку, цибулі, кукурудзі', noteEn: 'Selective post-emergence control in cabbage, beet, onion, corn' },
      { nameUk: 'Мезотріон / темботріон (на кукурудзі)', nameEn: 'Mesotrione / tembotrione (corn)', groupCode: 'HRAC 27', noteUk: 'Надійне знищення на цукровій кукурудзі', noteEn: 'Reliable control in sweet corn' },
    ],
    weedKeywords: ['амброзія'],
  },

  galinsoga: {
    id: 'galinsoga',
    category: 'weeds',
    nameUk: 'Галінсога дрібноквіткова («американка»)',
    nameEn: 'Smallflower Galinsoga',
    latinName: 'Galinsoga parviflora',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Один із найпоширеніших бур’янів на зрошуваних родючих овочевих ґрунтах. За сезон дає 2–3 покоління, починає цвісти вже через 30 днів після сходів, а навіть вирвані й залишені на вологому ґрунті рослини здатні повторно вкорінюватися.',
    descriptionEn:
      'Ubiquitous weed of fertile irrigated vegetable ground. Completes 2–3 generations/season, flowers within 30 days of emergence, and uprooted plants easily re-root on damp soil.',
    identificationUk: [
      'Сім’ядолі дрібні, лопаткоподібні з виїмкою на верхівці.',
      'Листки супротивні, світло-зелені, яйцеподібно-загострені з трьома чіткими жилками та дрібнозубчастим краєм.',
      'Дрібні суцвіття-кошики (4–5 мм) із жовтою серединкою та 5 крихітними білими пелюстками.',
    ],
    identificationEn: [
      'Small notched spatulate cotyledons.',
      'Opposite pale-green pointed ovate leaves with 3 prominent veins and finely toothed edges.',
      'Tiny 4–5 mm daisy-like flower heads with yellow centers and 5 miniature white petals.',
    ],
    differentialTipUk:
      'Галінсога стійка до трифлураліну й частково до пендиметаліну — проти неї обов’язково включайте с-метолахлор, метрибузин, аклоніфен, лінурон або метазахлор.',
    differentialTipEn:
      'Galinsoga resists trifluralin — include s-metolachlor, metribuzin, aclonifen, linuron, or metazachlor per crop.',
    activeIngredients: [
      { nameUk: 'Метрибузин / прометрин / лінурон', nameEn: 'Metribuzin / prometryn / linuron', groupCode: 'HRAC 5 / 7', noteUk: 'Висока ефективність на томаті, картоплі, моркві, селері', noteEn: 'High efficacy in tomato, potato, carrot, celery' },
      { nameUk: 'С-метолахлор / метазахлор / кломазон', nameEn: 'S-metolachlor / metazachlor / clomazone', groupCode: 'HRAC 15 / 13', noteUk: 'Ґрунтовий захист на капусті, гарбузових, томаті, перці', noteEn: 'Soil protection in cabbage, cucurbits, tomato, pepper' },
      { nameUk: 'Аклоніфен / оксифлуорфен', nameEn: 'Aclonifen / oxyfluorfen', groupCode: 'HRAC 32 / 14', noteUk: 'Надійний контроль на цибулі, моркві, часнику', noteEn: 'Reliable control in onion, carrot, garlic' },
      { nameUk: 'Клопіралід / метамітрон', nameEn: 'Clopyralid / metamitron', groupCode: 'HRAC 4 / 5', noteUk: 'Контроль на капусті та столовому буряку', noteEn: 'Control in cabbage and table beet' },
    ],
    weedKeywords: ['галінсога'],
  },

  portulaca: {
    id: 'portulaca',
    category: 'weeds',
    nameUk: 'Портулак городній',
    nameEn: 'Common Purslane',
    latinName: 'Portulaca oleracea',
    subTypeUk: 'Однорічний сукулентний дводольний',
    subTypeEn: 'Annual succulent broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Сланкий м’ясистий бур’ян, справжній бич південних і зрошуваних овочевих господарств. Легко витримує спеку, утворює суцільний килим, а зрізані культиватором фрагменти стебел швидко вкорінюються після поливу.',
    descriptionEn:
      'Prostrate fleshy succulent weed notorious on warm irrigated vegetable farms. Thrives in intense heat, forms dense mats, and cut stem fragments rapidly re-root after irrigation.',
    identificationUk: [
      'Сланкі гладкі червонувато-бурі соковиті стебла, що розходяться променями від кореня.',
      'Товсті м’ясисті обернено-яйцеподібні блискучі листки, що накопичують воду.',
      'Дрібні жовті квітки, які розкриваються лише в сонячну погоду, і коробочки з тисячами чорних насінин.',
    ],
    identificationEn: [
      'Prostrate smooth reddish-brown fleshy stems radiating flat across soil.',
      'Thick glossy wedge-shaped succulent leaves storing water.',
      'Tiny yellow flowers opening in sunlight, producing capsules packed with black seeds.',
    ],
    differentialTipUk:
      'Товстий восковий шар м’ясистого листя погано пропускає післясходові препарати — найнадійніше знищувати портулак ґрунтовими гербіцидами до його сходів.',
    differentialTipEn:
      'Thick waxy succulent leaves resist post-emergence sprays — pre-emergence soil herbicides provide the most reliable control.',
    activeIngredients: [
      { nameUk: 'Пендиметалін / кломазон / аклоніфен', nameEn: 'Pendimethalin / clomazone / aclonifen', groupCode: 'HRAC 3 / 13 / 32', noteUk: 'Сильний ґрунтовий бар’єр на цибулі, моркві, капусті, гарбузових, томаті', noteEn: 'Strong soil barrier across onion, carrot, cabbage, cucurbits, tomato' },
      { nameUk: 'Метрибузин / прометрин / лінурон', nameEn: 'Metribuzin / prometryn / linuron', groupCode: 'HRAC 5 / 7', noteUk: 'Висока ефективність по сходах і до сходів на томаті, картоплі, моркві', noteEn: 'High pre- and early-post efficacy in tomato, potato, carrot' },
      { nameUk: 'Оксифлуорфен', nameEn: 'Oxyfluorfen', groupCode: 'HRAC 14', noteUk: 'Швидке контактне спалювання сходів портулаку на цибулі та часнику', noteEn: 'Fast contact burn-down of young purslane in onion and garlic' },
      { nameUk: 'Етофумезат + фенмедифам (на буряку)', nameEn: 'Ethofumesate + phenmedipham (beet)', groupCode: 'HRAC 15 + 5', noteUk: 'Контроль у фазі сім’ядоль на столовому буряку', noteEn: 'Cotyledon-stage control in table beets' },
    ],
    weedKeywords: ['портулак'],
  },

  elymus: {
    id: 'elymus',
    category: 'weeds',
    nameUk: 'Пирій повзучий',
    nameEn: 'Quackgrass (Couch Grass)',
    latinName: 'Elymus repens',
    subTypeUk: 'Багаторічний кореневищний злак',
    subTypeEn: 'Perennial rhizomatous grass',
    riskLevel: 'high',
    descriptionUk:
      'Злісний багаторічний злаковий бур’ян із потужною мережею підземних білих кореневищ. Не лише забирає вологу й живлення, а й фізично проколює бульби картоплі та коренеплоди моркви й буряка, а також приваблює дротяників.',
    descriptionEn:
      'Aggressive perennial grass spreading via dense white underground rhizomes. Pierces potato tubers and root crops, depletes moisture, and serves as a preferred breeding habitat for wireworms.',
    identificationUk: [
      'Білі гострі підземні кореневища на глибині 5–15 см із вузлами, кожен із яких дає новий пагін.',
      'Характерні гострі «вушка» біля основи листкової пластинки, що щільно охоплюють стебло.',
      'Листя плоске, шорстке зверху, сизувато-зелене; суцвіття — дворядний колос, схожий на тонку пшеницю.',
    ],
    identificationEn: [
      'Sharp white underground rhizomes at 5–15 cm depth sprouting from every node.',
      'Distinctive clasping claw-like auricles wrapping tightly around the stem collar.',
      'Flat rough bluish-green blades and slender wheat-like seed spikes.',
    ],
    differentialTipUk:
      'Ґрунтові гербіциди не знищують кореневища пирію! Використовуйте системні післясходові грамініциди (вища норма по висоті пирію 10–15 см) або гліфосат восени по стерні попередника.',
    differentialTipEn:
      'Soil residuals do not kill rhizomes! Use full-rate systemic graminicides at 10–15 cm shoot height or autumn pre-crop glyphosate.',
    activeIngredients: [
      { nameUk: 'Флуазифоп-П-бутил / хізалофоп-П-етил / пропахізафоп', nameEn: 'Fluazifop-P-butyl / quizalofop-P-ethyl / propaquizafop', groupCode: 'HRAC 1', noteUk: 'Проникають у кореневища й знищують пирій у посівах усіх дводольних овочів (висота 10–15 см)', noteEn: 'Translocate into rhizomes across all broadleaf vegetables (10–15 cm height)' },
      { nameUk: 'Клетодим / циклоксидим', nameEn: 'Clethodim / cycloxydim', groupCode: 'HRAC 1', noteUk: 'Висока ефективність по багаторічних злаках у ротації', noteEn: 'High efficacy on perennial grasses in rotation' },
      { nameUk: 'Гліфосат (до сівби / восени після попередника)', nameEn: 'Glyphosate (pre-plant / autumn)', groupCode: 'HRAC 9', noteUk: 'Найефективніше очищення поля до закладання овочів', noteEn: 'Most thorough field clean-up prior to vegetable cropping' },
      { nameUk: 'Нікосульфурон / римсульфурон (на кукурудзі)', nameEn: 'Nicosulfuron / rimsulfuron (corn)', groupCode: 'HRAC 2', noteUk: 'Післясходове стримування пирію на кукурудзі', noteEn: 'Post-emergence suppression in sweet corn' },
    ],
    weedKeywords: ['пирій', 'гумай'],
  },

  cirsium: {
    id: 'cirsium',
    category: 'weeds',
    nameUk: 'Осот рожевий та жовтий',
    nameEn: 'Canada Thistle & Perennial Sowthistle',
    latinName: 'Cirsium arvense / Sonchus arvensis',
    subTypeUk: 'Багаторічний коренепаростковий',
    subTypeEn: 'Perennial creeping broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Глибококореневі багаторічні бур’яни, що формують вогнища й швидко розростаються після дискування чи фрезерування (кожен відрізок кореня дає нову розетку). Різко знижують урожайність і заважають ручному збиранню овочів.',
    descriptionEn:
      'Deep-rooted creeping perennials forming dense patches that multiply when tillage chops roots. Severely reduce yields and hinder hand harvesting.',
    identificationUk: [
      'Щільна прикоренева розетка видовжених хвилястих листків із колючими зубцями по краях.',
      'У осоту жовтого при зламі листка або стебла виділяється білий молочний сік; квітки яскраво-жовті.',
      'У осоту рожевого молочного соку немає, а суцвіття лілово-рожеві.',
    ],
    identificationEn: [
      'Basal rosettes of wavy elongated leaves lined with prickly spines.',
      'Perennial sowthistle exudes white milky latex when broken and bears bright yellow flowers.',
      'Canada thistle lacks milky sap and produces lavender-pink flower heads.',
    ],
    differentialTipUk:
      'Оптимальна фаза для післясходового контролю — сформована розетка (10–20 см) перед стеблуванням, коли потік асимілятів іде в корені.',
    differentialTipEn:
      'Best control timing is well-formed rosettes (10–20 cm) before bolting when assimilates flow down to roots.',
    activeIngredients: [
      { nameUk: 'Клопіралід', nameEn: 'Clopyralid', groupCode: 'HRAC 4', noteUk: 'Селективний системний стандарт проти осотів на капусті, буряку, цибулі, часнику, кукурудзі', noteEn: 'Selective systemic standard against thistles in cabbage, beet, onion, garlic, corn' },
      { nameUk: 'Гліфосат (осіння підготовка поля / до сходів)', nameEn: 'Glyphosate (autumn / pre-plant)', groupCode: 'HRAC 9', noteUk: 'Найкращий спосіб зачистити поле від вогнищ осоту до посадки пасльонових і гарбузових', noteEn: 'Best way to clean patches prior to solanaceous or cucurbit crops' },
      { nameUk: 'Мезотріон / дикамба (на кукурудзі)', nameEn: 'Mesotrione / dicamba (corn)', groupCode: 'HRAC 27 / 4', noteUk: 'Ефективне пригнічення осотів у посівах цукрової кукурудзи', noteEn: 'Effective suppression in sweet corn' },
    ],
    weedKeywords: ['осот'],
  },

  capsellaStellaria: {
    id: 'capsellaStellaria',
    category: 'weeds',
    nameUk: 'Грицики звичайні та зірочник середній (мокриця)',
    nameEn: 'Shepherd’s-Purse & Common Chickweed',
    latinName: 'Capsella bursa-pastoris / Stellaria media',
    subTypeUk: 'Холодостійкі однорічні дводольні',
    subTypeEn: 'Cool-season annual broadleaves',
    riskLevel: 'medium',
    descriptionUk:
      'Ранньовесняні та озимі бур’яни, які починають рости вже при +2…+4 °C. Особливо шкодять ранній капусті, озимому часнику й цибулі, моркві, салату й селері — швидко утворюють щільний килим і створюють вологу мікрозону для сірої та білої гнилей.',
    descriptionEn:
      'Cool-season annuals germinating at +2–4 °C. Especially troublesome in early cabbage, winter garlic/onion, carrot, lettuce, and celery, forming dense damp mats that promote Botrytis and Sclerotinia.',
    identificationUk: [
      'Грицики: прикоренева розетка перисторозсічених листків, дрібні білі хрестоцвіті квітки та плоди-стручечки у формі трикутних «сердечок».',
      'Зірочник (мокриця): сланкі ніжні стебла з однією смужкою волосків уздовж стебла, супротивні дрібні яйцеподібні листки та крихітні білі квітки-«зірочки».',
      'Масово розвиваються в прохолодну вологу весну й осінь.',
    ],
    identificationEn: [
      'Shepherd’s-purse: basal rosette of lobed leaves, tiny white 4-petal flowers, and heart-shaped triangular seed pods.',
      'Chickweed: sprawling tender stems with a single line of hairs along one side, opposite small ovate leaves, and tiny white star-like flowers.',
      'Thrives in cool, damp spring and autumn weather.',
    ],
    differentialTipUk:
      'Грицики є рослиною-господарем для кіли капусти та хрестоцвітих блішок — своєчасне знищення в посівах капусти критично важливе.',
    differentialTipEn:
      'Shepherd’s-purse hosts brassica clubroot and flea beetles — early removal in cabbage is essential.',
    activeIngredients: [
      { nameUk: 'Пендиметалін / кломазон / метазахлор', nameEn: 'Pendimethalin / clomazone / metazachlor', groupCode: 'HRAC 3 / 13 / 15', noteUk: 'Висока ефективність у ранньовесняних ґрунтових обробках', noteEn: 'High efficacy in early-spring soil applications' },
      { nameUk: 'Метрибузин / лінурон / прометрин', nameEn: 'Metribuzin / linuron / prometryn', groupCode: 'HRAC 5 / 7', noteUk: 'Надійний контроль на моркві, картоплі, томаті, селері', noteEn: 'Reliable control in carrot, potato, tomato, celery' },
      { nameUk: 'Аклоніфен / оксифлуорфен', nameEn: 'Aclonifen / oxyfluorfen', groupCode: 'HRAC 32 / 14', noteUk: 'Ефективні на цибулі, часнику й моркві', noteEn: 'Effective in onion, garlic, and carrot' },
    ],
    weedKeywords: ['грицики', 'зірочник'],
  },

  convolvulus: {
    id: 'convolvulus',
    category: 'weeds',
    nameUk: 'Берізка польова',
    nameEn: 'Field Bindweed',
    latinName: 'Convolvulus arvensis',
    subTypeUk: 'Багаторічний виткий дводольний',
    subTypeEn: 'Perennial vining broadleaf',
    riskLevel: 'high',
    descriptionUk:
      'Один із найстійкіших багаторічних бур’янів із кореневою системою глибиною до 3–5 м. Обвиває стебла томата, перцю, кукурудзи, баклажана й цибулі, притискає рослини до землі та не піддається більшості ґрунтових гербіцидів.',
    descriptionEn:
      'One of the hardest-to-control perennial weeds with roots reaching 3–5 m deep. Twines around tomato, pepper, corn, eggplant, and onion plants, pulling them down and tolerating most soil residuals.',
    identificationUk: [
      'Тонкі виткі стебла, що закручуються проти годинникової стрілки навколо культурних рослин або стеляться по землі.',
      'Листки списоподібні або стрілоподібні, гладкі, темно-зелені.',
      'Воронкоподібні білі або блідо-рожеві квітки («грамофончики») діаметром 2–2,5 см.',
    ],
    identificationEn: [
      'Slender twining vines coiling around crop stems or carpeting soil.',
      'Smooth arrowhead- or spear-shaped dark green leaves.',
      'Funnel-shaped white to pale pink morning-glory-like flowers (2–2.5 cm wide).',
    ],
    differentialTipUk:
      'Ґрунтові гербіциди не контролюють берізку з кореневих паростків — головна стратегія полягає в осінній обробці гліфосатом + 2,4-Д / дикамбою по стерні попередника (фаза бутонізації–цвітіння).',
    differentialTipEn:
      'Soil residuals cannot stop bindweed from perennial roots — target it post-harvest in the preceding crop using autumn glyphosate + auxin sprays.',
    activeIngredients: [
      { nameUk: 'Гліфосат (+ 2,4-Д / дикамба в попереднику)', nameEn: 'Glyphosate (+ 2,4-D / dicamba pre-crop)', groupCode: 'HRAC 9 + 4', noteUk: 'Базове системне викорінення восени після збирання зернових перед овочами', noteEn: 'Primary systemic eradication in autumn stubble prior to vegetables' },
      { nameUk: 'Флуроксипір / дикамба (на кукурудзі та цибулі за регламентом)', nameEn: 'Fluroxypyr / dicamba (labeled corn/onion)', groupCode: 'HRAC 4', noteUk: 'Стримування надземної маси в посівах кукурудзи й цибулі', noteEn: 'In-season vine suppression where labeled on corn and onion' },
      { nameUk: 'Оксифлуорфен (припікання сходів)', nameEn: 'Oxyfluorfen (burn-down)', groupCode: 'HRAC 14', noteUk: 'Контактне пригнічення молодих пагонів на цибулі й часнику', noteEn: 'Contact burn-down of young shoots in onion and garlic' },
    ],
    weedKeywords: ['берізка'],
  },

  polygonumGalium: {
    id: 'polygonumGalium',
    category: 'weeds',
    nameUk: 'Гірчаки та підмаренник чіпкий',
    nameEn: 'Smartweeds, Wild Buckwheat & Cleavers',
    latinName: 'Polygonum spp. / Fallopia convolvulus / Galium aparine',
    subTypeUk: 'Однорічні дводольні',
    subTypeEn: 'Annual broadleaves',
    riskLevel: 'medium',
    descriptionUk:
      'Витривалі однорічні бур’яни, які рано проростають навесні, швидко обплітають молоді овочеві рослини (особливо цибулю, моркву, буряк, капусту й картоплю) та ускладнюють догляд і механізоване збирання.',
    descriptionEn:
      'Hardy cool-to-warm season annual broadleaves that germinate early, tangle around young onion, carrot, beet, cabbage, and potato plants, and interfere with harvest.',
    identificationUk: [
      'Гірчак березковидний: в’юнкі стебла зі стрілоподібними листками (на відміну від берізки польової, квітки дрібні зеленуваті, а корінь стрижневий однорічний).',
      'Гірчак почечуйний: ланцетні листки з характерною темною підковоподібною плямою в центрі та плівчастим розтрубом біля вузла.',
      'Підмаренник чіпкий: чотиригранне шорстке стебло з мутовками по 6–8 вузьких листків, які легко чіпляються до одягу.',
    ],
    identificationEn: [
      'Wild buckwheat: twining annual vine with heart/arrow-shaped leaves and tiny greenish flowers (unlike perennial bindweed).',
      'Ladysthumb: lance-shaped leaves with a dark thumbprint blotch and papery sheath (ocrea) at stem nodes.',
      'Cleavers: square rough clinging stems with whorls of 6–8 narrow leaves that stick to clothing.',
    ],
    differentialTipUk:
      'Гірчак березковидний легко сплутати з берізкою польовою: потягніть рослину — однорічний гірчак має тонкий стрижневий корінь і легко знищується у фазі 2–4 листків.',
    differentialTipEn:
      'Distinguish wild buckwheat from field bindweed by pulling a seedling: wild buckwheat has a shallow annual taproot and is controlled at 2–4 leaves.',
    activeIngredients: [
      { nameUk: 'Пендиметалін / просульфокарб / кломазон', nameEn: 'Pendimethalin / prosulfocarb / clomazone', groupCode: 'HRAC 3 / 15 / 13', noteUk: 'Висока ґрунтова ефективність проти підмаренника чіпкого та гірчаків', noteEn: 'Strong soil activity against cleavers and smartweeds' },
      { nameUk: 'Аклоніфен / оксифлуорфен / прометрин', nameEn: 'Aclonifen / oxyfluorfen / prometryn', groupCode: 'HRAC 32 / 14 / 5', noteUk: 'Контроль на моркві, цибулі, картоплі, часнику', noteEn: 'Effective in carrot, onion, potato, garlic' },
      { nameUk: 'Фенмедифам + етофумезат / трифлусульфурон (на буряку)', nameEn: 'Phenmedipham + ethofumesate / triflusulfuron (beet)', groupCode: 'HRAC 15+5 / 2', noteUk: 'Післясходовий контроль на столовому буряку', noteEn: 'Post-emergence control in table beet' },
      { nameUk: 'Флуроксипір / мезотріон', nameEn: 'Fluroxypyr / mesotrione', groupCode: 'HRAC 4 / 27', noteUk: 'Надійний післясходовий контроль підмаренника й гірчаків на кукурудзі та цибулі', noteEn: 'Reliable post-emergence control in corn and onion' },
    ],
    weedKeywords: ['гірчак', 'підмаренник', 'спориш'],
  },

  mustardRadish: {
    id: 'mustardRadish',
    category: 'weeds',
    nameUk: 'Гірчиця польова, редька дика та талабан',
    nameEn: 'Wild Mustard, Wild Radish & Field Pennycress',
    latinName: 'Sinapis arvensis / Raphanus raphanistrum / Thlaspi arvense',
    subTypeUk: 'Хрестоцвіті однорічні дводольні',
    subTypeEn: 'Cruciferous annual broadleaves',
    riskLevel: 'medium',
    descriptionUk:
      'Швидкорослі хрестоцвіті бур’яни, які рясно сходять навесні на прохолодних ґрунтах. Особливо небезпечні в посівах капусти та дайкону (спільні шкідники й хвороби — блішки, міль, кіла) та здатні швидко перерости моркву й цибулю.',
    descriptionEn:
      'Fast-growing cruciferous annuals emerging early in cool soils. Especially hazardous in cabbage and daikon (sharing flea beetles, moths, and clubroot) and quick to shade out carrots and onions.',
    identificationUk: [
      'Сім’ядолі характерної серцеподібної форми з глибокою виїмкою на верхівці («метелик»).',
      'Листя ліроподібно-лопатеве, шорстко-опушене; квітки яскраво-жовті або блідо-жовті з 4 пелюстками хрест-навхрест.',
      'Талабан має характерний часниковий запах при розтиранні листка і плоскі округлі стручечки-«монетки».',
    ],
    identificationEn: [
      'Distinctive heart-shaped/kidney-shaped deeply notched cotyledons.',
      'Rough lobed leaves and bright or pale yellow 4-petal cross-shaped flowers.',
      'Field pennycress gives a garlic odor when crushed and forms flat round penny-like pods.',
    ],
    differentialTipUk:
      'У посівах капусти хрестоцвіті бур’яни стійкі до частини гербіцидів, тому їх найефективніше прибирати ґрунтовими препаратами до висадки розсади (кломазон, метазахлор, пендиметалін).',
    differentialTipEn:
      'Cruciferous weeds are hard to control post-emergence in cabbage — target them pre-transplant with clomazone, metazachlor, or pendimethalin.',
    activeIngredients: [
      { nameUk: 'Метрибузин / прометрин / лінурон', nameEn: 'Metribuzin / prometryn / linuron', groupCode: 'HRAC 5 / 7', noteUk: 'Висока ефективність на томаті, картоплі, моркві й селері', noteEn: 'High efficacy in tomato, potato, carrot, celery' },
      { nameUk: 'Аклоніфен / оксифлуорфен / бромоксиніл', nameEn: 'Aclonifen / oxyfluorfen / bromoxynil', groupCode: 'HRAC 32 / 14 / 6', noteUk: 'Швидкий контроль у посівах цибулі, часнику, моркви, кукурудзи', noteEn: 'Fast control in onion, garlic, carrot, corn' },
      { nameUk: 'Трифлусульфурон-метил / фенмедифам (на буряку)', nameEn: 'Triflusulfuron-methyl / phenmedipham (beet)', groupCode: 'HRAC 2 / 5', noteUk: 'Ефективне знищення хрестоцвітих у столовому буряку', noteEn: 'Effective control of crucifers in table beet' },
      { nameUk: 'Кломазон / метазахлор / пендиметалін', nameEn: 'Clomazone / metazachlor / pendimethalin', groupCode: 'HRAC 13 / 15 / 3', noteUk: 'Ґрунтовий захист у капустяних культурах', noteEn: 'Soil residual protection in brassicas' },
    ],
    weedKeywords: ['гірчиця', 'редька дика', 'талабан'],
  },
};

// ============================================================================
// CROP PROFILES (ALL 17 VEGETABLE CROPS)
// ============================================================================
export const CROP_REFERENCE_PROFILES: CropReferenceProfile[] = [
  {
    crop: CropType.Tomato,
    familyUk: 'Пасльонові (Solanaceae)',
    familyEn: 'Solanaceae (Nightshade family)',
    summaryUk:
      'Ключові ризики: фітофтороз, альтернаріоз, бактеріози, бавовникова совка та томатна міль (Tuta absoluta).',
    summaryEn:
      'Key threats: late blight, early blight, bacterial spot, bollworm, and tomato leafminer (Tuta absoluta).',
    diseaseIds: ['phytophthora', 'alternaria', 'bacteriosis', 'septoria', 'anthracnose', 'grayMold', 'fusarium', 'verticilliumWilt', 'pythiumDampingOff', 'cladosporium', 'powderyMildew'],
    pestIds: ['tutaAbsoluta', 'lepidopteraNoctuids', 'aphids', 'thrips', 'whiteflies', 'mites', 'coloradoBeetle', 'cutworms', 'moleCricket', 'rootKnotNematode'],
    weedIds: ['solanumNigrum', 'chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'galinsoga', 'portulaca', 'ambrosia', 'elymus', 'convolvulus'],
  },
  {
    crop: CropType.Pepper,
    familyUk: 'Пасльонові (Solanaceae)',
    familyEn: 'Solanaceae (Nightshade family)',
    summaryUk:
      'Ключові ризики: бактеріози, фузаріоз, вертицильоз, антракноз, борошниста роса, трипси, попелиці й совки.',
    summaryEn:
      'Key threats: bacterial spot, Fusarium & Verticillium wilt, anthracnose, powdery mildew, thrips, aphids, and bollworm.',
    diseaseIds: ['bacteriosis', 'fusarium', 'verticilliumWilt', 'pythiumDampingOff', 'anthracnose', 'alternaria', 'powderyMildew', 'grayMold', 'whiteMold', 'phytophthora'],
    pestIds: ['thrips', 'aphids', 'lepidopteraNoctuids', 'whiteflies', 'mites', 'tutaAbsoluta', 'cornBorer', 'cutworms', 'moleCricket', 'rootKnotNematode'],
    weedIds: ['solanumNigrum', 'chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'portulaca', 'galinsoga', 'ambrosia', 'convolvulus'],
  },
  {
    crop: CropType.Cabbage,
    familyUk: 'Капустяні / Хрестоцвіті (Brassicaceae)',
    familyEn: 'Brassicaceae (Crucifer family)',
    summaryUk:
      'Ключові ризики: судинний бактеріоз, альтернаріоз, пероноспороз, кіла, чорна ніжка, капустяна міль, блішки й капустянка.',
    summaryEn:
      'Key threats: black rot, Alternaria, downy mildew, clubroot, damping-off, diamondback moth, flea beetles, and mole cricket.',
    diseaseIds: ['bacteriosis', 'alternaria', 'downyMildew', 'clubroot', 'pythiumDampingOff', 'whiteMold', 'grayMold', 'fusarium', 'phoma'],
    pestIds: ['cabbageMoth', 'fleaBeetles', 'thrips', 'aphids', 'whiteflies', 'lepidopteraNoctuids', 'rootFlies', 'cutworms', 'moleCricket'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'capsellaStellaria', 'mustardRadish', 'galinsoga', 'cirsium', 'elymus'],
  },
  {
    crop: CropType.Onion,
    familyUk: 'Цибулеві (Amaryllidaceae)',
    familyEn: 'Amaryllidaceae (Allium family)',
    summaryUk:
      'Ключові ризики: пероноспороз, стемпфіліоз, альтернаріоз, шийкова гниль, тютюновий трипс, цибулева муха й нематода.',
    summaryEn:
      'Key threats: downy mildew, Stemphylium leaf blight, Alternaria, neck rot, onion thrips, onion fly, and stem nematode.',
    diseaseIds: ['downyMildew', 'stemphylium', 'alternaria', 'grayMold', 'fusarium', 'pythiumDampingOff', 'bacteriosis', 'rust'],
    pestIds: ['thrips', 'rootFlies', 'lepidopteraNoctuids', 'aphids', 'wireworms', 'cutworms', 'rootKnotNematode'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'portulaca', 'galinsoga', 'solanumNigrum', 'capsellaStellaria', 'polygonumGalium', 'cirsium', 'elymus'],
  },
  {
    crop: CropType.Carrot,
    familyUk: 'Зонтичні (Apiaceae)',
    familyEn: 'Apiaceae (Umbellifer family)',
    summaryUk:
      'Ключові ризики: альтернаріоз, борошниста роса, біла гниль, церкоспороз, морквяна муха, галлова нематода й дротяники.',
    summaryEn:
      'Key threats: Alternaria leaf blight, powdery mildew, Sclerotinia white mold, Cercospora, carrot fly, root-knot nematode, and wireworms.',
    diseaseIds: ['alternaria', 'powderyMildew', 'whiteMold', 'cercospora', 'phoma', 'fusarium', 'pythiumDampingOff', 'grayMold'],
    pestIds: ['rootFlies', 'aphids', 'wireworms', 'cutworms', 'moleCricket', 'rootKnotNematode', 'lepidopteraNoctuids', 'mites'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'ambrosia', 'galinsoga', 'portulaca', 'capsellaStellaria', 'polygonumGalium', 'elymus'],
  },
  {
    crop: CropType.Pumpkin,
    familyUk: 'Гарбузові (Cucurbitaceae — огірок, кабачок, гарбуз)',
    familyEn: 'Cucurbitaceae (Cucumber, Zucchini, Squash)',
    summaryUk:
      'Ключові ризики: пероноспороз, борошниста роса, антракноз, кутастий бактеріоз, пітіозні кореневі гнилі, попелиці, трипси й кліщі.',
    summaryEn:
      'Key threats: downy mildew, powdery mildew, anthracnose, angular leaf spot, Pythium root rot, aphids, thrips, and spider mites.',
    diseaseIds: ['downyMildew', 'powderyMildew', 'anthracnose', 'bacteriosis', 'alternaria', 'grayMold', 'whiteMold', 'fusarium', 'pythiumDampingOff', 'verticilliumWilt'],
    pestIds: ['aphids', 'mites', 'thrips', 'whiteflies', 'lepidopteraNoctuids', 'moleCricket', 'rootKnotNematode'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'portulaca', 'galinsoga', 'ambrosia', 'elymus', 'convolvulus'],
  },
  {
    crop: CropType.Eggplant,
    familyUk: 'Пасльонові (Solanaceae)',
    familyEn: 'Solanaceae (Nightshade family)',
    summaryUk:
      'Ключові ризики: вертицильоз, фузаріоз, фомопсис, стовбур (фітоплазмоз), бактеріальне в’янення, фітофтороз, антракноз, павутинний кліщ, колорадський жук і білокрилка.',
    summaryEn:
      'Key threats: Verticillium & Fusarium wilt, Phomopsis blight, stolbur phytoplasma, bacterial wilt, late blight, anthracnose, spider mites, Colorado potato beetle, and whiteflies.',
    diseaseIds: [
      'verticilliumWilt',
      'fusarium',
      'phomopsisEggplant',
      'stolburPhytoplasma',
      'bacterialWiltEggplant',
      'pythiumDampingOff',
      'alternaria',
      'phytophthora',
      'anthracnose',
      'cercosporaEggplant',
      'grayMold',
      'whiteMold',
      'southernBlightEggplant',
      'powderyMildew',
      'bacteriosis',
      'eggplantMosaicViruses',
      'blossomEndRotEggplant',
    ],
    pestIds: ['mites', 'coloradoBeetle', 'whiteflies', 'aphids', 'thrips', 'lepidopteraNoctuids', 'tutaAbsoluta', 'cutworms', 'moleCricket', 'rootKnotNematode'],
    weedIds: ['solanumNigrum', 'chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'portulaca', 'galinsoga', 'ambrosia', 'elymus'],
  },
  {
    crop: CropType.Beet,
    familyUk: 'Амарантові (Amaranthaceae)',
    familyEn: 'Amaranthaceae (Beet family)',
    summaryUk:
      'Ключові ризики: церкоспороз, фомоз, пероноспороз, коренеїд сходів, бурякові блішки, підгризаючі совки й дротяники.',
    summaryEn:
      'Key threats: Cercospora leaf spot, Phoma rot, downy mildew, damping-off, beet flea beetles, cutworms, and wireworms.',
    diseaseIds: ['cercospora', 'phoma', 'downyMildew', 'pythiumDampingOff', 'powderyMildew', 'fusarium', 'alternaria'],
    pestIds: ['fleaBeetles', 'aphids', 'lepidopteraNoctuids', 'cutworms', 'wireworms', 'moleCricket'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'polygonumGalium', 'mustardRadish', 'portulaca', 'cirsium', 'elymus'],
  },
  {
    crop: CropType.Celery,
    familyUk: 'Зонтичні (Apiaceae)',
    familyEn: 'Apiaceae (Umbellifer family)',
    summaryUk:
      'Ключові ризики: септоріоз, церкоспороз, біла та сіра гниль, фомоз, попелиці, морквяна муха й кліщі.',
    summaryEn:
      'Key threats: Septoria late blight, Cercospora early blight, white/gray mold, Phoma, aphids, carrot fly, and mites.',
    diseaseIds: ['septoria', 'cercospora', 'whiteMold', 'grayMold', 'phoma', 'pythiumDampingOff', 'powderyMildew', 'bacteriosis'],
    pestIds: ['aphids', 'rootFlies', 'mites', 'thrips', 'lepidopteraNoctuids', 'moleCricket'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'galinsoga', 'capsellaStellaria', 'portulaca', 'ambrosia', 'elymus'],
  },
  {
    crop: CropType.Potato,
    familyUk: 'Пасльонові (Solanaceae)',
    familyEn: 'Solanaceae (Nightshade family)',
    summaryUk:
      'Ключові ризики: фітофтороз, альтернаріоз, ризоктоніоз (чорна парша), вертицильоз, колорадський жук, дротяники й капустянка.',
    summaryEn:
      'Key threats: late blight, early blight, Rhizoctonia black scurf, Verticillium wilt, Colorado potato beetle, wireworms, and mole cricket.',
    diseaseIds: ['phytophthora', 'alternaria', 'rhizoctoniaPotato', 'verticilliumWilt', 'fusarium', 'whiteMold', 'bacteriosis'],
    pestIds: ['coloradoBeetle', 'wireworms', 'moleCricket', 'cutworms', 'rootKnotNematode', 'aphids', 'lepidopteraNoctuids', 'fleaBeetles', 'tutaAbsoluta'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'solanumNigrum', 'galinsoga', 'ambrosia', 'polygonumGalium', 'elymus', 'cirsium'],
  },
  {
    crop: CropType.Corn,
    familyUk: 'Злакові (Poaceae — цукрова кукурудза)',
    familyEn: 'Poaceae (Sweet Corn)',
    summaryUk:
      'Ключові ризики: гельмінтоспоріоз, пухирчаста сажка, іржа, бавовникова совка, стебловий метелик, підгризаючі совки і дротяники.',
    summaryEn:
      'Key threats: Northern corn leaf blight, common smut, rust, earworm/bollworm, European corn borer, cutworms, and wireworms.',
    diseaseIds: ['cornSmutBlight', 'rust', 'fusarium', 'pythiumDampingOff'],
    pestIds: ['cornBorer', 'lepidopteraNoctuids', 'cutworms', 'wireworms', 'aphids', 'fleaBeetles'],
    weedIds: ['echinochloa', 'setaria', 'chenopodium', 'amaranthus', 'ambrosia', 'solanumNigrum', 'convolvulus', 'cirsium', 'elymus'],
  },
  {
    crop: CropType.Watermelon,
    familyUk: 'Гарбузові (Cucurbitaceae)',
    familyEn: 'Cucurbitaceae (Cucurbit family)',
    summaryUk:
      'Ключові ризики: антракноз, фузаріозне в’янення, пероноспороз, борошниста роса, баштанна попелиця, кліщі й дротяники.',
    summaryEn:
      'Key threats: anthracnose, Fusarium wilt, downy mildew, powdery mildew, melon aphid, spider mites, and wireworms.',
    diseaseIds: ['anthracnose', 'fusarium', 'verticilliumWilt', 'pythiumDampingOff', 'downyMildew', 'powderyMildew', 'alternaria', 'bacteriosis'],
    pestIds: ['aphids', 'mites', 'thrips', 'whiteflies', 'wireworms', 'cutworms'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'portulaca', 'ambrosia', 'convolvulus', 'elymus'],
  },
  {
    crop: CropType.Melon,
    familyUk: 'Гарбузові (Cucurbitaceae)',
    familyEn: 'Cucurbitaceae (Cucurbit family)',
    summaryUk:
      'Ключові ризики: пероноспороз, борошниста роса, антракноз, фузаріоз, баштанна попелиця, павутинний кліщ і трипси.',
    summaryEn:
      'Key threats: downy mildew, powdery mildew, anthracnose, Fusarium wilt, melon aphid, spider mites, and thrips.',
    diseaseIds: ['downyMildew', 'powderyMildew', 'anthracnose', 'fusarium', 'verticilliumWilt', 'pythiumDampingOff', 'alternaria', 'bacteriosis'],
    pestIds: ['aphids', 'mites', 'thrips', 'whiteflies', 'lepidopteraNoctuids', 'wireworms'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'portulaca', 'ambrosia', 'convolvulus', 'elymus'],
  },
  {
    crop: CropType.IcebergLettuce,
    familyUk: 'Айстрові (Asteraceae)',
    familyEn: 'Asteraceae (Lettuce family)',
    summaryUk:
      'Ключові ризики: пероноспороз (Bremia), біла та сіра гнилі, чорна ніжка, бактеріози, попелиці, трипси й підгризаючі совки.',
    summaryEn:
      'Key threats: downy mildew (Bremia), Sclerotinia drop, damping-off, gray mold, bacterial rot, aphids, thrips, and cutworms.',
    diseaseIds: ['downyMildew', 'whiteMold', 'grayMold', 'pythiumDampingOff', 'bacteriosis', 'fusarium'],
    pestIds: ['aphids', 'thrips', 'cutworms', 'lepidopteraNoctuids', 'whiteflies', 'moleCricket'],
    weedIds: ['capsellaStellaria', 'chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'galinsoga', 'portulaca'],
  },
  {
    crop: CropType.Leek,
    familyUk: 'Цибулеві (Amaryllidaceae)',
    familyEn: 'Amaryllidaceae (Allium family)',
    summaryUk:
      'Ключові ризики: іржа, стемпфіліоз, пероноспороз, альтернаріоз, тютюновий трипс і цибулева/мінуюча муха.',
    summaryEn:
      'Key threats: rust, Stemphylium leaf blight, downy mildew, Alternaria, onion thrips, and leek/allium flies.',
    diseaseIds: ['rust', 'stemphylium', 'downyMildew', 'alternaria', 'grayMold', 'fusarium'],
    pestIds: ['thrips', 'rootFlies', 'lepidopteraNoctuids', 'aphids', 'rootKnotNematode'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'capsellaStellaria', 'galinsoga', 'portulaca', 'polygonumGalium', 'elymus'],
  },
  {
    crop: CropType.Daikon,
    familyUk: 'Капустяні / Хрестоцвіті (Brassicaceae)',
    familyEn: 'Brassicaceae (Crucifer family)',
    summaryUk:
      'Ключові ризики: хрестоцвіті блішки, капустяна муха, капустяна міль, кіла, пероноспороз і судинний бактеріоз.',
    summaryEn:
      'Key threats: flea beetles, cabbage root fly, diamondback moth, clubroot, downy mildew, and black rot.',
    diseaseIds: ['downyMildew', 'clubroot', 'alternaria', 'bacteriosis', 'whiteMold', 'phoma'],
    pestIds: ['fleaBeetles', 'rootFlies', 'cabbageMoth', 'aphids', 'wireworms', 'cutworms'],
    weedIds: ['chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'capsellaStellaria', 'mustardRadish', 'galinsoga', 'elymus'],
  },
  {
    crop: CropType.Garlic,
    familyUk: 'Цибулеві (Amaryllidaceae)',
    familyEn: 'Amaryllidaceae (Allium family)',
    summaryUk:
      'Ключові ризики: іржа, фузаріоз донця, стемпфіліоз, пероноспороз, біла гниль, стеблова нематода, цибулева муха та трипси.',
    summaryEn:
      'Key threats: rust, Fusarium basal rot, Stemphylium, downy mildew, white rot, stem nematode, onion fly, and thrips.',
    diseaseIds: ['rust', 'fusarium', 'stemphylium', 'downyMildew', 'alternaria', 'grayMold', 'whiteMold'],
    pestIds: ['rootFlies', 'rootKnotNematode', 'thrips', 'mites', 'wireworms', 'lepidopteraNoctuids'],
    weedIds: ['capsellaStellaria', 'chenopodium', 'amaranthus', 'echinochloa', 'setaria', 'polygonumGalium', 'mustardRadish', 'cirsium', 'elymus'],
  },
];

export interface CloudCropReferenceEntry extends CropThreatEntry {
  crops: CropType[];
  isCustom: boolean;
  isDeleted?: boolean;
  updatedByUid?: string;
  updatedAtMs?: number;
}

export interface ResolvedCropThreatEntry extends CropThreatEntry {
  crops: CropType[];
  isCustom: boolean;
  isOverridden: boolean;
}

export function isBuiltInThreatId(entryId: string): boolean {
  return Boolean(
    DISEASES_LIBRARY[entryId] || PESTS_LIBRARY[entryId] || WEEDS_LIBRARY[entryId]
  );
}

export function getBuiltInThreatById(entryId: string): CropThreatEntry | null {
  return DISEASES_LIBRARY[entryId] || PESTS_LIBRARY[entryId] || WEEDS_LIBRARY[entryId] || null;
}

export function getDefaultCropsForThreat(
  entryId: string,
  category: CropThreatCategory
): CropType[] {
  return CROP_REFERENCE_PROFILES.filter((profile) => {
    if (category === 'diseases') return profile.diseaseIds.includes(entryId);
    if (category === 'pests') return profile.pestIds.includes(entryId);
    return profile.weedIds.includes(entryId);
  }).map((profile) => profile.crop);
}

export function getCropReferenceProfile(crop: CropType): CropReferenceProfile {
  return (
    CROP_REFERENCE_PROFILES.find((item) => item.crop === crop) ||
    CROP_REFERENCE_PROFILES[0]
  );
}

export function getCropThreatsByCategory(
  crop: CropType,
  category: CropThreatCategory
): CropThreatEntry[] {
  const profile = getCropReferenceProfile(crop);
  if (category === 'diseases') {
    return profile.diseaseIds
      .map((id) => DISEASES_LIBRARY[id])
      .filter((entry): entry is CropThreatEntry => Boolean(entry));
  }
  if (category === 'pests') {
    return profile.pestIds
      .map((id) => PESTS_LIBRARY[id])
      .filter((entry): entry is CropThreatEntry => Boolean(entry));
  }
  return profile.weedIds
    .map((id) => WEEDS_LIBRARY[id])
    .filter((entry): entry is CropThreatEntry => Boolean(entry));
}

export const DEFAULT_DISEASES_COUNT = Object.keys(DISEASES_LIBRARY).length;
export const DEFAULT_PESTS_COUNT = Object.keys(PESTS_LIBRARY).length;
export const DEFAULT_WEEDS_COUNT = Object.keys(WEEDS_LIBRARY).length;

export const BUILT_IN_HABITAT_ZONES: Record<string, ThreatHabitatZone> = {
  // Diseases — Foliar / above-ground
  phytophthora: 'foliar',
  alternaria: 'foliar',
  downyMildew: 'foliar',
  powderyMildew: 'foliar',
  grayMold: 'foliar',
  bacteriosis: 'foliar',
  anthracnose: 'foliar',
  septoria: 'foliar',
  stemphylium: 'foliar',
  cercospora: 'foliar',
  cladosporium: 'foliar',
  rust: 'foliar',
  cornSmutBlight: 'foliar',
  stolburPhytoplasma: 'foliar',
  cercosporaEggplant: 'foliar',
  eggplantMosaicViruses: 'foliar',
  blossomEndRotEggplant: 'foliar',
  // Diseases — Soil / root-borne
  fusarium: 'soil',
  clubroot: 'soil',
  rhizoctoniaPotato: 'soil',
  pythiumDampingOff: 'soil',
  verticilliumWilt: 'soil',
  bacterialWiltEggplant: 'soil',
  southernBlightEggplant: 'soil',
  // Diseases — Combined foliar & soil
  whiteMold: 'both',
  phoma: 'both',
  phomopsisEggplant: 'both',

  // Pests — Foliar / above-ground
  aphids: 'foliar',
  thrips: 'foliar',
  whiteflies: 'foliar',
  mites: 'foliar',
  tutaAbsoluta: 'foliar',
  cabbageMoth: 'foliar',
  coloradoBeetle: 'foliar',
  fleaBeetles: 'foliar',
  cornBorer: 'foliar',
  // Pests — Soil-dwelling
  wireworms: 'soil',
  rootFlies: 'soil',
  moleCricket: 'soil',
  cutworms: 'soil',
  rootKnotNematode: 'soil',
  // Pests — Combined foliar & soil
  lepidopteraNoctuids: 'both',
};

export function getEffectiveThreatHabitatZone(
  entry: Pick<CropThreatEntry, 'id' | 'category' | 'habitatZone' | 'subTypeUk' | 'nameUk' | 'latinName'>
): ThreatHabitatZone {
  if (entry.habitatZone === 'foliar' || entry.habitatZone === 'soil' || entry.habitatZone === 'both') {
    return entry.habitatZone;
  }
  const builtInZone = BUILT_IN_HABITAT_ZONES[entry.id];
  if (builtInZone) return builtInZone;

  const text = `${entry.nameUk || ''} ${entry.subTypeUk || ''} ${entry.latinName || ''}`.toLowerCase();
  const looksSoil =
    /ґрунт|грунт|корен|кіла|ризоктон|фузаріоз|вертицильоз|пітіоз|чорна ніжка|дротян|хрущ|вовчок|капустянк|нематод|підгризаюч|кореневої|муха \(цибулева|морквяна|капустяна муха|soil|root|wireworm|cutworm|nematode|clubroot|fusarium|verticillium|pythium|rhizoctonia/.test(
      text
    );
  const looksFoliar =
    /листов|листя|попелиц|трипс|білокрил|кліщ|міль|жук|блішк|фітофтор|альтернаріоз|пероноспор|борошнист|септоріоз|церкоспор|кладоспор|іржа|антракноз|бактеріоз|foliar|leaf/.test(
      text
    );

  if (looksSoil && looksFoliar) return 'both';
  if (looksSoil) return 'soil';
  return 'foliar';
}

export function getHabitatZoneLabel(
  zone: ThreatHabitatZone,
  category: CropThreatCategory,
  language: 'uk' | 'en',
  short = false
): string {
  const isUk = language === 'uk';
  if (category === 'pests') {
    if (zone === 'soil') {
      return short
        ? isUk ? 'Ґрунтовий' : 'Soil'
        : isUk ? 'Ґрунтовий шкідник' : 'Soil pest';
    }
    if (zone === 'both') {
      return short
        ? isUk ? 'Листовий + ґрунтовий' : 'Foliar + soil'
        : isUk ? 'Листовий та ґрунтовий' : 'Foliar & soil pest';
    }
    return short
      ? isUk ? 'Листовий' : 'Foliar'
      : isUk ? 'Листовий шкідник' : 'Foliar pest';
  }
  if (category === 'diseases') {
    if (zone === 'soil') {
      return short
        ? isUk ? 'Ґрунтова' : 'Soil-borne'
        : isUk ? 'Ґрунтова / коренева' : 'Soil / root disease';
    }
    if (zone === 'both') {
      return short
        ? isUk ? 'Листова + ґрунтова' : 'Foliar + soil'
        : isUk ? 'Листова та ґрунтова' : 'Foliar & soil-borne';
    }
    return short
      ? isUk ? 'Листова' : 'Foliar'
      : isUk ? 'Листова / надземна' : 'Foliar / above-ground';
  }
  return isUk ? 'Бур’ян' : 'Weed';
}

export function getMergedCropThreatsByCategory(
  crop: CropType,
  category: CropThreatCategory,
  cloudEntries: Record<string, CloudCropReferenceEntry>
): ResolvedCropThreatEntry[] {
  const result: ResolvedCropThreatEntry[] = [];
  const seenIds = new Set<string>();

  const defaultList = getCropThreatsByCategory(crop, category);
  for (const builtIn of defaultList) {
    const cloud = cloudEntries[builtIn.id];
    if (cloud) {
      seenIds.add(builtIn.id);
      if (cloud.isDeleted) continue;
      if (cloud.category !== category) continue;
      if (!cloud.crops.includes(crop)) continue;
      const merged = {
        ...builtIn,
        ...cloud,
        id: builtIn.id,
        crops: cloud.crops,
        isCustom: false,
        isOverridden: true,
      };
      result.push({
        ...merged,
        habitatZone: getEffectiveThreatHabitatZone(merged),
      });
    } else {
      seenIds.add(builtIn.id);
      result.push({
        ...builtIn,
        habitatZone: getEffectiveThreatHabitatZone(builtIn),
        crops: getDefaultCropsForThreat(builtIn.id, category),
        isCustom: false,
        isOverridden: false,
      });
    }
  }

  // Add custom entries and built-in entries newly assigned by admin to this crop
  const extraEntries = Object.values(cloudEntries)
    .filter(
      (entry) =>
        !seenIds.has(entry.id) &&
        !entry.isDeleted &&
        entry.category === category &&
        entry.crops.includes(crop)
    )
    .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));

  for (const entry of extraEntries) {
    const builtIn = getBuiltInThreatById(entry.id);
    const merged = {
      ...(builtIn || {}),
      ...entry,
      isCustom: !builtIn,
      isOverridden: Boolean(builtIn),
    };
    result.push({
      ...merged,
      habitatZone: getEffectiveThreatHabitatZone(merged),
    });
  }

  return result;
}

/**
 * Returns ALL unique non-deleted threats (built-in + cloud overrides + custom)
 * for a given category across all crops — powers the dedicated Pests & Diseases Databases.
 */
export function getAllMergedThreatsByCategory(
  category: CropThreatCategory,
  cloudEntries: Record<string, CloudCropReferenceEntry>
): ResolvedCropThreatEntry[] {
  const library =
    category === 'diseases'
      ? DISEASES_LIBRARY
      : category === 'pests'
      ? PESTS_LIBRARY
      : WEEDS_LIBRARY;

  const result: ResolvedCropThreatEntry[] = [];
  const seenIds = new Set<string>();

  for (const builtIn of Object.values(library)) {
    seenIds.add(builtIn.id);
    const cloud = cloudEntries[builtIn.id];
    if (cloud) {
      if (cloud.isDeleted) continue;
      if (cloud.category !== category) continue;
      const merged = {
        ...builtIn,
        ...cloud,
        id: builtIn.id,
        crops: cloud.crops,
        isCustom: false,
        isOverridden: true,
      };
      result.push({
        ...merged,
        habitatZone: getEffectiveThreatHabitatZone(merged),
      });
    } else {
      result.push({
        ...builtIn,
        habitatZone: getEffectiveThreatHabitatZone(builtIn),
        crops: getDefaultCropsForThreat(builtIn.id, category),
        isCustom: false,
        isOverridden: false,
      });
    }
  }

  for (const entry of Object.values(cloudEntries)) {
    if (seenIds.has(entry.id)) continue;
    if (entry.isDeleted) continue;
    if (entry.category !== category) continue;
    const builtIn = getBuiltInThreatById(entry.id);
    const merged = {
      ...(builtIn || {}),
      ...entry,
      isCustom: !builtIn,
      isOverridden: Boolean(builtIn),
    };
    result.push({
      ...merged,
      habitatZone: getEffectiveThreatHabitatZone(merged),
    });
  }

  return result.sort((a, b) => a.nameUk.localeCompare(b.nameUk, 'uk'));
}

export interface CrossCropMatchedProduct extends MatchedCatalogProduct {
  productType: 'fungicide' | 'insecticide' | 'herbicide';
  soilApplication: SoilApplicationProfile;
  matchedCrops: CropType[];
}

/**
 * Aggregates effective catalog products for a threat across all its affected crops
 * (including user custom products when effectiveCropData is passed), enriched with
 * each product's soil-application profile.
 */
export function getMatchedCatalogProductsAcrossCrops(
  threat: ResolvedCropThreatEntry,
  effectiveCropData: Record<CropType, CropData> = cropData
): CrossCropMatchedProduct[] {
  const targetCrops =
    threat.crops && threat.crops.length > 0 ? threat.crops : Object.values(CropType);

  const inferred = inferProgramThreatControlMatch(threat);
  const effectiveRotKey = threat.rotDetailKey || inferred?.rotDetailKey;
  const effectiveFungicideKey = threat.fungicideControlKey || inferred?.fungicideControlKey;
  const effectiveInsecticideKey = threat.insecticideControlKey || inferred?.insecticideControlKey;

  const aiTokens = threat.activeIngredients
    .flatMap((ai) => `${ai.nameUk} ${ai.nameEn}`.split(/[/+,()]/))
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length >= 5);

  const matchesByActiveIngredient = (aiUk?: string, aiEn?: string): boolean => {
    if (aiTokens.length === 0) return false;
    const haystack = `${aiUk || ''} ${aiEn || ''}`.toLowerCase();
    return aiTokens.some((tok) => haystack.includes(tok));
  };

  const byKey = new Map<string, CrossCropMatchedProduct>();

  const upsert = (crop: CropType, item: Omit<CrossCropMatchedProduct, 'matchedCrops'>) => {
    const key = item.productName.trim().toLowerCase();
    if (!key) return;
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.matchedCrops.includes(crop)) {
        existing.matchedCrops.push(crop);
      }
      if (
        existing.soilApplication.capability === 'none' &&
        item.soilApplication.capability !== 'none'
      ) {
        existing.soilApplication = item.soilApplication;
      }
      return;
    }
    byKey.set(key, {
      ...item,
      matchedCrops: [crop],
    });
  };

  const effectiveZone = getEffectiveThreatHabitatZone(threat);
  const isSoilPest = threat.category === 'pests' && effectiveZone === 'soil';
  const isNematodePest =
    isSoilPest &&
    (threat.id === 'rootKnotNematode' ||
      /нематод|nematod|meloidogyne|ditylenchus/i.test(
        `${threat.nameUk} ${threat.nameEn} ${threat.latinName} ${threat.subTypeUk}`
      ));

  const scanCrops = (cropsToScan: CropType[]) => {
    for (const crop of cropsToScan) {
      const data = effectiveCropData[crop];
      if (!data) continue;

      if (threat.category === 'diseases') {
        for (const f of data.fungicides || []) {
          let matched = false;
          if (effectiveRotKey) {
            const rotDetails = getEffectiveFungicideRotDetails(f.productName, f.rotDetails);
            if (rotDetails && rotDetails[effectiveRotKey]) matched = true;
            else if (effectiveFungicideKey === 'rootRots' && f.controls?.rootRots) matched = true;
          } else if (effectiveFungicideKey && f.controls?.[effectiveFungicideKey]) {
            matched = true;
          } else if (!effectiveFungicideKey && !effectiveRotKey) {
            matched = matchesByActiveIngredient(f.activeIngredient, f.activeIngredientEN);
          }
          if (!matched) continue;

          const resolved = resolveGroupCodeForIngredient('diseases', f.activeIngredient, f.fracCode);
          const soilApplication = getEffectiveSoilApplicationProfile({
            productName: f.productName,
            productType: 'fungicide',
            applicationType: f.applicationType,
            soilApplication: f.soilApplication,
          });
          upsert(crop, {
            productName: f.productName,
            activeIngredient: formatIngredientDisplayName(f.activeIngredient),
            activeIngredientEN: f.activeIngredientEN
              ? formatIngredientDisplayName(f.activeIngredientEN)
              : undefined,
            code: resolved.groupCode || undefined,
            extraNote:
              effectiveZone === 'soil' && supportsSoilApplication(soilApplication) && soilApplication.soilRate
                ? soilApplication.soilRate
                : f.rateField || f.rateHome || undefined,
            productType: 'fungicide',
            soilApplication,
          });
        }
      } else if (threat.category === 'pests') {
        if (!isNematodePest) {
          for (const i of data.insecticides || []) {
            const soilApplication = getEffectiveSoilApplicationProfile({
              productName: i.productName,
              productType: 'insecticide',
              applicationType: i.applicationType,
              soilApplication: i.soilApplication,
            });
            if (isSoilPest && !supportsSoilApplication(soilApplication)) continue;

            const matchedByControl = effectiveInsecticideKey
              ? Boolean(i.controls?.[effectiveInsecticideKey])
              : false;
            const matchedByAi = matchesByActiveIngredient(i.activeIngredient, i.activeIngredientEN);
            const matched = isSoilPest
              ? matchedByControl || matchedByAi
              : effectiveInsecticideKey
              ? matchedByControl
              : matchedByAi;
            if (!matched) continue;

            const resolved = resolveGroupCodeForIngredient('pests', i.activeIngredient, i.iracCode);
            upsert(crop, {
              productName: i.productName,
              activeIngredient: formatIngredientDisplayName(i.activeIngredient),
              activeIngredientEN: i.activeIngredientEN
                ? formatIngredientDisplayName(i.activeIngredientEN)
                : undefined,
              code: resolved.groupCode || undefined,
              extraNote:
                isSoilPest && soilApplication.soilRate
                  ? soilApplication.soilRate
                  : i.rateField || i.rateHome || undefined,
              productType: 'insecticide',
              soilApplication,
            });
          }
        }

        // Also surface soil nematicides (e.g. Веранго / Велум) or soil insecto-fungicide tuber treatments (e.g. Селест Топ)
        if (isSoilPest) {
          for (const f of data.fungicides || []) {
            const soilApplication = getEffectiveSoilApplicationProfile({
              productName: f.productName,
              productType: 'fungicide',
              applicationType: f.applicationType,
              soilApplication: f.soilApplication,
            });
            if (!supportsSoilApplication(soilApplication)) continue;
            const normName = f.productName.trim().toLowerCase();
            const matchedByAi = matchesByActiveIngredient(f.activeIngredient, f.activeIngredientEN);
            const isNematodeProduct =
              isNematodePest &&
              (matchedByAi || /веранго|велум|немат/i.test(normName));
            const isInsectoFungicideSoil =
              !isNematodePest &&
              (/селест топ/i.test(normName) ||
                (/тіаметоксам|імідаклоприд|клотіанідин|thiamethoxam|imidacloprid|clothianidin/i.test(
                  `${f.activeIngredient} ${f.activeIngredientEN || ''}`
                ) &&
                  matchedByAi));
            if (!isNematodeProduct && !isInsectoFungicideSoil) continue;

            const resolved = resolveGroupCodeForIngredient('diseases', f.activeIngredient, f.fracCode);
            upsert(crop, {
              productName: f.productName,
              activeIngredient: formatIngredientDisplayName(f.activeIngredient),
              activeIngredientEN: f.activeIngredientEN
                ? formatIngredientDisplayName(f.activeIngredientEN)
                : undefined,
              code: resolved.groupCode || undefined,
              extraNote: soilApplication.soilRate || f.rateField || f.rateHome || undefined,
              productType: 'fungicide',
              soilApplication,
            });
          }
        }
      } else if (threat.category === 'weeds') {
        const effectiveWeedKeywords =
          threat.weedKeywords && threat.weedKeywords.length > 0
            ? threat.weedKeywords
            : inferred?.weedKeywords && inferred.weedKeywords.length > 0
            ? inferred.weedKeywords
            : [threat.nameUk.split('(')[0].trim()].filter((k) => k.length >= 3);
        const normalizedKeywords = effectiveWeedKeywords
          .map((k) => k.normalize('NFC').trim().toLowerCase())
          .filter(Boolean);

        for (const h of data.herbicides || []) {
          const soilApplication = getEffectiveSoilApplicationProfile({
            productName: h.productName,
            productType: 'herbicide',
            applicationTime: h.applicationTime,
            soilApplication: h.soilApplication,
          });
          const sensitive = (h.spectrum?.sensitive || []).map((w) =>
            String(w).normalize('NFC').trim().toLowerCase()
          );
          const moderate = (h.spectrum?.moderatelySensitive || []).map((w) =>
            String(w).normalize('NFC').trim().toLowerCase()
          );
          const isSensitive =
            normalizedKeywords.length > 0 &&
            sensitive.some((w) => normalizedKeywords.some((kw) => w.includes(kw)));
          const isModerate =
            !isSensitive &&
            normalizedKeywords.length > 0 &&
            moderate.some((w) => normalizedKeywords.some((kw) => w.includes(kw)));
          const isAiMatch =
            !isSensitive &&
            !isModerate &&
            normalizedKeywords.length === 0 &&
            matchesByActiveIngredient(h.activeIngredient, h.activeIngredientEN);

          if (!isSensitive && !isModerate && !isAiMatch) continue;

          const timingLabel =
            h.applicationTime === 'до'
              ? 'До сходів'
              : h.applicationTime === 'після'
              ? 'Після сходів'
              : h.applicationTime
              ? 'До / після сходів'
              : undefined;

          upsert(crop, {
            productName: h.productName,
            activeIngredient: formatIngredientDisplayName(h.activeIngredient),
            activeIngredientEN: h.activeIngredientEN
              ? formatIngredientDisplayName(h.activeIngredientEN)
              : undefined,
            code: timingLabel,
            extraNote: isSensitive
              ? 'чутливий'
              : isModerate
              ? 'помірно чутливий'
              : undefined,
            productType: 'herbicide',
            soilApplication,
          });
        }
      }
    }
  };

  scanCrops(targetCrops);
  if ((isSoilPest || threat.category === 'weeds') && byKey.size === 0) {
    scanCrops(Object.values(CropType));
  }

  const list = Array.from(byKey.values());
  list.sort((a, b) => {
    if (effectiveZone === 'soil') {
      const rank = (cap: SoilApplicationProfile['capability']) =>
        cap === 'soil_only' ? 0 : cap === 'dual' ? 1 : 2;
      const diff = rank(a.soilApplication.capability) - rank(b.soilApplication.capability);
      if (diff !== 0) return diff;
    }
    if (threat.category === 'weeds') {
      const sensRank = (note?: string) => (note === 'чутливий' ? 0 : note === 'помірно чутливий' ? 1 : 2);
      const diff = sensRank(a.extraNote) - sensRank(b.extraNote);
      if (diff !== 0) return diff;
    }
    return a.productName.localeCompare(b.productName, 'uk');
  });

  return list.slice(0, 32);
}

export interface InferredThreatProgramMatch {
  matchedLabelUk: string;
  matchedLabelEn: string;
  fungicideControlKey?: 'bacteriosis' | 'phytophthora' | 'rots' | 'rootRots';
  rotDetailKey?: RotDiseaseKey;
  insecticideControlKey?: 'aphids' | 'thrips' | 'whiteflies' | 'mites' | 'lepidoptera' | 'coleoptera';
  weedKeywords?: string[];
  matchedBuiltInEntryId?: string;
}

const ROT_DISEASE_MATCH_RULES: Array<{
  key: RotDiseaseKey;
  labelUk: string;
  labelEn: string;
  fungicideControlKey: 'rots' | 'rootRots';
  patterns: RegExp[];
}> = [
  {
    key: 'anthracnose',
    labelUk: 'Антракноз',
    labelEn: 'Anthracnose',
    fungicideControlKey: 'rots',
    patterns: [/антракноз/i, /anthracnos/i, /colletotrichum/i],
  },
  {
    key: 'alternaria',
    labelUk: 'Альтернаріоз',
    labelEn: 'Alternaria blight',
    fungicideControlKey: 'rots',
    patterns: [/альтернаріоз/i, /альтернариоз/i, /суха плямистість/i, /alternaria/i, /early blight/i],
  },
  {
    key: 'grayMold',
    labelUk: 'Сіра гниль',
    labelEn: 'Gray mold',
    fungicideControlKey: 'rots',
    patterns: [/сіра гниль/i, /сірої гнилі/i, /серая гниль/i, /ботритис/i, /botrytis/i, /gray mold/i, /grey mould/i],
  },
  {
    key: 'whiteMold',
    labelUk: 'Біла гниль (склеротиніоз)',
    labelEn: 'White mold (Sclerotinia)',
    fungicideControlKey: 'rots',
    patterns: [/біла гниль/i, /білої гнилі/i, /склеротиніоз/i, /sclerotinia/i, /white mold/i],
  },
  {
    key: 'powderyMildew',
    labelUk: 'Борошниста роса',
    labelEn: 'Powdery mildew',
    fungicideControlKey: 'rots',
    patterns: [/(?<!несправжн[аяєї]\s)борошнист/i, /powdery mildew/i, /erysiphe/i, /leveillula/i, /podosphaera/i, /oidium/i, /golovinomyces/i],
  },
  {
    key: 'septoria',
    labelUk: 'Септоріоз / церкоспороз',
    labelEn: 'Septoria / Cercospora leaf spot',
    fungicideControlKey: 'rots',
    patterns: [/септоріоз/i, /церкоспороз/i, /біла плямистість/i, /septoria/i, /cercospora/i],
  },
  {
    key: 'stemphylium',
    labelUk: 'Стемфіліоз',
    labelEn: 'Stemphylium leaf blight',
    fungicideControlKey: 'rots',
    patterns: [/стемфіліоз/i, /стемпфіліоз/i, /stemphylium/i],
  },
  {
    key: 'cladosporium',
    labelUk: 'Кладоспоріоз (бура плямистість)',
    labelEn: 'Cladosporium leaf mold',
    fungicideControlKey: 'rots',
    patterns: [/кладоспоріоз/i, /бура плямистість/i, /оливкова плямистість/i, /cladosporium/i, /passalora/i, /fulvia/i],
  },
  {
    key: 'phoma',
    labelUk: 'Фомоз',
    labelEn: 'Phoma',
    fungicideControlKey: 'rots',
    patterns: [/фомоз/i, /phoma/i, /leptosphaeria/i],
  },
  {
    key: 'fusarium',
    labelUk: 'Фузаріоз',
    labelEn: 'Fusarium wilt / rot',
    fungicideControlKey: 'rootRots',
    patterns: [/фузаріоз/i, /фузариоз/i, /трахеомікоз/i, /fusarium/i],
  },
];

const PEST_MATCH_RULES: Array<{
  key: 'aphids' | 'thrips' | 'whiteflies' | 'mites' | 'lepidoptera' | 'coleoptera';
  labelUk: string;
  labelEn: string;
  patterns: RegExp[];
}> = [
  {
    key: 'aphids',
    labelUk: 'Попелиці',
    labelEn: 'Aphids',
    patterns: [/попелиц/i, /тля/i, /aphid/i, /myzus/i, /aphis/i, /brevicoryne/i],
  },
  {
    key: 'thrips',
    labelUk: 'Трипси',
    labelEn: 'Thrips',
    patterns: [/трипс/i, /thrips/i, /frankliniella/i],
  },
  {
    key: 'whiteflies',
    labelUk: 'Білокрилка',
    labelEn: 'Whiteflies',
    patterns: [/білокрил/i, /белокрыл/i, /whitefl/i, /trialeurodes/i, /bemisia/i],
  },
  {
    key: 'mites',
    labelUk: 'Кліщі',
    labelEn: 'Mites',
    patterns: [/кліщ/i, /клещ/i, /павутинн/i, /mite/i, /tetranychus/i, /acari/i, /eriophy/i],
  },
  {
    key: 'lepidoptera',
    labelUk: 'Лускокрилі (совки, молі, білани)',
    labelEn: 'Lepidoptera (caterpillars, moths)',
    patterns: [
      /совк/i,
      /міл[ьія]/i,
      /мол[ьіяі]/i,
      /білан/i,
      /вогнівк/i,
      /листокрут/i,
      /плодожер/i,
      /гусін/i,
      /гусен/i,
      /лускокрил/i,
      /метелик/i,
      /tuta\s*absoluta/i,
      /helicoverpa/i,
      /plutella/i,
      /pieris/i,
      /mamestra/i,
      /ostrinia/i,
      /agrotis/i,
      /spodoptera/i,
      /lepidoptera/i,
      /caterpillar/i,
      /moth/i,
    ],
  },
  {
    key: 'coleoptera',
    labelUk: 'Твердокрилі (жуки, блішки, дротяники)',
    labelEn: 'Coleoptera (beetles, flea beetles, wireworms)',
    patterns: [
      /колорад/i,
      /жук/i,
      /блішк/i,
      /блошк/i,
      /дротяник/i,
      /ковалик/i,
      /довгоносик/i,
      /прихованохоботник/i,
      /хрущ/i,
      /листоїд/i,
      /твердокрил/i,
      /leptinotarsa/i,
      /phyllotreta/i,
      /agriotes/i,
      /ceutorhynchus/i,
      /melolontha/i,
      /coleoptera/i,
      /beetle/i,
      /wireworm/i,
    ],
  },
];

function findMatchingBuiltInEntry(
  category: CropThreatCategory,
  searchText: string
): CropThreatEntry | undefined {
  const lib =
    category === 'diseases'
      ? DISEASES_LIBRARY
      : category === 'pests'
      ? PESTS_LIBRARY
      : WEEDS_LIBRARY;

  const normalized = searchText.trim().toLowerCase();
  if (!normalized || normalized.length < 3) return undefined;

  for (const entry of Object.values(lib)) {
    const primaryUk = entry.nameUk.split('(')[0].trim().toLowerCase();
    const primaryEn = entry.nameEn.split('(')[0].trim().toLowerCase();
    const latinTokens = entry.latinName
      .toLowerCase()
      .split(/[/,()]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 5);

    if (
      (primaryUk.length >= 4 && normalized.includes(primaryUk)) ||
      (primaryEn.length >= 4 && normalized.includes(primaryEn)) ||
      latinTokens.some((lt) => normalized.includes(lt.split(' ')[0]))
    ) {
      return entry;
    }
  }
  return undefined;
}

/**
 * Automatically recognizes a disease, pest, or weed entered by the admin against
 * the application's built-in fungicide/insecticide/herbicide control spectrum.
 */
export function inferProgramThreatControlMatch(input: {
  category: CropThreatCategory;
  nameUk?: string;
  nameEn?: string;
  latinName?: string;
  subTypeUk?: string;
  fungicideControlKey?: 'bacteriosis' | 'phytophthora' | 'rots' | 'rootRots';
  rotDetailKey?: RotDiseaseKey;
  insecticideControlKey?: 'aphids' | 'thrips' | 'whiteflies' | 'mites' | 'lepidoptera' | 'coleoptera';
  weedKeywords?: string[];
}): InferredThreatProgramMatch | null {
  const searchText = [input.nameUk, input.nameEn, input.latinName, input.subTypeUk]
    .filter(Boolean)
    .join(' ')
    .trim();

  const builtInMatch = searchText ? findMatchingBuiltInEntry(input.category, searchText) : undefined;

  if (input.category === 'diseases') {
    if (input.rotDetailKey) {
      const rule = ROT_DISEASE_MATCH_RULES.find((r) => r.key === input.rotDetailKey);
      return {
        matchedLabelUk: rule?.labelUk || input.nameUk || input.rotDetailKey,
        matchedLabelEn: rule?.labelEn || input.nameEn || input.rotDetailKey,
        rotDetailKey: input.rotDetailKey,
        fungicideControlKey: input.fungicideControlKey || rule?.fungicideControlKey || 'rots',
        matchedBuiltInEntryId: builtInMatch?.id,
      };
    }

    if (input.fungicideControlKey) {
      const labelMap = {
        bacteriosis: { uk: 'Бактеріози', en: 'Bacterial diseases' },
        phytophthora: { uk: 'Фітофтороз / пероноспороз (ооміцети)', en: 'Late blight / downy mildew' },
        rootRots: { uk: 'Кореневі та прикореневі гнилі', en: 'Root rots' },
        rots: { uk: 'Гнилі та плямистості', en: 'Rots & leaf spots' },
      } as const;
      return {
        matchedLabelUk: labelMap[input.fungicideControlKey].uk,
        matchedLabelEn: labelMap[input.fungicideControlKey].en,
        fungicideControlKey: input.fungicideControlKey,
        matchedBuiltInEntryId: builtInMatch?.id,
      };
    }

    if (!searchText) return null;

    // 1. Check specific oomycetes (downy mildew / late blight) before powdery mildew!
    if (
      /фітофтор|фитофтор|пероноспор|несправжн[аяєї]\s+борошнист|мілдью|phytophthora|peronospora|pseudoperonospora|bremia|late blight|downy mildew/i.test(
        searchText
      )
    ) {
      return {
        matchedLabelUk: 'Фітофтороз / пероноспороз (ооміцети)',
        matchedLabelEn: 'Late blight / downy mildew',
        fungicideControlKey: 'phytophthora',
        matchedBuiltInEntryId: builtInMatch?.id,
      };
    }

    // 2. Check bacteriosis
    if (
      /бактер|xanthomonas|pseudomonas|clavibacter|erwinia|pectobacterium|мокра гниль|судинний бактеріоз|bacterial/i.test(
        searchText
      )
    ) {
      return {
        matchedLabelUk: 'Бактеріальні хвороби (бактеріози)',
        matchedLabelEn: 'Bacterial diseases',
        fungicideControlKey: 'bacteriosis',
        matchedBuiltInEntryId: builtInMatch?.id,
      };
    }

    // 3. Check the 10 specific rot & foliar fungal disease keys
    for (const rule of ROT_DISEASE_MATCH_RULES) {
      if (rule.patterns.some((re) => re.test(searchText))) {
        return {
          matchedLabelUk: rule.labelUk,
          matchedLabelEn: rule.labelEn,
          rotDetailKey: rule.key,
          fungicideControlKey: rule.fungicideControlKey,
          matchedBuiltInEntryId: builtInMatch?.id,
        };
      }
    }

    // 4. Check root rots / soilborne fungal diseases
    if (
      /коренев|прикоренев|чорна ніжк|кіла|ризоктоніоз|пітіум|вертицил|в['’]янен|вянен|pythium|rhizoctonia|verticillium|plasmodiophora|root rot|damping/i.test(
        searchText
      )
    ) {
      return {
        matchedLabelUk: 'Кореневі та прикореневі гнилі',
        matchedLabelEn: 'Root & soilborne rots',
        fungicideControlKey: 'rootRots',
        matchedBuiltInEntryId: builtInMatch?.id,
      };
    }

    // 5. Fallback to built-in disease match or generic fungal rots / spots
    if (builtInMatch && (builtInMatch.rotDetailKey || builtInMatch.fungicideControlKey)) {
      return {
        matchedLabelUk: builtInMatch.nameUk,
        matchedLabelEn: builtInMatch.nameEn,
        rotDetailKey: builtInMatch.rotDetailKey,
        fungicideControlKey: builtInMatch.fungicideControlKey,
        matchedBuiltInEntryId: builtInMatch.id,
      };
    }

    if (/гнил|плямист|ірж|парш|гельмінтоспор|аскохіт|сажк|puccinia|ascochyta|blight|spot|rot/i.test(searchText)) {
      return {
        matchedLabelUk: 'Грибкові гнилі та плямистості',
        matchedLabelEn: 'Fungal rots & leaf spots',
        fungicideControlKey: 'rots',
        matchedBuiltInEntryId: builtInMatch?.id,
      };
    }

    return null;
  }

  if (input.category === 'pests') {
    if (input.insecticideControlKey) {
      const rule = PEST_MATCH_RULES.find((r) => r.key === input.insecticideControlKey);
      return {
        matchedLabelUk: rule?.labelUk || input.insecticideControlKey,
        matchedLabelEn: rule?.labelEn || input.insecticideControlKey,
        insecticideControlKey: input.insecticideControlKey,
        matchedBuiltInEntryId: builtInMatch?.id,
      };
    }

    if (!searchText) return null;

    for (const rule of PEST_MATCH_RULES) {
      if (rule.patterns.some((re) => re.test(searchText))) {
        return {
          matchedLabelUk: rule.labelUk,
          matchedLabelEn: rule.labelEn,
          insecticideControlKey: rule.key,
          matchedBuiltInEntryId: builtInMatch?.id,
        };
      }
    }

    if (builtInMatch?.insecticideControlKey) {
      return {
        matchedLabelUk: builtInMatch.nameUk,
        matchedLabelEn: builtInMatch.nameEn,
        insecticideControlKey: builtInMatch.insecticideControlKey,
        matchedBuiltInEntryId: builtInMatch.id,
      };
    }

    return null;
  }

  // Weeds
  if (input.weedKeywords && input.weedKeywords.length > 0) {
    return {
      matchedLabelUk: input.nameUk || builtInMatch?.nameUk || 'Бур’ян',
      matchedLabelEn: input.nameEn || builtInMatch?.nameEn || 'Weed',
      weedKeywords: input.weedKeywords,
      matchedBuiltInEntryId: builtInMatch?.id,
    };
  }

  if (builtInMatch?.weedKeywords && builtInMatch.weedKeywords.length > 0) {
    return {
      matchedLabelUk: builtInMatch.nameUk,
      matchedLabelEn: builtInMatch.nameEn,
      weedKeywords: builtInMatch.weedKeywords,
      matchedBuiltInEntryId: builtInMatch.id,
    };
  }

  const weedNameUk = (input.nameUk || '').trim().toLowerCase();
  if (weedNameUk.length >= 4) {
    const tokens = weedNameUk
      .split(/[\s,()/]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 4 && !['види', 'звичайний', 'звичайна', 'польовий', 'польова', 'біла', 'чорний'].includes(w));
    if (tokens.length > 0) {
      return {
        matchedLabelUk: (input.nameUk || '').trim(),
        matchedLabelEn: (input.nameEn || input.nameUk || '').trim(),
        weedKeywords: tokens.slice(0, 4),
      };
    }
  }

  return null;
}

/**
 * Cross-references the application's real crop pesticide catalog (cropData[crop])
 * to surface matching products for the chosen crop & threat.
 */
export function getMatchedCatalogProductsForThreat(
  crop: CropType,
  threat: CropThreatEntry,
  effectiveCropData: Record<CropType, CropData> = cropData
): MatchedCatalogProduct[] {
  const data = effectiveCropData[crop];
  if (!data) return [];

  const dedupe = (items: MatchedCatalogProduct[]): MatchedCatalogProduct[] => {
    const seen = new Set<string>();
    const out: MatchedCatalogProduct[] = [];
    for (const item of items) {
      const key = item.productName.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  };

  const inferred = inferProgramThreatControlMatch(threat);
  const effectiveRotKey = threat.rotDetailKey || inferred?.rotDetailKey;
  const effectiveFungicideKey = threat.fungicideControlKey || inferred?.fungicideControlKey;
  const effectiveInsecticideKey = threat.insecticideControlKey || inferred?.insecticideControlKey;
  const effectiveWeedKeywords =
    threat.weedKeywords && threat.weedKeywords.length > 0
      ? threat.weedKeywords
      : inferred?.weedKeywords || [];
  const effectiveZone = getEffectiveThreatHabitatZone(threat);

  // Helper to match products by active ingredient text for admin-created custom threats
  const aiTokens = threat.activeIngredients
    .flatMap((ai) => `${ai.nameUk} ${ai.nameEn}`.split(/[/+,()]/))
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length >= 5);

  const matchesByActiveIngredient = (aiUk?: string, aiEn?: string): boolean => {
    if (aiTokens.length === 0) return false;
    const haystack = `${aiUk || ''} ${aiEn || ''}`.toLowerCase();
    return aiTokens.some((tok) => haystack.includes(tok));
  };

  if (threat.category === 'diseases') {
    const fungicides: Fungicide[] = data.fungicides || [];
    const matched = fungicides
      .filter((f) => {
        if (effectiveRotKey) {
          const rotDetails = getEffectiveFungicideRotDetails(f.productName, f.rotDetails);
          if (rotDetails && rotDetails[effectiveRotKey]) {
            return true;
          }
          if (effectiveFungicideKey === 'rootRots' && f.controls?.rootRots) {
            return true;
          }
          return false;
        }
        if (effectiveFungicideKey && f.controls?.[effectiveFungicideKey]) {
          return true;
        }
        if (!effectiveFungicideKey && !effectiveRotKey) {
          return matchesByActiveIngredient(f.activeIngredient, f.activeIngredientEN);
        }
        return false;
      })
      .map((f) => {
        const resolved = resolveGroupCodeForIngredient('diseases', f.activeIngredient, f.fracCode);
        const soilApplication = getEffectiveSoilApplicationProfile({
          productName: f.productName,
          productType: 'fungicide',
          applicationType: f.applicationType,
          soilApplication: f.soilApplication,
        });
        return {
          productName: f.productName,
          activeIngredient: formatIngredientDisplayName(f.activeIngredient),
          activeIngredientEN: f.activeIngredientEN
            ? formatIngredientDisplayName(f.activeIngredientEN)
            : undefined,
          code: resolved.groupCode || undefined,
          extraNote:
            effectiveZone === 'soil' && supportsSoilApplication(soilApplication) && soilApplication.soilRate
              ? soilApplication.soilRate
              : f.rateField || f.rateHome || undefined,
          soilApplication,
        };
      });
    const deduped = dedupe(matched);
    if (effectiveZone === 'soil') {
      deduped.sort((a, b) => {
        const rank = (cap?: SoilApplicationProfile['capability']) =>
          cap === 'soil_only' ? 0 : cap === 'dual' ? 1 : 2;
        const diff = rank(a.soilApplication?.capability) - rank(b.soilApplication?.capability);
        if (diff !== 0) return diff;
        return a.productName.localeCompare(b.productName, 'uk');
      });
    }
    return deduped.slice(0, 24);
  }

  if (threat.category === 'pests') {
    const isSoilPest = effectiveZone === 'soil';
    const isNematodePest =
      isSoilPest &&
      (threat.id === 'rootKnotNematode' ||
        /нематод|nematod|meloidogyne|ditylenchus/i.test(
          `${threat.nameUk} ${threat.nameEn} ${threat.latinName} ${threat.subTypeUk}`
        ));

    const collectSoilPestProductsForCropData = (
      targetData: CropData,
      fromGeneralCatalog: boolean
    ): MatchedCatalogProduct[] => {
      const found: MatchedCatalogProduct[] = [];

      if (!isNematodePest) {
        for (const i of targetData.insecticides || []) {
          const soilApplication = getEffectiveSoilApplicationProfile({
            productName: i.productName,
            productType: 'insecticide',
            applicationType: i.applicationType,
            soilApplication: i.soilApplication,
          });
          if (!supportsSoilApplication(soilApplication)) continue;

          const matchedByControl = effectiveInsecticideKey
            ? Boolean(i.controls?.[effectiveInsecticideKey])
            : false;
          const matchedByAi = matchesByActiveIngredient(i.activeIngredient, i.activeIngredientEN);
          if (!matchedByControl && !matchedByAi) continue;

          const resolved = resolveGroupCodeForIngredient('pests', i.activeIngredient, i.iracCode);
          found.push({
            productName: i.productName,
            activeIngredient: formatIngredientDisplayName(i.activeIngredient),
            activeIngredientEN: i.activeIngredientEN
              ? formatIngredientDisplayName(i.activeIngredientEN)
              : undefined,
            code: resolved.groupCode || undefined,
            extraNote: soilApplication.soilRate || i.rateField || i.rateHome || undefined,
            soilApplication,
            ...(fromGeneralCatalog ? { fromGeneralCatalog: true } : {}),
          });
        }
      }

      // Include soil nematicides (e.g. Веранго / Велум) and soil insecto-fungicide tuber treatments (e.g. Селест Топ)
      for (const f of targetData.fungicides || []) {
        const soilApplication = getEffectiveSoilApplicationProfile({
          productName: f.productName,
          productType: 'fungicide',
          applicationType: f.applicationType,
          soilApplication: f.soilApplication,
        });
        if (!supportsSoilApplication(soilApplication)) continue;

        const normName = f.productName.trim().toLowerCase();
        const matchedByAi = matchesByActiveIngredient(f.activeIngredient, f.activeIngredientEN);
        const isNematodeProduct =
          isNematodePest && (matchedByAi || /веранго|велум|немат/i.test(normName));
        const isInsectoFungicideSoil =
          !isNematodePest &&
          (/селест топ/i.test(normName) ||
            (/тіаметоксам|імідаклоприд|клотіанідин|thiamethoxam|imidacloprid|clothianidin/i.test(
              `${f.activeIngredient} ${f.activeIngredientEN || ''}`
            ) &&
              matchedByAi));

        if (!isNematodeProduct && !isInsectoFungicideSoil) continue;

        const resolved = resolveGroupCodeForIngredient('diseases', f.activeIngredient, f.fracCode);
        found.push({
          productName: f.productName,
          activeIngredient: formatIngredientDisplayName(f.activeIngredient),
          activeIngredientEN: f.activeIngredientEN
            ? formatIngredientDisplayName(f.activeIngredientEN)
            : undefined,
          code: resolved.groupCode || undefined,
          extraNote: soilApplication.soilRate || f.rateField || f.rateHome || undefined,
          soilApplication,
          ...(fromGeneralCatalog ? { fromGeneralCatalog: true } : {}),
        });
      }

      return found;
    };

    if (isSoilPest) {
      let matched = collectSoilPestProductsForCropData(data, false);

      // If no specific soil products were listed directly on this crop, fallback to any soil_only insecticides on this crop (for non-nematodes)
      if (matched.length === 0 && !isNematodePest) {
        for (const i of data.insecticides || []) {
          const soilApplication = getEffectiveSoilApplicationProfile({
            productName: i.productName,
            productType: 'insecticide',
            applicationType: i.applicationType,
            soilApplication: i.soilApplication,
          });
          if (soilApplication.capability !== 'soil_only') continue;
          const resolved = resolveGroupCodeForIngredient('pests', i.activeIngredient, i.iracCode);
          matched.push({
            productName: i.productName,
            activeIngredient: formatIngredientDisplayName(i.activeIngredient),
            activeIngredientEN: i.activeIngredientEN
              ? formatIngredientDisplayName(i.activeIngredientEN)
              : undefined,
            code: resolved.groupCode || undefined,
            extraNote: soilApplication.soilRate || i.rateField || i.rateHome || undefined,
            soilApplication,
          });
        }
      }

      // Final fallback across the full catalog so soil pests (e.g. nematodes) always get soil-application product recommendations
      if (matched.length === 0) {
        for (const otherCrop of Object.values(CropType)) {
          const otherData = effectiveCropData[otherCrop];
          if (!otherData) continue;
          matched.push(...collectSoilPestProductsForCropData(otherData, true));
        }
      }

      const dedupedSoil = dedupe(matched);
      dedupedSoil.sort((a, b) => {
        const rank = (cap?: SoilApplicationProfile['capability']) =>
          cap === 'soil_only' ? 0 : cap === 'dual' ? 1 : 2;
        const diff = rank(a.soilApplication?.capability) - rank(b.soilApplication?.capability);
        if (diff !== 0) return diff;
        return a.productName.localeCompare(b.productName, 'uk');
      });
      return dedupedSoil.slice(0, 24);
    }

    const insecticides: Insecticide[] = data.insecticides || [];
    const matched = insecticides
      .filter((i) =>
        effectiveInsecticideKey
          ? Boolean(i.controls?.[effectiveInsecticideKey])
          : matchesByActiveIngredient(i.activeIngredient, i.activeIngredientEN)
      )
      .map((i) => {
        const resolved = resolveGroupCodeForIngredient('pests', i.activeIngredient, i.iracCode);
        const soilApplication = getEffectiveSoilApplicationProfile({
          productName: i.productName,
          productType: 'insecticide',
          applicationType: i.applicationType,
          soilApplication: i.soilApplication,
        });
        return {
          productName: i.productName,
          activeIngredient: formatIngredientDisplayName(i.activeIngredient),
          activeIngredientEN: i.activeIngredientEN
            ? formatIngredientDisplayName(i.activeIngredientEN)
            : undefined,
          code: resolved.groupCode || undefined,
          extraNote: i.rateField || i.rateHome || undefined,
          soilApplication,
        };
      });
    return dedupe(matched).slice(0, 24);
  }

  if (threat.category === 'weeds') {
    const herbicides: Herbicide[] = data.herbicides || [];
    const hasKeywords = effectiveWeedKeywords.length > 0;
    const keywords = effectiveWeedKeywords.map((k) => k.toLowerCase());
    const matched: MatchedCatalogProduct[] = [];
    for (const h of herbicides) {
      const soilApplication = getEffectiveSoilApplicationProfile({
        productName: h.productName,
        productType: 'herbicide',
        applicationTime: h.applicationTime,
        soilApplication: h.soilApplication,
      });
      if (hasKeywords) {
        const sensitive = (h.spectrum?.sensitive || []).map((w) => w.toLowerCase());
        const moderate = (h.spectrum?.moderatelySensitive || []).map((w) => w.toLowerCase());
        const isSensitive = sensitive.some((w) => keywords.some((kw) => w.includes(kw)));
        const isModerate = !isSensitive && moderate.some((w) => keywords.some((kw) => w.includes(kw)));
        if (isSensitive || isModerate) {
          matched.push({
            productName: h.productName,
            activeIngredient: formatIngredientDisplayName(h.activeIngredient),
            activeIngredientEN: h.activeIngredientEN
              ? formatIngredientDisplayName(h.activeIngredientEN)
              : undefined,
            code: h.applicationTime ? `${h.applicationTime}` : undefined,
            extraNote: isSensitive ? 'чутливий' : 'помірно чутливий',
            soilApplication,
          });
        }
      } else if (matchesByActiveIngredient(h.activeIngredient, h.activeIngredientEN)) {
        matched.push({
          productName: h.productName,
          activeIngredient: formatIngredientDisplayName(h.activeIngredient),
          activeIngredientEN: h.activeIngredientEN
            ? formatIngredientDisplayName(h.activeIngredientEN)
            : undefined,
          code: h.applicationTime ? `${h.applicationTime}` : undefined,
          soilApplication,
        });
      }
    }
    return dedupe(matched).slice(0, 24);
  }

  return [];
}

/**
 * Derives deduplicated ActiveIngredientGuide entries directly from matched catalog products.
 */
export function deriveActiveIngredientsFromCatalogProducts(
  category: CropThreatCategory,
  products: MatchedCatalogProduct[],
  maxItems = 14
): ActiveIngredientGuide[] {
  const byAi = new Map<
    string,
    {
      nameUk: string;
      nameEn: string;
      groupCode: string;
      products: string[];
    }
  >();

  for (const prod of products) {
    const key = normalizeIngredientKey(prod.activeIngredient);
    if (!key) continue;
    const existing = byAi.get(key);
    if (existing) {
      if (!existing.products.includes(prod.productName)) {
        existing.products.push(prod.productName);
      }
      if (!existing.nameEn && prod.activeIngredientEN) {
        existing.nameEn = formatIngredientDisplayName(prod.activeIngredientEN);
      }
      if (!existing.groupCode && prod.code && /^(FRAC|IRAC|HRAC)\b/i.test(prod.code)) {
        existing.groupCode = prod.code;
      }
      continue;
    }

    const resolved = resolveGroupCodeForIngredient(
      category,
      prod.activeIngredient,
      prod.code && /^(FRAC|IRAC|HRAC)\b/i.test(prod.code) ? prod.code : undefined
    );
    byAi.set(key, {
      nameUk: formatIngredientDisplayName(prod.activeIngredient),
      nameEn: prod.activeIngredientEN
        ? formatIngredientDisplayName(prod.activeIngredientEN)
        : formatIngredientDisplayName(prod.activeIngredient),
      groupCode: resolved.groupCode,
      products: [prod.productName],
    });
  }

  return Array.from(byAi.values())
    .slice(0, maxItems)
    .map((item) => {
      const sample = item.products.slice(0, 3).join(', ');
      const extra = item.products.length > 3 ? ` (+${item.products.length - 3})` : '';
      return {
        nameUk: item.nameUk,
        nameEn: item.nameEn || item.nameUk,
        ...(item.groupCode ? { groupCode: item.groupCode } : {}),
        noteUk: `Препарати в програмі: ${sample}${extra}`,
        noteEn: `Catalog products: ${sample}${extra}`,
      };
    });
}

export interface AutoSuggestedThreatControlResult {
  match: InferredThreatProgramMatch;
  products: MatchedCatalogProduct[];
  activeIngredients: ActiveIngredientGuide[];
}

/**
 * Given an admin's draft disease/pest/weed name & selected crops, automatically infers
 * the program control key and gathers effective products and active ingredients from cropData.
 */
export function getAutoSuggestedForThreatDraft(draft: {
  category: CropThreatCategory;
  crops: CropType[];
  nameUk: string;
  nameEn?: string;
  latinName?: string;
  subTypeUk?: string;
  fungicideControlKey?: 'bacteriosis' | 'phytophthora' | 'rots' | 'rootRots';
  rotDetailKey?: RotDiseaseKey;
  insecticideControlKey?: 'aphids' | 'thrips' | 'whiteflies' | 'mites' | 'lepidoptera' | 'coleoptera';
  weedKeywords?: string[];
}): AutoSuggestedThreatControlResult | null {
  const match = inferProgramThreatControlMatch(draft);
  if (!match) return null;

  const syntheticThreat: CropThreatEntry = {
    id: '__draft__',
    category: draft.category,
    nameUk: draft.nameUk,
    nameEn: draft.nameEn || draft.nameUk,
    latinName: draft.latinName || '',
    subTypeUk: draft.subTypeUk || '',
    subTypeEn: draft.subTypeUk || '',
    riskLevel: 'high',
    descriptionUk: '',
    descriptionEn: '',
    identificationUk: [],
    identificationEn: [],
    differentialTipUk: '',
    differentialTipEn: '',
    activeIngredients: [],
    fungicideControlKey: match.fungicideControlKey,
    rotDetailKey: match.rotDetailKey,
    insecticideControlKey: match.insecticideControlKey,
    weedKeywords: match.weedKeywords,
  };

  const targetCrops = draft.crops.length > 0 ? draft.crops : Object.values(CropType);
  const seenProducts = new Set<string>();
  const products: MatchedCatalogProduct[] = [];

  for (const crop of targetCrops) {
    const matchedForCrop = getMatchedCatalogProductsForThreat(crop, syntheticThreat);
    for (const prod of matchedForCrop) {
      const key = prod.productName.trim().toLowerCase();
      if (seenProducts.has(key)) continue;
      seenProducts.add(key);
      products.push(prod);
    }
  }

  // Fallback across all crops if the chosen crop subset had zero entries for this threat
  if (products.length === 0 && draft.crops.length > 0) {
    for (const crop of Object.values(CropType)) {
      const matchedForCrop = getMatchedCatalogProductsForThreat(crop, syntheticThreat);
      for (const prod of matchedForCrop) {
        const key = prod.productName.trim().toLowerCase();
        if (seenProducts.has(key)) continue;
        seenProducts.add(key);
        products.push(prod);
      }
    }
  }

  if (products.length === 0) return null;

  const activeIngredients = deriveActiveIngredientsFromCatalogProducts(draft.category, products, 16);

  return {
    match,
    products: products.slice(0, 24),
    activeIngredients,
  };
}

export interface ProgramActiveIngredientOption {
  key: string;
  nameUk: string;
  nameEn: string;
  groupCode: string;
  sampleProducts: string[];
  defaultNoteUk: string;
  defaultNoteEn: string;
  inSelectedCrops: boolean;
}

function normalizeIngredientSpacing(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\+\s*/g, ' + ')
    .replace(/\s+/g, ' ');
}

function formatIngredientDisplayName(raw: string): string {
  const cleaned = normalizeIngredientSpacing(raw);
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function normalizeIngredientKey(raw: string): string {
  return normalizeIngredientSpacing(raw).toLowerCase();
}

function resolveGroupCodeForIngredient(
  category: CropThreatCategory,
  rawAiUk: string,
  explicitCode?: string
): { groupCode: string; classNoteUk: string; classNoteEn: string } {
  if (category === 'weeds') {
    return { groupCode: '', classNoteUk: '', classNoteEn: '' };
  }

  const prefix = category === 'diseases' ? 'FRAC' : 'IRAC';
  if (explicitCode && explicitCode.trim()) {
    const trimmed = explicitCode.trim();
    return {
      groupCode: trimmed.toUpperCase().startsWith(prefix) ? trimmed : `${prefix} ${trimmed}`,
      classNoteUk: '',
      classNoteEn: '',
    };
  }

  const lookup = category === 'diseases' ? FUNGICIDE_AI_TO_FRAC : INSECTICIDE_AI_TO_IRAC;
  const metaMap = category === 'diseases' ? FRAC_CLASSES : IRAC_CLASSES;
  const parts = normalizeIngredientSpacing(rawAiUk)
    .toLowerCase()
    .split(' + ')
    .map((p) => p.trim())
    .filter(Boolean);

  const codes: string[] = [];
  const groupNamesUk: string[] = [];
  const groupNamesEn: string[] = [];

  for (const part of parts) {
    let code = lookup[part];
    if (!code) {
      for (const [knownKey, knownCode] of Object.entries(lookup)) {
        if (part.includes(knownKey) || knownKey.includes(part)) {
          code = knownCode;
          break;
        }
      }
    }
    if (code && !codes.includes(code)) {
      codes.push(code);
      const meta = metaMap[code];
      if (meta) {
        if (meta.groupNameUK && !groupNamesUk.includes(meta.groupNameUK)) {
          groupNamesUk.push(meta.groupNameUK);
        }
        if (meta.groupNameEN && !groupNamesEn.includes(meta.groupNameEN)) {
          groupNamesEn.push(meta.groupNameEN);
        }
      }
    }
  }

  return {
    groupCode: codes.length > 0 ? `${prefix} ${codes.join(' + ')}` : '',
    classNoteUk: groupNamesUk.slice(0, 2).join(' + '),
    classNoteEn: groupNamesEn.slice(0, 2).join(' + '),
  };
}

/**
 * Collects unique active ingredients available in the app's pesticide catalog
 * (fungicides for diseases, insecticides for pests, herbicides for weeds),
 * enriched with FRAC/IRAC codes and sample product names.
 */
export function getProgramActiveIngredientOptions(
  category: CropThreatCategory,
  selectedCrops: CropType[] = []
): ProgramActiveIngredientOption[] {
  const selectedCropSet = new Set<CropType>(selectedCrops);
  const map = new Map<
    string,
    {
      nameUk: string;
      nameEn: string;
      groupCode: string;
      products: Set<string>;
      defaultNoteUk: string;
      defaultNoteEn: string;
      inSelectedCrops: boolean;
    }
  >();

  const registerItem = (
    crop: CropType,
    rawAiUk: string,
    rawAiEn: string | undefined,
    productName: string,
    explicitCode?: string,
    fallbackNoteUk?: string,
    fallbackNoteEn?: string
  ) => {
    const key = normalizeIngredientKey(rawAiUk);
    if (!key) return;

    const existing = map.get(key);
    const inSelected = selectedCropSet.has(crop);
    if (existing) {
      if (productName) existing.products.add(productName.trim());
      if (inSelected) existing.inSelectedCrops = true;
      if (!existing.nameEn && rawAiEn?.trim()) {
        existing.nameEn = formatIngredientDisplayName(rawAiEn);
      }
      if (!existing.groupCode && explicitCode) {
        const resolved = resolveGroupCodeForIngredient(category, rawAiUk, explicitCode);
        if (resolved.groupCode) existing.groupCode = resolved.groupCode;
      }
      return;
    }

    const { groupCode, classNoteUk, classNoteEn } = resolveGroupCodeForIngredient(
      category,
      rawAiUk,
      explicitCode
    );
    const products = new Set<string>();
    if (productName?.trim()) products.add(productName.trim());

    map.set(key, {
      nameUk: formatIngredientDisplayName(rawAiUk),
      nameEn: rawAiEn?.trim() ? formatIngredientDisplayName(rawAiEn) : '',
      groupCode,
      products,
      defaultNoteUk: classNoteUk || fallbackNoteUk || '',
      defaultNoteEn: classNoteEn || fallbackNoteEn || '',
      inSelectedCrops: inSelected,
    });
  };

  for (const crop of Object.values(CropType)) {
    const data = cropData[crop];
    if (!data) continue;

    if (category === 'diseases') {
      for (const f of data.fungicides || []) {
        const fallbackUk =
          f.category === 1
            ? 'Контактний фунгіцид'
            : f.category === 3
            ? 'Біологічний фунгіцид'
            : 'Системний фунгіцид';
        const fallbackEn =
          f.category === 1
            ? 'Contact fungicide'
            : f.category === 3
            ? 'Biological fungicide'
            : 'Systemic fungicide';
        registerItem(
          crop,
          f.activeIngredient,
          f.activeIngredientEN,
          f.productName,
          f.fracCode,
          fallbackUk,
          fallbackEn
        );
      }
    } else if (category === 'pests') {
      for (const i of data.insecticides || []) {
        const fallbackUk = i.systemicType
          ? `Інсектицид (${i.systemicType})`
          : 'Інсектицид';
        registerItem(
          crop,
          i.activeIngredient,
          i.activeIngredientEN,
          i.productName,
          i.iracCode,
          fallbackUk,
          'Insecticide'
        );
      }
    } else {
      for (const h of data.herbicides || []) {
        const timingUk =
          h.applicationTime === 'до'
            ? 'Досходовий / ґрунтовий гербіцид'
            : h.applicationTime === 'після'
            ? 'Післясходовий гербіцид'
            : 'Гербіцид до та після сходів';
        const timingEn =
          h.applicationTime === 'до'
            ? 'Pre-emergence / soil herbicide'
            : h.applicationTime === 'після'
            ? 'Post-emergence herbicide'
            : 'Pre/post-emergence herbicide';
        registerItem(
          crop,
          h.activeIngredient,
          h.activeIngredientEN,
          h.productName,
          undefined,
          timingUk,
          timingEn
        );
      }
    }
  }

  return Array.from(map.entries())
    .map(([key, item]) => ({
      key,
      nameUk: item.nameUk,
      nameEn: item.nameEn,
      groupCode: item.groupCode,
      sampleProducts: Array.from(item.products).slice(0, 4),
      defaultNoteUk: item.defaultNoteUk,
      defaultNoteEn: item.defaultNoteEn,
      inSelectedCrops: item.inSelectedCrops,
    }))
    .sort((a, b) => a.nameUk.localeCompare(b.nameUk, 'uk'));
}

