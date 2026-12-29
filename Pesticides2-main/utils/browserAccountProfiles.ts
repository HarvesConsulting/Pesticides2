import { PlotType, UserProfile } from '../types';
import {
  countLocalWorkspaceRecords,
  loadLocalWorkspaceData,
} from '../services/localProfileService';
import { getLocalFarmProfiles } from '../services/farmProfileDbService';

const REMEMBERED_ACCOUNTS_STORAGE_KEY = 'agro_browser_saved_accounts_v2';
const LEGACY_REMEMBERED_ACCOUNT_KEY = 'agro_last_google_account_hint_v1';
const BOUND_LOCAL_PROFILES_STORAGE_KEY = 'agro_bound_local_profiles_v1';
const MAX_REMEMBERED_ACCOUNTS = 5;

const GENERIC_LOCAL_PROFILE_NAMES = new Set([
  'гість (локальний профіль)',
  'гість',
  'guest',
  'guest (local profile)',
  'локальний профіль',
  'local profile',
  'агроном',
]);

const GENERIC_FARM_NAMES = new Set([
  'основне господарство',
  'main farm',
  'default farm',
]);

export interface BrowserSavedAccount {
  id: string;
  source: 'google' | 'local';
  email?: string;
  displayName: string;
  photoURL?: string;
  farmName?: string;
  roleTitle?: string;
  region?: string;
  phone?: string;
  defaultAreaUnit?: 'га' | 'соток';
  defaultPlotType?: PlotType;
  localProfileId?: string;
  localRecordsCount?: number;
  lastUsedAtMs: number;
}

export interface BrowserProfileSeed {
  displayName?: string;
  farmName?: string;
  roleTitle?: string;
  region?: string;
  phone?: string;
  defaultAreaUnit?: 'га' | 'соток';
  defaultPlotType?: PlotType;
  sourceLocalProfileId?: string;
}

export interface RememberedGoogleAccountInput {
  email: string;
  displayName?: string;
  photoURL?: string;
  farmName?: string;
  roleTitle?: string;
  region?: string;
  phone?: string;
  defaultAreaUnit?: 'га' | 'соток';
  defaultPlotType?: PlotType;
}

function sanitizeOptionalHttpsUrl(raw?: string | null): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString().slice(0, 500) : undefined;
  } catch {
    return undefined;
  }
}

function sanitizeText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function isMeaningfulProfileName(name?: string | null): boolean {
  const normalized = (name || '').trim().toLowerCase();
  return Boolean(normalized) && !GENERIC_LOCAL_PROFILE_NAMES.has(normalized);
}

export function isMeaningfulFarmName(name?: string | null): boolean {
  const normalized = (name || '').trim().toLowerCase();
  return Boolean(normalized) && !GENERIC_FARM_NAMES.has(normalized);
}

function normalizeStoredGoogleAccount(raw: unknown): BrowserSavedAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const email = sanitizeText(obj.email, 200);
  if (!email || !email.includes('@')) return null;

  const fallbackName = email.split('@')[0] || 'Агроном';
  const displayName = sanitizeText(obj.displayName, 120) || fallbackName;
  const lastUsedAtMs =
    typeof obj.lastUsedAtMs === 'number' && Number.isFinite(obj.lastUsedAtMs)
      ? obj.lastUsedAtMs
      : Date.now();

  return {
    id: `google:${email.toLowerCase()}`,
    source: 'google',
    email,
    displayName,
    photoURL: sanitizeOptionalHttpsUrl(typeof obj.photoURL === 'string' ? obj.photoURL : undefined),
    farmName: sanitizeText(obj.farmName, 140),
    roleTitle: sanitizeText(obj.roleTitle, 100),
    region: sanitizeText(obj.region, 100),
    phone: sanitizeText(obj.phone, 40),
    defaultAreaUnit: obj.defaultAreaUnit === 'соток' ? 'соток' : obj.defaultAreaUnit === 'га' ? 'га' : undefined,
    defaultPlotType: obj.defaultPlotType === 'home' ? 'home' : obj.defaultPlotType === 'field' ? 'field' : undefined,
    lastUsedAtMs,
  };
}

