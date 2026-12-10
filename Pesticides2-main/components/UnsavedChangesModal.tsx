import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '../contexts/LanguageContext';

interface UnsavedChangesModalProps {
  isOpen: boolean;
  cropLabel: string;
  fieldName?: string;
  areaValue: string;
  areaUnit: 'соток' | 'га';
  isUpdatingExisting: boolean;
  isSaving: boolean;
  error: string | null;
  onAreaChange: (value: string) => void;
  onSaveAndLeave: () => Promise<void> | void;
  onDiscardAndLeave: () => void;
  onCancel: () => void;
}

const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  isOpen,
  cropLabel,
  fieldName,
  areaValue,
  areaUnit,
  isUpdatingExisting,
  isSaving,
  error,
  onAreaChange,
  onSaveAndLeave,
  onDiscardAndLeave,
  onCancel,
}) => {
  const { t } = useTranslation();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onCancel]);

  if (!isOpen || typeof document === 'undefined') return null;

  const numericArea = parseFloat(areaValue.replace(',', '.'));
  const needsArea = !Number.isFinite(numericArea) || numericArea <= 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4 animate-fade-in"
      onClick={() => {
        if (!isSaving) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="unsaved-changes-modal-title"
    >
      <div
        className="agro-modal-panel bg-white rounded-2xl shadow-2xl border border-amber-200 w-full max-w-lg p-5 sm:p-6 animate-fade-in-down max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h3 id="unsaved-changes-modal-title" className="text-lg font-bold text-gray-900">
              {t('unsavedChangesTitle')}
            </h3>
            <p className="text-sm text-gray-600 mt-1 leading-relaxed">
              {t('unsavedChangesDesc')}
            </p>
          </div>
        </div>

        <div className="mt-4 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-bold text-gray-900">{cropLabel}</span>
            {fieldName?.trim() && (
              <span className="text-gray-600"> • {fieldName.trim()}</span>
            )}
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-800">
            {isUpdatingExisting ? t('saveChangesBtn') : t('saveCurrentSystemDb')}
          </span>
        </div>

        {needsArea && (
          <div className="mt-4 p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
            <label
              htmlFor="unsaved-modal-area-input"
              className="block text-xs font-semibold text-gray-700"
            >
              {t('unsavedChangesAreaPrompt', { unit: areaUnit })}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="unsaved-modal-area-input"
                type="number"
                value={areaValue}
                onChange={(e) => onAreaChange(e.target.value)}
                disabled={isSaving}
                min="0"
                step="any"
                placeholder={areaUnit === 'соток' ? '5' : '10'}
                className="w-32 px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm bg-white"
              />
              <span className="text-sm font-medium text-gray-600">{areaUnit}</span>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {t('unsavedChangesStayBtn')}
          </button>
          <button
            type="button"
            onClick={onDiscardAndLeave}
            disabled={isSaving}
            className="px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {t('unsavedChangesDiscardBtn')}
          </button>
          <button
            type="button"
            onClick={() => void onSaveAndLeave()}
            disabled={isSaving}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors disabled:bg-emerald-300 disabled:cursor-not-allowed"
          >
            {isSaving ? t('savingToDb') : t('unsavedChangesSaveBtn')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default UnsavedChangesModal;
