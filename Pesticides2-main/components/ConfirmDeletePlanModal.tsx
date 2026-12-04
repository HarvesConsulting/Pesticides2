import React, { useEffect, useState } from 'react';
import { SavedPlan } from '../types';
import { useTranslation } from '../contexts/LanguageContext';

interface ConfirmDeletePlanModalProps {
  plan: SavedPlan | null;
  isDeleting?: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

const ConfirmDeletePlanModal: React.FC<ConfirmDeletePlanModalProps> = ({
  plan,
  isDeleting = false,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  const [isConfirmed, setIsConfirmed] = useState(false);

  useEffect(() => {
    setIsConfirmed(false);
  }, [plan?.id]);

  useEffect(() => {
    if (!plan) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [plan, isDeleting, onCancel]);

  if (!plan) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4 animate-fade-in"
      onClick={() => {
        if (!isDeleting) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-plan-title"
    >
      <div
        className="agro-modal-panel bg-white rounded-2xl shadow-2xl border border-red-200 w-full max-w-md p-5 sm:p-6 animate-fade-in-down max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h3 id="confirm-delete-plan-title" className="text-lg font-bold text-gray-900">
              {t('confirmDeletePlanTitle')}
            </h3>
            <p className="text-sm text-gray-600 mt-1">
              {t('confirmDeletePlanWarning')}
            </p>
          </div>
        </div>

        <div className="mt-4 p-3.5 rounded-xl bg-red-50/60 border border-red-100 text-sm space-y-1">
          <div className="font-bold text-gray-900">
            {t(plan.cropType)}
            {plan.hybridName ? ` (${plan.hybridName})` : ''}
          </div>
          <div className="text-xs text-gray-600">
            {plan.fieldName ? `${plan.fieldName} • ` : ''}
            {plan.area} {plan.areaUnit} • {t('confirmDeletePlanTreatments')}: {plan.plan?.length || 0}
            {plan.sowingDate ? ` • ${plan.sowingDate}` : ''}
          </div>
        </div>

        <label className="mt-4 flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100/70 cursor-pointer select-none transition-colors">
          <input
            type="checkbox"
            checked={isConfirmed}
            onChange={(e) => setIsConfirmed(e.target.checked)}
            disabled={isDeleting}
            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500 shrink-0"
          />
          <span className="text-xs font-medium text-gray-700 leading-relaxed">
            {t('confirmDeletePlanCheckbox')}
          </span>
        </label>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {t('cancelAction')}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={!isConfirmed || isDeleting}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold shadow-sm transition-colors disabled:bg-red-300 disabled:cursor-not-allowed"
          >
            {isDeleting ? '...' : t('confirmDeletePlanAction')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDeletePlanModal;
