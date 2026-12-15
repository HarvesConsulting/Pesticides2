import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';

const LanguageSwitcher: React.FC = () => {
  const { language, setLanguage } = useTranslation();

  const handleLanguageChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setLanguage(event.target.value as 'uk' | 'en' | 'fr' | 'es' | 'pt' | 'kk' | 'sw');
  };

  return (
    <div className="relative inline-block shrink-0">
      <select
        value={language}
        onChange={handleLanguageChange}
        className="font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 rounded-lg appearance-none cursor-pointer h-8 sm:h-9 pl-2 sm:pl-3 pr-6 sm:pr-7 focus:outline-none focus:ring-2 focus:ring-emerald-600 hover:bg-slate-50 dark:hover:bg-[#1e2a42] transition-colors"
        aria-label="Change language"
      >
        <option value="uk">UA</option>
        <option value="en">EN</option>
        <option value="fr">FR</option>
        <option value="es">ES</option>
        <option value="pt">PT</option>
        <option value="kk">KK</option>
        <option value="sw">SW</option>
      </select>
      <div className="absolute inset-y-0 right-0 flex items-center pr-1.5 sm:pr-2 pointer-events-none">
        <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 dark:text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
};

export default LanguageSwitcher;