import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '../contexts/LanguageContext';

export type OnboardingGuideMode = 'creation' | 'schedules' | 'templates';

export type OnboardingBuilderStage =
  | 'plot'
  | 'crop'
  | 'problem'
  | 'modal'
  | 'loading'
  | 'results'
  | 'schedules'
  | 'templates'
  | 'other';

interface OnboardingGuideOverlayProps {
  activeGuide: OnboardingGuideMode | null;
  currentPage: 'landing' | 'builder' | 'crops' | 'fields' | 'about' | 'chat';
  builderStage: OnboardingBuilderStage;
  onStartBuilderFromLanding: () => void;
  onDismiss: (guide: OnboardingGuideMode) => void;
  onComplete: (guide: OnboardingGuideMode) => void;
}

type StepPhase = 'creation' | 'builder' | 'schedules' | 'templates';

interface TourStepConfig {
  id: string;
  phase: StepPhase;
  stepNumber: number;
  totalSteps: number;
  selector: string;
  fallbackSelector?: string;
  titleUk: string;
  titleEn: string;
  bodyUk: string;
  bodyEn: string;
  targetBadgeUk?: string;
  targetBadgeEn?: string;
  isModal?: boolean;
  autoScroll?: boolean;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

const BUILDER_WORKSPACE_STEPS: TourStepConfig[] = [
  {
    id: 'builder-table',
    phase: 'builder',
    stepNumber: 1,
    totalSteps: 4,
    selector: '[data-tour="builder-plan-table"]',
    titleUk: 'Таблиця обробок та заміна препаратів',
    titleEn: 'Spray schedule & product edits',
    bodyUk:
      'Натискайте олівець біля препарату для заміни або пошуку аналога, змінюйте інтервали днів у шапці чи додавайте нові обробки внизу таблиці.',
    bodyEn:
      'Click the pencil icon beside any product to replace it or find an analog, adjust intervals in column headers, or add treatments below.',
    targetBadgeUk: 'Схема обробок',
    targetBadgeEn: 'Treatment plan',
    autoScroll: true,
  },
  {
    id: 'builder-checks',
    phase: 'builder',
    stepNumber: 2,
    totalSteps: 4,
    selector: '[data-tour="builder-control-checks"]',
    titleUk: 'Автоматичні агрономічні перевірки',
    titleEn: 'Automated agronomic checks',
    bodyUk:
      'Перевірка чергування FRAC/IRAC, сумісності бакових сумішей, кратності внесень, Держреєстру України та реєстру ЄС — натисніть рядок для деталей.',
    bodyEn:
      'Automatic checks for FRAC/IRAC resistance, tank-mix compatibility, max sprays, Ukraine State Registry, and EU approvals — click any banner to expand.',
    targetBadgeUk: 'Контроль системи',
    targetBadgeEn: 'System checks',
    autoScroll: true,
  },
  {
    id: 'builder-tools',
    phase: 'builder',
    stepNumber: 3,
    totalSteps: 4,
    selector: '[data-tour="builder-toolbar-actions"]',
    titleUk: 'Історія змін, порівняння та шаблони',
    titleEn: 'Undo history, compare & templates',
    bodyUk:
      'Скасовуйте чи повертайте кроки, порівнюйте два варіанти системи поруч, зберігайте власні шаблони та експортуйте план.',
    bodyEn:
      'Use Undo/Redo freely, compare two plan variants side by side, save reusable templates, or export your plan.',
    targetBadgeUk: 'Інструменти конструктора',
    targetBadgeEn: 'Builder tools',
    autoScroll: true,
  },
  {
    id: 'builder-save',
    phase: 'builder',
    stepNumber: 4,
    totalSteps: 4,
    selector: '[data-tour="builder-passport-save"]',
    titleUk: 'Паспорт поля та збереження в БД',
    titleEn: 'Field passport & save to database',
    bodyUk:
      'Вкажіть назву поля, дату висадки та площу для розрахунку потреби препаратів, вартості й календарних дат, а потім натисніть «Зберегти в БД».',
    bodyEn:
      'Set field name, planting date, and area to calculate product volumes, cost, and calendar dates, then click Save to DB.',
    targetBadgeUk: 'Збереження системи',
    targetBadgeEn: 'Save system',
    autoScroll: true,
  },
];

const SCHEDULES_STEPS: TourStepConfig[] = [
  {
    id: 'schedules-subtabs',
    phase: 'schedules',
    stepNumber: 1,
    totalSteps: 5,
    selector: '[data-tour="schedules-subtabs"]',
    fallbackSelector: '[data-tour="schedules-header"]',
    titleUk: 'Вкладки: графік, системи, закупівлі',
    titleEn: 'Tabs: schedules, systems & procurement',
    bodyUk:
      '«Тижневі графіки» — календар обробок по тижнях, «Оперативні системи» — робочі плани полів без зміни базової системи, «Заявки на закупівлю» — замовлення ЗЗР, яких бракує на складі.',
    bodyEn:
      'Weekly Schedules show your spray calendar, Operational Systems manage live field copies without altering base plans, and Procurement tracks shortage orders.',
    targetBadgeUk: 'Розділи графіків',
    targetBadgeEn: 'Schedule tabs',
    autoScroll: true,
  },
  {
    id: 'schedules-actions',
    phase: 'schedules',
    stepNumber: 2,
    totalSteps: 5,
    selector: '[data-tour="schedules-actions"]',
    fallbackSelector: '[data-tour="schedules-header"]',
    titleUk: 'Позапланові та додаткові обробки',
    titleEn: 'Unplanned & extra treatments',
    bodyUk:
      'Додавайте позапланову обробку або нове внесення по будь-якому полю — програма автоматично звірить залишки на складі й за потреби сформує заявку на закупівлю.',
    bodyEn:
      'Add an interim or extra spray for any field — the app automatically checks warehouse stock and creates a procurement request if products are short.',
    targetBadgeUk: 'Додати обробку',
    targetBadgeEn: 'Add treatment',
    autoScroll: true,
  },
  {
    id: 'schedules-from-base',
    phase: 'schedules',
    stepNumber: 3,
    totalSteps: 5,
    selector: '[data-tour="schedules-create-from-base"]',
    fallbackSelector: '[data-tour="schedules-header"]',
    titleUk: 'Запуск графіка з базових систем',
    titleEn: 'Launch from saved base systems',
    bodyUk:
      'Оберіть збережену базову систему та натисніть «Сформувати оперативну» (або «Сформувати всі»), щоб перенести всі обробки в оперативний тижневий календар.',
    bodyEn:
      'Select a saved base plan and click Create Operational (or Create All Missing) to bring all scheduled sprays into your live weekly calendar.',
    targetBadgeUk: 'З базових систем',
    targetBadgeEn: 'From base plans',
    autoScroll: true,
  },
  {
    id: 'schedules-filters',
    phase: 'schedules',
    stepNumber: 4,
    totalSteps: 5,
    selector: '[data-tour="schedules-filters"]',
    fallbackSelector: '[data-tour="schedules-header"]',
    titleUk: 'Фільтри, пошук та збереження у PDF',
    titleEn: 'Filters, search & PDF export',
    bodyUk:
      'Відбирайте графік за полем, культурою, статусом виконання або конкретним тижнем та експортуйте готове тижневе завдання у PDF для друку чи передачі бригаді.',
    bodyEn:
      'Filter by field, crop, execution status, or specific week, and export clean weekly task sheets to PDF for printing or sharing with field crews.',
    targetBadgeUk: 'Фільтри та PDF',
    targetBadgeEn: 'Filters & PDF',
    autoScroll: true,
  },
  {
    id: 'schedules-weeks',
    phase: 'schedules',
    stepNumber: 5,
    totalSteps: 5,
    selector: '[data-tour="schedules-weeks"]',
    fallbackSelector: '[data-tour="schedules-header"]',
    titleUk: 'Тижневі картки, потреба ЗЗР і факт',
    titleEn: 'Weekly cards, totals & actuals',
    bodyUk:
      'Розгортайте тиждень, щоб бачити сумарну потребу препаратів, перевірку сумісності й правил, редагувати дати чи норми та відмічати фактично виконані обробки.',
    bodyEn:
      'Expand any week to view aggregated product demand, rule/compatibility alerts, edit dates or rates, and log actual completed sprays.',
    targetBadgeUk: 'Календар тижня',
    targetBadgeEn: 'Weekly calendar',
    autoScroll: true,
  },
];

const TEMPLATES_STEPS: TourStepConfig[] = [
  {
    id: 'templates-header',
    phase: 'templates',
    stepNumber: 1,
    totalSteps: 4,
    selector: '[data-tour="templates-header"]',
    titleUk: 'Бібліотека готових шаблонів',
    titleEn: 'Protection template library',
    bodyUk:
      'Тут зберігаються перевірені схеми захисту — спільні від спільноти та ваші власні. Зберегти будь-яку систему як шаблон можна прямо на панелі конструктора.',
    bodyEn:
      'Browse proven seasonal protection blueprints — both community-shared and your own. You can save any system as a template right from the builder toolbar.',
    targetBadgeUk: 'База шаблонів',
    targetBadgeEn: 'Template library',
    autoScroll: true,
  },
  {
    id: 'templates-filters',
    phase: 'templates',
    stepNumber: 2,
    totalSteps: 4,
    selector: '[data-tour="templates-filters"]',
    fallbackSelector: '[data-tour="templates-header"]',
    titleUk: 'Фільтри та пошук по шаблонах',
    titleEn: 'Filter & search templates',
    bodyUk:
      'Перемикайтеся між усіма спільними й власними шаблонами, фільтруйте за культурою чи типом ділянки (поле / присадибна) або шукайте за препаратом чи діючою речовиною.',
    bodyEn:
      'Switch between all shared and your own templates, filter by crop or plot type (field / home garden), or search by product name or active ingredient.',
    targetBadgeUk: 'Пошук і фільтри',
    targetBadgeEn: 'Search & filters',
    autoScroll: true,
  },
  {
    id: 'templates-preview',
    phase: 'templates',
    stepNumber: 3,
    totalSteps: 4,
    selector: '[data-tour="templates-card-first"]',
    fallbackSelector: '[data-tour="templates-list"]',
    titleUk: 'Перегляд схеми та редагування',
    titleEn: 'Preview schedule & manage',
    bodyUk:
      'Натисніть «Показати схему», щоб переглянути всі обробки, норми й класи резистентності ще до завантаження. Власні шаблони можна перейменовувати, редагувати опис або видаляти.',
    bodyEn:
      'Click Show Schedule to inspect all treatments, rates, and FRAC/IRAC groups before loading. You can rename, edit descriptions, or delete your own templates.',
    targetBadgeUk: 'Картка шаблону',
    targetBadgeEn: 'Template card',
    autoScroll: true,
  },
  {
    id: 'templates-apply',
    phase: 'templates',
    stepNumber: 4,
    totalSteps: 4,
    selector: '[data-tour="templates-apply-btn"]',
    fallbackSelector: '[data-tour="templates-list"]',
    titleUk: 'Застосування шаблону для нового поля',
    titleEn: 'Apply template to a new field',
    bodyUk:
      'Натисніть «Застосувати шаблон», щоб відкрити схему в конструкторі, вказати своє поле, площу й дату висадки, за потреби підкоригувати препарати та зберегти в БД.',
    bodyEn:
      'Click Apply Template to open the scheme in the builder, enter your field name, area, and planting date, adjust products if needed, and save to the database.',
    targetBadgeUk: 'Застосувати тут',
    targetBadgeEn: 'Apply here',
    autoScroll: true,
  },
];

const CREATION_STEPS: Record<'landing' | 'plot' | 'crop' | 'problem' | 'modal', TourStepConfig> = {
  landing: {
    id: 'creation-landing',
    phase: 'creation',
    stepNumber: 1,
    totalSteps: 5,
    selector: '[data-tour="landing-build-btn"]',
    titleUk: 'Створіть першу систему захисту',
    titleEn: 'Build your first protection system',
    bodyUk:
      'Натисніть підсвічену зелену картку «Розробити систему захисту» або кнопку «Почати», щоб за кілька кроків сформувати сезонну схему.',
    bodyEn:
      'Click the highlighted green "Build protection system" card or press Start to launch the step-by-step wizard.',
    targetBadgeUk: 'Натисніть тут',
    targetBadgeEn: 'Click here',
  },
  plot: {
    id: 'creation-plot',
    phase: 'creation',
    stepNumber: 2,
    totalSteps: 5,
    selector: '[data-tour="builder-plot-cards"]',
    titleUk: 'Оберіть тип ділянки',
    titleEn: 'Choose your plot type',
    bodyUk:
      '«Присадибна ділянка» розраховує норми на 10 л води та сотки, а «Промислове поле» — у л/кг на гектар.',
    bodyEn:
      'Home Garden calculates rates per 10L of water and ares, while Commercial Field uses L/kg per hectare.',
    targetBadgeUk: 'Оберіть варіант',
    targetBadgeEn: 'Choose option',
  },
  crop: {
    id: 'creation-crop',
    phase: 'creation',
    stepNumber: 3,
    totalSteps: 5,
    selector: '[data-tour="builder-crop-grid"]',
    titleUk: 'Оберіть овочеву культуру',
    titleEn: 'Select a vegetable crop',
    bodyUk:
      'Натисніть на потрібну культуру (наприклад, Томат, Картопля чи Капуста) — далі перейдемо до формування схеми.',
    bodyEn:
      'Click the crop you want to protect (e.g., Tomato, Potato, or Cabbage) to continue to the protection options.',
    targetBadgeUk: 'Оберіть культуру',
    targetBadgeEn: 'Pick a crop',
  },
  problem: {
    id: 'creation-problem',
    phase: 'creation',
    stepNumber: 4,
    totalSteps: 5,
    selector: '[data-tour="builder-problem-integrated"]',
    titleUk: 'Оберіть «Інтегрована система»',
    titleEn: 'Select "Integrated System"',
    bodyUk:
      'Натисніть підсвічену картку «Інтегрована система» — програма підбере повний сезонний захист із чергуванням діючих речовин.',
    bodyEn:
      'Click the highlighted "Integrated System" card to generate a complete seasonal schedule with active-ingredient rotation.',
    targetBadgeUk: 'Натисніть «Інтегрована система»',
    targetBadgeEn: 'Click "Integrated System"',
  },
  modal: {
    id: 'creation-modal',
    phase: 'creation',
    stepNumber: 5,
    totalSteps: 5,
    selector: '[data-tour="integrated-modal-panel"]',
    titleUk: 'Параметри сезону та генерація',
    titleEn: 'Season parameters & generate',
    bodyUk:
      'Задайте період вегетації, за потреби увімкніть «Згідно закону України» або «Pre-Care» і натисніть «Згенерувати» — далі покажемо роботу в конструкторі.',
    bodyEn:
      'Set the growing period, optionally enable "According to Ukraine Law" or "Pre-Care", and click Generate to enter the builder guide.',
    isModal: true,
  },
};

const OnboardingGuideOverlay: React.FC<OnboardingGuideOverlayProps> = ({
  activeGuide,
  currentPage,
  builderStage,
  onStartBuilderFromLanding,
  onDismiss,
  onComplete,
}) => {
  const { language } = useTranslation();
  const isUk = language === 'uk';

  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [barHeight, setBarHeight] = useState(84);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const barRef = useRef<HTMLElement | null>(null);
  const prevStageRef = useRef<OnboardingBuilderStage>(builderStage);
  const prevGuideRef = useRef<OnboardingGuideMode | null>(activeGuide);

  // Reset stepped walkthrough index when guide mode changes or enters a stepped view
  useEffect(() => {
    if (
      activeGuide !== prevGuideRef.current ||
      (activeGuide === 'creation' &&
        builderStage === 'results' &&
        prevStageRef.current !== 'results') ||
      (activeGuide === 'schedules' &&
        builderStage === 'schedules' &&
        prevStageRef.current !== 'schedules') ||
      (activeGuide === 'templates' &&
        builderStage === 'templates' &&
        prevStageRef.current !== 'templates')
    ) {
      setStepIndex(0);
    }
    prevGuideRef.current = activeGuide;
    prevStageRef.current = builderStage;
  }, [activeGuide, builderStage]);

  const steppedList: TourStepConfig[] | null = useMemo(() => {
    if (!activeGuide) return null;
    if (activeGuide === 'schedules' && currentPage === 'builder' && builderStage === 'schedules') {
      return SCHEDULES_STEPS;
    }
    if (activeGuide === 'templates' && currentPage === 'builder' && builderStage === 'templates') {
      return TEMPLATES_STEPS;
    }
    if (activeGuide === 'creation' && currentPage === 'builder' && builderStage === 'results') {
      return BUILDER_WORKSPACE_STEPS;
    }
    return null;
  }, [activeGuide, currentPage, builderStage]);

  const activeStep: TourStepConfig | null = useMemo(() => {
    if (!activeGuide) return null;
    if (steppedList) {
      return steppedList[stepIndex] || steppedList[0];
    }
    if (activeGuide === 'creation') {
      if (currentPage === 'landing') {
        return CREATION_STEPS.landing;
      }
      if (currentPage === 'builder') {
        if (
          builderStage === 'plot' ||
          builderStage === 'crop' ||
          builderStage === 'problem' ||
          builderStage === 'modal'
        ) {
          return CREATION_STEPS[builderStage];
        }
      }
    }
    return null;
  }, [activeGuide, steppedList, stepIndex, currentPage, builderStage]);

  const resolveTargetElement = useCallback((step: TourStepConfig): HTMLElement | null => {
    const primary = document.querySelector(step.selector) as HTMLElement | null;
    if (primary) {
      const r = primary.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return primary;
    }
    if (step.fallbackSelector) {
      const fallback = document.querySelector(step.fallbackSelector) as HTMLElement | null;
      if (fallback) {
        const r = fallback.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return fallback;
      }
    }
    return null;
  }, []);

  useEffect(() => {
    if (!activeGuide || !activeStep) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismiss(activeGuide);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeGuide, activeStep, onDismiss]);

  const measureTarget = useCallback(() => {
    if (!activeStep) {
      setTargetRect(null);
      return;
    }
    setViewport({ width: window.innerWidth, height: window.innerHeight });
    const el = resolveTargetElement(activeStep);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      bottom: rect.bottom,
      right: rect.right,
    });
  }, [activeStep, resolveTargetElement]);

  // Smooth scroll into upper-middle safe zone so the bottom dock never overlaps it
  useEffect(() => {
    if (!activeStep) return;
    const scrollTimer = window.setTimeout(() => {
      const el = resolveTargetElement(activeStep);
      if (el && activeStep.autoScroll) {
        const rect = el.getBoundingClientRect();
        const safeTop = 124;
        const safeBottom = window.innerHeight - barHeight - 36;
        if (rect.top < safeTop || rect.bottom > safeBottom) {
          const targetScrollY = Math.max(0, window.scrollY + rect.top - safeTop);
          window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
        }
      }
      measureTarget();
    }, 90);

    return () => window.clearTimeout(scrollTimer);
  }, [activeStep, barHeight, measureTarget, resolveTargetElement]);

  useEffect(() => {
    if (!activeStep) {
      setTargetRect(null);
      return;
    }

    measureTarget();
    let rafId: number | null = null;
    const scheduleMeasure = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measureTarget();
      });
    };

    const pollInterval = window.setInterval(scheduleMeasure, 350);
    window.addEventListener('scroll', scheduleMeasure, true);
    window.addEventListener('resize', scheduleMeasure);

    return () => {
      window.clearInterval(pollInterval);
      window.removeEventListener('scroll', scheduleMeasure, true);
      window.removeEventListener('resize', scheduleMeasure);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [activeStep, measureTarget]);

  useLayoutEffect(() => {
    if (!barRef.current || !activeStep) return;
    const rect = barRef.current.getBoundingClientRect();
    if (rect.height > 0 && Math.abs(rect.height - barHeight) > 2) {
      setBarHeight(rect.height);
    }
  }, [activeStep, barHeight, isUk, viewport.width]);

  if (!activeGuide || !activeStep) return null;

  // Clean zero-overlap dock placement
  type DockPlacement = 'bottom' | 'top' | 'modal-right';
  let dockPlacement: DockPlacement = 'bottom';

  if (targetRect) {
    const bottomDockTop = viewport.height - barHeight - 20;
    const overlapsBottom = targetRect.bottom > bottomDockTop;

    if (activeStep.isModal) {
      if (overlapsBottom) {
        if (targetRect.top >= barHeight + 20) {
          dockPlacement = 'top';
        } else if (viewport.width - targetRect.right >= 316) {
          dockPlacement = 'modal-right';
        } else {
          dockPlacement = 'top';
        }
      }
    } else if (
      overlapsBottom &&
      targetRect.top > barHeight + 92 &&
      targetRect.height < viewport.height * 0.55
    ) {
      dockPlacement = 'top';
    }
  }

  const pad = 6;
  const spotlightVisible =
    Boolean(targetRect) &&
    !activeStep.isModal &&
    targetRect!.bottom > 16 &&
    targetRect!.top < viewport.height - 16;

  const spotTop = spotlightVisible ? Math.max(8, targetRect!.top - pad) : 0;
  const spotLeft = spotlightVisible ? Math.max(8, targetRect!.left - pad) : 0;
  const spotBottom = spotlightVisible
    ? Math.min(viewport.height - 8, targetRect!.bottom + pad)
    : 0;
  const spotRight = spotlightVisible
    ? Math.min(viewport.width - 8, targetRect!.right + pad)
    : 0;
  const spotWidth = Math.max(0, spotRight - spotLeft);
  const spotHeight = Math.max(0, spotBottom - spotTop);

  const badgeText = isUk ? activeStep.targetBadgeUk : activeStep.targetBadgeEn;
  const showTargetBadge = spotlightVisible && Boolean(badgeText) && spotWidth > 48 && spotHeight > 28;
  const placeBadgeAbove = spotTop >= 40;

  const isSteppedTour = Boolean(steppedList);
  const isLastStep = steppedList ? stepIndex >= steppedList.length - 1 : false;
  const isSideCard = dockPlacement === 'modal-right';

  const phaseLabel =
    activeStep.phase === 'builder'
      ? isUk
        ? 'Гід · Конструктор'
        : 'Guide · Builder'
      : activeStep.phase === 'schedules'
        ? isUk
          ? 'Гід · Тижневі графіки'
          : 'Guide · Weekly Schedules'
        : activeStep.phase === 'templates'
          ? isUk
            ? 'Гід · Шаблони'
            : 'Guide · Templates'
          : isUk
            ? 'Швидкий старт'
            : 'Quick Start';

  const cardInner = (
    <aside
      key={activeStep.id}
      ref={barRef}
      role="dialog"
      aria-live="polite"
      aria-label={isUk ? activeStep.titleUk : activeStep.titleEn}
      className={`agro-tour-card-enter pointer-events-auto relative rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/95 ring-1 ring-emerald-500/20 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.22)] overflow-hidden ${
        isSideCard ? 'w-[292px]' : 'w-full max-w-[700px]'
      }`}
    >
      {/* Thin emerald accent progress line along top edge */}
      <div className="h-[3px] w-full bg-slate-100 flex overflow-hidden" aria-hidden="true">
        <div
          className="h-full bg-emerald-500 transition-all duration-300 ease-out"
          style={{ width: `${(activeStep.stepNumber / activeStep.totalSteps) * 100}%` }}
        />
      </div>

      <div
        className={`px-3.5 sm:px-4 py-2.5 sm:py-3 flex gap-3 ${
          isSideCard
            ? 'flex-col'
            : 'flex-col sm:flex-row sm:items-center sm:justify-between'
        }`}
      >
        {/* Left: step circle + concise copy */}
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span
            className="mt-0.5 w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs tabular-nums flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            {activeStep.stepNumber}/{activeStep.totalSteps}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[11px] font-semibold text-emerald-700">{phaseLabel}</span>
              <span className="text-slate-300 text-xs" aria-hidden="true">·</span>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                {isUk ? activeStep.titleUk : activeStep.titleEn}
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              {isUk ? activeStep.bodyUk : activeStep.bodyEn}
            </p>
          </div>
        </div>

        {/* Right: compact single-line actions */}
        <div
          className={`flex items-center gap-1.5 shrink-0 ${
            isSideCard ? 'justify-between pt-1 border-t border-slate-100' : 'justify-end'
          }`}
        >
          {activeStep.id === 'creation-landing' && (
            <button
              type="button"
              onClick={onStartBuilderFromLanding}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              {isUk ? 'Почати →' : 'Start →'}
            </button>
          )}

          {isSteppedTour && steppedList && (
            <>
              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isUk ? 'Назад' : 'Back'}
                </button>
              )}
              {isLastStep ? (
                <button
                  type="button"
                  onClick={() => onComplete(activeGuide)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  {isUk ? 'Готово' : 'Done'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setStepIndex((prev) => Math.min(steppedList.length - 1, prev + 1))
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  {isUk ? 'Далі →' : 'Next →'}
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => onDismiss(activeGuide)}
            aria-label={isUk ? 'Закрити гід' : 'Close guide'}
            title={isUk ? 'Закрити гід (Esc)' : 'Close guide (Esc)'}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {!isSteppedTour && activeStep.id !== 'creation-landing' && (
              <span className="hidden sm:inline">{isUk ? 'Пропустити' : 'Skip'}</span>
            )}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Click-through animated spotlight highlight around the active element */}
      {spotlightVisible && spotWidth > 12 && spotHeight > 12 && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none z-[55] rounded-2xl transition-all duration-300 ease-out"
          style={{
            top: `${spotTop}px`,
            left: `${spotLeft}px`,
            width: `${spotWidth}px`,
            height: `${spotHeight}px`,
          }}
        >
          <div className="absolute inset-0 rounded-2xl border-2 border-emerald-500/90 shadow-[0_0_0_4px_rgba(16,185,129,0.14)]" />
          <div className="agro-tour-ring-pulse absolute inset-0 rounded-2xl border-2 border-emerald-400" />

          {/* Compact click-through floating pointer badge tucked cleanly outside the border */}
          {showTargetBadge && (
            <div
              className={`agro-tour-pointer-bob absolute left-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-semibold shadow-md whitespace-nowrap ${
                placeBadgeAbove ? '-top-8' : '-bottom-8'
              }`}
            >
              <span>{badgeText}</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-3 h-3 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                {placeBadgeAbove ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
                )}
              </svg>
            </div>
          )}
        </div>
      )}

      {/* Sleek, non-overlapping docked guide bar */}
      {isSideCard && targetRect ? (
        <div
          className="fixed z-[60] pointer-events-none"
          style={{
            top: `${Math.max(16, Math.min(targetRect.top, viewport.height - barHeight - 16))}px`,
            left: `${Math.min(targetRect.right + 16, viewport.width - 308)}px`,
          }}
        >
          {cardInner}
        </div>
      ) : (
        <div
          className={`fixed inset-x-0 z-[60] flex justify-center px-3 pointer-events-none ${
            dockPlacement === 'top' ? 'top-3' : 'bottom-4'
          }`}
        >
          {cardInner}
        </div>
      )}
    </>
  );
};

export default OnboardingGuideOverlay;
