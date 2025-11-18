import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';

const LanguageSwitcher: React.FC = () => {
  const { language, setLanguage } = useTranslation();

  const handleLanguageChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setLanguage(event.target.value as 'uk' | 'en' | 'fr' | 'es' | 'pt' | 'kk' | 'sw');
  };

  return (
    <div className="relative inline-block">
      <select
        value={language}
        onChange={handleLanguageChange}
        className="font-semibold text-gray-700 bg-transparent rounded-md appearance-none cursor-pointer h-10 pl-3 pr-8 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 hover:bg-green-50 transition-colors"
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
      <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
        <svg className="w-4 h-4 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
      </div>
    </div>
  );
};

export default LanguageSwitcher;