import React from 'react';
import { InstagramIcon } from './icons/InstagramIcon';
import { EmailIcon } from './icons/EmailIcon';
import { useTranslation } from '../contexts/LanguageContext';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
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
        <h2 id="about-modal-title" className="text-2xl font-bold text-green-800 mb-4">{t('aboutTitle')}</h2>
        <div className="space-y-4 text-gray-700">
          <p>
            {t('aboutP1')}
          </p>
          <p>
            {t('aboutP2')}
          </p>
          <div>
            <h3 className="font-semibold text-gray-800 mb-2">{t('aboutContact')}</h3>
            <div className="flex items-center text-gray-600 mb-2">
              <EmailIcon />
              <a href="mailto:lashyn.aleksandr@gmail.com" className="hover:underline">lashyn.aleksandr@gmail.com</a>
            </div>
            <div className="flex items-center text-gray-600 mb-2">
              <InstagramIcon />
              <a href="https://www.instagram.com/harvest.consulting/" target="_blank" rel="noopener noreferrer" className="hover:underline">harvest.consulting</a>
            </div>
            <div className="flex items-center text-gray-600">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 mr-2 text-gray-500 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
              </svg>
              <a
                href="https://harvest-ovochi.knowingiris5.chatgpt.site/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline break-all"
              >
                harvest-ovochi.knowingiris5.chatgpt.site
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutModal;