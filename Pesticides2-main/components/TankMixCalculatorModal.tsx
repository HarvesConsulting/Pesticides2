import React, { useEffect, useMemo, useState } from 'react';
import { PlotType, Product, TankMixCompatibilityDatabase } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  calculateTankMixLoad,
  loadSprayerSettings,
  saveSprayerSettings,
} from '../services/tankMixCalculatorService';
import { analyzePlanCompatibility } from '../services/compatibilityService';

interface TankMixCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  products: Product[];
  area: number;
  plotType: PlotType;
  compatibilityDb: TankMixCompatibilityDatabase;
}

const FIELD_TANK_PRESETS = [600, 1000, 2000, 3000, 4000];
const FIELD_WATER_PRESETS = [200, 250, 300, 400, 500];
const HOME_TANK_PRESETS = [5, 10, 12, 16];
const HOME_WATER_PRESETS = [5, 8, 10];

const TankMixCalculatorModal: React.FC<TankMixCalculatorModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  products,
  area,
  plotType,
  compatibilityDb,
}) => {
  const { language } = useTranslation();
  const isUk = language === 'uk';

  const [tankVolumeInput, setTankVolumeInput] = useState<string>(() =>
    String(loadSprayerSettings(plotType).tankVolumeL)
  );
  const [waterRateInput, setWaterRateInput] = useState<string>(() =>
    String(loadSprayerSettings(plotType).waterRateLPerUnit)
  );
  const [areaInput, setAreaInput] = useState<string>(() =>
    area > 0 ? String(area) : '1'
  );

  useEffect(() => {
    if (!isOpen) return;
    const saved = loadSprayerSettings(plotType);
    setTankVolumeInput(String(saved.tankVolumeL));
    setWaterRateInput(String(saved.waterRateLPerUnit));
    setAreaInput(area > 0 ? String(area) : '1');
  }, [isOpen, plotType, area]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const numericTankL = Math.max(1, Number(tankVolumeInput.replace(',', '.')) || (plotType === 'home' ? 10 : 2000));
  const numericWaterRate = Math.max(1, Number(waterRateInput.replace(',', '.')) || (plotType === 'home' ? 5 : 300));
  const numericArea = Math.max(0.01, Number(areaInput.replace(',', '.')) || 1);

  useEffect(() => {
    if (!isOpen) return;
    const tVal = Number(tankVolumeInput.replace(',', '.'));
    const wVal = Number(waterRateInput.replace(',', '.'));
    if (Number.isFinite(tVal) && tVal > 0 && Number.isFinite(wVal) && wVal > 0) {
      saveSprayerSettings(plotType, { tankVolumeL: tVal, waterRateLPerUnit: wVal });
    }
  }, [isOpen, plotType, tankVolumeInput, waterRateInput]);

  const calc = useMemo(
    () =>
      calculateTankMixLoad({
        products,
        area: numericArea,
        plotType,
        tankVolumeL: numericTankL,
        waterRateLPerUnit: numericWaterRate,
        compatibilityDb,
        language,
      }),
    [products, numericArea, plotType, numericTankL, numericWaterRate, compatibilityDb, language]
  );

  const compatIssues = useMemo(
    () =>
      analyzePlanCompatibility(
        [{ treatmentNumber: 1, interval: 0, products, uncoveredTargets: [] }],
        compatibilityDb
      ).issuesByTreatment[0] || [],
    [products, compatibilityDb]
  );

  if (!isOpen) return null;

  const tankPresets = plotType === 'home' ? HOME_TANK_PRESETS : FIELD_TANK_PRESETS;
  const waterPresets = plotType === 'home' ? HOME_WATER_PRESETS : FIELD_WATER_PRESETS;
  const areaUnitLabel = plotType === 'home' ? (isUk ? 'соток' : 'ares') : isUk ? 'га' : 'ha';
  const waterUnitLabel = plotType === 'home' ? (isUk ? 'л/сотку' : 'L/are') : isUk ? 'л/га' : 'L/ha';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tank-mix-calc-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[1px] p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-teal-50 via-emerald-50/50 to-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-teal-600 text-white shrink-0">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4.5 h-4.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
                  />
                </svg>
              </span>
              <div className="min-w-0">
                <h2
                  id="tank-mix-calc-title"
                  className="text-base sm:text-lg font-bold text-slate-900 truncate"
                >
                  {isUk ? 'Заправка бака та порядок змішування' : 'Sprayer Tank-Mix & Mixing Order'}
                </h2>
                <p className="text-xs text-slate-600 truncate">
                  {title}
                  {subtitle ? ` · ${subtitle}` : ''}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isUk ? 'Закрити' : 'Close'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Controls: Tank size, Water rate, Area */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                {isUk ? 'Об’єм бака обприскувача (л)' : 'Sprayer tank volume (L)'}
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={tankVolumeInput}
                onChange={(e) => setTankVolumeInput(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <div className="flex flex-wrap gap-1">
                {tankPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTankVolumeInput(String(preset))}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors tabular-nums cursor-pointer ${
                      numericTankL === preset
                        ? 'bg-teal-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-teal-50'
                    }`}
                  >
                    {preset} {isUk ? 'л' : 'L'}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                {isUk ? `Норма виливу (${waterUnitLabel})` : `Spray volume (${waterUnitLabel})`}
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={waterRateInput}
                onChange={(e) => setWaterRateInput(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <div className="flex flex-wrap gap-1">
                {waterPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWaterRateInput(String(preset))}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors tabular-nums cursor-pointer ${
                      numericWaterRate === preset
                        ? 'bg-teal-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-teal-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                {isUk ? `Площа обробки (${areaUnitLabel})` : `Spray area (${areaUnitLabel})`}
              </label>
              <input
                type="number"
                min={0.01}
                step="any"
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <p className="text-[11px] text-slate-500 tabular-nums">
                {isUk
                  ? `1 повний бак = ${calc.areaPerFullTank} ${areaUnitLabel}`
                  : `1 full tank = ${calc.areaPerFullTank} ${areaUnitLabel}`}
              </p>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">
                {isUk ? 'Всього води' : 'Total water'}
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {calc.totalWaterL.toLocaleString(isUk ? 'uk-UA' : 'en-US')} {isUk ? 'л' : 'L'}
              </div>
            </div>
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3">
              <div className="text-[11px] font-medium text-teal-800">
                {isUk ? 'Повних баків' : 'Full tanks'}
              </div>
              <div className="text-lg font-bold text-teal-900 mt-0.5">
                {calc.fullTanksCount} × {calc.tankVolumeL} {isUk ? 'л' : 'L'}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              <div className="text-[11px] font-medium text-amber-800">
                {isUk ? 'Неповний бак' : 'Partial tank'}
              </div>
              <div className="text-lg font-bold text-amber-900 mt-0.5">
                {calc.remainderTankWaterL > 0
                  ? `${calc.remainderTankWaterL} ${isUk ? 'л' : 'L'}`
                  : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">
                {isUk ? 'Всього заправок' : 'Total loads'}
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {calc.fullTanksCount + (calc.remainderTankWaterL > 0 ? 1 : 0)}{' '}
                <span className="text-xs font-medium text-slate-500">({calc.exactTanks})</span>
              </div>
            </div>
          </div>

          {/* Compatibility Warnings if any */}
          {compatIssues.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 space-y-1.5">
              <div className="text-xs font-bold text-rose-900">
                {isUk
                  ? 'Увага! Зауваження щодо сумісності бакової суміші:'
                  : 'Warning: Tank-mix compatibility alerts:'}
              </div>
              {compatIssues.map((issue, idx) => (
                <div key={idx} className="text-xs text-rose-800">
                  • <strong>{issue.productAName}</strong> + <strong>{issue.productBName}</strong>:{' '}
                  {issue.note ||
                    (issue.status === 'incompatible'
                      ? isUk
                        ? 'Несумісні — розділіть на різні обробки!'
                        : 'Incompatible — split into separate sprays!'
                      : isUk
                        ? 'Умовно сумісні — зробіть тест на сумісність у банці.'
                        : 'Conditionally compatible — perform a jar test first.')}
                </div>
              ))}
            </div>
          )}

          {/* Ordered WALES Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {isUk
                  ? 'Порядок завантаження препаратів у бак (за формуляціями WALES)'
                  : 'Tank Loading Sequence (by WALES Formulations)'}
              </h3>
              <span className="text-[11px] text-slate-500">
                {isUk
                  ? 'Вода 1/2 бака → 1..N за списком → долити воду до 100%'
                  : 'Fill 1/2 water → add 1..N in order → top up to 100%'}
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full text-xs sm:text-sm bg-white">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5 text-center w-10">#</th>
                    <th className="px-3 py-2.5 text-left">
                      {isUk ? 'Препарат та формуляція' : 'Product & formulation'}
                    </th>
                    <th className="px-3 py-2.5 text-left">{isUk ? 'Норма' : 'Rate'}</th>
                    {calc.fullTanksCount > 0 && (
                      <th className="px-3 py-2.5 text-right text-teal-800">
                        {isUk
                          ? `На 1 повний бак (${calc.tankVolumeL} л)`
                          : `Per full tank (${calc.tankVolumeL} L)`}
                      </th>
                    )}
                    {calc.remainderTankWaterL > 0 && (
                      <th className="px-3 py-2.5 text-right text-amber-800">
                        {isUk
                          ? `На неповний (${calc.remainderTankWaterL} л)`
                          : `Partial (${calc.remainderTankWaterL} L)`}
                      </th>
                    )}
                    <th className="px-3 py-2.5 text-right">
                      {isUk ? 'На все поле' : 'Total field'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {calc.items.map((item, idx) => (
                    <tr key={`${item.product.productName}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center align-top">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-teal-600 text-white text-xs font-bold tabular-nums">
                          {idx + 1}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {isUk
                              ? item.product.productName
                              : item.product.activeIngredientEN || item.product.productName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700">
                            {item.formulation}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {isUk ? item.mixingOrder.tipUk : item.mixingOrder.tipEn}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap align-top tabular-nums">
                        {item.rate}
                      </td>
                      {calc.fullTanksCount > 0 && (
                        <td className="px-3 py-2.5 text-right font-bold text-teal-800 whitespace-nowrap align-top tabular-nums">
                          {item.perFullTankText}
                        </td>
                      )}
                      {calc.remainderTankWaterL > 0 && (
                        <td className="px-3 py-2.5 text-right font-bold text-amber-800 whitespace-nowrap align-top tabular-nums">
                          {item.perRemainderTankText}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900 whitespace-nowrap align-top tabular-nums">
                        {item.totalAmountText}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500">
            {isUk
              ? 'Налаштування бака зберігаються автоматично для наступних розрахунків.'
              : 'Sprayer volume & water rate settings are saved automatically.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isUk ? 'Закрити' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TankMixCalculatorModal;
