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
        className="font-semibold text-xs sm:text-sm text-slate-700 bg-white border border-slate-200 rounded-lg appearance-none cursor-pointer h-8 sm:h-9 pl-1.5 sm:pl-2.5 pr-4 sm:pr-6 focus:outline-none focus:ring-2 focus:ring-emerald-600 hover:bg-slate-50 transition-colors"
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
      <div className="absolute inset-y-0 right-0 flex items-center px-1 sm:px-1.5 pointer-events-none">
        <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
};

export default LanguageSwitcher;