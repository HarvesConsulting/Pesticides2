
import { Herbicide, Fungicide, Insecticide } from '../types';
import { eggplantFungicides, eggplantInsecticides } from './cropDataPart2';

export const beetHerbicides: Herbicide[] = [
    {
        activeIngredient: 'дикват',
        activeIngredientEN: 'diquat',
        productName: 'Реглон Супер',
        applicationTime: 'до',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Неселективний контактний гербіцид. Використовується до посіву або до висадки розсади буряків.',
        spectrum: { sensitive: [], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Неселективний контактний гербіцид. Використовується до посіву або до висадки розсади буряків.',
    },
    {
        activeIngredient: 'гліфосат',
        activeIngredientEN: 'glyphosate',
        productName: 'Раундап',
        applicationTime: 'до',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Використовується до сходів культури, а також в якості десиканта.',
        spectrum: { sensitive: [], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Використовується до сходів культури, а також в якості десиканта.',
    },
    {
        activeIngredient: 's-метолахлор',
        activeIngredientEN: 's-metolachlor',
        productName: 'Дуал Голд',
        applicationTime: 'до',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Це досходовий гербіцид, який має низьку фітотоксичність, використовується на багатьох овочевих культурах і є хорошим партнером для бакових сумішей з іншими грунтовими гербіцидами. Знищує однорічні злакові та деякі однорічні дводольні бур\'яни.',
        spectrum: {
            sensitive: ['лисохвіст (види)', 'тонконіг звичайний', 'просо куряче', 'просо звичайне', 'пальчатка (види)', 'мишій (види)', 'вероніка (види)', 'галінсога (види)', 'рутка лікарська', 'зірочник середній', 'ромашка лікарська', 'кропива (види)'],
            moderatelySensitive: ['щириця біла', 'щириця гібридна', 'щириця блакитна', 'грицики звичайні', 'портулак городній', 'гумай', 'сорго дике', 'ромашка', 'лобода біла', 'паслін чорний', 'гірчак', 'дурман звичайний'],
            resistant: [],
        },
        applicationInfo: 'Рекомендована норма внесення після посіву, але до сходів буряку - 1-1,6 л/га. Використовуйте нижчі норми на грубозернистих ґрунтах і вищі норми на грунтах з дрібним механічним складом.',
    },
    {
        activeIngredient: 'пропізохлор',
        activeIngredientEN: 'propisochlor',
        productName: 'Старес',
        applicationTime: 'до',
        registrationUA: '+',
        registrationWorld: '-',
        description: 'Досходовий гербіцид тривалої дії для контролю злакових та деяких дводольних бур’янів. Пригнічує поділ їхніх клітин, блокує синтез білків та нуклеїнових кислот.',
        spectrum: {
            sensitive: ['бромус (види)', 'вівсюг звичайний', 'волошка синя', 'галінсога (види)', 'гумай', 'зірочник середній', 'кривоцвіт польовий', 'кучерявець Софії', 'лисохвіст мишачохвостикий', 'мак (види)', 'метлюг звичайний', 'мишій (види)', 'пажитниця (види)', 'пальчатка (види)', 'просо куряче', 'талабан польовий', 'тонконіг однорічний', 'фіалка польова', 'щириця (види)'],
            moderatelySensitive: ['гірчак', 'грицики', 'лобода біла', 'паслін чорний', 'підмаренник чіпкий', 'ромашка (види)'],
            resistant: ['амброзія полинолиста', 'гібіск трійчастий', 'гірчак берізковидний', 'гірчиця польова', 'дурман звичайний', 'жовтець повзучий', 'канатник Теофраста', 'кропива глуха (види)', 'лутига розлога', 'нетреба звичайна', 'редька дика'],
        },
        applicationInfo: 'Рекомендована норма внесення - 2-3 л/га. Вносять до сходів культури.',
    },
    {
        activeIngredient: 'метамітрон',
        activeIngredientEN: 'metamitron',
        productName: 'Голтікс Голд',
        applicationTime: 'після',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Селективний гербіцид для боротьби з однорічними дводольними та злаковими бур’янами. Лідер селективності до культури. Найвища ефективність проти лободи білої.',
        spectrum: {
            sensitive: ['вероніка (види)', 'галінсога дрібноквіткова', 'гірчак (види)', 'гірчиця польова', 'сухоребрик (види)', 'дескурайнія Софії', 'рутка аптечна', 'зірочник середній', 'капуста польова', 'кохия веничная', 'крестовник звичайний', 'лобода (види)', 'грицики', 'паслін чорний', 'жабрій (види)', 'підмаренник чіпкий', 'портулак городній', 'ромашка (види)', 'редька дика', 'пальчатка криваво-червона', 'трехреберник', 'щириця (види)', 'глуха кропива пурпурова', 'талабан польовий', 'фіалка польова', 'просо куряче'],
            moderatelySensitive: [],
            resistant: [],
        },
        applicationInfo: 'Досходове внесення - 6 л/га. По вегетації буряку - 1,5-2 л/га (трикратне внесення з інтервалом 7-10 днів).',
    },
    {
        activeIngredient: 'фенмедифам+десмедифам+ етофумезат',
        activeIngredientEN: 'phenmedipham + desmedipham + ethofumesate',
        productName: 'Бетанал Експерт',
        applicationTime: 'після',
        registrationUA: '+',
        registrationWorld: '-',
        description: 'Післясходовий гербіцид. Фенмедифам і десмедифам інгібують фотосинтез. Дія етофумезат проявляється в сильному уповільненні мітозу. Препарат заборонений в ЄС та США.',
        spectrum: {
            sensitive: ['амброзія полинолиста', 'гірчак березковидний', 'гірчак шорсткий', 'гірчиця польова', 'грицики звичайні', 'дурман звичайний', 'зірочник середній', 'кропива глуха', 'курячі очка польові', 'лобода біла', 'осот жовтий', 'паслін чорний', 'підмаренник чіпкий', 'портулак городній', 'редька дика', 'ромашка лікарська', 'талабан польовий', 'фіалка польова', 'щириця звичайна'],
            moderatelySensitive: [],
            resistant: [],
        },
        applicationInfo: 'Оптимальною схемою є триразова обробка по 1,0 л/га, коли бур’яни перебувають у стадії сім\'ядоль.',
    },
    {
        activeIngredient: 'клопіралід',
        activeIngredientEN: 'clopyralid',
        productName: 'Лонтрел Гранд',
        applicationTime: 'після',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Післясходовий системний гербіцид вибіркової дії з високою активністю до рослин сімейств складноцвітих, зонтичних, гречкових та бобових. Спеціалізований для боротьби з осотами.',
        spectrum: {
            sensitive: ['осот', 'бодяк', 'горчак', 'пупавки', 'волошка синя', 'ромашка непахуча', 'осот городній', 'гречишка', 'латук татарський'],
            moderatelySensitive: [],
            resistant: ['хрестоцвіті', 'амарантові та інші'],
        },
        applicationInfo: 'Рекомендована норма - 0,2 кг/га. Вносять від 2 листків буряку по вегетуючим бурянам.',
    },
    {
        activeIngredient: 'трисульфурон-метил',
        activeIngredientEN: 'trisulfuron-methyl',
        productName: 'Карібу',
        applicationTime: 'після',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Системний гербіцид для контролю широкого спектру бур\'янів. Ефективний контроль проблемних бур’янів: видів щириці, гірчаків, пасльону чорного, підмаренника чіпкого та бур’янів родини капустяні.',
        spectrum: {
            sensitive: ['щириця звичайна', 'талабан польовий', 'ромашка непахуча', 'ромашка лікарська', 'редька дика', 'підмаренник чіпкий', 'паслін чорний', 'падалиця ріпаку', 'галінсога дрібноквіткова', 'курячі очка польові', 'кропива глуха', 'грицики звичайні', 'гірчиця польова', 'гірчак почечуйний', 'вероніка персидська', 'незабудка польова', 'льонок звичайний', 'жабрій ладаний'],
            moderatelySensitive: ['волошка синя', 'петрушка собача', 'кропива жалка', 'переліска однорічна', 'фіалка польова', 'шпергель звичайний', 'роман польовий'],
            resistant: [],
        },
        applicationInfo: 'Рекомендована норма - 30 г/га (плюс прилипач Тренд 90 0,2 л/га). Можна використовувати тричі за сезон з інтервалом 7-10 днів. Оптимальна температура для обприскування – +15 до +25°С.',
    },
    {
        activeIngredient: 'грамініциди',
        activeIngredientEN: 'graminicides',
        productName: '',
        applicationTime: 'після',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Група гербіцидів для контролю злакових бур\'янів.',
        spectrum: { sensitive: [], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Застосовуються по вегетації культури для контролю злакових бур\'янів.',
    },
];

export const beetFungicides: Fungicide[] = [
    { activeIngredient: 'азоксистробін', activeIngredientEN: 'azoxystrobin', productName: 'Квадріс', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,2 мл/1л', rateField: '0,6 л/га' },
    { activeIngredient: 'тебуконазол', activeIngredientEN: 'tebuconazole', productName: 'Фолікур', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,5 л/га' },
    { activeIngredient: 'пропіконазол', activeIngredientEN: 'propiconazole', productName: 'Тілт', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,5 л/га' },
    { activeIngredient: 'флутриафол', activeIngredientEN: 'flutriafol', productName: 'Імпакт', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,25-0,5 л/га' },
    { activeIngredient: 'тебуконазол+трифлоксістробін', activeIngredientEN: 'tebuconazole + trifloxystrobin', productName: 'Натіво', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,4 кг/га' },
    { activeIngredient: 'пропіконазол+ципроконазол', activeIngredientEN: 'propiconazole + cyproconazole', productName: 'Альто Супер', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,5-0,75 л/га' },
    { activeIngredient: 'дифеноконазол', activeIngredientEN: 'difenoconazole', productName: 'Скор', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,1 мл/1л', rateField: '0,6 л/га' },
    { activeIngredient: 'пропіконазол+дифеноконазол', activeIngredientEN: 'propiconazole+difenoconazole', productName: 'Рекс Дуо', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,6 л/га' },
    { activeIngredient: 'боскалід+піраклостробін', activeIngredientEN: 'boscalid + pyraclostrobin', productName: 'Сігнум', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,5 г/1л', rateField: '1,5 кг/га' },
    { activeIngredient: 'сірка', activeIngredientEN: 'sulfur', productName: 'Тіовіт Джет', applicationType: 'foliar', category: 1, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,25 г/1л', rateField: '5 кг/га' },
    { activeIngredient: 'міді гідроксид', activeIngredientEN: 'copper hydroxide', productName: 'Косайд 2000', applicationType: 'foliar', category: 1, controls: { bacteriosis: true, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,6 г/1л', rateField: '2,5 кг/га' },
    { activeIngredient: 'пікоксистробін + ципроконазол', activeIngredientEN: 'picoxystrobin + cyproconazole', productName: 'Аканто Плюс', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,75 л/га' },
    { activeIngredient: 'флутріафол + карбендазим', activeIngredientEN: 'flutriafol + carbendazim', productName: 'Імпакт К', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,8 л/га' },
    { activeIngredient: 'піраклостробін + епоксиконазол', activeIngredientEN: 'pyraclostrobin + epoxiconazole', productName: 'Абакус', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '1,5 л/га' },
    { activeIngredient: 'ципроконазол', activeIngredientEN: 'cyproconazole', productName: 'Альто 400 SC', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,5 л/га' },
    { activeIngredient: 'беноміл', activeIngredientEN: 'benomyl', productName: 'Бенлат', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,6-0,8 кг/га' },
    { activeIngredient: 'карбендазим', activeIngredientEN: 'carbendazim', productName: 'Дерозал', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: true }, rateHome: null, rateField: '0,3-0,4 л/га' },
    { activeIngredient: 'флутріафол', activeIngredientEN: 'flutriafol', productName: 'Імпакт 25 SC', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,25 л/га' },
    { activeIngredient: 'фенпропіморф + епоксиконазол', activeIngredientEN: 'fenpropimorph + epoxiconazole', productName: 'Танго', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: null, rateField: '0,8-1,0 л/га' },
    { activeIngredient: 'тіофанат-метил', activeIngredientEN: 'thiophanate-methyl', productName: 'Топсін М', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: true }, rateHome: null, rateField: '0,8-1,0 кг/га' },
    { activeIngredient: 'алюмінію фосфіт+фосфориста кислота', activeIngredientEN: 'aluminum phosphide + phosphorous acid', productName: 'Фітал', applicationType: 'foliar', category: 1, controls: { bacteriosis: true, phytophthora: true, rots: true, rootRots: false }, rateHome: '4 мл/10л', rateField: '2 л/га' },
];

export const beetInsecticides: Insecticide[] = [
    { activeIngredient: 'тіаметоксам', activeIngredientEN: 'thiamethoxam', productName: 'Актара', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,2 мл/1л', rateField: '1 л/га' },
    { activeIngredient: 'імідаклоприд', activeIngredientEN: 'imidacloprid', productName: 'Конфідор', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,02 мл/1л', rateField: '0,2 л/га' },
    { activeIngredient: 'лямбда-цигалотрин', activeIngredientEN: 'lambda-cyhalothrin', productName: 'Карате Зеон', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: true, coleoptera: true }, rateHome: '0,05 мл/1л', rateField: '0,1 л/га' },
    { activeIngredient: 'ацетаміприд', activeIngredientEN: 'acetamiprid', productName: 'Моспілан', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,0125 г/1л', rateField: '0,2 кг/га' },
    { activeIngredient: 'флонікамід', activeIngredientEN: 'flonicamid', productName: 'Теппекі', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: false }, rateHome: '0,03 г/1л', rateField: '0,14 кг/га' },
    { activeIngredient: 'дельтаметрин', activeIngredientEN: 'deltamethrin', productName: 'Децис 100', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: true, thrips: true, whiteflies: false, mites: false, lepidoptera: true, coleoptera: true }, rateHome: '0,005 мл/1л', rateField: '0,2 л/га' },
    { activeIngredient: 'диметоат', activeIngredientEN: 'dimethoate', productName: 'Бі-58Н', applicationType: 'foliar', systemicType: 'системно-контактний', controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: false, coleoptera: true }, rateHome: '1 мл/1л', rateField: '1.0 л/га' },
    { activeIngredient: 'хлорантраніліпрол', activeIngredientEN: 'chlorantraniliprole', productName: 'Кораген', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: false, thrips: false, whiteflies: false, mites: false, lepidoptera: true, coleoptera: true }, rateHome: '0,04 мл/1л', rateField: '0,15 л/га' },
    { activeIngredient: 'піримікарб', activeIngredientEN: 'pirimicarb', productName: 'Пірімор', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: false, whiteflies: false, mites: false, lepidoptera: false, coleoptera: false }, rateHome: '0,5 г/1л', rateField: '0,3 кг/га' },
    { activeIngredient: 'циперметрин', activeIngredientEN: 'cypermethrin', productName: 'Арріво', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: true, thrips: false, whiteflies: false, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,5 мл/10л', rateField: '0,2 л/га' },
    { activeIngredient: 'біфентрин', activeIngredientEN: 'bifenthrin', productName: 'Балазо', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: true, coleoptera: true }, rateHome: '0,05 мл/1л', rateField: '0,3 л/га' },
    { 
        productName: 'Данадім Мікс', 
        activeIngredient: 'диметоат+гамма-цигалотрин', 
        activeIngredientEN: 'dimethoate + gamma-cyhalothrin', 
        applicationType: 'foliar', 
        systemicType: 'системно-контактний', 
        controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: true, coleoptera: true }, 
        rateHome: '4 мл/1л', 
        rateField: '1 л/га' 
    },
    { 
        productName: 'Коннект', 
        activeIngredient: 'імідаклоприд+бета-цифлутрин', 
        activeIngredientEN: 'imidacloprid + beta-cyfluthrin', 
        applicationType: 'foliar', 
        systemicType: 'системно-контактний', 
        controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: true, coleoptera: true }, 
        rateHome: '1 мл/10л', 
        rateField: '0,6 л/га' 
    },
    { activeIngredient: 'фіпроніл', activeIngredientEN: 'fipronil', productName: 'Регент', applicationType: 'soil', systemicType: 'грунтовий', controls: { aphids: false, thrips: false, whiteflies: false, mites: false, lepidoptera: true, coleoptera: true }, rateHome: null, rateField: '5 кг/га' },
];

export const celeryHerbicides: Herbicide[] = [
    {
        activeIngredient: 'трифлуралін',
        activeIngredientEN: 'trifluralin',
        productName: 'Трифлурекс',
        applicationTime: 'до',
        registrationUA: '-',
        registrationWorld: '+',
        description: 'Це досходовий гербіцид для довготривалого періоду захисту (до 2 місяців) культури від одно-та дводольних бур\'янів. Рекомендовано для внесення на мінеральних грунтах. Не використовуйте на ґрунтах із вмістом органічних речовин 9% або вище, а також на ґрунтах торф’яного типу.',
        spectrum: {
          sensitive: ['куряче просо', 'зірочник середній', 'глуха кропива пурпурова', 'глуха кропива стеблообгораюча', 'лобода біла', 'метлюг звичайний', 'види вероніки', 'види гірчаків', 'тонконіг однорічний', 'щириця запрокинута', 'мишій сизий', 'мишій зелений', 'лисохвіст мишохвостиковий', 'бромус житній', 'пальчатка криваво-червона', 'кропива жалка', 'жабрій звичайний', 'спориш звичайний', 'курячі очка польові'],
          moderatelySensitive: ['лутига розлога', 'мак самосійка', 'вівсюг звичайний', 'підмаренник чіпкий', 'молочай-сонцегляд', 'рутка лікарська'],
          resistant: ['паслін чорний', 'види ромашок', 'жовтозілля звичайне', 'грицики звичайні', 'галінсога дрібноквіткова', 'фіалка польова'],
        },
        applicationInfo: 'Рекомендована норма на легких грунтах з вмістом гумусу до 4% - 1-2 л/га, на важких грунтах з вмістом гумусу більше 4% - 2-3 л/га. Рекомендовано внести за 15 днів до висадки, але виробник допускає внесення безпосередньо перед висадкою. Також є рекомендація по внесенню препарату одразу пісял висадки розсади. Для визначення точної норми для конкретних умов звертайтесь до представників компанії виробника препарату. Препарат після внесення рекомендовано заробить культиватором.',
    },
    {
        activeIngredient: 'с-метолахлор',
        activeIngredientEN: 's-metolachlor',
        productName: 'Дуал Голд',
        applicationTime: 'до',
        registrationUA: '-',
        registrationWorld: '-',
        description: 'Це досходовий гербіцид, який має низьку фітотоксичність, використовується на багатьох овочевих культурах і є хорошим партнером для бакових сумішей з іншими грунтовими гербіцидами. Гербіцид забезпечує тривалий захист посівів від бур\'янів протягом усього вегетаційного періоду (від другої хвилі злакових бур\'янів). Знищує однорічні злакові та деякі однорічні дводольні бур\'яни (з дрібним насінням).',
        spectrum: {
          sensitive: ['лисохвіст (види)', 'тонконіг звичайний', 'просо куряче', 'просо звичайне', 'пальчатка (види)', 'мишій (види)', 'вероніка (види)', 'галінсога (види)',  'рутка лікарська',  'зірочник середній',  'ромашка лікарська', 'кропива (види)'],
          moderatelySensitive: ['щириця біла', 'щириця гібридна', 'щириця блакитна', 'грицики звичайні', 'портулак городній', 'гумай', 'сорго дике', 'ромашка', 'лобода біла', 'паслін чорний', 'гірчак', 'дурман звичайний'],
          resistant: [],
        },
        applicationInfo: 'Рекомендована норма внесення 1,2-1,5 л/га. Використовуйте нижчі норми на грубозернистих ґрунтах і вищі норми на грунтах з дрібним механічним складом. Препарат вносять до висадки розсади.',
    },
    {
        activeIngredient: 'пендиметалін',
        activeIngredientEN: 'pendimethalin',
        productName: 'Стомп',
        applicationTime: 'до/після',
        registrationUA: '-',
        registrationWorld: '+',
        description: 'Селективний гербіцид на основі динітроаніліну. Має найширший спектр контролю бур\'янів. Недоліком є промивання гербіциду опадами, особливо на мінеральних грунтах, що призводить до значної фітотоксичності на культуру.',
        spectrum: {
          sensitive: ['амброзія полинолиста', 'вероніка (види)', 'волошка синя', 'гірчак (види)', 'гірчиця польова', 'горобейник польовий', 'грицики звичайні', 'гусимець Таля', 'дурман звичайний', 'жабрій звичайний', 'зірочник середній', 'канатник Теофраста', 'кропива глуха пурпурова', 'кропива глуха стеблообгортна', 'кропива жалка', 'курячі очка польові', 'лисохвіст мишохвостиковий', 'лобода (види)', 'лутига (види)', 'мак-самосійка (мак дикий)', 'metлюг звичайний', 'мишій (види)', 'незабудка польова', 'пальчатка (види)', 'портулак городній', 'Празелень звичайна', 'Приворотень польовий', 'Просо куряче (плоскуха)', 'Редька дика', 'Роман польовий', 'ромашка (види)', 'рутка лікарська', 'спориш звичайний', 'сухоребрик (види)', 'тонконіг звичайний', 'тонконіг однорічний', 'ториця польова', 'фіалка польова', 'фіалка триколірна'],
          moderatelySensitive: ['жовтозілля звичайне', 'кучерявець Софії', 'паслін чорний', 'підмаренник чіпкий', 'суріпиця звичайна', 'талабан польовий'],
          resistant: [],
        },
        applicationInfo: 'Рекомендована норма від 2 до 6 л/га. В світі (США, Канада) рекомендовано вносити після висадки розсади (максимально 21 день після висадки). Перед внесенням обов\'язково потрібно пересвідчитися, що розсада прижилася. Практикується дробне внесення.',
    },
    {
        activeIngredient: 'флурохлоридон',
        activeIngredientEN: 'flurochloridone',
        productName: 'Рейсер',
        applicationTime: 'до/після',
        registrationUA: '-',
        registrationWorld: '-',
        description: 'Це досходовий гербіцид для боротьби з однорічними дводольними та злаковими бур’янами. На селері не зареєстрований, проте використовується в агрономічній практиці. Агрономи використовують препарат також після висадки розсади, або після сходів культури, проте це досить часто призводить до фітотоксичності.',
        spectrum: {
          sensitive: ['Мишій зелений', 'Амброзія полинолиста', 'Спориш звичайний', 'Кропива глуха пурпурова', 'Молочай лозяний', 'Галінсога дрібноквіткова', 'Портулак городній', 'Грицики звичайні', 'Жабрій звичайний', 'Нетреба звичайна', 'Очка курячі польові', 'Біфора промениста', 'Редька дика', 'Кропива глуха стеблеобгортаюча', 'Вероніка плющолиста', 'Зірочник середній', 'Тонконіг однорічний', 'Гірчиця польова', 'Лобода біла', 'Підмаренник чіпкий', 'Рутка лікарська', 'Вероніка персидська', 'Лутига блискуча', 'Мак самосійка', 'Молочай городній', 'Молочай серповидний', 'Нагідки польові', 'Незабудка польова', 'Пальчатка кров\'яна', 'Хамоміла обідрана', 'Хамоміла запашна', 'Лобода багатонасінна', 'Молочай соняшний', 'Переліска однорічна', 'Роговик польовий', 'Роговик скупчений'],
          moderatelySensitive: [],
          resistant: [],
        },
        applicationInfo: 'Рекомендована норма 2,5-3,8 л/га (морква). Немає специфічних рекомендацій по селері. Не рекомендується внесення препарату без консультацій з представниками компанії виробника препарату (Adama).',
    },
    {
        activeIngredient: 'аклоніфен',
        activeIngredientEN: 'aclonifen',
        productName: 'Челендж',
        applicationTime: 'до/після',
        registrationUA: '-',
        registrationWorld: '+',
        description: 'Челендж® належить до групи дифенілетерових гербіцидів, порушує синтез хлорофілу у рослинах бур’янів. Вологість грунту не впливає на ефективність препарату.',
        spectrum: {
          sensitive: ['грицики звичайні', 'лобода (види)', 'мак дикий', 'редька дика', 'зірочник середній', 'гірчиця дика', 'підмаренник чіпкий', 'ромашка (види)', 'гірчак (види)', 'падалиця ріпаку', 'талабан польовий', 'кучерявець Софії', 'жовтозілля звичайне', 'вероніка (види)', 'рутка лікарська', 'жовтушник (види)'],
          moderatelySensitive: ['щириця види', 'канатник Теофраста', 'просо куряче (види)', 'мишій (види)', 'гірчак березкоподібний', 'осот жовтий', 'ромашка лікарська'],
          resistant: ['вівсюг звичайний', 'амброзія полинолиста', 'neтреба звичайна', 'дурман', 'чорнощир нетреболистий', 'берізка польова', 'паслін чорний'],
        },
        applicationInfo: 'Челендж в Євросоюзі рекомендовано для внесення після висадки розсади в нормі 2,5 л/га (тиждень після висадки).',
    },
    {
        activeIngredient: 'просульфокарб',
        activeIngredientEN: 'prosulfocarb',
        productName: 'Акваті',
        applicationTime: 'після',
        registrationUA: '-',
        registrationWorld: '+',
        description: 'Застосовується як ранній післясходовий гербіцид. Поглинається через проросток, кореневу систему й листя. Викликає інгібування росту меристемних тканин, викривлення стебла й некроз молодого листя.',
        spectrum: {
          sensitive: ['вероніка (види)', 'зірочник середній', 'канареєчник канарський', 'лобода біла', 'метлюг звичайний', 'підмаренник чіпкий', 'рутка лікарська', 'приворотень польовий', 'кропива глуха пурпурова', 'лисохвіст', 'паслін чорний', 'тонконіг (види)'],
          moderatelySensitive: ['пажитниця багатоквіткова', 'ромашка лікарська', 'ромашка непахуча'],
          resistant: ['вівсюг звичайний', 'гірчиця польова', 'мак дикий', 'просо куряче', 'роман польовий', 'фіалка польова'],
        },
        applicationInfo: 'В Україні відсутні рекомендації по внесенню препарату на селері. Проте світовий досвід використання рекомендує внесення гербіциду після висадки розсади (другий тиждень) в нормі 5 л/га. Максимальна норма за сезон - 5 л/га.',
    },
    {
        activeIngredient: 'прометрин',
        activeIngredientEN: 'prometryn',
        productName: 'Гезагард',
        applicationTime: 'після',
        registrationUA: '-',
        registrationWorld: '+',
        description: 'Це селективний гербіцид з грунтовою та контактною дією. Знищення бур\'янів відбувається в момент їхнього проростання при довсходовом або протягом 4-7 днів при післявсходовому застосуванні.',
        spectrum: {
          sensitive: ['буркун лікарський', 'вероніка персидська', 'галінсога дрібноквіткова', 'геліотроп', 'герань розсічена', 'гірчак почечуйний', 'гірчиця (види)', 'грицики звичайні', 'дворядник', 'зірочник середній', 'королиця посівна', 'кропива жалка', 'курячі очки', 'лобода (вида)', 'нетреба звичайна', 'осот городній', 'паслін чорний', 'портулак', 'роман польовий', 'ромашка (види)', 'череда', 'щириця (види)', 'канареєчник канарський', 'пальчатка криваво-червона', 'просо (види)', 'тонконіг (види)'],
          moderatelySensitive: [],
          resistant: [],
        },
        applicationInfo: 'Існує багато схем застосування препарату на селері: 1) Внесення до висадки розсади 1л/га + після висадки (2-3 тиждень вегетації) 1,6 л/га; 2) Внесення після висадки розсади (2-6 тиждень після висадки) в нормі 1,6-3,2 л/га (піщані грунти), 2-3,2 л/га на середніх грунтах, 3,2-4 л/га на важких грунтах. Ефективне дробне внесення препарату по вегетації.',
    },
    {
        activeIngredient: 'грамініциди',
        activeIngredientEN: 'graminicides',
        productName: '',
        applicationTime: 'після',
        registrationUA: '+',
        registrationWorld: '+',
        description: 'Група гербіцидів для контролю злакових бур\'янів.',
        spectrum: { sensitive: [], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Застосовуються по вегетації культури для контролю злакових бур\'янів.',
    },
];

export const celeryFungicides: Fungicide[] = [
    { activeIngredient: 'азоксистробін', activeIngredientEN: 'azoxystrobin', productName: 'Квадріс', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: true, rots: true, rootRots: false }, rateHome: '0,2 мл/1л', rateField: '0,6 л/га' },
    { activeIngredient: 'дифеноконазол', activeIngredientEN: 'difenoconazole', productName: 'Скор', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,1 мл/1л', rateField: '0,6 л/га' },
    { activeIngredient: 'боскалід+піраклостробін', activeIngredientEN: 'boscalid + pyraclostrobin', productName: 'Сігнум', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,5 г/1л', rateField: '1,5 кг/га' },
    { activeIngredient: 'флуопірам+тебуконазол', activeIngredientEN: 'fluopyram + tebuconazole', productName: 'Луна Експірієнс', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,25 мл/1л', rateField: '0,75 л/га' },
    { activeIngredient: 'ципродиніл+флудіоксоніл', activeIngredientEN: 'cyprodinil + fludioxonil', productName: 'Світч', applicationType: 'foliar', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: false }, rateHome: '0,1 г/1л', rateField: '1 кг/га' },
    { activeIngredient: 'хлорокис міді', activeIngredientEN: 'copper oxychloride', productName: 'Медян Екстра', applicationType: 'foliar', category: 1, controls: { bacteriosis: true, phytophthora: true, rots: true, rootRots: false }, rateHome: '0,7 мл/1л', rateField: '2 л/га' },
    { activeIngredient: 'алюмінію фосфіт+фосфориста кислота', activeIngredientEN: 'aluminum phosphide + phosphorous acid', productName: 'Фітал', applicationType: 'foliar', category: 1, controls: { bacteriosis: true, phytophthora: true, rots: true, rootRots: false }, rateHome: '4 мл/10л', rateField: '2 л/га' },
];

export const celeryInsecticides: Insecticide[] = [
    { activeIngredient: 'імідаклоприд', activeIngredientEN: 'imidacloprid', productName: 'Конфідор', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,2 мл/10л', rateField: '0,2 л/га' },
    { activeIngredient: 'флупірадифурон', activeIngredientEN: 'flupyradifurone', productName: 'Сіванто Прайм', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: false }, rateHome: null, rateField: '1 л/га', preCare: true },
    { activeIngredient: 'спиромезифен+абамектин', activeIngredientEN: 'spiromesifen + abamectin', productName: 'Оберон Рапід', applicationType: 'foliar', systemicType: 'системно-контактний', controls: { aphids: true, thrips: false, whiteflies: true, mites: true, lepidoptera: true, coleoptera: false }, rateHome: null, rateField: '1 л/га', preCare: true },
    { activeIngredient: 'флонікамід', activeIngredientEN: 'flonicamid', productName: 'Теппекі', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: false }, rateHome: '0,3 г/10л', rateField: '0,14 кг/га', preCare: true },
    { activeIngredient: 'сульфоксафлор', activeIngredientEN: 'sulfoxaflor', productName: 'Трансформ', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: false, whiteflies: true, mites: false, lepidoptera: false, coleoptera: false }, rateHome: '0,2 г/10л', rateField: '0,06 кг/га', preCare: true },
    { activeIngredient: 'тіаметоксам', activeIngredientEN: 'thiamethoxam', productName: 'Актара', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,2 мл/1л', rateField: '1 л/га' },
    { activeIngredient: 'лямбда-цигалотрин', activeIngredientEN: 'lambda-cyhalothrin', productName: 'Карате Зеон', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: true, coleoptera: true }, rateHome: '0,05 мл/1л', rateField: '0,1 л/га' },
    { activeIngredient: 'ацетаміприд', activeIngredientEN: 'acetamiprid', productName: 'Моспілан', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,0125 г/1л', rateField: '0,2 кг/га', preCare: true },
    { activeIngredient: 'спіротетрамат', activeIngredientEN: 'spirotetramat', productName: 'Мовенто', applicationType: 'foliar', systemicType: 'системний', controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: false, coleoptera: false }, rateHome: null, rateField: '1 л/га', preCare: true },
    { activeIngredient: 'диметоат', activeIngredientEN: 'dimethoate', productName: 'Бі-58Н', applicationType: 'foliar', systemicType: 'системно-контактний', controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: false, coleoptera: true }, rateHome: '1 мл/1л', rateField: '1.0 л/га' },
    { activeIngredient: 'циперметрин', activeIngredientEN: 'cypermethrin', productName: 'Арріво', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: true, thrips: false, whiteflies: false, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '0,5 мл/10л', rateField: '0,2 л/га' },
    { activeIngredient: 'біфентрин', activeIngredientEN: 'bifenthrin', productName: 'Балазо', applicationType: 'foliar', systemicType: 'контактний', controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: true, coleoptera: true }, rateHome: '0,05 мл/1л', rateField: '0,3 л/га' },
    { 
        productName: 'Данадім Мікс', 
        activeIngredient: 'диметоат+гамма-цигалотрин', 
        activeIngredientEN: 'dimethoate + gamma-cyhalothrin', 
        applicationType: 'foliar', 
        systemicType: 'системно-контактний', 
        controls: { aphids: true, thrips: true, whiteflies: true, mites: true, lepidoptera: true, coleoptera: true }, 
        rateHome: '4 мл/1л', 
        rateField: '1 л/га' 
    },
    { 
        productName: 'Коннект', 
        activeIngredient: 'імідаклоприд+бета-цифлутрин', 
        activeIngredientEN: 'imidacloprid + beta-cyfluthrin', 
        applicationType: 'foliar', 
        systemicType: 'системно-контактний', 
        controls: { aphids: true, thrips: true, whiteflies: true, mites: false, lepidoptera: true, coleoptera: true }, 
        rateHome: '1 мл/10л', 
        rateField: '0,6 л/га' 
    },
    { 
        productName: 'Регент',
        activeIngredient: 'фіпроніл', 
        activeIngredientEN: 'fipronil', 
        applicationType: 'soil', 
        systemicType: 'грунтовий', 
        controls: { aphids: false, thrips: false, whiteflies: false, mites: false, lepidoptera: true, coleoptera: true }, 
        rateHome: null, 
        rateField: '5 кг/га'
    }
];

export const leekHerbicides: Herbicide[] = [];
export const leekFungicides: Fungicide[] = [];
export const leekInsecticides: Insecticide[] = [];

export const daikonHerbicides: Herbicide[] = [];
export const daikonFungicides: Fungicide[] = [];
export const daikonInsecticides: Insecticide[] = [];

export const garlicHerbicides: Herbicide[] = [];
export const garlicFungicides: Fungicide[] = [];
export const garlicInsecticides: Insecticide[] = [];

export const watermelonHerbicides: Herbicide[] = [];
export const watermelonFungicides: Fungicide[] = [];
export const watermelonInsecticides: Insecticide[] = [];

export const melonHerbicides: Herbicide[] = [];
export const melonFungicides: Fungicide[] = [];
export const melonInsecticides: Insecticide[] = [];

export const potatoHerbicides: Herbicide[] = [
    {
        activeIngredient: 'прометрин',
        activeIngredientEN: 'prometryn',
        productName: 'Прометрекс',
        applicationTime: 'до',
        registrationUA: '+',
        description: 'Селективний гербіцид для контролю однорічних дводольних та деяких злакових бур’янів. Вноситься до сходів картоплі.',
        spectrum: { sensitive: ['лобода', 'щириця', 'гірчиця польова', 'грицики'], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Норма внесення: 3.0 л/га. Обприскування ґрунту до появи сходів культури.',
    },
    {
        activeIngredient: 'флурохлоридон',
        activeIngredientEN: 'flurochloridone',
        productName: 'Рейсер',
        applicationTime: 'до',
        registrationUA: '+',
        description: 'Грунтовий гербіцид для боротьби з широким спектром однорічних бур’янів. Створює тривалий захисний екран.',
        spectrum: { sensitive: ['амброзія', 'мишій', 'підмаренник чіпкий'], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Норма внесення: 2.0-3.0 л/га. Обприскування ґрунту до появи сходів культури.',
    },
    {
        activeIngredient: 'метрибузин',
        activeIngredientEN: 'metribuzin',
        productName: 'Містраль',
        applicationTime: 'до/після',
        registrationUA: '+',
        description: 'Високоселективний гербіцид для контролю дводольних та злакових бур’янів. Має як грунтову, так і листкову дію.',
        spectrum: { sensitive: ['лобода', 'щириця', 'дикий овес', 'портулак'], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Норма внесення: 0.5-1.1 кг/га. Залежить від типу ґрунту та часу внесення (до сходів або по вегетації до висоти картоплі 10 см).',
    },
    {
        activeIngredient: 'римсульфурон',
        activeIngredientEN: 'rimsulfuron',
        productName: 'Тітус',
        applicationTime: 'після',
        registrationUA: '+',
        description: 'Післясходовий гербіцид для контролю злакових та дводольних бур’янів. Вирізняється низькою нормою витрати.',
        spectrum: { sensitive: ['пирій повзучий', 'мишій', 'гумай', 'щириця'], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Норма внесення: 0.05 кг/га + ПАР. Застосовується по бур’янах у фазі активного росту.',
    },
    {
        activeIngredient: 'пропахізафоп',
        activeIngredientEN: 'propaquizafop',
        productName: 'Агіл',
        applicationTime: 'після',
        registrationUA: '+',
        description: 'Швидкодіючий грамініцид для контролю всіх видів злакових бур’янів.',
        spectrum: { sensitive: ['пирій', 'мишій', 'просо', 'вівсюг'], moderatelySensitive: [], resistant: [] },
        applicationInfo: 'Норма внесення: 1.0 л/га. Застосовується незалежно від фази розвитку культури.',
    },
];

export const potatoFungicides: Fungicide[] = [
    { activeIngredient: 'пропамокарб гідрохлорид+фосетил алюмінію', activeIngredientEN: 'propamocarb hydrochloride + fosetyl-aluminium', productName: 'Превікур Енерджі', applicationType: 'soil', category: 2, controls: { bacteriosis: true, phytophthora: true, rots: true, rootRots: false }, rateHome: '30 мл/10л', rateField: '3 л/га' },
    { activeIngredient: 'тіаметоксам+флудіоксоніл+дифеноконазол', activeIngredientEN: 'thiamethoxam+fludioxonil+difenoconazole', productName: 'Селест Топ', applicationType: 'soil', category: 2, controls: { bacteriosis: false, phytophthora: false, rots: true, rootRots: true }, rateHome: '20 мл/30кг бульб', rateField: '0.6 л/т' },
    ...eggplantFungicides,
];

export const potatoInsecticides: Insecticide[] = [
    { activeIngredient: 'фіпроніл', activeIngredientEN: 'fipronil', productName: 'Регент', applicationType: 'soil', systemicType: 'грунтовий', controls: { aphids: false, thrips: false, whiteflies: false, mites: false, lepidoptera: true, coleoptera: true }, rateHome: '50 г/сотку', rateField: '5 кг/га' },
    { activeIngredient: 'тіаметоксам', activeIngredientEN: 'thiamethoxam', productName: 'Актара', applicationType: 'soil', systemicType: 'системний', controls: { aphids: true, thrips: false, whiteflies: false, mites: false, lepidoptera: false, coleoptera: true }, rateHome: '6 г/30кг бульб', rateField: '0.3 кг/т' },
    ...eggplantInsecticides,
];

export const lettuceHerbicides: Herbicide[] = [];
export const lettuceFungicides: Fungicide[] = [];
export const lettuceInsecticides: Insecticide[] = [];
