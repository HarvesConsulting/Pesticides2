import React, { useState } from 'react';
import { SavedPlan } from '../types';
import { calculateAmountForArea } from '../services/calculationService';
import { useTranslation } from '../contexts/LanguageContext';

interface ConsolidatedResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedPlans: SavedPlan[];
}

const SinglePlanView: React.FC<{ planData: SavedPlan }> = ({ planData }) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const { t, language } = useTranslation();

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button 
        className="w-full flex justify-between items-center p-3 bg-gray-50 hover:bg-gray-100"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <span className="font-bold text-gray-800">
          {t(planData.cropType)} - {planData.area} {planData.areaUnit}
        </span>
        <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isExpanded && (
        <div className="p-3 text-sm">
          <pre className="whitespace-pre-wrap font-sans bg-white p-2 rounded">
            {planData.plan.map(treatment => (
              `${t('treatment', { number: treatment.treatmentNumber })}:\n` +
              treatment.products.map((p: any) => {
                const rate = planData.plotType === 'home' ? p.rateHome : p.rateField;
                const amount = calculateAmountForArea(rate || '', planData.area, planData.plotType, language);
                
                const isUkrainian = language === 'uk';
                const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                const secondaryName = isUkrainian ? p.activeIngredient : '';
                const amountText = language === 'uk' ? `: ${amount}` : '';

                return `  - ${displayName}${secondaryName ? ` (${secondaryName})` : ''}${amountText}`;
              }).join('\n')
            )).join('\n\n')}
          </pre>
        </div>
      )}
    </div>
  )
}

const ConsolidatedResultsModal: React.FC<ConsolidatedResultsModalProps> = ({ isOpen, onClose, savedPlans }) => {
  const { t, language } = useTranslation();
  if (!isOpen) return null;

  const generateFullTxtContent = (): string => {
    let fullContent = "ЗАГАЛЬНИЙ ЗВІТ ПО СИСТЕМАХ ЗАХИСТУ\n";
    fullContent += `========================================\n\n`;

    savedPlans.forEach(planData => {
        fullContent += `СИСТЕМА ЗАХИСТУ\n`;
        fullContent += `Культура: ${planData.cropType}\n`;
        fullContent += `Тип ділянки: ${planData.plotType === 'home' ? 'Присадибна' : 'Поле'}\n`;
        fullContent += `Площа: ${planData.area} ${planData.areaUnit}\n\n`;
        
        planData.plan.forEach(treatment => {
            fullContent += `Обробка №${treatment.treatmentNumber}\n`;
            treatment.products.forEach((p: any) => {
                const isUkrainian = language === 'uk';
                const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                const subName = isUkrainian ? ` (${p.activeIngredient})` : '';

                const rate = planData.plotType === 'home' ? p.rateHome : p.rateField;
                const amount = calculateAmountForArea(rate || '', planData.area, planData.plotType, language);
                fullContent += `  - ${displayName}${subName}\n`;
                fullContent += `    Норма: ${rate}\n`;
                fullContent += `    Кількість на площу: ${amount}\n`;
            });
            fullContent += `\n`;
        });
        fullContent += `----------------------------------------\n\n`;
    });
    return fullContent;
  };

  const handleDownloadAll = () => {
    const content = generateFullTxtContent();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `consolidated_plan.txt`;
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
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-6 relative animate-fade-in-down flex flex-col"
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
        <h2 className="text-2xl font-bold text-blue-800 mb-4">{t('savedCalculations')}</h2>
        
        <div className="flex-grow overflow-y-auto pr-2 space-y-3">
            {savedPlans.length > 0 ? (
                savedPlans.map(planData => <SinglePlanView key={planData.id} planData={planData} />)
            ) : (
                <p className="text-center text-gray-500 py-8">{t('noSavedCalculations')}</p>
            )}
        </div>

        <div className="mt-6 pt-4 border-t flex justify-between items-center">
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
                className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400"
            >
                {t('downloadAll')}
            </button>
        </div>
      </div>
    </div>
  );
};

export default ConsolidatedResultsModal;