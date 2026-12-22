import React, { useEffect, useRef, useState } from 'react';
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
  const [newLocalProfileName, setNewLocalProfileName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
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
    setNewLocalProfileName('');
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

  const handleCreateLocal = () => {
    const trimmed = newLocalProfileName.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      onCreateLocalProfile(trimmed);
      setNewLocalProfileName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('profileSaveError'));
    }
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await onImportLocalBackup(file);
      setNoticeMsg(t('profileBackupSuccess'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('profileSaveError'));
    }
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
      <div className="agro-modal-panel w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="user-profile-modal-title" className="text-lg font-bold text-slate-900">
              {t('profileModalTitle')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{t('profileModalSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Identity & Stats Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="flex items-center gap-3.5 min-w-0">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName || email}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-emerald-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-base font-bold text-slate-900 truncate">
                  {displayName || email}
                </div>
                {email && <div className="text-sm text-slate-600 truncate">{email}</div>}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      isCloudAuthenticated ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                    {isCloudAuthenticated ? t('profileVerifiedAccount') : t('profileLocalModeBadge')}
                  </span>
                  {createdLabel && (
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
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.savedPlansCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsSavedPlans')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.operationalPlansCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsOperational')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.templatesCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsTemplates')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.stockPositionsCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsStock')}</div>
              </div>
            </div>
          </div>

          {/* Cloud Sync / Account Control (moved from top header into Settings) */}
          <div
            className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isCloudAuthenticated
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 ${
                  isCloudAuthenticated
                    ? 'border-emerald-300 bg-white text-emerald-800'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className={`w-4 h-4 shrink-0 ${
                    isCloudAuthenticated ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"
                  />
                </svg>
                <span>
                  {isCloudAuthenticated
                    ? t('headerCloudLabel')
                    : isGoogleSigningIn
                      ? t('authSigningIn')
                      : t('headerLocalLabel')}
                </span>
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 truncate">
                  {isCloudAuthenticated
                    ? language === 'uk'
                      ? 'Хмарна синхронізація активна'
                      : 'Cloud sync is active'
                    : language === 'uk'
                      ? 'Локальний режим збереження'
                      : 'Local browser storage mode'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {isCloudAuthenticated
                    ? email || t('profileVerifiedAccount')
                    : language === 'uk'
                      ? 'Увійдіть через Google для збереження у хмарі'
                      : 'Sign in with Google to sync data to the cloud'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isCloudAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-600 transition-colors whitespace-nowrap"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>{t('profileMenuSignOut')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle().catch(() => {})}
                  disabled={isGoogleSigningIn}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  <span>
                    {isGoogleSigningIn ? t('authSigningIn') : t('headerSignInGoogleFull')}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Cloud Migration Prompt (when signed in with Google & local browser has items) */}
          {isCloudAuthenticated && localMigrationCount > 0 && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-emerald-900 leading-relaxed">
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

          {/* Local Mode Controls (for users without a Google profile) */}
          {!isCloudAuthenticated && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t('profileLocalModeHint')}
                </p>
                <button
                  type="button"
                  onClick={() => void onSignInGoogle().catch(() => {})}
                  disabled={isGoogleSigningIn}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.19 7.21 24 12 24z" />
                    <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.68s.38 3.18 1.04 4.5l3.99-1.14z" />
                    <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21z" />
                  </svg>
                  <span>
                    {isGoogleSigningIn ? t('authSigningIn') : t('headerSignInGoogleFull')}
                  </span>
                </button>
              </div>

              {googleAuthError && (
                <p className="text-xs text-red-600">{googleAuthError}</p>
              )}

              {/* Switch / Create Local Profiles */}
              <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">
                  {t('profileLocalProfilesTitle')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {localProfiles.map((lp) => {
                    const isActive = lp.uid === activeLocalProfileId;
                    return (
                      <div
                        key={lp.uid}
                        className={`inline-flex items-center rounded-lg border text-xs transition-colors ${
                          isActive
                            ? 'bg-emerald-600 border-emerald-600 text-white font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectLocalProfile(lp.uid)}
                          className="px-3 py-1.5 text-left truncate max-w-[180px]"
                        >
                          {lp.displayName}
                        </button>
                        {localProfiles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteLocalProfile(lp.uid)}
                            title={t('delete')}
                            aria-label={`${t('delete')} ${lp.displayName}`}
                            className={`pr-2 pl-1 py-1.5 ${
                              isActive
                                ? 'text-emerald-100 hover:text-white'
                                : 'text-slate-400 hover:text-red-600'
                            }`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={newLocalProfileName}
                    onChange={(e) => setNewLocalProfileName(e.target.value)}
                    placeholder={t('profileNewLocalNamePlaceholder')}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={handleCreateLocal}
                    disabled={!newLocalProfileName.trim()}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    {t('profileCreateLocalBtn')}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onExportLocalBackup}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
                  >
                    {t('profileExportBackupBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
                  >
                    {t('profileImportBackupBtn')}
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleBackupFileChange}
                    className="hidden"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Profile Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldDisplayName')} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t('profileFieldDisplayNamePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldFarmName')}
              </label>
              <input
                type="text"
                maxLength={140}
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder={t('profileFieldFarmNamePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldRoleTitle')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder={t('profileFieldRoleTitlePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldRegion')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder={t('profileFieldRegionPlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldPhone')}
              </label>
              <input
                type="tel"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('profileFieldPhonePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldDefaultPlotType')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setDefaultPlotType('field');
                    setDefaultAreaUnit('га');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    defaultPlotType === 'field'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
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
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('plotHomeTitle')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldDefaultAreaUnit')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDefaultAreaUnit('га')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    defaultAreaUnit === 'га'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  га
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultAreaUnit('соток')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    defaultAreaUnit === 'соток'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  соток
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {noticeMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
              {noticeMsg}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            {isCloudAuthenticated ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span>{t('profileMenuSignOut')}</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {onOpenMoreTools && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMoreTools();
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700 transition-colors"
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
                  className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-sm font-semibold text-emerald-800 transition-colors"
                >
                  {t('farmOpenManagerFromProfile', { count: farmCount ?? 1 })}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {t('profileCancelBtn')}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                {isSaving ? t('profileSavingBtn') : t('profileSaveBtn')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserProfileModal;
