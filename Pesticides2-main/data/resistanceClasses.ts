export type ResistanceRisk = 'high' | 'medium' | 'low';

export interface ResistanceClassMeta {
  code: string;
  groupNameUK: string;
  groupNameEN: string;
  noteUK?: string;
  risk: ResistanceRisk;
  isMultiSite?: boolean;
  maxPerSeason?: number;
  strictAlternation?: boolean;
}

// FRAC Classification (Fungicides)
export const FRAC_CLASSES: Record<string, ResistanceClassMeta> = {
  '1': {
    code: '1',
    groupNameUK: 'MBC-фунгіциди (бензімідазоли)',
    groupNameEN: 'MBC fungicides (Benzimidazoles)',
    risk: 'high',
    maxPerSeason: 2,
    strictAlternation: true,
  },
  '2': {
    code: '2',
    groupNameUK: 'Дикарбоксиміди',
    groupNameEN: 'Dicarboximides',
    risk: 'medium',
    strictAlternation: true,
  },
  '3': {
    code: '3',
    groupNameUK: 'DMI-фунгіциди (триазоли)',
    groupNameEN: 'DMI fungicides (Triazoles)',
    risk: 'medium',
    strictAlternation: true,
  },
  '4': {
    code: '4',
    groupNameUK: 'PA-фунгіциди (феніламіди)',
    groupNameEN: 'PA fungicides (Phenylamides)',
    noteUK: 'Максимум 1 раз за сезон (високий ризик резистентності)',
    risk: 'high',
    maxPerSeason: 1,
    strictAlternation: true,
  },
  '5': {
    code: '5',
    groupNameUK: 'Аміни (морфоліни)',
    groupNameEN: 'Amines (Morpholines)',
    risk: 'medium',
    strictAlternation: true,
  },
  '7': {
    code: '7',
    groupNameUK: 'SDHI-фунгіциди',
    groupNameEN: 'SDHI fungicides',
    noteUK: 'Суворе чергування соло, не більше 2 підряд у сумішах',
    risk: 'high',
    strictAlternation: true,
  },
  '9': {
    code: '9',
    groupNameUK: 'AP-фунгіциди (анілінопіримідини)',
    groupNameEN: 'AP fungicides (Anilinopyrimidines)',
    risk: 'medium',
    strictAlternation: true,
  },
  '11': {
    code: '11',
    groupNameUK: 'QoI-фунгіциди (стробілурини)',
    groupNameEN: 'QoI fungicides (Strobilurins)',
    noteUK: 'Перехресна резистентність у межах групи 11',
    risk: 'high',
    strictAlternation: true,
  },
  '12': {
    code: '12',
    groupNameUK: 'PP-фунгіциди (фенілпіроли)',
    groupNameEN: 'PP fungicides (Phenylpyrroles)',
    risk: 'medium',
    strictAlternation: true,
  },
  '17': {
    code: '17',
    groupNameUK: 'Гідроксианіліди',
    groupNameEN: 'Hydroxyanilides',
    risk: 'medium',
    strictAlternation: true,
  },
  '21': {
    code: '21',
    groupNameUK: 'QiI-фунгіциди',
    groupNameEN: 'QiI fungicides',
    risk: 'medium',
    strictAlternation: true,
  },
  '24': {
    code: '24',
    groupNameUK: 'Антибіотики (казугаміцин)',
    groupNameEN: 'Hexopyranosyl antibiotics (Kasugamycin)',
    risk: 'medium',
    strictAlternation: true,
  },
  '27': {
    code: '27',
    groupNameUK: 'Ціаноацетамідоксими',
    groupNameEN: 'Cyanoacetamide-oximes',
    risk: 'medium',
    strictAlternation: true,
  },
  '28': {
    code: '28',
    groupNameUK: 'Карбамати (проти ооміцетів)',
    groupNameEN: 'Carbamates',
    risk: 'low',
    strictAlternation: false,
  },
  '29': {
    code: '29',
    groupNameUK: 'Динітроаніліни',
    groupNameEN: 'Dinitroanilines',
    risk: 'low',
    strictAlternation: false,
  },
  '40': {
    code: '40',
    groupNameUK: 'CAA-фунгіциди (карбоксаміди кислот)',
    groupNameEN: 'CAA fungicides',
    noteUK: 'Висока обережність через поширену резистентність',
    risk: 'high',
    strictAlternation: true,
  },
  '43': {
    code: '43',
    groupNameUK: 'Бензаміди (піридилметилбензаміди)',
    groupNameEN: 'Benzamides (Fluopicolide)',
    risk: 'medium',
    strictAlternation: true,
  },
  '45': {
    code: '45',
    groupNameUK: 'QoSI-фунгіциди',
    groupNameEN: 'QoSI fungicides',
    risk: 'medium',
    strictAlternation: true,
  },
  '49': {
    code: '49',
    groupNameUK: 'OSBPI-фунгіциди',
    groupNameEN: 'OSBPI fungicides',
    risk: 'high',
    strictAlternation: true,
  },
  'U06': {
    code: 'U06',
    groupNameUK: 'Амідоксими (цифлуфенамід)',
    groupNameEN: 'Amidoximes (Cyflufenamid)',
    risk: 'medium',
    strictAlternation: true,
  },
  'M01': {
    code: 'M01',
    groupNameUK: 'Неорганічні багатосайтові (мідь)',
    groupNameEN: 'Inorganic multi-site (Copper)',
    risk: 'low',
    isMultiSite: true,
  },
  'M02': {
    code: 'M02',
    groupNameUK: 'Неорганічні багатосайтові (сірка)',
    groupNameEN: 'Inorganic multi-site (Sulfur)',
    risk: 'low',
    isMultiSite: true,
  },
  'M03': {
    code: 'M03',
    groupNameUK: 'Дитіокарбамати, багатосайтові',
    groupNameEN: 'Dithiocarbamates (multi-site)',
    risk: 'low',
    isMultiSite: true,
  },
  'M04': {
    code: 'M04',
    groupNameUK: 'Фталіміди, багатосайтові',
    groupNameEN: 'Phthalimides (multi-site)',
    risk: 'low',
    isMultiSite: true,
  },
  'M05': {
    code: 'M05',
    groupNameUK: 'Хлоронітрили, багатосайтові',
    groupNameEN: 'Chloronitriles (multi-site)',
    risk: 'low',
    isMultiSite: true,
  },
  'P07': {
    code: 'P07',
    groupNameUK: 'Індуктори захисту рослин (фосфонати)',
    groupNameEN: 'Host plant defense inducers (Phosphonates)',
    risk: 'low',
    isMultiSite: true,
  },
  'BM02': {
    code: 'BM02',
    groupNameUK: 'Біологічні з множинним механізмом дії',
    groupNameEN: 'Biologicals with multiple modes of action',
    risk: 'low',
    isMultiSite: true,
  },
};

