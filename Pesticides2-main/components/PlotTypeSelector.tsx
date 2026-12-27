import React from 'react';
import { PlotType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';

const HomeGardenIcon: React.FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className="w-6 h-6"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.75}
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 10.5L12 3.5l9 7M5.5 9.5V19a1.5 1.5 0 001.5 1.5h10a1.5 1.5 0 001.5-1.5V9.5"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 20.5v-5.5m0 0c0-2 1.6-3.2 3.5-3.2-.2 1.9-1.4 3.2-3.5 3.2zm0 0c0-1.8-1.4-2.8-3-2.8.2 1.7 1.2 2.8 3 2.8z"
    />
  </svg>
);

const CommercialFieldIcon: React.FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className="w-6 h-6"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.75}
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 11.5c2.8-1.8 6-2.5 9-2.5s6.2.7 9 2.5"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 15.5c3-1.4 6-2 9-2s6 .6 9 2"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M4.5 19.5h15M8.5 19.5l1.7-8.2M15.5 19.5l-1.7-8.2M12 19.5v-10"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 5.2v2.3M8.2 6.5l1.2 1.6M15.8 6.5l-1.2 1.6"
    />
  </svg>
);

const ArrowRightIcon: React.FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden="true"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
  </svg>
);

interface PlotTypeSelectorProps {
  onSelectPlotType: (plotType: PlotType) => void;
}

const PlotTypeSelector: React.FC<PlotTypeSelectorProps> = ({ onSelectPlotType }) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const options: Array<{
    type: PlotType;
    title: string;
    description: string;
    meta: string;
    icon: React.ReactNode;
    iconBoxClass: string;
    hoverBorderClass: string;
    ctaClass: string;
  }> = [
    {
      type: 'home',
      title: t('plotHomeTitle'),
      description: t('plotHomeDesc'),
      meta: isUk ? 'Сотки · Розрахунок на 10 л води' : 'Ares · Per 10 L spray tank',
      icon: <HomeGardenIcon />,
      iconBoxClass:
        'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 group-hover:bg-emerald-50 group-hover:text-emerald-700 group-hover:border-emerald-200 dark:group-hover:bg-emerald-950/60 dark:group-hover:text-emerald-400 dark:group-hover:border-emerald-800',
      hoverBorderClass:
        'hover:border-emerald-500/80 dark:hover:border-emerald-500/70 focus-visible:ring-emerald-600',
      ctaClass: 'text-slate-700 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-400',
    },
    {
      type: 'field',
      title: t('plotFieldTitle'),
      description: t('plotFieldDesc'),
      meta: isUk ? 'Гектари (га) · Паспорти полів' : 'Hectares (ha) · Field passports',
      icon: <CommercialFieldIcon />,
      iconBoxClass:
        'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/90 dark:border-emerald-800/80 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600',
      hoverBorderClass:
        'hover:border-emerald-600 dark:hover:border-emerald-500 focus-visible:ring-emerald-600',
      ctaClass: 'text-emerald-700 dark:text-emerald-400',
    },
  ];

  return (
    <section className="agro-landscape-compact-section flex flex-col items-center justify-center py-6 sm:py-10 px-2 animate-fade-in w-full">
      <div className="max-w-2xl text-center space-y-1.5 mb-7 sm:mb-8">
        <h2 className="agro-landscape-compact-title text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          {t('plotSelectorTitle')}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isUk
            ? 'Оберіть масштаб ділянки для налаштування одиниць площі та норм внесення.'
            : 'Choose plot scale to configure area units and application rates.'}
        </p>
      </div>

      <div
        data-tour="builder-plot-cards"
        className="agro-landscape-grid-2 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 w-full max-w-3xl mx-auto items-stretch"
      >
        {options.map((opt) => (
          <button
            key={opt.type}
            type="button"
            onClick={() => onSelectPlotType(opt.type)}
            className={`agro-landscape-compact-card group w-full text-left rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-800 ${opt.hoverBorderClass} p-5 sm:p-6 shadow-sm hover:shadow-md transition-all duration-150 flex flex-col justify-between gap-5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950`}
          >
            <div className="flex items-start gap-4">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-150 ${opt.iconBoxClass}`}
              >
                {opt.icon}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                  {opt.title}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {opt.description}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {opt.meta}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 ${opt.ctaClass}`}
              >
                <span>{isUk ? 'Обрати' : 'Select'}</span>
                <ArrowRightIcon />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

export default PlotTypeSelector;