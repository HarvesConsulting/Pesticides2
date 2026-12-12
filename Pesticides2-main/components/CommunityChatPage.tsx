import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CommunityChatMessage,
  CommunityChatTopic,
  CropType,
  FarmProfile,
  UserProfile,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { ALL_CROP_TYPES } from '../services/productCatalogService';
import {
  COMMUNITY_CHAT_TOPICS,
  MAX_CHAT_PHOTOS,
  compressChatImageFile,
  createCommunityMessage,
  deleteCommunityMessage,
  getMessagePhotos,
  subscribeCommunityMessages,
  updateCommunityMessage,
} from '../services/communityChatDbService';
import { getStarterCommunityMessages } from '../data/communityChatSeed';
import { formatFirestoreUiError, isFirestoreQuotaError } from '../firebase';

interface CommunityChatPageProps {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  activeFarmProfile: FarmProfile | null;
  isCloudAuthenticated: boolean;
  isGoogleSigningIn: boolean;
  onSignInGoogle: () => Promise<User | null>;
  onQuotaExceeded?: () => void;
}

const MODERATOR_EMAIL = 'lashyn.aleksandr@gmail.com';

const TOPIC_COLOR_TEXT: Record<CommunityChatTopic, string> = {
  diseases: 'text-rose-700',
  pests: 'text-amber-700',
  weeds: 'text-emerald-700',
  nutrition: 'text-sky-700',
  general: 'text-slate-600',
};

function getDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDayHeading(ms: number, isUk: boolean): string {
  const todayKey = getDayKey(Date.now());
  const yesterdayKey = getDayKey(Date.now() - 86400000);
  const targetKey = getDayKey(ms);
  if (targetKey === todayKey) return isUk ? 'Сьогодні' : 'Today';
  if (targetKey === yesterdayKey) return isUk ? 'Вчора' : 'Yesterday';
  return new Date(ms).toLocaleDateString(isUk ? 'uk-UA' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatMessageTime(ms: number, isUk: boolean): string {
  return new Date(ms).toLocaleTimeString(isUk ? 'uk-UA' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

const CommunityChatPage: React.FC<CommunityChatPageProps> = ({
  firebaseUser,
  userProfile,
  activeFarmProfile,
  isCloudAuthenticated,
  isGoogleSigningIn,
  onSignInGoogle,
  onQuotaExceeded,
}) => {
  const { language, t } = useTranslation();
  const isUk = language === 'uk';

  const [messages, setMessages] = useState<CommunityChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [subscriptionRevision, setSubscriptionRevision] = useState(0);

  // Filters
  const [topicFilter, setTopicFilter] = useState<'all' | CommunityChatTopic>('all');
  const [cropFilter, setCropFilter] = useState<'all' | string>('all');
  const [onlyWithPhotos, setOnlyWithPhotos] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Composer state
  const [composerTopic, setComposerTopic] = useState<CommunityChatTopic>('diseases');
  const [composerCrop, setComposerCrop] = useState<string>('');
  const [composerText, setComposerText] = useState('');
  const [attachedImages, setAttachedImages] = useState<string[]>([]);
  const [isCompressingImage, setIsCompressingImage] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [replyingTo, setReplyingTo] = useState<CommunityChatMessage | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Inline Edit & Delete confirmation state
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editTopic, setEditTopic] = useState<CommunityChatTopic>('diseases');
  const [editCrop, setEditCrop] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Lightbox & scroll tracking
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    index: number;
    caption: string;
  } | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevMessageCountRef = useRef(0);

  const currentUserUid = isCloudAuthenticated && firebaseUser ? firebaseUser.uid : null;
  const isModerator = Boolean(
    isCloudAuthenticated &&
      firebaseUser?.email &&
      firebaseUser.email.toLowerCase() === MODERATOR_EMAIL
  );

  const authorDisplayName = useMemo(() => {
    const fromProfile = userProfile?.displayName?.trim();
    if (fromProfile) return fromProfile;
    const fromAuth = firebaseUser?.displayName?.trim();
    if (fromAuth) return fromAuth;
    const emailPrefix = firebaseUser?.email?.split('@')[0]?.trim();
    if (emailPrefix) return emailPrefix;
    return isUk ? 'Агроном' : 'Agronomist';
  }, [userProfile?.displayName, firebaseUser?.displayName, firebaseUser?.email, isUk]);

  const authorRegion = useMemo(() => {
    const region = activeFarmProfile?.region?.trim() || userProfile?.region?.trim();
    const farm = activeFarmProfile?.farmName?.trim() || userProfile?.farmName?.trim();
    if (region) return region;
    if (farm && farm !== 'Моє господарство') return farm;
    return undefined;
  }, [activeFarmProfile?.region, activeFarmProfile?.farmName, userProfile?.region, userProfile?.farmName]);

  // Subscribe to real-time Firestore community messages for signed-in verified users
  useEffect(() => {
    if (!isCloudAuthenticated) {
      setMessages([]);
      setIsLoading(false);
      setLoadError(null);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    const unsubscribe = subscribeCommunityMessages(
      (nextMessages) => {
        setMessages(nextMessages);
        setIsLoading(false);
        setLoadError(null);
      },
      (err) => {
        setIsLoading(false);
        if (isFirestoreQuotaError(err)) {
          onQuotaExceeded?.();
        }
        setLoadError(
          formatFirestoreUiError(
            err,
            isUk
              ? 'Не вдалося завантажити повідомлення спільного чату.'
              : 'Failed to load community chat messages.'
          )
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [isCloudAuthenticated, subscriptionRevision, isUk, onQuotaExceeded]);

  // Keyboard navigation for lightbox (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!lightboxState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
      } else if (e.key === 'ArrowLeft' && lightboxState.images.length > 1) {
        setLightboxState((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index - 1 + prev.images.length) % prev.images.length,
              }
            : null
        );
      } else if (e.key === 'ArrowRight' && lightboxState.images.length > 1) {
        setLightboxState((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index + 1) % prev.images.length,
              }
            : null
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxState]);

  const starterMessages = useMemo(
    () => getStarterCommunityMessages(isUk ? 'uk' : 'en'),
    [isUk]
  );

  const combinedMessages = useMemo(
    () => [...starterMessages, ...messages],
    [starterMessages, messages]
  );

  // Topic counts across all displayed messages
  const topicCounts = useMemo(() => {
    const counts: Record<CommunityChatTopic, number> = {
      diseases: 0,
      pests: 0,
      weeds: 0,
      nutrition: 0,
      general: 0,
    };
    combinedMessages.forEach((m) => {
      counts[m.topic] = (counts[m.topic] || 0) + 1;
    });
    return counts;
  }, [combinedMessages]);

  const messagesWithPhotosCount = useMemo(
    () => combinedMessages.filter((m) => getMessagePhotos(m).length > 0).length,
    [combinedMessages]
  );

  const filteredMessages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return combinedMessages.filter((m) => {
      if (topicFilter !== 'all' && m.topic !== topicFilter) return false;
      if (cropFilter !== 'all' && m.cropType !== cropFilter) return false;
      if (onlyWithPhotos && getMessagePhotos(m).length === 0) return false;
      if (!q) return true;
      return (
        m.text.toLowerCase().includes(q) ||
        m.authorName.toLowerCase().includes(q) ||
        (m.authorRegion || '').toLowerCase().includes(q) ||
        (m.cropType || '').toLowerCase().includes(q)
      );
    });
  }, [combinedMessages, topicFilter, cropFilter, onlyWithPhotos, searchTerm]);

  // Auto-scroll to bottom on initial load or when near bottom and new message arrives
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    const isInitialLoad = prevMessageCountRef.current === 0 && filteredMessages.length > 0;
    const hasNew = filteredMessages.length > prevMessageCountRef.current;
    prevMessageCountRef.current = filteredMessages.length;

    if (isInitialLoad || (hasNew && isNearBottomRef.current)) {
      el.scrollTop = el.scrollHeight;
      setShowJumpToBottom(false);
    } else if (hasNew && !isNearBottomRef.current) {
      setShowJumpToBottom(true);
    }
  }, [filteredMessages.length]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 110;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowJumpToBottom(false);
    }
  };

  const scrollToBottom = () => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    isNearBottomRef.current = true;
    setShowJumpToBottom(false);
  };

  const scrollToMessage = (messageId: string) => {
    const target = document.getElementById(`chat-msg-${messageId}`);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMessageId(messageId);
    window.setTimeout(() => {
      setHighlightedMessageId((prev) => (prev === messageId ? null : prev));
    }, 1800);
  };

  const getTopicLabel = (topic: CommunityChatTopic): string => {
    const found = COMMUNITY_CHAT_TOPICS.find((item) => item.key === topic);
    if (!found) return isUk ? 'Загальне' : 'General';
    return isUk ? found.uk : found.en;
  };

  const processAndAddImageFiles = async (rawFiles: FileList | File[]) => {
    const fileArray = Array.from(rawFiles);
    if (fileArray.length === 0) return;

    const imageFiles = fileArray.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setComposerError(
        isUk
          ? 'Оберіть файли зображень (JPG, PNG або WebP).'
          : 'Please select image files (JPG, PNG, or WebP).'
      );
      return;
    }

    const remainingSlots = MAX_CHAT_PHOTOS - attachedImages.length;
    if (remainingSlots <= 0) {
      setComposerError(
        isUk
          ? `До одного повідомлення можна прикріпити максимум ${MAX_CHAT_PHOTOS} фото.`
          : `You can attach up to ${MAX_CHAT_PHOTOS} photos per message.`
      );
      return;
    }

    const filesToProcess = imageFiles.slice(0, remainingSlots);
    const hadOverflow = imageFiles.length > remainingSlots;

    setComposerError(null);
    setIsCompressingImage(true);
    try {
      const compressedList: string[] = [];
      for (const file of filesToProcess) {
        const compressed = await compressChatImageFile(file);
        compressedList.push(compressed);
      }
      setAttachedImages((prev) => {
        const next = [...prev];
        for (const item of compressedList) {
          if (!next.includes(item) && next.length < MAX_CHAT_PHOTOS) {
            next.push(item);
          }
        }
        return next;
      });
      if (hadOverflow) {
        setComposerError(
          isUk
            ? `Додано перші ${filesToProcess.length} фото (максимум ${MAX_CHAT_PHOTOS} на повідомлення).`
            : `Added the first ${filesToProcess.length} photo(s) (maximum ${MAX_CHAT_PHOTOS} per message).`
        );
      }
    } catch (err) {
      setComposerError(
        err instanceof Error
          ? err.message
          : isUk
            ? 'Не вдалося обробити зображення.'
            : 'Could not process image.'
      );
    } finally {
      setIsCompressingImage(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      await processAndAddImageFiles(files);
    }
    event.target.value = '';
  };

  const handleComposerPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = event.clipboardData?.items;
    if (!items || items.length === 0) return;
    const pastedImages: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) pastedImages.push(file);
      }
    }
    if (pastedImages.length > 0) {
      event.preventDefault();
      void processAndAddImageFiles(pastedImages);
    }
  };

  const handleComposerDragOver = (event: React.DragEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isDraggingFiles) {
      setIsDraggingFiles(true);
    }
  };

  const handleComposerDragLeave = (event: React.DragEvent<HTMLFormElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDraggingFiles(false);
  };

  const handleComposerDrop = (event: React.DragEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsDraggingFiles(false);
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      void processAndAddImageFiles(event.dataTransfer.files);
    }
  };

  const handleRemoveAttachedImage = (indexToRemove: number) => {
    setAttachedImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    setComposerError(null);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentUserUid || isSending || isCompressingImage) return;
    const trimmed = composerText.trim();
    if (!trimmed && attachedImages.length === 0) {
      setComposerError(
        isUk
          ? 'Введіть текст запитання або прикріпіть хоча б одне фото.'
          : 'Enter your question or attach at least one photo.'
      );
      return;
    }

    setComposerError(null);
    setIsSending(true);
    try {
      const replySnippetRaw =
        replyingTo && !replyingTo.isDemo
          ? replyingTo.text.trim()
            ? replyingTo.text.replace(/\s+/g, ' ').slice(0, 130)
            : isUk
              ? '[Фото з поля]'
              : '[Field photo]'
          : undefined;

      await createCommunityMessage({
        authorId: currentUserUid,
        authorName: authorDisplayName,
        authorRegion,
        authorPhotoUrl: userProfile?.photoURL || firebaseUser?.photoURL || undefined,
        topic: composerTopic,
        cropType: composerCrop || undefined,
        text: trimmed,
        imageDataUrls: attachedImages.length > 0 ? attachedImages : undefined,
        replyToId: replyingTo && !replyingTo.isDemo ? replyingTo.id : undefined,
        replyToAuthor: replyingTo && !replyingTo.isDemo ? replyingTo.authorName : undefined,
        replyToSnippet: replySnippetRaw,
      });

      const postedWithPhotos = attachedImages.length > 0;
      setComposerText('');
      setAttachedImages([]);
      setReplyingTo(null);
      // If active filter hides newly posted message, reset to show it
      if (topicFilter !== 'all' && topicFilter !== composerTopic) {
        setTopicFilter('all');
      }
      if (cropFilter !== 'all' && cropFilter !== composerCrop) {
        setCropFilter('all');
      }
      if (onlyWithPhotos && !postedWithPhotos) {
        setOnlyWithPhotos(false);
      }
      isNearBottomRef.current = true;
      window.setTimeout(() => scrollToBottom(), 80);
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        onQuotaExceeded?.();
      }
      setComposerError(
        formatFirestoreUiError(
          err,
          isUk ? 'Не вдалося надіслати повідомлення.' : 'Failed to send message.'
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleStartEdit = (msg: CommunityChatMessage) => {
    setEditingMessageId(msg.id);
    setEditText(msg.text);
    setEditTopic(msg.topic);
    setEditCrop(msg.cropType || '');
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (msg: CommunityChatMessage) => {
    const hasPhotos = getMessagePhotos(msg).length > 0;
    if ((!editText.trim() && !hasPhotos) || isSavingEdit) return;
    setIsSavingEdit(true);
    setComposerError(null);
    try {
      await updateCommunityMessage(msg.id, {
        text: editText.trim(),
        topic: editTopic,
        cropType: editCrop || undefined,
        hasExistingPhotos: hasPhotos,
      });
      setEditingMessageId(null);
    } catch (err) {
      setComposerError(
        formatFirestoreUiError(
          err,
          isUk ? 'Не вдалося оновити повідомлення.' : 'Failed to update message.'
        )
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (messageId: string) => {
    if (deletingId) return;
    setDeletingId(messageId);
    setComposerError(null);
    try {
      await deleteCommunityMessage(messageId);
      setConfirmDeleteId(null);
      if (replyingTo?.id === messageId) {
        setReplyingTo(null);
      }
    } catch (err) {
      setComposerError(
        formatFirestoreUiError(
          err,
          isUk ? 'Не вдалося видалити повідомлення.' : 'Failed to delete message.'
        )
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleStartReply = (msg: CommunityChatMessage) => {
    setComposerTopic(msg.topic);
    if (msg.cropType) {
      setComposerCrop(msg.cropType);
    }
    if (msg.isDemo) {
      setReplyingTo(null);
      setComposerText((prev) => {
        const mention = `@${msg.authorName}, `;
        return prev.startsWith(mention) ? prev : `${mention}${prev}`;
      });
    } else {
      setReplyingTo(msg);
    }
    textareaRef.current?.focus();
  };

  const hasActiveFilters =
    topicFilter !== 'all' ||
    cropFilter !== 'all' ||
    onlyWithPhotos ||
    searchTerm.trim().length > 0;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6">
      {/* Page Heading */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {isUk ? 'Спільний чат агрономів' : 'Agronomist Community Chat'}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            {isUk
              ? 'Загальне обговорення для всіх користувачів: визначення хвороб і шкідників за фото та симптомами, підбір бакових сумішей і досвід захисту овочевих культур.'
              : 'Shared real-time forum for all users: identifying diseases and pests from field photos and symptoms, tank-mix advice, and vegetable crop protection experience.'}
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
          {isUk
            ? `Повідомлень у стрічці: ${combinedMessages.length}`
            : `Messages in feed: ${combinedMessages.length}`}
        </div>
      </div>

      {/* Main Single-Elevation Chat Shell */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
        {/* Filter & Search Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/60 space-y-2.5">
          {/* Interactive Topic Segmented Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTopicFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                topicFilter === 'all'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isUk ? 'Усі теми' : 'All topics'} ({combinedMessages.length})
            </button>
            {COMMUNITY_CHAT_TOPICS.map((topic) => {
              const active = topicFilter === topic.key;
              return (
                <button
                  key={topic.key}
                  type="button"
                  onClick={() => setTopicFilter(topic.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {isUk ? topic.uk : topic.en} ({topicCounts[topic.key] || 0})
                </button>
              );
            })}
          </div>

          {/* Crop Filter, With-Photo Toggle & Live Search */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                isUk
                  ? 'Пошук за текстом, хворобою, шкідником або автором...'
                  : 'Search by text, disease, pest, or author...'
              }
              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <select
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value)}
              aria-label={isUk ? 'Фільтр за культурою' : 'Filter by crop'}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">{isUk ? 'Усі культури' : 'All crops'}</option>
              {ALL_CROP_TYPES.map((crop) => (
                <option key={crop} value={crop}>
                  {t(crop)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setOnlyWithPhotos((prev) => !prev)}
              aria-pressed={onlyWithPhotos}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                onlyWithPhotos
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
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
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              <span>
                {isUk ? 'Тільки з фото' : 'With photos'} ({messagesWithPhotosCount})
              </span>
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setTopicFilter('all');
                  setCropFilter('all');
                  setOnlyWithPhotos(false);
                  setSearchTerm('');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 transition-colors"
              >
                {isUk ? 'Скинути' : 'Reset'}
              </button>
            )}
          </div>
        </div>

        {/* Message Feed */}
        <div className="relative">
          <div
            ref={feedRef}
            onScroll={handleFeedScroll}
            className="h-[52vh] min-h-[360px] max-h-[620px] overflow-y-auto px-4 sm:px-5 py-4 space-y-1 bg-white"
          >
            {loadError && (
              <div className="mb-3 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800">
                <span className="font-medium">{loadError}</span>
                <button
                  type="button"
                  onClick={() => setSubscriptionRevision((prev) => prev + 1)}
                  className="px-2.5 py-1 rounded-md border border-rose-300 bg-white hover:bg-rose-100 text-rose-800 font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {isUk ? 'Повторити' : 'Retry'}
                </button>
              </div>
            )}
            {isLoading && (
              <div className="mb-2 text-[11px] text-slate-400">
                {isUk ? 'Синхронізація живих повідомлень...' : 'Syncing live messages...'}
              </div>
            )}
            {filteredMessages.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  {hasActiveFilters
                    ? isUk
                      ? 'За обраними фільтрами повідомлень не знайдено.'
                      : 'No messages match the current filters.'
                    : isUk
                      ? 'Спільний чат поки порожній — почніть перше обговорення!'
                      : 'The community chat is empty — start the first discussion!'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {hasActiveFilters
                    ? isUk
                      ? 'Спробуйте скинути фільтр теми або культури.'
                      : 'Try clearing the topic or crop filter.'
                    : isUk
                      ? 'Опишіть симптоми ураження рослини, оберіть культуру та за бажанням додайте фото — інші користувачі зможуть допомогти з визначенням.'
                      : 'Describe plant symptoms, pick a crop, and optionally attach a photo so other agronomists can help diagnose it.'}
                </p>
              </div>
            ) : (
              filteredMessages.map((msg, idx) => {
                const prevMsg = idx > 0 ? filteredMessages[idx - 1] : null;
                const showLiveSectionDivider = Boolean(prevMsg?.isDemo && !msg.isDemo);
                const showDayDivider =
                  !prevMsg ||
                  showLiveSectionDivider ||
                  getDayKey(prevMsg.createdAtMs) !== getDayKey(msg.createdAtMs);
                const isOwn = Boolean(!msg.isDemo && currentUserUid && msg.authorId === currentUserUid);
                const canDelete = !msg.isDemo && (isOwn || isModerator);
                const isEditing = editingMessageId === msg.id;
                const isHighlighted = highlightedMessageId === msg.id;
                const avatarUrl =
                  msg.authorPhotoUrl && !failedAvatars[msg.id] ? msg.authorPhotoUrl : '';
                const initial = msg.authorName.trim().charAt(0).toUpperCase() || 'A';

                return (
                  <React.Fragment key={msg.id}>
                    {showLiveSectionDivider && (
                      <div className="flex items-center gap-3 pt-4 pb-1">
                        <span className="h-px flex-1 bg-emerald-200" aria-hidden="true" />
                        <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                          {isUk ? 'Живі обговорення користувачів' : 'Live community discussions'}
                        </span>
                        <span className="h-px flex-1 bg-emerald-200" aria-hidden="true" />
                      </div>
                    )}
                    {showDayDivider && (
                      <div className="flex items-center gap-3 py-3">
                        <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                        <span className="text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                          {formatDayHeading(msg.createdAtMs, isUk)}
                        </span>
                        <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                      </div>
                    )}

                    <article
                      id={`chat-msg-${msg.id}`}
                      className={`group rounded-lg px-3 py-2.5 transition-colors ${
                        isHighlighted
                          ? 'bg-emerald-50 ring-1 ring-emerald-300'
                          : isOwn
                            ? 'bg-emerald-50/40 hover:bg-emerald-50/65'
                            : 'hover:bg-slate-50/90'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Avatar */}
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={msg.authorName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedAvatars((prev) => ({ ...prev, [msg.id]: true }))
                            }
                            className="w-9 h-9 rounded-full object-cover shrink-0 mt-0.5"
                          />
                        ) : (
                          <div
                            className={`w-9 h-9 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                              isOwn ? 'bg-emerald-600' : 'bg-slate-600'
                            }`}
                            aria-hidden="true"
                          >
                            {initial}
                          </div>
                        )}

                        {/* Message Content */}
                        <div className="min-w-0 flex-1">
                          {/* Author + Clean Unboxed Metadata */}
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
                              <span className="text-sm font-semibold text-slate-900">
                                {msg.authorName}
                              </span>
                              {isOwn && (
                                <span className="text-emerald-700 font-semibold">
                                  ({isUk ? 'Ви' : 'You'})
                                </span>
                              )}
                              {msg.authorRegion && (
                                <>
                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                  <span className="text-slate-500">{msg.authorRegion}</span>
                                </>
                              )}
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className={`font-semibold ${TOPIC_COLOR_TEXT[msg.topic]}`}>
                                {getTopicLabel(msg.topic)}
                              </span>
                              {msg.cropType && (
                                <>
                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                  <span className="text-slate-700 font-medium">
                                    {t(msg.cropType as CropType) || msg.cropType}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums shrink-0">
                              {msg.isDemo && (
                                <>
                                  <span className="text-slate-400">
                                    {isUk ? 'Приклад' : 'Example'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span>{formatMessageTime(msg.createdAtMs, isUk)}</span>
                              {msg.isEdited && (
                                <span>({isUk ? 'ред.' : 'edited'})</span>
                              )}
                            </div>
                          </div>

                          {/* Quoted Reply Reference */}
                          {msg.replyToId && (msg.replyToAuthor || msg.replyToSnippet) && (
                            <button
                              type="button"
                              onClick={() => scrollToMessage(msg.replyToId!)}
                              className="mt-1.5 mb-1.5 w-full text-left px-2.5 py-1.5 rounded-md bg-slate-100/90 hover:bg-slate-200/70 border border-slate-200/80 transition-colors text-xs"
                            >
                              <span className="font-semibold text-slate-700">
                                {isUk ? 'Відповідь для ' : 'Reply to '}
                                {msg.replyToAuthor || (isUk ? 'учасника' : 'member')}:
                              </span>{' '}
                              <span className="text-slate-600 line-clamp-1">
                                {msg.replyToSnippet}
                              </span>
                            </button>
                          )}

                          {/* Message Body or Inline Editor */}
                          {isEditing ? (
                            <div className="mt-2 space-y-2">
                              <div className="flex flex-wrap gap-2">
                                <select
                                  value={editTopic}
                                  onChange={(e) => setEditTopic(e.target.value as CommunityChatTopic)}
                                  className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs text-slate-800"
                                >
                                  {COMMUNITY_CHAT_TOPICS.map((topic) => (
                                    <option key={topic.key} value={topic.key}>
                                      {isUk ? topic.uk : topic.en}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={editCrop}
                                  onChange={(e) => setEditCrop(e.target.value)}
                                  className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs text-slate-800"
                                >
                                  <option value="">{isUk ? 'Без культури' : 'No crop'}</option>
                                  {ALL_CROP_TYPES.map((crop) => (
                                    <option key={crop} value={crop}>
                                      {t(crop)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <textarea
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                rows={3}
                                maxLength={2000}
                                className="w-full px-3 py-2 rounded-lg border border-emerald-400 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    isSavingEdit ||
                                    (!editText.trim() && getMessagePhotos(msg).length === 0)
                                  }
                                  onClick={() => void handleSaveEdit(msg)}
                                  className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                                >
                                  {isSavingEdit
                                    ? isUk ? 'Збереження...' : 'Saving...'
                                    : isUk ? 'Зберегти' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingEdit}
                                  onClick={() => setEditingMessageId(null)}
                                  className="px-3 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
                                >
                                  {isUk ? 'Скасувати' : 'Cancel'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            msg.text.trim().length > 0 && (
                              <p className="mt-1 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                                {msg.text}
                              </p>
                            )
                          )}

                          {/* Attached Field Photos (1 to 3) */}
                          {!isEditing &&
                            (() => {
                              const photos = getMessagePhotos(msg);
                              if (photos.length === 0) return null;
                              const caption = `${msg.authorName} · ${getTopicLabel(msg.topic)}${
                                msg.cropType
                                  ? ` · ${t(msg.cropType as CropType) || msg.cropType}`
                                  : ''
                              }`;

                              if (photos.length === 1) {
                                return (
                                  <div className="mt-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setLightboxState({
                                          images: photos,
                                          index: 0,
                                          caption,
                                        })
                                      }
                                      className="group/photo relative inline-block rounded-lg overflow-hidden border border-slate-200 hover:border-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                                      title={
                                        isUk
                                          ? 'Натисніть, щоб відкрити фото у повному розмірі'
                                          : 'Click to enlarge photo'
                                      }
                                    >
                                      <img
                                        src={photos[0]}
                                        alt={
                                          isUk
                                            ? `Фото з поля від ${msg.authorName}`
                                            : `Field photo by ${msg.authorName}`
                                        }
                                        referrerPolicy="no-referrer"
                                        className="max-h-64 max-w-full sm:max-w-md object-cover block"
                                      />
                                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/70 text-white text-[11px] font-medium opacity-0 group-hover/photo:opacity-100 transition-opacity">
                                        {isUk ? 'Збільшити' : 'Zoom'}
                                      </span>
                                    </button>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  className={`mt-2 grid gap-2 max-w-xl ${
                                    photos.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
                                  }`}
                                >
                                  {photos.map((photoSrc, photoIdx) => (
                                    <button
                                      key={`${msg.id}-photo-${photoIdx}`}
                                      type="button"
                                      onClick={() =>
                                        setLightboxState({
                                          images: photos,
                                          index: photoIdx,
                                          caption,
                                        })
                                      }
                                      className="group/photo relative rounded-lg overflow-hidden border border-slate-200 hover:border-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                                      title={
                                        isUk
                                          ? `Фото ${photoIdx + 1} з ${photos.length} — натисніть для перегляду`
                                          : `Photo ${photoIdx + 1} of ${photos.length} — click to enlarge`
                                      }
                                    >
                                      <img
                                        src={photoSrc}
                                        alt={
                                          isUk
                                            ? `Фото ${photoIdx + 1} від ${msg.authorName}`
                                            : `Photo ${photoIdx + 1} by ${msg.authorName}`
                                        }
                                        referrerPolicy="no-referrer"
                                        className="aspect-[4/3] w-full object-cover block"
                                      />
                                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/70 text-white text-[10px] font-semibold tabular-nums">
                                        {photoIdx + 1}/{photos.length}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              );
                            })()}

                          {/* Row Actions */}
                          {!isEditing && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                              {isCloudAuthenticated && (
                                <button
                                  type="button"
                                  onClick={() => handleStartReply(msg)}
                                  className="text-slate-500 hover:text-emerald-700 font-medium transition-colors"
                                >
                                  {isUk ? 'Відповісти' : 'Reply'}
                                </button>
                              )}
                              {isOwn && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(msg)}
                                  className="text-slate-500 hover:text-slate-900 font-medium transition-colors"
                                >
                                  {isUk ? 'Редагувати' : 'Edit'}
                                </button>
                              )}
                              {canDelete && (
                                confirmDeleteId === msg.id ? (
                                  <span className="inline-flex items-center gap-2 text-rose-700 font-medium">
                                    <span>{isUk ? 'Видалити?' : 'Delete?'}</span>
                                    <button
                                      type="button"
                                      disabled={deletingId === msg.id}
                                      onClick={() => void handleConfirmDelete(msg.id)}
                                      className="font-bold underline hover:text-rose-900 disabled:opacity-50"
                                    >
                                      {isUk ? 'Так' : 'Yes'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingId === msg.id}
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="text-slate-500 hover:text-slate-800"
                                    >
                                      {isUk ? 'Ні' : 'No'}
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(msg.id)}
                                    className="text-slate-400 hover:text-rose-700 font-medium transition-colors"
                                  >
                                    {isUk ? 'Видалити' : 'Delete'}
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  </React.Fragment>
                );
              })
            )}
          </div>

          {/* Jump to New Messages Button */}
          {showJumpToBottom && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-3 right-4 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-md transition-colors whitespace-nowrap"
            >
              {isUk ? 'До нових повідомлень ↓' : 'Jump to latest ↓'}
            </button>
          )}
        </div>

        {/* Bottom Composer */}
        <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-3.5">
          {isCloudAuthenticated && currentUserUid ? (
            <form
              onSubmit={handleSendMessage}
              onDragOver={handleComposerDragOver}
              onDragLeave={handleComposerDragLeave}
              onDrop={handleComposerDrop}
              className={`space-y-2.5 rounded-xl transition-colors ${
                isDraggingFiles
                  ? 'p-2.5 -m-2.5 bg-emerald-50/90 ring-2 ring-dashed ring-emerald-500'
                  : ''
              }`}
            >
              {isDraggingFiles && (
                <div className="text-xs font-semibold text-emerald-800 flex items-center gap-2">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 text-emerald-600 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  <span>
                    {isUk
                      ? `Відпустіть, щоб прикріпити фото (до ${MAX_CHAT_PHOTOS} шт.)`
                      : `Drop images here to attach (up to ${MAX_CHAT_PHOTOS})`}
                  </span>
                </div>
              )}

              {/* Reply Banner */}
              {replyingTo && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                  <div className="min-w-0 truncate">
                    <span className="font-semibold">
                      {isUk ? 'Відповідь для ' : 'Replying to '}
                      {replyingTo.authorName}:
                    </span>{' '}
                    <span className="text-emerald-800">
                      {replyingTo.text.trim() || (isUk ? '[Фото з поля]' : '[Field photo]')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    aria-label={isUk ? 'Скасувати відповідь' : 'Cancel reply'}
                    className="text-emerald-700 hover:text-emerald-950 font-bold px-1 shrink-0"
                  >
                    ×
                  </button>
                </div>
              )}

              {/* Hidden File & Camera Inputs */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Topic, Crop & Photo Attachment Row */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={composerTopic}
                  onChange={(e) => setComposerTopic(e.target.value as CommunityChatTopic)}
                  aria-label={isUk ? 'Тема повідомлення' : 'Message topic'}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {COMMUNITY_CHAT_TOPICS.map((topic) => (
                    <option key={topic.key} value={topic.key}>
                      {isUk ? topic.uk : topic.en}
                    </option>
                  ))}
                </select>

                <select
                  value={composerCrop}
                  onChange={(e) => setComposerCrop(e.target.value)}
                  aria-label={isUk ? 'Культура (необов’язково)' : 'Crop (optional)'}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">{isUk ? 'Культура (необов’язково)' : 'Crop (optional)'}</option>
                  {ALL_CROP_TYPES.map((crop) => (
                    <option key={crop} value={crop}>
                      {t(crop)}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={
                    isCompressingImage || isSending || attachedImages.length >= MAX_CHAT_PHOTOS
                  }
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-xs font-semibold text-emerald-800 transition-colors whitespace-nowrap shrink-0 tabular-nums"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 text-emerald-700 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  <span>
                    {isCompressingImage
                      ? isUk ? 'Стиснення фото...' : 'Processing photo...'
                      : attachedImages.length > 0
                        ? isUk
                          ? `Прикріпити фото (${attachedImages.length}/${MAX_CHAT_PHOTOS})`
                          : `Attach photo (${attachedImages.length}/${MAX_CHAT_PHOTOS})`
                        : isUk
                          ? `Прикріпити фото (до ${MAX_CHAT_PHOTOS})`
                          : `Attach photo (up to ${MAX_CHAT_PHOTOS})`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    isCompressingImage || isSending || attachedImages.length >= MAX_CHAT_PHOTOS
                  }
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
                  title={isUk ? 'Зробити фото камерою з поля' : 'Take a photo with camera'}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 text-slate-500 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span>{isUk ? 'Камера' : 'Camera'}</span>
                </button>

                <span className="ml-auto text-[11px] text-slate-400 hidden sm:inline">
                  {isUk ? `Від імені: ${authorDisplayName}` : `Posting as: ${authorDisplayName}`}
                </span>
              </div>

              {/* Multi-Photo Thumbnail Strip */}
              {attachedImages.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200">
                  {attachedImages.map((imgSrc, idx) => (
                    <div key={`attached-${idx}`} className="relative group/thumb">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxState({
                            images: attachedImages,
                            index: idx,
                            caption: isUk
                              ? `Попередній перегляд (${idx + 1} з ${attachedImages.length})`
                              : `Preview (${idx + 1} of ${attachedImages.length})`,
                          })
                        }
                        className="block rounded-md overflow-hidden border border-slate-200 hover:border-emerald-400 transition-colors"
                      >
                        <img
                          src={imgSrc}
                          alt={
                            isUk
                              ? `Прикріплене фото ${idx + 1}`
                              : `Attached photo ${idx + 1}`
                          }
                          className="w-16 h-16 sm:w-20 sm:h-20 object-cover block"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachedImage(idx)}
                        aria-label={isUk ? 'Видалити фото' : 'Remove photo'}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900 hover:bg-rose-600 text-white text-xs font-bold flex items-center justify-center shadow-sm transition-colors"
                      >
                        ×
                      </button>
                    </div>
                  ))}

                  {attachedImages.length < MAX_CHAT_PHOTOS && (
                    <button
                      type="button"
                      disabled={isCompressingImage || isSending}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-md border border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/50 text-slate-500 hover:text-emerald-700 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors disabled:opacity-50"
                    >
                      <span className="text-base leading-none">+</span>
                      <span>{isUk ? 'Ще фото' : 'Add more'}</span>
                    </button>
                  )}

                  <div className="text-xs text-slate-500 ml-1">
                    <div className="font-medium text-slate-700 tabular-nums">
                      {isUk
                        ? `Готово до надсилання: ${attachedImages.length} з ${MAX_CHAT_PHOTOS}`
                        : `Ready to send: ${attachedImages.length} of ${MAX_CHAT_PHOTOS}`}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {isUk
                        ? 'Можна надіслати з підписом або без тексту'
                        : 'You can send with a caption or photo-only'}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Photo Button + Textarea + Send CTA */}
              <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
                <div className="flex-1 flex items-end gap-2">
                  <button
                    type="button"
                    disabled={
                      isCompressingImage || isSending || attachedImages.length >= MAX_CHAT_PHOTOS
                    }
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={isUk ? 'Прикріпити фото' : 'Attach photo'}
                    title={
                      isUk
                        ? `Прикріпити фото (до ${MAX_CHAT_PHOTOS} шт., можна також перетягнути або вставити Ctrl+V)`
                        : `Attach photo (up to ${MAX_CHAT_PHOTOS}, drag & drop or paste Ctrl+V)`
                    }
                    className="h-[44px] w-[44px] rounded-lg border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-400 text-slate-600 hover:text-emerald-700 disabled:opacity-45 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                      />
                    </svg>
                  </button>

                  <div className="flex-1 relative">
                    <textarea
                      ref={textareaRef}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      onPaste={handleComposerPaste}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendMessage();
                        }
                      }}
                      rows={2}
                      maxLength={2000}
                      placeholder={
                        isUk
                          ? 'Опишіть симптоми або перетягніть / вставте фото (Ctrl+V)... Enter — надіслати'
                          : 'Describe symptoms or drag & drop / paste photos (Ctrl+V)... Enter to send'
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y min-h-[56px]"
                    />
                    {composerText.length > 1500 && (
                      <span className="absolute bottom-2 right-2.5 text-[10px] text-slate-400 tabular-nums">
                        {composerText.length}/2000
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={
                    isSending ||
                    isCompressingImage ||
                    (!composerText.trim() && attachedImages.length === 0)
                  }
                  className="px-5 py-2.5 min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 shadow-xs"
                >
                  {isSending
                    ? isUk ? 'Надсилання...' : 'Sending...'
                    : isUk ? 'Надіслати' : 'Send'}
                </button>
              </div>

              {composerError && (
                <p className="text-xs text-rose-700 font-medium">{composerError}</p>
              )}
            </form>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-1">
              <div className="text-sm text-slate-700">
                <span className="font-semibold text-slate-900">
                  {isUk
                    ? 'Хочете надіслати запитання або прикріпити фото ураженої рослини?'
                    : 'Want to ask a question or attach photos of affected plants?'}
                </span>{' '}
                <span className="text-slate-600">
                  {isUk
                    ? `Увійдіть через Google, щоб писати в спільному чаті та прикріплювати до ${MAX_CHAT_PHOTOS} фото з поля чи камери.`
                    : `Sign in with Google to post messages and attach up to ${MAX_CHAT_PHOTOS} field or camera photos.`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isGoogleSigningIn}
                  onClick={() => void onSignInGoogle().catch(() => {})}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  <span>{isUk ? 'Прикріпити фото' : 'Attach photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={isGoogleSigningIn}
                  onClick={() => void onSignInGoogle().catch(() => {})}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>
                    {isGoogleSigningIn
                      ? t('authSigningIn')
                      : t('headerSignInGoogleFull')}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Multi-Photo Lightbox Gallery Modal */}
      {lightboxState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxState.caption}
          className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-4"
          onClick={() => setLightboxState(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[92vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex items-center justify-center w-full">
              {lightboxState.images.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxState((prev) =>
                      prev
                        ? {
                            ...prev,
                            index: (prev.index - 1 + prev.images.length) % prev.images.length,
                          }
                        : null
                    )
                  }
                  aria-label={isUk ? 'Попереднє фото' : 'Previous photo'}
                  className="absolute left-1 sm:left-2 z-10 w-10 h-10 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white text-xl font-bold flex items-center justify-center transition-colors"
                >
                  ‹
                </button>
              )}

              <img
                src={lightboxState.images[lightboxState.index]}
                alt={lightboxState.caption}
                referrerPolicy="no-referrer"
                className="max-h-[78vh] max-w-full rounded-lg object-contain bg-black"
              />

              {lightboxState.images.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxState((prev) =>
                      prev
                        ? {
                            ...prev,
                            index: (prev.index + 1) % prev.images.length,
                          }
                        : null
                    )
                  }
                  aria-label={isUk ? 'Наступне фото' : 'Next photo'}
                  className="absolute right-1 sm:right-2 z-10 w-10 h-10 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white text-xl font-bold flex items-center justify-center transition-colors"
                >
                  ›
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-200">
              <span>{lightboxState.caption}</span>
              {lightboxState.images.length > 1 && (
                <span className="px-2 py-0.5 rounded bg-white/15 font-semibold tabular-nums">
                  {lightboxState.index + 1} / {lightboxState.images.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => setLightboxState(null)}
                className="px-3 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors"
              >
                {isUk ? 'Закрити' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CommunityChatPage;