function persistRememberedGoogleAccounts(accounts: BrowserSavedAccount[]): void {
  const trimmed = accounts.slice(0, MAX_REMEMBERED_ACCOUNTS);
  try {
    localStorage.setItem(REMEMBERED_ACCOUNTS_STORAGE_KEY, JSON.stringify(trimmed));
    if (trimmed.length > 0) {
      const primary = trimmed[0];
      localStorage.setItem(
        LEGACY_REMEMBERED_ACCOUNT_KEY,
        JSON.stringify({
          email: primary.email,
          displayName: primary.displayName,
          photoURL: primary.photoURL,
        })
      );
    } else {
      localStorage.removeItem(LEGACY_REMEMBERED_ACCOUNT_KEY);
    }
  } catch {
    // Ignore storage quota/restriction errors
  }
}

export function readRememberedGoogleAccounts(): BrowserSavedAccount[] {
  const accounts: BrowserSavedAccount[] = [];
  const seenEmails = new Set<string>();

  try {
    const rawList = localStorage.getItem(REMEMBERED_ACCOUNTS_STORAGE_KEY);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const normalized = normalizeStoredGoogleAccount(item);
          if (normalized && normalized.email) {
            const key = normalized.email.toLowerCase();
            if (!seenEmails.has(key)) {
              seenEmails.add(key);
              accounts.push(normalized);
            }
          }
        }
      }
    }
  } catch {
    // Ignore parse errors
  }

  // Seamlessly migrate legacy single remembered Google account if present
  try {
    const legacyRaw = localStorage.getItem(LEGACY_REMEMBERED_ACCOUNT_KEY);
    if (legacyRaw) {
      const legacy = normalizeStoredGoogleAccount(JSON.parse(legacyRaw));
      if (legacy && legacy.email) {
        const key = legacy.email.toLowerCase();
        if (!seenEmails.has(key)) {
          seenEmails.add(key);
          accounts.push(legacy);
        }
      }
    }
  } catch {
    // Ignore legacy parse errors
  }

  return accounts
    .sort((a, b) => b.lastUsedAtMs - a.lastUsedAtMs)
    .slice(0, MAX_REMEMBERED_ACCOUNTS);
}

export function upsertRememberedGoogleAccount(
  input: RememberedGoogleAccountInput
): BrowserSavedAccount[] {
  const email = sanitizeText(input.email, 200);
  if (!email || !email.includes('@')) {
    return readRememberedGoogleAccounts();
  }

  const normalizedKey = email.toLowerCase();
  const existingList = readRememberedGoogleAccounts();
  const existing = existingList.find((acc) => acc.email?.toLowerCase() === normalizedKey);

  const fallbackName = email.split('@')[0] || 'Агроном';
  const nextDisplayName =
    sanitizeText(input.displayName, 120) || existing?.displayName || fallbackName;

  const merged: BrowserSavedAccount = {
    id: `google:${normalizedKey}`,
    source: 'google',
    email,
    displayName: nextDisplayName,
    photoURL: sanitizeOptionalHttpsUrl(input.photoURL) || existing?.photoURL,
    farmName:
      input.farmName !== undefined
        ? sanitizeText(input.farmName, 140)
        : existing?.farmName,
    roleTitle:
      input.roleTitle !== undefined
        ? sanitizeText(input.roleTitle, 100)
        : existing?.roleTitle,
    region:
      input.region !== undefined
        ? sanitizeText(input.region, 100)
        : existing?.region,
    phone:
      input.phone !== undefined
        ? sanitizeText(input.phone, 40)
        : existing?.phone,
    defaultAreaUnit: input.defaultAreaUnit ?? existing?.defaultAreaUnit,
    defaultPlotType: input.defaultPlotType ?? existing?.defaultPlotType,
    lastUsedAtMs: Date.now(),
  };

  const nextList = [
    merged,
    ...existingList.filter((acc) => acc.email?.toLowerCase() !== normalizedKey),
  ].slice(0, MAX_REMEMBERED_ACCOUNTS);

  persistRememberedGoogleAccounts(nextList);
  return nextList;
}

export function removeRememberedGoogleAccount(email: string): BrowserSavedAccount[] {
  const normalizedKey = email.trim().toLowerCase();
  const nextList = readRememberedGoogleAccounts().filter(
    (acc) => acc.email?.toLowerCase() !== normalizedKey
  );
  persistRememberedGoogleAccounts(nextList);
  return nextList;
}

