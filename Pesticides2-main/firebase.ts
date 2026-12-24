import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

// Keep the user's Google session saved in the browser across reloads and restarts.
let persistenceReadyPromise: Promise<void> | null = null;
export function ensureBrowserAuthPersistence(): Promise<void> {
  if (!persistenceReadyPromise) {
    persistenceReadyPromise = (async () => {
      try {
        await setPersistence(auth, indexedDBLocalPersistence);
      } catch {
        try {
          await setPersistence(auth, browserLocalPersistence);
        } catch {
          // Fallback to Firebase Auth default persistence if browser storage is restricted
        }
      }
    })();
  }
  return persistenceReadyPromise;
}

void ensureBrowserAuthPersistence();

export const googleProvider = new GoogleAuthProvider();

export function createGoogleAuthProvider(options?: {
  loginHint?: string;
  forceAccountPicker?: boolean;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  const params: Record<string, string> = {};
  if (options?.forceAccountPicker) {
    params.prompt = 'select_account';
  } else if (options?.loginHint && options.loginHint.trim()) {
    params.login_hint = options.loginHint.trim();
  }
  if (Object.keys(params).length > 0) {
    provider.setCustomParameters(params);
  }
  return provider;
}

export const FIREBASE_OAUTH_CLIENT_ID =
  typeof (firebaseConfig as { oAuthClientId?: unknown }).oAuthClientId === 'string'
    ? ((firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '').trim()
    : '';

export function createGoogleIdTokenCredential(idToken: string) {
  return GoogleAuthProvider.credential(idToken);
}

export const FIRESTORE_DATABASE_CONSOLE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const QUOTA_ERROR_PATTERN = /quota\s*(limit\s*)?exceeded|free daily .* units|resource[-_ ]exhausted/i;
let hasLoggedQuotaWarning = false;

export function isFirestoreQuotaError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object' && error !== null) {
    if ((error as { name?: unknown }).name === 'FirestoreQuotaError') {
      return true;
    }
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.toLowerCase().includes('resource-exhausted')) {
      return true;
    }
  }
  const message = error instanceof Error ? error.message : String(error);
  if (QUOTA_ERROR_PATTERN.test(message)) {
    return true;
  }
  if (message.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(message) as { error?: unknown };
      if (typeof parsed.error === 'string' && QUOTA_ERROR_PATTERN.test(parsed.error)) {
        return true;
      }
    } catch {
      // ignore non-JSON message
    }
  }
  return false;
}

export function formatFirestoreUiError(error: unknown, fallbackMessage: string): string {
  if (isFirestoreQuotaError(error)) {
    return 'Вичерпано безкоштовну добову квоту читання Firestore. Квота автоматично оновиться опівночі за тихоокеанським часом (PT).';
  }
  if (error instanceof Error) {
    const raw = error.message.trim();
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { error?: unknown };
        if (typeof parsed.error === 'string' && parsed.error.trim()) {
          return parsed.error.trim();
        }
      } catch {
        // ignore JSON parse failure
      }
    }
    return raw || fallbackMessage;
  }
  return fallbackMessage;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };

  if (isFirestoreQuotaError(error)) {
    if (!hasLoggedQuotaWarning) {
      hasLoggedQuotaWarning = true;
      console.warn(
        `Firestore free daily quota exceeded (${operationType} ${path || ''}). Resets at midnight Pacific Time. Upgrade: ${FIRESTORE_DATABASE_CONSOLE_URL}`
      );
    }
    const quotaErr = new Error(JSON.stringify(errInfo));
    quotaErr.name = 'FirestoreQuotaError';
    throw quotaErr;
  }

  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
