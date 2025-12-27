
import React, { useState, useEffect } from 'react';
import { SavedPlan, Product, CropType } from '../types';
import { calculateAmountForArea, getNumericAmountForArea, localizeRate, formatAmount } from '../services/calculationService';
import { useTranslation } from '../contexts/LanguageContext';

const TrashIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
);

const ExternalLinkIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
    </svg>
);

interface ConsolidatedResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedPlans: SavedPlan[];
  onDeletePlan: (planId: string) => void;
  onLoadPlan: (plan: SavedPlan) => void;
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
  const [isExpanded, setIsExpanded] = useState(false);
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
          {planData.fieldName || t(planData.cropType)} - {planData.area} {planData.areaUnit}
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
                 const treatmentDateStr = showDateColumn && treatment.treatmentNumber > 0 ? calculateTreatmentDate(planData.sowingDate!, treatmentIndex) : '';
                 
                 let treatmentLabel: React.ReactNode = treatment.treatmentNumber;
                 if (treatment.treatmentNumber === -1) {
                     if (planData.cropType === CropType.Beet || planData.cropType === CropType.Carrot) {
                         treatmentLabel = <span className="font-bold text-orange-700">{t('stageSoilApplication')}</span>;
                     } else {
                         treatmentLabel = <span className="font-bold text-green-700">{t('stageSeedling')}</span>;
                     }
                 } else if (treatment.treatmentNumber === 0) {
                     treatmentLabel = <span className="font-bold text-blue-700">{t('stageFertigation')}</span>;
                 }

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
                          {treatmentLabel}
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

