import {
  collection,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { PlotType, UpdateUserProfileInput, UserProfile } from '../types';

const COLLECTION_NAME = 'users';

export const ADMIN_EMAIL = 'lashyn.aleksandr@gmail.com';

export function isAdminFirebaseUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === ADMIN_EMAIL
  );
}

export interface AdminUniqueUsersStats {
  totalUniqueUsers: number;
  activeLast30Days: number;
  fetchedAtMs: number;
}

function getTimestampMillis(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function sanitizeOptionalHttpsUrl(raw: string | null | undefined): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed || !trimmed.startsWith('https://')) {
    return undefined;
  }
  return trimmed.slice(0, 500);
}

function mapDocToUserProfile(uid: string, data: Record<string, unknown>): UserProfile {
  return {
    uid,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
    farmName: typeof data.farmName === 'string' ? data.farmName : undefined,
    roleTitle: typeof data.roleTitle === 'string' ? data.roleTitle : undefined,
    region: typeof data.region === 'string' ? data.region : undefined,
    phone: typeof data.phone === 'string' ? data.phone : undefined,
    defaultAreaUnit: data.defaultAreaUnit === 'соток' ? 'соток' : 'га',
    defaultPlotType: data.defaultPlotType === 'home' ? 'home' : 'field',
    createdAtMs: getTimestampMillis(data.createdAt),
    updatedAtMs: getTimestampMillis(data.updatedAt),
    lastLoginAtMs: getTimestampMillis(data.lastLoginAt),
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const docPath = `${COLLECTION_NAME}/${user.uid}`;
  const docRef = doc(db, COLLECTION_NAME, user.uid);

  let snap;
  try {
    snap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  const email = (user.email || '').trim().slice(0, 200);
  const fallbackName =
    (user.displayName || '').trim() ||
    (email.includes('@') ? email.split('@')[0] : '') ||
    'Агроном';
  const safeDisplayName = fallbackName.slice(0, 120);
  const safePhotoUrl = sanitizeOptionalHttpsUrl(user.photoURL);

  if (!snap.exists()) {
    const createPayload: Record<string, unknown> = {
      uid: user.uid,
      email,
      displayName: safeDisplayName,
      defaultAreaUnit: 'га',
      defaultPlotType: 'field',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };
    if (safePhotoUrl) {
      createPayload.photoURL = safePhotoUrl;
    }

    try {
      await setDoc(docRef, createPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }

    const now = Date.now();
    return {
      uid: user.uid,
      email,
      displayName: safeDisplayName,
      photoURL: safePhotoUrl,
      defaultAreaUnit: 'га',
      defaultPlotType: 'field',
      createdAtMs: now,
      updatedAtMs: now,
      lastLoginAtMs: now,
    };
  }

  const existingData = snap.data() as Record<string, unknown>;
  const touchPayload: Record<string, unknown> = {
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof existingData.displayName !== 'string' || !existingData.displayName.trim()) {
    touchPayload.displayName = safeDisplayName;
  }
  if (safePhotoUrl && safePhotoUrl !== existingData.photoURL) {
    touchPayload.photoURL = safePhotoUrl;
  }

  try {
    await updateDoc(docRef, touchPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  return mapDocToUserProfile(user.uid, {
    ...existingData,
    ...(touchPayload.displayName ? { displayName: touchPayload.displayName } : {}),
    ...(touchPayload.photoURL ? { photoURL: touchPayload.photoURL } : {}),
  });
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (error: unknown) => void
): () => void {
  const docPath = `${COLLECTION_NAME}/${uid}`;
  const docRef = doc(db, COLLECTION_NAME, uid);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToUserProfile(uid, snapshot.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch (wrappedError) {
        if (onError) {
          onError(wrappedError);
        }
      }
    }
  );
}

export async function updateUserProfile(
  uid: string,
  input: UpdateUserProfileInput
): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${uid}`;
  const docRef = doc(db, COLLECTION_NAME, uid);

  const displayName = (input.displayName || '').trim().slice(0, 120);
  if (!displayName) {
    throw new Error("Ім'я профілю не може бути порожнім.");
  }

  const farmName = (input.farmName || '').trim().slice(0, 140);
  const roleTitle = (input.roleTitle || '').trim().slice(0, 100);
  const region = (input.region || '').trim().slice(0, 100);
  const phone = (input.phone || '').trim().slice(0, 40);
  const defaultAreaUnit: 'га' | 'соток' = input.defaultAreaUnit === 'соток' ? 'соток' : 'га';
  const defaultPlotType: PlotType = input.defaultPlotType === 'home' ? 'home' : 'field';

  const updatePayload: Record<string, unknown> = {
    displayName,
    farmName: farmName ? farmName : deleteField(),
    roleTitle: roleTitle ? roleTitle : deleteField(),
    region: region ? region : deleteField(),
    phone: phone ? phone : deleteField(),
    defaultAreaUnit,
    defaultPlotType,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(docRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function fetchAdminUniqueUsersStats(): Promise<AdminUniqueUsersStats> {
  const usersRef = collection(db, COLLECTION_NAME);
  const thirtyDaysAgo = Timestamp.fromMillis(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const activeQuery = query(usersRef, where('lastLoginAt', '>=', thirtyDaysAgo));

  try {
    const [totalSnap, activeSnap] = await Promise.all([
      getCountFromServer(usersRef),
      getCountFromServer(activeQuery),
    ]);
    return {
      totalUniqueUsers: totalSnap.data().count,
      activeLast30Days: activeSnap.data().count,
      fetchedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }
}
