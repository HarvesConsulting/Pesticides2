import React from 'react';
import { HeartIcon } from './icons/HeartIcon';
import { useTranslation } from '../contexts/LanguageContext';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SupportModal: React.FC<SupportModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
    >
      <div
        className="agro-modal-panel bg-white rounded-lg shadow-xl w-full max-w-lg p-6 sm:p-8 relative animate-fade-in-down max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-500 hover:text-gray-800 transition-colors"
          aria-label={t('close')}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        <div className="flex items-center mb-4 text-green-800">
            <HeartIcon />
            <h2 id="support-modal-title" className="text-2xl font-bold">{t('supportTitle')}</h2>
        </div>
        <div className="space-y-4 text-gray-700">
          <p>
            {t('supportP1')}
          </p>
          <p>
            {t('supportP2_part1')}
            <strong className="font-semibold text-gray-800">{t('supportP2_phone')}</strong>
            {t('supportP2_part2')}
          </p>
        </div>
      </div>
    </div>
  );
};

export default SupportModal;