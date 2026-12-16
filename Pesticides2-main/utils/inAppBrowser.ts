export type InAppBrowserKind =
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'viber'
  | 'telegram'
  | 'other'
  | null;

export interface InAppBrowserInfo {
  isInAppBrowser: boolean;
  kind: InAppBrowserKind;
  appNameUk: string;
  appNameEn: string;
  isAndroid: boolean;
  isIOS: boolean;
  androidBrowserIntentUrl: string | null;
  androidGenericIntentUrl: string | null;
  iosSafariUrl: string | null;
  iosChromeUrl: string | null;
  canNativeShare: boolean;
  externalBrowserUrl: string;
  currentUrl: string;
}

const AUTO_REDIRECT_SESSION_KEY = 'agro_auto_browser_redirect_attempted';
const EXPLICIT_LOGOUT_SESSION_KEY = 'agro_explicit_logout';
const AUTO_AUTH_PARAM = 'auto_auth';

export function buildExternalBrowserUrl(rawUrl: string, withAutoAuth = true): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return rawUrl;
    }
    if (withAutoAuth) {
      parsed.searchParams.set(AUTO_AUTH_PARAM, '1');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function detectInAppBrowser(): InAppBrowserInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isInAppBrowser: false,
      kind: null,
      appNameUk: '',
      appNameEn: '',
      isAndroid: false,
      isIOS: false,
      androidBrowserIntentUrl: null,
      androidGenericIntentUrl: null,
      iosSafariUrl: null,
      iosChromeUrl: null,
      canNativeShare: false,
      externalBrowserUrl: '',
      currentUrl: '',
    };
  }

  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);

  let kind: InAppBrowserKind = null;
  let appNameUk = '';
  let appNameEn = '';

  if (/TikTok|musical_ly|BytedanceWebview|ByteLocale|Trill|aweme/i.test(ua)) {
    kind = 'tiktok';
    appNameUk = 'TikTok';
    appNameEn = 'TikTok';
  } else if (/Instagram/i.test(ua)) {
    kind = 'instagram';
    appNameUk = 'Instagram';
    appNameEn = 'Instagram';
  } else if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) {
    kind = 'facebook';
    appNameUk = 'Facebook / Messenger';
    appNameEn = 'Facebook / Messenger';
  } else if (/Viber/i.test(ua)) {
    kind = 'viber';
    appNameUk = 'Viber';
    appNameEn = 'Viber';
  } else if (/Telegram/i.test(ua)) {
    kind = 'telegram';
    appNameUk = 'Telegram';
    appNameEn = 'Telegram';
  } else if (
    /LinkedInApp|Snapchat|Line\/|MicroMessenger/i.test(ua) ||
    (isAndroid && /; wv\)/i.test(ua))
  ) {
    kind = 'other';
    appNameUk = 'вбудованому додатку';
    appNameEn = 'in-app browser';
  }

  const currentUrl = window.location.href || '';
  const externalBrowserUrl = buildExternalBrowserUrl(currentUrl, true);
  let androidBrowserIntentUrl: string | null = null;
  let androidGenericIntentUrl: string | null = null;
  let iosSafariUrl: string | null = null;
  let iosChromeUrl: string | null = null;

  if (externalBrowserUrl) {
    try {
      const parsed = new URL(externalBrowserUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const scheme = parsed.protocol.replace(':', '');
        const withoutProtocol = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;

        if (isAndroid) {
          // Opens system default external browser (Chrome, Samsung Internet, etc.) without looping back into WebView.
          androidGenericIntentUrl = `intent://${withoutProtocol}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
          // Explicit Chrome target for users who prefer Chrome directly.
          androidBrowserIntentUrl = `intent://${withoutProtocol}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.android.chrome;end`;
        } else if (isIOS && parsed.protocol === 'https:') {
          iosSafariUrl = `x-safari-https://${withoutProtocol}`;
          iosChromeUrl = `googlechromes://${withoutProtocol}`;
        }
      }
    } catch {
      androidBrowserIntentUrl = null;
      androidGenericIntentUrl = null;
      iosSafariUrl = null;
      iosChromeUrl = null;
    }
  }

  const canNativeShare = typeof navigator.share === 'function';

  return {
    isInAppBrowser: kind !== null,
    kind,
    appNameUk,
    appNameEn,
    isAndroid,
    isIOS,
    androidBrowserIntentUrl,
    androidGenericIntentUrl,
    iosSafariUrl,
    iosChromeUrl,
    canNativeShare,
    externalBrowserUrl,
    currentUrl,
  };
}

/**
 * Attempts a one-time automatic redirect out of Android in-app WebViews (TikTok/Instagram/etc.)
 * into the user's system browser so their saved Google profile can be used immediately.
 */
export function attemptAutoRedirectToExternalBrowser(info: InAppBrowserInfo): boolean {
  if (typeof window === 'undefined') return false;
  const targetIntent = info.androidGenericIntentUrl || info.androidBrowserIntentUrl;
  if (!info.isInAppBrowser || !info.isAndroid || !targetIntent) {
    return false;
  }
  try {
    if (window.sessionStorage.getItem(AUTO_REDIRECT_SESSION_KEY) === '1') {
      return false;
    }
    window.sessionStorage.setItem(AUTO_REDIRECT_SESSION_KEY, '1');
  } catch {
    // Proceed even if sessionStorage is restricted in WebView
  }
  window.location.href = targetIntent;
  return true;
}

export async function shareLinkNatively(url: string, title: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || !url) {
    return false;
  }
  try {
    await navigator.share({ title, url });
    return true;
  } catch {
    return false;
  }
}

export function consumeAutoAuthQueryParam(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(window.location.href);
    const hasFlag = parsed.searchParams.get(AUTO_AUTH_PARAM) === '1';
    if (hasFlag) {
      parsed.searchParams.delete(AUTO_AUTH_PARAM);
      const cleanUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      window.history.replaceState(null, '', cleanUrl || '/');
    }
    return hasFlag;
  } catch {
    return false;
  }
}

export function markExplicitLogoutInSession(): void {
  try {
    window.sessionStorage.setItem(EXPLICIT_LOGOUT_SESSION_KEY, '1');
  } catch {
    // ignore
  }
}

export function clearExplicitLogoutInSession(): void {
  try {
    window.sessionStorage.removeItem(EXPLICIT_LOGOUT_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function wasExplicitLogoutInSession(): boolean {
  try {
    return window.sessionStorage.getItem(EXPLICIT_LOGOUT_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export async function copyCurrentLinkToClipboard(url: string): Promise<boolean> {
  if (!url) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fallback below for restricted WebViews (e.g., TikTok / Instagram iOS)
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