export function buildBindableLocalProfileAccounts(
  localProfiles: UserProfile[]
): BrowserSavedAccount[] {
  const results: BrowserSavedAccount[] = [];

  for (const profile of localProfiles) {
    if (profile.uid === 'demo_preview_profile') {
      continue;
    }
    const localFarms = getLocalFarmProfiles(profile.uid);
    const defaultFarm = localFarms.find((f) => f.isDefault) || localFarms[0];
    const farmNameFromFarms = isMeaningfulFarmName(defaultFarm?.farmName)
      ? defaultFarm?.farmName?.trim()
      : undefined;
    const effectiveFarmName = isMeaningfulFarmName(profile.farmName)
      ? profile.farmName?.trim()
      : farmNameFromFarms;

    const localData = loadLocalWorkspaceData(profile.uid);
    const localRecordsCount = countLocalWorkspaceRecords(localData);
    const hasCustomName = isMeaningfulProfileName(profile.displayName);
    const hasCustomMetadata = Boolean(
      effectiveFarmName ||
        profile.region?.trim() ||
        profile.roleTitle?.trim() ||
        profile.phone?.trim()
    );

    if (!hasCustomName && !hasCustomMetadata && localRecordsCount === 0) {
      continue;
    }

    const displayName = hasCustomName
      ? profile.displayName.trim()
      : effectiveFarmName || profile.displayName.trim() || 'Профіль браузера';

    results.push({
      id: `local:${profile.uid}`,
      source: 'local',
      displayName: displayName.slice(0, 120),
      farmName: effectiveFarmName?.slice(0, 140),
      roleTitle: sanitizeText(profile.roleTitle, 100),
      region: sanitizeText(profile.region || defaultFarm?.region, 100),
      phone: sanitizeText(profile.phone, 40),
      defaultAreaUnit: profile.defaultAreaUnit === 'соток' ? 'соток' : 'га',
      defaultPlotType: profile.defaultPlotType === 'home' ? 'home' : 'field',
      localProfileId: profile.uid,
      localRecordsCount,
      lastUsedAtMs: profile.updatedAtMs || profile.lastLoginAtMs || profile.createdAtMs || Date.now(),
    });
  }

  return results.sort((a, b) => b.lastUsedAtMs - a.lastUsedAtMs);
}

export function resolveBrowserProfileSeed(options: {
  email?: string | null;
  preferredLocalProfileId?: string;
  localProfiles: UserProfile[];
}): BrowserProfileSeed | undefined {
  const rememberedAccounts = readRememberedGoogleAccounts();
  const emailKey = (options.email || '').trim().toLowerCase();
  const matchedGoogleAccount = emailKey
    ? rememberedAccounts.find((acc) => acc.email?.toLowerCase() === emailKey)
    : undefined;

  const bindableLocals = buildBindableLocalProfileAccounts(options.localProfiles);
  const chosenLocal =
    (options.preferredLocalProfileId
      ? bindableLocals.find((p) => p.localProfileId === options.preferredLocalProfileId)
      : undefined) || bindableLocals[0];

  const seed: BrowserProfileSeed = {
    displayName:
      (chosenLocal && isMeaningfulProfileName(chosenLocal.displayName)
        ? chosenLocal.displayName
        : undefined) ||
      (matchedGoogleAccount && isMeaningfulProfileName(matchedGoogleAccount.displayName)
        ? matchedGoogleAccount.displayName
        : undefined),
    farmName: chosenLocal?.farmName || matchedGoogleAccount?.farmName,
    roleTitle: chosenLocal?.roleTitle || matchedGoogleAccount?.roleTitle,
    region: chosenLocal?.region || matchedGoogleAccount?.region,
    phone: chosenLocal?.phone || matchedGoogleAccount?.phone,
    defaultAreaUnit: chosenLocal?.defaultAreaUnit || matchedGoogleAccount?.defaultAreaUnit,
    defaultPlotType: chosenLocal?.defaultPlotType || matchedGoogleAccount?.defaultPlotType,
    sourceLocalProfileId: chosenLocal?.localProfileId,
  };

  const hasAnyValue = Boolean(
    seed.displayName ||
      seed.farmName ||
      seed.roleTitle ||
      seed.region ||
      seed.phone ||
      seed.defaultAreaUnit ||
      seed.defaultPlotType ||
      seed.sourceLocalProfileId
  );

  return hasAnyValue ? seed : undefined;
}

function readBoundLocalProfileMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(BOUND_LOCAL_PROFILES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, number>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function hasLocalProfileBeenBoundToUid(uid: string, localProfileId: string): boolean {
  const key = `${uid}::${localProfileId}`;
  const map = readBoundLocalProfileMap();
  return Boolean(map[key]);
}

export function markLocalProfileBoundToUid(uid: string, localProfileId: string): void {
  const key = `${uid}::${localProfileId}`;
  const map = readBoundLocalProfileMap();
  map[key] = Date.now();
  try {
    localStorage.setItem(BOUND_LOCAL_PROFILES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/**
 * Stores a lightweight FederatedCredential in browsers that support the Credential Management API
 * so the browser can offer the account name/avatar even if site storage is cleared.
 */
export async function storeBrowserFederatedAccount(account: {
  email: string;
  displayName?: string;
  photoURL?: string;
}): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  const email = account.email.trim();
  if (!email) return;

  try {
    const win = window as unknown as {
      FederatedCredential?: new (data: {
        id: string;
        provider: string;
        name?: string;
        iconURL?: string;
      }) => Credential;
    };
    if (!win.FederatedCredential || !navigator.credentials || typeof navigator.credentials.store !== 'function') {
      return;
    }
    const safeIconUrl = sanitizeOptionalHttpsUrl(account.photoURL);
    const cred = new win.FederatedCredential({
      id: email,
      provider: 'https://accounts.google.com',
      name: sanitizeText(account.displayName, 120) || email.split('@')[0],
      ...(safeIconUrl ? { iconURL: safeIconUrl } : {}),
    });
    await navigator.credentials.store(cred);
  } catch {
    // Gracefully ignore in unsupported browsers or restricted iframes
  }
}

/**
 * Silently checks the browser's Credential Manager for a previously saved Google FederatedCredential.
 */
export async function detectBrowserFederatedAccount(): Promise<BrowserSavedAccount | null> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  try {
    if (!navigator.credentials || typeof navigator.credentials.get !== 'function') {
      return null;
    }
    const cred = await navigator.credentials.get({
      federated: {
        providers: ['https://accounts.google.com'],
      },
      mediation: 'silent',
    } as CredentialRequestOptions);

    if (!cred || cred.type !== 'federated') {
      return null;
    }

    const fedCred = cred as Credential & {
      id?: string;
      name?: string;
      iconURL?: string;
    };
    const email = sanitizeText(fedCred.id, 200);
    if (!email || !email.includes('@')) {
      return null;
    }

    return {
      id: `google:${email.toLowerCase()}`,
      source: 'google',
      email,
      displayName: sanitizeText(fedCred.name, 120) || email.split('@')[0] || 'Агроном',
      photoURL: sanitizeOptionalHttpsUrl(fedCred.iconURL),
      lastUsedAtMs: Date.now(),
    };
  } catch {
    return null;
  }
}

export interface GoogleIdentityCredentialResponse {
  credential?: string;
  select_by?: string;
}

export interface GoogleIdentityPromptNotification {
  isDisplayMoment?: () => boolean;
  isDisplayed?: () => boolean;
  isNotDisplayed?: () => boolean;
  getNotDisplayedReason?: () => string;
  isSkippedMoment?: () => boolean;
  getSkippedReason?: () => string;
  isDismissedMoment?: () => boolean;
  getDismissedReason?: () => string;
}

export interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleIdentityCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_prompt?: boolean;
    context?: 'signin' | 'signup' | 'use';
    itp_support?: boolean;
  }) => void;
  prompt: (momentListener?: (notification: GoogleIdentityPromptNotification) => void) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number | string;
      locale?: string;
    }
  ) => void;
  cancel: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsIdApi;
      };
    };
  }
}

let gisLoadPromise: Promise<boolean> | null = null;

/**
 * Loads Google Identity Services (gsi/client) on demand so browsers with an active Google session
 * can render a personalized 1-click "Continue as <Account Name>" button & One Tap / FedCM prompt.
 */
export function loadGoogleIdentityScript(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(true);
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      if (window.google?.accounts?.id) {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.id)), {
        once: true,
      });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.id));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}
