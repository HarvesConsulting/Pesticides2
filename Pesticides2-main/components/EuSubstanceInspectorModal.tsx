import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import {
  EU_DATASET_URL,
  EuIngredientMatchResult,
  ProductEuCheckStatus,
  ProductEuRegistrationResult,
} from '../services/euPesticidesService';
import { getSafeExternalHref } from '../utils/safeUrl';

interface EuSubstanceInspectorModalProps {
  isOpen: boolean;
  result: ProductEuRegistrationResult | null;
  onClose: () => void;
  onOpenInEuDb?: (initialQuery: string) => void;
}

const EuSubstanceInspectorModal: React.FC<EuSubstanceInspectorModalProps> = ({
  isOpen,
  result,
  onClose,
  onOpenInEuDb,
}) => {
  const { language } = useTranslation();
  const isUk = language === 'uk';

  if (!isOpen || !result) return null;

  const statusMeta = (status: ProductEuCheckStatus) => {
    switch (status) {
      case 'approved':
        return {
          label: isUk ? 'Схвалено в ЄС (Approved)' : 'Approved in EU',
          cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        };
      case 'approved_warning':
        return {
          label: isUk
            ? 'Схвалено з обмеженням / строком'
            : 'Approved (Substitution / Expiry risk)',
          cls: 'border-amber-300 bg-amber-50 text-amber-800',
        };
      case 'pending':
        return {
          label: isUk ? 'На розгляді в ЄС (Pending)' : 'Pending EU decision',
          cls: 'border-sky-200 bg-sky-50 text-sky-800',
        };
      case 'not_approved':
        return {
          label: isUk ? 'Не схвалено / заборонено в ЄС' : 'Not approved in EU',
          cls: 'border-rose-300 bg-rose-50 text-rose-800',
        };
      default:
        return {
          label: isUk ? 'Не знайдено в реєстрі ЄС' : 'Not listed in EU Registry',
          cls: 'border-slate-300 bg-slate-100 text-slate-700',
        };
    }
  };

  const renderIngredientCard = (item: EuIngredientMatchResult, idx: number) => {
    const sub = item.matchedSubstance;
    const meta = statusMeta(item.status);
    const searchToken = sub?.name || item.resolvedEnQuery || item.rawToken;

    return (
      <div
        key={`${item.rawToken}-${idx}`}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 font-medium">
              {isUk ? 'Діюча речовина препарату' : 'Product active ingredient'}
            </div>
            <div className="text-base font-bold text-slate-900 mt-0.5 break-words">
              {item.rawToken}
              {sub && (
                <span className="text-slate-500 font-semibold"> · {sub.name}</span>
              )}
            </div>
            {sub?.cas && (
              <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                CAS: {sub.cas}
                {sub.category ? ` · ${sub.category}` : ''}
              </div>
            )}
          </div>
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 ${meta.cls}`}
          >
            {meta.label}
          </span>
        </div>

        {sub ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div>
                <div className="text-slate-500">
                  {isUk ? 'Дата схвалення' : 'Approval date'}
                </div>
                <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  {sub.approvalDate || '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">
                  {isUk ? 'Термін дії' : 'Expiry date'}
                </div>
                <div
                  className={`font-semibold tabular-nums mt-0.5 ${
                    item.isExpiredDate
                      ? 'text-rose-700'
                      : item.isExpiringSoon
                        ? 'text-amber-700'
                        : 'text-slate-900'
                  }`}
                >
                  {sub.expiryDate || '—'}
                  {item.daysUntilExpiry !== null && item.daysUntilExpiry >= 0 && item.daysUntilExpiry <= 365 && (
                    <span className="block text-[11px] font-medium">
                      ({isUk ? `залишилось ${item.daysUntilExpiry} дн.` : `${item.daysUntilExpiry}d left`})
                    </span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500">
                  {isUk ? 'Оцінка ризику' : 'Risk assessment'}
                </div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {sub.riskAssessment || '—'}
                  {sub.rms ? ` · RMS: ${sub.rms}` : ''}
                </div>
              </div>
              <div>
                <div className="text-slate-500">
                  {isUk ? 'Статус / Особливості' : 'Regulatory flags'}
                </div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {[
                    sub.cfs ? (isUk ? 'Кандидат на заміну' : 'Candidate for substitution') : null,
                    sub.lowRisk ? (isUk ? 'Низький ризик' : 'Low risk') : null,
                    sub.basic ? (isUk ? 'Базова речовина' : 'Basic substance') : null,
                    sub.micro ? (isUk ? 'Мікроорганізм' : 'Micro-organism') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </div>
              </div>
            </div>

            {(sub.adi || sub.arfd || sub.aoel) && (
              <div className="pt-2 border-t border-slate-100 text-xs">
                <span className="font-semibold text-slate-700">
                  {isUk ? 'Токсикологічні нормативи ЄС:' : 'EU Toxicological values:'}{' '}
                </span>
                <span className="text-slate-600 tabular-nums">
                  {[
                    sub.adi ? `ADI: ${sub.adi}` : null,
                    sub.arfd ? `ARfD: ${sub.arfd}` : null,
                    sub.aoel ? `AOEL: ${sub.aoel}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            )}

            {sub.countries && sub.countries.length > 0 && (
              <div className="pt-2 border-t border-slate-100 text-xs">
                <div className="font-semibold text-slate-700 mb-1">
                  {isUk
                    ? `Дозволено в країнах-членах ЄС (${sub.countries.length}):`
                    : `Authorised in EU Member States (${sub.countries.length}):`}
                </div>
                <div className="text-slate-700 font-mono text-[11px] leading-relaxed">
                  {sub.countries.join(', ')}
                </div>
              </div>
            )}

            {sub.clp && (
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">CLP (1272/2008): </span>
                <span>{sub.clp}</span>
              </div>
            )}

            {sub.legislation && (
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">
                  {isUk ? 'Регламенти ЄС: ' : 'EU Legislation: '}
                </span>
                <span>{sub.legislation}</span>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              {getSafeExternalHref(sub.mrlUrl) ? (
                <a
                  href={getSafeExternalHref(sub.mrlUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline whitespace-nowrap"
                >
                  {isUk ? 'Перевірити MRL залишки на ec.europa.eu ↗' : 'Check EU MRL limits ↗'}
                </a>
              ) : (
                <span />
              )}
              {onOpenInEuDb && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenInEuDb(searchToken);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {isUk ? 'Відкрити в базі ЄС →' : 'Open in EU Registry →'}
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              {isUk
                ? `Речовину за запитом «${item.resolvedEnQuery || item.rawToken}» не знайдено в переліку активних речовин ЄС (Reg. 1107/2009).`
                : `No exact EU active substance record matched "${item.resolvedEnQuery || item.rawToken}".`}
            </span>
            {onOpenInEuDb && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInEuDb(item.resolvedEnQuery || item.rawToken);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                {isUk ? 'Шукати вручну в базі ЄС →' : 'Search manually in EU DB →'}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const overall = statusMeta(result.overallStatus);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isUk ? 'Аналіз реєстрації в ЄС' : 'EU Registration Analysis'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl bg-slate-50 border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-white px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">
              {isUk ? 'Аналіз діючих речовин у Євросоюзі (data.europa.eu)' : 'EU Active Substance Check (data.europa.eu)'}
            </div>
            <h3 className="text-lg font-bold text-slate-900 truncate mt-0.5">
              {result.productName}
            </h3>
            <div className="text-xs text-slate-600 mt-0.5 break-words">
              {result.activeIngredient}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap ${overall.cls}`}
            >
              {overall.label}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={isUk ? 'Закрити' : 'Close'}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
          {result.ingredients.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
              {isUk
                ? 'У картці препарату не вказано діючу речовину для перевірки в реєстрі ЄС.'
                : 'No active ingredient specified on this product.'}
            </div>
          ) : (
            result.ingredients.map(renderIngredientCard)
          )}
        </div>

        {/* Footer */}
        <div className="bg-white px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <a
            href={EU_DATASET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-500 hover:text-emerald-700 hover:underline"
          >
            {isUk ? 'Джерело: data.europa.eu/data/datasets/pesticides ↗' : 'Source: data.europa.eu/data/datasets/pesticides ↗'}
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {isUk ? 'Закрити' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EuSubstanceInspectorModal;
