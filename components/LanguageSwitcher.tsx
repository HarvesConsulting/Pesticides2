import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';

const LanguageSwitcher: React.FC = () => {
  const { language, setLanguage } = useTranslation();

  const toggleLanguage = () => {
    setLanguage(language === 'uk' ? 'en' : 'uk');
  };

  return (
    <button
      onClick={toggleLanguage}
      className="p-2 w-12 text-center rounded-full text-gray-700 hover:bg-green-50 hover:text-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 transition-colors font-semibold"
      aria-label="Change language"
    >
      {language === 'uk' ? 'EN' : 'UA'}
    </button>
  );
};

export default LanguageSwitcher;
