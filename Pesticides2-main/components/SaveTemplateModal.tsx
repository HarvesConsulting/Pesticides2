import React, { useEffect, useMemo, useState } from 'react';
import { CropType, Plan, PlotType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { CreateProtectionTemplateInput } from '../services/templateDbService';
import { CheckCircleIcon } from './icons';

interface SaveTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  cropType: CropType;
  plotType: PlotType;
  period?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
  plan: Plan[];
  onSaveTemplate: (input: CreateProtectionTemplateInput) => Promise<void>;
  onOpenTemplates?: () => void;
}

const SaveTemplateModal: React.FC<SaveTemplateModalProps> = ({
  isOpen,
  onClose,
  cropType,
  plotType,
  period,
  isPreCare,
  isAdamaOnly,
  isUaLawOnly,
  isEuLawOnly,
  plan,
  onSaveTemplate,
  onOpenTemplates,
}) => {
  const { t, language } = useTranslation();
  const [templateName, setTemplateName] = useState('');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const defaultName = useMemo(() => {
    const cropLabel = t(cropType);
    const scaleLabel = plotType === 'home' ? t('plotHomeTitle') : t('plotFieldTitle');
    const periodLabel = period ? ` (${period} ${language === 'uk' ? 'дн.' : 'd'})` : '';
    const tags: string[] = [];
    if (isPreCare) tags.push('PreCare');
    if (isAdamaOnly) tags.push('Adama');
    if (isUaLawOnly) tags.push(t('uaLawOnlyBadge'));
    if (isEuLawOnly) tags.push(t('euLawOnlyBadge'));
    const tagSuffix = tags.length > 0 ? ` [${tags.join(', ')}]` : '';
    return `${cropLabel} — ${scaleLabel}${periodLabel}${tagSuffix}`.slice(0, 120);
  }, [cropType, plotType, period, isPreCare, isAdamaOnly, isUaLawOnly, isEuLawOnly, t, language]);

  const totalProductsCount = useMemo(
    () => (plan || []).reduce((acc, tr) => acc + (tr?.products?.length || 0), 0),
    [plan]
  );

  useEffect(() => {
    if (isOpen) {
      setTemplateName(defaultName);
      setDescription('');
      setError(null);
      setIsSaved(false);
      setIsSaving(false);
    }
  }, [isOpen, defaultName]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanName = templateName.trim();
    if (!cleanName) {
      setError(
        language === 'uk' ? 'Введіть назву шаблону.' : 'Please enter a template name.'
      );
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      await onSaveTemplate({
        templateName: cleanName.slice(0, 120),
        description: description.trim().slice(0, 400) || undefined,
        cropType,
        plotType,
        period,
        isPreCare,
        isAdamaOnly,
        isUaLawOnly,
        isEuLawOnly,
        plan,
      });
      setIsSaved(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Не вдалося зберегти шаблон.'
            : 'Failed to save template.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-template-modal-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 relative animate-fade-in-down"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 transition-colors"
          aria-label={t('close')}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center flex-shrink-0">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
              />
            </svg>
          </div>
          <div>
            <h2
              id="save-template-modal-title"
              className="text-xl font-bold text-gray-900 leading-tight"
            >
              {t('saveTemplateModalTitle')}
            </h2>
          </div>
        </div>

        <p className="text-xs text-gray-600 mb-4 leading-relaxed">
          {t('saveTemplateModalDesc')}
        </p>

        {/* System Summary Pill Strip */}
        <div className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
            {t(cropType)}
          </span>
          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">
            {plotType === 'home' ? t('plotHomeTitle') : t('plotFieldTitle')}
          </span>
          {period && (
            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">
              {period} {language === 'uk' ? 'дн.' : 'd'}
            </span>
          )}
          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">
            {t('templateTreatmentsCount', { count: plan.length })}
          </span>
          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">
            {t('templateProductsCount', { count: totalProductsCount })}
          </span>
          {isPreCare && (
            <span className="px-2 py-0.5 rounded bg-green-100 text-green-800 font-bold">
              PreCare
            </span>
          )}
          {isAdamaOnly && (
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold whitespace-nowrap shrink-0">
              Adama
            </span>
          )}
          {isUaLawOnly && (
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold whitespace-nowrap shrink-0">
              {t('uaLawOnlyBadge')}
            </span>
          )}
          {isEuLawOnly && (
            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold whitespace-nowrap shrink-0">
              {t('euLawOnlyBadge')}
            </span>
          )}
        </div>

        {isSaved ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-3">
              <CheckCircleIcon className="w-6 h-6 text-emerald-600 flex-shrink-0" />
              <div>
                <div className="font-bold text-sm">{t('templateSavedSuccess')}</div>
                <div className="text-xs text-emerald-800 mt-0.5">«{templateName}»</div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold transition-colors"
              >
                {t('close')}
              </button>
              {onOpenTemplates && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTemplates();
                  }}
                  className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold shadow-sm transition-colors"
                >
                  {t('openTemplatesLibraryLink')} →
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="template-name-input"
                className="block text-sm font-semibold text-gray-700 mb-1"
              >
                {t('templateNameLabel')} *
              </label>
              <input
                id="template-name-input"
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                maxLength={120}
                required
                placeholder={t('templateNamePlaceholder')}
                className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-violet-500"
                autoFocus
              />
            </div>

            <div>
              <label
                htmlFor="template-description-input"
                className="block text-sm font-semibold text-gray-700 mb-1"
              >
                {t('templateDescriptionLabel')}
              </label>
              <textarea
                id="template-description-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={400}
                rows={3}
                placeholder={t('templateDescriptionPlaceholder')}
                className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-violet-500 resize-none"
              />
              <div className="text-[11px] text-gray-400 text-right mt-0.5">
                {description.length}/400
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
              >
                {isSaving ? t('templateSavingBtn') : t('templateSaveBtn')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SaveTemplateModal;
