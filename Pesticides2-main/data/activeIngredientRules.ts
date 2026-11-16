import { CompatibilityRule, CompatibilityStatus } from '../types';

export interface ActiveIngredientRuleSeedEntry {
  rule: CompatibilityRule;
  pairHash: string;
}

interface RawAiSeedRow {
  itemA: string;
  itemB: string;
  status: CompatibilityStatus;
  note: string;
}

function normalizeTokenForHash(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hashActiveIngredientPair(itemA: string, itemB: string): string {
  const a = normalizeTokenForHash(itemA);
  const b = normalizeTokenForHash(itemB);
  const pairKey = a <= b ? `${a}::${b}` : `${b}::${a}`;

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < pairKey.length; i++) {
    const ch = pairKey.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

export function isBuiltInAiRuleId(ruleId: string): boolean {
  return ruleId.startsWith('ai_base_');
}

export function isBuiltInCompatibilityRuleId(ruleId: string): boolean {
  return ruleId.startsWith('matrix_') || ruleId.startsWith('ai_base_');
}

export function getFirestoreAiRuleId(uid: string, pairHash: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'user';
  const safeHash = pairHash.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'pair';
  return `ai_${safeUid}_${safeHash}`;
}

const RAW_AI_SEED_ROWS: RawAiSeedRow[] = [
  {
    itemA: 'міді гідроксид',
    itemB: 'фосетил алюмінію',
    status: 'incompatible',
    note: 'Лужне середовище гідроксиду міді руйнує фосетил алюмінію; іони Cu2+ утворюють нерозчинний осад та спричиняють фітотоксичні опіки листя (інтервал 4–7 днів).',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'фосетил алюмінію',
    status: 'incompatible',
    note: 'Бордоська суміш створює сильнолужний pH, що викликає швидкий розпад фосетил алюмінію, коагуляцію та опіки рослин.',
  },
  {
    itemA: 'міді хлорокис',
    itemB: 'фосетил алюмінію',
    status: 'incompatible',
    note: 'Утворення нерозчинних солей міді та ризик хімічних опіків культури; застосовувати лише роздільно.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'фосфориста кислота',
    status: 'incompatible',
    note: 'Утворення нерозчинного осаду фосфіту міді, забивання форсунок і втрата фунгіцидної дії.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'фосфориста кислота',
    status: 'incompatible',
    note: 'Реакція іонів міді з фосфітами призводить до миттєвого випадіння осаду та фітотоксичності.',
  },
  {
    itemA: 'міді хлорокис',
    itemB: 'фосфориста кислота',
    status: 'incompatible',
    note: 'Хімічне осадження фосфітів у присутності вільних іонів міді; високий ризик пошкодження листкової поверхні.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'алюмінію фосфіт',
    status: 'incompatible',
    note: 'Іони Cu2+ реагують із фосфітом алюмінію з утворенням нерозчинного осаду та токсичних сполук для листя.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'алюмінію фосфіт',
    status: 'incompatible',
    note: 'Високий pH бордоської суміші та іони міді руйнують фосфіт алюмінію з випадінням осаду.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'За PPDB диметоат нестабільний у лужному середовищі (швидкий лужний гідроліз при pH > 8); відбувається розпад ФОС і втрата інсектицидної дії.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'Сильнолужне середовище бордоської суміші спричиняє інтенсивний гідроліз диметоату та ризик опіків.',
  },
  {
    itemA: 'міді хлорокис',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'Каталітичний гідроліз фосфорорганічної сполуки в присутності міді, ризик розшарування емульсії та фітотоксичності.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'піриміфос-метил',
    status: 'incompatible',
    note: 'Піриміфос-метил (ФОС) зазнає прискореного лужного гідролізу в розчині гідроксиду міді з втратою активності.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'піриміфос-метил',
    status: 'incompatible',
    note: 'Лужний pH бордоської суміші швидко руйнує піриміфос-метил і порушує стабільність КЕ-емульсії.',
  },
  {
    itemA: 'міді хлорокис',
    itemB: 'піриміфос-метил',
    status: 'incompatible',
    note: 'Високий ризик деградації ФОС у присутності іонів міді та посилення фітотоксичності на листку.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'фолпет',
    status: 'incompatible',
    note: 'За PPDB фолпет гідролізується надзвичайно швидко в лужному середовищі (DT50 < 1 год при pH 9); у суміші з лужною міддю руйнується.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'фолпет',
    status: 'incompatible',
    note: 'Миттєвий лужний гідроліз фолпету в розчині бордоської суміші та високий ризик опіків листя.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'іпродіон',
    status: 'incompatible',
    note: 'За PPDB іпродіон нестійкий у нейтрально-лужному та лужному середовищі (DT50 < 1 дня при pH 9); швидко деградує.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'іпродіон',
    status: 'incompatible',
    note: 'Швидкий лужний гідроліз іпродіону та втрата фунгіцидного захисту.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'фіпроніл',
    status: 'incompatible',
    note: 'За PPDB фіпроніл нестабільний за високого pH (лужний гідроліз із втратою інсектицидної активності).',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'спіротетрамат',
    status: 'incompatible',
    note: 'За PPDB спіротетрамат має дуже короткий період напіврозпаду при pH 9 (DT50 < 1 дня); руйнується в лужному розчині.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'спіротетрамат',
    status: 'incompatible',
    note: 'Швидкий лужний гідроліз енольного ефіру спіротетрамату в присутності бордоської суміші.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'спіромезифен',
    status: 'incompatible',
    note: 'За PPDB спіромезифен схильний до швидкого лужного гідролізу при підвищеному pH.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'фенпіроксимат',
    status: 'incompatible',
    note: 'Акарицид руйнується та коагулює в сильнолужному середовищі бордоської суміші.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'флуазинам',
    status: 'incompatible',
    note: 'Не рекомендується поєднувати з лужними та мідьвмісними препаратами через ризик осаду, інактивації та опіків листя.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'флуазинам',
    status: 'incompatible',
    note: 'Коагуляція суспензії та виражена фітотоксичність у лужному середовищі.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'пропамокарб гідрохлорид',
    status: 'incompatible',
    note: 'Кислі солі пропамокарбу реагують із лужною бордоською сумішшю з випадінням осаду.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'bacillus amyloliquefaciens',
    status: 'incompatible',
    note: 'Бактерицидна дія іонів міді та лужний pH інактивують живі клітини і спори Bacillus.',
  },
  {
    itemA: 'міді хлорокис',
    itemB: 'bacillus amyloliquefaciens',
    status: 'incompatible',
    note: 'Пряма антибактеріальна дія міді знищує біоагент у робочому розчині.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'bacillus amyloliquefaciens',
    status: 'incompatible',
    note: 'Мідь та високий pH бордоської суміші повністю пригнічують бактеріальний фунгіцид.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'trichoderma viride',
    status: 'incompatible',
    note: 'Мідь токсична для гриба-антагоніста Trichoderma та вбиває його спори в баковій суміші.',
  },
  {
    itemA: 'міді хлорокис',
    itemB: 'trichoderma viride',
    status: 'incompatible',
    note: 'Фунгіцидні властивості іонів міді повністю інактивують біопрепарат Trichoderma.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'trichoderma viride',
    status: 'incompatible',
    note: 'Виражена фунгіцидна та лужна дія бордоської суміші знищує Trichoderma viride.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'streptomyces kasugaensis',
    status: 'incompatible',
    note: 'За даними PPDB і виробника казугаміцин руйнується в сильнолужному середовищі (бордоська суміш).',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'streptomyces kasugaensis',
    status: 'incompatible',
    note: 'Лужний pH гідроксиду міді інактивує антибіотик казугаміцин.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'дельтаметрин',
    status: 'incompatible',
    note: "Піретроїди в лужному середовищі (pH > 8) зазнають епімеризації та гідролізу ефірного зв'язку з втратою ефективності.",
  },
  {
    itemA: 'міді сульфат',
    itemB: 'лямбда-цигалотрин',
    status: 'incompatible',
    note: 'Швидкий лужний гідроліз піретроїду в розчині бордоської суміші.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'індоксакарб',
    status: 'conditional',
    note: 'За PPDB індоксакарб швидко гідролізується при pH 9 (DT50 ~1 день); застосовувати лише з корекцією pH і негайним внесенням.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'хлорантраніліпрол',
    status: 'conditional',
    note: 'При pH >= 9 можливий поступовий гідроліз хлорантраніліпролу (PPDB); потрібен контроль pH та негайне виприскування.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'абамектин',
    status: 'conditional',
    note: 'Абамектин чутливий до лужного середовища та сильних окиснювачів; можливий осад і зниження ефективності.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'манкоцеб',
    status: 'conditional',
    note: 'Лужне середовище бордоської суміші прискорює розпад дитіокарбамату; при використанні інших форм міді потрібен контроль pH (< 7.5).',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'пропінеб',
    status: 'conditional',
    note: 'Лужна реакція прискорює деградацію пропінебу; не залишати готовий робочий розчин у баку.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'хлороталоніл',
    status: 'conditional',
    note: 'За PPDB хлороталоніл гідролізується при pH >= 9; у поєднанні з сильнолужними формами міді можлива втрата стабільності.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'цимоксаніл',
    status: 'conditional',
    note: 'За PPDB цимоксаніл швидко руйнується при pH > 7 (DT50 < 1 год при pH 9); допустимо лише у стабілізованих заводських сумішах.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'азоксистробін',
    status: 'conditional',
    note: 'Можливий ризик фітотоксичності на чутливих овочевих культурах за високих температур (> 25 C) та ризик коагуляції.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'тебуконазол',
    status: 'conditional',
    note: 'Поєднання з КЕ-формуляціями триазолів посилює проникнення міді та ризик опіків листя в спеку.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'дифеноконазол',
    status: 'conditional',
    note: 'КЕ-розчинники (Скор) у суміші з міддю підвищують ризик фітотоксичності та можуть спричиняти розшарування.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'ацетаміприд',
    status: 'conditional',
    note: "Сильнолужний розчин бордоської суміші знижує стабільність ацетаміприду; обов'язковий контроль pH.",
  },
  {
    itemA: 'міді сульфат',
    itemB: 'піридабен',
    status: 'conditional',
    note: 'Акарицид чутливий до сильнолужних розчинів (бордоська суміш), можливе осадження.',
  },
  {
    itemA: 'міді сульфат',
    itemB: 'гекситіазокс',
    status: 'conditional',
    note: 'У лужних сумішах можливе випадіння осаду та зниження овіцидної активності.',
  },
  {
    itemA: 'міді гідроксид',
    itemB: 'емамектину бензоат',
    status: 'conditional',
    note: 'Оптимальна стабільність емамектину при pH 5.5–7.0; лужне середовище може спричиняти осад і зниження дії.',
  },
  {
    itemA: 'сірка',
    itemB: 'олії (мінеральні та рослинні)',
    status: 'incompatible',
    note: 'Олії розчиняють сірку та посилюють її проникнення в тканини листка, викликаючи важкі опіки (інтервал між обробками не менше 10–14 днів).',
  },
  {
    itemA: 'сірка',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'Поєднання сірки з КЕ-препаратами диметоату спричиняє коагуляцію розчину та сильну фітотоксичність.',
  },
  {
    itemA: 'сірка',
    itemB: 'піриміфос-метил',
    status: 'incompatible',
    note: 'Суміш сірки з фосфорорганічними КЕ-інсектицидами різко підвищує ризик опіків листя та дестабілізації емульсії.',
  },
  {
    itemA: 'сірка',
    itemB: 'фолпет',
    status: 'conditional',
    note: 'Підвищений ризик хімічних опіків на молодих пагонах і листках при температурі > 25 C.',
  },
  {
    itemA: 'сірка',
    itemB: 'абамектин',
    status: 'conditional',
    note: 'Розчинники в КЕ-формуляціях абамектину в поєднанні з сіркою підвищують ризик фітотоксичності в жарку погоду.',
  },
  {
    itemA: 'сірка',
    itemB: 'тебуконазол',
    status: 'conditional',
    note: 'При застосуванні з КЕ-формуляціями триазолів можливі крайові опіки за сонячної та жаркої погоди.',
  },
  {
    itemA: 'сірка',
    itemB: 'міді сульфат',
    status: 'conditional',
    note: 'У лужній бордоській суміші можливе утворення сульфідів міді, що викликає опіки на чутливих культурах.',
  },
  {
    itemA: 'сірка',
    itemB: 'trichoderma viride',
    status: 'conditional',
    note: 'Фунгіцидна дія елементарної сірки пригнічує проростання спор та активність гриба Trichoderma.',
  },
  {
    itemA: 'фосетил алюмінію',
    itemB: 'bacillus amyloliquefaciens',
    status: 'incompatible',
    note: 'Виражена кисла реакція розчину фосетил алюмінію (pH ~3.5–4.5) пригнічує живі бактеріальні клітини.',
  },
  {
    itemA: 'фосетил алюмінію',
    itemB: 'манкоцеб',
    status: 'conditional',
    note: "Кисле середовище фосетил алюмінію прискорює кислотний розпад дитіокарбаматів; обов'язковий баковий тест і негайне внесення.",
  },
  {
    itemA: 'фосетил алюмінію',
    itemB: 'пропінеб',
    status: 'conditional',
    note: 'Можливе утворення гелеподібного осаду залежно від жорсткості води та порядку розчинення.',
  },
  {
    itemA: 'фосетил алюмінію',
    itemB: 'trichoderma viride',
    status: 'conditional',
    note: 'Кислий pH розчину та фунгіцидна дія знижують життєздатність спор Trichoderma.',
  },
  {
    itemA: 'фосфориста кислота',
    itemB: 'манкоцеб',
    status: 'incompatible',
    note: 'Сильнокисле середовище фосфористої кислоти спричиняє швидку деградацію дитіокарбаматів з виділенням сірковуглецю.',
  },
  {
    itemA: 'фосфориста кислота',
    itemB: 'пропінеб',
    status: 'incompatible',
    note: 'Кислотний гідроліз пропінебу в присутності фосфористої кислоти, втрата активності та осадження.',
  },
  {
    itemA: 'римсульфурон',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'ФОС інгібують ферменти цитохрому P450, що блокує детоксикацію сульфонілсечовини в культурі та викликає сильну фітотоксичність (інтервал >= 7–14 днів).',
  },
  {
    itemA: 'нікосульфурон',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'Фосфорорганічний інсектицид пригнічує метаболізм нікосульфурону в рослинах кукурудзи, спричиняючи хлороз і зупинку росту.',
  },
  {
    itemA: 'форамсульфурон',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'Блокування ферментної детоксикації форамсульфурону під дією ФОС викликає важке пригнічення культури.',
  },
  {
    itemA: 'мезотріон',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'ФОС порушують розщеплення HPPD-гербіциду в культурній рослині, провокуючи побіління та некроз листя.',
  },
  {
    itemA: 'темботріон',
    itemB: 'диметоат',
    status: 'incompatible',
    note: 'Різке посилення фітотоксичності темботріону через пригнічення його метаболізму диметоатом.',
  },
  {
    itemA: 'римсульфурон',
    itemB: 'піриміфос-метил',
    status: 'incompatible',
    note: 'Інгібування детоксикації сульфонілсечовин фосфорорганічним інсектицидом призводить до пошкодження культури.',
  },
  {
    itemA: 'нікосульфурон',
    itemB: 'піриміфос-метил',
    status: 'incompatible',
    note: 'Високий ризик фітотоксичної реакції кукурудзи через взаємодію ФОС із сульфонілсечовиною.',
  },
  {
    itemA: 'пропахізафоп',
    itemB: 'бентазон',
    status: 'incompatible',
    note: 'Сильний антагонізм: бентазон спричиняє швидкий контактний опік і блокує системне переміщення грамініциду до точок росту злаків (інтервал 5–7 днів).',
  },
  {
    itemA: 'пропахізафоп',
    itemB: '2,4 д',
    status: 'incompatible',
    note: "Гормональні гербіциди (2,4-Д) різко знижують ефективність FOP-грамініциду проти злакових бур'янів через фізіологічний антагонізм.",
  },
  {
    itemA: 'пропахізафоп',
    itemB: 'флуроксипір',
    status: 'incompatible',
    note: "Антагонізм синтетичного ауксину пригнічує дію грамініциду на злакові бур'яни.",
  },
  {
    itemA: 'пропахізафоп',
    itemB: 'клопіралід',
    status: 'conditional',
    note: 'Можливе зниження ефективності проти багаторічних злаків та підвищення фітотоксичності за несприятливих погодних умов.',
  },
  {
    itemA: 'пропахізафоп',
    itemB: 'піридат',
    status: 'conditional',
    note: 'Контактна дія піридату може послаблювати системну транслокацію грамініциду та посилювати опіки на цибулі й капусті.',
  },
  {
    itemA: 'пропахізафоп',
    itemB: 'трисульфурон-метил',
    status: 'conditional',
    note: 'Можливий антагонізм ALS-інгібітора щодо злакового спектра; бажано розділяти обробки на 3–5 днів.',
  },
  {
    itemA: 'дикват',
    itemB: 'гліфосат',
    status: 'incompatible',
    note: 'Швидкий контактний десикант дикват миттєво руйнує клітини листка, блокуючи транслокацію системного гліфосату до кореневої системи.',
  },
  {
    itemA: 'дикват',
    itemB: 'пропахізафоп',
    status: 'incompatible',
    note: 'Миттєве висушування листкової поверхні дикватом унеможливлює переміщення системного грамініциду.',
  },
  {
    itemA: 'бентазон',
    itemB: 'гліфосат',
    status: 'incompatible',
    note: "Антагонізм контактного гербіциду із системним гліфосатом — різке падіння ефективності проти багаторічних бур'янів.",
  },
  {
    itemA: '2,4 д',
    itemB: 'гліфосат',
    status: 'conditional',
    note: "За високої частки амінної солі 2,4-Д або жорсткої води можливий антагонізм по злакових бур'янах і випадіння осаду.",
  },
  {
    itemA: 'гліфосат',
    itemB: 'метрибузин',
    status: 'conditional',
    note: "Наповнювачі суспензійних та гранульованих ґрунтових гербіцидів адсорбують гліфосат, знижуючи його поглинання бур'янами.",
  },
  {
    itemA: 'гліфосат',
    itemB: 'прометрин',
    status: 'conditional',
    note: "Часткове фізичне зв'язування гліфосату носіями суспензійного прометрину при низькому об'ємі робочого розчину.",
  },
  {
    itemA: 'гліфосат',
    itemB: 'атразин',
    status: 'conditional',
    note: "Антагонізм у малому об'ємі води через адсорбцію гліфосату на твердих частинках атразину.",
  },
  {
    itemA: 'бентазон',
    itemB: 'фенмедифам',
    status: 'conditional',
    note: 'Підвищений ризик контактних опіків культурних рослин за високої сонячної інсоляції та температури > 23 C.',
  },
  {
    itemA: 'фенмедифам',
    itemB: 'метамітрон',
    status: 'conditional',
    note: 'Ризик кристалізації та випадіння осаду фенмедифаму в холодній воді або при порушенні порядку змішування.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'беноміл',
    status: 'incompatible',
    note: 'Бензимідазольні фунгіциди (FRAC 1) повністю блокують мітоз та знищують гриб Trichoderma viride.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'карбендазим',
    status: 'incompatible',
    note: 'Токсична дія карбендазиму на аскоміцети призводить до повної загибелі біоагента в баку.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'тіофанат-метил',
    status: 'incompatible',
    note: 'Метаболізується до карбендазиму, повністю пригнічуючи життєздатність Trichoderma.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'тебуконазол',
    status: 'incompatible',
    note: 'Триазол (FRAC 3) інгібує біосинтез ергостеролу та знищує гриб Trichoderma viride.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'дифеноконазол',
    status: 'incompatible',
    note: 'Системний триазол токсичний для спор і міцелію Trichoderma.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'пропіконазол',
    status: 'incompatible',
    note: 'Пряма фунгіцидна дія проти Trichoderma viride унеможливлює сумісне внесення.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'азоксистробін',
    status: 'incompatible',
    note: 'Стробілурин (FRAC 11) блокує мітохондріальне дихання гриба Trichoderma.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'манкоцеб',
    status: 'incompatible',
    note: 'Контактний фунгіцид широкого спектра дії інактивує живі спори Trichoderma.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'хлороталоніл',
    status: 'incompatible',
    note: 'Хлороталоніл пригнічує ферментні системи та вбиває гриб-антагоніст.',
  },
  {
    itemA: 'trichoderma viride',
    itemB: 'флуазинам',
    status: 'incompatible',
    note: "Сильний роз'єднувач окисного фосфорилювання призводить до загибелі Trichoderma viride.",
  },
  {
    itemA: 'bacillus amyloliquefaciens',
    itemB: 'streptomyces kasugaensis',
    status: 'conditional',
    note: 'Антибіотик казугаміцин має антибактеріальну активність і може знижувати титр живих клітин Bacillus.',
  },
  {
    itemA: 'bacillus amyloliquefaciens',
    itemB: 'хлороталоніл',
    status: 'conditional',
    note: 'Біоцидна активність хлороталонілу може зменшувати життєздатність культури Bacillus при тривалому контакті в баку.',
  },
  {
    itemA: 'диметоат',
    itemB: 'флуазинам',
    status: 'conditional',
    note: 'Можливе зниження фізичної стабільності суспензії та підвищена фітотоксичність на молодих рослинах.',
  },
  {
    itemA: 'диметоат',
    itemB: 'дифеноконазол',
    status: 'conditional',
    note: 'Поєднання двох КЕ-формуляцій збільшує вміст органічних розчинників, підвищуючи ризик опіків при T > 25 C.',
  },
];

export const DEFAULT_ACTIVE_INGREDIENT_ENTRIES: ActiveIngredientRuleSeedEntry[] =
  RAW_AI_SEED_ROWS.map((row, index) => {
    const pairHash = hashActiveIngredientPair(row.itemA, row.itemB);
    return {
      rule: {
        id: `ai_base_${String(index + 1).padStart(3, '0')}`,
        ruleType: 'active_ingredient',
        itemA: row.itemA,
        itemB: row.itemB,
        status: row.status,
        note: row.note,
      },
      pairHash,
    };
  });

export const DEFAULT_ACTIVE_INGREDIENT_RULES: CompatibilityRule[] =
  DEFAULT_ACTIVE_INGREDIENT_ENTRIES.map((entry) => entry.rule);

function splitCsvRow(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

export interface ParsedCompatibilityCsvRule {
  itemA: string;
  itemB: string;
  status: CompatibilityStatus;
  note?: string;
}

export function parseActiveIngredientCsv(csvText: string): ParsedCompatibilityCsvRule[] {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const results: ParsedCompatibilityCsvRule[] = [];
  const startIdx = lines[0].toLowerCase().includes('др_1') || lines[0].toLowerCase().includes('itema') ? 1 : 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i]);
    if (cols.length < 3) continue;

    const itemA = (cols[0] || '').trim().slice(0, 160);
    const itemB = (cols[1] || '').trim().slice(0, 160);
    const statusRaw = (cols[2] || '').trim().toLowerCase();
    const note = (cols[3] || '').trim().slice(0, 400);

    if (!itemA || !itemB) continue;

    let status: CompatibilityStatus = 'compatible';
    if (statusRaw.includes('несуміс') || statusRaw === 'incompatible') {
      status = 'incompatible';
    } else if (statusRaw.includes('умовно') || statusRaw === 'conditional') {
      status = 'conditional';
    }

    results.push({
      itemA,
      itemB,
      status,
      note: note || undefined,
    });
  }

  return results;
}
