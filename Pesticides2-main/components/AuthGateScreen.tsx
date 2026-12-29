import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { useTranslation } from '../contexts/LanguageContext';
import {
  attemptAutoRedirectToExternalBrowser,
  consumeAutoAuthQueryParam,
  copyCurrentLinkToClipboard,
  detectInAppBrowser,
  shareLinkNatively,
  wasExplicitLogoutInSession,
} from '../utils/inAppBrowser';
import {
  BrowserSavedAccount,
  loadGoogleIdentityScript,
} from '../utils/browserAccountProfiles';

export interface RememberedGoogleAccountHint {
  email: string;
  displayName?: string;
  photoURL?: string;
  farmName?: string;
  region?: string;
}

export interface GoogleSignInOptions {
  forceAccountPicker?: boolean;
  loginHint?: string;
  silentIfBlocked?: boolean;
  bindLocalProfileId?: string;
}

interface AuthGateScreenProps {
  isAuthReady: boolean;
  firebaseUser: User | null;
  rememberedAccounts: BrowserSavedAccount[];
  browserLocalProfiles: BrowserSavedAccount[];
  oauthClientId?: string;
  isGoogleSigningIn: boolean;
  authError: string | null;
  isDarkMode: boolean;
  onToggleThemeMode: () => void;
  onSignInGoogle: (options?: GoogleSignInOptions) => Promise<User | null>;
  onSignInGoogleIdToken: (idToken: string, bindLocalProfileId?: string) => Promise<User | null>;
  onRemoveRememberedAccount: (email: string) => void;
  onLogout: () => void;
  onEnterDemoMode?: () => void;
}

function getSafeAvatarUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function getAccountInitials(name?: string, email?: string): string {
  const source = (name || email || 'G').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase() || 'G';
}

const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 01-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0012 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.29 14.29A7.22 7.22 0 014.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 000 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 001.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
    />
  </svg>
);

const CheckIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2.2"
    aria-hidden="true"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
  </svg>
);

