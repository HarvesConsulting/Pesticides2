import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import { EmailIcon } from './icons/EmailIcon';
import { InstagramIcon } from './icons/InstagramIcon';

interface AboutProgramPageProps {
  onOpenBuilder: () => void;
  onOpenSchedules: () => void;
  onOpenAnalytics: () => void;
  onOpenTemplates: () => void;
  onOpenStockDb: () => void;
  onOpenCompatibilityDb: () => void;
  onOpenStateRegistryDb: () => void;
  onOpenEuRegistryDb: () => void;
  onOpenFarmManager: () => void;
}

interface FeatureModule {
  index: string;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}

interface GuideStep {
  step: string;
  title: string;
  description: string;
}

const AboutProgramPage: React.FC<AboutProgramPageProps> = ({
  onOpenBuilder,
  onOpenSchedules,
  onOpenAnalytics,
  onOpenTemplates,
  onOpenStockDb,
  onOpenCompatibilityDb,
  onOpenStateRegistryDb,
  onOpenEuRegistryDb,
  onOpenFarmManager,
}) => {
  const { language } = useTranslation();
  const isUk = language === 'uk';

  const features: FeatureModule[] = isUk
    ? [
        {
          index: '01',
          title: 'Конструктор систем захисту',
          description:
            'Формування повних інтегрованих схем захисту для овочевих і польових культур із розрахунком норм витрати на площу (га або сотки), клонуванням для порівняння варіантів, підбором аналогів і контролем ротації класів FRAC/IRAC.',
          actionLabel: 'Відкрити Конструктор',
          onAction: onOpenBuilder,
        },
        {
          index: '02',
          title: 'Довідник ЗЗР і таблиця чутливості бур’янів',
          description:
            'Окремі розділи по бур’янах, хворобах і шкідниках із фільтрами за цільовими об’єктами й механізмами дії, а також інтерактивна кольорова матриця чутливості всіх унікальних бур’янів культури до гербіцидів.',
          actionLabel: 'Перейти до довідників',
          onAction: onOpenBuilder,
        },
        {
          index: '03',
          title: 'Оперативні графіки обробок',
          description:
            'Переведення планової системи в тижневий робочий календар обробок: планування дат внесення, контроль фактичного виконання, оперативне коригування інтервалів і формування завдань по полях.',
          actionLabel: 'Відкрити Графіки',
          onAction: onOpenSchedules,
        },
        {
          index: '04',
          title: 'Зведена аналітика, склад і бюджет',
          description:
            'Агрегована потреба в препаратах та оцінка вартості захисту по всіх збережених полях господарства з урахуванням вільних складських залишків, дефіциту та заявок на закупівлю.',
          actionLabel: 'Переглянути Аналітику',
          onAction: onOpenAnalytics,
        },
        {
          index: '05',
          title: 'Бази даних і реєстри України та ЄС',
          description:
            'Перевірка сумісності бакових сумішей, редагування каталогу препаратів, пошук і перевірка реєстрації за Державним реєстром пестицидів України та базою діючих речовин Євросоюзу (DG SANTE / data.europa.eu).',
          actionLabel: 'Держреєстр України',
          onAction: onOpenStateRegistryDb,
        },
        {
          index: '06',
          title: 'Профілі господарств і шаблони',
          description:
            'Ізольоване ведення розрахунків, складу, цін і графіків окремо для кожного господарства, збереження власних багаторазових шаблонів систем захисту та синхронізація через Google-акаунт.',
          actionLabel: 'Керувати господарствами',
          onAction: onOpenFarmManager,
        },
      ]
    : [
        {
          index: '01',
          title: 'Protection System Builder',
          description:
            'Build full integrated crop protection programs with area-based product rate calculations (ha or ares), side-by-side plan cloning, analog suggestions, and automatic FRAC/IRAC resistance rotation checks.',
          actionLabel: 'Open Builder',
          onAction: onOpenBuilder,
        },
        {
          index: '02',
          title: 'Product Catalog & Weed Sensitivity Matrix',
          description:
            'Dedicated herbicide, fungicide, and insecticide views with target and FRAC/IRAC filters, plus an interactive color-coded matrix mapping every unique weed species to crop herbicides.',
          actionLabel: 'Explore Catalog',
          onAction: onOpenBuilder,
        },
        {
          index: '03',
          title: 'Operational Spray Schedules',
          description:
            'Turn saved seasonal plans into actionable weekly spray schedules with date tracking, field execution logs, and quick interval adjustments.',
          actionLabel: 'Open Schedules',
          onAction: onOpenSchedules,
        },
        {
          index: '04',
          title: 'Consolidated Analytics, Stock & Budget',
          description:
            'Aggregate total chemical requirements and costs across all saved fields in a farm, automatically accounting for available warehouse stock and procurement needs.',
          actionLabel: 'Open Analytics',
          onAction: onOpenAnalytics,
        },
        {
          index: '05',
          title: 'Databases & UA / EU Registries',
          description:
            'Tank-mix compatibility verification, editable product database, Ukrainian State Pesticide Registry lookup, and EU active substance registration checks (DG SANTE / data.europa.eu).',
          actionLabel: 'Open EU Registry',
          onAction: onOpenEuRegistryDb,
        },
        {
          index: '06',
          title: 'Farm Profiles & Templates',
          description:
            'Maintain separate calculations, warehouse stock, prices, and schedules per farm profile, save reusable templates, and sync via Google account or locally.',
          actionLabel: 'Manage Farms',
          onAction: onOpenFarmManager,
        },
      ];

  const guideSteps: GuideStep[] = isUk
    ? [
        {
          step: '01',
          title: 'Оберіть профіль господарства',
          description:
            'У верхній панелі натисніть на «Господарство», щоб вибрати наявне або створити нове. Усі збережені системи, складські залишки, ціни та графіки зберігаються окремо для кожного господарства. Для синхронізації між пристроями увійдіть через Google.',
        },
        {
          step: '02',
          title: 'Задайте ціни та залишки на складі (за потреби)',
          description:
            'Відкрийте «Бази даних → Ціни» та «Склад» і внесіть актуальні позиції. Після цього програма автоматично розраховуватиме бюджет кожної схеми, підтягуватиме вільні залишки та показуватиме, що потрібно докупити.',
        },
        {
          step: '03',
          title: 'Запустіть Конструктор і оберіть культуру',
          description:
            'Перейдіть у «Конструктор», виберіть культуру, тип ділянки (поле в гектарах або присадибна ділянка в сотках) і розділ: «Інтегрована система» для повної схеми або «Бур’яни / Хвороби / Шкідники» для підбору препаратів і аналізу таблиці чутливості бур’янів.',
        },
        {
          step: '04',
          title: 'Налаштуйте обробки та перевірте обмеження',
          description:
            'Вкажіть період вегетації, дату посіву/висадки, назву поля й площу. Замінюйте або додавайте препарати (з бази, аналогів або Держреєстру), редагуйте норми й інтервали — програма одразу підкаже ризики бакової сумісності, повтори FRAC/IRAC, реєстрацію в Україні та статус діючої речовини в ЄС.',
        },
        {
          step: '05',
          title: 'Збережіть розрахунок або шаблон',
          description:
            'Натисніть «Зберегти на площу», щоб додати поле в список «Збережені», або збережіть готову схему як шаблон для швидкого повторного використання на інших полях.',
        },
        {
          step: '06',
          title: 'Контролюйте закупівлі та виконання робіт',
          description:
            'У розділі «Аналітика» переглядайте зведену потребу препаратів і загальний бюджет по всіх збережених полях, експортуйте дані та формуйте заявки, а в розділі «Графіки» ведіть тижневе виконання обробок.',
        },
      ]
    : [
        {
          step: '01',
          title: 'Select or Create a Farm Profile',
          description:
            'Use the Farm selector in the top bar to switch or add a farm. Saved plans, warehouse inventory, prices, and schedules are kept isolated per farm. Sign in with Google to sync across devices.',
        },
        {
          step: '02',
          title: 'Enter Prices & Warehouse Stock (Optional)',
          description:
            'Open Databases → Prices and Warehouse Stock to record your current inventory and unit costs. The app will automatically calculate treatment budgets and highlight stock deficits.',
        },
        {
          step: '03',
          title: 'Open the Builder & Pick a Crop',
          description:
            'Choose your crop, plot type (field in hectares or home plot in ares), and view: Integrated System for a full seasonal program, or Weeds / Diseases / Pests to browse products and the herbicide sensitivity matrix.',
        },
        {
          step: '04',
          title: 'Customize Treatments & Review Checks',
          description:
            'Set vegetation period, sowing date, field name, and area. Add or swap products from the catalog, analogs, or State Registry while reviewing tank-mix compatibility, FRAC/IRAC rotation, UA registration, and EU approval indicators.',
        },
        {
          step: '05',
          title: 'Save to Field or Create a Template',
          description:
            'Click Save for Area to add the field to your Saved Plans, or store the scheme as a reusable template for other fields.',
        },
        {
          step: '06',
          title: 'Track Analytics & Weekly Schedules',
          description:
            'Review combined product totals, stock balance, and budgets in Analytics, and manage week-by-week field execution in Schedules.',
        },
      ];

  const tips = isUk
    ? [
        'У розділі «Бур’яни» натисніть на назву будь-якого бур’яну в шапці таблиці, щоб закріпити його та відфільтрувати лише ефективні гербіциди.',
        'У Конструкторі використовуйте функцію порівняння (клонування), щоб паралельно оцінити вартість і склад двох альтернативних схем захисту.',
        'Для швидкого переходу між перевірками бакових сумішей, реєстрами України та ЄС користуйтеся випадаючим меню «Бази даних» у верхній панелі.',
      ]
    : [
        'In the Weeds section, click any weed column header in the sensitivity matrix to pin it and filter to effective herbicides.',
        'Use Plan Comparison (cloning) inside the Builder to evaluate costs and active ingredients of two protection strategies side by side.',
        'Use the Databases dropdown in the top navigation bar for direct access to tank-mix compatibility, UA State Registry, and EU Registry.',
      ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
      {/* Intro / Overview */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{isUk ? 'Агрономічна платформа планування ЗЗР' : 'Agronomic Crop Protection Platform'}</span>
              <span aria-hidden="true">·</span>
              <span>{isUk ? 'Польві та овочеві культури' : 'Field & Vegetable Crops'}</span>
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {isUk ? 'Про програму «Crop Protection»' : 'About Crop Protection'}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              {isUk
                ? 'Робочий інструмент агронома та керівника господарства для побудови інтегрованих систем захисту культур, перевірки сумісності бакових сумішей і реєстрації препаратів в Україні та ЄС, а також обліку складських залишків, бюджету й оперативних графіків обробок.'
                : 'A practical workspace for agronomists and farm managers to design integrated crop protection programs, verify tank-mix compatibility and UA/EU regulatory status, track inventory and budgets, and execute weekly spray schedules.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenBuilder}
              className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              {isUk ? 'Відкрити Конструктор' : 'Open Builder'}
            </button>
            <button
              type="button"
              onClick={onOpenAnalytics}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              {isUk ? 'Переглянути аналітику' : 'View Analytics'}
            </button>
          </div>
        </div>
      </section>

      {/* Core Functionality */}
      <section aria-labelledby="about-features-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
          <h2 id="about-features-heading" className="text-xl font-bold text-slate-900">
            {isUk ? 'Основний функціонал' : 'Core Capabilities'}
          </h2>
          <span className="text-xs text-slate-500">
            {isUk ? '6 ключових модулів для повного циклу захисту врожаю' : '6 core modules covering the full crop protection cycle'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((item) => (
            <div
              key={item.index}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div>
                <div className="text-xs font-semibold text-emerald-700 tabular-nums">
                  {item.index}.
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900 leading-snug">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={item.onAction}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
                >
                  <span>{item.actionLabel}</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Short User Guide */}
      <section aria-labelledby="about-guide-heading" className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
          <div>
            <h2 id="about-guide-heading" className="text-xl font-bold text-slate-900">
              {isUk ? 'Коротка інструкція користування' : 'Quick Start Guide'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {isUk
                ? 'Покроковий порядок роботи від налаштування господарства до оперативного контролю обробок.'
                : 'Step-by-step workflow from farm setup to weekly field execution.'}
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums shrink-0">
            {isUk ? '6 кроків' : '6 steps'}
          </span>
        </div>

        <ol className="divide-y divide-slate-100">
          {guideSteps.map((item) => (
            <li
              key={item.step}
              className="px-6 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-5"
            >
              <span className="text-sm font-bold text-emerald-700 tabular-nums sm:w-8 shrink-0 pt-0.5">
                {item.step}.
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Quick Shortcuts + Practical Tips + Contacts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            {isUk ? 'Корисні поради в роботі' : 'Practical Tips'}
          </h2>
          <ul className="space-y-3 text-sm text-slate-600 leading-relaxed">
            {tips.map((tip, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="text-xs font-bold text-slate-400 tabular-nums pt-1 shrink-0">
                  0{idx + 1}
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenTemplates}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {isUk ? 'Шаблони систем' : 'Templates'}
            </button>
            <button
              type="button"
              onClick={onOpenStockDb}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {isUk ? 'Склад препаратів' : 'Warehouse Stock'}
            </button>
            <button
              type="button"
              onClick={onOpenCompatibilityDb}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {isUk ? 'Бакова сумісність' : 'Tank-Mix Compatibility'}
            </button>
            <button
              type="button"
              onClick={onOpenEuRegistryDb}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {isUk ? 'Реєстр ЄС (DG SANTE)' : 'EU Registry (DG SANTE)'}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">
              {isUk ? 'Контакти та зворотний зв’язок' : 'Contacts & Feedback'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isUk
                ? 'Маєте пропозиції щодо нових культур, препаратів чи функцій? Напишіть автору програми.'
                : 'Have suggestions for new crops, products, or features? Reach out to the author.'}
            </p>
            <div className="pt-1 space-y-2.5 text-sm text-slate-700">
              <a
                href="mailto:lashyn.aleksandr@gmail.com"
                className="flex items-center gap-2 hover:text-emerald-700 transition-colors break-all"
              >
                <EmailIcon />
                <span>lashyn.aleksandr@gmail.com</span>
              </a>
              <a
                href="https://www.instagram.com/harvest.consulting/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-emerald-700 transition-colors"
              >
                <InstagramIcon />
                <span>harvest.consulting</span>
              </a>
              <a
                href="https://harvest-ovochi.knowingiris5.chatgpt.site/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-emerald-700 transition-colors break-all"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 mr-2 text-gray-500 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
                </svg>
                <span>harvest-ovochi.knowingiris5.chatgpt.site</span>
              </a>
            </div>
          </div>

          <p className="pt-4 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
            {isUk
              ? 'Дані в програмі мають довідково-консультаційний характер. Перед внесенням препаратів звіряйте регламенти на етикетці виробника та в актуальних державних реєстрах.'
              : 'Information in this app is for agronomic planning reference. Always verify rates and regulations on the product label and official registries before application.'}
          </p>
        </div>
      </section>
    </div>
  );
};

export default AboutProgramPage;
