
import React, { useState, useEffect, useRef } from 'react';
import { SavedPlan, Product, CropType, ProductPriceEntry } from '../types';
import { calculateAmountForArea, getNumericAmountForArea, localizeRate, formatAmount } from '../services/calculationService';
import { useTranslation } from '../contexts/LanguageContext';
import { getManufacturer } from '../data/manufacturers';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import {
  getCumulativeTreatmentDate,
  getSeedlingOffsetDays,
} from '../services/weeklyScheduleService';
import { calculatePlanCostReport, formatMoney } from '../services/priceCalculationService';
import ConfirmDeletePlanModal from './ConfirmDeletePlanModal';
import CollapsibleInfo from './CollapsibleInfo';

const TrashIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
);

const LockClosedIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
    </svg>
);

const LockOpenIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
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
  productPrices?: ProductPriceEntry[];
  onDeletePlan: (planId: string) => Promise<void> | void;
  onTogglePlanLock?: (planId: string, isLocked: boolean) => Promise<void> | void;
  onLoadPlan: (plan: SavedPlan) => void;
  onImportProfile: (plans: SavedPlan[]) => void;
  onOpenAnalytics?: () => void;
}

const SinglePlanView: React.FC<{ planData: SavedPlan; productPrices?: ProductPriceEntry[] }> = ({ planData, productPrices = [] }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { t, language } = useTranslation();
  const showDateColumn = !!planData.sowingDate && language === 'uk';
  const costReport = calculatePlanCostReport(planData.plan, planData.plotType, planData.area, productPrices);

  const calculateCumulativeDate = (baseDateString: string, currentIdx: number): string => {
    const date = getCumulativeTreatmentDate(baseDateString, planData.plan, currentIdx, planData.cropType);
    if (!date) return '';
    return date.toLocaleDateString('uk-UA');
  };

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm">
      <button 
        className="w-full flex justify-between items-center p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
      >
        <div className="flex flex-col items-start">
            <span className="font-bold text-gray-800 text-left text-lg">
              {t(planData.cropType)} {planData.hybridName ? `(${planData.hybridName})` : ''}
            </span>
            <span className="text-xs text-gray-500 font-medium">
                {planData.fieldName ? `${planData.fieldName} • ` : ''}{planData.area} {planData.areaUnit}
                {costReport.uniquePricedProducts > 0 && !costReport.mixedCurrencies
                  ? ` • ≈ ${formatMoney(costReport.totalCost, costReport.primaryCurrency, language)}`
                  : ''}
            </span>
        </div>
        <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 text-gray-400 transition-transform flex-shrink-0 ${isExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isExpanded && (
        <div className="p-3 text-sm animate-fade-in-down overflow-x-auto bg-white border-t">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">№</th>
                {showDateColumn && <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('applicationDate')}</th>}
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('products')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('rate')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('amountPerArea')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {planData.plan.map((treatment, treatmentIndex) => {
                 if (!treatment) return null;
                 const products = treatment.products || [];
                 const treatmentDateStr = showDateColumn ? calculateCumulativeDate(planData.sowingDate!, treatmentIndex) : '';
                 
                 let treatmentLabel: React.ReactNode = treatment.treatmentNumber;
                 if (treatment.treatmentNumber === -1) {
                     if (planData.cropType === CropType.Beet || planData.cropType === CropType.Carrot || planData.cropType === CropType.Corn) {
                         treatmentLabel = <span className="font-bold text-orange-700">{t('stageSoilApplication')}</span>;
                     } else if (planData.cropType === CropType.Potato) {
                         treatmentLabel = <span className="font-bold text-indigo-700">{t('stageTuberTreatment')}</span>;
                     } else {
                         const seedlingOffset = getSeedlingOffsetDays(treatment, planData.cropType);
                         treatmentLabel = (
                           <span className="inline-flex flex-col">
                             <span className="font-bold text-green-700">{t('stageSeedling')}</span>
                             <span className="text-[11px] font-medium text-emerald-700 tabular-nums">
                               {t('seedlingDaysBeforePlanting', { days: seedlingOffset })}
                             </span>
                           </span>
                         );
                     }
                 } else if (treatment.treatmentNumber === 0) {
                     treatmentLabel = <span className="font-bold text-blue-700">{t('stageFertigation')}</span>;
                 } else if (treatment.treatmentNumber === -2) {
                     treatmentLabel = <span className="font-bold text-amber-600">{t('stageSoilHerbicide')}</span>;
                 } else if (treatment.treatmentNumber === -3) {
                     treatmentLabel = <span className="font-bold text-amber-800">{t('stagePostEmergenceHerbicide')}</span>;
                 } else if (treatment.treatmentNumber === -4) {
                     treatmentLabel = <span className="font-bold text-rose-700">{t('stageSoilInsecticide')}</span>;
                 }

                if (products.length === 0) {
                   return (
                     <tr key={treatmentIndex}>
                        <td className="px-2 py-2 align-top font-semibold text-gray-800">{treatmentLabel}</td>
                        {showDateColumn && <td className="px-2 py-2 align-top">-</td>}
                        <td colSpan={3} className="px-2 py-2 align-top text-gray-400 italic">-</td>
                     </tr>
                   );
                }

                return products.map((p, productIndex) => {
                  const rate = planData.plotType === 'home' ? p.rateHome : p.rateField;
                  const localizedRate = localizeRate(rate, language);
                  const amount = calculateAmountForArea(rate || '', planData.area, planData.plotType, language);
                  const isUkrainian = language === 'uk';
                  const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                  const secondaryName = isUkrainian ? `(${p.activeIngredient})` : '';
                  const manufacturer = getManufacturer(p.productName);
                  const res = getProductResistanceSummary(p);

                  return (
                    <tr key={`${treatment.treatmentNumber}-${productIndex}`}>
                      {productIndex === 0 && (
                        <td rowSpan={products.length || 1} className="px-2 py-2 align-top font-semibold text-gray-800">
                          {treatmentLabel}
                        </td>
                      )}
                       {productIndex === 0 && showDateColumn && (
                        <td rowSpan={products.length || 1} className="px-2 py-2 align-top whitespace-nowrap">
                          {treatmentDateStr}
                        </td>
                      )}
                      <td className="px-2 py-2 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-gray-900">{displayName}</span>
                          {res.displayBadge && res.system && (
                            <ResistanceClassBadge
                              system={res.system}
                              codes={res.codes}
                              label={res.displayBadge}
                            />
                          )}
                        </div>
                        <div className="text-gray-500 text-xs">{secondaryName}</div>
                        <div className="text-[10px] text-blue-600 font-medium mt-0.5">{manufacturer}</div>
                      </td>
                      <td className="px-2 py-2 align-top whitespace-nowrap text-gray-600">{localizedRate || t('manualReference')}</td>
                      <td className="px-2 py-2 align-top whitespace-nowrap font-bold text-green-700">{amount}</td>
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

const ConsolidatedResultsModal: React.FC<ConsolidatedResultsModalProps> = ({ isOpen, onClose, savedPlans, productPrices = [], onDeletePlan, onTogglePlanLock, onLoadPlan, onImportProfile, onOpenAnalytics }) => {
  const { t, language } = useTranslation();
  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(new Set());
  const [planPendingDelete, setPlanPendingDelete] = useState<SavedPlan | null>(null);
  const [isDeletingPlan, setIsDeletingPlan] = useState(false);
  const [togglingLockPlanId, setTogglingLockPlanId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
        setSelectedPlanIds(new Set(savedPlans.map(p => p.id)));
        setPlanPendingDelete(null);
    }
  }, [isOpen, savedPlans]);

  if (!isOpen) return null;

  const handleRequestDelete = (planData: SavedPlan) => {
    if (planData.isLocked) return;
    setPlanPendingDelete(planData);
  };

  const handleConfirmDelete = async () => {
    if (!planPendingDelete || planPendingDelete.isLocked) return;
    setIsDeletingPlan(true);
    try {
      await onDeletePlan(planPendingDelete.id);
      setPlanPendingDelete(null);
    } finally {
      setIsDeletingPlan(false);
    }
  };

  const handleToggleLock = async (planData: SavedPlan) => {
    if (!onTogglePlanLock) return;
    setTogglingLockPlanId(planData.id);
    try {
      await onTogglePlanLock(planData.id, !planData.isLocked);
    } finally {
      setTogglingLockPlanId(null);
    }
  };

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

  const handleExportProfile = () => {
    if (savedPlans.length === 0) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(savedPlans, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `pesticide_profile_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const handleImportClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target?.result as string);
        if (Array.isArray(importedData)) {
            onImportProfile(importedData);
        } else if (importedData && importedData.plan) {
            onImportProfile([importedData]);
        } else {
            alert(t('importError'));
        }
      } catch (err) {
        alert(t('importError'));
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownload = () => {
    const plansToDownload = savedPlans.filter(p => selectedPlanIds.has(p.id));
    if (plansToDownload.length === 0) return;

    // СТАНДАРТНІ ШРИФТИ ДЛЯ ВСІХ ТАБЛИЦЬ
    const fontStyle = "font-family: Arial, Helvetica, sans-serif;";
    const baseTableFont = "font-size: 13px;";
    const smallTableFont = "font-size: 11px;";
    const tableStyle = `border-collapse: collapse; width: 100%; border: 1.5px solid #334155; ${baseTableFont}`;
    const cellStyle = "border: 1px solid #94a3b8; padding: 8px; vertical-align: top;";
    const headerCellStyle = "border: 1.5px solid #334155; padding: 8px; background-color: #f1f5f9; font-weight: bold; text-align: left;";

    let tablesHtml = `
      <div style="margin-bottom: 30px; border-bottom: 3px solid #15803d; padding-bottom: 20px; ${fontStyle}">
        <table border="0" cellpadding="0" cellspacing="0" style="width: 100%; border: none;">
          <tr>
            <td style="border: none; width: 60%;">
              <h1 style="margin: 0; color: #15803d; font-size: 28px; letter-spacing: -0.5px;">HarvestConsulting</h1>
              <p style="margin: 6px 0 0 0; font-size: 16px; font-weight: bold; color: #1e293b;">Лашин Олександр Володимирович</p>
              <p style="margin: 2px 0 0 0; font-size: 13px; color: #64748b;">Незалежне агрономічне консультування • м. Нова Каховка</p>
            </td>
            <td align="right" style="border: none; width: 40%; vertical-align: top; color: #475569; font-size: 13px;">
              <p style="margin: 0;"><b>Email:</b> <a href="mailto:lashyn.aleksandr@gmail.com" style="color: #15803d; text-decoration: none;">lashyn.aleksandr@gmail.com</a></p>
              <p style="margin: 6px 0 0 0;"><b>Дата створення:</b> ${new Date().toLocaleDateString('uk-UA')}</p>
              <p style="margin: 2px 0 0 0;"><b>Документ:</b> Зведений звіт по ЗЗР</p>
            </td>
          </tr>
        </table>
      </div>

      <h1 style="color: #1e3a8a; font-size: 24px; text-align: center; margin: 30px 0; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; ${fontStyle}">${t('xlsSummaryTitle')}</h1>
    `;

    // 1. ПЕРЕЛІК КУЛЬТУР ТА ПЛОЩ
    tablesHtml += `
      <h2 style="color: #15803d; font-size: 18px; margin-bottom: 15px; ${fontStyle}">1. Об'єкти та площі</h2>
      <table border="1" cellpadding="0" cellspacing="0" style="${tableStyle} ${fontStyle} margin-bottom: 30px;">
        <thead>
          <tr bgcolor="#f1f5f9">
            <th style="${headerCellStyle}">${t('cropSelectorTitle')}</th>
            <th style="${headerCellStyle}">${t('hybridNameLabel')}</th>
            <th style="${headerCellStyle}">${t('fieldNameLabel')}</th>
            <th style="${headerCellStyle}">${t('areaLabel')}</th>
          </tr>
        </thead>
        <tbody>
          ${plansToDownload.map((plan, idx) => `
            <tr ${idx % 2 === 1 ? 'bgcolor="#f8fafc"' : ''}>
              <td style="${cellStyle}"><b>${t(plan.cropType)}</b></td>
              <td style="${cellStyle}">${plan.hybridName || '-'}</td>
              <td style="${cellStyle}">${plan.fieldName || '-'}</td>
              <td style="${cellStyle}">${plan.area} ${plan.areaUnit}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    // РОЗРАХУНОК ДЛЯ ПІДСУМКІВ
    const productTotals = new Map<string, { product: Product; total: number; unit: string; manufacturer: string }>();
    const applicationsWithDates: any[] = [];

    plansToDownload.forEach(plan => {
      plan.plan.forEach((treatment, treatmentIndex) => {
        if (!treatment) return;
        
        if (plan.sowingDate) {
            const date = getCumulativeTreatmentDate(plan.sowingDate, plan.plan, treatmentIndex, plan.cropType);
            if (date) {
              treatment.products.forEach(p => {
                 const numeric = getNumericAmountForArea(plan.plotType === 'home' ? p.rateHome || '' : p.rateField || '', plan.area, plan.plotType);
                 if (numeric) applicationsWithDates.push({ product: p, date, numeric });
              });
            }
        }

        treatment.products.forEach(p => {
          const rate = plan.plotType === 'home' ? p.rateHome : p.rateField;
          const numeric = getNumericAmountForArea(rate || '', plan.area, plan.plotType);
          if (numeric) {
            let val = numeric.value;
            let unit = numeric.unit;
            if (unit === 'kg') { val *= 1000; unit = 'g'; }
            if (unit === 'l') { val *= 1000; unit = 'ml'; }
            const key = p.productName;
            if (productTotals.has(key)) productTotals.get(key)!.total += val;
            else productTotals.set(key, { product: p, total: val, unit, manufacturer: getManufacturer(p.productName) });
          }
        });
      });
    });

    // ГРУПУВАННЯ ПО ФІРМАХ ВИРОБНИКАХ
    const totalsByManufacturer = new Map<string, Array<{ name: string; data: any }>>();
    productTotals.forEach((data, name) => {
        if (!totalsByManufacturer.has(data.manufacturer)) {
            totalsByManufacturer.set(data.manufacturer, []);
        }
        totalsByManufacturer.get(data.manufacturer)!.push({ name, data });
    });

    // 2. ЗАГАЛЬНА ПОТРЕБА
    tablesHtml += `
      <h2 style="color: #15803d; font-size: 18px; margin-bottom: 15px; ${fontStyle}">2. Загальна потреба в препаратах</h2>
      <table border="1" cellpadding="0" cellspacing="0" style="${tableStyle} ${fontStyle} margin-bottom: 30px;">
        <thead>
          <tr bgcolor="#dcfce7">
            <th style="${headerCellStyle} color: #14532d;">${t('products')}</th>
            <th style="${headerCellStyle} color: #14532d; text-align: right;">${t('total')}</th>
          </tr>
        </thead>
        <tbody>
          ${Array.from(totalsByManufacturer.entries()).sort((a,b) => a[0].localeCompare(b[0])).map(([manufacturer, items]) => `
            <tr bgcolor="#f1f5f9">
                <td colspan="2" style="${cellStyle} font-weight: bold; background-color: #f1f5f9; color: #1e3a8a;">
                    ${manufacturer}
                </td>
            </tr>
            ${items.sort((a,b) => a.name.localeCompare(b.name)).map((item, idx) => `
                <tr>
                  <td style="${cellStyle}">
                    <div style="font-weight: bold;">${item.name}</div>
                    <div style="color: #64748b; ${smallTableFont} margin-top: 2px;">Діюча речовина: ${item.data.product.activeIngredient}</div>
                  </td>
                  <td style="${cellStyle} color: #15803d; font-weight: bold; text-align: right; font-size: 14px;">
                    ${formatAmount(item.data.total, item.data.unit, language)}
                  </td>
                </tr>
            `).join('')}
          `).join('')}
        </tbody>
      </table>
    `;

    // 3. ПОМІСЯЧНИЙ ГРАФІК (Тільки якщо є дати)
    if (applicationsWithDates.length > 0) {
        const monthSet = new Set<string>();
        const monthlyMap = new Map<string, Map<string, number>>();
        const productUnits = new Map<string, string>();

        applicationsWithDates.forEach(app => {
            const mKey = `${app.date.getFullYear()}-${(app.date.getMonth() + 1).toString().padStart(2, '0')}`;
            monthSet.add(mKey);
            const pName = app.product.productName;
            let val = app.numeric.value;
            let unit = app.numeric.unit;
            if (unit === 'kg') { val *= 1000; unit = 'g'; }
            if (unit === 'l') { val *= 1000; unit = 'ml'; }
            productUnits.set(pName, unit);
            if (!monthlyMap.has(pName)) monthlyMap.set(pName, new Map());
            const pMap = monthlyMap.get(pName)!;
            pMap.set(mKey, (pMap.get(mKey) || 0) + val);
        });

        const sortedMonths = Array.from(monthSet).sort();
        tablesHtml += `
          <h2 style="color: #15803d; font-size: 18px; margin-bottom: 15px; ${fontStyle}">3. Графік закупівлі за місяцями</h2>
          <table border="1" cellpadding="0" cellspacing="0" style="${tableStyle} ${fontStyle} margin-bottom: 30px;">
            <thead>
              <tr bgcolor="#fef9c3">
                <th style="${headerCellStyle}">${t('products')}</th>
                ${sortedMonths.map(m => {
                  const [y, mm] = m.split('-');
                  const monthName = new Date(parseInt(y), parseInt(mm)-1).toLocaleString('uk-UA', { month: 'long' });
                  return `<th style="${headerCellStyle} text-align: center;">${monthName.charAt(0).toUpperCase() + monthName.slice(1)}</th>`;
                }).join('')}
              </tr>
            </thead>
            <tbody>
              ${Array.from(monthlyMap.entries()).sort((a,b) => a[0].localeCompare(b[0])).map(([pName, mData], idx) => `
                <tr ${idx % 2 === 1 ? 'bgcolor="#fffbeb"' : ''}>
                  <td style="${cellStyle}"><b>${pName}</b></td>
                  ${sortedMonths.map(m => {
                    const val = mData.get(m) || 0;
                    return `<td align="right" style="${cellStyle} ${val > 0 ? 'font-weight: bold; color: #b45309;' : 'color: #cbd5e1;'}">
                      ${val > 0 ? formatAmount(val, productUnits.get(pName)!, language) : '-'}
                    </td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
    }

    // 4. ДЕТАЛЬНІ ПЛАНИ
    tablesHtml += `<h2 style="color: #1e3a8a; font-size: 18px; margin: 40px 0 15px 0; border-top: 1.5px solid #cbd5e1; padding-top: 15px; ${fontStyle}">4. Детальні технологічні карти</h2>`;
    
    plansToDownload.forEach((plan, pIdx) => {
      const showDates = !!plan.sowingDate && language === 'uk';
      tablesHtml += `
        <div style="margin-bottom: 40px; page-break-before: always; ${fontStyle}">
          <table border="1" cellpadding="0" cellspacing="0" style="${tableStyle} ${fontStyle}">
            <thead>
              <tr bgcolor="#eff6ff">
                <th colspan="${showDates ? 5 : 4}" style="${headerCellStyle} font-size: 15px; color: #1e3a8a; text-align: center; border-bottom: 2px solid #1e3a8a;">
                  ${t(plan.cropType)} ${plan.hybridName ? `(${plan.hybridName})` : ''} ${plan.fieldName ? ` - ${plan.fieldName}` : ''} (${plan.area} ${plan.areaUnit})
                </th>
              </tr>
              <tr bgcolor="#f8fafc">
                <th width="40" style="${headerCellStyle} text-align: center;">№</th>
                ${showDates ? `<th width="100" style="${headerCellStyle} text-align: center;">${t('applicationDate')}</th>` : ''}
                <th style="${headerCellStyle}">${t('products')}</th>
                <th width="120" style="${headerCellStyle} text-align: center;">${t('rate')}</th>
                <th width="130" style="${headerCellStyle} text-align: center;">${t('amountPerArea')}</th>
              </tr>
            </thead>
            <tbody>
              ${plan.plan.map((tr, trIdx) => {
                let trDateStr = '';
                if (showDates) {
                    const d = getCumulativeTreatmentDate(plan.sowingDate!, plan.plan, trIdx, plan.cropType);
                    trDateStr = d ? d.toLocaleDateString('uk-UA') : '';
                }

                let label = tr.treatmentNumber.toString();
                if (tr.treatmentNumber === -1) {
                    if (plan.cropType === CropType.Beet || plan.cropType === CropType.Carrot || plan.cropType === CropType.Corn) label = t('stageSoilApplication');
                    else if (plan.cropType === CropType.Potato) label = t('stageTuberTreatment');
                    else label = `${t('stageSeedling')} (${t('seedlingDaysBeforePlanting', { days: getSeedlingOffsetDays(tr, plan.cropType) })})`;
                } else if (tr.treatmentNumber === 0) {
                    label = t('stageFertigation');
                } else if (tr.treatmentNumber === -2) {
                    label = t('stageSoilHerbicide');
                } else if (tr.treatmentNumber === -3) {
                    label = t('stagePostEmergenceHerbicide');
                } else if (tr.treatmentNumber === -4) {
                    label = t('stageSoilInsecticide');
                }

                return tr.products.map((p, productIndex) => {
                  const res = getProductResistanceSummary(p);
                  return `
                  <tr ${trIdx % 2 === 1 ? 'bgcolor="#f8fafc"' : ''}>
                    ${productIndex === 0 ? `<td rowspan="${tr.products.length}" align="center" style="${cellStyle} font-weight: bold; background-color: #f1f5f9;">${label}</td>` : ''}
                    ${productIndex === 0 && showDates ? `<td rowspan="${tr.products.length}" align="center" style="${cellStyle}">${trDateStr}</td>` : ''}
                    <td style="${cellStyle}">
                      <div style="font-weight: bold;">${p.productName}${res.displayBadge ? ` <span style="font-size: 10px; color: ${res.system === 'FRAC' ? '#4338ca' : '#be123c'};">[${res.displayBadge}]</span>` : ''}</div>
                      <div style="color: #64748b; ${smallTableFont}">(${p.activeIngredient})</div>
                      <div style="color: #1e3a8a; font-size: 10px; margin-top: 2px;">${getManufacturer(p.productName)}</div>
                    </td>
                    <td align="center" style="${cellStyle}">${localizeRate(plan.plotType === 'home' ? p.rateHome : p.rateField, language)}</td>
                    <td align="right" style="${cellStyle} font-weight: bold; color: #15803d;">${calculateAmountForArea(plan.plotType === 'home' ? p.rateHome || '' : p.rateField || '', plan.area, plan.plotType, language)}</td>
                  </tr>
                `;
                }).join('');
              }).join('')}
            </tbody>
          </table>
          <p style="${smallTableFont} color: #94a3b8; margin-top: 8px; font-style: italic;">* Технологічна карта сформована автоматично. Перед застосуванням обов'язково перевірте актуальність регламентів на етикетці препарату.</p>
        </div>
      `;
    });

    const finalHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="UTF-8">
        <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Звіт агронома</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        <title>Звіт агронома - HarvestConsulting</title>
        <style>
          @media print { 
            .no-print { display: none !important; }
            body { margin: 0; padding: 0; }
            .container { width: 100%; max-width: none; margin: 0; }
          }
          body { margin: 25px; background: #fff; font-family: Arial, Helvetica, sans-serif; color: #334155; line-height: 1.4; }
          .container { max-width: 1050px; margin: 0 auto; }
          table { font-family: Arial, Helvetica, sans-serif; border-collapse: collapse; width: 100%; }
          th, td { border: 1px solid #94a3b8; }
          a { color: #15803d; }
        </style>
      </head>
      <body>
        <div class="container">
          ${tablesHtml}
          
          <div style="margin-top: 50px; border-top: 1px solid #e2e8f0; padding-top: 15px; text-align: center; color: #94a3b8; font-size: 11px; ${fontStyle}">
            <p>© ${new Date().getFullYear()} HarvestConsulting. Всі права захищено. Сформовано через Систему захисту овочевих культур.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', finalHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agro_report_${new Date().toISOString().slice(0,10)}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
        
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b pb-4">
            <div>
                <h2 className="text-2xl font-bold text-blue-800">{t('savedSystemsBlockTitle')}</h2>
                <CollapsibleInfo variant="inline" className="mt-1" contentClassName="text-xs text-gray-500">
                  <p>Відкривайте збережені системи у конструкторі або обирайте для спільного звіту.</p>
                </CollapsibleInfo>
            </div>
            <div className="flex gap-2">
                 <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileChange} 
                    accept=".json" 
                    className="hidden" 
                />
                <button
                    onClick={handleImportClick}
                    className="flex items-center gap-2 px-4 py-2 bg-white text-indigo-600 font-semibold rounded-lg hover:bg-indigo-50 transition-all border border-indigo-200 text-sm shadow-sm"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                    {t('importFromFile')}
                </button>
                <button
                    onClick={handleExportProfile}
                    disabled={savedPlans.length === 0}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 transition-all text-sm shadow-sm disabled:bg-gray-400"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    {t('exportToFile')}
                </button>
            </div>
        </div>
        
        <div className="flex-grow overflow-y-auto pr-2 space-y-3">
            {savedPlans.length > 0 ? (
                <>
                    <div className="flex items-center justify-between p-3 bg-gray-100 rounded-md sticky top-0 z-10 border border-gray-200 shadow-sm">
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
                        <span className="text-sm font-medium text-gray-600">
                            Обрано: {selectedPlanIds.size}
                        </span>
                    </div>
                    <CollapsibleInfo
                        variant="subtle"
                        tone="emerald"
                        title={
                          <span className="inline-flex items-center gap-1.5">
                            <LockClosedIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{t('planProtectedBadge')}</span>
                          </span>
                        }
                    >
                        <p>{t('planProtectionHint')}</p>
                    </CollapsibleInfo>
                    {savedPlans.map(planData => {
                        const isLocked = Boolean(planData.isLocked);
                        const isTogglingLock = togglingLockPlanId === planData.id;
                        return (
                        <div key={planData.id} className="flex items-start gap-2 pt-2 animate-fade-in-up">
                             <input
                                type="checkbox"
                                checked={selectedPlanIds.has(planData.id)}
                                onChange={() => handleToggleSelection(planData.id)}
                                className="h-5 w-5 mt-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
                                aria-label={`${t('select')} ${t(planData.cropType)}`}
                            />
                            <div className="flex-grow">
                                <SinglePlanView planData={planData} productPrices={productPrices} />
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => onLoadPlan(planData)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-all whitespace-nowrap shrink-0"
                                    aria-label={t('openInBuilder')}
                                    title={t('openInBuilder')}
                                >
                                    <ExternalLinkIcon className="h-4 w-4" />
                                    <span>{t('openInBuilder')}</span>
                                </button>
                                {onTogglePlanLock && (
                                  <button
                                      type="button"
                                      onClick={() => void handleToggleLock(planData)}
                                      disabled={isTogglingLock}
                                      className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap shrink-0 has-tooltip ${
                                        isLocked
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                          : 'bg-white text-gray-500 border-gray-200 hover:text-gray-700 hover:bg-gray-50'
                                      } disabled:opacity-50`}
                                      aria-label={isLocked ? t('planUnlockBtn') : t('planProtectBtn')}
                                  >
                                      {isLocked ? (
                                        <LockClosedIcon className="h-4 w-4 text-emerald-600" />
                                      ) : (
                                        <LockOpenIcon className="h-4 w-4" />
                                      )}
                                      <span className="hidden sm:inline">
                                        {isLocked ? t('planProtectedBadge') : t('planProtectBtn')}
                                      </span>
                                      <span role="tooltip" className="tooltip font-normal">
                                        {isLocked ? t('tooltipUnprotectPlan') : t('tooltipProtectPlan')}
                                      </span>
                                  </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => handleRequestDelete(planData)}
                                    disabled={isLocked}
                                    className={`p-2 rounded-lg has-tooltip transition-all ${
                                      isLocked
                                        ? 'text-gray-300 bg-gray-50 cursor-not-allowed'
                                        : 'text-gray-400 hover:text-red-600 hover:bg-red-50'
                                    }`}
                                    aria-label={isLocked ? t('tooltipDeleteLockedPlan') : t('delete')}
                                >
                                    <TrashIcon className="h-4 w-4" />
                                    <span role="tooltip" className="tooltip font-normal">
                                      {isLocked ? t('tooltipDeleteLockedPlan') : t('tooltipDelete')}
                                    </span>
                                </button>
                            </div>
                        </div>
                        );
                    })}
                </>
            ) : (
                <div className="flex flex-col items-center justify-center py-16 opacity-60">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 text-gray-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                    </svg>
                    <p className="text-center text-gray-500">{t('noSavedCalculations')}</p>
                </div>
            )}
        </div>

        <div className="mt-6 pt-4 border-t flex flex-col sm:flex-row justify-between items-center gap-3">
            <button 
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-5 py-2.5 bg-gray-100 text-gray-700 font-semibold rounded-lg hover:bg-gray-200 transition-colors"
            >
                {t('close')}
            </button>
            <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
                {onOpenAnalytics && savedPlans.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAnalytics();
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-sm whitespace-nowrap"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    <span>{t('analyticsOpenBtn')}</span>
                  </button>
                )}
                <button 
                    type="button"
                    onClick={handleDownload}
                    disabled={selectedPlanIds.size === 0}
                    className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-all disabled:bg-gray-300 disabled:shadow-none shadow-md hover:shadow-lg whitespace-nowrap"
                >
                    СКАЧАТИ ЗВІТ (HTML/EXCEL)
                </button>
            </div>
        </div>
      </div>
      <ConfirmDeletePlanModal
        plan={planPendingDelete}
        isDeleting={isDeletingPlan}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPlanPendingDelete(null)}
      />
    </div>
  );
};

export default ConsolidatedResultsModal;