const ConsolidatedResultsModal: React.FC<ConsolidatedResultsModalProps> = ({ isOpen, onClose, savedPlans, onDeletePlan, onLoadPlan }) => {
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

    let detailedPlansHtml = '';
    plansToDownload.forEach(plan => {
        const showDateColumn = !!plan.sowingDate && language === 'uk';
        const planTitle = plan.fieldName ? `${plan.fieldName} (${t(plan.cropType)})` : `${t('resultsIntegrated')} ${t(plan.cropType)}`;
        detailedPlansHtml += `<h3>${planTitle} - ${plan.area} ${plan.areaUnit}</h3>`;
        detailedPlansHtml += '<table border="1"><thead><tr>';
        detailedPlansHtml += `<th>№</th>`;
        if (showDateColumn) {
          detailedPlansHtml += `<th>${t('applicationDate')}</th>`;
        }
        detailedPlansHtml += `<th>${t('products')}</th><th>${t('rate')}</th><th>${t('amountPerArea')}</th>`;
        detailedPlansHtml += '</tr></thead><tbody>';

        plan.plan.forEach((treatment, treatmentIndex) => {
            const treatmentDateStr = showDateColumn && treatment.treatmentNumber > 0 ? calculateTreatmentDate(plan.sowingDate!, treatmentIndex) : '';
            
            let treatmentLabel = treatment.treatmentNumber.toString();
            if (treatment.treatmentNumber === -1) {
                if (plan.cropType === CropType.Beet || plan.cropType === CropType.Carrot) {
                    treatmentLabel = t('stageSoilApplication');
                } else {
                    treatmentLabel = t('stageSeedling');
                }
            }
            if (treatment.treatmentNumber === 0) treatmentLabel = t('stageFertigation');

            if (treatment.products.length === 0) {
                const colspan = showDateColumn ? 4 : 3;
                detailedPlansHtml += `<tr><td>${treatmentLabel}</td><td colspan="${colspan}">-</td></tr>`;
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
                        detailedPlansHtml += `<td rowspan="${treatment.products.length}">${treatmentLabel}</td>`;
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
    
    interface FlatApplication {
        product: Product;
        date: Date | null;
        dateString: string;
        amount: string;
        numericAmount: { value: number; unit: string } | null;
        cropInfo: string;
    }

    const flatApplications: FlatApplication[] = [];

    plansToDownload.forEach(plan => {
        plan.plan.forEach((treatment, treatmentIndex) => {
            let date: Date | null = plan.sowingDate ? new Date(plan.sowingDate) : null;
            let dateString: string;

            if (date && treatment.treatmentNumber > 0) {
                const treatmentDate = new Date(date.valueOf());
                let daysToAdd = 0;
                if (treatmentIndex < 3) {
                    daysToAdd = 10 * (treatmentIndex + 1);
                } else {
                    daysToAdd = 30 + (treatmentIndex - 2) * 7;
                }
                treatmentDate.setDate(treatmentDate.getDate() + daysToAdd);
                dateString = treatmentDate.toLocaleDateString('uk-UA');
                date = treatmentDate;
            } else {
                if (treatment.treatmentNumber === -1) {
                    if (plan.cropType === CropType.Beet || plan.cropType === CropType.Carrot) {
                        dateString = t('stageSoilApplication');
                    } else {
                        dateString = t('stageSeedling');
                    }
                }
                else if (treatment.treatmentNumber === 0) dateString = t('stageFertigation');
                else dateString = t('treatment', { number: treatment.treatmentNumber });
            }
            
            treatment.products.forEach(p => {
                const rate = plan.plotType === 'home' ? p.rateHome : p.rateField;
                const amount = calculateAmountForArea(rate || '', plan.area, plan.plotType, language);
                const numericAmount = getNumericAmountForArea(rate || '', plan.area, plan.plotType);
                
                flatApplications.push({
                    product: p,
                    date: date,
                    dateString: dateString,
                    amount: amount,
                    numericAmount: numericAmount,
                    cropInfo: `${plan.fieldName || t(plan.cropType)} (${plan.area} ${plan.areaUnit})`
                });
            });
        });
    });

    flatApplications.sort((a, b) => {
        if (a.date && b.date) {
            return a.date.getTime() - b.date.getTime();
        }
        if (a.date) return -1;
        if (b.date) return 1;
        return a.dateString.localeCompare(b.dateString);
    });

    let summaryTableHtml = `<br/><hr/><br/><h2>${t('xlsSummaryTitle')}</h2>`;
    summaryTableHtml += `<h3>${t('chronologicalApplicationSchedule')}</h3>`;
    summaryTableHtml += '<table border="1"><thead><tr>';
    summaryTableHtml += `<th>${t('products')}</th>`;
    summaryTableHtml += `<th>${t('applicationDate')}</th>`;
    summaryTableHtml += `<th>${t('amountPerArea')}</th>`;
    summaryTableHtml += `<th>${t('cropSelectorTitle')}</th>`;
    summaryTableHtml += '</tr></thead><tbody>';

    flatApplications.forEach(app => {
        const isUkrainian = language === 'uk';
        const displayName = isUkrainian ? app.product.productName : (app.product.activeIngredientEN || app.product.activeIngredient);
        const secondaryName = isUkrainian ? `(${app.product.activeIngredient})` : '';
        const amountValue = app.numericAmount ? app.numericAmount.value.toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 3 }) : '-';

        summaryTableHtml += '<tr>';
        summaryTableHtml += `<td>${displayName} ${secondaryName}</td>`;
        summaryTableHtml += `<td>${app.dateString}</td>`;
        summaryTableHtml += `<td>${amountValue}</td>`;
        summaryTableHtml += `<td>${app.cropInfo}</td>`;
        summaryTableHtml += '</tr>';
    });
    summaryTableHtml += '</tbody></table>';

    const productTotals = new Map<string, { product: Product; total: number; unit: string }>();

    flatApplications.forEach(app => {
        if (app.numericAmount) {
            let baseValue = app.numericAmount.value;
            let baseUnit = app.numericAmount.unit;
            if (baseUnit === 'kg') { baseValue *= 1000; baseUnit = 'g'; }
            if (baseUnit === 'l') { baseValue *= 1000; baseUnit = 'ml'; }

            if (productTotals.has(app.product.productName)) {
                productTotals.get(app.product.productName)!.total += baseValue;
            } else {
                productTotals.set(app.product.productName, { product: app.product, total: baseValue, unit: baseUnit });
            }
        }
    });

    summaryTableHtml += `<br/><h3>${t('totalProductRequirements')}</h3>`;
    summaryTableHtml += '<table border="1"><thead><tr>';
    summaryTableHtml += `<th>${t('products')}</th>`;
    summaryTableHtml += `<th>${t('total')}</th>`;
    summaryTableHtml += '</tr></thead><tbody>';
    
    const sortedTotals = Array.from(productTotals.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    sortedTotals.forEach(([productName, data]) => {
        const { product, total, unit } = data;
        const isUkrainian = language === 'uk';
        const displayName = isUkrainian ? productName : (product.activeIngredientEN || product.activeIngredient);
        const secondaryName = isUkrainian ? `(${product.activeIngredient})` : '';
        summaryTableHtml += `<tr><td>${displayName} ${secondaryName}</td><td>${formatAmount(total, unit, language)}</td></tr>`;
    });
    summaryTableHtml += '</tbody></table>';

    const applicationsWithDates = flatApplications.filter(app => app.date && app.numericAmount);
    if (applicationsWithDates.length > 0) {
        const monthlyTotals = new Map<string, { product: Product; unit: 'g' | 'ml'; monthlyAmounts: Map<string, number> }>();
        const monthSet = new Set<string>();

        applicationsWithDates.forEach(app => {
            if (!app.date || !app.numericAmount) return;

            const year = app.date.getFullYear();
            const month = app.date.getMonth() + 1;
            const monthKey = `${year}-${month.toString().padStart(2, '0')}`;
            monthSet.add(monthKey);

            let baseValue = app.numericAmount.value;
            let baseUnit = app.numericAmount.unit.toLowerCase();
            if (baseUnit === 'kg') { baseValue *= 1000; baseUnit = 'g'; }
            if (baseUnit === 'l') { baseValue *= 1000; baseUnit = 'ml'; }

            if (baseUnit !== 'g' && baseUnit !== 'ml') return;

            const productName = app.product.productName;

            if (!monthlyTotals.has(productName)) {
                monthlyTotals.set(productName, {
                    product: app.product,
                    unit: baseUnit as 'g' | 'ml',
                    monthlyAmounts: new Map<string, number>()
                });
            }

            const productData = monthlyTotals.get(productName)!;
            const currentMonthTotal = productData.monthlyAmounts.get(monthKey) || 0;
            productData.monthlyAmounts.set(monthKey, currentMonthTotal + baseValue);
        });

        const sortedMonths = Array.from(monthSet).sort();
        const sortedProducts = Array.from(monthlyTotals.entries()).sort((a, b) => a[0].localeCompare(b[0]));
        
        summaryTableHtml += `<br/><h3>${t('monthlyProductRequirements')}</h3>`;
        summaryTableHtml += '<table border="1"><thead><tr>';
        summaryTableHtml += `<th>${t('products')}</th>`;
        
        sortedMonths.forEach(monthKey => {
            const [year, month] = monthKey.split('-');
            const date = new Date(parseInt(year), parseInt(month) - 1);
            const monthName = date.toLocaleString('uk-UA', { month: 'long', year: 'numeric' });
            summaryTableHtml += `<th>${monthName}</th>`;
        });
        summaryTableHtml += '</tr></thead><tbody>';

        sortedProducts.forEach(([productName, data]) => {
            const { product, unit, monthlyAmounts } = data;
            const isUkrainian = language === 'uk';
            const displayName = isUkrainian ? productName : (product.activeIngredientEN || product.activeIngredient);
            const secondaryName = isUkrainian ? `(${product.activeIngredient})` : '';

            summaryTableHtml += `<tr><td>${displayName} ${secondaryName}</td>`;
            sortedMonths.forEach(monthKey => {
                const total = monthlyAmounts.get(monthKey) || 0;
                summaryTableHtml += `<td>${total > 0 ? formatAmount(total, unit, language) : '-'}</td>`;
            });
            summaryTableHtml += '</tr>';
        });

        summaryTableHtml += '</tbody></table>';
    }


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
                            <div className="flex flex-col gap-2 mt-1">
                                <button
                                    onClick={() => onLoadPlan(planData)}
                                    className="p-2 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded-full has-tooltip"
                                    aria-label={t('openInBuilder')}
                                >
                                    <ExternalLinkIcon className="h-5 w-5" />
                                    <span role="tooltip" className="tooltip font-normal">{t('openInBuilder')}</span>
                                </button>
                                <button
                                    onClick={() => onDeletePlan(planData.id)}
                                    className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-full has-tooltip"
                                    aria-label={t('delete')}
                                >
                                    <TrashIcon className="h-5 w-5" />
                                    <span role="tooltip" className="tooltip font-normal">{t('tooltipDelete')}</span>
                                </button>
                            </div>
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