const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  isAuthReady,
  firebaseUser,
  rememberedAccounts,
  browserLocalProfiles,
  oauthClientId,
  isGoogleSigningIn,
  authError,
  isDarkMode,
  onToggleThemeMode,
  onSignInGoogle,
  onSignInGoogleIdToken,
  onRemoveRememberedAccount,
  onLogout,
  onEnterDemoMode,
}) => {
  const { language, setLanguage } = useTranslation();
  const isUk = language === 'uk';
  const isUnverifiedAccount = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const [activeSignInAccountId, setActiveSignInAccountId] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showDirectIosLinks, setShowDirectIosLinks] = useState(false);
  const [isAutoRedirectingToBrowser, setIsAutoRedirectingToBrowser] = useState(false);
  const [arrivedFromExternalRedirect, setArrivedFromExternalRedirect] = useState(false);
  const [isGisButtonReady, setIsGisButtonReady] = useState(false);

  const hasTriggeredAutoAuthRef = useRef(false);
  const gisButtonHostRef = useRef<HTMLDivElement | null>(null);
  const onSignInGoogleIdTokenRef = useRef(onSignInGoogleIdToken);
  onSignInGoogleIdTokenRef.current = onSignInGoogleIdToken;

  const inAppBrowser = useMemo(() => detectInAppBrowser(), []);

  useEffect(() => {
    if (!isGoogleSigningIn) {
      setActiveSignInAccountId(null);
    }
  }, [isGoogleSigningIn]);

  // Step 1: On first open inside Android in-app browsers (TikTok, Instagram, Facebook, etc.),
  // automatically redirect once into the system browser where the user's Google profile is saved.
  useEffect(() => {
    if (!isAuthReady || firebaseUser) return;
    if (
      !inAppBrowser.isInAppBrowser ||
      !inAppBrowser.isAndroid ||
      (!inAppBrowser.androidGenericIntentUrl && !inAppBrowser.androidBrowserIntentUrl)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      const started = attemptAutoRedirectToExternalBrowser(inAppBrowser);
      if (started) {
        setIsAutoRedirectingToBrowser(true);
        window.setTimeout(() => setIsAutoRedirectingToBrowser(false), 3200);
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [isAuthReady, firebaseUser, inAppBrowser]);

  // Step 2: After returning from an external browser handoff (?auto_auth=1),
  // trigger seamless sign-in automatically once.
  useEffect(() => {
    if (!isAuthReady || firebaseUser || isGoogleSigningIn) return;
    if (inAppBrowser.isInAppBrowser) return;
    if (hasTriggeredAutoAuthRef.current) return;

    const fromRedirect = consumeAutoAuthQueryParam();
    if (!fromRedirect) return;

    setArrivedFromExternalRedirect(true);
    hasTriggeredAutoAuthRef.current = true;

    void onSignInGoogle({
      forceAccountPicker: false,
      loginHint: rememberedAccounts[0]?.email,
      silentIfBlocked: true,
    });
  }, [
    isAuthReady,
    firebaseUser,
    isGoogleSigningIn,
    inAppBrowser.isInAppBrowser,
    rememberedAccounts,
    onSignInGoogle,
  ]);

  // Step 3: Initialize Google Identity Services (FedCM / One Tap + personalized "Continue as <Name>" button)
  // on first visit so Chrome/Edge/Safari surfaces the browser-saved Google account directly.
  useEffect(() => {
    if (!isAuthReady || firebaseUser || inAppBrowser.isInAppBrowser) return;
    const trimmedClientId = (oauthClientId || '').trim();
    if (!trimmedClientId) return;

    let cancelled = false;

    void loadGoogleIdentityScript().then((loaded) => {
      if (cancelled || !loaded || !window.google?.accounts?.id) return;

      const gis = window.google.accounts.id;
      try {
        gis.initialize({
          client_id: trimmedClientId,
          callback: (response) => {
            if (response?.credential) {
              setActiveSignInAccountId('gis');
              void onSignInGoogleIdTokenRef.current(
                response.credential,
                browserLocalProfiles[0]?.localProfileId
              );
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
          use_fedcm_for_prompt: true,
          context: 'signin',
          itp_support: true,
        });

        // Probe GIS on this origin via One Tap / FedCM prompt (only show personalized GIS button
        // if this origin is authorized for the OAuth client, preventing any origin_mismatch errors).
        if (!wasExplicitLogoutInSession()) {
          gis.prompt((notification) => {
            if (cancelled) return;
            if (notification.isDisplayed?.()) {
              setIsGisButtonReady(true);
              return;
            }
            if (notification.isNotDisplayed?.()) {
              const reason = notification.getNotDisplayedReason?.() || '';
              if (
                reason === 'suppressed_by_user' ||
                reason === 'opt_out_or_no_session' ||
                reason === 'skipped_moment'
              ) {
                setIsGisButtonReady(true);
              }
            }
          });
        }
      } catch {
        // Fallback smoothly to Firebase Auth popup buttons
      }
    });

    return () => {
      cancelled = true;
      try {
        window.google?.accounts?.id?.cancel();
      } catch {
        // ignore cleanup errors
      }
    };
  }, [isAuthReady, firebaseUser, inAppBrowser.isInAppBrowser, oauthClientId, browserLocalProfiles]);

  // Render Google's native personalized button ("Продовжити як <Account Name>") once GIS origin is verified
  useEffect(() => {
    if (!isGisButtonReady || !gisButtonHostRef.current || !window.google?.accounts?.id) return;
    const host = gisButtonHostRef.current;
    host.innerHTML = '';
    const buttonWidth = Math.min(Math.max(host.clientWidth || 360, 260), 400);
    try {
      window.google.accounts.id.renderButton(host, {
        type: 'standard',
        theme: isDarkMode ? 'filled_black' : 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: buttonWidth,
        locale: isUk ? 'uk' : 'en',
      });
    } catch {
      setIsGisButtonReady(false);
    }
  }, [isGisButtonReady, isDarkMode, isUk]);

  const targetShareUrl =
    inAppBrowser.externalBrowserUrl || inAppBrowser.currentUrl || window.location.href;

  const handleCopyLink = async () => {
    const ok = await copyCurrentLinkToClipboard(targetShareUrl);
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 3500);
    }
  };

  const handleNativeShare = async () => {
    const shared = await shareLinkNatively(targetShareUrl, 'Crop Protection');
    if (!shared) {
      await handleCopyLink();
    }
  };

  const handleAccountClick = (account: BrowserSavedAccount) => {
    setActiveSignInAccountId(account.id);
    if (account.source === 'google' && account.email) {
      void onSignInGoogle({
        loginHint: account.email,
        forceAccountPicker: false,
      });
      return;
    }
    void onSignInGoogle({
      forceAccountPicker: false,
      bindLocalProfileId: account.localProfileId,
    });
  };

  const targetBrowserName = inAppBrowser.isIOS ? 'Safari' : 'Chrome';

  const openInBrowserStepLabel =
    inAppBrowser.kind === 'instagram'
      ? isUk
        ? '«Відкрити в зовнішньому браузері»'
        : '«Open in external browser»'
      : isUk
      ? '«Відкрити в браузері»'
      : '«Open in browser»';

  const hasSavedAccounts = rememberedAccounts.length > 0 || browserLocalProfiles.length > 0;

  // Dedicated, distraction-free professional handoff experience for TikTok / Instagram / Facebook WebViews
  if (isAuthReady && !firebaseUser && inAppBrowser.isInAppBrowser) {
    return (
      <div className="min-h-screen min-h-dvh flex flex-col bg-slate-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 relative overflow-x-hidden">
        {/* Top-Right Visual Pointer directly below TikTok/Instagram's native «•••» menu */}
        <div
          className="fixed top-2 right-3 z-40 pointer-events-none flex flex-col items-end"
          aria-hidden="true"
        >
          <div className="agro-tour-pointer-bob flex flex-col items-end">
            <svg
              className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mr-2 drop-shadow-xs"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 19V5" />
              <path d="M5 12l7-7 7 7" />
            </svg>
            <div className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-md flex items-center gap-1.5">
              <span>{isUk ? 'Натисніть' : 'Tap'}</span>
              <span className="px-1.5 py-0.5 rounded bg-white/20 tracking-widest leading-none">
                •••
              </span>
            </div>
          </div>
        </div>

        <main className="flex-1 flex items-center justify-center px-4 pt-16 pb-8">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#11192b] border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 space-y-5">
            {/* Compact Brand Identity */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                    />
                  </svg>
                </div>
                <span className="font-bold text-sm text-slate-900 dark:text-white leading-tight truncate">
                  Crop Protection
                </span>
              </div>

              <button
                type="button"
                onClick={() => setLanguage(isUk ? 'en' : 'uk')}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0"
              >
                {isUk ? 'EN' : 'UA'}
              </button>
            </div>

            {/* Calm, Executive Headline */}
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                {isUk
                  ? `Відкрийте в ${targetBrowserName} для входу в 1 клік`
                  : `Open in ${targetBrowserName} for 1-tap sign-in`}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isUk
                  ? `У ${targetBrowserName} підтягнеться ваш збережений профіль Google — вхід відбудеться миттєво, без ручного введення даних.`
                  : `${targetBrowserName} uses your saved Google profile for instant sign-in with no manual entry.`}
              </p>
            </div>

            {/* Android Auto-Redirect Status */}
            {isAutoRedirectingToBrowser && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin shrink-0" />
                <span>
                  {isUk
                    ? 'Переходимо у системний браузер…'
                    : 'Opening your system browser…'}
                </span>
              </div>
            )}

            {/* Clean 2-Step Visual Guide */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0d1424] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                  {isUk ? (
                    <>
                      Натисніть{' '}
                      <span className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-slate-200/90 dark:bg-slate-700 font-bold text-xs tracking-widest text-slate-900 dark:text-white align-middle">
                        •••
                      </span>{' '}
                      у правому верхньому куті {inAppBrowser.appNameUk}
                    </>
                  ) : (
                    <>
                      Tap{' '}
                      <span className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-slate-200/90 dark:bg-slate-700 font-bold text-xs tracking-widest text-slate-900 dark:text-white align-middle">
                        •••
                      </span>{' '}
                      in the top-right corner of {inAppBrowser.appNameEn}
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                  {isUk ? 'Оберіть ' : 'Select '}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {openInBrowserStepLabel}
                  </span>
                </div>
              </div>
            </div>

            {/* Platform-Specific Working Actions */}
            <div className="space-y-2.5">
              {inAppBrowser.isAndroid ? (
                <>
                  {inAppBrowser.androidGenericIntentUrl && (
                    <a
                      href={inAppBrowser.androidGenericIntentUrl}
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-sm shadow-xs transition-colors flex items-center justify-center gap-2"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-4 h-4 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        />
                      </svg>
                      <span>{isUk ? 'Відкрити в браузері' : 'Open in browser'}</span>
                    </a>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {inAppBrowser.androidBrowserIntentUrl && (
                      <a
                        href={inAppBrowser.androidBrowserIntentUrl}
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162038] hover:bg-slate-50 dark:hover:bg-[#1c2946] text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 text-center"
                      >
                        <span>{isUk ? 'Відкрити в Chrome' : 'Open in Chrome'}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 ${
                        linkCopied
                          ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                          : 'bg-white dark:bg-[#162038] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2946]'
                      }`}
                    >
                      <span>
                        {linkCopied
                          ? isUk
                            ? 'Скопійовано ✓'
                            : 'Copied ✓'
                          : isUk
                          ? 'Копіювати'
                          : 'Copy link'}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className={`w-full min-h-[48px] px-4 py-3 rounded-xl font-semibold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 ${
                      linkCopied
                        ? 'bg-emerald-700 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white'
                    }`}
                  >
                    {linkCopied ? (
                      <>
                        <CheckIcon className="w-4 h-4 shrink-0" />
                        <span>
                          {isUk
                            ? 'Посилання скопійовано — вставте в Safari'
                            : 'Link copied — paste into Safari'}
                        </span>
                      </>
                    ) : (
                      <>
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="w-4 h-4 shrink-0"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                          />
                        </svg>
                        <span>
                          {isUk ? 'Скопіювати посилання для Safari' : 'Copy link for Safari'}
                        </span>
                      </>
                    )}
                  </button>

                  {inAppBrowser.canNativeShare && (
                    <button
                      type="button"
                      onClick={() => void handleNativeShare()}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162038] hover:bg-slate-50 dark:hover:bg-[#1c2946] text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-4 h-4 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13"
                        />
                      </svg>
                      <span>
                        {isUk
                          ? 'Поділитися / Відкрити через iPhone'
                          : 'Share / Open via iPhone menu'}
                      </span>
                    </button>
                  )}

                  {(inAppBrowser.iosSafariUrl || inAppBrowser.iosChromeUrl) && (
                    <div className="pt-1 text-center">
                      <button
                        type="button"
                        onClick={() => setShowDirectIosLinks((prev) => !prev)}
                        className="text-[11px] font-medium text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                      >
                        {showDirectIosLinks
                          ? isUk
                            ? 'Сховати альтернативний перехід'
                            : 'Hide direct launch links'
                          : isUk
                          ? 'Або спробувати прямий перехід у браузер'
                          : 'Or try direct browser launch'}
                      </button>

                      {showDirectIosLinks && (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          {inAppBrowser.iosSafariUrl && (
                            <a
                              href={inAppBrowser.iosSafariUrl}
                              className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162038]"
                            >
                              Safari
                            </a>
                          )}
                          {inAppBrowser.iosChromeUrl && (
                            <a
                              href={inAppBrowser.iosChromeUrl}
                              className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162038]"
                            >
                              Chrome
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {onEnterDemoMode && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onEnterDemoMode}
                  className="w-full py-2.5 px-4 rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200 transition-colors flex items-center justify-center gap-2"
                >
                  <span>
                    {isUk
                      ? 'Переглянути демо-версію без входу'
                      : 'Explore demo without signing in'}
                  </span>
                </button>
              </div>
            )}

            <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-100 dark:border-slate-800">
              {isUk
                ? 'Потрібно зробити лише 1 раз — після входу браузер запам’ятає ваш профіль автоматично.'
                : 'You only need to do this once — your browser remembers your session automatically.'}
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-dvh flex flex-col bg-gray-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 transition-colors duration-150">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0d1424]/90 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
            </div>
            <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
              Crop Protection
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleThemeMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#19243b] transition-colors"
              aria-label={
                isDarkMode
                  ? isUk
                    ? 'Денний режим'
                    : 'Light mode'
                  : isUk
                  ? 'Нічний режим'
                  : 'Dark mode'
              }
              title={
                isDarkMode
                  ? isUk
                    ? 'Денний режим'
                    : 'Light mode'
                  : isUk
                  ? 'Нічний режим'
                  : 'Dark mode'
              }
            >
              {isDarkMode ? (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4 text-amber-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                  />
                </svg>
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                  />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLanguage(isUk ? 'en' : 'uk')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#19243b] transition-colors"
            >
              {isUk ? 'EN' : 'UA'}
            </button>
          </div>
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        {!isAuthReady ? (
          <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
            <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
            <span className="text-sm font-medium">
              {isUk ? 'Відновлення профілю з браузера…' : 'Restoring browser profile…'}
            </span>
          </div>
        ) : (
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2.5">
              <div className="mx-auto w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/80 dark:border-emerald-500/30">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-6 h-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  />
                </svg>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {isUk ? 'Вхід у профіль' : 'Sign in to your profile'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {hasSavedAccounts
                  ? isUk
                    ? 'Натисніть на ваш акаунт, збережений у браузері — дані профілю підтягнуться автоматично без ручного введення.'
                    : 'Click your browser-saved account below — your profile data binds automatically with no manual entry.'
                  : isUk
                  ? 'Оберіть ваш акаунт із браузера — профіль прив’яжеться автоматично без заповнення форм, логіна та пароля.'
                  : 'Choose your browser account — your profile binds automatically with no forms or passwords.'}
              </p>
            </div>

            {arrivedFromExternalRedirect && !authError && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
                {isUk
                  ? 'Чудово — сайт відкрито у браузері! Натисніть на ваш акаунт нижче, щоб миттєво увійти в профіль.'
                  : 'Great — opened in your browser! Tap your account below to enter your profile instantly.'}
              </div>
            )}

            {isUnverifiedAccount && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-2">
                <p>
                  {isUk
                    ? 'Електронну пошту цього облікового запису не підтверджено. Будь ласка, увійдіть через підтверджений акаунт Google.'
                    : 'This account email is not verified. Please sign in with a verified Google account.'}
                </p>
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-xs font-semibold underline hover:text-amber-700 dark:hover:text-amber-100"
                >
                  {isUk ? 'Вийти та обрати інший акаунт' : 'Sign out and choose another account'}
                </button>
              </div>
            )}

            {authError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3.5 text-xs sm:text-sm text-rose-800 dark:text-rose-200 space-y-2">
                <p>{authError}</p>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="text-xs font-semibold underline text-rose-700 dark:text-rose-300"
                >
                  {linkCopied
                    ? isUk
                      ? 'Посилання скопійовано ✓'
                      : 'Link copied ✓'
                    : isUk
                    ? 'Скопіювати посилання, щоб відкрити в Chrome / Safari'
                    : 'Copy link to open in Chrome / Safari'}
                </button>
              </div>
            )}

            <div className="space-y-3">
              {/* Saved Google accounts detected in browser */}
              {rememberedAccounts.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
                    {isUk ? 'Акаунти у вашому браузері' : 'Accounts in your browser'}
                  </div>

                  {rememberedAccounts.map((account) => {
                    const safeAvatarUrl =
                      !failedAvatars[account.id] ? getSafeAvatarUrl(account.photoURL) : null;
                    const isThisLoading =
                      isGoogleSigningIn &&
                      (activeSignInAccountId === account.id ||
                        (activeSignInAccountId === null && rememberedAccounts[0]?.id === account.id));
                    const metadataLine = [account.farmName, account.email]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <div
                        key={account.id}
                        className="group flex items-stretch gap-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => handleAccountClick(account)}
                          disabled={isGoogleSigningIn}
                          className="flex-1 min-w-0 min-h-[58px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#152036] hover:bg-emerald-50/60 dark:hover:bg-[#1a2844] active:bg-emerald-50 disabled:opacity-60 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500/70 shadow-xs transition-colors flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
                        >
                          {isThisLoading ? (
                            <div className="w-full flex items-center justify-center gap-2.5 py-1">
                              <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin shrink-0" />
                              <span className="font-semibold text-sm text-slate-800 dark:text-slate-100">
                                {isUk ? 'Вхід у профіль…' : 'Entering profile…'}
                              </span>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-3 min-w-0 text-left">
                                {safeAvatarUrl ? (
                                  <img
                                    src={safeAvatarUrl}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedAvatars((prev) => ({ ...prev, [account.id]: true }))
                                    }
                                    className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-600 shrink-0"
                                  />
                                ) : (
                                  <span className="w-10 h-10 rounded-full bg-emerald-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                                    {getAccountInitials(account.displayName, account.email)}
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                    {account.displayName}
                                  </div>
                                  {metadataLine && (
                                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                      {metadataLine}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="hidden sm:inline text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                  {isUk ? 'Увійти' : 'Sign in'}
                                </span>
                                <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                              </div>
                            </>
                          )}
                        </button>

                        {account.email && !isGoogleSigningIn && (
                          <button
                            type="button"
                            onClick={() => onRemoveRememberedAccount(account.email!)}
                            className="px-2 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-slate-700 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors flex items-center justify-center shrink-0"
                            title={
                              isUk
                                ? 'Прибрати акаунт зі списку цього браузера'
                                : 'Remove account from this browser'
                            }
                            aria-label={
                              isUk
                                ? `Прибрати ${account.displayName} зі списку`
                                : `Remove ${account.displayName}`
                            }
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="w-4 h-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth="2"
                              aria-hidden="true"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6 18L18 6M6 6l12 12"
                              />
                            </svg>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Browser-saved local profile(s) with existing farm / plans ready to bind on first sign-in */}
              {browserLocalProfiles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 px-0.5">
                    {isUk
                      ? 'Профіль, збережений у браузері (автоприв’язка)'
                      : 'Profile saved in browser (auto-bind)'}
                  </div>

                  {browserLocalProfiles.map((localProfile) => {
                    const isThisLoading =
                      isGoogleSigningIn && activeSignInAccountId === localProfile.id;
                    const recordsCount = localProfile.localRecordsCount || 0;
                    const detailsParts = [
                      localProfile.farmName && localProfile.farmName !== localProfile.displayName
                        ? localProfile.farmName
                        : undefined,
                      localProfile.region,
                      recordsCount > 0
                        ? isUk
                          ? `${recordsCount} збережених записів`
                          : `${recordsCount} saved records`
                        : isUk
                        ? 'Дані профілю з браузера'
                        : 'Browser profile data',
                    ].filter(Boolean);

                    return (
                      <button
                        key={localProfile.id}
                        type="button"
                        onClick={() => handleAccountClick(localProfile)}
                        disabled={isGoogleSigningIn}
                        className="w-full min-h-[58px] px-3.5 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 disabled:opacity-60 text-slate-900 dark:text-slate-100 border border-emerald-300/90 dark:border-emerald-500/40 shadow-xs transition-colors flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
                      >
                        {isThisLoading ? (
                          <div className="w-full flex items-center justify-center gap-2.5 py-1">
                            <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin shrink-0" />
                            <span className="font-semibold text-sm text-emerald-900 dark:text-emerald-100">
                              {isUk ? 'Прив’язка профілю…' : 'Binding profile…'}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-3 min-w-0 text-left">
                              <span className="w-10 h-10 rounded-full bg-emerald-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                                {getAccountInitials(localProfile.displayName)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {localProfile.displayName}
                                </div>
                                <div className="text-xs text-emerald-800/80 dark:text-emerald-300/85 truncate">
                                  {detailsParts.join(' · ')}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                                {isUk ? 'Увійти' : 'Sign in'}
                              </span>
                              <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                            </div>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Native Google Identity Services personalized button ("Продовжити як <Account Name>")
                  auto-rendered when browser's Google session is detected on an authorized origin */}
              {isGisButtonReady && rememberedAccounts.length === 0 && (
                <div className="space-y-1.5">
                  <div
                    ref={gisButtonHostRef}
                    className="w-full flex justify-center min-h-[44px]"
                  />
                </div>
              )}

              {/* Primary 1-click button when no browser accounts or GIS button are shown yet */}
              {rememberedAccounts.length === 0 && !isGisButtonReady && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSignInAccountId('primary-google');
                    void onSignInGoogle({
                      forceAccountPicker: false,
                      bindLocalProfileId: browserLocalProfiles[0]?.localProfileId,
                    });
                  }}
                  disabled={isGoogleSigningIn}
                  className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-white dark:bg-[#152036] hover:bg-emerald-50/60 dark:hover:bg-[#1a2844] active:bg-emerald-50 disabled:opacity-60 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 hover:border-emerald-500 font-semibold text-sm sm:text-base shadow-xs transition-colors flex items-center justify-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
                >
                  {isGoogleSigningIn && activeSignInAccountId === 'primary-google' ? (
                    <>
                      <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                      <span>{isUk ? 'Вхід у профіль…' : 'Signing in…'}</span>
                    </>
                  ) : (
                    <>
                      <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                      <span>
                        {isUk
                          ? 'Увійти через акаунт браузера (Google)'
                          : 'Sign in with browser Google account'}
                      </span>
                    </>
                  )}
                </button>
              )}

              {/* Switch / choose another Google account */}
              {(rememberedAccounts.length > 0 || isGisButtonReady) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSignInAccountId('other-google');
                    void onSignInGoogle({ forceAccountPicker: true });
                  }}
                  disabled={isGoogleSigningIn}
                  className="w-full py-2.5 px-3 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#152036] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isGoogleSigningIn && activeSignInAccountId === 'other-google' ? (
                    <>
                      <span className="w-3.5 h-3.5 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                      <span>{isUk ? 'Відкриття вибору акаунту…' : 'Opening account picker…'}</span>
                    </>
                  ) : (
                    <>
                      <GoogleLogoIcon className="w-4 h-4 shrink-0" />
                      <span>
                        {isUk
                          ? 'Обрати інший акаунт Google'
                          : 'Choose another Google account'}
                      </span>
                    </>
                  )}
                </button>
              )}

              {onEnterDemoMode && !isUnverifiedAccount && (
                <button
                  type="button"
                  onClick={onEnterDemoMode}
                  disabled={isGoogleSigningIn}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 disabled:opacity-60 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200 transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
                >
                  <span>
                    {isUk
                      ? 'Переглянути демо-версію без входу'
                      : 'Explore demo without signing in'}
                  </span>
                </button>
              )}

              <p className="text-center text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                {isUk
                  ? 'Дані вашого акаунту прив’язуються при першому вході — повторно нічого заповнювати не потрібно.'
                  : 'Your account profile binds automatically on first sign-in — no manual entry needed.'}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <CheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {isUk
                    ? 'Автоматичне перенесення імені, фото та збереженого профілю з браузера'
                    : 'Automatic sync of your name, avatar, and browser-saved profile data'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {isUk
                    ? 'Особисте хмарне збереження господарств, планів і складів'
                    : 'Private cloud storage for your farms, plans, and warehouse stock'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {isUk
                    ? 'Доступ із комп’ютера та смартфона в один клік без пароля'
                    : '1-click access across desktop and mobile without passwords'}
                </span>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
        © {new Date().getFullYear()} {isUk ? 'Всі права захищені' : 'All rights reserved'}
      </footer>
    </div>
  );
};

export default AuthGateScreen;
