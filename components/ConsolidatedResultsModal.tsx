import React, { useState, useEffect } from 'react';
import { SavedPlan, Product } from '../types';
import { calculateAmountForArea, getNumericAmountForArea, localizeRate, formatAmount } from '../services/calculationService';
import { useTranslation } from '../contexts/LanguageContext';

const TrashIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
);

interface ConsolidatedResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedPlans: SavedPlan[];
  onDeletePlan: (planId: string) => void;
}

const calculateTreatmentDate = (baseDateString: string, treatmentIndex: number): string => {
  const baseDate = new Date(baseDateString);
  let daysToAdd = 0;
  if (treatmentIndex < 3) {
      daysToAdd = 10 * (treatmentIndex + 1);
  } else {
      daysToAdd = 30 + (treatmentIndex - 2) * 7;
  }
  baseDate.setDate(baseDate.getDate() + daysToAdd);
  return baseDate.toLocaleDateString('uk-UA');
}

const SinglePlanView: React.FC<{ planData: SavedPlan }> = ({ planData }) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const { t, language } = useTranslation();
  const showDateColumn = !!planData.sowingDate && language === 'uk';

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
                {showDateColumn && <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('applicationDate')}</th>}
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('products')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('rate')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('amountPerArea')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {planData.plan.map((treatment, treatmentIndex) => {
                 const treatmentDateStr = showDateColumn ? calculateTreatmentDate(planData.sowingDate!, treatmentIndex) : '';

                return treatment.products.map((p, productIndex) => {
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
                       {productIndex === 0 && showDateColumn && (
                        <td rowSpan={treatment.products.length || 1} className="px-2 py-2 align-top whitespace-nowrap">
                          {treatmentDateStr}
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
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const ConsolidatedResultsModal: React.FC<ConsolidatedResultsModalProps> = ({ isOpen, onClose, savedPlans, onDeletePlan }) => {
  const { t, language } = useTranslation();
  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen) {
        setSelectedPlanIds(new Set(savedPlans.map(p => p.id)));
    }
  }, [isOpen, savedPlans]);

  if (!isOpen) return null;

  const handleToggleSelection = (planId: string) => {
    setSelectedPlanIds(prev => {
        const newSet = new Set(prev);
        if (newSet.has(planId)) {
            newSet.delete(planId);
        } else {
            newSet.add(planId);
        }
        return newSet;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedPlanIds.size === savedPlans.length) {
        setSelectedPlanIds(new Set());
    } else {
        setSelectedPlanIds(new Set(savedPlans.map(p => p.id)));
    }
  };

  const handleDownload = () => {
    const plansToDownload = savedPlans.filter(p => selectedPlanIds.has(p.id));
    if (plansToDownload.length === 0) return;

    // Part 1: Detailed plans HTML
    let detailedPlansHtml = '';
    plansToDownload.forEach(plan => {
        const showDateColumn = !!plan.sowingDate && language === 'uk';
        detailedPlansHtml += `<h3>${t('resultsIntegrated')} ${t(plan.cropType)} - ${plan.area} ${plan.areaUnit}</h3>`;
        detailedPlansHtml += '<table border="1"><thead><tr>';
        detailedPlansHtml += `<th>№</th>`;
        if (showDateColumn) {
          detailedPlansHtml += `<th>${t('applicationDate')}</th>`;
        }
        detailedPlansHtml += `<th>${t('products')}</th><th>${t('rate')}</th><th>${t('amountPerArea')}</th>`;
        detailedPlansHtml += '</tr></thead><tbody>';

        plan.plan.forEach((treatment, treatmentIndex) => {
            const treatmentDateStr = showDateColumn ? calculateTreatmentDate(plan.sowingDate!, treatmentIndex) : '';
            if (treatment.products.length === 0) {
                const colspan = showDateColumn ? 4 : 3;
                detailedPlansHtml += `<tr><td>${treatment.treatmentNumber}</td><td colspan="${colspan}">-</td></tr>`;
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
                        if (showDateColumn) {
                          detailedPlansHtml += `<td rowspan="${treatment.products.length}">${treatmentDateStr}</td>`;
                        }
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
    const allProducts = new Map<string, { 
        product: Product, 
        applications: { 
            [planId: string]: { 
                date: string; 
                amount: string; 
                numericAmount: { value: number; unit: string } | null 
            }[] 
        } 
    }>();

    // Populate allProducts with unique products first
    plansToDownload.forEach(plan => {
        plan.plan.forEach(treatment => {
        treatment.products.forEach(product => {
            if (!allProducts.has(product.productName)) {
            allProducts.set(product.productName, { product, applications: {} });
            }
        });
        });
    });

    // Populate the applications for each product within each plan
    plansToDownload.forEach(plan => {
        allProducts.forEach(entry => {
            if (!entry.applications[plan.id]) {
                entry.applications[plan.id] = [];
            }
        });

        plan.plan.forEach((treatment, treatmentIndex) => {
            const date = plan.sowingDate 
                ? calculateTreatmentDate(plan.sowingDate, treatmentIndex) 
                : `${t('treatment', { number: treatment.treatmentNumber })}`;

            treatment.products.forEach(p => {
                const rate = plan.plotType === 'home' ? p.rateHome : p.rateField;
                const amountString = calculateAmountForArea(rate || '', plan.area, plan.plotType, language);
                const numericAmount = getNumericAmountForArea(rate || '', plan.area, plan.plotType);

                const entry = allProducts.get(p.productName);
                if (entry) {
                    entry.applications[plan.id].push({ date, amount: amountString, numericAmount });
                }
            });
        });
    });

    let summaryTableHtml = `<br/><hr/><br/><h2>${t('xlsSummaryTitle')}</h2>`;
    summaryTableHtml += '<table border="1"><thead><tr>';
    summaryTableHtml += `<th rowspan="2" style="vertical-align: middle;">${t('products')}</th>`;
    plansToDownload.forEach(plan => {
        const header = `${t(plan.cropType)} (${plan.area} ${plan.areaUnit})`;
        summaryTableHtml += `<th colspan="3" style="text-align: center;">${header}</th>`;
    });
    summaryTableHtml += `<th colspan="2" style="text-align: center;">${t('total')}</th>`;
    summaryTableHtml += '</tr><tr>';
    plansToDownload.forEach(() => {
        summaryTableHtml += `<th>${t('applicationDate')}</th>`;
        summaryTableHtml += `<th>${t('rate')}</th>`;
        summaryTableHtml += `<th>${t('unitOfMeasure')}</th>`;
    });
    summaryTableHtml += `<th>${t('rate')}</th>`;
    summaryTableHtml += `<th>${t('unitOfMeasure')}</th>`;
    summaryTableHtml += '</tr></thead><tbody>';

    const sortedProductNames = Array.from(allProducts.keys()).sort();

    sortedProductNames.forEach(productName => {
        const entry = allProducts.get(productName);
        if (!entry) return;

        summaryTableHtml += `<tr><td>${productName}</td>`;
        
        // --- Total calculation for this product row ---
        let totalRowAmount = 0;
        let totalRowUnit = ''; // 'g' or 'ml'
        
        Object.values(entry.applications).forEach(planApplications => {
            planApplications.forEach(app => {
                if (app.numericAmount) {
                    if (!totalRowUnit) {
                        totalRowUnit = ['g', 'kg'].includes(app.numericAmount.unit) ? 'g' : 'ml';
                    }
                    let valueInBaseUnit = app.numericAmount.value;
                    if (app.numericAmount.unit === 'kg' || app.numericAmount.unit === 'l') {
                        valueInBaseUnit *= 1000;
                    }
                    totalRowAmount += valueInBaseUnit;
                }
            });
        });
        // --- End Total calculation ---

        // Now build the cells for each plan
        plansToDownload.forEach(plan => {
            const applications = entry.applications[plan.id];
            if (applications && applications.length > 0) {
                 const processedApps = applications.map(app => {
                    let numericAmount = app.numericAmount;
                    if (numericAmount && plan.plotType === 'field') {
                        if (numericAmount.unit === 'g') {
                            return { date: app.date, value: numericAmount.value / 1000, unit: 'кг' };
                        } else if (numericAmount.unit === 'ml') {
                            return { date: app.date, value: numericAmount.value / 1000, unit: 'л' };
                        }
                    }
                    // For home plots, keep g/ml as is for clarity with small values
                    if (numericAmount && (numericAmount.unit === 'g' || numericAmount.unit === 'ml')) {
                         return { date: app.date, value: numericAmount.value, unit: numericAmount.unit === 'g' ? 'г' : 'мл' };
                    }
                    return numericAmount ? { date: app.date, ...numericAmount } : { date: app.date, value: null, unit: null };
                });

                const dates = processedApps.map(app => app.date).join('<br>');
                const norms = processedApps.map(app => 
                    app.value !== null
                    ? app.value.toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 3 })
                    : '-'
                ).join('<br>');
                const units = processedApps.map(app => app.unit || '-').join('<br>');

                summaryTableHtml += `<td>${dates}</td>`;
                summaryTableHtml += `<td>${norms}</td>`;
                summaryTableHtml += `<td>${units}</td>`;
            } else {
                summaryTableHtml += `<td>-</td><td>-</td><td>-</td>`;
            }
        });

        // Add the total cells
        if (totalRowAmount > 0) {
             let finalValue = totalRowAmount;
            let finalUnitKey = totalRowUnit;
            let finalUnitDisplay = finalUnitKey === 'g' ? t('g') : t('ml');

            if (finalUnitKey === 'g' && finalValue >= 1000) {
                finalValue /= 1000;
                finalUnitDisplay = t('kg');
            } else if (finalUnitKey === 'ml' && finalValue >= 1000) {
                finalValue /= 1000;
                finalUnitDisplay = t('l');
            }
            
            summaryTableHtml += `<td><b>${finalValue.toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</b></td>`;
            summaryTableHtml += `<td><b>${finalUnitDisplay}</b></td>`;
        } else {
            summaryTableHtml += `<td>-</td><td>-</td>`;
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
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; mso-number-format:"\\@"; vertical-align: top; }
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
    link.download = 'protection_plan_summary.xlsx';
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
                <>
                    <div className="flex items-center justify-between p-2 bg-gray-100 rounded-md sticky top-0 z-10">
                        <div className="flex items-center">
                            <input
                                type="checkbox"
                                id="select-all-plans"
                                checked={selectedPlanIds.size === savedPlans.length && savedPlans.length > 0}
                                onChange={handleToggleSelectAll}
                                className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <label htmlFor="select-all-plans" className="ml-2 font-semibold text-gray-700 cursor-pointer">
                                {t('selectAll')}
                            </label>
                        </div>
                        <span className="text-sm text-gray-600">
                            {t('selectedForDownload', { count: selectedPlanIds.size, total: savedPlans.length })}
                        </span>
                    </div>
                    {savedPlans.map(planData => (
                        <div key={planData.id} className="flex items-start gap-2 pt-2">
                             <input
                                type="checkbox"
                                checked={selectedPlanIds.has(planData.id)}
                                onChange={() => handleToggleSelection(planData.id)}
                                className="h-5 w-5 mt-3 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
                                aria-label={`${t('select')} ${t(planData.cropType)}`}
                            />
                            <div className="flex-grow">
                                <SinglePlanView planData={planData} />
                            </div>
                            <button
                                onClick={() => onDeletePlan(planData.id)}
                                className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-full mt-1 shrink-0 has-tooltip"
                                aria-label={t('delete')}
                            >
                                <TrashIcon className="h-5 w-5" />
                                <span role="tooltip" className="tooltip font-normal">{t('tooltipDelete')}</span>
                            </button>
                        </div>
                    ))}
                </>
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
                onClick={handleDownload}
                disabled={selectedPlanIds.size === 0}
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