// IRAC Classification (Insecticides)
export const IRAC_CLASSES: Record<string, ResistanceClassMeta> = {
  '1B': {
    code: '1B',
    groupNameUK: 'Органофосфати',
    groupNameEN: 'Organophosphates',
    risk: 'medium',
    strictAlternation: true,
  },
  '2B': {
    code: '2B',
    groupNameUK: 'Фенілпіразоли',
    groupNameEN: 'Phenylpyrazoles (Fiproles)',
    risk: 'medium',
    strictAlternation: true,
  },
  '3A': {
    code: '3A',
    groupNameUK: 'Піретроїди',
    groupNameEN: 'Pyrethroids',
    risk: 'high',
    strictAlternation: true,
  },
  '4A': {
    code: '4A',
    groupNameUK: 'Неонікотиноїди',
    groupNameEN: 'Neonicotinoids',
    risk: 'high',
    strictAlternation: true,
  },
  '4C': {
    code: '4C',
    groupNameUK: 'Сульфоксиміни',
    groupNameEN: 'Sulfoximines',
    risk: 'medium',
    strictAlternation: true,
  },
  '5': {
    code: '5',
    groupNameUK: 'Спіносини',
    groupNameEN: 'Spinosyns',
    risk: 'medium',
    strictAlternation: true,
  },
  '6': {
    code: '6',
    groupNameUK: 'Авермектини',
    groupNameEN: 'Avermectins',
    risk: 'medium',
    strictAlternation: true,
  },
  '7C': {
    code: '7C',
    groupNameUK: 'Імітатор ювенільного гормону',
    groupNameEN: 'Juvenile hormone mimics',
    risk: 'medium',
    strictAlternation: true,
  },
  '9B': {
    code: '9B',
    groupNameUK: 'Селективний блокатор живлення попелиць',
    groupNameEN: 'Pyridine azomethine derivatives',
    risk: 'medium',
    strictAlternation: true,
  },
  '9C': {
    code: '9C',
    groupNameUK: 'Селективний блокатор живлення попелиць',
    groupNameEN: 'Flonicamid (selective feeding blocker)',
    risk: 'medium',
    strictAlternation: true,
  },
  '10A': {
    code: '10A',
    groupNameUK: 'Акарициди (інгібітори росту кліщів)',
    groupNameEN: 'Mite growth inhibitors (Hexythiazox)',
    risk: 'medium',
    strictAlternation: true,
  },
  '15': {
    code: '15',
    groupNameUK: 'Бензоїлсечовини',
    groupNameEN: 'Benzoylureas',
    risk: 'medium',
    strictAlternation: true,
  },
  '16': {
    code: '16',
    groupNameUK: 'Інгібітор синтезу хітину, тип 1',
    groupNameEN: 'Inhibitors of chitin biosynthesis, type 1',
    risk: 'medium',
    strictAlternation: true,
  },
  '21A': {
    code: '21A',
    groupNameUK: 'METI-акарициди',
    groupNameEN: 'METI acaricides',
    risk: 'high',
    strictAlternation: true,
  },
  '22A': {
    code: '22A',
    groupNameUK: 'Оксадіазини',
    groupNameEN: 'Oxadiazines',
    risk: 'medium',
    strictAlternation: true,
  },
  '23': {
    code: '23',
    groupNameUK: 'Інгібітор ацетил-КоА-карбоксилази / бутеноліди',
    groupNameEN: 'Tetronic/Tetramic acid derivatives & Butenolides',
    risk: 'medium',
    strictAlternation: true,
  },
  '28': {
    code: '28',
    groupNameUK: 'Діаміди',
    groupNameEN: 'Diamides',
    risk: 'high',
    strictAlternation: true,
  },
};

