import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { PlotType, UpdateUserProfileInput, UserProfile } from '../types';
import { useTranslation } from '../contexts/LanguageContext';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  isCloudAuthenticated: boolean;
  isGoogleSigningIn: boolean;
  googleAuthError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  onSaveProfile: (input: UpdateUserProfileInput) => Promise<void>;
  onLogout: () => void;
  localProfiles: UserProfile[];
  activeLocalProfileId: string;
  onSelectLocalProfile: (uid: string) => void;
  onCreateLocalProfile: (displayName: string) => void;
  onDeleteLocalProfile: (uid: string) => void;
  onExportLocalBackup: () => void;
  onImportLocalBackup: (file: File) => Promise<void>;
  localMigrationCount: number;
  onMigrateLocalToCloud: () => Promise<number>;
  farmCount?: number;
  onOpenFarmManager?: () => void;
  onOpenMoreTools?: () => void;
  onResetDemoWorkspace?: () => void;
  demoResetNotice?: boolean;
  stats: {
    savedPlansCount: number;
    operationalPlansCount: number;
    templatesCount: number;
    stockPositionsCount: number;
  };
}

function getInitials(name: string | undefined, email: string | undefined): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatDateLabel(ms: number | undefined): string | null {
  if (!ms || ms <= 0) return null;
  try {
    return new Date(ms).toLocaleDateString('uk-UA', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  firebaseUser,
  userProfile,
  isCloudAuthenticated,
  isGoogleSigningIn,
  googleAuthError,
  onSignInGoogle,
  onSaveProfile,
  onLogout,
  localProfiles,
  activeLocalProfileId,
  onSelectLocalProfile,
  onCreateLocalProfile,
  onDeleteLocalProfile,
  onExportLocalBackup,
  onImportLocalBackup,
  localMigrationCount,
  onMigrateLocalToCloud,
  farmCount,
  onOpenFarmManager,
  onOpenMoreTools,
  onResetDemoWorkspace,
  demoResetNotice,
  stats,
}) => {
  const { t, language } = useTranslation();

  const [displayName, setDisplayName] = useState('');
  const [farmName, setFarmName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [region, setRegion] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultPlotType, setDefaultPlotType] = useState<PlotType>('field');
  const [defaultAreaUnit, setDefaultAreaUnit] = useState<'га' | 'соток'>('га');
  const [isSaving, setIsSaving] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [isConfirmingDemoReset, setIsConfirmingDemoReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsConfirmingDemoReset(false);
      return;
    }
    setDisplayName(
      userProfile?.displayName ||
        (isCloudAuthenticated ? firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] : '') ||
        ''
    );
    setFarmName(userProfile?.farmName || '');
    setRoleTitle(userProfile?.roleTitle || '');
    setRegion(userProfile?.region || '');
    setPhone(userProfile?.phone || '');
    setDefaultPlotType(userProfile?.defaultPlotType === 'home' ? 'home' : 'field');
    setDefaultAreaUnit(userProfile?.defaultAreaUnit === 'соток' ? 'соток' : 'га');
    setIsConfirmingDemoReset(false);
    setErrorMsg(null);
    setNoticeMsg(null);
    setAvatarFailed(false);
  }, [isOpen, userProfile, firebaseUser, isCloudAuthenticated]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const email = isCloudAuthenticated ? userProfile?.email || firebaseUser?.email || '' : '';
  const photoURL =
    isCloudAuthenticated && !avatarFailed
      ? userProfile?.photoURL || firebaseUser?.photoURL || ''
      : '';
  const initials = getInitials(displayName || userProfile?.displayName, email);
  const createdLabel = formatDateLabel(userProfile?.createdAtMs);
  const lastLoginLabel = formatDateLabel(userProfile?.lastLoginAtMs);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMsg(t('profileSaveError'));
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setNoticeMsg(null);

    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        farmName: farmName.trim() || undefined,
        roleTitle: roleTitle.trim() || undefined,
        region: region.trim() || undefined,
        phone: phone.trim() || undefined,
        defaultPlotType,
        defaultAreaUnit,
      });
      setNoticeMsg(t('profileSavedSuccess'));
      setTimeout(() => setNoticeMsg(null), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('profileSaveError'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDemoReset = () => {
    if (!onResetDemoWorkspace) return;
    onResetDemoWorkspace();
    setIsConfirmingDemoReset(false);
    setErrorMsg(null);
    setNoticeMsg(
      language === 'uk'
        ? 'Демонстраційні дані господарства «АгроСвітанок» відновлено.'
        : 'Demo data for AgroSvitanok farm has been reset.'
    );
  };

  const handleMigrateClick = async () => {
    setIsMigrating(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const count = await onMigrateLocalToCloud();
      setNoticeMsg(t('profileMigrateSuccess', { count }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('profileSaveError'));
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="agro-modal-panel w-full max-w-2xl bg-white dark:bg-[#0f172a] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="user-profile-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t('profileModalTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('profileModalSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Identity & Stats Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3.5 min-w-0">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName || email}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-emerald-600 text-white font-bold text-base flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {isCloudAuthenticated
                    ? displayName || email
                    : language === 'uk'
                      ? 'АгроСвітанок (Демо)'
                      : 'AgroSvitanok (Demo)'}
                </div>
                {email && <div className="text-sm text-slate-600 dark:text-slate-400 truncate">{email}</div>}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      isCloudAuthenticated
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {isCloudAuthenticated
                      ? t('profileVerifiedAccount')
                      : language === 'uk'
                        ? 'Демонстраційний режим'
                        : 'Demo mode'}
                  </span>
                  {isCloudAuthenticated && createdLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('profileCreatedAt')}: {createdLabel}
                      </span>
                    </>
                  )}
                  {isCloudAuthenticated && lastLoginLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('profileLastLogin')}: {lastLoginLabel}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 sm:gap-4 text-center shrink-0 pt-2 sm:pt-0">
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.savedPlansCount}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('profileStatsSavedPlans')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.operationalPlansCount}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('profileStatsOperational')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.templatesCount}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('profileStatsTemplates')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.stockPositionsCount}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('profileStatsStock')}</div>
              </div>
            </div>
          </div>

          {/* Account Sync Status */}
          <div
            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isCloudAuthenticated
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                : 'bg-slate-50 dark:bg-[#131d31] border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isCloudAuthenticated
                  ? language === 'uk'
                    ? 'Хмарна синхронізація активна'
                    : 'Cloud sync is active'
                  : language === 'uk'
                    ? 'Демонстраційне господарство «АгроСвітанок»'
                    : 'Demo farm «AgroSvitanok»'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                {isCloudAuthenticated
                  ? email || t('profileVerifiedAccount')
                  : language === 'uk'
                    ? 'Ви працюєте в ізольованому демо-середовищі. Щоб зберігати власні господарства у хмарі, скористайтеся кнопкою «Увійти через Google» у верхній панелі.'
                    : 'You are working in an isolated demo workspace. Use «Sign in with Google» in the top bar to save your own farms in the cloud.'}
              </p>
              {!isCloudAuthenticated && googleAuthError && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1.5">{googleAuthError}</p>
              )}
            </div>

            {isCloudAuthenticated && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-white dark:bg-[#0f172a] hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold text-red-600 dark:text-red-400 transition-colors whitespace-nowrap"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>{t('profileMenuSignOut')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Demo Data Reset Section (ONLY for unauthenticated users) */}
          {!isCloudAuthenticated && onResetDemoWorkspace && (
            <div className="p-4 rounded-xl bg-white dark:bg-[#131d31] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {language === 'uk' ? 'Демонстраційні дані' : 'Demo data'}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {language === 'uk'
                      ? 'Повернути початковий стан тестових полів, систем захисту, тижневих графіків, складу та цін господарства «АгроСвітанок».'
                      : 'Restore the initial sample fields, protection plans, weekly schedules, stock, and prices of AgroSvitanok.'}
                  </p>
                </div>

                {!isConfirmingDemoReset && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsConfirmingDemoReset(true);
                      setNoticeMsg(null);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-3.5 h-3.5 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                      />
                    </svg>
                    <span>
                      {demoResetNotice
                        ? language === 'uk'
                          ? 'Демо оновлено ✓'
                          : 'Demo reset ✓'
                        : language === 'uk'
                          ? 'Скинути демо'
                          : 'Reset demo'}
                    </span>
                  </button>
                )}
              </div>

              {isConfirmingDemoReset && (
                <div className="p-3.5 rounded-lg bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs font-medium text-amber-950 dark:text-amber-200 leading-relaxed">
                    {language === 'uk'
                      ? 'Скинути всі зміни в демонстраційному господарстві «АгроСвітанок» і повернути початкові дані?'
                      : 'Reset all changes in the AgroSvitanok demo farm and restore initial sample data?'}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsConfirmingDemoReset(false)}
                      className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      {t('profileCancelBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDemoReset}
                      className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      {language === 'uk' ? 'Підтвердити скидання' : 'Confirm reset'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Cloud Migration Prompt (when signed in with Google & local browser has items) */}
          {isCloudAuthenticated && localMigrationCount > 0 && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                {t('profileMigrateCloudBtn', { count: localMigrationCount })}
              </p>
              <button
                type="button"
                onClick={() => void handleMigrateClick()}
                disabled={isMigrating}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                {isMigrating
                  ? t('profileMigratingCloudBtn')
                  : t('profileMigrateCloudBtn', { count: localMigrationCount })}
              </button>
            </div>
          )}

          {/* Profile Fields (editable when signed in with Google) */}
          {isCloudAuthenticated && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('profileFieldDisplayName')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t('profileFieldDisplayNamePlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131d31] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('profileFieldFarmName')}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder={t('profileFieldFarmNamePlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131d31] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('profileFieldRoleTitle')}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder={t('profileFieldRoleTitlePlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131d31] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('profileFieldRegion')}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder={t('profileFieldRegionPlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131d31] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('profileFieldPhone')}
                </label>
                <input
                  type="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t('profileFieldPhonePlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131d31] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('profileFieldDefaultPlotType')}
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setDefaultPlotType('field');
                      setDefaultAreaUnit('га');
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      defaultPlotType === 'field'
                        ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {t('plotFieldTitle')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDefaultPlotType('home');
                      setDefaultAreaUnit('соток');
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      defaultPlotType === 'home'
                        ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {t('plotHomeTitle')}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('profileFieldDefaultAreaUnit')}
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setDefaultAreaUnit('га')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      defaultAreaUnit === 'га'
                        ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    га
                  </button>
                  <button
                    type="button"
                    onClick={() => setDefaultAreaUnit('соток')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      defaultAreaUnit === 'соток'
                        ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    соток
                  </button>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {noticeMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
              {noticeMsg}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            {isCloudAuthenticated ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span>{t('profileMenuSignOut')}</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex flex-wrap items-center gap-2">
              {onOpenMoreTools && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMoreTools();
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {t('headerMoreToolsMenu')}
                </button>
              )}
              {onOpenFarmManager && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFarmManager();
                  }}
                  className="px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-sm font-semibold text-emerald-800 dark:text-emerald-300 transition-colors"
                >
                  {t('farmOpenManagerFromProfile', { count: farmCount ?? 1 })}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {isCloudAuthenticated ? t('profileCancelBtn') : t('close')}
              </button>
              {isCloudAuthenticated && (
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  {isSaving ? t('profileSavingBtn') : t('profileSaveBtn')}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserProfileModal;
