
import React, { useState, useEffect, useRef } from 'react';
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
  onImportProfile: (plans: SavedPlan[]) => void;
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
    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm">
      <button 
        className="w-full flex justify-between items-center p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
      >
        <div className="flex flex-col items-start">
            <span className="font-bold text-gray-800 text-left text-lg">
              {t(planData.cropType)}
            </span>
            <span className="text-xs text-gray-500 font-medium">
                {planData.fieldName ? `${planData.fieldName} • ` : ''}{planData.area} {planData.areaUnit}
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
                        <div className="font-semibold text-gray-900">{displayName}</div>
                        <div className="text-gray-500 text-xs">{secondaryName}</div>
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

const ConsolidatedResultsModal: React.FC<ConsolidatedResultsModalProps> = ({ isOpen, onClose, savedPlans, onDeletePlan, onLoadPlan, onImportProfile }) => {
  const { t, language } = useTranslation();
  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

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

    const fontStyle = "font-family: Arial, Helvetica, sans-serif;";
    const tableStyle = "border-collapse: collapse; width: 100%; border: 1px solid #000000;";
    const cellStyle = "border: 1px solid #000000; padding: 8px;";

    let tablesHtml = `
      <h1 style="color: #1e3a8a; ${fontStyle}">${t('xlsSummaryTitle')}</h1>
      <p style="color: #666; ${fontStyle}">Дата створення: ${new Date().toLocaleDateString('uk-UA')}</p>
    `;

    // 1. ПЕРЕЛІК КУЛЬТУР ТА ПЛОЩ
    tablesHtml += `
      <h2 style="color: #15803d; ${fontStyle}">1. Об'єкти розрахунку</h2>
      <table border="1" cellpadding="8" cellspacing="0" style="${tableStyle} ${fontStyle} margin-bottom: 20px;">
        <tr bgcolor="#f1f5f9">
          <th align="left" style="${cellStyle}"><b>${t('cropSelectorTitle')}</b></th>
          <th align="left" style="${cellStyle}"><b>${t('fieldNameLabel')}</b></th>
          <th align="left" style="${cellStyle}"><b>${t('areaLabel')}</b></th>
        </tr>
        ${plansToDownload.map(plan => `
          <tr>
            <td style="${cellStyle}">${t(plan.cropType)}</td>
            <td style="${cellStyle}">${plan.fieldName || '-'}</td>
            <td style="${cellStyle}">${plan.area} ${plan.areaUnit}</td>
          </tr>
        `).join('')}
      </table>
    `;

    // РОЗРАХУНОК ДЛЯ ПІДСУМКІВ
    const productTotals = new Map<string, { product: Product; total: number; unit: string }>();
    const applicationsWithDates: any[] = [];

    plansToDownload.forEach(plan => {
      plan.plan.forEach((treatment, treatmentIndex) => {
        if (!treatment) return;
        
        if (plan.sowingDate && treatment.treatmentNumber > 0) {
            const date = new Date(plan.sowingDate);
            let daysToAdd = treatmentIndex < 3 ? 10 * (treatmentIndex + 1) : 30 + (treatmentIndex - 2) * 7;
            date.setDate(date.getDate() + daysToAdd);
            treatment.products.forEach(p => {
               const numeric = getNumericAmountForArea(plan.plotType === 'home' ? p.rateHome || '' : p.rateField || '', plan.area, plan.plotType);
               if (numeric) applicationsWithDates.push({ product: p, date, numeric });
            });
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
            else productTotals.set(key, { product: p, total: val, unit });
          }
        });
      });
    });

    // 2. ЗАГАЛЬНА ПОТРЕБА
    tablesHtml += `
      <h2 style="color: #15803d; ${fontStyle}">2. Загальна потреба в препаратах</h2>
      <table border="1" cellpadding="8" cellspacing="0" style="${tableStyle} ${fontStyle} margin-bottom: 20px;">
        <tr bgcolor="#dcfce7">
          <th align="left" style="${cellStyle}"><b>${t('products')}</b></th>
          <th align="left" style="${cellStyle}"><b>${t('total')}</b></th>
        </tr>
        ${Array.from(productTotals.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([name, data]) => `
          <tr>
            <td style="${cellStyle}"><b>${name}</b> <br/><small style="color: #666">(${data.product.activeIngredient})</small></td>
            <td style="${cellStyle} color: #15803d; font-weight: bold;">${formatAmount(data.total, data.unit, language)}</td>
          </tr>
        `).join('')}
      </table>
    `;

    // 3. ПОМІСЯЧНА ПОТРЕБА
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
          <h2 style="color: #15803d; ${fontStyle}">3. Помісячний графік закупівлі</h2>
          <table border="1" cellpadding="8" cellspacing="0" style="${tableStyle} ${fontStyle} margin-bottom: 20px;">
            <tr bgcolor="#fef9c3">
              <th align="left" style="${cellStyle}"><b>${t('products')}</b></th>
              ${sortedMonths.map(m => {
                const [y, mm] = m.split('-');
                const monthName = new Date(parseInt(y), parseInt(mm)-1).toLocaleString('uk-UA', { month: 'long' });
                return `<th style="${cellStyle}"><b>${monthName.charAt(0).toUpperCase() + monthName.slice(1)}</b></th>`;
              }).join('')}
            </tr>
            ${Array.from(monthlyMap.entries()).sort((a,b) => a[0].localeCompare(b[0])).map(([pName, mData]) => `
              <tr>
                <td style="${cellStyle}">${pName}</td>
                ${sortedMonths.map(m => {
                  const val = mData.get(m) || 0;
                  return `<td align="center" style="${cellStyle}">${val > 0 ? formatAmount(val, productUnits.get(pName)!, language) : '-'}</td>`;
                }).join('')}
              </tr>
            `).join('')}
          </table>
        `;
    }

    // 4. ДЕТАЛЬНІ ПЛАНИ
    tablesHtml += `<h2 style="color: #1e3a8a; ${fontStyle}">4. Детальні плани по культурах</h2>`;
    plansToDownload.forEach(plan => {
      const showDates = !!plan.sowingDate && language === 'uk';
      tablesHtml += `
        <div style="margin-bottom: 40px; border-top: 2px solid #1e3a8a; padding-top: 10px;">
          <table border="1" cellpadding="8" cellspacing="0" style="${tableStyle} ${fontStyle}">
            <tr bgcolor="#eff6ff">
              <td colspan="${showDates ? 5 : 4}" style="${cellStyle} font-size: 16px; font-weight: bold; color: #1e3a8a;">
                ${t(plan.cropType)} ${plan.fieldName ? ` - ${plan.fieldName}` : ''} (${plan.area} ${plan.areaUnit})
              </td>
            </tr>
            <tr bgcolor="#f8fafc">
              <th width="50" style="${cellStyle}">№</th>
              ${showDates ? `<th style="${cellStyle}">${t('applicationDate')}</th>` : ''}
              <th style="${cellStyle}">${t('products')}</th>
              <th style="${cellStyle}">${t('rate')}</th>
              <th style="${cellStyle}">${t('amountPerArea')}</th>
            </tr>
            ${plan.plan.map((tr, trIdx) => {
              const dateStr = showDates && tr.treatmentNumber > 0 ? calculateTreatmentDate(plan.sowingDate!, trIdx) : '';
              let label = tr.treatmentNumber.toString();
              if (tr.treatmentNumber === -1) label = (plan.cropType === CropType.Beet || plan.cropType === CropType.Carrot) ? t('stageSoilApplication') : t('stageSeedling');
              if (tr.treatmentNumber === 0) label = t('stageFertigation');

              return tr.products.map((p, pIdx) => `
                <tr>
                  ${pIdx === 0 ? `<td rowspan="${tr.products.length}" align="center" style="${cellStyle} font-weight: bold;">${label}</td>` : ''}
                  ${pIdx === 0 && showDates ? `<td rowspan="${tr.products.length}" align="center" style="${cellStyle}">${dateStr}</td>` : ''}
                  <td style="${cellStyle}"><b>${p.productName}</b><br/><small style="color: #666">(${p.activeIngredient})</small></td>
                  <td style="${cellStyle}">${localizeRate(plan.plotType === 'home' ? p.rateHome : p.rateField, language)}</td>
                  <td style="${cellStyle} font-weight: bold; color: #15803d;">${calculateAmountForArea(plan.plotType === 'home' ? p.rateHome || '' : p.rateField || '', plan.area, plan.plotType, language)}</td>
                </tr>
              `).join('');
            }).join('')}
          </table>
        </div>
      `;
    });

    const finalHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="UTF-8">
        <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Звіт агронома</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        <title>Звіт агронома</title>
        <style>
          @media print { .no-print { display: none; } }
          body { margin: 20px; background: #fff; font-family: Arial, Helvetica, sans-serif; }
          .container { max-width: 1000px; margin: 0 auto; }
          table { font-family: Arial, Helvetica, sans-serif; border-collapse: collapse; width: 100%; border: 1px solid #000; }
          th, td { border: 1px solid #000; }
        </style>
      </head>
      <body>
        <div class="no-print" style="background: #f0fdf4; padding: 15px; border-radius: 8px; margin-bottom: 20px; border: 1px solid #bbf7d0; font-family: Arial, sans-serif;">
          <p style="margin: 0 0 10px 0;"><b>Порада:</b> Файл у форматі .html гарантовано відкривається на iPhone. Excel також відкриє його як повноцінну таблицю з усіма даними.</p>
          <button onclick="window.print()" style="padding: 10px 20px; background: #15803d; color: white; border: none; border-radius: 5px; cursor: pointer; font-weight: bold;">ДРУКУВАТИ / ЗБЕРЕГТИ В PDF</button>
        </div>
        <div class="container">
          ${tablesHtml}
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
                <h2 className="text-2xl font-bold text-blue-800">{t('savedCalculations')}</h2>
                <p className="text-xs text-gray-500 mt-1">Виберіть розрахунки для вивантаження у спільний звіт.</p>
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
                    {savedPlans.map(planData => (
                        <div key={planData.id} className="flex items-start gap-2 pt-2 animate-fade-in-up">
                             <input
                                type="checkbox"
                                checked={selectedPlanIds.has(planData.id)}
                                onChange={() => handleToggleSelection(planData.id)}
                                className="h-5 w-5 mt-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
                                aria-label={`${t('select')} ${t(planData.cropType)}`}
                            />
                            <div className="flex-grow">
                                <SinglePlanView planData={planData} />
                            </div>
                            <div className="flex flex-col gap-1 mt-1">
                                <button
                                    onClick={() => onLoadPlan(planData)}
                                    className="p-2.5 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded-full has-tooltip transition-all"
                                    aria-label={t('openInBuilder')}
                                >
                                    <ExternalLinkIcon className="h-5 w-5" />
                                    <span role="tooltip" className="tooltip font-normal">{t('openInBuilder')}</span>
                                </button>
                                <button
                                    onClick={() => onDeletePlan(planData.id)}
                                    className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full has-tooltip transition-all"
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
                <div className="flex flex-col items-center justify-center py-16 opacity-60">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 text-gray-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                    </svg>
                    <p className="text-center text-gray-500">{t('noSavedCalculations')}</p>
                </div>
            )}
        </div>

        <div className="mt-6 pt-4 border-t flex flex-col sm:flex-row justify-between items-center gap-4">
            <button 
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-6 py-2.5 bg-gray-100 text-gray-700 font-semibold rounded-lg hover:bg-gray-200 transition-colors"
            >
                {t('close')}
            </button>
            <button 
                type="button"
                onClick={handleDownload}
                disabled={selectedPlanIds.size === 0}
                className="w-full sm:w-auto px-8 py-2.5 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-all disabled:bg-gray-300 disabled:shadow-none shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
            >
                СКАЧАТИ ЗВІТ (HTML/EXCEL)
            </button>
        </div>
      </div>
    </div>
  );
};

export default ConsolidatedResultsModal;
