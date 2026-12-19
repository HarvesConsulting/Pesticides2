import React, { useState } from 'react';
import { useTranslation } from '../contexts/LanguageContext';

interface TopProductItem {
  name: string;
  activeIngredientEN: string;
  categoryLabel: string;
  categoryTone: string;
  url?: string;
}

const TopProductsTicker: React.FC = () => {
  const { t, language } = useTranslation();
  const [isTickerPaused, setIsTickerPaused] = useState(false);

  const topProducts: TopProductItem[] = [
    { name: 'Зорвек Інкантія', activeIngredientEN: 'oxathiapiprolin + famoxadone', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Ридоміл Голд Р', activeIngredientEN: 'metalaxyl-m + copper oxychloride', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Сігнум', activeIngredientEN: 'boscalid + pyraclostrobin', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Квадріс', activeIngredientEN: 'azoxystrobin', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Медян Екстра', activeIngredientEN: 'copper oxychloride', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },

    { name: 'Белт', activeIngredientEN: 'flubendiamide', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Радіант', activeIngredientEN: 'spinetoram', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Проклейм', activeIngredientEN: 'emamectin benzoate', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Мовенто', activeIngredientEN: 'spirotetramat', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Кораген', activeIngredientEN: 'chlorantraniliprole', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },

    { name: 'Зенкор', activeIngredientEN: 'metribuzin', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Тітус', activeIngredientEN: 'rimsulfuron', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Челендж', activeIngredientEN: 'aclonifen', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Фузілад Форте', activeIngredientEN: 'fluazifop-P-butyl', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Гезагард', activeIngredientEN: 'prometryn', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },

    { name: 'Камбаліо® Смарт', activeIngredientEN: 'fluxapyroxad + pyraclostrobin', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.cropscience.bayer.ua/Products/Fungicides/KambalioSmart' },
    { name: 'Акваті', activeIngredientEN: 'prosulfocarb', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.syngenta.ua/akvati-800-ec-ke-novynka-vid-synhenta' },
    { name: 'Ріджбек', activeIngredientEN: 'isocycloseram', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.corteva.com.ua/products-and-solutions/crop-protection/ridgeback.html' },
    { name: 'Вантакор', activeIngredientEN: 'chlorantraniliprole', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://fmc.com/ua/uk/products/insecticides/vantacor/' },
    { name: 'Міравіс® Нео', activeIngredientEN: 'azoxystrobin + pydiflumetofen + propiconazole', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.syngenta.ua/sites/g/files/kgtney1466/files/media/document/2023/12/22/%D0%BA%D0%B0%D1%82%D0%B0%D0%BB%D0%BE%D0%B3_%D0%BD%D0%BE%D0%B2%D0%B8%D0%BD%D0%BE%D0%BA_%D0%BA.pdf' },
  ];

  const getProductSearchUrl = (product: TopProductItem): string => {
    if (product.url) return product.url;
    const query = encodeURIComponent(`${product.name} ціна купити`);
    return `https://www.google.com/search?q=${query}`;
  };

  const renderTickerSet = (keyPrefix: string) =>
    topProducts.map((product) => {
      const displayName = language === 'uk' ? product.name : product.activeIngredientEN;
      return (
        <a
          key={`${keyPrefix}-${product.name}`}
          href={getProductSearchUrl(product)}
          target="_blank"
          rel="noopener noreferrer"
          title={`${product.categoryLabel}: ${displayName} — ${t('findPrice')}`}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
        >
          <span className={`font-semibold ${product.categoryTone}`}>
            {product.categoryLabel}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400">
            {displayName}
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">↗</span>
        </a>
      );
    });

  return (
    <aside
      aria-label={t('landingTopProductsLabel')}
      className="sticky bottom-0 z-30 w-full bg-slate-50/95 dark:bg-[#0b1120]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/80 shadow-[0_-1px_6px_rgba(15,23,42,0.05)] dark:shadow-[0_-1px_8px_rgba(0,0,0,0.3)] transition-colors pb-[env(safe-area-inset-bottom)]"
    >
      <div className="agro-safe-x max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 h-9 sm:h-10 flex items-center gap-2">
        <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pr-2">
          {t('landingTopProductsLabel')}
        </span>

        <div className="marquee-container flex-1 min-w-0 overflow-hidden">
          <div className={`marquee-track items-center ${isTickerPaused ? 'is-paused' : ''}`}>
            <div className="flex items-center">{renderTickerSet('a')}</div>
            <div className="flex items-center" aria-hidden="true">{renderTickerSet('b')}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsTickerPaused((prev) => !prev)}
          aria-pressed={isTickerPaused}
          aria-label={isTickerPaused ? t('landingTickerPlay') : t('landingTickerPause')}
          title={isTickerPaused ? t('landingTickerPlay') : t('landingTickerPause')}
          className="inline-flex items-center justify-center w-7 h-7 rounded-md text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          {isTickerPaused ? '▶' : '❚❚'}
        </button>
      </div>
    </aside>
  );
};

export default TopProductsTicker;
