import { CropData, CropType } from '../types';
import { cropData } from './cropData';
import {
  CloudCropReferenceEntry,
  CropThreatCategory,
  CrossCropMatchedProduct,
  deriveActiveIngredientsFromCatalogProducts,
  getAllMergedThreatsByCategory,
  getEffectiveThreatHabitatZone,
  getHabitatZoneLabel,
  ResolvedCropThreatEntry,
} from './cropsReferenceData';

export type WeedLifeFormGroup = 'annualBroadleaf' | 'annualGrass' | 'perennial';

export type UnifiedThreatDbMode = 'all' | 'diseases' | 'pests' | 'weeds';

interface CanonicalSpectrumWeedDef {
  id: string;
  nameUk: string;
  nameEn: string;
  latinName: string;
  subTypeUk: string;
  subTypeEn: string;
  lifeForm: WeedLifeFormGroup;
  riskLevel: 'high' | 'medium';
  descriptionUk: string;
  descriptionEn: string;
  identificationUk: string[];
  identificationEn: string[];
  differentialTipUk: string;
  differentialTipEn: string;
  keywords: string[];
}

/**
 * Generic non-species catch-all labels found in herbicide spectrum descriptions
 * that should not be promoted as standalone weed species entries.
 */
const GENERIC_SPECTRUM_PATTERNS: RegExp[] = [
  /^всі види бур'?янів$/i,
  /^багаторічні бур'?яни$/i,
  /^багаторічні злакові/i,
  /^однорічні (злакові|дводольні|бур'?яни)/i,
  /^хрестоцвіті(\s+бур'?яни)?$/i,
  /^амарантові та інші$/i,
  /^дводольні бур'?яни$/i,
  /^злакові бур'?яни$/i,
];

/**
 * Taxonomic normalization & agronomic descriptions for all weed species extracted
 * from herbicide spectra across the program's crop catalogs (beyond the 14 core weeds
 * in WEEDS_LIBRARY).
 */
const CANONICAL_SPECTRUM_WEEDS: CanonicalSpectrumWeedDef[] = [
  {
    id: 'weed_fumaria',
    nameUk: 'Рутка лікарська',
    nameEn: 'Common Fumitory',
    latinName: 'Fumaria officinalis',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Поширений ярий однорічний бур’ян із сизуватим восковим нальотом на розсічених листках, що часто засмічує посіви цибулі, моркви, буряка, капусти й картоплі.',
    descriptionEn: 'Common annual broadleaf weed with waxy glaucous dissected foliage infesting onions, carrots, beets, brassicas, and potatoes.',
    identificationUk: [
      'Сім’ядолі довгі, вузьколінійні; перші листки двічі перисторозсічені, сизо-зелені.',
      'Стебло розгалужене, сланке або висхідне; квітки дрібні рожево-пурпурові в китицях.',
    ],
    identificationEn: [
      'Long linear cotyledons; bipinnately divided blue-green true leaves.',
      'Branched sprawling stem with small pink-purple tubular flowers in racemes.',
    ],
    differentialTipUk: 'Через сизий восковий наліт післясходові обробки ефективні лише у фазі сім’ядоль — 2 справжніх листків.',
    differentialTipEn: 'Waxy cuticle makes post-emergence control effective only from cotyledon to 2-leaf stage.',
    keywords: ['рутка лікарська', 'рутка аптечна', 'рутка'],
  },
  {
    id: 'weed_matricaria',
    nameUk: 'Ромашка (види) та триреберник непахучий',
    nameEn: 'Chamomile & Scentless Mayweed',
    latinName: 'Matricaria chamomilla / Tripleurospermum inodorum',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Група дуже поширених бур’янів родини айстрових, що формують густу розетку з осені або ранньої весни та сильно пригнічують моркву, цибулю, буряк і капусту.',
    descriptionEn: 'Widespread Asteraceae weeds forming dense spring or overwintering rosettes that compete strongly in carrots, onions, beets, and cabbage.',
    identificationUk: [
      'Листки дрібно перисторозсічені на ниткоподібні частки, схожі на кріп.',
      'Суцвіття-кошики з білими крайовими пелюстками та жовтою опуклою серединкою.',
    ],
    identificationEn: [
      'Finely divided fern-like leaves resembling dill.',
      'Daisy-like flower heads with white ray petals and domed yellow centers.',
    ],
    differentialTipUk: 'Ромашка лікарська має виразний аромат і порожнисте квітколоже, тоді як триреберник непахучий запаху не має.',
    differentialTipEn: 'Wild chamomile is aromatic with a hollow receptacle, whereas scentless mayweed has no odor.',
    keywords: ['ромашк', 'ромашок', 'триреберник', 'трехреберник', 'хамоміла'],
  },
  {
    id: 'weed_anthemis',
    nameUk: 'Роман польовий (пупавка)',
    nameEn: 'Corn Chamomile',
    latinName: 'Anthemis arvensis',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Зимуючий однорічний бур’ян легких ґрунтів, близький до ромашки; швидко формує розгалужений кущ на овочевих посівах ранніх строків сівби.',
    descriptionEn: 'Winter/spring annual broadleaf of lighter soils closely resembling chamomile; branches rapidly in early-seeded vegetables.',
    identificationUk: [
      'Листки двічі перисторозсічені, м’яко опушені, сірувато-зелені.',
      'Кошики поодинокі, білі з жовтим центром; квітколоже виповнене з лусочками.',
    ],
    identificationEn: [
      'Softly hairy gray-green finely lobed leaves.',
      'Solitary white-and-yellow daisy heads with chaffy solid receptacles.',
    ],
    differentialTipUk: 'На відміну від ромашки, листки й стебла роману польового відчутно опушені та не мають характерного аптечного запаху.',
    differentialTipEn: 'Distinguished from true chamomile by softly pubescent stems/foliage and lack of sweet chamomile scent.',
    keywords: ['роман польовий', 'роман', 'пупавка', 'пупавки'],
  },
  {
    id: 'weed_datura',
    nameUk: 'Дурман звичайний',
    nameEn: 'Jimsonweed',
    latinName: 'Datura stramonium',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Потужний теплолюбний отруйний бур’ян родини пасльонових. Формує високе розгалужене стебло, сильно затінює овочі й є резерватором вірусів та шкідників пасльонових.',
    descriptionEn: 'Vigorous warm-season toxic solanaceous annual weed that shades vegetables and hosts solanaceous pests and viruses.',
    identificationUk: [
      'Сім’ядолі великі, ланцетні, з неприємним специфічним запахом при розтиранні.',
      'Листки великі, виїмчасто-зубчасті; білі лійкоподібні квітки та колючі коробочки.',
    ],
    identificationEn: [
      'Large lanceolate cotyledons with a rank odor when crushed.',
      'Large jaggedly toothed leaves, white trumpet flowers, and spiny seed capsules.',
    ],
    differentialTipUk: 'Стійкий до багатьох гербіцидів на пасльонових — критично контролювати ґрунтовими схемами та у фазі сім’ядоль.',
    differentialTipEn: 'Tolerates many solanaceous herbicides — target pre-emergence or at cotyledon stage.',
    keywords: ['дурман'],
  },
  {
    id: 'weed_galeopsis',
    nameUk: 'Жабрій звичайний',
    nameEn: 'Common Hemp-nettle',
    latinName: 'Galeopsis tetrahit',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Ярий однорічний бур’ян вологих і родючих ґрунтів із жорсткощетинистим чотиригранним стеблом, поширений у посівах буряка, капусти, моркви й картоплі.',
    descriptionEn: 'Annual broadleaf of fertile moist soils with bristly square stems common in beets, cabbage, carrots, and potatoes.',
    identificationUk: [
      'Сім’ядолі великі, округлі з двома характерними «вушками» біля основи.',
      'Стебло чотиригранне, потовщене під вузлами, вкрите жорсткими щетинками.',
    ],
    identificationEn: [
      'Large rounded cotyledons with two distinctive basal lobes.',
      'Square stem swollen below nodes and covered with stiff bristles.',
    ],
    differentialTipUk: 'На відміну від кропиви жалкої не пече, а має характерні потовщені вузли стебла.',
    differentialTipEn: 'Unlike stinging nettle it does not sting and has conspicuously swollen stem nodes.',
    keywords: ['жабрій'],
  },
  {
    id: 'weed_viola',
    nameUk: 'Фіалка польова та триколірна',
    nameEn: 'Field Pansy',
    latinName: 'Viola arvensis / Viola tricolor',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Холодостійкий бур’ян, що сходить рано навесні та восени й нерідко «проскакує» стандартні ґрунтові схеми на цибулі, моркві, капусті та буряку.',
    descriptionEn: 'Cool-season annual emerging early spring and fall, often escaping standard pre-emergence screens in onions, carrots, cabbage, and beets.',
    identificationUk: [
      'Сім’ядолі округлі з виїмкою на верхівці; листки овальні з великими перистими прилистками.',
      'Дрібні біло-жовті або фіолетово-жовті квітки неправильної форми.',
    ],
    identificationEn: [
      'Rounded notched cotyledons; oval leaves with prominent leaf-like stipules.',
      'Small cream-yellow or purple-yellow pansy-like flowers.',
    ],
    differentialTipUk: 'Багато гербіцидів мають лише помірну дію по фіалці — перевіряйте чутливість у фазі до 2 справжніх листків.',
    differentialTipEn: 'Several vegetable herbicides show partial activity on pansy — apply before the 2-leaf stage.',
    keywords: ['фіалка'],
  },
  {
    id: 'weed_veronica',
    nameUk: 'Вероніка (види: персидська, плющолиста)',
    nameEn: 'Speedwells (Persian, Ivy-leaved)',
    latinName: 'Veronica persica / Veronica hederifolia',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Низькорослі сланкі холодостійкі бур’яни, які швидко вкривають поверхню ґрунту ранньою весною, перехоплюючи вологу й поживні речовини у молодих овочів.',
    descriptionEn: 'Low-growing prostrate cool-season annuals forming dense spring mats that rob moisture and nutrients from young vegetable seedlings.',
    identificationUk: [
      'Сланкі розгалужені стебла із супротивними округло-зубчастими або лопатевими листками.',
      'Дрібні небесно-блакитні або блідо-лілові квітки на тонких квітконіжках.',
    ],
    identificationEn: [
      'Prostrate branching stems with opposite toothed or lobed leaves.',
      'Small sky-blue or pale lilac flowers on slender stalks.',
    ],
    differentialTipUk: 'Утворює ранній килим одночасно із зірочником середнім; добре контролюється ранніми досходовими обробками.',
    differentialTipEn: 'Forms early mats alongside chickweed; well controlled by timely pre-emergence residuals.',
    keywords: ['вероніка', 'види вероніки'],
  },
  {
    id: 'weed_lamium',
    nameUk: 'Глуха кропива пурпурова та стеблообгортна',
    nameEn: 'Purple Deadnettle & Henbit',
    latinName: 'Lamium purpureum / Lamium amplexicaule',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Ранньовесняні та зимуючі бур’яни родини губоцвітих, що рясно ростуть на родючих пухких овочевих ґрунтах і є додатковим резерватором нематод і вірусів.',
    descriptionEn: 'Early-spring and winter annual mint-family weeds thriving on fertile vegetable soils and serving as alternate hosts for nematodes and viruses.',
    identificationUk: [
      'Чотиригранне стебло без жалких волосків; супротивні зморшкуваті серцеподібні листки.',
      'Верхівкові листки з пурпуровим відтінком, квітки рожево-фіолетові у пазухах.',
    ],
    identificationEn: [
      'Non-stinging square stems with opposite crinkled heart-shaped leaves.',
      'Upper leaves often purple-tinted with tubular pink-purple flowers in whorls.',
    ],
    differentialTipUk: 'На відміну від кропиви жалкої має чотиригранне стебло й пурпурово-рожеві квітки та не жалить.',
    differentialTipEn: 'Square stem, pink-purple flowers, and absence of stinging hairs separate it from Urtica.',
    keywords: ['глуха кропива', 'кропива глуха', 'кропиву глуху', 'яснотка'],
  },
  {
    id: 'weed_urtica',
    nameUk: 'Кропива жалка',
    nameEn: 'Small Stinging Nettle',
    latinName: 'Urtica urens',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Азотолюбний однорічний бур’ян інтенсивних овочевих полів із високим рівнем живлення, що ускладнює ручний догляд і збирання врожаю.',
    descriptionEn: 'Nitrogen-loving annual weed of intensively fertilized vegetable beds that hampers hand weeding and harvesting.',
    identificationUk: [
      'Супротивні овальні глибокопилчасті листки вкриті прозорими жалкими волосками.',
      'Зеленуваті непоказні суцвіття в пазухах листків.',
    ],
    identificationEn: [
      'Opposite oval coarsely serrated leaves armed with stinging hairs.',
      'Inconspicuous greenish flower clusters in leaf axils.',
    ],
    differentialTipUk: 'Має глибокозубчастий край листка і жалкі волоски вже на стадії першої пари справжніх листків.',
    differentialTipEn: 'Deeply serrated leaves and stinging hairs appear as early as the first true leaf pair.',
    keywords: ['кропива жалка', 'кропива (види)', 'види кропиви'],
  },
  {
    id: 'weed_anagallis',
    nameUk: 'Курячі очка польові',
    nameEn: 'Scarlet Pimpernel',
    latinName: 'Anagallis arvensis',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Низькорослий сланкий однорічний бур’ян, поширений на зволожених овочевих полях — особливо на цибулі, моркві, капусті й буряку.',
    descriptionEn: 'Low sprawling annual broadleaf common in irrigated vegetables, especially onions, carrots, cabbage, and beets.',
    identificationUk: [
      'Сім’ядолі трикутно-ромбічні; листки сидячі, супротивні, з темними крапками зі споду.',
      'Яскраві цегляно-оранжеві (інколи сині) зірчасті квітки, що закриваються в похмуру погоду.',
    ],
    identificationEn: [
      'Triangular-ovate cotyledons; sessile opposite leaves dotted dark underneath.',
      'Distinctive brick-orange (rarely blue) star-shaped flowers closing in overcast weather.',
    ],
    differentialTipUk: 'У вегетативній фазі нагадує зірочник середній, але має чотиригранне стебло й темні крапки на нижньому боці листка.',
    differentialTipEn: 'Resembles chickweed before flowering, but has a square stem and dark speckles under the leaves.',
    keywords: ['курячі очка', 'очка курячі', 'курячі очки'],
  },
  {
    id: 'weed_senecio',
    nameUk: 'Жовтозілля звичайне',
    nameEn: 'Common Groundsel',
    latinName: 'Senecio vulgaris',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Швидкоциклічний бур’ян, здатний давати 3–4 покоління за сезон і цвісти вже через 4–5 тижнів після сходів; насіння з летючками швидко розноситься вітром.',
    descriptionEn: 'Rapid-cycling weed completing 3–4 generations/season and setting wind-dispersed fluffy seed within 4–5 weeks of emergence.',
    identificationUk: [
      'Листки м’ясисті, глибоко перистолопатеві з нерівномірними зубцями.',
      'Циліндричні жовті кошики без язичкових пелюсток, які швидко перетворюються на білі пухнасті кульки.',
    ],
    identificationEn: [
      'Fleshy deeply lobed jagged leaves along a hollow upright stem.',
      'Cylindrical yellow disc flower heads without ray petals rapidly maturing into white pappus puffs.',
    ],
    differentialTipUk: 'Часто стійке до трифлураліну й частково до пендиметаліну — потребує комбінованих схем на овочах.',
    differentialTipEn: 'Tolerant to trifluralin and some dinitroanilines — combine with effective broadleaf partners.',
    keywords: ['жовтозілля', 'крестовник'],
  },
  {
    id: 'weed_apera',
    nameUk: 'Метлюг звичайний',
    nameEn: 'Loose Silky-bent',
    latinName: 'Apera spica-venti',
    subTypeUk: 'Однорічний / зимуючий злаковий',
    subTypeEn: 'Annual / winter annual grass',
    lifeForm: 'annualGrass',
    riskLevel: 'high',
    descriptionUk: 'Поширений однорічний та зимуючий злаковий бур’ян легких і супіщаних ґрунтів, що активно кущиться та формує розлогу волоть.',
    descriptionEn: 'Widespread winter/spring annual grass of lighter sandy-loam soils that tillers heavily and produces airy panicles.',
    identificationUk: [
      'Листкові пластинки вузькі, шорсткі, скручені в бруньці; довгий рваний плівчастий язичок, без вушок.',
      'Велика розлога пірамідальна волоть із довгими тонкими остюками.',
    ],
    identificationEn: [
      'Narrow rough leaf blades with a tall ragged membranous ligule and no auricles.',
      'Large airy feathery panicle with slender awns.',
    ],
    differentialTipUk: 'На відміну від пирію не має вушок біля основи листка, а язичок значно довший і зазублений.',
    differentialTipEn: 'Lacks clasping auricles (unlike quackgrass) and has a long jagged membranous ligule.',
    keywords: ['метлюг', 'метрилюг'],
  },
  {
    id: 'weed_avena',
    nameUk: 'Вівсюг звичайний (дикий овес)',
    nameEn: 'Wild Oat',
    latinName: 'Avena fatua',
    subTypeUk: 'Однорічний злаковий',
    subTypeEn: 'Annual grass',
    lifeForm: 'annualGrass',
    riskLevel: 'high',
    descriptionUk: 'Конкурентний ранній однорічний злак із глибоким проростанням (до 15–20 см), через що частково уникає поверхневих ґрунтових гербіцидів.',
    descriptionEn: 'Competitive cool-season annual grass capable of emerging from 15–20 cm depth, partially escaping shallow soil herbicides.',
    identificationUk: [
      'Листя закручене проти годинникової стрілки, без вушок, із великим тупим язичком і війками по краю пластинки.',
      'Розлога волоть із пониклими колосками й довгим колінчасто-скрученим остюком.',
    ],
    identificationEn: [
      'Counter-clockwise twisted blades with marginal hairs, tall blunt ligule, and no auricles.',
      'Open panicle with drooping spikelets and bent twisted dark awns.',
    ],
    differentialTipUk: 'Найнадійніше знищується післясходовими грамініцидами (HRAC 1) у фазі 2–4 листків до кущіння.',
    differentialTipEn: 'Best controlled with post-emergence ACCase graminicides (HRAC 1) at the 2–4 leaf stage.',
    keywords: ['вівсюг', 'дикий овес'],
  },
  {
    id: 'weed_centaurea',
    nameUk: 'Волошка синя',
    nameEn: 'Cornflower',
    latinName: 'Centaurea cyanus',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Зимуючий і ранньоярий бур’ян із глибоким стрижневим коренем, поширений на овочевих сівозмінах після зернових попередників.',
    descriptionEn: 'Winter/early-spring annual with a deep taproot common in vegetable rotations following cereal crops.',
    identificationUk: [
      'Сім’ядолі великі овальні; листки сірувато-павутинисті, ланцетні або нижні ліроподібно-лопатеві.',
      'Яскраво-сині поодинокі суцвіття-кошики на верхівках пагонів.',
    ],
    identificationEn: [
      'Large oval cotyledons; cobwebby gray-green lanceolate leaves.',
      'Distinctive vivid blue solitary flower heads.',
    ],
    differentialTipUk: 'Добре реагує на клопіралід та ґрунтові препарати на основі аклоніфену / прометрину (залежно від культури).',
    differentialTipEn: 'Highly sensitive to clopyralid and labeled pre-emergence aclonifen/prometryn treatments.',
    keywords: ['волошка'],
  },
  {
    id: 'weed_abutilon',
    nameUk: 'Канатник Теофраста',
    nameEn: 'Velvetleaf',
    latinName: 'Abutilon theophrasti',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Високорослий теплолюбний бур’ян родини мальвових із довговічним насінням (до 40 років у ґрунті); важко викорінюється на томаті, кукурудзі, буряку й гарбузових.',
    descriptionEn: 'Tall warm-season mallow-family weed with seeds persisting up to 40 years in soil; tough competitor in tomato, corn, beet, and cucurbits.',
    identificationUk: [
      'Велика серцеподібна листкова пластинка, густо вкрита м’якими оксамитовими волосками.',
      'Жовті п’ятипелюсткові квітки та характерні ребристі «корончасті» коробочки.',
    ],
    identificationEn: [
      'Large heart-shaped leaves covered in soft velvety hairs.',
      'Yellow five-petaled flowers and distinctive cup-like ridged seed pods.',
    ],
    differentialTipUk: 'Через здатність сходити з глибини 5–10 см потребує контролю на ранніх фазах (сім’ядолі — 2 листки).',
    differentialTipEn: 'Can emerge from 5–10 cm depth; target early at cotyledon to 2-leaf stage.',
    keywords: ['канатник'],
  },
  {
    id: 'weed_poa',
    nameUk: 'Тонконіг однорічний та звичайний',
    nameEn: 'Annual & Rough Bluegrass',
    latinName: 'Poa annua / Poa trivialis',
    subTypeUk: 'Однорічний / багаторічний злаковий',
    subTypeEn: 'Annual / perennial grass',
    lifeForm: 'annualGrass',
    riskLevel: 'medium',
    descriptionUk: 'Низькорослий вологолюбний злак зрошуваних полів, який утворює щільну дернину та цвіте майже весь сезон.',
    descriptionEn: 'Low-growing moisture-loving turfgrass of irrigated vegetable fields forming dense mats and seeding almost continuously.',
    identificationUk: [
      'Листкова пластинка зігнута вздовж із характерним «човникоподібним» кінчиком і двома світлими смужками вздовж жилки.',
      'Білий плівчастий язичок, світло-зелена розлога волоть вже при висоті 5–15 см.',
    ],
    identificationEn: [
      'Folded leaf blades with boat-shaped tips and parallel tramline midrib.',
      'Membranous white ligule and pale green open panicles even on 5–15 cm plants.',
    ],
    differentialTipUk: 'Тонконіг однорічний природно стійкий до більшості ФОП-грамініцидів (флуазифоп, хізалофоп), але чутливий до клетодиму та ґрунтових хлорацетамідів.',
    differentialTipEn: 'Annual bluegrass is naturally tolerant to many FOP graminicides, requiring clethodim or soil residuals.',
    keywords: ['тонконіг'],
  },
  {
    id: 'weed_descurainia',
    nameUk: 'Кучерявець Софії',
    nameEn: 'Flixweed',
    latinName: 'Descurainia sophia',
    subTypeUk: 'Хрестоцвітий однорічний / зимуючий',
    subTypeEn: 'Brassica annual / winter annual',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Холодостійкий хрестоцвітий бур’ян, що швидко розвивається ранньою весною, утворює до 700 тис. насінин і є резерватором хрестоцвітих блішок і кіли.',
    descriptionEn: 'Cool-season brassica weed producing huge seed numbers early in spring and hosting crucifer flea beetles and clubroot.',
    identificationUk: [
      'Листки двічі-тричі перисторозсічені, вкриті зірчастими волосками (сірувато-зелені).',
      'Дрібні блідо-жовті чотирипелюсткові квітки в китицях та тонкі стручки.',
    ],
    identificationEn: [
      'Finely divided gray-green ferny foliage with star-shaped hairs.',
      'Tiny pale yellow four-petaled flowers followed by slender siliques.',
    ],
    differentialTipUk: 'Схожий листям на ромашку, але має дрібні жовті хрестоцвіті квітки й стручки замість кошиків.',
    differentialTipEn: 'Foliage resembles chamomile, but bears tiny yellow crucifer flowers and slender pods.',
    keywords: ['кучерявець софії', 'дескурайнія софії'],
  },
  {
    id: 'weed_myosotis',
    nameUk: 'Незабудка польова',
    nameEn: 'Field Forget-me-not',
    latinName: 'Myosotis arvensis',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Опушений однорічний або дворічний бур’ян зволожених ґрунтів, що формує прикореневу розетку ранньою весною.',
    descriptionEn: 'Hairy annual/biennial broadleaf of moist soils forming early spring rosettes in vegetable beds.',
    identificationUk: [
      'Розеткові листки лопаткоподібні, густо вкриті жорсткими волосками.',
      'Дрібні блакитні квітки у закрутках-суцвіттях.',
    ],
    identificationEn: [
      'Spatulate rosette leaves densely covered in rough hairs.',
      'Tiny sky-blue flowers arranged in coiled cymes.',
    ],
    differentialTipUk: 'Добре контролюється досходовими ґрунтовими гербіцидами у більшості овочевих культур.',
    differentialTipEn: 'Readily controlled by pre-emergence soil herbicides across most vegetables.',
    keywords: ['незабудка', 'незабудки'],
  },
  {
    id: 'weed_atriplex',
    nameUk: 'Лутига розлога та блискуча',
    nameEn: 'Spreading Orache',
    latinName: 'Atriplex patula / Atriplex sagittata',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Близький родич лободи білої, особливо поширений на засолених і родючих овочевих ґрунтах (столовий буряк, цибуля, морква, капуста).',
    descriptionEn: 'Close relative of lambsquarters common on fertile and slightly saline vegetable soils (beets, onions, carrots, cabbage).',
    identificationUk: [
      'Нижні листки супротивні (на відміну від чергових у лободи), списоподібні з витягнутими бічними лопатями.',
      'Потужне розлоге стебло із зеленуватими клубочками квіток.',
    ],
    identificationEn: [
      'Lower leaves opposite (unlike alternate lambsquarters), spear-shaped with basal lobes.',
      'Spreading branched stems with inconspicuous greenish flower clusters.',
    ],
    differentialTipUk: 'Має слабший восковий наліт за лободу, але швидко переростає — вносьте гербіциди до 2–4 листків.',
    differentialTipEn: 'Less mealy than lambsquarters but matures quickly — spray before 2–4 leaves.',
    keywords: ['лутига'],
  },
  {
    id: 'weed_digitaria',
    nameUk: 'Пальчатка криваво-червона (кров’яна)',
    nameEn: 'Large Crabgrass',
    latinName: 'Digitaria sanguinalis',
    subTypeUk: 'Однорічний злаковий',
    subTypeEn: 'Annual grass',
    lifeForm: 'annualGrass',
    riskLevel: 'high',
    descriptionUk: 'Теплолюбний однорічний злак, який сходить пізніми хвилями на зрошуваних полях і легко вкорінюється у вузлах сланких пагонів.',
    descriptionEn: 'Warm-season annual grass emerging in late irrigated flushes and rooting readily at lower nodes.',
    identificationUk: [
      'Широкі волосисті листкові пластинки та піхви з червонуватим відтінком; короткий плівчастий язичок.',
      'Суцвіття з 4–8 тонких пальчасто розставлених колосоподібних гілочок.',
    ],
    identificationEn: [
      'Broad hairy leaf blades and reddish sheaths with a short membranous ligule.',
      'Finger-like seedhead of 4–8 slender radiating spikes.',
    ],
    differentialTipUk: 'На відміну від проса курячого має виразний язичок і густе опушення піхв.',
    differentialTipEn: 'Distinguished from barnyardgrass by its clear membranous ligule and hairy sheaths.',
    keywords: ['пальчатка'],
  },
  {
    id: 'weed_xanthium',
    nameUk: 'Нетреба звичайна',
    nameEn: 'Common Cocklebur',
    latinName: 'Xanthium strumarium',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Великонасінний агресивний однорічний бур’ян із глибоким проростанням, здатний сильно затінювати овочеві й просапні культури.',
    descriptionEn: 'Large-seeded aggressive broadleaf emerging from deep soil layers and aggressively shading vegetable and row crops.',
    identificationUk: [
      'Дуже великі м’ясисті ланцетні сім’ядолі; листки шорсткі, трилопатеві, зубчасті.',
      'Плоди — овальні колючі «реп’яшки» з двома гачкоподібними шипами на верхівці.',
    ],
    identificationEn: [
      'Very large fleshy lanceolate cotyledons; rough triangular-lobed toothed leaves.',
      'Oval spiny burs topped with two hooked beaks.',
    ],
    differentialTipUk: 'Завдяки великому насінню часто проходить крізь поверхневий ґрунтовий екран — контролюйте післясходовими схемами чи міжрядною обробкою.',
    differentialTipEn: 'Deep emergence often bypasses surface pre-emergence barriers — combine with post-emergence or cultivation.',
    keywords: ['нетреба'],
  },
  {
    id: 'weed_equisetum',
    nameUk: 'Хвощ польовий',
    nameEn: 'Field Horsetail',
    latinName: 'Equisetum arvense',
    subTypeUk: 'Багаторічний споровий кореневищний',
    subTypeEn: 'Perennial rhizomatous spore weed',
    lifeForm: 'perennial',
    riskLevel: 'high',
    descriptionUk: 'Злісний багаторічний споровий бур’ян кислих і перезволожених ґрунтів із глибокими ярусними кореневищами (до 1–1,5 м), стійкий до переважної більшості овочевих гербіцидів.',
    descriptionEn: 'Persistent perennial spore-bearing weed of acidic or wet soils with deep rhizomes (1–1.5 m), resistant to nearly all selective vegetable herbicides.',
    identificationUk: [
      'Ранньою весною з’являються бурі нерозгалужені спороносні пагони зі спорангіями.',
      'Влітку ростуть зелені членисті «ялинкоподібні» вегетативні пагони з мутовками гілочок.',
    ],
    identificationEn: [
      'Early spring brown unbranched fertile shoots bearing cone-like strobili.',
      'Summer green jointed pine-like vegetative shoots with whorled branches.',
    ],
    differentialTipUk: 'Індикатор кислого або ущільненого ґрунту: поєднуйте вапнування, дренаж і системні обробки у парі / після збирання.',
    differentialTipEn: 'Indicates acidic/compacted soil: pair liming and drainage with fallow or post-harvest systemic control.',
    keywords: ['хвощ'],
  },
  {
    id: 'weed_arabidopsis',
    nameUk: 'Гусимець Таля',
    nameEn: 'Thale Cress',
    latinName: 'Arabidopsis thaliana',
    subTypeUk: 'Хрестоцвітий однорічний / зимуючий',
    subTypeEn: 'Brassica annual / winter annual',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Дрібний ранньовесняний хрестоцвітий бур’ян легких ґрунтів, що швидко завершує вегетацію та осипає насіння ще на початку літа.',
    descriptionEn: 'Small early-spring brassica annual of light soils completing its life cycle and shedding seeds by early summer.',
    identificationUk: [
      'Прикоренева розетка з дрібних опушених овально-лопаткоподібних листків.',
      'Тонкі стебла з крихітними білими чотирипелюстковими квітками й вузькими стручками.',
    ],
    identificationEn: [
      'Basal rosette of small hairy spatulate leaves.',
      'Slender stems with tiny white four-petaled flowers and narrow seed pods.',
    ],
    differentialTipUk: 'Схожий на грицики, але має вузькі лінійні стручки замість трикутних серцеподібних стручечків.',
    differentialTipEn: 'Similar to shepherd’s-purse, but produces narrow linear pods instead of triangular heart-shaped pods.',
    keywords: ['гусимець таля', 'гусимець'],
  },
  {
    id: 'weed_papaver',
    nameUk: 'Мак дикий (самосійка)',
    nameEn: 'Common Poppy',
    latinName: 'Papaver rhoeas',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Зимуючий і ранньоярий бур’ян із дуже довговічним насінням у ґрунті, що активно сходить після оранки та культивації.',
    descriptionEn: 'Winter/spring annual with long-lived soil seedbank triggered to germinate by tillage and cultivation.',
    identificationUk: [
      'Крихітні лінійні сім’ядолі; розеткові листки перисторозсічені, жорстковолосисті, виділяють білий сік.',
      'Великі яскраво-червоні квітки з чотирма пелюстками і куляста коробочка.',
    ],
    identificationEn: [
      'Tiny linear cotyledons; bristly pinnately lobed leaves exuding milky sap.',
      'Bright scarlet four-petaled flowers and round capsules.',
    ],
    differentialTipUk: 'Чутливий до ґрунтових гербіцидів на стадії проростання; після формування розетки стійкість зростає.',
    differentialTipEn: 'Sensitive to soil residuals at germination; tolerance increases once rosettes harden.',
    keywords: ['мак самосійка', 'мак-самосійка', 'мак дикий', 'мак польовий', 'мак (види)'],
  },
  {
    id: 'weed_lapsana',
    nameUk: 'Празелень звичайна',
    nameEn: 'Nipplewort',
    latinName: 'Lapsana communis',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Однорічний бур’ян родини айстрових, що полюбляє родючі зволожені овочеві поля з густим травостоєм.',
    descriptionEn: 'Annual Asteraceae broadleaf favoring moist fertile vegetable soils.',
    identificationUk: [
      'Нижні листки ліроподібні з великою округло-зубчастою верхівковою часткою; при зламі виділяє молочний сік.',
      'Дрібні блідо-жовті кошики у пухкій волоті.',
    ],
    identificationEn: [
      'Lyre-shaped lower leaves with a large terminal lobe; stems exude milky latex.',
      'Small pale yellow daisy-like heads in a loose panicle.',
    ],
    differentialTipUk: 'Чутлива до більшості ґрунтових та післясходових протидводольних препаратів у фазі розетки.',
    differentialTipEn: 'Well controlled by standard pre- and early post-emergence broadleaf herbicides.',
    keywords: ['празелень'],
  },
  {
    id: 'weed_spergula',
    nameUk: 'Ториця польова (шпергель)',
    nameEn: 'Corn Spurry',
    latinName: 'Spergula arvensis',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Однорічний бур’ян легких кислих піщаних і супіщаних ґрунтів, утворює густі сланкі куртини в посівах моркви, картоплі, буряка та цибулі.',
    descriptionEn: 'Annual weed of light acidic sandy soils forming dense sprawling mats in carrots, potatoes, beets, and onions.',
    identificationUk: [
      'Ниткоподібні м’ясисті листки зібрані в мутовках по вузлах стебла.',
      'Дрібні білі п’ятипелюсткові квітки у пухкому суцвітті.',
    ],
    identificationEn: [
      'Thread-like fleshy leaves arranged in whorls around stem nodes.',
      'Small white five-petaled flowers in loose terminal clusters.',
    ],
    differentialTipUk: 'Як і хвощ, ториця вказує на підвищену кислотність ґрунту; чутлива до ґрунтових гербіцидів.',
    differentialTipEn: 'Indicator of acidic sandy soils; responsive to pre-emergence herbicides.',
    keywords: ['ториця', 'шпергель'],
  },
  {
    id: 'weed_barbarea',
    nameUk: 'Суріпиця звичайна',
    nameEn: 'Wintercress / Yellow Rocket',
    latinName: 'Barbarea vulgaris',
    subTypeUk: 'Дворічний / багаторічний хрестоцвітий',
    subTypeEn: 'Biennial / perennial brassica',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Зимуючий дворічний або малолітній хрестоцвітий бур’ян із блискучими темно-зеленими листками та яскраво-жовтим раннім цвітінням.',
    descriptionEn: 'Biennial/short-lived perennial crucifer with glossy dark-green leaves and bright yellow early-spring flowers.',
    identificationUk: [
      'Глянсові темно-зелені ліроподібні листки з великою округлою верхівковою часткою.',
      'Щільні китиці яскраво-жовтих квіток навесні та прямі чотиригранні стручки.',
    ],
    identificationEn: [
      'Glossy dark green lyre-shaped leaves with a broad rounded terminal lobe.',
      'Dense clusters of bright yellow spring flowers and erect four-angled pods.',
    ],
    differentialTipUk: 'У фазі перезимувалої розетки значно стійкіша за однорічну гірчицю — важливо знищувати з осені або передпосівним обробітком.',
    differentialTipEn: 'Overwintered rosettes are tougher than wild mustard — control with pre-plant tillage or early treatments.',
    keywords: ['суріпиця'],
  },
  {
    id: 'weed_alopecurus',
    nameUk: 'Лисохвіст мишохвостиковий (китник)',
    nameEn: 'Blackgrass',
    latinName: 'Alopecurus myosuroides',
    subTypeUk: 'Однорічний / зимуючий злаковий',
    subTypeEn: 'Annual / winter annual grass',
    lifeForm: 'annualGrass',
    riskLevel: 'high',
    descriptionUk: 'Конкурентний однорічний та зимуючий злак вологих важчих ґрунтів із швидким розвитком резистентності до окремих грамініцидів.',
    descriptionEn: 'Competitive winter/spring annual grass of heavier moist soils prone to developing herbicide resistance.',
    identificationUk: [
      'Листкові піхви біля основи часто пурпурові, язичок середній тупозубчастий, вушок немає.',
      'Вузький циліндричний загострений колос («мишачий хвостик») із фіолетовим відтінком.',
    ],
    identificationEn: [
      'Purplish basal leaf sheaths, blunt serrated ligule, no auricles.',
      'Slender tapering cylindrical spike often tinged violet.',
    ],
    differentialTipUk: 'Чергуйте ґрунтові препарати (HRAC 3/15) із грамініцидами (HRAC 1), щоб уникати формування стійкості.',
    differentialTipEn: 'Rotate soil residuals (HRAC 3/15) with post-emergence graminicides (HRAC 1) to manage resistance.',
    keywords: ['лисохвіст', 'китник'],
  },
  {
    id: 'weed_sisymbrium',
    nameUk: 'Сухоребрик (лікарський, Льозеліїв)',
    nameEn: 'Hedge Mustard / Tall Rocket',
    latinName: 'Sisymbrium officinale / Sisymbrium loeselii',
    subTypeUk: 'Хрестоцвітий однорічний / зимуючий',
    subTypeEn: 'Brassica annual / winter annual',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Хрестоцвіті бур’яни узбіч і овочевих полів, що швидко формують жорстке розгалужене стебло та підтримують популяцію хрестоцвітих шкідників.',
    descriptionEn: 'Crucifer weeds of field edges and vegetable crops forming stiff branched stems and hosting brassica pests.',
    identificationUk: [
      'Розеткові листки глибоко перистороздільні з відігнутими донизу частками.',
      'Дрібні жовті квітки та притиснуті до стебла (або відхилені) стручки.',
    ],
    identificationEn: [
      'Deeply lobed rosette leaves with downward-pointing segments.',
      'Small yellow flowers and slender appressed or spreading seed pods.',
    ],
    differentialTipUk: 'Найкраще знищується до стеблування на стадії 2–4 листків.',
    differentialTipEn: 'Best controlled prior to bolting at the 2–4 leaf stage.',
    keywords: ['сухоребрик'],
  },
  {
    id: 'weed_buglossoides',
    nameUk: 'Горобейник польовий',
    nameEn: 'Corn Gromwell',
    latinName: 'Buglossoides arvensis',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Жорсткоопушений зимуючий однорічний бур’ян із міцним стрижневим коренем, поширений на полях після озимих культур.',
    descriptionEn: 'Roughly hairy winter annual broadleaf with a strong taproot common after winter cereal rotations.',
    identificationUk: [
      'Вузенькі ланцетні сіруваті жорсткошорсткі листки.',
      'Дрібні білувато-кремові трубчасті квітки в пазухах верхніх листків.',
    ],
    identificationEn: [
      'Narrow lance-shaped rough-hairy grayish leaves.',
      'Small creamy-white tubular flowers in upper leaf axils.',
    ],
    differentialTipUk: 'Чутливий до ґрунтових гербіцидів (аклоніфен, пендиметалін, прометрин) до сходів.',
    differentialTipEn: 'Sensitive to pre-emergence residuals such as aclonifen, pendimethalin, and prometryn.',
    keywords: ['горобейник'],
  },
  {
    id: 'weed_aphanes',
    nameUk: 'Приворотень польовий',
    nameEn: 'Field Parsley-piert',
    latinName: 'Aphanes arvensis',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Дрібний низькорослий однорічний бур’ян супіщаних і слабокислих ґрунтів.',
    descriptionEn: 'Small low-growing annual broadleaf of sandy and slightly acidic soils.',
    identificationUk: [
      'Дрібні віялоподібні глибоко трироздільні опушені листки із зубчастими прилистками.',
      'Непоказні зеленуваті квітки в пазухах.',
    ],
    identificationEn: [
      'Tiny fan-shaped deeply three-lobed hairy leaves with toothed stipules.',
      'Tiny greenish clustered flowers in leaf axils.',
    ],
    differentialTipUk: 'Добре контролюється досходовими гербіцидами у моркві, цибулі та капусті.',
    differentialTipEn: 'Well controlled by pre-emergence herbicides in carrots, onions, and cabbage.',
    keywords: ['приворотень'],
  },
  {
    id: 'weed_mercurialis',
    nameUk: 'Переліска однорічна',
    nameEn: 'Annual Mercury',
    latinName: 'Mercurialis annua',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Однорічний бур’ян родючих карбонатних ґрунтів із тривалим періодом проростання від весни до осені.',
    descriptionEn: 'Annual broadleaf of fertile calcareous soils emerging continuously from spring through autumn.',
    identificationUk: [
      'Стебло голе, супротивно розгалужене; листки світло-зелені, яйцеподібно-ланцетні з тупозубчастим краєм.',
      'Зеленуваті колосоподібні суцвіття в пазухах листків.',
    ],
    identificationEn: [
      'Hairless oppositely branched stem; light-green oval-lanceolate scalloped leaves.',
      'Greenish flower spikes emerging from leaf axils.',
    ],
    differentialTipUk: 'Стійка до низки гербіцидів на буряку — важливо обробляти на стадії сім’ядоль.',
    differentialTipEn: 'Moderately tolerant to some beet herbicides — apply strictly at cotyledon stage.',
    keywords: ['переліска'],
  },
  {
    id: 'weed_aethusa',
    nameUk: 'Петрушка собача звичайна',
    nameEn: 'Fool’s Parsley',
    latinName: 'Aethusa cynapium',
    subTypeUk: 'Однорічний дводольний (зонтичний)',
    subTypeEn: 'Annual broadleaf (Apiaceae)',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Отруйний однорічний бур’ян родини зонтичних, особливо небезпечний у посівах моркви, петрушки й селери через ботанічну спорідненість із культурою.',
    descriptionEn: 'Toxic Apiaceae annual particularly difficult in carrots, parsley, and celery due to close botanical kinship.',
    identificationUk: [
      'Блискучі темно-зелені двічі-тричі перисторозсічені листки з неприємним часниково-трав’яним запахом.',
      'Білі зонтики з трьома характерними довгими пониклими листочками обгортки з одного боку.',
    ],
    identificationEn: [
      'Glossy dark-green finely divided leaves with a rank garlic-like smell.',
      'White umbels bearing 3 distinctive long downward-pointing bracteoles on one side.',
    ],
    differentialTipUk: 'У моркві та селері стійка до частини зонтичних гербіцидів — контролюйте на попередниках та досходовими комбінаціями.',
    differentialTipEn: 'Tolerates some umbellifer herbicides — manage in rotation and via pre-emergence combinations.',
    keywords: ['петрушка собача'],
  },
  {
    id: 'weed_bidens',
    nameUk: 'Череда трироздільна',
    nameEn: 'Three-lobe Beggarticks',
    latinName: 'Bidens tripartita',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Вологолюбний однорічний бур’ян зрошуваних ділянок і низинних полів, насіння якого легко переноситься технікою, одягом і поливною водою.',
    descriptionEn: 'Moisture-loving annual of irrigated and low-lying fields whose barbed seeds spread via equipment and irrigation water.',
    identificationUk: [
      'Супротивні темно-зелені трироздільні листки з грубозубчастим краєм.',
      'Бурувато-жовті кошики, що дають плоскі сім’янки з 2–3 зазубленими остюками.',
    ],
    identificationEn: [
      'Opposite dark-green three-lobed coarsely toothed leaves.',
      'Brownish-yellow flower heads producing flat seeds with 2–3 barbed awns.',
    ],
    differentialTipUk: 'Часто з’являється на перезволожених краях поля — чутлива до ґрунтових та ранніх післясходових гербіцидів.',
    differentialTipEn: 'Common along wet field edges; sensitive to pre- and early post-emergence herbicides.',
    keywords: ['череда', 'череду'],
  },
  {
    id: 'weed_bromus',
    nameUk: 'Бромус (стоколос житній / види)',
    nameEn: 'Bromegrasses (Cheat / Chess)',
    latinName: 'Bromus secalinus / Bromus spp.',
    subTypeUk: 'Однорічний / зимуючий злаковий',
    subTypeEn: 'Annual / winter annual grass',
    lifeForm: 'annualGrass',
    riskLevel: 'medium',
    descriptionUk: 'Зимуючі й однорічні злакові бур’яни, що активно поширюються при мінімальному обробітку ґрунту та після зернових.',
    descriptionEn: 'Winter/annual grass weeds increasing under reduced tillage and cereal-vegetable rotations.',
    identificationUk: [
      'Замкнена трубчаста листкова піхва (часто опушена), помірний язичок, вушка відсутні.',
      'Розлога волоть із великими багатоквітковими колосками.',
    ],
    identificationEn: [
      'Closed tubular leaf sheath (often hairy), moderate ligule, no auricles.',
      'Drooping panicles with large multi-flowered spikelets.',
    ],
    differentialTipUk: 'У дводольних овочах контролюється грамініцидами (HRAC 1) у фазі 2–4 листків до кущіння.',
    differentialTipEn: 'In broadleaf vegetables, control with HRAC 1 graminicides at the 2–4 leaf stage.',
    keywords: ['бромус', 'стоколос'],
  },
  {
    id: 'weed_lactuca',
    nameUk: 'Латук дикий (компасний) та татарський',
    nameEn: 'Prickly Lettuce',
    latinName: 'Lactuca serriola / Lactuca tatarica',
    subTypeUk: 'Однорічний / багаторічний дводольний',
    subTypeEn: 'Annual / perennial broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Посухостійкий бур’ян родини айстрових із молочним соком і вітрозаносним насінням, здатний формувати потужний високий кущ.',
    descriptionEn: 'Drought-tolerant Asteraceae weed with milky sap and windborne seeds forming tall bushy plants.',
    identificationUk: [
      'Сизуваті листки часто орієнтовані ребром на північ-південь, із рядом дрібних колючок уздовж нижньої центральної жилки.',
      'Дрібні блідо-жовті кошики у волоті; при пошкодженні виділяє білий молочний сік.',
    ],
    identificationEn: [
      'Bluish-green leaves often oriented vertically with a row of spines along the lower midrib.',
      'Small pale yellow heads in panicles; stems bleed white latex.',
    ],
    differentialTipUk: 'У фазі розетки легко знищується; після утворення стебла стає малочутливим до більшості препаратів.',
    differentialTipEn: 'Easily managed in rosette stage; becomes tolerant once bolting begins.',
    keywords: ['латук', 'салат компасний'],
  },
  {
    id: 'weed_taraxacum',
    nameUk: 'Кульбаба лікарська',
    nameEn: 'Common Dandelion',
    latinName: 'Taraxacum officinale',
    subTypeUk: 'Багаторічний стрижнекореневий',
    subTypeEn: 'Perennial taprooted broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Багаторічний бур’ян із глибоким м’ясистим стрижневим коренем, здатним регенерувати навіть із відрізків після культивації.',
    descriptionEn: 'Taprooted perennial weed regenerating readily from root fragments after tillage.',
    identificationUk: [
      'Прикоренева розетка стругоподібно-зубчастих листків із білим молочним соком.',
      'Порожниста квітконіжка з яскраво-жовтим кошиком і пухнастою «парашутною» кулькою насіння.',
    ],
    identificationEn: [
      'Basal rosette of deeply toothed leaves exuding milky sap.',
      'Hollow stem topped by a bright yellow flower head maturing into a white seed puffball.',
    ],
    differentialTipUk: 'Дорослі рослини стійкі до досходових гербіцидів — знищуйте системними препаратами після збирання або клопіралідом на дозволених культурах.',
    differentialTipEn: 'Established plants resist soil herbicides — control post-harvest or with labeled clopyralid.',
    keywords: ['кульбаба'],
  },
  {
    id: 'weed_cynodon',
    nameUk: 'Свинорій пальчастий',
    nameEn: 'Bermudagrass',
    latinName: 'Cynodon dactylon',
    subTypeUk: 'Багаторічний кореневищний злак',
    subTypeEn: 'Perennial rhizomatous grass',
    lifeForm: 'perennial',
    riskLevel: 'high',
    descriptionUk: 'Злісний теплолюбний багаторічний злаковий бур’ян південних та зрошуваних регіонів із густою сіткою підземних кореневищ і надземних столонів.',
    descriptionEn: 'Aggressive warm-season perennial grass of southern irrigated regions spreading via dense rhizomes and stolons.',
    identificationUk: [
      'Сланкі стебла, що вкорінюються у вузлах; короткі сіро-зелені жорсткі листки з віночком волосків замість язичка.',
      'Суцвіття з 3–7 пальчасто розставлених фіолетово-зелених колосків.',
    ],
    identificationEn: [
      'Creeping stolons rooting at nodes; short stiff gray-green blades with a hairy collar.',
      'Digitate seedhead of 3–7 radiating purplish-green spikes.',
    ],
    differentialTipUk: 'Потребує підвищених (багаторічних) норм грамініцидів (HRAC 1) або системного гліфосату по стерні.',
    differentialTipEn: 'Requires perennial-rate HRAC 1 graminicides or post-harvest systemic glyphosate.',
    keywords: ['свинорій'],
  },
  {
    id: 'weed_sorghum',
    nameUk: 'Сорго алепське (гумай) та сорго дике',
    nameEn: 'Johnsongrass / Wild Sorghum',
    latinName: 'Sorghum halepense',
    subTypeUk: 'Багаторічний кореневищний злак',
    subTypeEn: 'Perennial rhizomatous grass',
    lifeForm: 'perennial',
    riskLevel: 'high',
    descriptionUk: 'Високорослий агресивний багаторічний злак із товстими білими кореневищами, здатний за один сезон повністю пригнітити овочеву плантацію.',
    descriptionEn: 'Tall aggressive perennial grass with thick fleshy rhizomes capable of overtaking vegetable beds within a season.',
    identificationUk: [
      'Широкі (до 2 см) листкові пластинки з чіткою білою центральною жилкою і плівчастим війчастим язичком.',
      'Потужна розлога червонувато-фіолетова волоть висотою 1–2 м.',
    ],
    identificationEn: [
      'Broad blades (up to 2 cm) with a prominent white midrib and fringed membranous ligule.',
      'Tall 1–2 m open reddish-purple panicle.',
    ],
    differentialTipUk: 'З насіння сходи легко знищуються; гумай із кореневищ потребує багаторічних норм грамініцидів (висота 15–20 см).',
    differentialTipEn: 'Seedlings are easily controlled; rhizome johnsongrass requires perennial graminicide rates at 15–20 cm height.',
    keywords: ['сорго алепське', 'сорго дике', 'сорго'],
  },
  {
    id: 'weed_rumex',
    nameUk: 'Щавель (види: кучерявий, кінський)',
    nameEn: 'Dock (Curly & Broadleaf Dock)',
    latinName: 'Rumex crispus / Rumex spp.',
    subTypeUk: 'Багаторічний стрижнекореневий',
    subTypeEn: 'Perennial taprooted broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Багаторічні бур’яни зволожених і кислих ґрунтів із потужним глибоким коренем, стійкі до більшості досходових гербіцидів.',
    descriptionEn: 'Deep-taprooted perennials of moist/acidic ground tolerant to most pre-emergence herbicides.',
    identificationUk: [
      'Великі видовжено-ланцетні листки з хвилястим краєм і плівчастим розтрубом у вузлах.',
      'Високі мітелки з червонувато-бурими крилатими плодиками.',
    ],
    identificationEn: [
      'Large lance-shaped wavy-edged leaves with papery ocrea sheaths at nodes.',
      'Tall reddish-brown winged seed stalks.',
    ],
    differentialTipUk: 'Контролюється системними гербіцидами у системі основного обробітку поля після збирання попередника.',
    differentialTipEn: 'Best controlled with post-harvest systemic applications before vegetable planting.',
    keywords: ['щавель', 'види щавлю'],
  },
  {
    id: 'weed_stachys',
    nameUk: 'Чистець польовий та болотний',
    nameEn: 'Field & Marsh Woundwort',
    latinName: 'Stachys arvensis / Stachys palustris',
    subTypeUk: 'Однорічний / багаторічний дводольний',
    subTypeEn: 'Annual / perennial broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Бур’яни родини губоцвітих; чистець болотний утворює підземні бульбоподібні потовщення на кореневищах і важко піддається ґрунтовим гербіцидам.',
    descriptionEn: 'Mint-family weeds; marsh woundwort forms underground tuberous rhizomes that resist soil-applied herbicides.',
    identificationUk: [
      'Чотиригранне опушене стебло із супротивними городчасто-зубчастими листками.',
      'Блідо-рожеві або лілові губоцвіті квітки в мутовках на верхівці.',
    ],
    identificationEn: [
      'Hairy square stem with opposite scalloped-toothed leaves.',
      'Pale pink or lilac two-lipped flowers in terminal whorls.',
    ],
    differentialTipUk: 'Чистець болотний розмножується підземними бульбочками при дискуванні — уникайте подрібнення вогнищ.',
    differentialTipEn: 'Marsh woundwort spreads via rhizome tubers when disced — avoid dragging patches across fields.',
    keywords: ['чистець'],
  },
  {
    id: 'weed_euphorbia',
    nameUk: 'Молочай (сонцегляд, городній, лозяний)',
    nameEn: 'Sun & Petty Spurge',
    latinName: 'Euphorbia helioscopia / Euphorbia peplus',
    subTypeUk: 'Однорічний / багаторічний дводольний',
    subTypeEn: 'Annual / perennial broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Бур’яни з їдким білим молочним соком, поширені на легких і родючих овочевих полях; багаторічний молочай лозяний має глибокі кореневі паростки.',
    descriptionEn: 'Weeds containing acrid milky latex found on fertile vegetable soils; leafy spurge spreads via deep perennial roots.',
    identificationUk: [
      'Оберненояйцеподібні дрібнозубчасті листки; при надламі рясно виділяється білий сік.',
      'Жовто-зелені зонтикоподібні суцвіття на верхівці пагонів.',
    ],
    identificationEn: [
      'Spoon-shaped finely toothed leaves bleeding white milky sap when broken.',
      'Yellow-green umbrella-like flower clusters.',
    ],
    differentialTipUk: 'Має слабку чутливість до частини ґрунтових гербіцидів — контролюйте на ранній стадії та сівозміною.',
    differentialTipEn: 'Partially tolerant to several soil residuals — target early and via crop rotation.',
    keywords: ['молочай'],
  },
  {
    id: 'weed_asclepias',
    nameUk: 'Ваточник сирійський',
    nameEn: 'Common Milkweed',
    latinName: 'Asclepias syriaca',
    subTypeUk: 'Багаторічний коренепаростковий',
    subTypeEn: 'Perennial creeping-rooted broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'high',
    descriptionUk: 'Злісний інвазійний багаторічний бур’ян із дуже глибокою кореневою системою (до 3–4 м) та білим молочним соком; практично не контролюється вибірковими овочевими гербіцидами.',
    descriptionEn: 'Invasive deep-rooted perennial (3–4 m) with milky sap that is virtually unaffected by selective vegetable herbicides.',
    identificationUk: [
      'Товсте прямостояче стебло з великими супротивними шкірястими овальними листками.',
      'Запашні рожеві кулясті зонтики квіток та великі стручки з пухнастим насінням.',
    ],
    identificationEn: [
      'Stout upright stem with large opposite leathery oblong leaves.',
      'Fragrant pink globe-like flower umbels and large warty pods filled with silky seeds.',
    ],
    differentialTipUk: 'Знищується системними гербіцидами (гліфосат + партнер) у фазі бутонізації — цвітіння в полях поза овочами.',
    differentialTipEn: 'Requires systemic non-selective control at bud-to-bloom stage outside the vegetable crop cycle.',
    keywords: ['ваточник'],
  },
  {
    id: 'weed_erigeron',
    nameUk: 'Злинка канадська',
    nameEn: 'Horseweed / Marestail',
    latinName: 'Erigeron canadensis (Conyza canadensis)',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Високорослий бур’ян із величезною кількістю вітрозаносного насіння, схильний до резистентності до гліфосату та ALS-інгібіторів.',
    descriptionEn: 'Tall wind-dispersed weed notorious for evolving resistance to glyphosate and ALS-inhibiting herbicides.',
    identificationUk: [
      'Густо облистнене пряме стебло з вузькими опушеними лінійно-ланцетними листками.',
      'Велика волоть із сотнями дрібних білуватих кошиків.',
    ],
    identificationEn: [
      'Densely leafy erect stem with narrow bristly linear leaves.',
      'Tall panicle bearing hundreds of tiny whitish flower heads.',
    ],
    differentialTipUk: 'Критично знищувати на стадії дрібної розетки (< 10 см); після витягування стебла стійкість різко зростає.',
    differentialTipEn: 'Control strictly at small rosette stage (<10 cm); tolerance rises sharply after bolting.',
    keywords: ['злинка канадська', 'злинка'],
  },
  {
    id: 'weed_hibiscus',
    nameUk: 'Гібіск трійчастий',
    nameEn: 'Venice Mallow',
    latinName: 'Hibiscus trionum',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Теплолюбний бур’ян родини мальвових із пізніми сходами, поширений у південних і центральних регіонах України.',
    descriptionEn: 'Late-emerging warm-season mallow-family annual common across southern and central regions.',
    identificationUk: [
      'Листки глибоко три-п’ятироздільні; кремово-жовті квітки з темно-пурпуровою серединкою.',
      'Здута плівчаста чашечка з темними жилками, що обгортає плід.',
    ],
    identificationEn: [
      'Deeply 3–5 lobed leaves; creamy-yellow flowers with dark maroon centers.',
      'Inflated papery bladder-like calyx with dark veins enclosing the fruit.',
    ],
    differentialTipUk: 'Сходить у добре прогрітому ґрунті — часто проростає другою хвилею після поливів.',
    differentialTipEn: 'Germinates in warm soil, often emerging in a second flush after irrigation.',
    keywords: ['гібіск'],
  },
  {
    id: 'weed_linaria',
    nameUk: 'Льонок звичайний',
    nameEn: 'Yellow Toadflax',
    latinName: 'Linaria vulgaris',
    subTypeUk: 'Багаторічний коренепаростковий',
    subTypeEn: 'Perennial creeping-rooted broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Багаторічний бур’ян із сизуватим восковим листям і кореневими паростками.',
    descriptionEn: 'Perennial creeping-rooted weed with waxy bluish-green narrow leaves.',
    identificationUk: [
      'Вузькі лінійні сизуваті листки, густо розташовані на стеблі.',
      'Яскраво-жовті квітки з оранжевим піднебінням і шпоркою («левовий зів»).',
    ],
    identificationEn: [
      'Narrow linear blue-green leaves densely clothing upright stems.',
      'Bright yellow snapdragon-like flowers with orange throats and spurs.',
    ],
    differentialTipUk: 'Восковий наліт знижує проникнення гербіцидів — використовуйте ад’юванти у дозволених схемах.',
    differentialTipEn: 'Waxy leaves limit uptake — pair with labeled adjuvants where permitted.',
    keywords: ['льонок'],
  },
  {
    id: 'weed_ranunculus',
    nameUk: 'Жовтець польовий та повзучий',
    nameEn: 'Corn & Creeping Buttercup',
    latinName: 'Ranunculus arvensis / Ranunculus repens',
    subTypeUk: 'Однорічний / багаторічний дводольний',
    subTypeEn: 'Annual / perennial broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Бур’яни вологих, погано дренованих і ущільнених ділянок овочевих полів.',
    descriptionEn: 'Weeds thriving on damp, poorly drained, or compacted sections of vegetable fields.',
    identificationUk: [
      'Трійчасторозсічені листки (у повзучого часто зі світлими плямами) і сланкі вуса.',
      'Блискучі яскраво-жовті п’ятипелюсткові квітки.',
    ],
    identificationEn: [
      'Three-parted deeply lobed leaves (often pale-mottled) with creeping runners.',
      'Glossy bright yellow five-petaled flowers.',
    ],
    differentialTipUk: 'Поява жовтцю вказує на перезволоження або застій води у мікропониженнях.',
    differentialTipEn: 'Presence signals excess soil moisture or poor drainage in low spots.',
    keywords: ['жовтець', 'види жовтецю'],
  },
  {
    id: 'weed_malva',
    nameUk: 'Калачики непомітні (мальва)',
    nameEn: 'Common Mallow',
    latinName: 'Malva neglecta',
    subTypeUk: 'Однорічний / дворічний дводольний',
    subTypeEn: 'Annual / biennial broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Сланкий бур’ян родини мальвових із глибоким стрижневим коренем, стійкий до багатьох післясходових гербіцидів.',
    descriptionEn: 'Prostrate deep-taprooted mallow-family weed tolerant to many post-emergence herbicides.',
    identificationUk: [
      'Округло-ниркоподібні дрібнолопатеві листки на довгих черешках.',
      'Дрібні біло-рожеві квітки та плоскі дископодібні плодики («калачики»).',
    ],
    identificationEn: [
      'Round kidney-shaped scalloped leaves on long petioles.',
      'Pale pinkish-white flowers and flat button-shaped fruit disks.',
    ],
    differentialTipUk: 'Потребує обробки виключно у фазі сім’ядоль — 2 справжніх листків.',
    differentialTipEn: 'Must be targeted strictly at cotyledon to 2-leaf stage.',
    keywords: ['калачики'],
  },
  {
    id: 'weed_bassia',
    nameUk: 'Кохія вінична',
    nameEn: 'Kochia',
    latinName: 'Bassia scoparia (Kochia scoparia)',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Надзвичайно посухостійкий і солевитривалий однорічний бур’ян південних регіонів, що швидко росте й формує «перекотиполе».',
    descriptionEn: 'Highly drought- and salt-tolerant annual weed of southern regions growing rapidly into bushy tumbleweeds.',
    identificationUk: [
      'Вузькі ланцетні м’якоопушені листки, густо вкривають розгалужений пірамідальний кущ.',
      'Стебло восени часто набуває червонуватого відтінку.',
    ],
    identificationEn: [
      'Narrow lance-shaped softly hairy leaves along densely branched pyramidal stems.',
      'Stems often turn reddish in late summer.',
    ],
    differentialTipUk: 'Сходить дуже рано навесні — важливо встигнути з ґрунтовим екраном до масових сходів.',
    differentialTipEn: 'Emerges very early in spring — apply soil residuals ahead of early flushes.',
    keywords: ['кохія', 'кохия'],
  },
  {
    id: 'weed_lolium',
    nameUk: 'Пажитниця багатоквіткова (райграс)',
    nameEn: 'Italian Ryegrass',
    latinName: 'Lolium multiflorum',
    subTypeUk: 'Однорічний / дворічний злаковий',
    subTypeEn: 'Annual / biennial grass',
    lifeForm: 'annualGrass',
    riskLevel: 'medium',
    descriptionUk: 'Швидкорослий злаковий бур’ян із блискучими темно-зеленими листками, що сильно кущиться на зрошуваних ділянках.',
    descriptionEn: 'Fast-growing annual grass with glossy dark-green leaves that tillers aggressively under irrigation.',
    identificationUk: [
      'Листя знизу глянсово-блискуче, біля основи — чіткі вушка, що охоплюють стебло; рожевувата основа пагона.',
      'Плоский дворядний колос із довгими остюками.',
    ],
    identificationEn: [
      'Glossy leaf undersides, clasping auricles at collar, reddish-pink shoot base.',
      'Flat two-ranked spike with slender awns.',
    ],
    differentialTipUk: 'Контролюється селективними грамініцидами (HRAC 1) у дводольних овочах до початку кущіння.',
    differentialTipEn: 'Controlled in broadleaf vegetables with HRAC 1 graminicides prior to tillering.',
    keywords: ['пажитниця'],
  },
  {
    id: 'weed_phalaris',
    nameUk: 'Канареєчник канарський',
    nameEn: 'Canarygrass',
    latinName: 'Phalaris canariensis',
    subTypeUk: 'Однорічний злаковий',
    subTypeEn: 'Annual grass',
    lifeForm: 'annualGrass',
    riskLevel: 'medium',
    descriptionUk: 'Однорічний злаковий бур’ян, чутливий до більшості грамініцидів і ґрунтових протизлакових препаратів.',
    descriptionEn: 'Annual grass weed sensitive to most selective graminicides and soil grass herbicides.',
    identificationUk: [
      'Широкі шорсткі листкові пластинки з довгим білим плівчастим язичком без вушок.',
      'Щільна яйцеподібна колосоподібна волоть зі смугастими зелено-білими лусками.',
    ],
    identificationEn: [
      'Broad rough blades with a tall white membranous ligule and no auricles.',
      'Dense egg-shaped head with green-and-white striped glumes.',
    ],
    differentialTipUk: 'Обробляйте грамініцидами у фазі 2–4 листків.',
    differentialTipEn: 'Spray post-emergence graminicides at the 2–4 leaf stage.',
    keywords: ['канареєчник'],
  },
  {
    id: 'weed_iva',
    nameUk: 'Чорнощир нетреболистий (циклахена)',
    nameEn: 'Marshelder / Giant Sumpweed',
    latinName: 'Iva xanthiifolia',
    subTypeUk: 'Однорічний дводольний',
    subTypeEn: 'Annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'high',
    descriptionUk: 'Могутній високорослий алергенний бур’ян (до 2 м), що швидко висушує ґрунт і затінює овочеві культури.',
    descriptionEn: 'Tall vigorous allergenic annual (up to 2 m) rapidly depleting moisture and shading vegetables.',
    identificationUk: [
      'Великі супротивні серцеподібно-яйцеподібні пилчасті листки, сірувато-опушені знизу.',
      'Товсте прямостояче стебло з верхівковими волотями дрібних зеленуватих кошиків.',
    ],
    identificationEn: [
      'Large opposite heart-ovate serrated leaves, grayish hairy underneath.',
      'Stout upright stem topped by panicles of tiny greenish flower heads.',
    ],
    differentialTipUk: 'Чутливий до ґрунтових та ранніх післясходових гербіцидів; після висоти 15 см боротися значно складніше.',
    differentialTipEn: 'Control pre-emergence or below 15 cm height before stems lignify.',
    keywords: ['чорнощир', 'циклахена'],
  },
  {
    id: 'weed_geranium',
    nameUk: 'Герань розсічена (види)',
    nameEn: 'Cut-leaved Crane’s-bill',
    latinName: 'Geranium dissectum / Geranium spp.',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Зимуючий однорічний бур’ян, що нерідко трапляється на капусті, моркві та буряку після ріпаку й зернових.',
    descriptionEn: 'Winter/spring annual broadleaf occurring in brassicas, carrots, and beets following oilseed rape or cereals.',
    identificationUk: [
      'Ниркоподібні сім’ядолі; листки глибоко пальчасторозсічені на вузькі частки.',
      'Дрібні рожево-пурпурові квітки й характерні «журавлині» дзьобоподібні плоди.',
    ],
    identificationEn: [
      'Kidney-shaped cotyledons; deeply palmately dissected leaves.',
      'Small pink-purple flowers and long beak-like crane’s-bill seed pods.',
    ],
    differentialTipUk: 'Найкраще контролюється досходовими ґрунтовими гербіцидами (метазахлор, аклоніфен, пендиметалін).',
    differentialTipEn: 'Best managed pre-emergence with labeled metazachlor, aclonifen, or pendimethalin.',
    keywords: ['герань'],
  },
  {
    id: 'weed_cerastium',
    nameUk: 'Роговик польовий та скупчений',
    nameEn: 'Field & Sticky Mouse-ear Chickweed',
    latinName: 'Cerastium arvense / Cerastium glomeratum',
    subTypeUk: 'Однорічний / багаторічний дводольний',
    subTypeEn: 'Annual / perennial broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Низькорослі опушені бур’яни родини гвоздичних, споріднені із зірочником середнім.',
    descriptionEn: 'Low-growing hairy Caryophyllaceae weeds closely related to common chickweed.',
    identificationUk: [
      'Супротивні густо опушені вузькоовальні листки («мишачі вушка»).',
      'Дрібні білі квітки з глибоко надрізаними пелюстками.',
    ],
    identificationEn: [
      'Opposite densely hairy oval leaves ("mouse ears").',
      'Small white flowers with deeply notched petals.',
    ],
    differentialTipUk: 'На відміну від зірочника середнього густо опушений по всій поверхні листків.',
    differentialTipEn: 'Unlike common chickweed, leaf surfaces are densely covered in fine hairs.',
    keywords: ['роговик'],
  },
  {
    id: 'weed_bunias',
    nameUk: 'Свербига східна',
    nameEn: 'Turkish Wartycabbage',
    latinName: 'Bunias orientalis',
    subTypeUk: 'Багаторічний стрижнекореневий хрестоцвітий',
    subTypeEn: 'Perennial taprooted brassica',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Потужний багаторічний хрестоцвітий бур’ян із м’ясистим коренем, що поширюється з узбіч і перелогів.',
    descriptionEn: 'Robust taprooted perennial brassica invading from field margins and fallow ground.',
    identificationUk: [
      'Великі видовжені стругоподібно-лопатеві шорсткі листки в розетці.',
      'Висока розлога волоть яскраво-жовтих хрестоцвітих квіток і бородавчастих стручечків.',
    ],
    identificationEn: [
      'Large rough lobed rosette leaves.',
      'Tall branched panicle of bright yellow crucifer flowers and warty pods.',
    ],
    differentialTipUk: 'Не допускайте обсіменіння на краях поля; дорослі рослини вимагають системного контролю поза овочами.',
    differentialTipEn: 'Prevent seeding on borders; established taproots require systemic control between crops.',
    keywords: ['свербига'],
  },
  {
    id: 'weed_cyperus',
    nameUk: 'Сить (види)',
    nameEn: 'Nutsedge',
    latinName: 'Cyperus esculentus / Cyperus spp.',
    subTypeUk: 'Багаторічний осоковий (бульбоносний)',
    subTypeEn: 'Perennial sedge (tuber-forming)',
    lifeForm: 'perennial',
    riskLevel: 'high',
    descriptionUk: 'Важкоконтрольований багаторічний бур’ян родини осокових на зрошуваних ґрунтах; утворює підземні бульбочки та не знищується звичайними грамініцидами.',
    descriptionEn: 'Notorious irrigated-soil sedge reproducing via underground tubers and unaffected by standard grass herbicides.',
    identificationUk: [
      'Чітке тригранне стебло та трирядне розташування блискучих жовто-зелених листків.',
      'Підземні столони з дрібними округлими бульбочками («горішками»).',
    ],
    identificationEn: [
      'Distinctively triangular solid stem with three-ranked glossy yellow-green leaves.',
      'Underground rhizomes tipped with small nut-like tubers.',
    ],
    differentialTipUk: 'Протизлакові грамініциди (HRAC 1) на сить не діють; частково стримується с-метолахлором (HRAC 15) до сходів.',
    differentialTipEn: 'ACCase graminicides do not control sedges; pre-emergence s-metolachlor provides suppression.',
    keywords: ['сить'],
  },
  {
    id: 'weed_volunteers',
    nameUk: 'Падалиця культур (ріпаку, соняшнику, зернових)',
    nameEn: 'Volunteer Crops (Rapeseed, Sunflower, Cereals)',
    latinName: 'Brassica napus / Helianthus annuus / Triticum spp.',
    subTypeUk: 'Однорічна падалиця попередників',
    subTypeEn: 'Annual crop volunteers',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Сходи попередніх польових культур (ріпак, соняшник, пшениця, ячмінь), які конкурують з овочами й переносять спільні хвороби (склеротиніоз, кіла, альтернаріоз).',
    descriptionEn: 'Self-sown plants from previous field crops (canola, sunflower, cereals) that compete with vegetables and carry shared diseases like Sclerotinia and clubroot.',
    identificationUk: [
      'Падалиця ріпаку: сизуваті серцеподібні сім’ядолі й ліроподібні листки.',
      'Падалиця соняшнику: великі овальні м’ясисті сім’ядолі; падалиця зернових: типові злакові сходи з вушками.',
    ],
    identificationEn: [
      'Volunteer canola: notched heart cotyledons and waxy lobed leaves.',
      'Volunteer sunflower: large oval fleshy cotyledons; volunteer cereals: clasping auricles.',
    ],
    differentialTipUk: 'Падалицю зернових легко знімають грамініциди (HRAC 1), а падалицю соняшнику й ріпаку — клопіралід або ґрунтові препарати залежно від овочевої культури.',
    differentialTipEn: 'Remove volunteer cereals with HRAC 1 graminicides and broadleaf volunteers with crop-labeled herbicides.',
    keywords: ['падалиця', 'паділиця', 'соняшник'],
  },
  {
    id: 'weed_panicle_millet',
    nameUk: 'Просо звичайне та посівне (види)',
    nameEn: 'Wild Proso Millet',
    latinName: 'Panicum miliaceum / Panicum spp.',
    subTypeUk: 'Однорічний злаковий',
    subTypeEn: 'Annual grass',
    lifeForm: 'annualGrass',
    riskLevel: 'medium',
    descriptionUk: 'Теплолюбний однорічний злак із густо опушеними піхвами й широким листям, що конкурує з овочами влітку.',
    descriptionEn: 'Warm-season annual grass with heavily hairy sheaths and broad blades competing with summer vegetables.',
    identificationUk: [
      'Густе відстовбурчене опушення на піхвах і краях листків; язичок у вигляді густого ряду волосків.',
      'Розлога поникла волоть із великим блискучим насінням.',
    ],
    identificationEn: [
      'Dense stiff hairs on leaf sheaths and margins; ligule is a dense fringe of hairs.',
      'Drooping open panicle with large glossy seeds.',
    ],
    differentialTipUk: 'Чутливе до всіх селективних грамініцидів (HRAC 1) у дводольних овочах.',
    differentialTipEn: 'Sensitive to all selective HRAC 1 graminicides in broadleaf vegetables.',
    keywords: ['просо звичайне', 'просо посівне', 'просо (види)', 'просо'],
  },
  {
    id: 'weed_carduus',
    nameUk: 'Будяк (бодяк / жовтоцвітний)',
    nameEn: 'Thistle (Plumeless / Welted)',
    latinName: 'Carduus spp.',
    subTypeUk: 'Дворічний / багаторічний дводольний',
    subTypeEn: 'Biennial / perennial broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Колючі бур’яни родини айстрових із потужною розеткою та стрижневим коренем, споріднені з осотом.',
    descriptionEn: 'Spiny Asteraceae weeds with vigorous rosettes and deep taproots related to Canada thistle.',
    identificationUk: [
      'Колючо-крилаті стебла та глибоковиїмчасті листки з жорсткими шипами по краю.',
      'Пурпурові або жовтуваті колючі кошики.',
    ],
    identificationEn: [
      'Spiny-winged stems and deeply lobed leaves edged with sharp spines.',
      'Purple or yellowish spiny flower heads.',
    ],
    differentialTipUk: 'Контролюється клопіралідом у капусті, буряку, цибулі та кукурудзі або системними препаратами у парі.',
    differentialTipEn: 'Controlled by clopyralid in labeled crops (cabbage, beet, onion, corn) or systemic fallow sprays.',
    keywords: ['будяк', 'бодяк'],
  },
  {
    id: 'weed_misc_broadleaf_vicia',
    nameUk: 'Горошок мишачий та віка польова',
    nameEn: 'Bird & Common Vetch',
    latinName: 'Vicia cracca / Vicia sativa',
    subTypeUk: 'Однорічний / багаторічний бобовий',
    subTypeEn: 'Annual / perennial legume',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Виткі бобові бур’яни, що обплітають овочеві рослини за допомогою вусиків і ускладнюють догляд.',
    descriptionEn: 'Climbing legume weeds clinging to vegetable foliage with tendrils.',
    identificationUk: [
      'Парноперисті листки, які закінчуються розгалуженим вусиком.',
      'Синьо-фіолетові або рожеві мотилькові квітки й плоскі боби.',
    ],
    identificationEn: [
      'Even-pinnate compound leaves ending in grasping tendrils.',
      'Blue-violet or pink pea-like flowers and flat pods.',
    ],
    differentialTipUk: 'Добре контролюється клопіралідом на дозволених культурах.',
    differentialTipEn: 'Sensitive to clopyralid in labeled crops.',
    keywords: ['горошок мишачій', 'горошок мишачий', 'віка польова'],
  },
  {
    id: 'weed_melilotus',
    nameUk: 'Буркун лікарський',
    nameEn: 'Yellow Sweetclover',
    latinName: 'Melilotus officinalis',
    subTypeUk: 'Дворічний бобовий',
    subTypeEn: 'Biennial legume',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Високорослий дворічний бобовий бур’ян із запахом кумарину та глибоким коренем.',
    descriptionEn: 'Tall biennial legume weed with sweet coumarin scent and deep taproot.',
    identificationUk: [
      'Трійчасті дрібнозубчасті листки на розгалуженому стеблі.',
      'Довгі китиці дрібних жовтих запашних квіток.',
    ],
    identificationEn: [
      'Trifoliate finely toothed leaves along tall branching stems.',
      'Long racemes of small fragrant yellow flowers.',
    ],
    differentialTipUk: 'На ранніх фазах чутливий до ґрунтових схем та клопіраліду.',
    differentialTipEn: 'Controlled early by pre-emergence herbicides or clopyralid.',
    keywords: ['буркун'],
  },
  {
    id: 'weed_erodium',
    nameUk: 'Грабельки звичайні',
    nameEn: 'Redstem Filaree',
    latinName: 'Erodium cicutarium',
    subTypeUk: 'Однорічний / зимуючий дводольний',
    subTypeEn: 'Annual / winter annual broadleaf',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Приземистий ранньовесняний бур’ян піщаних і легких ґрунтів із розеткою перистих листків.',
    descriptionEn: 'Low-growing early-spring weed of light sandy soils with fern-like pinnate rosettes.',
    identificationUk: [
      'Прикоренева розетка червонуватих опушених перисторозсічених листків.',
      'Рожево-фіолетові квітки й тонкі дзьобоподібні плоди.',
    ],
    identificationEn: [
      'Rosette of reddish hairy pinnately divided leaves.',
      'Pink-purple flowers and long slender beak-like fruits.',
    ],
    differentialTipUk: 'Контролюється досходовими гербіцидами ранньою весною.',
    differentialTipEn: 'Controlled by pre-emergence herbicides in early spring.',
    keywords: ['грабельки'],
  },
  {
    id: 'weed_diplotaxis',
    nameUk: 'Дворядник тонконогий (види)',
    nameEn: 'Wall Rocket',
    latinName: 'Diplotaxis muralis / Diplotaxis tenuifolia',
    subTypeUk: 'Хрестоцвітий однорічний / багаторічний',
    subTypeEn: 'Brassica annual / perennial',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Хрестоцвітий бур’ян із запахом руколи, поширений на південних і супіщаних полях.',
    descriptionEn: 'Arugula-scented brassica weed found on warm light-textured fields.',
    identificationUk: [
      'Перистороздільні листки зібрані при основі стебла; лимонно-жовті чотирипелюсткові квітки.',
    ],
    identificationEn: [
      'Lobed basal leaves with lemon-yellow four-petaled crucifer flowers.',
    ],
    differentialTipUk: 'У фазі сходів чутливий до більшості ґрунтових протидводольних гербіцидів.',
    differentialTipEn: 'Sensitive to most pre-emergence broadleaf herbicides at emergence.',
    keywords: ['дворядник'],
  },
  {
    id: 'weed_erysimum',
    nameUk: 'Жовтушник (види)',
    nameEn: 'Wormseed Mustard / Treacle Mustard',
    latinName: 'Erysimum cheiranthoides',
    subTypeUk: 'Хрестоцвітий однорічний / зимуючий',
    subTypeEn: 'Brassica annual / winter annual',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Хрестоцвітий однорічний бур’ян зволожених ґрунтів.',
    descriptionEn: 'Crucifer annual weed of moist soils.',
    identificationUk: [
      'Ланцетні цілокраї або слабозубчасті листки з притиснутими волосками; жовті квітки в китицях.',
    ],
    identificationEn: [
      'Lanceolate leaves with appressed hairs and bright yellow crucifer flowers.',
    ],
    differentialTipUk: 'Знищується стандартними досходовими та ранніми післясходовими схемами.',
    differentialTipEn: 'Controlled by standard pre- and early post-emergence programs.',
    keywords: ['жовтушник'],
  },
  {
    id: 'weed_plantago',
    nameUk: 'Подорожник (види)',
    nameEn: 'Plantain',
    latinName: 'Plantago major / Plantago lanceolata',
    subTypeUk: 'Багаторічний дводольний',
    subTypeEn: 'Perennial broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Багаторічний бур’ян ущільнених ґрунтів і країв поля з міцною прикореневою розеткою.',
    descriptionEn: 'Perennial weed of compacted soils and field headlands with tough basal rosettes.',
    identificationUk: [
      'Широкі овальні або ланцетні листки з виразним дуговим жилкуванням та безлистими колосками.',
    ],
    identificationEn: [
      'Broad ovate or lance-shaped leaves with prominent parallel veins and leafless flower spikes.',
    ],
    differentialTipUk: 'Переважно локалізується на ущільнених розворотних смугах.',
    differentialTipEn: 'Usually concentrated along compacted headlands and wheel tracks.',
    keywords: ['подорожник'],
  },
  {
    id: 'weed_phleum',
    nameUk: 'Тимофіївка (види)',
    nameEn: 'Timothy Grass',
    latinName: 'Phleum pratense / Phleum spp.',
    subTypeUk: 'Багаторічний злаковий',
    subTypeEn: 'Perennial grass',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Багаторічний злак, що трапляється після багаторічних трав або на краях полів.',
    descriptionEn: 'Perennial grass occurring after forage rotations or along field margins.',
    identificationUk: [
      'Циліндричний щільний султан («колосок») та сірувато-зелені листки без вушок.',
    ],
    identificationEn: [
      'Dense cylindrical spike-like panicle and grayish-green blades lacking auricles.',
    ],
    differentialTipUk: 'Чутлива до селективних грамініцидів (HRAC 1) у дводольних овочах.',
    differentialTipEn: 'Sensitive to selective HRAC 1 graminicides in broadleaf vegetables.',
    keywords: ['тимофіївка'],
  },
  {
    id: 'weed_mentha',
    nameUk: 'М’ята польова',
    nameEn: 'Field Mint',
    latinName: 'Mentha arvensis',
    subTypeUk: 'Багаторічний кореневищний дводольний',
    subTypeEn: 'Perennial rhizomatous broadleaf',
    lifeForm: 'perennial',
    riskLevel: 'medium',
    descriptionUk: 'Запашний багаторічний кореневищний бур’ян вологих понижених ділянок.',
    descriptionEn: 'Aromatic rhizomatous perennial of moist low-lying spots.',
    identificationUk: [
      'Чотиригранне стебло, супротивні яйцеподібно-пилчасті листки з виразним м’ятним ароматом.',
    ],
    identificationEn: [
      'Square stem with opposite toothed leaves emitting a strong mint odor when crushed.',
    ],
    differentialTipUk: 'Потребує якісного дренажу та системної обробки по вогнищах після збирання.',
    differentialTipEn: 'Improve drainage and apply post-harvest systemic spot treatments.',
    keywords: ["м'ята польова", 'м’ята польова'],
  },
  {
    id: 'weed_bifora_anchusa_calendula_others',
    nameUk: 'Інші однорічні дводольні бур’яни каталогу (біфора, геліотроп, королиця, кривоцвіт, нагідки, ріпиця, капуста польова)',
    nameEn: 'Minor Annual Broadleaf Weeds (Bifora, Heliotrope, Marigold, Bugloss, Rapistrum)',
    latinName: 'Bifora radians / Heliotropium / Chrysanthemum segetum / Anchusa arvensis / Calendula arvensis / Rapistrum rugosum',
    subTypeUk: 'Однорічні дводольні',
    subTypeEn: 'Annual broadleaves',
    lifeForm: 'annualBroadleaf',
    riskLevel: 'medium',
    descriptionUk: 'Локально поширені однорічні дводольні бур’яни, зафіксовані у спектрах гербіцидів програми для окремих культур і регіонів.',
    descriptionEn: 'Locally occurring annual broadleaf weeds recorded in the program’s herbicide spectra across specific crops and regions.',
    identificationUk: [
      'З’являються переважно вогнищево навесні або на південних полях і легко знімаються базовими досходовими гербіцидами.',
    ],
    identificationEn: [
      'Occur mostly in localized patches and are readily controlled by standard pre-emergence programs.',
    ],
    differentialTipUk: 'Орієнтуйтеся на перелік чутливих гербіцидів для відповідної культури у фазі сходів бур’яну.',
    differentialTipEn: 'Use crop-labeled pre-emergence or early post-emergence herbicides.',
    keywords: [
      'біфора',
      'геліотроп',
      'королиця',
      'кривоцвіт',
      'нагідки',
      'ріпиця',
      'капуста польова',
    ],
  },
];

function normalizeText(raw: string): string {
  return String(raw || '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isGenericSpectrumLabel(normLabel: string): boolean {
  if (!normLabel || normLabel.length < 3) return true;
  return GENERIC_SPECTRUM_PATTERNS.some((re) => re.test(normLabel));
}

export function getWeedLifeFormGroup(
  entry: Pick<ResolvedCropThreatEntry, 'subTypeUk' | 'subTypeEn' | 'nameUk'>
): WeedLifeFormGroup {
  const text = `${entry.subTypeUk || ''} ${entry.subTypeEn || ''} ${entry.nameUk || ''}`.toLowerCase();
  if (/багаторічн|дворічн|кореневищ|коренепарост|стрижнекорен|споров|perennial|biennial/.test(text)) {
    return 'perennial';
  }
  if (/злак|grass|просо|мишій|метлюг|вівсюг|тонконіг|лисохвіст|пальчатка|бромус|пажитниця|канареєчник|тимофіївка/.test(text)) {
    return 'annualGrass';
  }
  return 'annualBroadleaf';
}

export function getWeedLifeFormLabel(
  group: WeedLifeFormGroup,
  language: 'uk' | 'en'
): string {
  const isUk = language === 'uk';
  if (group === 'annualGrass') return isUk ? 'Однорічні злакові' : 'Annual grasses';
  if (group === 'perennial') return isUk ? 'Багаторічні / дворічні' : 'Perennials / biennials';
  return isUk ? 'Однорічні дводольні' : 'Annual broadleaves';
}

/**
 * Compiles ALL weeds from the program:
 * 1) Curated built-in WEEDS_LIBRARY + admin cloud overrides/custom weeds
 * 2) All additional weed species harvested from herbicide spectra across every crop
 *    (canonicalized & deduplicated, plus dynamic catch-all for any newly added custom herbicide weeds).
 */
export function getCompiledWeedsCatalog(
  cloudEntries: Record<string, CloudCropReferenceEntry> = {},
  effectiveCropData: Record<CropType, CropData> = cropData
): ResolvedCropThreatEntry[] {
  const baseWeeds = getAllMergedThreatsByCategory('weeds', cloudEntries);

  // Build keyword index for base weeds (including polygonum/grechishka/gorchak variants)
  const baseMatchers = baseWeeds.map((w) => {
    const kws = new Set<string>(
      (w.weedKeywords || []).map((k) => normalizeText(k)).filter(Boolean)
    );
    if (w.id === 'polygonumGalium') {
      kws.add('горчак');
      kws.add('гречишка');
      kws.add('гречка татарська');
    }
    return { entry: w, keywords: Array.from(kws) };
  });

  // Track which crops mention each canonical spectrum weed (and any unmapped custom spectrum weed)
  const canonicalCropsMap = new Map<string, Set<CropType>>();
  const extraDynamicWeeds = new Map<
    string,
    { label: string; crops: Set<CropType>; hasSensitive: boolean }
  >();

  for (const [cropKey, data] of Object.entries(effectiveCropData) as Array<[CropType, CropData]>) {
    if (!data?.herbicides) continue;
    for (const h of data.herbicides) {
      const sp = h.spectrum;
      if (!sp) continue;
      const buckets: Array<{ list: string[] | undefined; isSens: boolean }> = [
        { list: sp.sensitive, isSens: true },
        { list: sp.moderatelySensitive, isSens: false },
        { list: sp.resistant, isSens: false },
      ];
      for (const { list, isSens } of buckets) {
        for (const rawWeed of list || []) {
          const cleaned = String(rawWeed || '').normalize('NFC').trim();
          const norm = normalizeText(cleaned);
          if (isGenericSpectrumLabel(norm)) continue;

          // 1) Already covered by a base/cloud weed?
          const matchedBase = baseMatchers.find((m) =>
            m.keywords.some((kw) => norm.includes(kw))
          );
          if (matchedBase) {
            if (!matchedBase.entry.crops.includes(cropKey)) {
              matchedBase.entry = {
                ...matchedBase.entry,
                crops: [...matchedBase.entry.crops, cropKey],
              };
            }
            continue;
          }

          // 2) Matches one of our canonical spectrum weed definitions?
          const matchedCanonical = CANONICAL_SPECTRUM_WEEDS.find((def) =>
            def.keywords.some((kw) => norm.includes(normalizeText(kw)))
          );
          if (matchedCanonical) {
            if (!canonicalCropsMap.has(matchedCanonical.id)) {
              canonicalCropsMap.set(matchedCanonical.id, new Set<CropType>());
            }
            canonicalCropsMap.get(matchedCanonical.id)!.add(cropKey);
            continue;
          }

          // 3) Unmapped custom or uncommon weed — keep dynamically so 0 weeds are lost!
          if (!extraDynamicWeeds.has(norm)) {
            extraDynamicWeeds.set(norm, {
              label: cleaned.charAt(0).toUpperCase() + cleaned.slice(1),
              crops: new Set<CropType>(),
              hasSensitive: false,
            });
          }
          const rec = extraDynamicWeeds.get(norm)!;
          rec.crops.add(cropKey);
          if (isSens) rec.hasSensitive = true;
        }
      }
    }
  }

  const result: ResolvedCropThreatEntry[] = baseMatchers.map((m) => m.entry);
  const existingIds = new Set(result.map((e) => e.id));

  for (const def of CANONICAL_SPECTRUM_WEEDS) {
    const cropsSet = canonicalCropsMap.get(def.id);
    if (!cropsSet || cropsSet.size === 0) continue;
    if (existingIds.has(def.id)) continue;
    const cloud = cloudEntries[def.id];
    if (cloud?.isDeleted) continue;

    const entry: ResolvedCropThreatEntry = {
      id: def.id,
      category: 'weeds',
      habitatZone: 'foliar',
      nameUk: cloud?.nameUk || def.nameUk,
      nameEn: cloud?.nameEn || def.nameEn,
      latinName: cloud?.latinName || def.latinName,
      subTypeUk: cloud?.subTypeUk || def.subTypeUk,
      subTypeEn: cloud?.subTypeEn || def.subTypeEn,
      riskLevel: cloud?.riskLevel || def.riskLevel,
      descriptionUk: cloud?.descriptionUk || def.descriptionUk,
      descriptionEn: cloud?.descriptionEn || def.descriptionEn,
      identificationUk: cloud?.identificationUk?.length ? cloud.identificationUk : def.identificationUk,
      identificationEn: cloud?.identificationEn?.length ? cloud.identificationEn : def.identificationEn,
      differentialTipUk: cloud?.differentialTipUk || def.differentialTipUk,
      differentialTipEn: cloud?.differentialTipEn || def.differentialTipEn,
      activeIngredients: cloud?.activeIngredients?.length ? cloud.activeIngredients : [],
      imageDataUrls: cloud?.imageDataUrls,
      imageCaptions: cloud?.imageCaptions,
      weedKeywords: cloud?.weedKeywords?.length ? cloud.weedKeywords : def.keywords,
      crops: cloud?.crops?.length ? cloud.crops : Array.from(cropsSet),
      isCustom: false,
      isOverridden: Boolean(cloud),
    };
    existingIds.add(def.id);
    result.push(entry);
  }

  for (const [normKey, rec] of extraDynamicWeeds.entries()) {
    const dynId = `weed_auto_${normKey.replace(/[^a-zа-яіїєґ0-9]+/gi, '_')}`;
    if (existingIds.has(dynId)) continue;
    existingIds.add(dynId);
    result.push({
      id: dynId,
      category: 'weeds',
      habitatZone: 'foliar',
      nameUk: rec.label,
      nameEn: rec.label,
      latinName: '',
      subTypeUk: 'Бур’ян зі спектру гербіцидів',
      subTypeEn: 'Herbicide-spectrum weed',
      riskLevel: 'medium',
      descriptionUk: `Бур’ян, зафіксований у спектрах дії гербіцидів каталогу програми для ${rec.crops.size} культур(и).`,
      descriptionEn: `Weed recorded in the program’s herbicide spectrum across ${rec.crops.size} crop(s).`,
      identificationUk: [
        'Ідентифікуйте бур’ян на ранніх стадіях сходів (сім’ядолі — 2–4 листки) для вибору оптимального гербіциду.',
      ],
      identificationEn: [
        'Scout and identify at seedling stage (cotyledon to 2–4 leaves) to select the right herbicide.',
      ],
      differentialTipUk: 'Перевіряйте чутливість і регламент застосування гербіциду для конкретної овочевої культури.',
      differentialTipEn: 'Verify sensitivity and crop label before spraying.',
      activeIngredients: [],
      weedKeywords: [normKey],
      crops: Array.from(rec.crops),
      isCustom: false,
      isOverridden: false,
    });
  }

  return result.sort((a, b) => a.nameUk.localeCompare(b.nameUk, 'uk'));
}

/**
 * Returns ALL compiled diseases, pests, and/or weeds across the entire program.
 */
export function getCompiledProgramThreats(
  mode: UnifiedThreatDbMode,
  cloudEntries: Record<string, CloudCropReferenceEntry> = {},
  effectiveCropData: Record<CropType, CropData> = cropData
): ResolvedCropThreatEntry[] {
  if (mode === 'diseases') {
    return getAllMergedThreatsByCategory('diseases', cloudEntries);
  }
  if (mode === 'pests') {
    return getAllMergedThreatsByCategory('pests', cloudEntries);
  }
  if (mode === 'weeds') {
    return getCompiledWeedsCatalog(cloudEntries, effectiveCropData);
  }
  const diseases = getAllMergedThreatsByCategory('diseases', cloudEntries);
  const pests = getAllMergedThreatsByCategory('pests', cloudEntries);
  const weeds = getCompiledWeedsCatalog(cloudEntries, effectiveCropData);
  return [...diseases, ...pests, ...weeds];
}

export function getCompiledProgramThreatCounts(
  cloudEntries: Record<string, CloudCropReferenceEntry> = {},
  effectiveCropData: Record<CropType, CropData> = cropData
): { diseases: number; pests: number; weeds: number; total: number } {
  const diseases = getAllMergedThreatsByCategory('diseases', cloudEntries).length;
  const pests = getAllMergedThreatsByCategory('pests', cloudEntries).length;
  const weeds = getCompiledWeedsCatalog(cloudEntries, effectiveCropData).length;
  return {
    diseases,
    pests,
    weeds,
    total: diseases + pests + weeds,
  };
}

export const DEFAULT_COMPILED_WEEDS_COUNT = getCompiledWeedsCatalog({}, cropData).length;

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (/[",\r\n;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCompiledThreatsCsv(
  entries: ResolvedCropThreatEntry[],
  matchedProductsById: Record<string, CrossCropMatchedProduct[]>,
  language: 'uk' | 'en',
  translateCrop: (crop: CropType) => string
): string {
  const isUk = language === 'uk';
  const headers = isUk
    ? [
        'Категорія',
        'Назва (УКР)',
        'Назва (EN)',
        'Латинська назва',
        'Класифікація / зона',
        'Біогрупа / підтип',
        'Рівень ризику',
        'Уражувані культури',
        'К-ть препаратів',
        'Препарати у програмі',
        'Діючі речовини',
        'Опис',
      ]
    : [
        'Category',
        'Name (UK)',
        'Name (EN)',
        'Latin name',
        'Classification / zone',
        'Subtype',
        'Risk level',
        'Affected crops',
        'Catalog products count',
        'Catalog products',
        'Active ingredients',
        'Description',
      ];

  const categoryLabel = (cat: CropThreatCategory) => {
    if (cat === 'diseases') return isUk ? 'Хвороба' : 'Disease';
    if (cat === 'pests') return isUk ? 'Шкідник' : 'Pest';
    return isUk ? 'Бур’ян' : 'Weed';
  };

  const rows = entries.map((entry) => {
    const matched = matchedProductsById[entry.id] || [];
    const effectiveAis =
      entry.activeIngredients.length > 0
        ? entry.activeIngredients
        : matched.length > 0
        ? deriveActiveIngredientsFromCatalogProducts(entry.category, matched, 12)
        : [];
    const classification =
      entry.category === 'weeds'
        ? getWeedLifeFormLabel(getWeedLifeFormGroup(entry), language)
        : getHabitatZoneLabel(getEffectiveThreatHabitatZone(entry), entry.category, language);

    return [
      categoryLabel(entry.category),
      entry.nameUk,
      entry.nameEn,
      entry.latinName || '',
      classification,
      isUk ? entry.subTypeUk : entry.subTypeEn,
      entry.riskLevel === 'high'
        ? isUk ? 'Високий' : 'High'
        : isUk ? 'Середній' : 'Medium',
      entry.crops.map((c) => translateCrop(c)).join(', '),
      String(matched.length),
      matched.map((p) => p.productName).join(', '),
      effectiveAis
        .map((a) => `${isUk ? a.nameUk : a.nameEn}${a.groupCode ? ` (${a.groupCode})` : ''}`)
        .join('; '),
      isUk ? entry.descriptionUk : entry.descriptionEn,
    ].map(escapeCsvCell);
  });

  // UTF-8 BOM for seamless Cyrillic opening in Excel
  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}

export function buildCompiledThreatsJson(
  entries: ResolvedCropThreatEntry[],
  matchedProductsById: Record<string, CrossCropMatchedProduct[]>,
  language: 'uk' | 'en',
  translateCrop: (crop: CropType) => string
): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    totals: {
      all: entries.length,
      diseases: entries.filter((e) => e.category === 'diseases').length,
      pests: entries.filter((e) => e.category === 'pests').length,
      weeds: entries.filter((e) => e.category === 'weeds').length,
    },
    entries: entries.map((entry) => {
      const matched = matchedProductsById[entry.id] || [];
      const effectiveAis =
        entry.activeIngredients.length > 0
          ? entry.activeIngredients
          : matched.length > 0
          ? deriveActiveIngredientsFromCatalogProducts(entry.category, matched, 12)
          : [];
      return {
        id: entry.id,
        category: entry.category,
        nameUk: entry.nameUk,
        nameEn: entry.nameEn,
        latinName: entry.latinName || null,
        classification:
          entry.category === 'weeds'
            ? getWeedLifeFormLabel(getWeedLifeFormGroup(entry), language)
            : getHabitatZoneLabel(getEffectiveThreatHabitatZone(entry), entry.category, language),
        subTypeUk: entry.subTypeUk,
        subTypeEn: entry.subTypeEn,
        riskLevel: entry.riskLevel,
        crops: entry.crops.map((c) => translateCrop(c)),
        descriptionUk: entry.descriptionUk,
        descriptionEn: entry.descriptionEn,
        identificationUk: entry.identificationUk,
        differentialTipUk: entry.differentialTipUk,
        activeIngredients: effectiveAis.map((a) => ({
          nameUk: a.nameUk,
          nameEn: a.nameEn,
          groupCode: a.groupCode || null,
        })),
        catalogProducts: matched.map((p) => ({
          productName: p.productName,
          productType: p.productType,
          activeIngredient: p.activeIngredient,
          code: p.code || null,
          note: p.extraNote || null,
        })),
      };
    }),
  };

  return JSON.stringify(payload, null, 2);
}
