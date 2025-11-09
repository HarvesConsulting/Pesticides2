import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';

const AnnouncementTicker: React.FC = () => {
  const { t } = useTranslation();
  return (
    <a 
      href="https://ovochi.agrotimes.ua" 
      target="_blank" 
      rel="noopener noreferrer" 
      className="block bg-gradient-to-r from-green-600 to-emerald-700 text-white overflow-hidden"
    >
      <div className="marquee whitespace-nowrap py-2">
        <span className="font-semibold mx-12">
          {t('announcement')}
        </span>
        <span className="font-semibold mx-12">
          {t('announcement')}
        </span>
      </div>
    </a>
  );
};

export default AnnouncementTicker;