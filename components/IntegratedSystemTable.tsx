import React from 'react';
import { PlotType, Plan } from '../types';
import { calculateAmountForArea, localizeRate } from '../services/calculationService';
import { PencilIcon } from './icons/PencilIcon';
import { useTranslation } from '../contexts/LanguageContext';

interface IntegratedSystemTableProps {
  plan: Plan[];
  plotType: PlotType;
  area?: number;
  onOpenReplacementModal: (treatmentIndex: number, productIndexToReplace: number | null) => void;
}

const IntegratedSystemTable: React.FC<IntegratedSystemTableProps> = ({ plan, plotType, area, onOpenReplacementModal }) => {
    const { t, language } = useTranslation();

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
        return <p className="text-center text-gray-500 py-4">Не вдалося згенерувати план. Можливо, замалий вегетаційний період або недостатньо даних по препаратах.</p>
    }

  return (
    <div className="overflow-x-auto">
        <table className="min-w-full bg-white border border-gray-200 rounded-lg shadow-sm">
            <thead className="bg-gray-100">
                <tr>
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">№</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('products')}</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('rate')}</th>
                    {area && <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('amountPerArea')}</th>}
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">{t('harmfulObjects')}</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
                {plan.map((treatment, treatmentIndex) => {
                    const coveredTargets = Object.keys(targetNameMap).filter(t => !treatment.uncoveredTargets.includes(t));
                    
                    return (
                        <tr key={treatmentIndex} className="hover:bg-gray-50">
                            <td className="px-4 py-4 align-top whitespace-nowrap font-semibold text-gray-800">{treatment.treatmentNumber}</td>
                            <td className="px-4 py-4 align-top whitespace-nowrap">
                                <ul className="space-y-2">
                                    {treatment.products.map((p, productIndex) => {
                                        const isUkrainian = language === 'uk';
                                        const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                                        const subHeading = isUkrainian ? p.activeIngredient : p.productName;
                                        return (
                                            <li key={`${p.productName}-${productIndex}`}>
                                                <button 
                                                  onClick={() => onOpenReplacementModal(treatmentIndex, productIndex)}
                                                  className="flex items-center text-left w-full p-1 rounded hover:bg-green-100 group"
                                                >
                                                    <div className="flex-grow">
                                                        <span className="font-semibold">
                                                            {displayName}
                                                        </span>
                                                        {subHeading && (
                                                            <span className="text-gray-500 text-sm block">({subHeading})</span>
                                                        )}
                                                    </div>
                                                    <PencilIcon className="w-4 h-4 text-gray-400 group-hover:text-green-600 ml-2 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                                {treatment.products.length < 4 && (
                                    <button
                                      onClick={() => onOpenReplacementModal(treatmentIndex, null)}
                                      className="mt-2 w-full text-left text-sm font-semibold text-green-600 hover:text-green-800 p-1 rounded hover:bg-green-50 transition-colors"
                                    >
                                      {t('addPreparation')}
                                    </button>
                                )}
                            </td>
                            <td className="px-4 py-4 align-top whitespace-nowrap text-sm text-gray-700 font-semibold">
                                <ul className="space-y-2 pt-1">
                                    {treatment.products.map(p => {
                                        const rate = plotType === 'home' ? p.rateHome : p.rateField;
                                        const localizedRate = localizeRate(rate, language);
                                        return (
                                            <li key={`${p.productName}-rate`} className="h-12 flex items-center">
                                                {localizedRate || 'See manual'}
                                            </li>
                                        )
                                    })}
                                </ul>
                            </td>
                            {area && (
                                <td className="px-4 py-4 align-top whitespace-nowrap text-sm text-gray-700 font-bold">
                                    <ul className="space-y-2 pt-1">
                                        {treatment.products.map(p => {
                                        const rate = plotType === 'home' ? p.rateHome : p.rateField;
                                        const calculatedAmount = calculateAmountForArea(rate || '', area, plotType, language);
                                        return (
                                            <li key={`${p.productName}-amount`} className="h-12 flex items-center">
                                            {calculatedAmount}
                                            </li>
                                        );
                                        })}
                                    </ul>
                                </td>
                            )}
                            <td className="px-4 py-4 align-top">
                                <div className="flex flex-wrap gap-2 max-w-xs">
                                    {coveredTargets.map(target => (
                                        <span key={target} className="px-2 py-1 bg-green-100 text-green-800 text-xs font-medium rounded-full">
                                            {targetNameMap[target]}
                                        </span>
                                    ))}
                                    {treatment.uncoveredTargets.length > 0 && treatment.uncoveredTargets.map(target => (
                                        <span key={target} className="px-2 py-1 bg-red-100 text-red-800 text-xs font-medium rounded-full" title="Не знайдено ефективного препарату">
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
  );
};

export default IntegratedSystemTable;