// Active ingredient (normalized Ukrainian lowercase) -> FRAC code
export const FUNGICIDE_AI_TO_FRAC: Record<string, string> = {
  // FRAC 1 - MBC
  'беноміл': '1',
  'карбендазим': '1',
  'тіофанат-метил': '1',
  'тиофанат-метил': '1',
  'тиофанат метил': '1',

  // FRAC 2 - Dicarboximides
  'іпродіон': '2',

  // FRAC 3 - DMI
  'дифеноконазол': '3',
  'пенконазол': '3',
  'пропіконазол': '3',
  'тебуконазол': '3',
  'ципроконазол': '3',
  'епоксиконазол': '3',
  'протіконазол': '3',
  'протіоконазол': '3',
  'флутріафол': '3',
  'флутриафол': '3',
  'мефентрифлуконазол': '3',

  // FRAC 4 - PA (Phenylamides)
  'металаксил': '4',
  'металаксил-м': '4',
  'мефеноксам': '4',

  // FRAC 5 - Amines
  'фенпропіморф': '5',

  // FRAC 7 - SDHI
  'боскалід': '7',
  'флуопірам': '7',
  'пентіопірад': '7',
  'флуксапіроксад': '7',
  'адепідин': '7',
  'підифлуметофен': '7',

  // FRAC 9 - AP
  'ципродиніл': '9',
  'піриметаніл': '9',

  // FRAC 11 - QoI
  'азоксистробін': '11',
  'піраклостробін': '11',
  'трифлоксистробін': '11',
  'трифлоксістробін': '11',
  'фамоксадон': '11',
  'пікоксистробін': '11',

  // FRAC 12 - PP
  'флудіоксоніл': '12',
  'флудиоксонил': '12',

  // FRAC 17 - Hydroxyanilides
  'фенгексамід': '17',

  // FRAC 21 - QiI
  'ціазофамід': '21',

  // FRAC 24 - Kasugamycin (Streptomyces kasugaensis)
  'streptomyces kasugaensis': '24',
  'продукт ферментації гриба streptomyces kasugaensis': '24',
  'казугаміцин': '24',

  // FRAC 27 - Cyanoacetamide-oximes
  'цимоксаніл': '27',

  // FRAC 28 - Carbamates
  'пропамокарб': '28',
  'пропамокарб гідрохлорид': '28',

  // FRAC 29 - Dinitroanilines
  'флуазинам': '29',

  // FRAC 40 - CAA
  'диметоморф': '40',
  'мандіпропамід': '40',
  'мандипропамід': '40',
  'іпровалікарб': '40',

  // FRAC 43 - Benzamides
  'флуопіколід': '43',

  // FRAC 45 - QoSI
  'аметоктрадин': '45',

  // FRAC 49 - OSBPI
  'оксатіопіпролін': '49',

  // FRAC U06
  'цифлуфенамід': 'U06',

  // FRAC M01 - Copper
  'міді гідроксид': 'M01',
  'гідроокис міді': 'M01',
  'міді хлорокис': 'M01',
  'хлорокис міді': 'M01',
  'оксихлорид міді': 'M01',
  'міді оксид': 'M01',
  'оксид міді': 'M01',
  'міді сульфат': 'M01',
  'фосфат міді': 'M01',

  // FRAC M02 - Sulfur
  'сірка': 'M02',

  // FRAC M03 - Dithiocarbamates
  'манкоцеб': 'M03',
  'пропінеб': 'M03',
  'метирам': 'M03',

  // FRAC M04 - Phthalimides
  'фолпет': 'M04',

  // FRAC M05 - Chloronitriles
  'хлороталоніл': 'M05',

  // FRAC P07 - Phosphonates
  'фосетил алюмінію': 'P07',
  'фосфориста кислота': 'P07',
  'алюмінію фосфіт': 'P07',
  'фосфіт алюмінію': 'P07',

  // FRAC BM02 - Biological
  'bacillus amyloliquefaciens': 'BM02',
  'trichoderma viride': 'BM02',
};

