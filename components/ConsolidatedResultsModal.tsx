import React, { useState } from 'react';
import { SavedPlan, Product } from '../types';
import { calculateAmountForArea, getNumericAmountForArea, localizeRate, formatAmount } from '../services/calculationService';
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
    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
      <button 
        className="w-full flex justify-between items-center p-3 bg-gray-50 hover:bg-gray-100"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
      >
        <span className="font-bold text-gray-800 text-left">
          {t(planData.cropType)} - {planData.area} {planData.areaUnit}
        </span>
        <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 transition-transform flex-shrink-0 ${isExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isExpanded && (
        <div className="p-3 text-sm animate-fade-in-down overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">№</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('products')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('rate')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('amountPerArea')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {planData.plan.map((treatment) => (
                treatment.products.map((p, productIndex) => {
                  const rate = planData.plotType === 'home' ? p.rateHome : p.rateField;
                  const localizedRate = localizeRate(rate, language);
                  const amount = calculateAmountForArea(rate || '', planData.area, planData.plotType, language);
                  const isUkrainian = language === 'uk';
                  const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                  const secondaryName = isUkrainian ? `(${p.activeIngredient})` : '';

                  return (
                    <tr key={`${treatment.treatmentNumber}-${productIndex}`}>
                      {productIndex === 0 && (
                        <td rowSpan={treatment.products.length || 1} className="px-2 py-2 align-top font-semibold text-gray-800">
                          {treatment.treatmentNumber}
                        </td>
                      )}
                      <td className="px-2 py-2 align-top">
                        <div className="font-semibold text-gray-900">{displayName}</div>
                        <div className="text-gray-500 text-xs">{secondaryName}</div>
                      </td>
                      <td className="px-2 py-2 align-top whitespace-nowrap">{localizedRate || t('manualReference')}</td>
                      <td className="px-2 py-2 align-top whitespace-nowrap font-bold">{amount}</td>
                    </tr>
                  );
                })
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const ConsolidatedResultsModal: React.FC<ConsolidatedResultsModalProps> = ({ isOpen, onClose, savedPlans }) => {
  const { t, language } = useTranslation();
  if (!isOpen) return null;

  const handleDownloadAll = () => {
    if (savedPlans.length === 0) return;

    // Part 1: Detailed plans HTML
    let detailedPlansHtml = '';
    savedPlans.forEach(plan => {
        detailedPlansHtml += `<h3>${t('resultsIntegrated')} ${t(plan.cropType)} - ${plan.area} ${plan.areaUnit}</h3>`;
        detailedPlansHtml += '<table border="1"><thead><tr>';
        detailedPlansHtml += `<th>№</th><th>${t('products')}</th><th>${t('rate')}</th><th>${t('amountPerArea')}</th>`;
        detailedPlansHtml += '</tr></thead><tbody>';

        plan.plan.forEach(treatment => {
            if (treatment.products.length === 0) {
                detailedPlansHtml += `<tr><td>${treatment.treatmentNumber}</td><td colspan="3">-</td></tr>`;
            } else {
                treatment.products.forEach((p, productIndex) => {
                    const rate = plan.plotType === 'home' ? p.rateHome : p.rateField;
                    const localizedRate = localizeRate(rate, language);
                    const amount = calculateAmountForArea(rate || '', plan.area, plan.plotType, language);
                    const isUkrainian = language === 'uk';
                    const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                    const secondaryName = isUkrainian ? `(${p.activeIngredient})` : '';

                    detailedPlansHtml += '<tr>';
                    if (productIndex === 0) {
                        detailedPlansHtml += `<td rowspan="${treatment.products.length}">${treatment.treatmentNumber}</td>`;
                    }
                    detailedPlansHtml += `<td>${displayName} ${secondaryName}</td>`;
                    detailedPlansHtml += `<td>${localizedRate || t('manualReference')}</td>`;
                    detailedPlansHtml += `<td>${amount}</td>`;
                    detailedPlansHtml += '</tr>';
                });
            }
        });

        detailedPlansHtml += '</tbody></table><br/><br/>';
    });

    // Part 2: Summary table HTML
    const allProducts = new Map<string, { product: Product, totals: { [planId: string]: { value: number; unit: string } | null } }>();
    savedPlans.forEach(plan => {
      plan.plan.forEach(treatment => {
        treatment.products.forEach(product => {
          if (!allProducts.has(product.productName)) {
            allProducts.set(product.productName, { product, totals: {} });
          }
        });
      });
    });

    savedPlans.forEach(plan => {
      const productAmounts = new Map<string, { value: number; unit: string }>();
      plan.plan.forEach(treatment => {
        treatment.products.forEach(p => {
          const rate = plan.plotType === 'home' ? p.rateHome : p.rateField;
          if (rate) {
            const numericAmount = getNumericAmountForArea(rate, plan.area, plan.plotType);
            if (numericAmount) {
              const current = productAmounts.get(p.productName) || { value: 0, unit: ['g', 'kg'].includes(numericAmount.unit) ? 'g' : 'ml' };
              let valueInBaseUnit = numericAmount.value;
              if (numericAmount.unit === 'kg' || numericAmount.unit === 'l') {
                  valueInBaseUnit *= 1000;
              }
              current.value += valueInBaseUnit;
              productAmounts.set(p.productName, current);
            }
          }
        });
      });
      productAmounts.forEach((amount, productName) => {
        const entry = allProducts.get(productName);
        if (entry) {
          entry.totals[plan.id] = amount;
        }
      });
    });

    let summaryTableHtml = `<br/><hr/><br/><h2>${t('xlsSummaryTitle')}</h2>`;
    summaryTableHtml += '<table border="1"><thead><tr>';
    summaryTableHtml += `<th>${t('products')}</th>`;
    savedPlans.forEach(plan => {
      const header = `${t(plan.cropType)} (${plan.area} ${plan.areaUnit})`;
      summaryTableHtml += `<th>${header}</th>`;
    });
    summaryTableHtml += `<th>${t('total')}</th>`;
    summaryTableHtml += '</tr></thead><tbody>';

    const sortedProductNames = Array.from(allProducts.keys()).sort();
    sortedProductNames.forEach(productName => {
      const entry = allProducts.get(productName);
      if (!entry) return;

      summaryTableHtml += `<tr><td>${productName}</td>`;
      
      let totalRowAmount = 0;
      let totalRowUnit = '';

      savedPlans.forEach(plan => {
        const amount = entry.totals[plan.id];
        let cellContent = '-';
        if (amount) {
            cellContent = formatAmount(amount.value, amount.unit, language).split(' ')[0];
            if(!totalRowUnit) totalRowUnit = amount.unit;
            totalRowAmount += amount.value;
        }
        summaryTableHtml += `<td>${cellContent}</td>`;
      });
      
      if (totalRowAmount > 0) {
        summaryTableHtml += `<td>${formatAmount(totalRowAmount, totalRowUnit, language).split(' ')[0]}</td>`;
      } else {
        summaryTableHtml += `<td>-</td>`;
      }
      summaryTableHtml += '</tr>';
    });
    summaryTableHtml += '</tbody></table>';

    const finalHtml = `
      <html>
        <head>
          <meta charset="UTF-8">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
            table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; font-weight: bold; }
            h2, h3 { color: #333; }
          </style>
        </head>
        <body>
          ${detailedPlansHtml}
          ${summaryTableHtml}
        </body>
      </html>`;

    const uri = 'data:application/vnd.ms-excel;charset=utf-8,' + encodeURIComponent(finalHtml);
    const link = document.createElement('a');
    link.href = uri;
    link.download = 'protection_plan_summary.xls';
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
        className="bg-white rounded-lg shadow-xl w-full max-w-4xl p-6 relative animate-fade-in-down flex flex-col"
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