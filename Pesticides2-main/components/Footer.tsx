import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';

const Footer: React.FC = () => {
  const { t } = useTranslation();

  return (
    <footer className="bg-gray-100 mt-12 py-8">
      <div className="container mx-auto px-4 text-center text-gray-600">
        <p className="font-semibold mb-2">{t('footerNoteTitle')}</p>
        <p className="text-sm">
          {t('footerNoteText')}
        </p>
      </div>
    </footer>
  );
};

export default Footer;