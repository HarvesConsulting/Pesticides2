import React, { useState } from 'react';
// FIX: Replaced SavedSystem with SavedPlan as it is deprecated.
import { SavedPlan, Product } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';

interface SavedSystemsModalProps {
  isOpen: boolean;
  onClose: () => void;
  // FIX: Renamed savedSystems to savedPlans for consistency.
  savedPlans: SavedPlan[];
}

// FIX: Replaced SavedSystem with SavedPlan.
const SingleSystemView: React.FC<{ system: SavedPlan }> = ({ system }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { t, language } = useTranslation();

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
      <button 
        className="w-full flex justify-between items-center p-3 bg-gray-50 hover:bg-gray-100"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
      >
        <span className="font-bold text-gray-800">
          {t('resultsIntegrated')} {t(system.cropType)}
        </span>
        <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isExpanded && (
        <div className="p-4 text-sm animate-fade-in-down">
          <pre className="whitespace-pre-wrap font-sans bg-white rounded">
            {system.plan.map(treatment => (
              `${t('treatment', { number: treatment.treatmentNumber })}:\n` +
              treatment.products.map((p: Product) => {
                // FIX: Use plotType from the system data instead of guessing.
                const rate = system.plotType === 'home' ? p.rateHome : p.rateField;
                const localizedRate = localizeRate(rate, language);
                return `  - ${p.productName} (${p.activeIngredient}) - ${t('rate')}: ${localizedRate || t('manualReference')}`;
              }).join('\n')
            )).join('\n\n')}
          </pre>
        </div>
      )}
    </div>
  )
}

const SavedSystemsModal: React.FC<SavedSystemsModalProps> = ({ isOpen, onClose, savedPlans }) => {
  const { t, language } = useTranslation();
  if (!isOpen) return null;

  const handleDownloadAll = () => {
    // FIX: Use a valid translation key.
    let content = `${t('savedSystemsTitle').toUpperCase()}\n\n`;
    content += "========================================\n\n";

    savedPlans.forEach(system => {
        content += `--- ${t('resultsIntegrated')} ${t(system.cropType)} ---\n\n`;

        system.plan.forEach(treatment => {
            content += `${t('treatment', { number: treatment.treatmentNumber })}:\n`;
            treatment.products.forEach(p => {
                // FIX: Use plotType from the system data instead of guessing.
                const rate = system.plotType === 'home' ? p.rateHome : p.rateField;
                const localizedRate = localizeRate(rate, language);
                content += `  - ${p.productName} (${p.activeIngredient}) - ${t('rate')}: ${localizedRate || t('manualReference')}\n`;
            });
            content += '\n';
        });
        content += "----------------------------------------\n\n";
    });

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'protection_systems.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-systems-title"
    >
      <div
        className="bg-gray-100 rounded-lg shadow-xl w-full max-w-2xl p-6 relative animate-fade-in-down flex flex-col"
        onClick={(e) => e.stopPropagation()}
        style={{ maxHeight: '90vh' }}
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
        {/* FIX: Use a valid translation key. */}
        <h2 id="saved-systems-title" className="text-2xl font-bold text-indigo-800 mb-4">{t('savedSystemsTitle')}</h2>
        
        <div className="flex-grow overflow-y-auto pr-2 -mr-2 space-y-3">
            {savedPlans.length > 0 ? (
                savedPlans.map(system => <SingleSystemView key={system.id} system={system} />)
            ) : (
                // FIX: Use a valid translation key.
                <p className="text-center text-gray-500 py-8 bg-white rounded-lg">{t('noSavedSystems')}</p>
            )}
        </div>

        <div className="mt-6 pt-4 border-t border-gray-200 flex justify-between items-center">
            <button 
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-gray-200 text-gray-700 font-semibold rounded-lg hover:bg-gray-300 transition-colors"
            >
                {t('close')}
            </button>
            <button 
                type="button"
                onClick={handleDownloadAll}
                disabled={savedPlans.length === 0}
                className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 transition-colors disabled:bg-gray-400"
            >
                {/* FIX: Use a valid translation key. */}
                {t('downloadSystemsButton')}
            </button>
        </div>
      </div>
    </div>
  );
};

export default SavedSystemsModal;
