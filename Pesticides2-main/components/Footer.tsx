import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import CollapsibleInfo from './CollapsibleInfo';

const Footer: React.FC = () => {
  const { t } = useTranslation();

  return (
    <footer className="agro-landscape-compact-footer bg-gray-100 mt-12 py-6">
      <div className="agro-safe-x w-full px-4 sm:px-6 lg:px-8 text-center text-gray-600">
        <CollapsibleInfo
          variant="inline"
          align="center"
          title={t('footerNoteTitle')}
          contentClassName="max-w-3xl mx-auto text-sm text-gray-600"
        >
          <p>{t('footerNoteText')}</p>
        </CollapsibleInfo>
      </div>
    </footer>
  );
};

export default Footer;