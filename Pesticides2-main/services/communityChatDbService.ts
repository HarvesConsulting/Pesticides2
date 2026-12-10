import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  QuerySnapshot,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CommunityChatMessage, CommunityChatTopic } from '../types';

const COMMUNITY_MESSAGES_COLLECTION = 'community_messages';
const MAX_MESSAGES_LIMIT = 120;
export const MAX_CHAT_PHOTOS = 3;
const MAX_SINGLE_PHOTO_DATA_URL_LENGTH = 230000;
const MAX_RULE_IMAGE_DATA_URL_LENGTH = 350000;
const VALID_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|png|webp);base64,/;

export const COMMUNITY_CHAT_TOPICS: Array<{
  key: CommunityChatTopic;
  uk: string;
  en: string;
}> = [
  { key: 'diseases', uk: 'Хвороби', en: 'Diseases' },
  { key: 'pests', uk: 'Шкідники', en: 'Pests' },
  { key: 'weeds', uk: 'Бур’яни', en: 'Weeds' },
  { key: 'nutrition', uk: 'Живлення і догляд', en: 'Nutrition & Care' },
  { key: 'general', uk: 'Загальне', en: 'General' },
];

export interface CreateCommunityMessageInput {
  authorId: string;
  authorName: string;
  authorRegion?: string;
  authorPhotoUrl?: string;
  topic: CommunityChatTopic;
  cropType?: string;
  text: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
  replyToId?: string;
  replyToAuthor?: string;
  replyToSnippet?: string;
}

export interface UpdateCommunityMessageInput {
  text: string;
  topic: CommunityChatTopic;
  cropType?: string;
  hasExistingPhotos?: boolean;
}

export function getMessagePhotos(
  msg: Pick<CommunityChatMessage, 'imageDataUrl' | 'imageDataUrls'>
): string[] {
  const result: string[] = [];
  if (Array.isArray(msg.imageDataUrls)) {
    for (const url of msg.imageDataUrls) {
      if (typeof url === 'string' && url.length > 0 && !result.includes(url)) {
        result.push(url);
      }
    }
  }
  if (
    typeof msg.imageDataUrl === 'string' &&
    msg.imageDataUrl.length > 0 &&
    !result.includes(msg.imageDataUrl)
  ) {
    result.push(msg.imageDataUrl);
  }
  return result.slice(0, MAX_CHAT_PHOTOS);
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    const fn = (ts as { toMillis?: unknown }).toMillis;
    if (typeof fn === 'function') {
      return Number(fn.call(ts)) || Date.now();
    }
  }
  return Date.now();
}

function normalizeTopic(raw: unknown): CommunityChatTopic {
  if (
    raw === 'diseases' ||
    raw === 'pests' ||
    raw === 'weeds' ||
    raw === 'nutrition' ||
    raw === 'general'
  ) {
    return raw;
  }
  return 'general';
}

function mapSnapshotToMessages(snapshot: QuerySnapshot): CommunityChatMessage[] {
  const items: CommunityChatMessage[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    if (!data || typeof data.text !== 'string') return;
    const rawUrls = Array.isArray(data.imageDataUrls)
      ? data.imageDataUrls.filter(
          (item: unknown): item is string => typeof item === 'string' && item.length > 0
        )
      : undefined;
    items.push({
      id: docSnap.id,
      authorId: typeof data.authorId === 'string' ? data.authorId : '',
      authorName: typeof data.authorName === 'string' ? data.authorName : 'Агроном',
      authorRegion: typeof data.authorRegion === 'string' ? data.authorRegion : undefined,
      authorPhotoUrl: typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl : undefined,
      topic: normalizeTopic(data.topic),
      cropType: typeof data.cropType === 'string' ? data.cropType : undefined,
      text: data.text,
      imageDataUrl: typeof data.imageDataUrl === 'string' ? data.imageDataUrl : undefined,
      imageDataUrls: rawUrls && rawUrls.length > 0 ? rawUrls.slice(0, MAX_CHAT_PHOTOS) : undefined,
      replyToId: typeof data.replyToId === 'string' ? data.replyToId : undefined,
      replyToAuthor: typeof data.replyToAuthor === 'string' ? data.replyToAuthor : undefined,
      replyToSnippet: typeof data.replyToSnippet === 'string' ? data.replyToSnippet : undefined,
      isEdited: Boolean(data.isEdited),
      createdAtMs: toMillis(data.createdAt),
      updatedAtMs: toMillis(data.updatedAt),
    });
  });
  // Firestore returns newest first (desc); reverse for chronological chat feed
  return items.reverse();
}

