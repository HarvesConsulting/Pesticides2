import React from 'react';
import { Herbicide, Fungicide, Insecticide } from '../types';
import { ProductListModalData } from './CollectiveAgronomistPage';
import { useTranslation } from '../contexts/LanguageContext';

interface ProductListModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  data: ProductListModalData[];
}

const ProductListModal: React.FC<ProductListModalProps> = ({ isOpen, onClose, title, data }) => {
  const { t } = useTranslation();

  if (!isOpen) return null;

  const convertRateToPerLiter = (rate: string | null | undefined): string => {
    if (!rate) return '-';
    
    // Check for "per 10l" format
    const match10L = rate.match(/([\d,.]+)\s*(г|мл)\s*\/\s*10л/i);
    if (match10L) {
      const valueStr = match10L[1].replace(',', '.');
      const value = parseFloat(valueStr);
      const unit = match10L[2];
      
      if (!isNaN(value)) {
        const perLiterValue = value / 10;
        return `${perLiterValue.toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 3 })} ${unit}/1л`;
      }
    }
    
    // If it's not a /10L rate, return as is
    return rate;
  };

  const generateTxtContent = (): string => {
    let content = `${title.toUpperCase()}\n\n`;
    content += "========================================\n\n";

    data.forEach(cropData => {
        content += `--- ${t(cropData.cropName as any)} ---\n\n`;

        if (cropData.herbicides.length > 0) {
            content += `${t('herbicides')}:\n`;
            cropData.herbicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).forEach((p: Herbicide) => {
                content += `  - ${p.productName} (${p.activeIngredient})\n`;
                content += `    Норма: ${p.applicationInfo}\n`;
            });
            content += `\n`;
        }

        if (cropData.fungicides.length > 0) {
            content += `${t('fungicides')}:\n`;
            cropData.fungicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).forEach((p: Fungicide) => {
                content += `  - ${p.productName} (${p.activeIngredient})\n`;
                content += `    Норма (дім): ${convertRateToPerLiter(p.rateHome)}\n`;
                content += `    Норма (поле): ${p.rateField || '-'}\n`;
            });
            content += `\n`;
        }

        if (cropData.insecticides.length > 0) {
            content += `${t('insecticides')}:\n`;
            cropData.insecticides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).forEach((p: Insecticide) => {
                content += `  - ${p.productName} (${p.activeIngredient})\n`;
                content += `    Норма (дім): ${convertRateToPerLiter(p.rateHome)}\n`;
                content += `    Норма (поле): ${p.rateField || '-'}\n`;
            });
            content += `\n`;
        }
    });

    return content;
  };
  
  const handleSave = () => {
    const content = generateTxtContent();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const fileName = title.replace(/ /g, '_').toLowerCase();
    link.download = `${fileName}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-4xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        style={{ height: '90vh' }}
      >
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-xl font-bold text-gray-800">{title}</h2>
          <div className="flex items-center gap-4">
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors"
            >
              {t('saveList')}
            </button>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100" aria-label={t('close')}>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        
        <div className="flex-grow p-4 overflow-y-auto bg-gray-50 space-y-6">
            {data.map(cropData => (
                <div key={cropData.cropName}>
                    <h3 className="text-xl font-bold text-green-700 mb-3 border-b-2 pb-2">{t(cropData.cropName as any)}</h3>
                    
                    {cropData.herbicides.length > 0 && (
                        <div className="mb-4">
                            <h4 className="font-semibold text-lg text-yellow-800 mb-2">{t('herbicides')}</h4>
                            <ul className="list-disc list-inside space-y-1 text-sm">
                                {cropData.herbicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).map((p: Herbicide) => <li key={p.productName}><strong>{p.productName}</strong> ({p.activeIngredient}) - <i>{p.applicationInfo}</i></li>)}
                            </ul>
                        </div>
                    )}
                    {cropData.fungicides.length > 0 && (
                        <div className="mb-4">
                            <h4 className="font-semibold text-lg text-blue-800 mb-2">{t('fungicides')}</h4>
                            <ul className="list-disc list-inside space-y-1 text-sm">
                                {cropData.fungicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).map((p: Fungicide) => <li key={p.productName}><strong>{p.productName}</strong> ({p.activeIngredient}) - <i>Дім: {convertRateToPerLiter(p.rateHome)}, Поле: {p.rateField || '-'}</i></li>)}
                            </ul>
                        </div>
                    )}
                    {cropData.insecticides.length > 0 && (
                        <div>
                            <h4 className="font-semibold text-lg text-red-800 mb-2">{t('insecticides')}</h4>
                            <ul className="list-disc list-inside space-y-1 text-sm">
                                {cropData.insecticides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).map((p: Insecticide) => <li key={p.productName}><strong>{p.productName}</strong> ({p.activeIngredient}) - <i>Дім: {convertRateToPerLiter(p.rateHome)}, Поле: {p.rateField || '-'}</i></li>)}
                            </ul>
                        </div>
                    )}
                </div>
            ))}
        </div>

      </div>
    </div>
  );
};

export default ProductListModal;