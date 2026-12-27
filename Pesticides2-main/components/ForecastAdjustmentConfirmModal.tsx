import React from 'react';
import {
  ForecastAdjustmentProposal,
  ProposedChangeType,
} from '../services/scheduleAdjustmentEngine';

interface ForecastAdjustmentConfirmModalProps {
  isOpen: boolean;
  fieldName: string;
  weekLabel: string;
  proposal: ForecastAdjustmentProposal | null;
  isSaving: boolean;
  onConfirm: () => void;
  onReject: () => void;
  onEditManually: () => void;
  onClose: () => void;
}

const CHANGE_TYPE_LABELS: Record<ProposedChangeType, string> = {
  reschedule_date: 'Перенесення дати обробки',
  adjust_interval: 'Перегляд інтервалу між обробками',
  add_treatment: 'Додаткова обробка',
  review_composition: 'Перегляд складу фунгіцидів',
};

function formatDateUA(iso?: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

const ForecastAdjustmentConfirmModal: React.FC<ForecastAdjustmentConfirmModalProps> = ({
  isOpen,
  fieldName,
  weekLabel,
  proposal,
  isSaving,
  onConfirm,
  onReject,
  onEditManually,
  onClose,
}) => {
  if (!isOpen || !proposal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="forecast-confirm-modal-title"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#11192c] rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3
              id="forecast-confirm-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Підтвердження коригування графіка
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {fieldName} · {weekLabel} · Tomato Disease Forecaster
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Закрити"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[74vh] overflow-y-auto">
          {/* Summary */}
          <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {proposal.summaryUK}
          </div>

          {/* Adjacent week impact warning */}
          {proposal.adjacentWeekImpacts.length > 0 && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                Вплив на сусідні тижні
              </div>
              <ul className="space-y-1 text-xs sm:text-sm text-amber-900 dark:text-amber-100 list-disc pl-4">
                {proposal.adjacentWeekImpacts.map((imp, i) => (
                  <li key={`adj-${i}`}>{imp.descriptionUK}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Unverified / constraint warnings */}
          {proposal.unverifiedWarnings.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-1">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Застереження щодо обмежень та параметрів
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                {proposal.unverifiedWarnings.map((w, i) => (
                  <li key={`uw-${i}`}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Side-by-side comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Original schedule */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                Початковий графік
              </div>
              {proposal.originalRows.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  У вибраному тижні не було запланованих обробок.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {proposal.originalRows.map((row, idx) => (
                    <div
                      key={`orig-${row.treatmentNumber}-${idx}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#152038] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                        <span>Обробка №{row.treatmentNumber}</span>
                        <span>{formatDateUA(row.dateISO)}</span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {row.products.length > 0 ? row.products.join(' + ') : 'Без препаратів'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Proposed schedule */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-3">
                Запропонований графік
              </div>
              {proposal.proposedRows.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Зміни відсутні.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {proposal.proposedRows.map((row, idx) => (
                    <div
                      key={`prop-${row.treatmentNumber}-${idx}`}
                      className={`rounded-lg border p-3 ${
                        row.isAdded
                          ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                          : row.isModified
                            ? 'border-blue-300 dark:border-blue-700 bg-blue-50/70 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#152038]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        <span>
                          Обробка №{row.treatmentNumber}
                          {row.isAdded ? ' · Нова' : row.isModified ? ' · Змінено' : ''}
                        </span>
                        <span>{formatDateUA(row.dateISO)}</span>
                      </div>
                      <div className="text-xs text-slate-700 dark:text-slate-200 mt-1">
                        {row.products.length > 0 ? row.products.join(' + ') : 'Без препаратів'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Reasons for each change */}
          {proposal.changes.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Причини змін та перевірені агрономічні обмеження
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#152038]">
                {proposal.changes.map((ch) => (
                  <div key={ch.id} className="p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {CHANGE_TYPE_LABELS[ch.changeType]} · Обробка №{ch.treatmentNumber}
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {ch.originalDateISO
                          ? `${formatDateUA(ch.originalDateISO)} → ${formatDateUA(ch.proposedDateISO)}`
                          : `Нова дата: ${formatDateUA(ch.proposedDateISO)}`}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {ch.reasonUK}
                    </p>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      Перевірено: FRAC · Мін. інтервал · Макс. кратність · PHI · Реєстрація · Сумісність · Погодне вікно
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Safety guarantee */}
          <p className="text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
            Зміни застосовуються лише до майбутніх невиконаних обробок оперативного графіка. Базова
            календарна система захисту та фактично виконані обробки залишаються незмінними.
          </p>
        </div>

        {/* Footer action buttons */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-[#0d1424] flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={onReject}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Відхилити
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onEditManually}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 disabled:opacity-50 text-blue-800 dark:text-blue-200 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Редагувати вручну
          </button>
          <button
            type="button"
            disabled={isSaving || !proposal.canApply}
            onClick={onConfirm}
            className="min-h-[40px] px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold shadow-sm whitespace-nowrap shrink-0 transition-colors"
          >
            {isSaving ? 'Збереження…' : 'Підтвердити зміни'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ForecastAdjustmentConfirmModal;