// Active ingredient (normalized Ukrainian lowercase) -> IRAC code
export const INSECTICIDE_AI_TO_IRAC: Record<string, string> = {
  // IRAC 1B - Organophosphates
  'диметоат': '1B',
  'піриміфос-метил': '1B',
  'хлорпірифос': '1B',

  // IRAC 2B - Phenylpyrazoles
  'фіпроніл': '2B',

  // IRAC 3A - Pyrethroids
  'біфентрин': '3A',
  'дельтаметрин': '3A',
  'лямбда-цигалотрин': '3A',
  'гамма-цигалотрин': '3A',
  'бета-цифлутрин': '3A',
  'циперметрин': '3A',
  'тефлутрин': '3A',
  'tefluthrin': '3A',

  // IRAC 4A - Neonicotinoids
  'ацетаміприд': '4A',
  'імідаклоприд': '4A',
  'тіаметоксам': '4A',
  'тіаклоприд': '4A',

  // IRAC 4C - Sulfoximines
  'сульфоксафлор': '4C',

  // IRAC 5 - Spinosyns
  'спінеторам': '5',
  'спинеторам': '5',

  // IRAC 6 - Avermectins
  'абамектин': '6',
  'емамектину бензоат': '6',

  // IRAC 7C - JH mimics
  'пірипроксифен': '7C',

  // IRAC 9B - Selective homopteran feeding blockers
  'піметрозин': '9B',
  'піримікарб': '9B',

  // IRAC 9C - Flonicamid (per user specification)
  'флонікамід': '9C',

  // IRAC 10A - Hexythiazox
  'гекситіазокс': '10A',

  // IRAC 15 - Benzoylureas
  'люфенурон': '15',
  'тефлубензурон': '15',
  'teflubenzuron': '15',
  'новалурон': '15',

  // IRAC 16 - Buprofezin
  'бупрофезин': '16',

  // IRAC 21A - METI acaricides
  'піридабен': '21A',
  'фенпіроксимат': '21A',

  // IRAC 22A - Oxadiazines
  'індоксакарб': '22A',

  // IRAC 23 - ACCase inhibitors + Flupyradifurone (per user specification)
  'спіротетрамат': '23',
  'спіромезифен': '23',
  'спиромезифен': '23',
  'флупірадифурон': '23',

  // IRAC 28 - Diamides
  'флубендіамід': '28',
  'хлорантраніліпрол': '28',
  'циантраніліпрол': '28',
  'ціантраніліпрол': '28',
  'тетраніліпрол': '28',
};