export function subscribeCommunityMessages(
  onData: (messages: CommunityChatMessage[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, COMMUNITY_MESSAGES_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(MAX_MESSAGES_LIMIT)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onData(mapSnapshotToMessages(snapshot));
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, COMMUNITY_MESSAGES_COLLECTION);
      }
    }
  );
}

export async function createCommunityMessage(
  input: CreateCommunityMessageInput
): Promise<string> {
  const text = input.text.trim().slice(0, 2000);
  const candidateImages: string[] = [];
  if (Array.isArray(input.imageDataUrls)) {
    candidateImages.push(...input.imageDataUrls);
  }
  if (input.imageDataUrl) {
    candidateImages.push(input.imageDataUrl);
  }

  const validImages: string[] = [];
  for (const url of candidateImages) {
    if (
      typeof url === 'string' &&
      VALID_IMAGE_DATA_URL_REGEX.test(url) &&
      url.length <= MAX_RULE_IMAGE_DATA_URL_LENGTH &&
      !validImages.includes(url)
    ) {
      validImages.push(url);
      if (validImages.length >= MAX_CHAT_PHOTOS) break;
    }
  }

  if (!text && validImages.length === 0) {
    throw new Error('Введіть текст повідомлення або додайте фото.');
  }

  const authorName = (input.authorName || 'Агроном').trim().slice(0, 80) || 'Агроном';
  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    authorName,
    topic: normalizeTopic(input.topic),
    text,
    isEdited: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const region = input.authorRegion?.trim().slice(0, 80);
  if (region) {
    payload.authorRegion = region;
  }

  const photo = input.authorPhotoUrl?.trim().slice(0, 500);
  if (photo && photo.startsWith('https://')) {
    payload.authorPhotoUrl = photo;
  }

  const crop = input.cropType?.trim().slice(0, 80);
  if (crop) {
    payload.cropType = crop;
  }

  if (validImages.length > 0) {
    payload.imageDataUrls = validImages;
  }

  if (input.replyToId && /^[a-zA-Z0-9_-]{1,128}$/.test(input.replyToId)) {
    payload.replyToId = input.replyToId;
    const replyAuthor = input.replyToAuthor?.trim().slice(0, 80);
    if (replyAuthor) {
      payload.replyToAuthor = replyAuthor;
    }
    const replySnippet = input.replyToSnippet?.trim().slice(0, 150);
    if (replySnippet) {
      payload.replyToSnippet = replySnippet;
    }
  }

  try {
    const ref = await addDoc(collection(db, COMMUNITY_MESSAGES_COLLECTION), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, COMMUNITY_MESSAGES_COLLECTION);
  }
}

export async function updateCommunityMessage(
  messageId: string,
  input: UpdateCommunityMessageInput
): Promise<void> {
  const text = input.text.trim().slice(0, 2000);
  if (!text && !input.hasExistingPhotos) {
    throw new Error('Текст повідомлення не може бути порожнім.');
  }

  const crop = input.cropType?.trim().slice(0, 80);
  const payload: Record<string, unknown> = {
    text,
    topic: normalizeTopic(input.topic),
    cropType: crop ? crop : deleteField(),
    isEdited: true,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, COMMUNITY_MESSAGES_COLLECTION, messageId), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${COMMUNITY_MESSAGES_COLLECTION}/${messageId}`
    );
  }
}

export async function deleteCommunityMessage(messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COMMUNITY_MESSAGES_COLLECTION, messageId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${COMMUNITY_MESSAGES_COLLECTION}/${messageId}`
    );
  }
}

/**
 * Compresses an uploaded image file to a lightweight JPEG data URL suitable for Firestore.
 * Targets <= 230 KB per photo so up to 3 photos fit safely inside a single Firestore document.
 */
export async function compressChatImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Оберіть файл зображення (JPG, PNG або WebP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Не вдалося прочитати зображення.'));
      image.src = objectUrl;
    });

    const maxDim = 960;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Не вдалося обробити зображення у браузері.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const qualitySteps = [0.76, 0.64, 0.52, 0.4];
    for (const q of qualitySteps) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= MAX_SINGLE_PHOTO_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }

    // Progressive downscale fallback for very detailed high-res field photos
    const fallbackScales = [0.68, 0.5];
    for (const scale of fallbackScales) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const scaledUrl = canvas.toDataURL('image/jpeg', 0.55);
      if (scaledUrl.length <= MAX_SINGLE_PHOTO_DATA_URL_LENGTH) {
        return scaledUrl;
      }
    }

    throw new Error('Фото занадто велике навіть після стиснення. Спробуйте інше фото.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
