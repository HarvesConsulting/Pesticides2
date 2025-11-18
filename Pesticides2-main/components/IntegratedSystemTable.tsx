import React from 'react';
import { PlotType, Plan } from '../types';
import { calculateAmountForArea, localizeRate } from '../services/calculationService';
import { PencilIcon } from './icons/PencilIcon';
import { useTranslation } from '../contexts/LanguageContext';
import { TrashIcon } from './icons/TrashIcon';

interface IntegratedSystemTableProps {
  plan: Plan[];
  plotType: PlotType;
  area?: number;
  onOpenReplacementModal: (treatmentIndex: number, productIndexToReplace: number | null) => void;
  onDeleteProduct: (treatmentIndex: number, productIndex: number) => void;
  sowingDate?: string;
  onAddTreatment: () => void;
}

const IntegratedSystemTable: React.FC<IntegratedSystemTableProps> = ({ plan, plotType, area, onOpenReplacementModal, onDeleteProduct, sowingDate, onAddTreatment }) => {
    const { t, language } = useTranslation();
    const showDateColumn = !!sowingDate && language === 'uk';

    const calculateTreatmentDate = (baseDateString: string, treatmentIndex: number): string => {
      const baseDate = new Date(baseDateString);
      let daysToAdd = 0;
      if (treatmentIndex < 3) {
          // First 3 treatments are +10 days each cumulatively
          daysToAdd = 10 * (treatmentIndex + 1);
      } else {
          // After the 3rd treatment, intervals are 7 days
          // Total for first 3 is 30 days.
          // Then add 7 days for each subsequent treatment.
          daysToAdd = 30 + (treatmentIndex - 2) * 7;
      }
      baseDate.setDate(baseDate.getDate() + daysToAdd);
      return baseDate.toLocaleDateString('uk-UA');
    }


    const targetNameMap: Record<string, string> = {
        phytophthora: t('phytophthora'),
        rots: t('rots'),
        bacteriosis: t('bacteriosis'),
        lepidoptera: t('lepidoptera'),
        coleoptera: t('coleoptera'),
        aphids: t('aphids'),
        thrips: t('thrips'),
        whiteflies: t('whiteflies'),
        mites: t('mites'),
    };

    if (!plan || plan.length === 0) {
        return <p className="text-center text-gray-500 py-4 text-sm">Не вдалося згенерувати план. Можливо, замалий вегетаційний період або недостатньо даних по препаратах.</p>
    }

  return (
    <>
      <div className="overflow-x-auto">
          <table className="min-w-full bg-white border border-gray-200 rounded-lg shadow-sm text-sm">
              <thead className="bg-gray-100">
                  <tr>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">№</th>
                      {showDateColumn && <th className="px-3 py-2 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('applicationDate')}</th>}
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('products')}</th>
                      {area && <th className="px-3 py-2 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('amountPerArea')}</th>}
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('harmfulObjects')}</th>
                  </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                  {plan.map((treatment, treatmentIndex) => {
                      const coveredTargets = Object.keys(targetNameMap).filter(t => !treatment.uncoveredTargets.includes(t));
                      const treatmentDateStr = showDateColumn ? calculateTreatmentDate(sowingDate, treatmentIndex) : '';
                      
                      return (
                          <tr key={treatmentIndex} className="hover:bg-gray-50">
                              <td className="px-3 py-3 align-top whitespace-nowrap font-semibold text-gray-800">{treatment.treatmentNumber}</td>
                              {showDateColumn && <td className="px-3 py-3 align-top whitespace-nowrap text-gray-800 font-medium">{treatmentDateStr}</td>}
                              <td className="px-3 py-3 align-top">
                                  <ul className="space-y-1.5">
                                      {treatment.products.map((p, productIndex) => {
                                          const isUkrainian = language === 'uk';
                                          const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                                          const subHeading = isUkrainian ? p.activeIngredient : '';
                                          const rate = plotType === 'home' ? p.rateHome : p.rateField;
                                          const localizedRate = localizeRate(rate, language);
                                          return (
                                              <li key={`${p.productName}-${productIndex}`} className="flex items-center group -m-1 p-1 rounded hover:bg-gray-100">
                                                  <div className="flex-grow">
                                                      <span className="font-semibold text-gray-800 text-sm">
                                                          {displayName}
                                                      </span>
                                                      {isUkrainian && subHeading && (
                                                          <span className="text-gray-500 text-xs block">
                                                              ({subHeading}) <span className="font-semibold text-gray-700">{localizedRate || t('manualReference')}</span>
                                                          </span>
                                                      )}
                                                  </div>
                                                  <div className="flex items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex-shrink-0">
                                                      <button
                                                          onClick={() => onOpenReplacementModal(treatmentIndex, productIndex)}
                                                          className="p-1 rounded-full hover:bg-green-100"
                                                          aria-label={`${t('replacePreparation')} ${displayName}`}
                                                      >
                                                          <PencilIcon className="w-3 h-3 text-green-600" />
                                                      </button>
                                                      <button
                                                          onClick={() => onDeleteProduct(treatmentIndex, productIndex)}
                                                          className="p-1 rounded-full hover:bg-red-100 ml-1"
                                                          aria-label={`${t('delete')} ${displayName}`}
                                                      >
                                                          <TrashIcon className="w-3 h-3 text-red-600" />
                                                      </button>
                                                  </div>
                                              </li>
                                          );
                                      })}
                                  </ul>
                                  {treatment.products.length < 4 && (
                                      <button
                                        onClick={() => onOpenReplacementModal(treatmentIndex, null)}
                                        className="mt-1.5 w-full text-left text-xs font-semibold text-green-600 hover:text-green-800 p-1 rounded hover:bg-green-50 transition-colors"
                                      >
                                        {t('addPreparation')}
                                      </button>
                                  )}
                              </td>
                              {area && (
                                  <td className="px-3 py-3 align-top whitespace-nowrap text-xs text-gray-700 font-bold">
                                      <ul className="space-y-1.5 pt-1">
                                          {treatment.products.map(p => {
                                          const rate = plotType === 'home' ? p.rateHome : p.rateField;
                                          const calculatedAmount = calculateAmountForArea(rate || '', area, plotType, language);
                                          return (
                                              <li key={`${p.productName}-amount`} className="flex items-center min-h-[2rem]">
                                                  {calculatedAmount}
                                              </li>
                                          );
                                          })}
                                      </ul>
                                  </td>
                              )}
                              <td className="px-3 py-3 align-top">
                                  <div className="flex flex-wrap gap-1.5 max-w-xs">
                                      {coveredTargets.map(target => (
                                          <span key={target} className="px-1.5 py-0.5 bg-green-100 text-green-800 text-[10px] font-medium rounded-full">
                                              {targetNameMap[target]}
                                          </span>
                                      ))}
                                      {treatment.uncoveredTargets.length > 0 && treatment.uncoveredTargets.map(target => (
                                          <span key={target} className="px-1.5 py-0.5 bg-red-100 text-red-800 text-[10px] font-medium rounded-full" title="Не знайдено ефективного препарату">
                                              {targetNameMap[target] || target}
                                          </span>
                                      ))}
                                  </div>
                              </td>
                          </tr>
                      );
                  })}
              </tbody>
          </table>
      </div>
      <div className="mt-4">
          <button
              onClick={onAddTreatment}
              className="flex items-center gap-2 px-3 py-1.5 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 transition-colors shadow-sm"
          >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{t('addTreatment')}</span>
          </button>
      </div>
    </>
  );
};

export default IntegratedSystemTable;