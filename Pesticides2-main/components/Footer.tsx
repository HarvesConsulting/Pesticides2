import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import CollapsibleInfo from './CollapsibleInfo';

interface FooterProps {
  isLandingPage?: boolean;
}

const Footer: React.FC<FooterProps> = ({ isLandingPage = false }) => {
  const { t, language } = useTranslation();

  return (
    <footer className="agro-landscape-compact-footer bg-gray-100 dark:bg-[#0b1120] border-t border-transparent dark:border-slate-800/80 mt-12 py-6 transition-colors">
      <div className="agro-safe-x w-full px-4 sm:px-6 lg:px-8 text-center text-gray-600 dark:text-slate-400">
        {isLandingPage ? (
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
            {language === 'uk' ? '© Всі права захищені' : '© All rights reserved'}
          </p>
        ) : (
          <CollapsibleInfo
            variant="inline"
            align="center"
            title={t('footerNoteTitle')}
            contentClassName="max-w-3xl mx-auto text-sm text-gray-600 dark:text-slate-400"
          >
            <p>{t('footerNoteText')}</p>
          </CollapsibleInfo>
        )}
      </div>
    </footer>
  );
};

export default Footer;