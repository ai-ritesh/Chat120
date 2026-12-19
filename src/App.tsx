import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  auth, 
  db, 
  storage,
  onAuthStateChanged, 
  signInWithPopup, 
  googleProvider, 
  signInAnonymously,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  collection,
  query,
  where,
  onSnapshot,
  orderBy,
  addDoc,
  serverTimestamp,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  updateDoc,
  getDocs,
  getDocsFromServer,
  deleteDoc,
  writeBatch,
  runTransaction,
  arrayRemove,
  arrayUnion,
  limit,
  ref,
  uploadBytes,
  uploadBytesResumable,
  getDownloadURL
} from './lib/firebase';
import { 
  MessageCircle, 
  Users, 
  Video, 
  Image as ImageIcon, 
  Send, 
  Plus, 
  LogOut, 
  QrCode, 
  Phone, 
  PhoneOff,
  X, 
  Search, 
  MoreVertical,
  ArrowLeft,
  Camera,
  Mic,
  MicOff,
  VideoOff,
  User,
  Settings,
  Paperclip,
  Play,
  Pause,
  Volume2,
  Maximize2,
  Scan,
  Film,
  Check,
  Copy,
  Share2,
  Info,
  Trash2,
  FileText,
  Download,
  Code,
  Pin,
  Smile,
  FileCode,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Ban,
  CheckSquare,
  Square,
  ChevronDown,
  UserPlus,
  Clock,
  Sparkles,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { QRCodeSVG } from 'qrcode.react';
import Peer from 'simple-peer';
import { cn } from './lib/utils';
import { 
  CodeSnippetBlock, 
  CodeSnippetModal, 
  FullscreenCodeModal, 
  CodeData 
} from './components/CodeSnippetViewer';
import { 
  MediaUploadItem, 
  optimizeImageFile, 
  generateVideoThumbnail, 
  WhatsAppProgressRing, 
  MessageUploadingMedia, 
  sliceFileIntoBase64Chunks,
  assembleChunksToBlob
} from './components/MediaUploadUI';
import { 
  OfficeFileCard, 
  OfficeSpreadsheetModal, 
  OfficeTextViewerModal, 
  OfficeDocumentModal, 
  getOfficeFileInfo, 
  OfficeIcon 
} from './components/OfficeFileViewer';
import { MAX_SPREADSHEET_PREVIEW_BYTES, readSpreadsheetPreview, type SpreadsheetSheetPreview } from './lib/spreadsheetPreview';
import { Timestamp } from 'firebase/firestore';
import { removeAccount } from './lib/removeAccount';
import { showBrowserNotification, hasBackgroundNotifications, isStandaloneApp, setMessageNotifications } from './lib/browserApp';
import { cacheSessionProfile, forgetCachedProfile, readCachedSessionId, sessionErrorMessage } from './lib/sessionStorage';
import { receiptStatus, useChatReceipts } from './lib/receipts';
import { CheckCheck } from 'lucide-react';

type InstallPrompt = Event & { prompt: () => Promise<void> };
import { 
  getAvatarUrl, 
  ANIMAL_AVATARS, 
  getAnimalById, 
  generateShortUserId, 
  createAnimalSvgDataUri,
  createGroupSvgDataUri,
  AnimalAvatar 
} from './lib/avatars';
import { e2ee } from './lib/crypto';

export { getAvatarUrl, ANIMAL_AVATARS, getAnimalById, generateShortUserId };

export const AUTO_DELETE_OPTIONS = [
  { id: '5m', label: '5 Minutes (Burner)', ms: 5 * 60 * 1000 },
  { id: '15m', label: '15 Minutes', ms: 15 * 60 * 1000 },
  { id: '30m', label: '30 Minutes', ms: 30 * 60 * 1000 },
  { id: '1h', label: '1 Hour', ms: 60 * 60 * 1000 },
  { id: '2h', label: '2 Hours (Default)', ms: 2 * 60 * 60 * 1000 },
  { id: '6h', label: '6 Hours', ms: 6 * 60 * 60 * 1000 },
  { id: '12h', label: '12 Hours', ms: 12 * 60 * 60 * 1000 },
  { id: '24h', label: '24 Hours', ms: 24 * 60 * 60 * 1000 },
  { id: 'never', label: 'Permanent (Keep ID and Data)', ms: null },
];

export const DISAPPEARING_MESSAGE_OPTIONS = [
  { id: '30s', label: '30 Seconds (Instant Burner)', ms: 30 * 1000 },
  { id: '1m', label: '1 Minute (Ephemeral)', ms: 60 * 1000 },
  { id: '5m', label: '5 Minutes', ms: 5 * 60 * 1000 },
  { id: '15m', label: '15 Minutes', ms: 15 * 60 * 1000 },
  { id: '30m', label: '30 Minutes', ms: 30 * 60 * 1000 },
  { id: '1h', label: '1 Hour', ms: 60 * 60 * 1000 },
  { id: '2h', label: '2 Hours (Default)', ms: 2 * 60 * 60 * 1000 },
  { id: '24h', label: '24 Hours', ms: 24 * 60 * 60 * 1000 },
  { id: 'off', label: 'Off (Keep until account wipe)', ms: null },
];

export const DEFAULT_DISAPPEARING_MS = 2 * 60 * 60 * 1000;

export function getDisappearingDuration(chat?: { disappearingDuration?: number | null } | null, user?: { isPublic?: boolean; disappearingDuration?: number | null; expiresAt?: number | null } | null): number | null {
  if (user && (!user.isPublic || user.expiresAt === null || user.expiresAt === 0)) return null;
  if (chat && chat.disappearingDuration !== undefined) {
    return chat.disappearingDuration;
  }
  if (user && user.disappearingDuration !== undefined) {
    return user.disappearingDuration;
  }
  return DEFAULT_DISAPPEARING_MS;
}

export function wipeAllLocalCredentials() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('chatwave_') || key.startsWith('chat120_') || key.startsWith('e2ee_') || key.startsWith('firebase:'))) {
        localStorage.removeItem(key);
      }
    }
    localStorage.removeItem('chatwave_user_session');
    localStorage.removeItem('chat120_user_session');
    sessionStorage.clear();
  } catch (err) {
    console.warn('Error clearing local storage credentials:', err);
  }
}

export async function purgeMessageWithChunks(chatId: string, messageId: string, isChunked?: boolean) {
  const messageRef = doc(db, 'chats', chatId, 'messages', messageId);
  if (isChunked !== false) {
    const chunksSnap = await getDocsFromServer(collection(messageRef, 'chunks'));
    // Commit chunk deletions before removing the parent so failed cleanup can be retried.
    for (let i = 0; i < chunksSnap.docs.length; i += 10) {
      const batch = writeBatch(db);
      for (const chunk of chunksSnap.docs.slice(i, i + 10)) batch.delete(chunk.ref);
      await batch.commit();
    }
  }
  await deleteDoc(messageRef);
}

// Client-side image optimization (resizes to maxDim and compresses to JPEG, typically 50-120KB)
export function compressImage(file: File, maxDim = 1200, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(e.target?.result as string);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function readFileAsDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// --- Types ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}

interface UserProfile {
  isPublic?: boolean;
  authUid?: string;
  uid: string;
  displayName: string;
  username?: string;
  photoURL?: string;
  avatarAnimal?: string;
  isGuest?: boolean;
  isTemporary?: boolean;
  createdAt?: any;
  createdAtMs?: number;
  expiresAt?: number | null;
  autoDeleteDuration?: number | null;
  disappearingDuration?: number | null;
  guestCreatedAt?: number;
  blockedUsers?: string[];
}

interface Chat {
  archived?: boolean;
  deliveredThrough?: Record<string, any>;
  readThrough?: Record<string, any>;
  id: string;
  type: 'dm' | 'group';
  name: string;
  participants: string[];
  participantsDetails?: Record<string, { displayName: string; photoURL?: string }>;
  groupCode?: string;
  lastMessage?: string;
  lastMessageAt?: any;
  createdBy?: string;
  clearedAt?: Record<string, any>;
  blockedBy?: string[];
  requestStatus?: 'pending' | 'accepted' | 'declined';
  requestSenderId?: string;
  requestReceiverId?: string;
  approvalVersion?: 1;
  acceptedAt?: any;
  disappearingDuration?: number | null;
}

function needsChatApproval(chat: Chat) {
  return chat.type === 'dm' && chat.participants.length > 1 &&
    !(chat.requestStatus === 'accepted' && chat.acceptedAt?.toMillis);
}

function groupInviteChatId(code: string) {
  return /^([A-Za-z0-9]{20})\.[a-f0-9]{32}$/.exec(code)?.[1];
}

function normalizeGroupInvite(input: string) {
  const value = input.trim();
  const invite = /[?#&]join=([A-Za-z0-9.]+)/.exec(value);
  return invite?.[1] ?? value;
}

function makeGroupInvite(chatId: string) {
  return `${chatId}.${crypto.randomUUID().replaceAll('-', '')}`;
}

interface Message {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  text?: string;
  imageUrl?: string;
  videoUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  type: 'text' | 'image' | 'video' | 'file' | 'code' | 'call' | 'audio';
  audioUrl?: string;
  audioDuration?: number;
  code?: string;
  codeLanguage?: string;
  codeTitle?: string;
  codeLineCount?: number;
  e2eeIv?: string;
  isEncrypted?: boolean;
  reactions?: Record<string, string[]>;
  isPinned?: boolean;
  deletedForEveryone?: boolean;
  deletedFor?: string[];
  isChunked?: boolean;
  totalChunks?: number;
  mediaMimeType?: string;
  thumbnailUrl?: string;
  textContent?: string;
  officeCategory?: string;
  createdAt: any;
}

// Helpers for displaying correct name and avatar (Friend's name for direct chats, or You for Notes)
const getChatDisplayName = (chat: Chat, currentUserId: string, cachedName?: string): string => {
  if (chat.type === 'group') return chat.name;
  const otherId = chat.participants.find(p => p !== currentUserId);
  if (!otherId) {
    return chat.name || 'You (Notes)';
  }
  if (otherId && chat.participantsDetails?.[otherId]?.displayName) {
    return chat.participantsDetails[otherId].displayName;
  }
  if (cachedName) return cachedName;
  // If stored chat name contains "&", extract other name if possible
  if (chat.name && chat.name.includes('&')) {
    const parts = chat.name.split('&').map(s => s.trim());
    const otherPart = parts.find(p => !p.toLowerCase().includes('you'));
    if (otherPart) return otherPart;
  }
  return chat.name || `User_${otherId?.slice(0, 5) || 'Direct'}`;
};

const getChatAvatar = (chat: Chat, currentUserId: string, cachedPhoto?: string): string => {
  if (chat.type === 'group') {
    return createGroupSvgDataUri(chat.id, chat.name);
  }
  const otherId = chat.participants.find(p => p !== currentUserId);
  if (!otherId) {
    const rawPhoto = chat.participantsDetails?.[currentUserId]?.photoURL || cachedPhoto;
    return getAvatarUrl(currentUserId, rawPhoto);
  }
  const rawPhoto = chat.participantsDetails?.[otherId]?.photoURL || cachedPhoto;
  return getAvatarUrl(otherId, rawPhoto);
};

const formatDatePill = (timestamp: any): string => {
  if (!timestamp) return 'Today';
  let date: Date;
  if (typeof timestamp?.toDate === 'function') {
    date = timestamp.toDate();
  } else if (timestamp instanceof Date) {
    date = timestamp;
  } else if (typeof timestamp === 'number') {
    date = new Date(timestamp);
  } else {
    date = new Date(timestamp);
  }
  if (isNaN(date.getTime())) return 'Today';

  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return 'Today';
  } else if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  } else {
    return date.toLocaleDateString(undefined, { 
      day: 'numeric', 
      month: 'short', 
      year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined 
    });
  }
};

// --- Components ---

const NameEntryScreen: React.FC<{ onJoin: (user: UserProfile) => void; onInstall?: () => void; restoreError?: string }> = ({ onJoin, onInstall, restoreError }) => {
  const [name, setName] = useState('');
  const [selectedAnimal, setSelectedAnimal] = useState('fox');
  const [autoDeleteOption, setAutoDeleteOption] = useState<string>('never');
  const [publicProfile, setPublicProfile] = useState(false);
  const [assignedUid] = useState(() => generateShortUserId());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(restoreError ?? '');
  const joining = useRef(false);

  const currentAvatarSvgUri = useMemo(() => {
    return createAnimalSvgDataUri(getAnimalById(selectedAnimal));
  }, [selectedAnimal]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joining.current) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your name to start chatting');
      return;
    }
    if (trimmed.length > 30) {
      setError('Name must be 30 characters or fewer');
      return;
    }
    setError('');
    setLoading(true);
    joining.current = true;

    try {
      await auth.authStateReady();
      const firebaseUser = auth.currentUser ?? (await signInAnonymously(auth)).user;

      const uid = assignedUid;
      const now = Date.now();
      const chosenPreset = AUTO_DELETE_OPTIONS.find(o => o.id === autoDeleteOption);
      const durationMs = chosenPreset ? chosenPreset.ms : 2 * 60 * 60 * 1000;
      const expiresAt = durationMs !== null ? now + durationMs : null;

      const profile: UserProfile = {
        uid,
        authUid: firebaseUser.uid,
        isPublic: publicProfile,
        displayName: trimmed,
        username: trimmed.toLowerCase().replace(/\s+/g, '_'),
        photoURL: `animal:${selectedAnimal}`,
        avatarAnimal: selectedAnimal,
        createdAt: now,
        createdAtMs: now,
        expiresAt: expiresAt,
        autoDeleteDuration: durationMs,
        isTemporary: durationMs !== null
      };

      const sessionRef = doc(db, 'accountSessions', firebaseUser.uid);
      const joinedProfile = await runTransaction(db, async transaction => {
        const existing = await transaction.get(sessionRef);
        // Legacy ownership was checked during restore. A cached ID may already be purged.
        const existingId = existing.get('uid');
        if (typeof existingId === 'string' && existingId && !existingId.includes('/')) {
          const result = await transaction.get(doc(db, 'users', existingId));
          const remote = result.data() as UserProfile | undefined;
          if (remote?.authUid === firebaseUser.uid && (!remote.expiresAt || remote.expiresAt > Date.now())) {
            return remote;
          }
        }
        transaction.set(sessionRef, { uid });
        transaction.set(doc(db, 'users', uid), {
          ...profile,
          createdAt: serverTimestamp(),
          lastActiveAt: serverTimestamp(),
        });
        return profile;
      });

      cacheSessionProfile(joinedProfile);
      onJoin(joinedProfile);
    } catch (err) {
      console.error('Failed to create user session', err);
      setError(sessionErrorMessage(err));
    } finally {
      joining.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="h-full h-[100dvh] w-full bg-[#0b141a] overflow-hidden flex items-center justify-center p-3 sm:p-4 relative selection:bg-[#00a884] selection:text-white">
      {/* Background Ambient Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[45%] h-[45%] bg-[#00a884]/15 blur-[120px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[45%] h-[45%] bg-[#00a884]/10 blur-[120px] rounded-full pointer-events-none"></div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-[#202c33] p-4 sm:p-5 rounded-3xl shadow-2xl w-full max-w-md border border-[#3b4a54]/80 relative z-10 flex flex-col gap-2.5 max-h-[96dvh] overflow-y-auto no-scrollbar my-auto"
      >
        {/* CENTERED PROJECT NAME & BRANDING */}
        {onInstall && <button type="button" onClick={onInstall} className="self-end rounded-lg px-3 py-1.5 text-sm text-emerald-300">Install Chat120</button>}
        <div className="text-center flex flex-col items-center pb-2 border-b border-[#3b4a54]/40 shrink-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#00a884] via-[#05cd99] to-[#25d366] flex items-center justify-center text-white shadow-lg shadow-[#00a884]/25 mb-1">
            <MessageCircle className="w-6 h-6 fill-current" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-none">
            Chat 120
          </h1>
          <p className="text-xs text-[#8696a0] mt-0.5 font-medium">
            120-Minute Private Messaging
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#111b21] border border-[#00a884]/30 text-[10px] text-[#00a884] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00a884] animate-pulse"></span>
              <span>Member-only chats • Encrypted voice</span>
            </span>
          </div>
        </div>

        {error && (
          <motion.div 
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-500/15 border border-red-500/30 text-red-400 px-3 py-1.5 rounded-xl text-xs text-center font-medium shrink-0"
          >
            {error}
          </motion.div>
        )}

        {/* Selected Avatar Preview + Name Input */}
        <div className="flex items-center gap-3 bg-[#111b21] p-2.5 rounded-2xl border border-[#3b4a54]/70 shrink-0">
          <div className="relative shrink-0">
            <img 
              src={currentAvatarSvgUri} 
              alt="Avatar preview" 
              className="w-11 h-11 rounded-full border-2 border-[#00a884] shadow-md object-cover transition-all"
            />
            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 rounded-full border border-[#202c33] flex items-center justify-center text-[8px] text-white font-bold">
              ✓
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-bold text-[#00a884] uppercase tracking-wider">
                Your Display Name
              </label>
              <span className="text-[10px] text-[#8696a0] capitalize font-semibold bg-[#202c33] px-2 py-0.5 rounded-md">
                {getAnimalById(selectedAnimal).name} {getAnimalById(selectedAnimal).emoji}
              </span>
            </div>
            <input 
              type="text" 
              autoComplete="off"
              placeholder="What should we call you? (e.g. Alex)" 
              className="w-full bg-[#202c33] border border-[#3b4a54] outline-none text-[#e9edef] rounded-xl px-3 py-1.5 text-sm focus:border-[#00a884] transition-all placeholder:text-[#8696a0]"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={30}
              autoFocus
              required
            />
          </div>
        </div>

        {/* Choose Animal Avatar Carousel */}
        <div className="space-y-1 shrink-0">
          <div className="flex justify-between items-center px-0.5">
            <span className="text-[10px] font-bold text-[#8696a0] uppercase tracking-wider">
              Choose Animal Avatar ({ANIMAL_AVATARS.length})
            </span>
            <span className="text-[10px] text-emerald-400 font-medium">Tap to switch</span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto py-1 px-1 bg-[#111b21] rounded-2xl border border-[#3b4a54]/60 no-scrollbar">
            {ANIMAL_AVATARS.map((animal) => {
              const isSelected = selectedAnimal === animal.id;
              return (
                <button
                  key={animal.id}
                  type="button"
                  onClick={() => setSelectedAnimal(animal.id)}
                  className={cn(
                    "flex flex-col items-center justify-center p-1 rounded-xl transition-all shrink-0 w-12",
                    isSelected 
                      ? "bg-[#00a884]/25 ring-2 ring-[#00a884] shadow-md scale-105" 
                      : "hover:bg-[#202c33] opacity-75 hover:opacity-100"
                  )}
                  title={animal.name}
                >
                  <img 
                    src={createAnimalSvgDataUri(animal)} 
                    alt={animal.name} 
                    className="w-7 h-7 rounded-full object-cover shadow"
                  />
                  <span className="text-[9px] text-[#e9edef] mt-0.5 font-medium truncate max-w-full">
                    {animal.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 120-Minute Auto-Delete Duration Options */}
        <label className="flex items-center justify-between gap-2 px-2 text-xs text-[#e9edef]">
          {publicProfile ? 'Public · Anyone can message you' : 'Private · Approve new chats first'}
          <input type="checkbox" role="switch" aria-label="Public profile" checked={publicProfile} onChange={event => {
            setPublicProfile(event.target.checked);
            setAutoDeleteOption(event.target.checked ? '2h' : 'never');
          }} />
        </label>
        <div className="bg-[#111b21] p-2 rounded-2xl border border-[#3b4a54]/60 space-y-1 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[11px] font-bold text-[#e9edef]">Session Lifetime</span>
            </div>
            <span className="text-[10px] text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
              {autoDeleteOption === 'never' ? 'Manual Delete Only' : autoDeleteOption === '2h' ? '120 Mins (Default)' : 'Auto-Destruct'}
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {[
              { id: '5m', label: '5 Mins' },
              { id: '15m', label: '15 Mins' },
              { id: '30m', label: '30 Mins' },
              { id: '1h', label: '60 Mins' },
              { id: '2h', label: '120 Mins' },
              { id: 'never', label: 'Permanent' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAutoDeleteOption(opt.id)}
                className={cn(
                  "py-1 px-1 text-[11px] font-semibold rounded-xl transition text-center",
                  autoDeleteOption === opt.id 
                    ? "bg-[#00a884] text-white shadow-md font-bold" 
                    : "bg-[#202c33] text-[#8696a0] hover:text-[#e9edef] hover:bg-[#2a3942]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="px-2 text-[11px] text-[#aebac1]">
          {autoDeleteOption === 'never' ? 'Your ID and sent messages stay until you delete them.' : 'This temporary ID and its messages expire even if the profile is private.'}
        </p>
        {/* Ephemeral Guest ID info */}
        <div className="flex items-center justify-between px-1 text-[11px] text-[#8696a0] shrink-0">
          <span>Assigned Ephemeral ID:</span>
          <span className="font-mono text-[#00a884] font-bold bg-[#111b21] px-2 py-0.5 rounded-md border border-[#3b4a54]">
            {assignedUid}
          </span>
        </div>

        {/* Start Chatting Button */}
        <form onSubmit={handleJoin} className="shrink-0">
          <motion.button 
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={loading || !name.trim()}
            className="w-full bg-[#00a884] hover:bg-[#008f6f] text-white font-bold py-2.5 rounded-xl transition-all shadow-xl shadow-[#00a884]/25 disabled:opacity-50 flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Joining Chat 120...</span>
              </>
            ) : (
              <>
                <span>Start Chatting on Chat 120</span>
                <Send className="w-4 h-4" />
              </>
            )}
          </motion.button>
        </form>
      </motion.div>
    </div>
  );
};

const FindPeopleModal: React.FC<{
  user: UserProfile;
  chats: Chat[];
  onClose: () => void;
  onStartChat: (targetUser: UserProfile) => void;
}> = ({
  user,
  chats,
  onClose,
  onStartChat
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchUsers = async () => {
      try {
        const snap = await getDocs(collection(db, 'users'));
        const now = Date.now();
        const list: UserProfile[] = [];
        snap.forEach(d => {
          const u = d.data() as UserProfile;
          if (u.uid === user.uid) return;
          if (u.expiresAt && now > u.expiresAt) return;
          // Privacy: hide users whom I have blocked, or who have blocked me
          if (user.blockedUsers?.includes(u.uid) || u.blockedUsers?.includes(user.uid)) return;
          list.push({ ...u, photoURL: getAvatarUrl(u.uid, u.photoURL) });
        });
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        if (isMounted) {
          setAllUsers(list);
          setLoading(false);
        }
      } catch (err) {
        console.warn('Failed to load users', err);
        if (isMounted) setLoading(false);
      }
    };
    fetchUsers();
    return () => { isMounted = false; };
  }, [user.uid, user.blockedUsers]);

  const filtered = allUsers.filter(u => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase().trim();
    return (u.displayName || '').toLowerCase().includes(term) || (u.username || '').toLowerCase().includes(term);
  });

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <motion.div 
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        className="bg-[#202c33] p-6 rounded-2xl w-full max-w-md border border-[#3b4a54] max-h-[85vh] flex flex-col shadow-2xl"
      >
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#00a884]/20 text-[#00a884] flex items-center justify-center">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#e9edef] leading-tight">Find People</h2>
              <p className="text-[11px] text-[#8696a0]">Search active users to send chat requests</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#8696a0] hover:text-[#e9edef] p-1"><X className="w-5 h-5" /></button>
        </div>

        {/* Search input */}
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-[#8696a0] absolute left-3 top-3" />
          <input 
            type="text" 
            placeholder="Type a name or username..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#111b21] border border-[#3b4a54] text-sm text-[#e9edef] rounded-xl pl-9 pr-3 py-2.5 outline-none focus:border-[#00a884] transition placeholder:text-[#8696a0]"
            autoFocus
          />
        </div>

        {/* Pinned: Message Yourself (Notes / Instant Test) */}
        <div className="mb-2 p-2.5 rounded-xl bg-gradient-to-r from-[#00a884]/20 via-[#05cd99]/10 to-[#202c33] border border-[#00a884]/40 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <img src={getAvatarUrl(user.uid, user.photoURL)} className="w-9 h-9 rounded-full object-cover ring-2 ring-[#00a884]" alt="You" />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border border-[#111b21]"></span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-white truncate">{user.displayName} (You)</span>
                <span className="text-[9px] bg-[#00a884]/30 text-emerald-300 px-1.5 py-0.2 rounded font-bold border border-[#00a884]/40 uppercase tracking-wider">Notes</span>
              </div>
              <p className="text-[10px] text-[#8696a0] truncate">Message yourself • Test chat box, code & files</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onStartChat(user)}
            className="px-3 py-1.5 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-xl transition shadow flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5 fill-current" />
            <span>Chat</span>
          </button>
        </div>

        {/* User list */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar min-h-[160px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-8 text-[#8696a0] gap-2">
              <div className="w-6 h-6 border-2 border-[#00a884] border-t-transparent rounded-full animate-spin"></div>
              <span className="text-xs">Finding active users...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8 text-[#8696a0]">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="text-xs font-medium text-[#e9edef] mb-1">
                {searchTerm ? `No users matching "${searchTerm}"` : 'No other users online right now'}
              </p>
              <p className="text-[11px]">
                Tell a friend to open the app, enter their name, and they'll appear here instantly!
              </p>
            </div>
          ) : (
            filtered.map((u) => {
              const existingChat = chats.find(c => c.type === 'dm' && c.participants.includes(u.uid));
              const isPending = existingChat ? needsChatApproval(existingChat) : false;
              const isSender = isPending && existingChat?.requestSenderId === user.uid;
              const isReceiver = isPending && existingChat?.requestReceiverId === user.uid;
              const isAccepted = existingChat && !needsChatApproval(existingChat);

              const now = Date.now();
              const timeLeftMin = u.expiresAt ? Math.max(0, Math.floor((u.expiresAt - now) / 60000)) : 120;
              return (
                <div key={u.uid} className="flex items-center justify-between p-2.5 rounded-xl bg-[#111b21] hover:bg-[#182229] border border-[#2e3b43] transition">
                  <div className="flex items-center gap-3 min-w-0">
                    <img 
                      src={getAvatarUrl(u.uid, u.photoURL)} 
                      className="w-10 h-10 rounded-full object-cover shrink-0" 
                      alt={u.displayName} 
                      onError={(e) => { (e.currentTarget as HTMLImageElement).src = getAvatarUrl(u.uid); }} 
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#e9edef] truncate">{u.displayName}</p>
                      <p className="text-[11px] text-[#8696a0] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                        <span>Active · {u.expiresAt ? timeLeftMin + 'm left' : 'Permanent'}</span>
                      </p>
                    </div>
                  </div>
                  {isAccepted ? (
                    <button 
                      onClick={() => onStartChat(u)}
                      className="px-3.5 py-1.5 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shrink-0 shadow-sm"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Open Chat</span>
                    </button>
                  ) : isSender && !u.isPublic ? (
                    <button 
                      onClick={() => onStartChat(u)}
                      className="px-3.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shrink-0"
                    >
                      <Clock className="w-3.5 h-3.5 animate-pulse" />
                      <span>Requested ⏳</span>
                    </button>
                  ) : isReceiver ? (
                    <button 
                      onClick={() => onStartChat(u)}
                      className="px-3.5 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shrink-0 shadow-sm"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Respond ✨</span>
                    </button>
                  ) : (
                    <button 
                      onClick={() => onStartChat(u)}
                      className="px-3.5 py-1.5 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shrink-0 shadow-sm"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{u.isPublic ? 'Message' : 'Send Request'}</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-[#3b4a54]/40 text-center text-[11px] text-[#8696a0]">
          Your name: <span className="text-[#e9edef] font-semibold">{user.displayName}</span> • Anyone can search you by this name
        </div>
      </motion.div>
    </div>
  );
};

const ChatItem: React.FC<{ 
  chat: Chat; 
  active: boolean; 
  onClick: () => void; 
  currentUserId: string; 
  cachedName?: string; 
  cachedPhoto?: string;
  onAcceptRequest?: (chatId: string) => void;
  onDeclineRequest?: (chatId: string) => void;
}> = ({ chat, active, onClick, currentUserId, cachedName, cachedPhoto, onAcceptRequest, onDeclineRequest }) => {
  const displayName = getChatDisplayName(chat, currentUserId, cachedName);
  const avatarUrl = getChatAvatar(chat, currentUserId, cachedPhoto);

  const isPending = needsChatApproval(chat);
  const isReceiver = isPending && chat.approvalVersion === 1 && chat.requestReceiverId === currentUserId;
  const isSender = isPending && chat.requestSenderId === currentUserId;
  const otherId = chat.type === 'dm' ? chat.participants.find(p => p !== currentUserId) : undefined;
  const isSelfChat = !chat.archived && chat.type === 'dm' && (!otherId || (chat.participants.length === 1 && chat.participants[0] === currentUserId));

  return (
    <motion.div 
      whileHover={{ backgroundColor: active ? "rgba(42, 57, 66, 1)" : "rgba(32, 44, 51, 0.7)" }}
      whileTap={{ scale: 0.985 }}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3.5 p-3.5 cursor-pointer transition-all border-b border-[#202c33]/70 relative select-none",
        active 
          ? "bg-[#2a3942] before:absolute before:left-0 before:top-2.5 before:bottom-2.5 before:w-1 before:bg-[#00a884] before:rounded-r-full" 
          : "hover:bg-[#202c33]/60",
        isReceiver && !active && "bg-emerald-950/20"
      )}
    >
      <div className="relative shrink-0">
        <img 
          src={avatarUrl} 
          className={cn(
            "w-12 h-12 rounded-full bg-[#3b4a54] object-cover transition-transform duration-200",
            active ? "ring-2 ring-[#00a884] shadow-md shadow-[#00a884]/20" : "",
            isReceiver ? "ring-2 ring-emerald-500/60" : ""
          )} 
          alt={displayName}
          onError={(e) => {
            if (chat.type === 'group') {
              (e.currentTarget as HTMLImageElement).src = createGroupSvgDataUri(chat.id, chat.name);
            } else {
              const oId = chat.participants.find(p => p !== currentUserId) || currentUserId;
              (e.currentTarget as HTMLImageElement).src = getAvatarUrl(oId);
            }
          }}
        />
        {chat.type === 'dm' ? (
          isReceiver ? (
            <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-emerald-500 text-white rounded-full flex items-center justify-center text-[9px] border border-[#111b21] shadow-sm animate-pulse">
              👋
            </div>
          ) : (
            <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-[#111b21] rounded-full shadow-sm"></div>
          )
        ) : (
          <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-[#00a884] text-white rounded-full flex items-center justify-center text-[9px] border border-[#111b21]">
            <Users className="w-2.5 h-2.5" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-baseline mb-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className={cn("font-medium text-sm truncate", active ? "text-white font-semibold" : "text-[#e9edef]")}>
              {displayName}
            </h3>
            {isReceiver && (
              <span className="px-1.5 py-0.2 text-[9px] font-bold rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider shrink-0">
                New Request
              </span>
            )}
            {isSender && (
              <span className="px-1.5 py-0.2 text-[9px] font-semibold rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
                Pending
              </span>
            )}
            {isSelfChat && (
              <span className="px-1.5 py-0.2 text-[9px] font-bold rounded bg-[#00a884]/20 text-[#00a884] border border-[#00a884]/30 uppercase tracking-wider shrink-0">
                Notes
              </span>
            )}
          </div>
          {chat.lastMessageAt && (
            <span className="text-[#8696a0] text-[11px] font-mono shrink-0 ml-2">
              {format(chat.lastMessageAt.toDate ? chat.lastMessageAt.toDate() : new Date(chat.lastMessageAt), 'HH:mm')}
            </span>
          )}
        </div>
        
        {isReceiver ? (
          <div className="flex items-center justify-between gap-2 mt-0.5">
            <p className="text-xs text-emerald-400/90 truncate font-medium">
              Wants to chat with you
            </p>
            {onAcceptRequest && onDeclineRequest && (
              <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => onAcceptRequest(chat.id)}
                  className="px-2 py-0.5 bg-[#00a884] hover:bg-[#008f6f] text-white text-[11px] font-semibold rounded-md transition shadow-sm"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => onDeclineRequest(chat.id)}
                  className="px-2 py-0.5 bg-[#202c33] hover:bg-red-500/20 text-[#8696a0] hover:text-red-400 text-[11px] font-medium rounded-md border border-[#3b4a54] transition"
                >
                  Decline
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className={cn("text-xs truncate leading-relaxed flex items-center gap-1", active ? "text-[#aebac1]" : "text-[#8696a0]")}>
            {isSender 
              ? '⏳ Waiting for request acceptance'
              : (chat.lastMessage || (chat.type === 'group' ? '👥 Group ready' : 'Tap to chat'))
            }
          </p>
        )}
      </div>
    </motion.div>
  );
};

const VoiceNotePlayer: React.FC<{ 
  audioUrl: string; 
  duration?: number; 
  isOwn: boolean; 
}> = ({ audioUrl, duration = 0, isOwn }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(duration || 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(audioUrl);
    audioRef.current = audio;

    audio.onloadedmetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setAudioDuration(Math.round(audio.duration));
      }
    };
    audio.ontimeupdate = () => {
      setCurrentTime(audio.currentTime);
    };
    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    return () => {
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, [audioUrl]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.play().then(() => setIsPlaying(true)).catch((e) => console.warn('Audio play failed', e));
    }
  };

  const cycleRate = () => {
    const rates = [1, 1.5, 2];
    const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
    const nextRate = rates[nextIdx];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const totalTime = audioDuration || duration || 0;
  const progressPercent = totalTime > 0 ? (currentTime / totalTime) * 100 : 0;

  return (
    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-black/25 max-w-[280px] sm:max-w-[320px] my-1 backdrop-blur-sm border border-white/5">
      <motion.button
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        type="button"
        onClick={togglePlay}
        className={cn(
          "w-10 h-10 rounded-full flex items-center justify-center transition shrink-0 shadow-md",
          isOwn ? "bg-white text-[#005c4b] hover:bg-white/90" : "bg-[#00a884] text-white hover:bg-[#008f6f]"
        )}
        title={isPlaying ? "Pause voice note" : "Play voice note"}
      >
        {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current translate-x-0.5" />}
      </motion.button>

      <div className="flex-1 min-w-0">
        <div className="relative flex items-center h-6">
          {/* Animated dynamic waveform bars */}
          <div className="absolute inset-0 flex items-center gap-0.5 pointer-events-none">
            {[40, 75, 30, 90, 60, 40, 80, 50, 100, 45, 65, 85, 30, 75, 45, 95, 55, 35, 70, 50].map((h, i) => {
              const active = (i / 20) * 100 <= progressPercent;
              return (
                <motion.div 
                  key={i} 
                  className={cn(
                    "flex-1 rounded-full transition-colors",
                    active ? (isOwn ? "bg-white" : "bg-[#00a884]") : "bg-white/25"
                  )}
                  animate={isPlaying ? {
                    height: [`${Math.max(20, h * 0.45)}%`, `${Math.min(100, h * 1.2)}%`, `${h}%`]
                  } : {
                    height: `${h}%`
                  }}
                  transition={isPlaying ? {
                    repeat: Infinity,
                    duration: 0.5 + (i % 4) * 0.12,
                    ease: "easeInOut"
                  } : { duration: 0.2 }}
                />
              );
            })}
          </div>
          <input
            type="range"
            min="0"
            max={totalTime || 1}
            step="0.1"
            value={currentTime}
            onChange={handleSeek}
            className="w-full opacity-0 cursor-pointer h-6 z-10"
          />
        </div>

        <div className="flex justify-between items-center text-[10px] text-[#8696a0] mt-0.5 select-none">
          <span className="font-mono text-[#e9edef]">{formatSeconds(isPlaying ? currentTime : totalTime)}</span>
          <div className="flex items-center gap-1.5">
            <Mic className="w-3 h-3 text-[#00a884]" />
            <button 
              type="button" 
              onClick={cycleRate}
              className="px-1.5 py-0.5 rounded bg-black/40 hover:bg-black/60 text-[#e9edef] font-mono font-medium text-[10px] transition active:scale-95"
              title="Change playback speed"
            >
              {playbackRate}x
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const MessageBubble: React.FC<{ 
  message: Message; 
  isOwn: boolean; 
  onImageClick?: (url: string) => void;
  onOpenFullscreenCode?: (data: CodeData) => void;
  onReact?: (msgId: string, emoji: string) => void;
  onTogglePin?: (msgId: string, currentPin?: boolean) => void;
  onDeleteMessage?: (msg: Message) => void;
  currentUserId?: string;
  isSelectMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (msgId: string) => void;
  uploadItem?: MediaUploadItem;
  onCancelUpload?: (uploadId: string) => void;
  onRetryUpload?: (uploadId: string) => void;
  onOpenSpreadsheet?: (fileName: string, sheets: SpreadsheetSheetPreview[], downloadUrl?: string) => void;
  receipt?: ReturnType<typeof receiptStatus>;
  onOpenTextDoc?: (fileName: string, textContent: string, downloadUrl?: string) => void;
  onOpenDocDetails?: (fileName: string, fileSize?: number, downloadUrl?: string, onPreviewSpreadsheet?: () => void) => void;
}> = ({ 
  message, 
  isOwn, 
  onImageClick, 
  onOpenFullscreenCode,
  onReact,
  onTogglePin,
  onDeleteMessage,
  currentUserId,
  isSelectMode,
  isSelected,
  onToggleSelect,
  uploadItem,
  onCancelUpload,
  onRetryUpload,
  onOpenSpreadsheet,
  receipt,
  onOpenTextDoc,
  onOpenDocDetails
}) => {
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showBubbleMenu, setShowBubbleMenu] = useState(false);
  const [showFilePreview, setShowFilePreview] = useState(false);
  const [chunkedMediaUrl, setChunkedMediaUrl] = useState<string | null>(null);
  const [isLoadingChunked, setIsLoadingChunked] = useState(false);
  const attachmentMounted = useRef(false);
  useEffect(() => {
    attachmentMounted.current = true;
    return () => { attachmentMounted.current = false; };
  }, []);
  useEffect(() => () => {
    if (chunkedMediaUrl) URL.revokeObjectURL(chunkedMediaUrl);
  }, [chunkedMediaUrl]);
  const reactionEmojis = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

  const chunkLoadRef = useRef<Promise<string> | null>(null);
  const [attachmentError, setAttachmentError] = useState('');
  const [isLoadingSpreadsheet, setIsLoadingSpreadsheet] = useState(false);

  const loadChunkedMediaUrl = () => {
    if (chunkedMediaUrl) return Promise.resolve(chunkedMediaUrl);
    if (chunkLoadRef.current) return chunkLoadRef.current;
    if (!message.isChunked || !message.chatId) return Promise.reject(new Error('The attachment is unavailable.'));

    setIsLoadingChunked(true);
    chunkLoadRef.current = (async () => {
      const snapshot = await getDocs(query(
        collection(db, 'chats', message.chatId, 'messages', message.id, 'chunks'),
        orderBy('index', 'asc')
      ));
      const chunks = snapshot.docs.map(chunk => chunk.data());
      if (!chunks.length || chunks.some((chunk, index) => chunk.index !== index) ||
        (message.totalChunks !== undefined && chunks.length !== message.totalChunks)) {
        throw new Error('Some attachment data is missing. Ask the sender to share the original file again.');
      }
      const mime = message.mediaMimeType || (message.type === 'video' ? 'video/mp4' : 'application/octet-stream');
      const blob = assembleChunksToBlob(chunks.map(chunk => chunk.data as string), mime);
      if (message.type !== 'image' && message.fileSize !== undefined && blob.size !== message.fileSize) {
        throw new Error('The attachment is incomplete. Ask the sender to share the original file again.');
      }
      if (!attachmentMounted.current) throw new Error('The attachment is no longer open.');
      const url = URL.createObjectURL(blob);
      setChunkedMediaUrl(url);
      return url;
    })().finally(() => {
      chunkLoadRef.current = null;
      setIsLoadingChunked(false);
    });
    return chunkLoadRef.current;
  };

  const resolveFileUrl = async () => {
    if (message.isChunked) return loadChunkedMediaUrl();
    if (message.fileUrl) return message.fileUrl;
    throw new Error('The attachment is unavailable.');
  };

  const handleLoadChunkedMedia = async () => {
    setAttachmentError('');
    try {
      await loadChunkedMediaUrl();
    } catch (error) {
      setAttachmentError(error instanceof Error ? error.message : 'Could not load the attachment.');
    }
  };

  const handleDownloadChunkedFile = async () => {
    setAttachmentError('');
    try {
      const url = await loadChunkedMediaUrl();
      const link = document.createElement('a');
      link.href = url;
      link.download = message.fileName || 'Attachment';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      setAttachmentError(error instanceof Error ? error.message : 'Could not download the attachment.');
    }
  };

  const handlePreviewSpreadsheet = async () => {
    if (isLoadingSpreadsheet) return;
    setAttachmentError('');
    if (message.fileSize !== undefined && message.fileSize > MAX_SPREADSHEET_PREVIEW_BYTES) {
      setAttachmentError('This spreadsheet is too large to preview. Download it to open the full file.');
      return;
    }
    setIsLoadingSpreadsheet(true);
    try {
      const downloadUrl = await resolveFileUrl();
      const response = await fetch(downloadUrl);
      if (!response.ok) throw new Error('Could not load the spreadsheet.');
      const fileName = message.fileName || 'Spreadsheet.xlsx';
      const sheets = await readSpreadsheetPreview(await response.blob(), fileName);
      if (attachmentMounted.current) onOpenSpreadsheet?.(fileName, sheets, downloadUrl);
    } catch (error) {
      console.warn('Could not preview spreadsheet:', error);
      setAttachmentError('Could not preview this spreadsheet. Download it and open it in Excel.');
    } finally {
      setIsLoadingSpreadsheet(false);
    }
  };

  const handlePreviewTextDoc = async () => {
    setAttachmentError('');
    try {
      const downloadUrl = await resolveFileUrl();
      let text = message.textContent;
      if (text == null) {
        const response = await fetch(downloadUrl);
        if (!response.ok) throw new Error('Could not load the document.');
        text = await response.text();
      }
      if (attachmentMounted.current) onOpenTextDoc?.(message.fileName || 'Document.txt', text, downloadUrl);
    } catch {
      setAttachmentError('Could not preview the document.');
    }
  };

  // Check if standard text contains markdown code block (```lang ... ```)
  const isMarkdownCode = useMemo(() => {
    if (message.type !== 'text' || !message.text) return false;
    const trimmed = message.text.trim();
    return trimmed.startsWith('```') && trimmed.endsWith('```') && trimmed.length > 6;
  }, [message.type, message.text]);

  const parsedMarkdownCode = useMemo(() => {
    if (!isMarkdownCode || !message.text) return null;
    const match = message.text.trim().match(/^```([a-zA-Z0-9_-]*)\n?([\s\S]+)```$/);
    if (match) {
      return {
        language: match[1] || 'typescript',
        code: match[2].trim()
      };
    }
    return null;
  }, [isMarkdownCode, message.text]);

  // If message was deleted for everyone (WhatsApp style)
  if (message.deletedForEveryone) {
    return (
      <div className={cn("flex mb-2 items-center gap-2", isOwn ? "justify-end" : "justify-start")}>
        {isSelectMode && (
          <button 
            type="button"
            onClick={() => onToggleSelect?.(message.id)}
            className="text-[#8696a0] hover:text-[#e9edef] p-1"
          >
            {isSelected ? <CheckSquare className="w-4 h-4 text-[#00a884]" /> : <Square className="w-4 h-4" />}
          </button>
        )}
        <div className={cn(
          "px-4 py-2 rounded-2xl text-xs italic flex items-center gap-2 border border-white/5 select-none",
          isOwn ? "bg-[#005c4b]/50 text-[#8696a0]" : "bg-[#202c33]/70 text-[#8696a0]"
        )}>
          <Trash2 className="w-3.5 h-3.5 text-[#8696a0]" />
          <span>🚫 This message was deleted</span>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, x: isOwn ? 20 : -20 }}
      animate={{ opacity: 1, x: 0 }}
      className={cn("flex mb-3.5 group relative items-center gap-2", isOwn ? "justify-end" : "justify-start")}
    >
      {/* Multi-Select Checkbox for Batch Deleting particular messages */}
      {isSelectMode && (
        <button 
          type="button"
          onClick={() => onToggleSelect?.(message.id)}
          className="text-[#8696a0] hover:text-[#e9edef] p-1 transition"
          title="Select this message"
        >
          {isSelected ? <CheckSquare className="w-5 h-5 text-[#00a884]" /> : <Square className="w-5 h-5" />}
        </button>
      )}

      <div className={cn(
        "w-fit max-w-[94%] sm:max-w-[85%] md:max-w-[75%] min-w-0 overflow-hidden break-words p-2.5 sm:p-3 rounded-2xl shadow-md relative group/bubble",
        isOwn ? "bg-[#005c4b] text-[#e9edef] rounded-tr-none" : "bg-[#202c33] text-[#e9edef] rounded-tl-none"
      )}>
        {/* Pinned Badge */}
        {message.isPinned && (
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#00a884] mb-1.5 pb-1 border-b border-white/10">
            <Pin className="w-3 h-3 text-[#00a884] fill-[#00a884]" />
            <span>Pinned Message</span>
          </div>
        )}

        {!isOwn && <p className="text-xs font-bold text-[#00a884] mb-1.5">{message.senderName}</p>}

        {/* Voice Note Audio Player */}
        {(message.type === 'audio' || message.audioUrl) && (
          <VoiceNotePlayer 
            audioUrl={message.audioUrl!} 
            duration={message.audioDuration} 
            isOwn={isOwn} 
          />
        )}

        {/* Code Snippet Message or Previewable Code File */}
        {((message.type === 'code' && (message.code || message.text)) || (message.code && (message.type === 'file' || showFilePreview))) && (
          <div className="my-1 w-full max-w-full min-w-0 overflow-hidden">
            <CodeSnippetBlock
              code={message.code || message.text || ''}
              language={message.codeLanguage || 'typescript'}
              title={message.codeTitle || message.fileName}
              onOpenFullscreen={onOpenFullscreenCode}
            />
          </div>
        )}

        {/* Markdown Code Block inside standard text */}
        {parsedMarkdownCode && (
          <div className="my-1 w-full max-w-full min-w-0 overflow-hidden">
            <CodeSnippetBlock
              code={parsedMarkdownCode.code}
              language={parsedMarkdownCode.language}
              onOpenFullscreen={onOpenFullscreenCode}
            />
          </div>
        )}

        {/* Uploading Media State with WhatsApp Circular Progress Ring & Cancel X */}
        {uploadItem && (
          <MessageUploadingMedia 
            item={uploadItem}
            onCancel={onCancelUpload || (() => {})}
            onRetry={onRetryUpload || (() => {})}
          />
        )}

        {/* Image Attachment (Completed) */}
        {message.type === 'image' && message.isChunked && !chunkedMediaUrl && !uploadItem && (
          <button type="button" onClick={handleLoadChunkedMedia} disabled={isLoadingChunked} className="mb-2 rounded-xl bg-black/25 px-4 py-3 text-sm">
            {isLoadingChunked ? 'Loading photo…' : 'Load photo'}
          </button>
        )}
        {message.type === 'image' && (chunkedMediaUrl || message.imageUrl) && !uploadItem && (
          <div 
            onClick={() => onImageClick?.((chunkedMediaUrl || message.imageUrl)!)}
            className="relative group mb-2 cursor-pointer rounded-xl overflow-hidden"
          >
            <img 
              src={chunkedMediaUrl || message.imageUrl}
              className="rounded-xl max-w-full max-h-80 object-cover" 
              alt="Shared" 
              referrerPolicy="no-referrer" 
            />
            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-xl">
              <Maximize2 className="text-white w-7 h-7 drop-shadow" />
            </div>
          </div>
        )}

        {/* Video Attachment (Completed) */}
        {message.type === 'video' && !uploadItem && (
          <div className="relative group rounded-xl overflow-hidden mb-2 bg-black/40">
            {message.isChunked && !chunkedMediaUrl ? (
              <div 
                className="relative cursor-pointer max-h-80 w-full flex items-center justify-center bg-black/60 rounded-xl overflow-hidden min-h-[160px]"
                onClick={handleLoadChunkedMedia}
              >
                {message.thumbnailUrl ? (
                  <img src={message.thumbnailUrl} className="rounded-xl max-w-full max-h-80 object-cover" alt="Video thumbnail" />
                ) : (
                  <div className="w-64 h-36 flex items-center justify-center text-[#8696a0]">
                    <Film className="w-12 h-12 text-[#00a884]/80" />
                  </div>
                )}
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 hover:bg-black/50 transition">
                  {isLoadingChunked ? (
                    <div className="w-10 h-10 border-2 border-[#00a884] border-t-transparent rounded-full animate-spin mb-1"></div>
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#00a884] flex items-center justify-center text-white shadow-xl hover:scale-105 transition mb-1">
                      <Play className="w-6 h-6 fill-current translate-x-0.5" />
                    </div>
                  )}
                  <span className="text-[11px] text-white font-medium bg-black/50 px-2.5 py-0.5 rounded-full backdrop-blur-sm">
                    {isLoadingChunked ? 'Loading video...' : `Play Video • ${message.fileSize ? (message.fileSize / (1024 * 1024)).toFixed(1) + ' MB' : ''}`}
                  </span>
                </div>
              </div>
            ) : (
              <video 
                src={chunkedMediaUrl || message.videoUrl || ''} 
                className="max-w-full max-h-80 rounded-xl" 
                controls 
                autoPlay={!!chunkedMediaUrl} 
              />
            )}
          </div>
        )}

        {/* Office Document & File Attachment Card */}
        {message.type === 'file' && !message.code && !uploadItem && (
          <OfficeFileCard
            fileName={message.fileName || 'Document'}
            fileSize={message.fileSize}
            downloadUrl={chunkedMediaUrl || message.fileUrl}
            isChunked={message.isChunked}
            isLoadingChunked={isLoadingChunked}
            onDownloadChunked={handleDownloadChunkedFile}
            isLoadingSpreadsheet={isLoadingSpreadsheet}
            onPreviewSpreadsheet={handlePreviewSpreadsheet}
            onPreviewText={handlePreviewTextDoc}
            onOpenDetails={() => {
              onOpenDocDetails?.(message.fileName || 'Document', message.fileSize, chunkedMediaUrl || message.fileUrl, handlePreviewSpreadsheet);
            }}
          />
        )}

        {attachmentError && <p role="alert" className="mb-2 text-xs text-amber-300">{attachmentError}</p>}

        {/* Standard Text (if not a standalone code block or voice note) */}
        {!parsedMarkdownCode && message.type !== 'code' && message.type !== 'audio' && message.text &&
          !(message.type === 'file' && !message.code && message.text === `📄 ${message.fileName}`) && (
          <p className="text-[13px] sm:text-[14px] leading-relaxed pr-12 sm:pr-14 break-words whitespace-pre-wrap min-w-0 max-w-full overflow-hidden">{message.text}</p>
        )}

        {/* WhatsApp-Style Reaction Chips */}
        {message.reactions && Object.keys(message.reactions).length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2 pt-1 border-t border-white/10">
            {Object.entries(message.reactions).map(([emoji, uids]) => {
              if (!uids || uids.length === 0) return null;
              const hasReacted = currentUserId ? uids.includes(currentUserId) : false;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact?.(message.id, emoji)}
                  className={cn(
                    "px-2 py-0.5 rounded-full text-xs flex items-center gap-1 transition shadow-sm",
                    hasReacted 
                      ? "bg-[#00a884]/30 border border-[#00a884] text-white font-medium" 
                      : "bg-[#111b21]/80 hover:bg-[#111b21] border border-[#3b4a54] text-[#e9edef]"
                  )}
                  title={`${uids.length} reactions - click to toggle`}
                >
                  <span>{emoji}</span>
                  <span className="font-mono text-[10px]">{uids.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Timestamp & Status */}
        <div className="flex items-center gap-1 absolute bottom-1.5 right-2.5 select-none">
          <span className="text-[10px] text-[#8696a0]">
            {message.createdAt ? format(message.createdAt.toDate ? message.createdAt.toDate() : new Date(message.createdAt), 'HH:mm') : ''}
          </span>
          {isOwn && (
            <span aria-label={message.createdAt ? receipt : 'Sending'} title={message.createdAt ? receipt : 'Sending'}>
              {!message.createdAt ? <Clock className="h-3 w-3 text-[#8696a0]" />
                : receipt === 'Delivered' || receipt === 'Read'
                  ? <CheckCheck className={cn('h-3.5 w-3.5', receipt === 'Read' ? 'text-[#53bdeb]' : 'text-[#a7b4bc]')} />
                  : <Check className="h-3 w-3 text-[#a7b4bc]" />}
            </span>
          )}
        </div>

        {/* Quick Menu Dropdown Chevron on the message bubble (WhatsApp Style) */}
        <div className="absolute top-1.5 right-1.5 z-20">
          <button
            type="button"
            onClick={() => setShowBubbleMenu(!showBubbleMenu)}
            className="opacity-0 group-hover/bubble:opacity-100 focus:opacity-100 p-1 text-[#8696a0] hover:text-[#e9edef] rounded-md transition"
            title="Message options"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {showBubbleMenu && (
            <div className="absolute right-0 top-6 w-44 bg-[#182229] border border-[#3b4a54] rounded-xl shadow-2xl py-1 z-30 text-xs">
              <button
                type="button"
                onClick={() => {
                  onDeleteMessage?.(message);
                  setShowBubbleMenu(false);
                }}
                className="w-full px-3 py-2 text-left text-red-400 hover:bg-[#202c33] flex items-center gap-2 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete message</span>
              </button>
              {message.text && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(message.text || '');
                    setShowBubbleMenu(false);
                  }}
                  className="w-full px-3 py-2 text-left text-[#e9edef] hover:bg-[#202c33] flex items-center gap-2 transition"
                >
                  <Copy className="w-3.5 h-3.5 text-[#8696a0]" />
                  <span>Copy text</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onTogglePin?.(message.id, message.isPinned);
                  setShowBubbleMenu(false);
                }}
                className="w-full px-3 py-2 text-left text-[#e9edef] hover:bg-[#202c33] flex items-center gap-2 transition"
              >
                <Pin className="w-3.5 h-3.5 text-[#8696a0]" />
                <span>{message.isPinned ? 'Unpin message' : 'Pin message'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Hover Quick Action Buttons (Reactions, Pin & WhatsApp Delete) */}
        <div className={cn(
          "absolute -top-3.5 z-20 hidden group-hover/bubble:flex items-center gap-1 bg-[#182229] border border-[#3b4a54] rounded-full px-2 py-0.5 shadow-xl",
          isOwn ? "right-2" : "left-2"
        )}>
          {/* Reaction Picker Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              className="p-1 hover:text-[#00a884] text-[#8696a0] transition"
              title="Add reaction (WhatsApp style)"
            >
              <Smile className="w-3.5 h-3.5" />
            </button>

            {showEmojiPicker && (
              <div className="absolute bottom-6 left-0 flex items-center gap-1 bg-[#111b21] border border-[#3b4a54] rounded-full px-2 py-1 shadow-2xl z-30 animate-in fade-in">
                {reactionEmojis.map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onReact?.(message.id, emoji);
                      setShowEmojiPicker(false);
                    }}
                    className="hover:scale-125 transition-transform px-1 py-0.5 text-base"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Pin Button */}
          <button
            type="button"
            onClick={() => onTogglePin?.(message.id, message.isPinned)}
            className="p-1 hover:text-[#00a884] text-[#8696a0] transition"
            title={message.isPinned ? "Unpin message" : "Pin message"}
          >
            <Pin className={cn("w-3.5 h-3.5", message.isPinned && "text-[#00a884] fill-[#00a884]")} />
          </button>

          {/* WhatsApp Delete Button for this particular text */}
          <button
            type="button"
            onClick={() => onDeleteMessage?.(message)}
            className="p-1 hover:text-red-400 text-[#8696a0] transition"
            title="Delete this message"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

const ProfileModal = ({ 
  user, 
  onClose, 
  onUpdate, 
  showNotification,
  onToggleBlock,
  usersCache,
  remainingSeconds,
  onDeleteSession,
  onClearData,
  onDeleteAccount,
  onUpdateExpiry,
  onUpdateDisappearingDuration, onTogglePublic, onToggleNotifications, notificationsEnabled, onInstall
}: { 
  user: UserProfile, 
  onClose: () => void, 
  onUpdate: (data: Partial<UserProfile>) => void, 
  showNotification: (msg: string) => void,
  onToggleBlock?: (uid: string) => void,
  usersCache?: Record<string, any>,
  remainingSeconds?: number | null,
  onDeleteSession?: () => void,
  onClearData?: () => Promise<void> | void,
  onDeleteAccount?: () => Promise<void> | void,
  onUpdateExpiry?: (durationMs: number | null) => Promise<void> | void,
  onUpdateDisappearingDuration?: (durationMs: number | null) => Promise<void> | void,
  onTogglePublic: () => void,
  onToggleNotifications: () => void,
  notificationsEnabled: boolean,
  onInstall?: () => void
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'timer' | 'share' | 'data'>('profile');
  const [name, setName] = useState(user.displayName);
  const [photo, setPhoto] = useState(user.photoURL || '');
  const [selectedAnimal, setSelectedAnimal] = useState<string>(() => {
    if (user.avatarAnimal) return user.avatarAnimal;
    if (user.photoURL?.startsWith('animal:')) return user.photoURL.replace('animal:', '');
    return 'fox';
  });
  const [showAnimalPicker, setShowAnimalPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [confirmClearData, setConfirmClearData] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [alertResult, setAlertResult] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Direct Profile URL for sharing
  const profileUrl = typeof window !== 'undefined' ? `${window.location.origin}/?user=${user.uid}` : '';

  const handleCopyProfileUrl = () => {
    if (profileUrl) {
      navigator.clipboard.writeText(profileUrl).then(() => {
        setCopiedLink(true);
        showNotification('Profile URL copied to clipboard!');
        setTimeout(() => setCopiedLink(false), 2000);
      }).catch(() => {
        showNotification('Failed to copy. Please select and copy manually.');
      });
    }
  };

  const handleCopyUid = () => {
    if (user.uid) {
      navigator.clipboard.writeText(user.uid).then(() => {
        setCopiedUid(true);
        showNotification('User ID copied to clipboard!');
        setTimeout(() => setCopiedUid(false), 2000);
      }).catch(() => {
        showNotification('Failed to copy. Please select and copy manually.');
      });
    }
  };

  const handleSelectAnimal = (animalId: string) => {
    setSelectedAnimal(animalId);
    setPhoto(`animal:${animalId}`);
    showNotification(`Avatar changed to ${getAnimalById(animalId).name}!`);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 400, 0.8);
      setPhoto(compressed);
      showNotification('Custom avatar photo updated!');
    } catch (err) {
      console.warn('Failed to compress avatar photo', err);
      showNotification('Failed to load image file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const newPhoto = photo || `animal:${selectedAnimal}`;
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: name,
        photoURL: newPhoto,
        avatarAnimal: selectedAnimal
      });
      onUpdate({ displayName: name, photoURL: newPhoto, avatarAnimal: selectedAnimal });
      showNotification('Profile updated successfully!');
      onClose();
    } catch (err) {
      console.error('Failed to update profile', err);
      showNotification('Failed to update profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteClearData = async () => {
    if (!onClearData) return;
    setIsActionLoading(true);
    try {
      await onClearData();
      setConfirmClearData(false);
      onClose();
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleExecuteDeleteAccount = async () => {
    if (!onDeleteAccount && !onDeleteSession) return;
    setIsActionLoading(true);
    try {
      if (onDeleteAccount) {
        await onDeleteAccount();
      } else if (onDeleteSession) {
        onDeleteSession();
      }
      onClose();
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-3 sm:p-4 z-50 backdrop-blur-sm select-none">
      <motion.div 
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        className="bg-[#202c33] p-4 sm:p-5 rounded-3xl w-full max-w-md border border-[#3b4a54] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex justify-between items-center mb-3 pb-2.5 border-b border-[#3b4a54]/50 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#e9edef] leading-tight">Settings &amp; Preferences</h2>
            <p className="text-[11px] text-[#8696a0]">Manage profile, auto-delete, and account</p>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="p-1 text-[#8696a0] hover:text-[#e9edef] rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 p-1 bg-[#111b21] rounded-xl mb-3 border border-[#3b4a54]/50 shrink-0">
          <button 
            type="button" 
            onClick={() => setActiveTab('profile')}
            className={cn(
              "flex-1 py-1.5 px-1.5 text-xs font-semibold rounded-lg transition text-center flex items-center justify-center gap-1", 
              activeTab === 'profile' ? "bg-[#00a884] text-white shadow-sm" : "text-[#8696a0] hover:text-[#e9edef]"
            )}
          >
            <span>👤 Profile</span>
          </button>
          <button 
            type="button" 
            onClick={() => setActiveTab('timer')}
            className={cn(
              "flex-1 py-1.5 px-1.5 text-xs font-semibold rounded-lg transition text-center flex items-center justify-center gap-1", 
              activeTab === 'timer' ? "bg-[#00a884] text-white shadow-sm" : "text-[#8696a0] hover:text-[#e9edef]"
            )}
          >
            <span>⏱️ Timer</span>
          </button>
          <button 
            type="button" 
            onClick={() => setActiveTab('share')}
            className={cn(
              "flex-1 py-1.5 px-1.5 text-xs font-semibold rounded-lg transition text-center flex items-center justify-center gap-1", 
              activeTab === 'share' ? "bg-[#00a884] text-white shadow-sm" : "text-[#8696a0] hover:text-[#e9edef]"
            )}
          >
            <span>📱 QR</span>
          </button>
          <button 
            type="button" 
            onClick={() => setActiveTab('data')}
            className={cn(
              "flex-1 py-1.5 px-1.5 text-xs font-semibold rounded-lg transition text-center flex items-center justify-center gap-1", 
              activeTab === 'data' ? "bg-red-500/80 text-white shadow-sm font-bold" : "text-[#8696a0] hover:text-red-400"
            )}
          >
            <span>🛡️ Data</span>
          </button>
        </div>

        {/* Tab 1: Profile & Avatar */}
        {activeTab === 'profile' && (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-between overflow-y-auto pr-0.5 custom-scrollbar space-y-3">
            <div className="space-y-3">
              {/* Avatar Picker Section */}
              <div className="bg-[#111b21] p-3 rounded-2xl border border-[#3b4a54]">
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <img 
                      src={getAvatarUrl(user.uid, photo || `animal:${selectedAnimal}`)} 
                      className="w-14 h-14 rounded-full border-2 border-[#00a884] object-cover shadow-md" 
                      alt="Preview" 
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-[#00a884] rounded-full border border-[#202c33] flex items-center justify-center text-[9px] text-white">
                      ✓
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#e9edef] capitalize">
                        {getAnimalById(selectedAnimal).name} {getAnimalById(selectedAnimal).emoji}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAnimalPicker(!showAnimalPicker)}
                        className="text-[11px] px-2 py-0.5 bg-[#00a884]/20 hover:bg-[#00a884]/30 text-[#00a884] rounded-lg font-medium transition"
                      >
                        {showAnimalPicker ? 'Hide ▲' : 'Switch ▼'}
                      </button>
                    </div>
                    <p className="text-[10px] text-[#8696a0] mt-0.5">Pick any of 16 vector animal avatars</p>
                  </div>
                </div>

                {/* Animals Carousel or Grid */}
                {showAnimalPicker && (
                  <div className="mt-2.5 pt-2 border-t border-[#3b4a54]">
                    <div className="flex items-center gap-1.5 overflow-x-auto py-1 no-scrollbar">
                      {ANIMAL_AVATARS.map((animal) => {
                        const isSelected = selectedAnimal === animal.id;
                        return (
                          <button
                            key={animal.id}
                            type="button"
                            onClick={() => handleSelectAnimal(animal.id)}
                            className={cn(
                              "flex flex-col items-center justify-center p-1 rounded-xl transition-all shrink-0 w-12",
                              isSelected 
                                ? "bg-[#00a884]/30 ring-2 ring-[#00a884] scale-105" 
                                : "hover:bg-[#202c33] opacity-75 hover:opacity-100"
                            )}
                            title={animal.name}
                          >
                            <img 
                              src={createAnimalSvgDataUri(animal)} 
                              alt={animal.name} 
                              className="w-7 h-7 rounded-full object-cover"
                            />
                            <span className="text-[9px] text-[#e9edef] mt-0.5 truncate max-w-full font-medium">
                              {animal.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Display Name Input */}
              <div>
                <label className="text-xs text-[#00a884] font-medium block mb-1">Display Name</label>
                <input 
                  type="text" 
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#2a3942] border border-[#3b4a54] outline-none text-[#e9edef] rounded-xl px-3.5 py-2 text-sm focus:border-[#00a884] transition"
                  placeholder="Your name"
                  maxLength={30}
                  required
                />
              </div>

              {/* Short User ID section with Copy */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs text-[#8696a0] font-medium">Your Short ID</label>
                  {copiedUid && (
                    <span className="text-[11px] text-[#00a884] font-medium flex items-center gap-1">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 bg-[#111b21] rounded-xl p-2 border border-[#3b4a54]">
                  <input 
                    type="text" 
                    readOnly 
                    value={user.uid}
                    className="w-full bg-transparent border-none outline-none text-[#00a884] font-bold text-sm font-mono select-all truncate px-1"
                  />
                  <button 
                    type="button" 
                    onClick={handleCopyUid}
                    className="px-3 py-1.5 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-semibold rounded-lg flex items-center gap-1.5 transition shrink-0"
                  >
                    {copiedUid ? <Check className="w-3.5 h-3.5 text-[#00a884]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUid ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading || !name.trim()}
              className="w-full mt-2 bg-[#00a884] hover:bg-[#008f6f] text-white font-bold py-2.5 rounded-xl transition disabled:opacity-50 text-sm shadow-md flex items-center justify-center gap-2"
            >
              {loading ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </form>
        )}

        {/* Tab 2: Auto-Delete Timer & Privacy */}
        {activeTab === 'timer' && (
          <div className="flex-1 overflow-y-auto pr-0.5 custom-scrollbar space-y-3.5">
            {/* Auto-Delete Lifetime Card */}
            <div className="bg-[#111b21] p-3.5 rounded-2xl border border-emerald-500/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className={cn("w-4 h-4", remainingSeconds !== null ? "text-emerald-400 animate-pulse" : "text-[#8696a0]")} />
                  <div>
                    <p className="text-xs font-semibold text-[#e9edef]">Account Auto-Delete</p>
                    <p className="text-[10px] text-[#8696a0]">
                      {remainingSeconds !== null ? 'ID auto-deletes when timer ends' : 'Auto-delete is currently OFF'}
                    </p>
                  </div>
                </div>
                <span className={cn(
                  "text-xs font-mono font-bold px-2.5 py-1 rounded-lg",
                  remainingSeconds !== null 
                    ? "text-emerald-400 bg-emerald-500/15" 
                    : "text-amber-400 bg-amber-500/15"
                )}>
                  {remainingSeconds !== null && remainingSeconds !== undefined
                    ? `${Math.floor(remainingSeconds / 60)}m ${remainingSeconds % 60}s`
                    : 'OFF (Permanent)'}
                </span>
              </div>

              {/* Adjust Timer Buttons */}
              {onUpdateExpiry && (
                <div className="pt-2 border-t border-[#3b4a54]/50">
                  <span className="text-[10px] text-[#8696a0] block mb-1.5 font-medium">Select account lifetime before auto-deletion:</span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 text-center">
                    {[
                      { ms: 5 * 60 * 1000, label: '5m' },
                      { ms: 15 * 60 * 1000, label: '15m' },
                      { ms: 30 * 60 * 1000, label: '30m' },
                      { ms: 60 * 60 * 1000, label: '1h' },
                      { ms: 2 * 60 * 60 * 1000, label: '2h (Default)' },
                      { ms: 6 * 60 * 60 * 1000, label: '6h' },
                      { ms: 12 * 60 * 60 * 1000, label: '12h' },
                      { ms: 24 * 60 * 60 * 1000, label: '24h' },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onUpdateExpiry(opt.ms)}
                        className={cn(
                          "py-1.5 px-1 bg-[#202c33] hover:bg-[#2a3942] text-xs font-medium rounded-lg border transition",
                          user.autoDeleteDuration === opt.ms ? "border-[#00a884] text-[#00a884] font-bold bg-[#00a884]/15" : "border-[#3b4a54] text-[#e9edef]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => onUpdateExpiry(null)}
                      className={cn(
                        "py-1.5 px-1 text-xs font-semibold rounded-lg border transition",
                        user.autoDeleteDuration === null ? "bg-amber-500/25 border-amber-500 text-amber-300 font-bold" : "bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-300"
                      )}
                      title="Keep account permanently until manual deletion"
                    >
                      Turn OFF
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Disappearing Messages (Self-Destructing Messages) Card */}
            <div className="bg-[#111b21] p-3.5 rounded-2xl border border-sky-500/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  <div>
                    <p className="text-xs font-semibold text-[#e9edef]">Disappearing Messages</p>
                    <p className="text-[10px] text-[#8696a0]">
                      {user.expiresAt && !user.isPublic ? 'Private messages stay until your temporary ID expires.' : user.expiresAt ? 'Your sent messages and media expire on this timer.' : 'Your permanent profile keeps your messages and files.'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg text-sky-400 bg-sky-500/15">
                  {!user.expiresAt || !user.isPublic ? 'Off' : user.disappearingDuration !== undefined
                    ? (DISAPPEARING_MESSAGE_OPTIONS.find(o => o.ms === user.disappearingDuration)?.label || 'Custom')
                    : '2 Hours (Default)'}
                </span>
              </div>

              {Boolean(user.expiresAt && user.isPublic) && onUpdateDisappearingDuration && (
                <div className="pt-2 border-t border-[#3b4a54]/50">
                  <span className="text-[10px] text-[#8696a0] block mb-1.5 font-medium">Global default timer for all chats:</span>
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    {DISAPPEARING_MESSAGE_OPTIONS.map((opt) => {
                      const isActive = (user.disappearingDuration ?? DEFAULT_DISAPPEARING_MS) === opt.ms;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateDisappearingDuration(opt.ms)}
                          className={cn(
                            "py-1.5 px-1 text-xs font-medium rounded-lg border transition truncate",
                            isActive 
                              ? "bg-sky-500/20 border-sky-400 text-sky-300 font-bold" 
                              : "bg-[#202c33] hover:bg-[#2a3942] border-[#3b4a54] text-[#e9edef]"
                          )}
                          title={opt.label}
                        >
                          {opt.label.replace(' (Instant Burner)', '').replace(' (Ephemeral)', '').replace(' (Default)', '').replace(' (Keep until account wipe)', '')}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[9px] text-[#8696a0] mt-1.5">
                    Note: You can also customize the timer per-chat directly from the chat header menu.
                  </p>
                </div>
              )}
            </div>

            {/* Blocked Contacts Section */}
            <div className="bg-[#111b21] p-3 rounded-2xl border border-[#3b4a54]">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-[#00a884] font-medium flex items-center gap-1.5">
                  <Ban className="w-3.5 h-3.5 text-red-400" />
                  <span>Blocked Contacts ({user.blockedUsers?.length || 0})</span>
                </label>
              </div>
              {user.blockedUsers && user.blockedUsers.length > 0 ? (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 custom-scrollbar">
                  {user.blockedUsers.map((blockedUid) => (
                    <div key={blockedUid} className="flex items-center justify-between p-1.5 rounded-lg bg-[#202c33] text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <img src={getAvatarUrl(blockedUid, usersCache?.[blockedUid]?.photoURL)} className="w-6 h-6 rounded-full object-cover shrink-0" alt="" />
                        <span className="text-[#e9edef] truncate font-medium">{usersCache?.[blockedUid]?.displayName || `User (${blockedUid})`}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleBlock?.(blockedUid)}
                        className="px-2 py-0.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-medium rounded text-[10px] transition shrink-0"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#8696a0]">No blocked contacts.</p>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Share & QR */}
        {activeTab === 'share' && (
          <div className="flex-1 flex flex-col items-center justify-between overflow-y-auto pr-0.5 custom-scrollbar space-y-3 py-1">
            <div className="bg-[#111b21] p-3.5 rounded-2xl flex flex-col items-center border border-[#3b4a54] w-full">
              <p className="text-[#00a884] text-xs font-bold mb-2 uppercase tracking-wider">Your Personal QR Code</p>
              <div className="bg-white p-2.5 rounded-2xl shadow-md">
                <QRCodeSVG value={profileUrl || user.uid} size={120} />
              </div>
              <p className="text-[#8696a0] text-[10px] mt-2 text-center">Scan to request a direct chat with you</p>
            </div>

            {/* Profile URL section */}
            <div className="w-full">
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-[#8696a0] font-medium">Direct Profile Link</label>
                {copiedLink && (
                  <span className="text-[11px] text-[#00a884] font-medium flex items-center gap-1">
                    <Check className="w-3 h-3" /> Copied!
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 bg-[#111b21] rounded-xl p-2 border border-[#3b4a54]">
                <input 
                  type="text" 
                  readOnly 
                  value={profileUrl}
                  className="w-full bg-transparent border-none outline-none text-[#e9edef] text-xs font-mono select-all truncate px-1"
                />
                <button 
                  type="button" 
                  onClick={handleCopyProfileUrl}
                  className="px-3 py-1.5 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition shrink-0"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Account & Data Privacy */}
        {activeTab === 'data' && (
          <div className="flex-1 overflow-y-auto pr-0.5 custom-scrollbar space-y-3 py-1">
            <div className="space-y-2 rounded-2xl bg-[#111b21] p-3 text-sm text-[#e9edef]">
              <label className="flex items-center justify-between gap-3">
                <span>{user.isPublic ? 'Public' : 'Private'}
                  <span className="block text-xs text-[#aebac1]">{user.isPublic
                    ? 'Anyone can message you. Switching to private keeps your ID and sent messages.'
                    : 'New chats need approval. Switching to public also accepts pending requests.'}</span>
                </span>
                <button type="button" role="switch" aria-label="Public profile" aria-checked={!!user.isPublic}
                  onClick={onTogglePublic} className={cn('shrink-0 w-12 rounded-full p-1', user.isPublic ? 'bg-emerald-500' : 'bg-slate-500')}>
                  <span className={cn('block h-5 w-5 rounded-full bg-white transition-transform', user.isPublic && 'translate-x-5')} />
                </button>
              </label>
              <button type="button" onClick={onToggleNotifications} className="block rounded-lg bg-[#202c33] px-3 py-1.5">
                {notificationsEnabled ? 'Turn off message notifications' : 'Enable message notifications'}
              </button>
              {notificationsEnabled && <button type="button" className="text-emerald-300" onClick={async () => {
                const sent = await showBrowserNotification({ title: 'Chat120', body: 'Test notification received.', tag: 'chat120-test' });
                setAlertResult(sent ? 'Chrome accepted the test. If it is hidden, check system notifications and Do Not Disturb.' : 'Allow notifications in Chrome site settings, then try again.');
              }}>Test notification</button>}
              {alertResult && notificationsEnabled && <p role="status" className="text-xs">{alertResult}</p>}
              {typeof Notification !== 'undefined' && Notification.permission === 'denied' && <p className="text-xs text-amber-300">Chrome blocked alerts. In site settings, allow notifications and reload.</p>}
              {notificationsEnabled && (
                <p className="text-xs text-[#8696a0]">
                  {hasBackgroundNotifications(user.uid)
                    ? 'This browser is registered for alerts when Chat120 is closed.'
                    : 'Keep Chat120 open in a Chrome tab for alerts. Set Chrome to open Chat120 on startup to see missed messages.'}
                </p>
              )}
              {onInstall && <button type="button" onClick={onInstall} className="block rounded-lg bg-[#202c33] px-3 py-1.5">Install Chat120</button>}
            </div>
            {/* Chat privacy card */}
            <div className="bg-[#111b21] p-3 rounded-2xl border border-emerald-500/30 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Chat privacy</span>
                </div>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-semibold px-2 py-0.5 rounded-full border border-emerald-500/30">
                  Active
                </span>
              </div>
              <p className="text-[11px] text-[#8696a0] leading-relaxed">
                Firebase checks chat membership before allowing access to messages and files. Voice calls use encrypted WebRTC connections.
              </p>
            </div>

            {/* Clear Chat Data */}
            <div className="bg-[#111b21] p-3 rounded-2xl border border-[#3b4a54] space-y-2">
              <div className="flex items-center gap-2 text-[#e9edef] text-xs font-semibold">
                <RotateCcw className="w-4 h-4 text-amber-400" />
                <span>Clear Chat History &amp; Cache</span>
              </div>
              <p className="text-[11px] text-[#8696a0]">
                Removes your local message cache and chat history. Your user ID and profile will remain active.
              </p>

              {!confirmClearData ? (
                <button 
                  type="button"
                  onClick={() => setConfirmClearData(true)}
                  className="w-full py-2 px-3 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-medium rounded-xl border border-[#3b4a54] transition flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  <span>Clear All Chat Data</span>
                </button>
              ) : (
                <div className="bg-amber-500/10 border border-amber-500/30 p-2.5 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Confirm clear all data?</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isActionLoading}
                      onClick={handleExecuteClearData}
                      className="flex-1 py-1.5 bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs rounded-lg transition"
                    >
                      {isActionLoading ? 'Clearing...' : 'Yes, Clear Data'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearData(false)}
                      className="flex-1 py-1.5 bg-[#202c33] text-[#8696a0] hover:text-[#e9edef] text-xs font-medium rounded-lg transition"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Delete Account */}
            <div className="bg-[#111b21] p-3 rounded-2xl border border-red-500/30 space-y-2">
              <div className="flex items-center gap-2 text-red-400 text-xs font-semibold">
                <Trash2 className="w-4 h-4 text-red-400" />
                <span>Delete Account</span>
              </div>
              <p className="text-[11px] text-[#8696a0]">
                Removes your Chat120 profile <strong className="text-white font-mono">{user.uid}</strong> and signs you out completely.
              </p>

              {!confirmDeleteAccount ? (
                <button 
                  type="button"
                  onClick={() => setConfirmDeleteAccount(true)}
                  className="w-full py-2.5 px-3 bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold rounded-xl border border-red-500/30 transition flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Account Now</span>
                </button>
              ) : (
                <div className="bg-red-500/15 border border-red-500/40 p-3 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-red-400 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                    <span>Permanent wipe confirmation</span>
                  </div>
                  <p className="text-[11px] text-red-300/80 leading-relaxed">
                    Keep this window open while your profile, sent messages and files are removed. Other people’s messages and call records may remain.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isActionLoading}
                      onClick={handleExecuteDeleteAccount}
                      className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg transition shadow"
                    >
                      {isActionLoading ? 'Deleting...' : 'Yes, Delete Permanently'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(false)}
                      className="flex-1 py-2 bg-[#202c33] text-[#8696a0] hover:text-[#e9edef] text-xs font-medium rounded-lg transition"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

const ContactProfileModal: React.FC<{ 
  contact?: { uid: string; displayName: string; photoURL?: string }; 
  user?: { uid: string; displayName: string; photoURL?: string }; 
  currentUserId?: string;
  isBlocked: boolean; 
  onToggleBlock: (uid: string) => void; 
  onClose: () => void; 
  onStartCall?: () => void;
  showNotification?: (msg: string) => void; 
}> = ({ contact, user, isBlocked, onToggleBlock, onClose, onStartCall, showNotification }) => {
  const target = contact || user || { uid: '', displayName: 'Unknown' };
  const [copiedUid, setCopiedUid] = useState(false);
  const profileUrl = typeof window !== 'undefined' ? `${window.location.origin}/?user=${target.uid}` : '';

  const handleCopyUid = () => {
    navigator.clipboard.writeText(target.uid).then(() => {
      setCopiedUid(true);
      showNotification?.('User ID copied to clipboard!');
      setTimeout(() => setCopiedUid(false), 2000);
    }).catch(() => {});
  };

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }} 
        animate={{ scale: 1, opacity: 1 }} 
        className="bg-[#202c33] p-6 rounded-2xl w-full max-w-sm border border-[#3b4a54] max-h-[92vh] overflow-y-auto space-y-4"
      >
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold text-[#e9edef]">Contact Info</h2>
          <button onClick={onClose} className="text-[#8696a0] hover:text-[#e9edef]"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3">
            <img 
              src={getAvatarUrl(target.uid, target.photoURL)} 
              className={cn("w-24 h-24 rounded-full object-cover shadow-lg border-2", isBlocked ? "border-red-500/80" : "border-[#00a884]")} 
              alt={target.displayName} 
              onError={(e) => { (e.currentTarget as HTMLImageElement).src = getAvatarUrl(target.uid); }}
            />
            {isBlocked && (
              <span className="absolute bottom-0 right-0 p-1 bg-red-500 text-white rounded-full shadow">
                <Ban className="w-4 h-4" />
              </span>
            )}
          </div>
          <h3 className="text-lg font-bold text-[#e9edef] flex items-center gap-1.5">
            {target.displayName}
          </h3>
          {isBlocked ? (
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-400 font-semibold mt-1">
              Blocked Contact
            </span>
          ) : (
            <span className="text-xs text-[#8696a0] mt-0.5">Chat 120 Contact</span>
          )}
        </div>

        {/* Quick Voice Call button from profile */}
        {!isBlocked && onStartCall && (
          <button
            type="button"
            onClick={onStartCall}
            className="w-full py-2.5 px-4 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition shadow-md"
          >
            <Phone className="w-4 h-4" />
            <span>Voice Call {target.displayName}</span>
          </button>
        )}

        {/* User ID */}
        <div className="bg-[#111b21] p-3 rounded-xl border border-[#3b4a54] space-y-1">
          <div className="flex justify-between items-center text-xs">
            <span className="text-[#8696a0]">User ID</span>
            <button 
              onClick={handleCopyUid}
              className="text-[#00a884] hover:underline flex items-center gap-1 font-medium"
            >
              {copiedUid ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUid ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="text-xs font-mono text-[#e9edef] select-all truncate">{target.uid}</p>
        </div>

        {/* QR Code */}
        <div className="bg-[#111b21] p-3.5 rounded-xl flex flex-col items-center border border-[#3b4a54]">
          <div className="bg-white p-2 rounded-lg shadow-sm mb-2">
            <QRCodeSVG value={profileUrl || target.uid} size={110} />
          </div>
          <p className="text-[11px] text-[#8696a0]">Direct conversation QR</p>
        </div>

        {/* Block / Unblock Action Button */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => onToggleBlock(target.uid)}
            className={cn(
              "w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition shadow-md",
              isBlocked 
                ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40" 
                : "bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40"
            )}
          >
            {isBlocked ? (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Unblock Contact</span>
              </>
            ) : (
              <>
                <Ban className="w-4 h-4" />
                <span>Block Contact</span>
              </>
            )}
          </button>
          <p className="text-[11px] text-[#8696a0] text-center mt-1.5">
            {isBlocked 
              ? 'Unblocking will allow you and this user to message and voice call each other.' 
              : 'Blocked contacts cannot call you or send you messages.'}
          </p>
        </div>
      </motion.div>
    </div>
  );
};

const VoiceNoteRecorder: React.FC<{
  onSend: (audioBlob: Blob, duration: number) => void;
  onCancel: () => void;
  showNotification?: (msg: string) => void;
}> = ({ onSend, onCancel, showNotification }) => {
  const [seconds, setSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    let isMounted = true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showNotification?.('Microphone recording is not supported in this browser.');
      onCancel();
      return;
    }

    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      if (!isMounted) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      streamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.start(200);
      timerRef.current = setInterval(() => {
        setSeconds(prev => prev + 1);
      }, 1000);
    }).catch((err) => {
      console.warn('Microphone permission denied', err);
      showNotification?.('Microphone access denied. Please allow microphone permissions.');
      onCancel();
    });

    return () => {
      isMounted = false;
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try { mediaRecorderRef.current.stop(); } catch (e) {}
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  const handleStopAndSend = () => {
    if (!mediaRecorderRef.current) return;
    const dur = seconds;
    mediaRecorderRef.current.onstop = () => {
      const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
      onSend(audioBlob, dur);
    };
    try { mediaRecorderRef.current.stop(); } catch (e) {}
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
    }
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const handleCancelRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch (e) {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
    }
    if (timerRef.current) clearInterval(timerRef.current);
    onCancel();
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      className="flex-1 flex items-center justify-between bg-[#1f2c34] rounded-2xl px-4 py-2 text-[#e9edef] border border-red-500/30 shadow-lg shadow-red-500/5"
    >
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center">
          <div className="w-3.5 h-3.5 rounded-full bg-red-500 animate-ping absolute opacity-70"></div>
          <div className="w-3 h-3 rounded-full bg-red-500 relative z-10 shadow-sm shadow-red-500"></div>
        </div>
        <span className="text-red-400 font-mono font-bold text-sm tracking-wide">{formatTime(seconds)}</span>
        
        {/* Animated Sound Wave Visualizer while recording */}
        <div className="flex items-center gap-1 h-5 px-1">
          {[14, 26, 16, 28, 12, 22, 10, 25, 18, 15, 24, 12].map((h, idx) => (
            <motion.div
              key={idx}
              animate={{ height: [6, h, 8, Math.max(8, h * 0.75), 6] }}
              transition={{ repeat: Infinity, duration: 0.65, delay: idx * 0.07, ease: "easeInOut" }}
              className="w-1 bg-red-400/85 rounded-full"
            />
          ))}
        </div>
        <span className="text-xs text-[#8696a0] hidden md:inline font-medium">Recording voice note...</span>
      </div>

      <div className="flex items-center gap-2">
        <motion.button
          whileHover={{ scale: 1.12 }}
          whileTap={{ scale: 0.9 }}
          type="button"
          onClick={handleCancelRecording}
          className="p-2 text-[#8696a0] hover:text-red-400 hover:bg-red-500/10 rounded-full transition"
          title="Discard recording"
        >
          <Trash2 className="w-5 h-5" />
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          type="button"
          onClick={handleStopAndSend}
          className="p-2.5 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-full transition shadow-md shadow-[#00a884]/25 flex items-center justify-center"
          title="Send voice note"
        >
          <Send className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.div>
  );
};

const QRScannerModal = ({ onClose, onScan, showNotification }: { onClose: () => void, onScan: (uid: string) => void, showNotification?: (msg: string) => void }) => {
  const [loadingScanner, setLoadingScanner] = useState(true);
  const [cameraError, setCameraError] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cleanAndScan = (rawText: string) => {
    let clean = rawText.trim();
    if (clean.includes('?user=')) {
      const match = clean.match(/[?&]user=([^&]+)/);
      if (match && match[1]) clean = decodeURIComponent(match[1]);
    } else if (clean.includes('?chatWith=')) {
      const match = clean.match(/[?&]chatWith=([^&]+)/);
      if (match && match[1]) clean = decodeURIComponent(match[1]);
    } else if (/[?#&]join=/.test(clean)) {
      const match = clean.match(/[?#&]join=([^&]+)/);
      if (match && match[1]) clean = decodeURIComponent(match[1]);
    } else if (clean.includes('/u/')) {
      const parts = clean.split('/u/');
      if (parts[1]) clean = parts[1].split(/[?#/]/)[0];
    }
    // Strip quotes and trailing slashes if accidentally pasted
    clean = clean.replace(/['"]/g, '').replace(/\/+$/, '').trim();
    onScan(clean);
  };

  useEffect(() => {
    let html5QrCode: any = null;
    let isMounted = true;

    // Load html5-qrcode
    import('html5-qrcode')
      .then(({ Html5Qrcode }) => {
        if (!isMounted) return;
        const readerElement = document.getElementById('qr-reader');
        if (!readerElement) {
          if (isMounted) {
            setLoadingScanner(false);
            setCameraError(true);
          }
          return;
        }

        const scanner = new Html5Qrcode('qr-reader');
        html5QrCode = scanner;

        scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText: string) => {
            scanner.stop().then(() => {
              cleanAndScan(decodedText);
            }).catch(() => {
              cleanAndScan(decodedText);
            });
          },
          () => {} // Frame scanning errors are benign
        )
        .then(() => {
          if (isMounted) setLoadingScanner(false);
        })
        .catch((err: any) => {
          console.warn('Camera scanner initialization failed:', err);
          if (isMounted) {
            setLoadingScanner(false);
            setCameraError(true);
          }
        });
      })
      .catch((err) => {
        console.error('Failed to load Html5Qrcode', err);
        if (isMounted) {
          setLoadingScanner(false);
          setCameraError(true);
        }
      });

    return () => {
      isMounted = false;
      if (html5QrCode) {
        try {
          html5QrCode.stop().then(() => html5QrCode.clear()).catch(() => {});
        } catch (e) {
          console.warn('Error clearing scanner', e);
        }
      }
    };
  }, []);

  const handleFileUploadScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      // Create hidden element if needed
      let cacheEl = document.getElementById('qr-file-cache');
      if (!cacheEl) {
        cacheEl = document.createElement('div');
        cacheEl.id = 'qr-file-cache';
        cacheEl.style.display = 'none';
        document.body.appendChild(cacheEl);
      }
      const fileScanner = new Html5Qrcode('qr-file-cache');
      const decodedText = await fileScanner.scanFile(file, true);
      fileScanner.clear();
      showNotification('QR code recognized from image!');
      cleanAndScan(decodedText);
    } catch (err) {
      console.warn('File scan failed', err);
      showNotification('No QR code found in selected image. Please try another image or enter ID.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    cleanAndScan(manualCode);
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-[#202c33] p-6 rounded-2xl w-full max-w-md border border-[#3b4a54] max-h-[92vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <Scan className="w-5 h-5 text-[#00a884]" />
            <h2 className="text-xl font-bold text-[#e9edef]">Scan QR Code</h2>
          </div>
          <button onClick={onClose} className="text-[#8696a0] hover:text-[#e9edef]"><X className="w-5 h-5" /></button>
        </div>

        {/* Camera container */}
        <div className="overflow-hidden rounded-xl bg-black min-h-[240px] flex items-center justify-center relative border border-[#3b4a54]">
          <div id="qr-reader" className="w-full h-full min-h-[240px]" />
          
          {loadingScanner && !cameraError && (
            <div className="absolute inset-0 bg-[#111b21] flex flex-col items-center justify-center gap-2 text-[#8696a0] p-6">
              <div className="w-8 h-8 border-2 border-[#00a884] border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm font-medium">Starting camera...</p>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 bg-[#111b21] flex flex-col items-center justify-center p-6 text-center">
              <Camera className="w-10 h-10 text-[#8696a0] mb-2" />
              <p className="text-sm font-semibold text-[#e9edef] mb-1">Camera is restricted or unavailable</p>
              <p className="text-xs text-[#8696a0] mb-4">You can still upload a QR code image or enter the User ID manually below.</p>
              <button 
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-2 transition"
              >
                <ImageIcon className="w-4 h-4" /> Upload QR Code Image
              </button>
            </div>
          )}
        </div>

        {/* Alternate actions */}
        <div className="mt-4 space-y-3">
          <input 
            ref={fileInputRef}
            type="file" 
            accept="image/*" 
            className="hidden" 
            onChange={handleFileUploadScan} 
          />

          {!cameraError && (
            <button 
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2 px-3 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-medium rounded-lg flex items-center justify-center gap-2 border border-[#3b4a54] transition"
            >
              <ImageIcon className="w-4 h-4 text-[#00a884]" /> Choose QR Image from Gallery
            </button>
          )}

          {/* Manual Entry */}
          <form onSubmit={handleManualSubmit} className="pt-2 border-t border-[#3b4a54]">
            <label className="text-xs text-[#8696a0] block mb-1.5 font-medium">Or enter User ID, Profile link, or Group code manually:</label>
            <div className="flex gap-2">
              <input 
                type="text" 
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="User ID (e.g. 9VzYk...) or profile link..."
                className="flex-1 bg-[#111b21] border border-[#3b4a54] outline-none text-xs text-[#e9edef] rounded-lg px-3 py-2 font-mono focus:border-[#00a884]"
              />
              <button 
                type="submit"
                disabled={!manualCode.trim()}
                className="bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-bold px-4 py-2 rounded-lg transition disabled:opacity-50 shrink-0"
              >
                Connect
              </button>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
};

const GroupInfoModal = ({ 
  chat, 
  user, 
  onClose, 
  onLeave, 
  onCopyInvite,
  showNotification,
  onAddMember,
  activeUsers = []
}: { 
  chat: Chat, 
  user: UserProfile, 
  onClose: () => void, 
  onLeave: () => void,
  onCopyInvite: () => void,
  showNotification: (msg: string) => void,
  onAddMember?: (member: UserProfile) => void,
  activeUsers?: UserProfile[]
}) => {
  const [participants, setParticipants] = useState<{ uid: string, displayName: string, photoURL?: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddMember, setShowAddMember] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  useEffect(() => {
    let isMounted = true;
    const fetchParticipants = async () => {
      try {
        const userPromises = chat.participants.map(async (uid) => {
          const userDoc = await getDoc(doc(db, 'users', uid));
          if (userDoc.exists()) {
            const data = userDoc.data();
            return { uid, displayName: data.displayName || 'User', photoURL: data.photoURL };
          }
          return { uid, displayName: uid === user.uid ? (user.displayName || 'You') : `User (${uid.slice(0, 5)})` };
        });
        const users = await Promise.all(userPromises);
        if (isMounted) {
          setParticipants(users);
          setLoading(false);
        }
      } catch (err) {
        console.warn('Failed to load participants', err);
        if (isMounted) setLoading(false);
      }
    };
    fetchParticipants();
    return () => { isMounted = false; };
  }, [chat.participants]);

  const candidatesToAdd = activeUsers.filter(u => 
    !chat.participants.includes(u.uid) && 
    (!memberSearch.trim() || (u.displayName || '').toLowerCase().includes(memberSearch.toLowerCase().trim()))
  );

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-[#202c33] p-6 rounded-2xl w-full max-w-md border border-[#3b4a54] max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-[#e9edef]">{chat.type === 'group' ? 'Group Info' : 'Chat Info'}</h2>
          <button onClick={onClose} className="text-[#8696a0] hover:text-[#e9edef]"><X className="w-5 h-5" /></button>
        </div>

        <div className="overflow-y-auto flex-1 pr-1 space-y-5">
          <div className="flex flex-col items-center text-center">
            <img src={getAvatarUrl(chat.id)} className="w-20 h-20 rounded-full object-cover border-2 border-[#00a884] mb-3 shadow-lg" alt={chat.name} />
            <h3 className="text-lg font-bold text-[#e9edef]">{chat.name}</h3>
            <p className="text-xs text-[#8696a0]">{chat.type === 'group' ? `Group • ${chat.participants.length} participants` : 'Direct Conversation'}</p>
          </div>

          {chat.type === 'group' && chat.groupCode && (
            <div className="bg-[#111b21] p-4 rounded-xl border border-[#3b4a54] space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs text-[#00a884] font-semibold uppercase tracking-wider">Group Code</span>
                <button 
                  onClick={onCopyInvite}
                  className="text-xs text-[#00a884] hover:underline flex items-center gap-1 font-medium"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Code
                </button>
              </div>
              <p className="text-xl font-mono font-bold text-[#e9edef] tracking-widest">{chat.groupCode}</p>
              <p className="text-[11px] text-[#8696a0]">Share this code or invite link so others can join this group.</p>
            </div>
          )}

          {chat.type === 'group' && (
            <div>
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-xs font-semibold text-[#8696a0] uppercase tracking-wider">
                  Participants ({chat.participants.length})
                </h4>
                {onAddMember && (
                  <button
                    type="button"
                    onClick={() => setShowAddMember(!showAddMember)}
                    className="text-xs text-[#00a884] hover:underline font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddMember ? 'Cancel' : 'Add by Name'}</span>
                  </button>
                )}
              </div>

              {/* Add member inline drawer */}
              {showAddMember && (
                <div className="mb-3 p-3 bg-[#111b21] rounded-xl border border-[#3b4a54] space-y-2">
                  <p className="text-xs font-semibold text-[#e9edef]">Search active users to add:</p>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8696a0] absolute left-2.5 top-2.5" />
                    <input 
                      type="text" 
                      placeholder="Type name..." 
                      value={memberSearch} 
                      onChange={e => setMemberSearch(e.target.value)} 
                      className="w-full bg-[#202c33] border border-[#3b4a54] text-xs text-[#e9edef] rounded-lg pl-7 pr-2.5 py-1.5 outline-none focus:border-[#00a884]" 
                    />
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                    {candidatesToAdd.length === 0 ? (
                      <p className="text-[11px] text-[#8696a0] text-center py-2">No users to add</p>
                    ) : (
                      candidatesToAdd.map(cand => (
                        <div key={cand.uid} className="flex items-center justify-between p-1.5 rounded-lg bg-[#202c33] hover:bg-[#2a3942] text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <img 
                              src={getAvatarUrl(cand.uid, cand.photoURL)} 
                              className="w-5 h-5 rounded-full object-cover" 
                              alt={cand.displayName} 
                              onError={(e) => { (e.currentTarget as HTMLImageElement).src = getAvatarUrl(cand.uid); }} 
                            />
                            <span className="text-[#e9edef] truncate font-medium">{cand.displayName}</span>
                          </div>
                          <button 
                            type="button" 
                            onClick={() => {
                              onAddMember?.(cand);
                              setShowAddMember(false);
                            }} 
                            className="px-2 py-0.5 bg-[#00a884] hover:bg-[#008f6f] text-white rounded text-[10px] font-semibold transition"
                          >
                            Add
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {participants.map((p) => (
                  <div key={p.uid} className="flex items-center justify-between p-2 rounded-lg bg-[#111b21] border border-[#2a3942]">
                    <div className="flex items-center gap-2.5">
                      <img src={getAvatarUrl(p.uid, p.photoURL)} className="w-8 h-8 rounded-full object-cover" alt="" />
                      <div>
                        <p className="text-sm font-medium text-[#e9edef]">{p.displayName} {p.uid === user.uid && '(You)'}</p>
                        <p className="text-[10px] text-[#8696a0] font-mono">{p.uid.slice(0, 8)}...</p>
                      </div>
                    </div>
                    {p.uid === chat.createdBy && (
                      <span className="text-[10px] bg-[#00a884]/20 text-[#00a884] px-2 py-0.5 rounded-full font-medium">Admin</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {chat.type === 'group' && (
            <button 
              onClick={onLeave}
              className="w-full py-2.5 px-4 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" /> Exit Group
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [restoreError, setRestoreError] = useState('');
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [alertsDismissed, setAlertsDismissed] = useState(false);
  const notificationChatId = useRef(new URLSearchParams(window.location.search).get('chat'));
  const [chatsLoading, setChatsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupCode, setGroupCode] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [showQR, setShowQR] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeUploads, setActiveUploads] = useState<MediaUploadItem[]>([]);
  const uploadTasksRef = useRef<Record<string, { cancel: () => void; done: Promise<void> }>>({});
  const purgeInProgressRef = useRef(false);
  const isUploading = useMemo(() => activeUploads.some(u => u.status === 'uploading'), [activeUploads]);
  const [toast, setToast] = useState<string | null>(null);
  const [chatFilter, setChatFilter] = useState<'all' | 'direct' | 'group' | 'requests'>('all');
  const [showEmojiTray, setShowEmojiTray] = useState(false);

  // Developer Code Sharing & Fullscreen Viewer state (supports 10,000+ lines of code)
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [fullscreenCodeData, setFullscreenCodeData] = useState<CodeData | null>(null);
  const [codeModalInitialCode, setCodeModalInitialCode] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [detectedLargeCode, setDetectedLargeCode] = useState<string | null>(null);

  // Office Document Viewers (Excel, PowerPoint, Word, PDF, Text)
  const [officeSpreadsheetData, setOfficeSpreadsheetData] = useState<{
    fileName: string;
    sheets: SpreadsheetSheetPreview[];
    downloadUrl?: string;
    sourceFile?: File;
  } | null>(null);
  const [loadingUploadPreviewId, setLoadingUploadPreviewId] = useState<string | null>(null);
  const uploadPreviewRequest = useRef<string | null>(null);
  const [officeTextData, setOfficeTextData] = useState<{ fileName: string; textContent: string; downloadUrl?: string } | null>(null);
  const [officeDocDetails, setOfficeDocDetails] = useState<{
    fileName: string;
    fileSize?: number;
    downloadUrl?: string;
    onPreviewSpreadsheet?: () => void;
  } | null>(null);

  // WhatsApp-style message deletion & selection mode states
  const [deleteConfirmMessage, setDeleteConfirmMessage] = useState<Message | null>(null);
  const [showClearChatModal, setShowClearChatModal] = useState(false);
  const [showDisappearingModal, setShowDisappearingModal] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [showBatchDeleteModal, setShowBatchDeleteModal] = useState(false);

  // User Profile Viewing & Blocking state
  const [contactProfileModalUser, setContactProfileModalUser] = useState<{ uid: string; displayName: string; photoURL?: string } | null>(null);

  // Voice Note Recording state
  const [isRecordingVoiceNote, setIsRecordingVoiceNote] = useState(false);

  // Direct chat user caching for accurate friend's name and avatar display
  const [usersCache, setUsersCache] = useState<Record<string, { displayName: string; photoURL?: string }>>({});

  // Universal 2-hour temporary ID session timer
  const [sessionRemainingSeconds, setSessionRemainingSeconds] = useState<number | null>(null);

  // Active Users and User Search by Name state
  const [searchedUsers, setSearchedUsers] = useState<UserProfile[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [showFindPeopleModal, setShowFindPeopleModal] = useState(false);
  const [activeUsersList, setActiveUsersList] = useState<UserProfile[]>([]);

  // Group creation member selection state
  const [selectedGroupMemberUids, setSelectedGroupMemberUids] = useState<string[]>([]);
  const [groupMemberSearch, setGroupMemberSearch] = useState('');

  // Bidirectional Block state
  const [isBlockedByOther, setIsBlockedByOther] = useState(false);

  // In-app Delete Account confirmation modal state (no window.confirm)
  const [showDeleteAccountConfirm, setShowDeleteAccountConfirm] = useState(false);

  const showNotification = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const warnIfChatNeedsApproval = (chat: Chat) => {
    if (chat.archived) {
      showNotification('This chat is archived. You can still open your saved messages.');
      return true;
    }
    if (!needsChatApproval(chat)) return false;
    showNotification(chat.requestReceiverId === user?.uid
      ? 'Accept the request before sending anything.'
      : 'Wait for the recipient to accept the request.');
    return true;
  };

  useEffect(() => {
    const rememberPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    const installed = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', rememberPrompt);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', rememberPrompt);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  const installApp = isStandaloneApp() ? undefined : () => {
    if (!installPrompt) {
      window.alert('Open the Chrome menu and choose Install Chat120 or Add to Home screen. On iPhone, use Share → Add to Home Screen.');
      return;
    }
    void installPrompt.prompt().catch(error => console.warn('Install prompt unavailable:', error));
    setInstallPrompt(null);
  };

  useEffect(() => {
    setNotificationsEnabled(false);
    setAlertsDismissed(false);
    if (!user?.uid) return;
    let mounted = true;
    void setMessageNotifications(user.uid, true, false).then(enabled => {
      if (mounted) setNotificationsEnabled(enabled);
    }).catch(() => {});
    return () => { mounted = false; };
  }, [user?.uid]);

  useEffect(() => {
    const openFromNotification = (id: string) => {
      notificationChatId.current = id;
      const chat = chats.find(entry => entry.id === id && entry.participants.includes(user?.uid ?? ''));
      if (chat) {
        setActiveChat(chat);
        notificationChatId.current = null;
      }
    };
    if (notificationChatId.current) openFromNotification(notificationChatId.current);
    const listener = (event: MessageEvent) => {
      if (event.data?.type === 'chat120-open' && typeof event.data.chatId === 'string') openFromNotification(event.data.chatId);
    };
    navigator.serviceWorker?.addEventListener('message', listener);
    const openDirect = (event: Event) => openFromNotification((event as CustomEvent).detail.chatId);
    window.addEventListener('chat120-open-chat', openDirect);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', listener);
      window.removeEventListener('chat120-open-chat', openDirect);
    };
  }, [chats, user?.uid]);

  const toggleMessageNotifications = async () => {
    if (!user) return;
    try {
      const enabled = await setMessageNotifications(user.uid, !notificationsEnabled);
      setNotificationsEnabled(enabled);
      setAlertsDismissed(!enabled);
      showNotification(enabled ? (hasBackgroundNotifications(user.uid) ? 'Message notifications are on.' : 'Notifications are on while Chat120 is open.')
        : notificationsEnabled ? 'Message notifications are off.' : 'Allow notifications in Chrome to turn them on.');
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Could not change message notifications.');
    }
  };

  const togglePublicProfile = async () => {
    if (!user) return;
    const isPublic = !user.isPublic;
    try {
      const changes = isPublic ? { isPublic } : {
        isPublic, expiresAt: null, isTemporary: false, autoDeleteDuration: null, disappearingDuration: null,
      };
      await updateDoc(doc(db, 'users', user.uid), changes);
      const updated = { ...user, ...changes };
      setUser(updated);
      cacheSessionProfile(updated);
      showNotification(isPublic ? 'Your profile accepts direct messages.' : 'New chats require your approval.');
    } catch {
      showNotification('Could not update your profile privacy.');
    }
  };
  
  // Voice Call state (Voice-only with real WebRTC audio playback)
  const [incomingCall, setIncomingCall] = useState<any>(null);
  const [activeCall, setActiveCall] = useState<any>(null);
  const [activeGroupCall, setActiveGroupCall] = useState<any>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [activeCallSeconds, setActiveCallSeconds] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const peerRef = useRef<any>(null);
  const callStatusUnsubRef = useRef<(() => void) | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const isInitialChatLoadRef = useRef(true);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (!navigator.onLine) {
      setIsOffline(true);
    }

    let mounted = true;
    const restoreSession = async () => {
      try {
        await auth.authStateReady();
        const authUser = auth.currentUser;
        if (!authUser) return;
        const sessionRef = doc(db, 'accountSessions', authUser.uid);
        const session = await getDocFromServer(sessionRef);
        let remote: UserProfile | undefined;
        if (session.exists()) {
          const uid = session.get('uid');
          if (typeof uid !== 'string' || !uid || uid.includes('/')) return;
          const profile = await getDocFromServer(doc(db, 'users', uid));
          remote = profile.data() as UserProfile | undefined;
          if (remote?.uid !== uid) return;
        } else {
          // Migrate a pre-session profile even if the local ID cache was cleared.
          const owned = await getDocsFromServer(query(collection(db, 'users'), where('authUid', '==', authUser.uid)));
          const cachedId = readCachedSessionId(authUser.uid);
          const active = owned.docs.filter(entry => entry.id === entry.get('uid'))
            .map(entry => entry.data() as UserProfile)
            .filter(profile => !profile.expiresAt || profile.expiresAt > Date.now())
            .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
          remote = active.find(profile => profile.uid === cachedId) ?? active[0];
        }
        if (!remote || remote.authUid !== authUser.uid || (remote.expiresAt && remote.expiresAt <= Date.now())) {
          if (mounted) forgetCachedProfile(authUser.uid);
          return;
        }
        if (!session.exists()) await setDoc(sessionRef, { uid: remote.uid });
        const restored = { ...remote, photoURL: getAvatarUrl(remote.uid, remote.photoURL) };
        cacheSessionProfile(restored);
        if (mounted) setUser(restored);
      } catch (error) {
        if (mounted) setRestoreError(sessionErrorMessage(error));
      } finally {
        if (mounted) setAuthLoading(false);
      }
    };
    void restoreSession();

    // Check for join code in URL
    const urlParams = new URLSearchParams(window.location.search);
    const joinCode = new URLSearchParams(window.location.hash.slice(1)).get('join') || urlParams.get('join');
    if (joinCode) {
      setGroupCode(joinCode);
      setShowGroupModal(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setChats([]);
      setChatsLoading(false);
      return;
    }

    setChatsLoading(true);

    // Query participants without combining orderBy to prevent missing composite index errors
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const chatList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Chat));
      // In-memory sort by lastMessageAt descending
      chatList.sort((a, b) => {
        const timeA = a.lastMessageAt?.toMillis ? a.lastMessageAt.toMillis() : (a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0);
        const timeB = b.lastMessageAt?.toMillis ? b.lastMessageAt.toMillis() : (b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0);
        return timeB - timeA;
      });
      setChats(chatList);
      setActiveChat(prev => {
        if (!prev) return null;
        const fresh = chatList.find(c => c.id === prev.id);
        return fresh || (snapshot.metadata.fromCache ? prev : null);
      });
      setChatsLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'chats');
      setChatsLoading(false);
    });

    return unsubscribe;
  }, [user]);

  // Resolve outstanding requests when their recipient switches to public.
  // Recheck visibility in the same transaction so a private toggle wins a race.
  const pendingForPublic = JSON.stringify(user?.isPublic ? chats.filter(chat =>
    chat.requestStatus === 'pending' && chat.requestReceiverId === user.uid &&
    chat.requestSenderId && !user.blockedUsers?.includes(chat.requestSenderId)
  ).map(chat => chat.id).sort() : []);

  useEffect(() => {
    if (!user?.uid) return;
    for (const id of JSON.parse(pendingForPublic) as string[]) {
      void runTransaction(db, async transaction => {
        const profile = await transaction.get(doc(db, 'users', user.uid));
        if (profile.get('isPublic') !== true) return;
        const ref = doc(db, 'chats', id);
        const chat = await transaction.get(ref);
        if (chat.get('requestStatus') === 'pending' && chat.get('requestReceiverId') === user.uid) {
          transaction.update(ref, {
            requestStatus: 'accepted', acceptedAt: serverTimestamp(), lastMessage: 'Chat opened',
          });
        }
      }).catch(error => console.warn('Could not open a pending public chat', error.code));
    }
  }, [pendingForPublic, user?.uid]);

  const activeChatNeedsApproval = Boolean(activeChat && needsChatApproval(activeChat));
  useEffect(() => {
    if (!activeChat || activeChatNeedsApproval) {
      setMessages([]);
      isInitialChatLoadRef.current = true;
      setShowScrollToBottom(false);
      setUnreadWhileScrolled(0);
      return;
    }

    isInitialChatLoadRef.current = true;
    setShowScrollToBottom(false);
    setUnreadWhileScrolled(0);

    const q = query(
      collection(db, 'chats', activeChat.id, 'messages'),
      orderBy('createdAt', 'asc')
    );

    let listening = true;
    let latestSnapshot = 0;
    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const snapshotNumber = ++latestSnapshot;
      const rawList = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Message));
      const currentChatId = activeChat.id;
      const currentParticipants = activeChat.participants;

      const msgList = await Promise.all(
        rawList.map(async (msg) => {
          if (msg.deletedForEveryone) return msg;
          if (msg.isEncrypted && msg.e2eeIv && msg.text) {
            try {
              const dec = await e2ee.decrypt(msg.text, msg.e2eeIv, currentChatId, currentParticipants);
              return { ...msg, text: dec };
            } catch (err) {
              console.warn('Failed to decrypt message:', err);
            }
          }
          if (msg.isEncrypted && (msg as any).codeIv && msg.code) {
            try {
              const dec = await e2ee.decrypt(msg.code, (msg as any).codeIv, currentChatId, currentParticipants);
              return { ...msg, code: dec };
            } catch (err) {
              console.warn('Failed to decrypt code:', err);
            }
          }
          return msg;
        })
      );

      if (!listening || snapshotNumber !== latestSnapshot) return;
      setMessages(msgList);

      if (isInitialChatLoadRef.current) {
        isInitialChatLoadRef.current = false;
        // On opening chat, jump directly to newest messages
        setTimeout(() => {
          if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
          } else {
            messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
          }
        }, 40);
      } else if (isNearBottomRef.current) {
        // User was already near bottom, smoothly follow new messages
        setTimeout(() => {
          if (chatContainerRef.current) {
            chatContainerRef.current.scrollTo({
              top: chatContainerRef.current.scrollHeight,
              behavior: 'smooth'
            });
          } else {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
          }
        }, 50);
      } else {
        // User is currently reading older messages higher up!
        const lastMsg = msgList[msgList.length - 1];
        if (lastMsg && lastMsg.senderId === user?.uid) {
          // If the message was sent by the current user, scroll down to see it
          setTimeout(() => {
            if (chatContainerRef.current) {
              chatContainerRef.current.scrollTo({
                top: chatContainerRef.current.scrollHeight,
                behavior: 'smooth'
              });
            }
          }, 50);
        } else if (lastMsg) {
          // Received a message while reading history: show count badge on scroll down button
          setUnreadWhileScrolled(prev => prev + 1);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `chats/${activeChat.id}/messages`);
    });

    return () => {
      listening = false;
      unsubscribe();
    };
  }, [activeChat?.id, activeChatNeedsApproval, user?.uid]);

  // Resolve user profiles for DMs so Friend sees Mine name and Mine sees Friend's name
  useEffect(() => {
    if (!user || chats.length === 0) return;
    chats.forEach(chat => {
      if (chat.type === 'dm') {
        const otherId = chat.participants.find(p => p !== user.uid);
        if (otherId && !usersCache[otherId] && !chat.participantsDetails?.[otherId]) {
          getDoc(doc(db, 'users', otherId)).then(snap => {
            if (snap.exists()) {
              const uData = snap.data();
              setUsersCache(prev => ({
                ...prev,
                [otherId]: { displayName: uData.displayName || `User_${otherId.slice(0, 5)}`, photoURL: uData.photoURL }
              }));
            }
          }).catch(() => {});
        }
      }
    });
  }, [chats, user]);

  // Resolve the disappearing-message timer for the active chat.
  const activeChatDisappearingMs = useMemo(() => {
    return getDisappearingDuration(activeChat, user);
  }, [activeChat, user]);

  const visibleMessages = useMemo(() => {
    if (!user || !activeChat || activeChatNeedsApproval) return [];
    const now = Date.now();
    const userClearTime = activeChat?.clearedAt?.[user.uid] 
      ? (activeChat.clearedAt[user.uid]?.toMillis ? activeChat.clearedAt[user.uid].toMillis() : new Date(activeChat.clearedAt[user.uid]).getTime())
      : 0;

    return messages.filter(m => {
      if (m.chatId !== activeChat.id) return false;
      // Hidden if deleted for me
      if (m.deletedFor && m.deletedFor.includes(user.uid)) return false;

      // Hidden if sent by contact that is blocked by me in DM
      if (activeChat?.type === 'dm') {
        const otherUid = activeChat.participants.find(p => p !== user.uid);
        if (otherUid && user.blockedUsers?.includes(otherUid) && m.senderId === otherUid) {
          return false;
        }
      }

      const msgTime = m.createdAt?.toMillis 
        ? m.createdAt.toMillis() 
        : (m.createdAt?.toDate ? m.createdAt.toDate().getTime() : (m.createdAt ? new Date(m.createdAt).getTime() : now));
      
      // Hidden if before user's clear timestamp
      if (userClearTime && msgTime <= userClearTime) return false;

      return true;
    });
  }, [messages, user, activeChat, activeChatNeedsApproval]);

  const receiptChats = chats.filter(chat => !chat.archived && !needsChatApproval(chat) && chat.participants.length > 1);
  const receiptActiveChat = activeChat && !activeChat.archived && activeChat.participants.length > 1 && !activeChatNeedsApproval ? activeChat.id : undefined;
  useChatReceipts({
    uid: user?.uid,
    chatIds: receiptChats.map(chat => chat.id).sort(),
    seenThrough: Object.fromEntries(receiptChats.map(chat => [chat.id, Math.max(
      chat.readThrough?.[user!.uid]?.toMillis?.() ?? 0,
      chat.deliveredThrough?.[user!.uid]?.toMillis?.() ?? 0,
      chat.clearedAt?.[user!.uid]?.toMillis?.() ?? 0,
    )])),
    activeChatId: receiptActiveChat,
    visibleThrough: visibleMessages.at(-1)?.createdAt,
    notificationsEnabled,
    onNotificationFailure: () => showNotification('New message. Check notification permissions in Chrome.'),
    blockedUsers: user?.blockedUsers,
    chatLabels: Object.fromEntries(receiptChats.filter(chat => chat.type === 'group').map(chat => [chat.id, chat.name])),
  });

  const pendingUploads = useMemo(() => {
    if (!activeChat || activeChatNeedsApproval) return [];
    const chatId = activeChat.id;
    const savedIds = new Set(messages.filter(message => message.chatId === chatId).map(message => message.id));
    return activeUploads.filter(upload => upload.chatId === chatId && !savedIds.has(upload.id));
  }, [activeChat?.id, activeChatNeedsApproval, activeUploads, messages]);

  // Dual-speed message and chunk permanent sweeper across active chat and all user chats
  useEffect(() => {
    if (!user) return;

    // Fast sweeper (every 4s) for the active chat so short burners (30s/1m) disappear and purge immediately
    const sweepActiveChat = async () => {
      if (!activeChat || activeChat.archived || needsChatApproval(activeChat)) return;
      const duration = getDisappearingDuration(activeChat, user);
      if (duration === null) return; // Off

      const now = Date.now();
      const expiredMsgs = messages.filter(m => {
        if (!m.createdAt || m.chatId !== activeChat.id || m.senderId !== user.uid) return false;
        const msgTime = m.createdAt?.toMillis ? m.createdAt.toMillis() : (m.createdAt?.toDate ? m.createdAt.toDate().getTime() : new Date(m.createdAt).getTime());
        return (now - msgTime > duration);
      });

      for (const expMsg of expiredMsgs) {
        await purgeMessageWithChunks(activeChat.id, expMsg.id, expMsg.isChunked).catch(error => {
          console.warn('Failed to delete expired message:', error);
        });
      }
    };

    void sweepActiveChat();
    const fastInterval = setInterval(sweepActiveChat, 4000);

    // Global background sweeper (every 20s) across all chats so expired messages in inactive chats are also purged with chunks
    const sweepAllChats = async () => {
      if (!chats || chats.length === 0) return;
      const now = Date.now();
      for (const chat of chats) {
        if (chat.archived || needsChatApproval(chat)) continue;
        const duration = getDisappearingDuration(chat, user);
        if (duration === null) continue; // Off

        try {
          const msgsSnap = await getDocs(query(collection(db, 'chats', chat.id, 'messages'), where('senderId', '==', user.uid)));
          for (const mDoc of msgsSnap.docs) {
            const mData = mDoc.data();
            if (!mData.createdAt) continue;
            const msgTime = mData.createdAt?.toMillis 
              ? mData.createdAt.toMillis() 
              : (mData.createdAt?.toDate ? mData.createdAt.toDate().getTime() : new Date(mData.createdAt).getTime());
            if (now - msgTime > duration) {
              await purgeMessageWithChunks(chat.id, mDoc.id, mData.isChunked);
            }
          }
        } catch {
          // ignore background sweep errors
        }
      }
    };

    const slowInterval = setInterval(sweepAllChats, 20000);

    return () => {
      clearInterval(fastInterval);
      clearInterval(slowInterval);
    };
  }, [activeChat, messages, chats, user]);

  const clearLocalSession = () => {
    for (const task of Object.values(uploadTasksRef.current)) task.cancel();
    for (const item of activeUploads) {
      if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
    }
    wipeAllLocalCredentials();
    setUser(null);
    setRestoreError('');
    setUsersCache({});
    setSearchedUsers([]);
    setActiveUsersList([]);
    setSearchQuery('');
    setNewMessage('');
    setNotificationsEnabled(false);
    setActiveChat(null);
    setChats([]);
    setMessages([]);
    setActiveUploads([]);
    uploadPreviewRequest.current = null;
    setLoadingUploadPreviewId(null);
    setOfficeSpreadsheetData(null);
    setOfficeTextData(null);
    setOfficeDocDetails(null);
    setLightboxImage(null);
    setFullscreenCodeData(null);
    callStatusUnsubRef.current?.();
    callStatusUnsubRef.current = null;
    stream?.getTracks().forEach(track => track.stop());
    setStream(null);
    setActiveCall(null);
    setActiveGroupCall(null);
    setIncomingCall(null);
    setShowProfileModal(false);
    setShowDeleteAccountConfirm(false);
  };

  useEffect(() => {
    if (!user?.authUid) return;
    return onAuthStateChanged(auth, current => {
      if (!purgeInProgressRef.current && current?.uid !== user.authUid) {
        window.location.replace(window.location.pathname);
      }
    });
  }, [user?.authUid]);

  const purgeAllUserData = async (targetUser: UserProfile) => {
    if (purgeInProgressRef.current) return false;
    purgeInProgressRef.current = true;
    const targetUid = targetUser.uid;

    try {
      const uploads = Object.values(uploadTasksRef.current);
      uploads.forEach(task => task.cancel());
      await Promise.all(uploads.map(task => task.done));

      if (!targetUser.authUid || auth.currentUser?.uid !== targetUser.authUid) throw new Error('Session changed.');
      await removeAccount(db, targetUid, targetUser.authUid);
      await signOut(auth).catch(error => console.warn('Could not sign out:', error));

      clearLocalSession();
      window.location.replace(window.location.pathname);
      return true;
    } catch (error) {
      console.error('Could not finish deleting session data:', error);
      return false;
    } finally {
      purgeInProgressRef.current = false;
    }
  };

  // The scheduled job deletes server data. End the local session even while offline.
  useEffect(() => {
    if (!user) {
      setSessionRemainingSeconds(null);
      return;
    }

    const checkExpiry = () => {
      // If user turned off auto-delete (expiresAt is null or 0)
      if (!user.expiresAt || user.expiresAt <= 0) {
        setSessionRemainingSeconds(null);
        return;
      }

      const now = Date.now();
      const expiresAt = user.expiresAt;
      const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
      setSessionRemainingSeconds(remaining);

      if (now >= expiresAt) {
        void signOut(auth).catch(error => console.warn('Could not sign out expired session:', error));
        clearLocalSession();
      }
    };

    checkExpiry();
    const timer = setInterval(checkExpiry, 1000);
    return () => clearInterval(timer);
  }, [user, activeUploads, stream]);

  // Adjust account auto-delete lifetime or turn it off
  const handleUpdateExpiry = async (newDurationMs: number | null) => {
    if (!user) return;
    const now = Date.now();
    const newExpiresAt = newDurationMs !== null ? now + newDurationMs : null;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        expiresAt: newExpiresAt,
        autoDeleteDuration: newDurationMs,
        isTemporary: newDurationMs !== null,
      });
      const updatedUser: UserProfile = {
        ...user,
        expiresAt: newExpiresAt,
        autoDeleteDuration: newDurationMs,
        isTemporary: newDurationMs !== null,
      };
      setUser(updatedUser);
      localStorage.setItem('chatwave_user_session', JSON.stringify(updatedUser));
      localStorage.setItem('chat120_user_session', JSON.stringify(updatedUser));
      if (newDurationMs === null) {
        setSessionRemainingSeconds(null);
        showNotification('Permanent profile enabled. Your ID, messages, and files will be kept.');
      } else {
        const remaining = Math.max(0, Math.floor(newDurationMs / 1000));
        setSessionRemainingSeconds(remaining);
        showNotification('Account lifetime updated successfully.');
      }
    } catch (e) {
      console.error('Failed to update account expiry:', e);
      showNotification('Failed to update account expiry.');
    }
  };

  // Update global default disappearing messages duration in user profile
  const handleUpdateGlobalDisappearingTimer = async (durationMs: number | null) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        disappearingDuration: durationMs
      });
      const updatedUser: UserProfile = {
        ...user,
        disappearingDuration: durationMs
      };
      setUser(updatedUser);
      localStorage.setItem('chatwave_user_session', JSON.stringify(updatedUser));
      localStorage.setItem('chat120_user_session', JSON.stringify(updatedUser));
      const label = DISAPPEARING_MESSAGE_OPTIONS.find(o => o.ms === durationMs)?.label || 'Updated';
      showNotification(`Default disappearing messages set to: ${label}`);
    } catch (err) {
      console.error('Failed to update global disappearing timer', err);
      showNotification('Failed to update default timer.');
    }
  };

  // Update per-chat disappearing messages duration
  const handleUpdateChatDisappearingTimer = async (durationMs: number | null) => {
    if (!activeChat || !user?.isPublic || !user.expiresAt || needsChatApproval(activeChat) ||
      (activeChat.type === 'group' && activeChat.createdBy !== user.uid)) return;
    try {
      await updateDoc(doc(db, 'chats', activeChat.id), {
        disappearingDuration: durationMs
      });
      setActiveChat(prev => prev ? { ...prev, disappearingDuration: durationMs } : null);
      setChats(prev => prev.map(c => c.id === activeChat.id ? { ...c, disappearingDuration: durationMs } : c));
      const label = DISAPPEARING_MESSAGE_OPTIONS.find(o => o.ms === durationMs)?.label || 'Updated';
      showNotification(`Disappearing messages set to: ${label}`);
      setShowDisappearingModal(false);
    } catch (err) {
      console.error('Failed to update chat disappearing timer', err);
      showNotification('Failed to update timer.');
    }
  };

  // Clear all chat messages, active chats, and cached data
  const handleClearAllData = async () => {
    if (!user) return;
    try {
      // Update clearedAt timestamp for all chats user participates in
      for (const c of chats) {
        try {
          await updateDoc(doc(db, 'chats', c.id), {
            [`clearedAt.${user.uid}`]: serverTimestamp(),
          });
        } catch {}
      }
      setMessages([]);
      setActiveChat(null);
      setSearchQuery('');
      setShowProfileModal(false);
      showNotification('All chat history and cache cleared successfully.');
    } catch (e) {
      console.error('Failed to clear chat data:', e);
      showNotification('Failed to clear chat data.');
    }
  };

  // Delete account and permanently wipe user doc, auth, and all data
  const handleDeleteAccount = async () => {
    if (!user) return;
    if (purgeInProgressRef.current) return;
    showNotification('Deleting your account. Keep Chat120 open.');
    if (await purgeAllUserData(user)) {
      showNotification('Account removed.');
    } else {
      showNotification('Deletion incomplete. Some messages may already be removed. Please retry.');
    }
  };

  // Delete session manually on exit
  const handleDeleteSession = async () => {
    await handleDeleteAccount();
  };

  // Real-time user search by name or short user ID
  useEffect(() => {
    if (!user || !searchQuery.trim()) {
      setSearchedUsers([]);
      setIsSearchingUsers(false);
      return;
    }

    const queryTerm = searchQuery.trim().toLowerCase();
    setIsSearchingUsers(true);

    const debounce = setTimeout(async () => {
      try {
        const snap = await getDocs(collection(db, 'users'));
        const now = Date.now();
        const matches: UserProfile[] = [];

        snap.forEach(d => {
          const u = d.data() as UserProfile;
          if (u.uid === user.uid) return;
          if (u.expiresAt && u.expiresAt > 0 && now > u.expiresAt) return;
          // Privacy: hide users whom I have blocked, or who have blocked me
          if (user.blockedUsers?.includes(u.uid) || u.blockedUsers?.includes(user.uid)) return;
          const dName = (u.displayName || '').toLowerCase();
          const uName = (u.username || '').toLowerCase();
          const uidStr = (u.uid || '').toLowerCase();
          if (dName.includes(queryTerm) || uName.includes(queryTerm) || uidStr.includes(queryTerm)) {
            matches.push({
              ...u,
              photoURL: getAvatarUrl(u.uid, u.photoURL)
            });
          }
        });

        setSearchedUsers(matches);
      } catch (err) {
        console.warn('User search error:', err);
      } finally {
        setIsSearchingUsers(false);
      }
    }, 200);

    return () => clearTimeout(debounce);
  }, [searchQuery, user]);

  const loadActiveUsers = async () => {
    if (!user) return;
    try {
      const snap = await getDocs(collection(db, 'users'));
      const now = Date.now();
      const list: UserProfile[] = [];
      snap.forEach(d => {
        const u = d.data() as UserProfile;
        if (u.uid === user.uid) return;
        if (u.expiresAt && u.expiresAt > 0 && now > u.expiresAt) return;
        // Privacy: hide users whom I have blocked, or who have blocked me
        if (user.blockedUsers?.includes(u.uid) || u.blockedUsers?.includes(user.uid)) return;
        list.push({ ...u, photoURL: getAvatarUrl(u.uid, u.photoURL) });
      });
      list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      setActiveUsersList(list);
    } catch (e) {
      console.warn('Failed to load active users:', e);
    }
  };

  const handleOpenSelfChat = async () => {
    if (!user) return;
    try {
      // Check existing in-memory chats for self-chat
      const existing = chats.find(c => c.type === 'dm' && !c.archived && c.participants.length === 1 && c.participants[0] === user.uid);
      if (existing) {
        setActiveChat(existing);
        setSearchQuery('');
        setShowFindPeopleModal(false);
        return;
      }

      // Check Firestore
      const q = query(
        collection(db, 'chats'),
        where('type', '==', 'dm'),
        where('participants', 'array-contains', user.uid)
      );
      const snap = await getDocs(q);
      const foundDoc = snap.docs.find(d => {
        const c = d.data() as Chat;
        return !c.archived && c.participants && c.participants.length === 1 && c.participants[0] === user.uid;
      });

      if (foundDoc) {
        const chatData = { id: foundDoc.id, ...foundDoc.data() } as Chat;
        setActiveChat(chatData);
        setSearchQuery('');
        setShowFindPeopleModal(false);
        return;
      }

      // Create new self chat document
      const participantsDetails = {
        [user.uid]: { displayName: `${user.displayName} (Notes)`, photoURL: user.photoURL || '' }
      };

      const newChatRef = await addDoc(collection(db, 'chats'), {
        type: 'dm',
        name: `${user.displayName} (Notes)`,
        participants: [user.uid],
        participantsDetails,
        requestStatus: 'accepted',
        lastMessage: '📝 Notes to Self: Type any message, code, or file to test your chat box',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });

      const newChatObj: Chat = {
        id: newChatRef.id,
        type: 'dm',
        name: `${user.displayName} (Notes)`,
        participants: [user.uid],
        participantsDetails,
        requestStatus: 'accepted',
        lastMessage: '📝 Notes to Self: Type any message, code, or file to test your chat box'
      };

      setActiveChat(newChatObj);
      setSearchQuery('');
      setShowFindPeopleModal(false);
      showNotification('Chat box opened! Send notes, test code & files.');
    } catch (err) {
      console.error('Failed to open self chat', err);
      showNotification('Could not open Notes chat.');
    }
  };

  const handleStartDirectChat = async (targetUser: UserProfile) => {
    if (!user) return;
    if (targetUser.uid === user.uid) {
      await handleOpenSelfChat();
      return;
    }
    if (user.blockedUsers?.includes(targetUser.uid) || targetUser.blockedUsers?.includes(user.uid)) {
      showNotification('A chat request is unavailable for this contact.');
      return;
    }

    try {
      const openChat = async (chat: Chat) => {
        if (chat.requestStatus === 'pending' && chat.requestSenderId === user.uid &&
            (await getDocFromServer(doc(db, 'users', targetUser.uid))).get('isPublic') === true) {
          try {
            await updateDoc(doc(db, 'chats', chat.id), { requestStatus: 'accepted', acceptedAt: serverTimestamp() });
            chat = { ...chat, requestStatus: 'accepted', acceptedAt: Timestamp.now() };
          } catch (error) {
            if ((error as { code?: string }).code !== 'permission-denied') throw error;
          }
        }
        setActiveChat(chat);
        setSearchQuery('');
        setShowFindPeopleModal(false);
      };
      const existing = chats.find(c => c.type === 'dm' && c.participants.includes(targetUser.uid));
      if (existing) {
        await openChat(existing);
        return;
      }

      const snapshot = await getDocs(query(
        collection(db, 'chats'), where('type', '==', 'dm'), where('participants', 'array-contains', user.uid)
      ));
      const found = snapshot.docs.find(entry => (entry.data() as Chat).participants.includes(targetUser.uid));
      if (found) {
        await openChat({ ...found.data(), id: found.id } as Chat);
        return;
      }

      await auth.authStateReady();
      if (!user.authUid || auth.currentUser?.uid !== user.authUid || !targetUser.authUid) {
        showNotification('Both people need a current Chat120 ID to send a request.');
        return;
      }
      const chatRef = doc(db, 'chats', 'dm_' + [user.uid, targetUser.uid].sort().join('_'));
      const request: Chat = {
        id: chatRef.id,
        type: 'dm',
        name: user.displayName + ' & ' + targetUser.displayName,
        participants: [user.uid, targetUser.uid],
        participantsDetails: {
          [user.uid]: { displayName: user.displayName, photoURL: user.photoURL || '' },
          [targetUser.uid]: { displayName: targetUser.displayName, photoURL: targetUser.photoURL || '' },
        },
        requestStatus: 'pending',
        requestSenderId: user.uid,
        requestReceiverId: targetUser.uid,
        approvalVersion: 1,
        lastMessage: 'Chat request sent',
      };

      const result = await runTransaction(db, async transaction => {
        const current = await transaction.get(chatRef);
        if (current.exists()) return { chat: { ...current.data(), id: chatRef.id } as Chat, sent: false };
        const profile = await transaction.get(doc(db, 'users', targetUser.uid));
        const publicChat = profile.get('isPublic') === true;
        const newChat: Chat = publicChat ? { ...request, requestStatus: 'accepted', acceptedAt: Timestamp.now(), lastMessage: 'Chat opened' } : request;
        transaction.set(chatRef, {
          ...newChat, createdAt: serverTimestamp(), lastMessageAt: serverTimestamp(),
          ...(publicChat && { acceptedAt: serverTimestamp() }),
        });
        return { chat: newChat, sent: true };
      });
      await openChat(result.chat);
      if (result.sent && result.chat.requestStatus === 'pending') showNotification('Chat request sent to ' + targetUser.displayName + '.');
    } catch (error) {
      console.error('Could not open direct chat:', error);
      showNotification('Could not open the chat request.');
    }
  };

  const respondToChatRequest = async (chatId: string, action: 'accept' | 'decline' | 'cancel') => {
    if (!user) return;
    try {
      await auth.authStateReady();
      if (!user.authUid || auth.currentUser?.uid !== user.authUid) {
        showNotification('Create a new Chat120 ID to respond to requests.');
        return;
      }

      const chatRef = doc(db, 'chats', chatId);
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(chatRef);
        const chat = snapshot.data() as Chat | undefined;
        const actor = action === 'cancel' ? chat?.requestSenderId : chat?.requestReceiverId;
        if (!chat || chat.approvalVersion !== 1 || !needsChatApproval(chat) || actor !== user.uid) {
          throw new Error('This request is no longer available.');
        }
        if (action === 'accept') {
          transaction.update(chatRef, {
            requestStatus: 'accepted',
            acceptedAt: serverTimestamp(),
            lastMessage: 'Chat request accepted',
            lastMessageAt: serverTimestamp(),
          });
        } else {
          transaction.delete(chatRef);
        }
      });

      if (action !== 'accept') setActiveChat(prev => prev?.id === chatId ? null : prev);
      showNotification(action === 'accept' ? 'Chat request accepted.' : action === 'decline' ? 'Chat request declined.' : 'Chat request canceled.');
    } catch (error) {
      console.error('Could not respond to chat request:', error);
      showNotification('Could not update that chat request. It may have already changed.');
    }
  };

  const handleAcceptChatRequest = (chatId: string) => respondToChatRequest(chatId, 'accept');
  const handleDeclineChatRequest = (chatId: string) => respondToChatRequest(chatId, 'decline');
  const handleCancelChatRequest = (chatId: string) => respondToChatRequest(chatId, 'cancel');

  const handleAddMemberToGroup = async (targetUser: UserProfile) => {
    if (!activeChat || !user || activeChat.createdBy !== user.uid) return;
    try {
      const updatedParticipants = Array.from(new Set([...activeChat.participants, targetUser.uid]));
      const updatedDetails = {
        ...(activeChat.participantsDetails || {}),
        [targetUser.uid]: { displayName: targetUser.displayName, photoURL: targetUser.photoURL || '' }
      };

      await updateDoc(doc(db, 'chats', activeChat.id), {
        participants: updatedParticipants,
        participantsDetails: updatedDetails,
        lastMessage: `${user.displayName} added ${targetUser.displayName}`,
        lastMessageAt: serverTimestamp(),
      });

      setActiveChat(prev => prev ? {
        ...prev,
        participants: updatedParticipants,
        participantsDetails: updatedDetails
      } : null);

      showNotification(`Added ${targetUser.displayName} to "${activeChat.name}"`);
    } catch (err) {
      console.error('Failed to add member to group', err);
      showNotification('Failed to add member.');
    }
  };

  // Call signaling (Voice-only, auto-ignoring blocked contacts)
  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'calls'),
      where('receiverId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const ringingCall = snapshot.docs.find(d => {
        const data = d.data();
        if (data.status !== 'ringing') return false;
        // Don't ring if the caller is in your blocked list
        if (user.blockedUsers && user.blockedUsers.includes(data.callerId)) return false;
        return true;
      });
      if (ringingCall) {
        const callData = { id: ringingCall.id, ...ringingCall.data() };
        setIncomingCall(callData);
      } else {
        setIncomingCall(null);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'calls');
    });

    return unsubscribe;
  }, [user]);

  // Voice Call Active Timer
  useEffect(() => {
    let timer: any = null;
    if (activeCall) {
      setActiveCallSeconds(0);
      timer = setInterval(() => {
        setActiveCallSeconds(prev => prev + 1);
      }, 1000);
    } else {
      setActiveCallSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeCall?.id]);

  // User Blocking & Unblocking logic with real-time bidirectional sync
  const handleToggleBlock = async (targetUid: string) => {
    if (!user) return;
    const currentBlocked = user.blockedUsers || [];
    const isAlreadyBlocked = currentBlocked.includes(targetUid);
    const updatedBlocked = isAlreadyBlocked
      ? currentBlocked.filter(id => id !== targetUid)
      : [...currentBlocked, targetUid];

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        blockedUsers: updatedBlocked
      });
      setUser(prev => prev ? { ...prev, blockedUsers: updatedBlocked } : null);

      // Synchronize block state across DM chat documents in Firestore so the other user is immediately blocked in real time
      try {
        const chatQ = query(
          collection(db, 'chats'),
          where('type', '==', 'dm'),
          where('participants', 'array-contains', user.uid)
        );
        const snap = await getDocs(chatQ);
        for (const cDoc of snap.docs) {
          const cData = cDoc.data() as Chat;
          if (cData.participants?.includes(targetUid)) {
            const currentBlockedBy = cData.blockedBy || [];
            const newBlockedBy = isAlreadyBlocked
              ? currentBlockedBy.filter(id => id !== user.uid)
              : Array.from(new Set([...currentBlockedBy, user.uid]));
            await updateDoc(cDoc.ref, { blockedBy: newBlockedBy });
            if (activeChat?.id === cDoc.id) {
              setActiveChat(prev => prev ? { ...prev, blockedBy: newBlockedBy } : null);
            }
          }
        }
      } catch (chatSyncErr) {
        console.warn('Chat block sync warning:', chatSyncErr);
      }

      showNotification(isAlreadyBlocked ? 'Contact unblocked successfully.' : 'Contact blocked successfully.');
    } catch (err) {
      console.error('Failed to update blocked users', err);
      showNotification('Failed to update block status.');
    }
  };

  // Real-time check if active chat contact has blocked current user
  useEffect(() => {
    if (!activeChat || activeChat.type !== 'dm' || !user) {
      setIsBlockedByOther(false);
      return;
    }
    const otherUid = activeChat.participants.find(p => p !== user.uid);
    if (!otherUid) {
      setIsBlockedByOther(false);
      return;
    }

    if (activeChat.blockedBy && activeChat.blockedBy.includes(otherUid)) {
      setIsBlockedByOther(true);
      return;
    }

    let isMounted = true;
    getDoc(doc(db, 'users', otherUid)).then(snap => {
      if (!isMounted) return;
      if (snap.exists()) {
        const oData = snap.data();
        const otherBlockedList = (oData?.blockedUsers as string[]) || [];
        setIsBlockedByOther(otherBlockedList.includes(user.uid));
      } else {
        setIsBlockedByOther(false);
      }
    }).catch(() => {
      if (isMounted) setIsBlockedByOther(false);
    });

    return () => { isMounted = false; };
  }, [activeChat?.id, activeChat?.blockedBy, user?.uid]);

  // Voice Note sending logic
  const handleSendVoiceNote = async (audioBlob: Blob, duration: number) => {
    if (!activeChat || !user) return;

    if (warnIfChatNeedsApproval(activeChat)) return;

    // Block guard
    if (activeChat.type === 'dm') {
      const otherUid = activeChat.participants.find(p => p !== user.uid);
      const isBlockedByMe = otherUid ? (user.blockedUsers?.includes(otherUid) || false) : false;
      if (isBlockedByMe) {
        showNotification("You have blocked this contact. Unblock to send voice notes.");
        return;
      }
    }
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const base64Audio = reader.result as string;
          const msgData = {
            chatId: activeChat.id,
            senderId: user.uid,
            senderName: user.displayName,
            type: 'audio',
            audioUrl: base64Audio,
            audioDuration: duration,
            text: '🎤 Voice note',
            createdAt: serverTimestamp(),
          };

          await addDoc(collection(db, 'chats', activeChat.id, 'messages'), msgData);
          await updateDoc(doc(db, 'chats', activeChat.id), {
            lastMessage: `🎤 Voice note (${Math.floor(duration / 60)}:${duration % 60 < 10 ? '0' : ''}${duration % 60})`,
            lastMessageAt: serverTimestamp(),
          });
          setIsRecordingVoiceNote(false);
          showNotification('Voice note sent!');
        } catch (err) {
          console.error('Failed to send voice note', err);
          showNotification('Failed to send voice note.');
        }
      };
      reader.readAsDataURL(audioBlob);
    } catch (err) {
      console.error('Failed to process voice note', err);
      showNotification('Failed to record voice note.');
    }
  };

  // WhatsApp-style Delete for Everyone / Delete for Me (Individual Message Deletion)
  const handleDeleteForEveryone = async (msg: Message) => {
    if (!activeChat) return;
    setDeleteConfirmMessage(null);
    try {
      await removeSentMessage(activeChat.id, msg);
      showNotification('Message deleted for everyone');
    } catch (err) {
      console.error('Failed to delete for everyone', err);
      showNotification('Failed to delete message');
    }
  };

  const handleClearChatForEveryone = async () => {
    if (!activeChat || !user) return;
    setShowClearChatModal(false);
    try {
      const sent = await getDocs(query(collection(db, 'chats', activeChat.id, 'messages'), where('senderId', '==', user.uid)));
      for (const item of sent.docs) {
        if (item.get('createdAt') && !item.get('deletedForEveryone')) {
          await removeSentMessage(activeChat.id, { ...item.data(), id: item.id } as Message);
        }
      }
      showNotification('Your messages were cleared for everyone.');
    } catch {
      showNotification('Some of your messages could not be cleared.');
    }
  };

  const removeSentMessage = async (chatId: string, msg: Message) => {
    const msgRef = doc(db, 'chats', chatId, 'messages', msg.id);
    await updateDoc(msgRef, {
      deletedForEveryone: true,
      text: '🚫 This message was deleted',
      imageUrl: null,
      videoUrl: null,
      fileUrl: null,
      audioUrl: null,
      code: null,
      codeTitle: null,
      textContent: null,
      thumbnailUrl: null,
    });
    if ((msg as any).isChunked) {
      const chunksSnap = await getDocs(collection(db, 'chats', chatId, 'messages', msg.id, 'chunks'));
      for (const cDoc of chunksSnap.docs) {
        await deleteDoc(cDoc.ref).catch(() => {});
      }
    }
  };

  const handleDeleteForMe = async (msg: Message) => {
    if (!activeChat || !user) return;
    setDeleteConfirmMessage(null);
    try {
      const msgRef = doc(db, 'chats', activeChat.id, 'messages', msg.id);
      const existing = msg.deletedFor || [];
      if (!existing.includes(user.uid)) {
        await updateDoc(msgRef, {
          deletedFor: [...existing, user.uid]
        });
      }
      showNotification('Message deleted for you');
    } catch (err) {
      console.error('Failed to delete for me', err);
      showNotification('Failed to delete message');
    }
  };

  // Multi-Select Batch Deletion Handlers
  const handleBatchDeleteForEveryone = async () => {
    if (!activeChat || !user || selectedMessageIds.length === 0) return;
    setShowBatchDeleteModal(false);
    try {
      const msgsToDelete = messages.filter(m => selectedMessageIds.includes(m.id) && m.senderId === user.uid);
      for (const m of msgsToDelete) await removeSentMessage(activeChat.id, m);
      setSelectedMessageIds([]);
      setIsSelectMode(false);
      showNotification(`${msgsToDelete.length} message(s) deleted for everyone`);
    } catch (err) {
      console.error('Failed to batch delete for everyone', err);
      showNotification('Failed to delete messages');
    }
  };

  const handleBatchDeleteForMe = async () => {
    if (!activeChat || !user || selectedMessageIds.length === 0) return;
    setShowBatchDeleteModal(false);
    try {
      for (const msgId of selectedMessageIds) {
        const msgRef = doc(db, 'chats', activeChat.id, 'messages', msgId);
        const msg = messages.find(m => m.id === msgId);
        const existing = msg?.deletedFor || [];
        if (!existing.includes(user.uid)) {
          await updateDoc(msgRef, {
            deletedFor: [...existing, user.uid]
          });
        }
      }
      setSelectedMessageIds([]);
      setIsSelectMode(false);
      showNotification(`${selectedMessageIds.length} message(s) deleted for you`);
    } catch (err) {
      console.error('Failed to batch delete for me', err);
      showNotification('Failed to delete messages');
    }
  };

  // Incoming Call Ringtone Chime using Web Audio API
  useEffect(() => {
    if (!incomingCall) return;

    let ringInterval: any = null;
    const playChime = () => {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.8);
      } catch {}
    };

    playChime();
    ringInterval = setInterval(playChime, 2500);

    return () => {
      if (ringInterval) clearInterval(ringInterval);
    };
  }, [incomingCall]);

  const handleClearChatForMe = async () => {
    if (!activeChat || !user) return;
    setShowClearChatModal(false);
    try {
      await updateDoc(doc(db, 'chats', activeChat.id), {
        [`clearedAt.${user.uid}`]: serverTimestamp(),
      });
      showNotification('Chat history cleared for you');
    } catch (err) {
      console.error('Failed to clear chat for me', err);
      showNotification('Failed to clear chat');
    }
  };

  const handleChatScroll = () => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    const nearBottom = distanceFromBottom < 100;
    isNearBottomRef.current = nearBottom;
    setShowScrollToBottom(distanceFromBottom > 150);
    if (nearBottom) {
      setUnreadWhileScrolled(0);
    }
  };

  const scrollToBottom = (smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
      });
      setShowScrollToBottom(false);
      setUnreadWhileScrolled(0);
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!newMessage.trim() || !activeChat || !user) return;

    if (warnIfChatNeedsApproval(activeChat)) return;

    // Block guard
    if (activeChat.type === 'dm') {
      const otherUid = activeChat.participants.find(p => p !== user.uid);
      const isBlockedByMe = otherUid ? (user.blockedUsers?.includes(otherUid) || false) : false;
      if (isBlockedByMe) {
        showNotification("You have blocked this contact. Unblock to send messages.");
        return;
      }
    }

    const msgText = newMessage;
    setNewMessage('');
    setDetectedLargeCode(null);
    isNearBottomRef.current = true;
    setTimeout(() => scrollToBottom(true), 50);

    // If message is surrounded by ```...``` markdown code block, save as code message
    const trimmed = msgText.trim();
    const isMarkdownCode = trimmed.startsWith('```') && trimmed.endsWith('```') && trimmed.length > 6;

    try {
      if (isMarkdownCode) {
        const match = trimmed.match(/^```([a-zA-Z0-9_-]*)\n?([\s\S]+)```$/);
        const codeLang = match?.[1] || 'typescript';
        const rawCode = match?.[2]?.trim() || trimmed;
        const lineCount = rawCode.split('\n').length;
        const preview = `💻 [${codeLang.toUpperCase()}] Code snippet (${lineCount} lines)`;

        const encrypted = await e2ee.encrypt(rawCode, activeChat.id, activeChat.participants);

        await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
          chatId: activeChat.id,
          senderId: user.uid,
          senderName: user.displayName,
          text: preview,
          code: encrypted.ciphertext,
          codeIv: encrypted.iv,
          isEncrypted: !!encrypted.iv,
          codeLanguage: codeLang,
          codeLineCount: lineCount,
          type: 'code',
          createdAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'chats', activeChat.id), {
          lastMessage: preview,
          lastMessageAt: serverTimestamp(),
        });
      } else {
        const encrypted = await e2ee.encrypt(msgText, activeChat.id, activeChat.participants);

        await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
          chatId: activeChat.id,
          senderId: user.uid,
          senderName: user.displayName,
          text: encrypted.ciphertext,
          e2eeIv: encrypted.iv,
          isEncrypted: !!encrypted.iv,
          type: 'text',
          createdAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'chats', activeChat.id), {
          lastMessage: '🔒 Message',
          lastMessageAt: serverTimestamp(),
        });
      }
    } catch (error) {
      console.error('Failed to send message', error);
      handleFirestoreError(error, OperationType.WRITE, `chats/${activeChat.id}`);
    }
  };

  const handleSendCode = async (codeData: { code: string; language: string; title?: string }) => {
    if (!activeChat || !user || !codeData.code.trim()) return;

    // Request guard
    if (needsChatApproval(activeChat)) {
      showNotification(activeChat.requestSenderId === user.uid ? "Waiting for user to accept your chat request." : "Please accept the chat request to send code.");
      return;
    }

    // Block guard
    if (activeChat.type === 'dm') {
      const otherUid = activeChat.participants.find(p => p !== user.uid);
      const isBlockedByMe = otherUid ? (user.blockedUsers?.includes(otherUid) || false) : false;
      if (isBlockedByMe) {
        showNotification("You have blocked this contact. Unblock to send code.");
        return;
      }
    }

    const lineCount = codeData.code.split('\n').length;
    const preview = codeData.title 
      ? `💻 [${codeData.language.toUpperCase()}] ${codeData.title} (${lineCount} lines)`
      : `💻 [${codeData.language.toUpperCase()}] Code snippet (${lineCount} lines)`;

    try {
      const encrypted = await e2ee.encrypt(codeData.code, activeChat.id, activeChat.participants);

      await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
        chatId: activeChat.id,
        senderId: user.uid,
        senderName: user.displayName,
        text: preview,
        code: encrypted.ciphertext,
        codeIv: encrypted.iv,
        isEncrypted: !!encrypted.iv,
        codeLanguage: codeData.language,
        codeTitle: codeData.title || '',
        codeLineCount: lineCount,
        type: 'code',
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'chats', activeChat.id), {
        lastMessage: preview,
        lastMessageAt: serverTimestamp(),
      });
      showNotification('Code snippet shared successfully!');
    } catch (error) {
      console.error('Failed to send code snippet', error);
      handleFirestoreError(error, OperationType.WRITE, `chats/${activeChat.id}`);
      showNotification('Failed to send code snippet.');
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!activeChat || !user) return;
    try {
      const msgRef = doc(db, 'chats', activeChat.id, 'messages', messageId);
      const msgDoc = await getDoc(msgRef);
      if (!msgDoc.exists()) return;

      const currentReactions: Record<string, string[]> = msgDoc.data()?.reactions || {};
      const userList = currentReactions[emoji] || [];
      const hasReacted = userList.includes(user.uid);

      const updatedUsers = hasReacted 
        ? userList.filter(id => id !== user.uid)
        : [...userList, user.uid];

      const newReactions = { ...currentReactions };
      if (updatedUsers.length > 0) {
        newReactions[emoji] = updatedUsers;
      } else {
        delete newReactions[emoji];
      }

      await updateDoc(msgRef, { reactions: newReactions });
    } catch (err) {
      console.warn('Reaction update failed', err);
    }
  };

  const handleTogglePin = async (messageId: string, currentPin?: boolean) => {
    if (!activeChat) return;
    try {
      const msgRef = doc(db, 'chats', activeChat.id, 'messages', messageId);
      await updateDoc(msgRef, { isPinned: !currentPin });
      showNotification(!currentPin ? 'Message pinned!' : 'Message unpinned');
    } catch (err) {
      console.warn('Pin toggle failed', err);
    }
  };

  const executeUpload = (item: MediaUploadItem) => {
    if (!user || uploadTasksRef.current[item.id]) return;
    const chat = chats.find(entry => entry.id === item.chatId) ?? (activeChat?.id === item.chatId ? activeChat : null);
    if (!chat || warnIfChatNeedsApproval(chat)) {
      setActiveUploads(prev => prev.filter(upload => upload.id !== item.id));
      if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      return;
    }

    const sessionExpired = () => Boolean(user.expiresAt && Date.now() >= user.expiresAt);
    if (purgeInProgressRef.current || sessionExpired()) {
      setActiveUploads(prev => prev.filter(u => u.id !== item.id));
      if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      showNotification(sessionExpired() ? 'Your chat session has expired.' : 'Your chat session is being deleted.');
      return;
    }

    let cancelled = false;
    let startedWriting = false;
    const chatRef = doc(db, 'chats', item.chatId);
    // Keep a stable document ID so cleanup and retries can find any partial upload.
    const messageRef = doc(collection(chatRef, 'messages'), item.id);
    const checkUpload = () => {
      if (cancelled || sessionExpired()) throw new Error('Upload cancelled.');
    };
    const setProgress = (progress: number) => {
      setActiveUploads(prev => prev.map(u => u.id === item.id ? { ...u, progress } : u));
    };

    const done = Promise.resolve().then(async () => {
      try {
        checkUpload();
        // Remove partial data from a previous attempt before writing to the same path.
        if (item.status === 'failed') await purgeMessageWithChunks(item.chatId, item.id);
        const optimized = item.fileType === 'image' ? await optimizeImageFile(item.file, 1200, 0.78) : null;
        const contents = optimized?.blob ?? item.file;
        const officeInfo = item.fileType === 'file' ? getOfficeFileInfo(item.fileName) : null;
        const textContent = officeInfo?.isTextDoc && !officeInfo.isSpreadsheet && item.fileSize <= 350 * 1024
          ? await item.file.text().catch(() => null)
          : null;
        const defaultText = item.fileType === 'image' ? '📷 Photo' : item.fileType === 'video' ? '🎥 Video' : `📄 ${item.fileName}`;
        const metadata = {
          chatId: item.chatId,
          senderId: user.uid,
          senderName: user.displayName,
          text: defaultText,
          type: item.fileType,
          fileName: item.fileName,
          fileSize: item.fileSize,
          ...(officeInfo && { officeCategory: officeInfo.category }),
          textContent,
          mediaMimeType: contents.type || 'application/octet-stream',
        };

        // Base64 expands the data, and the duplicated text preview counts toward the same document limit.
        const textBytes = textContent ? new TextEncoder().encode(textContent).length : 0;
        const chunked = Math.ceil(contents.size / 3) * 4 + textBytes > 950 * 1024;
        let inlineData = {};
        if (chunked) {
          const chunks = await sliceFileIntoBase64Chunks(contents);
          const thumbnailUrl = item.fileType === 'video' ? await generateVideoThumbnail(item.file) : null;
          checkUpload();
          startedWriting = true;
          // The message query orders by createdAt. Add that field only after all chunks are stored.
          await setDoc(messageRef, { ...metadata, isChunked: true, totalChunks: chunks.length, thumbnailUrl });
          for (let i = 0; i < chunks.length; i++) {
            checkUpload();
            await setDoc(doc(collection(messageRef, 'chunks'), String(i)), { index: i, data: chunks[i] });
            setProgress(Math.round((i + 1) / chunks.length * 95));
          }
        } else {
          const dataUrl = optimized?.dataUrl || await readFileAsDataURL(contents);
          inlineData = {
            imageUrl: item.fileType === 'image' ? dataUrl : null,
            videoUrl: item.fileType === 'video' ? dataUrl : null,
            fileUrl: item.fileType === 'file' ? dataUrl : null,
          };
          setProgress(75);
        }

        checkUpload();
        const batch = writeBatch(db);
        if (chunked) {
          batch.update(messageRef, { createdAt: serverTimestamp() });
        } else {
          batch.set(messageRef, { ...metadata, ...inlineData, isChunked: false, createdAt: serverTimestamp() });
        }
        batch.update(chatRef, { lastMessage: defaultText, lastMessageAt: serverTimestamp() });
        await batch.commit();
        if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
        setActiveUploads(prev => prev.filter(u => u.id !== item.id));
      } catch (error) {
        if (startedWriting) {
          await purgeMessageWithChunks(item.chatId, item.id, true).catch(cleanupError => {
            console.warn('Failed to clean up partial upload:', cleanupError);
          });
        }
        if (cancelled || sessionExpired()) return;
        const message = error instanceof Error ? error.message : 'Could not send attachment.';
        console.error('Upload error:', error);
        setActiveUploads(prev => prev.map(u => u.id === item.id ? { ...u, status: 'failed', error: message } : u));
      } finally {
        delete uploadTasksRef.current[item.id];
      }
    });
    uploadTasksRef.current[item.id] = { cancel: () => { cancelled = true; }, done };
  };

  const handleCancelUpload = (uploadId: string) => {
    const task = uploadTasksRef.current[uploadId];
    if (task && typeof task.cancel === 'function') {
      try {
        task.cancel();
      } catch (e) {
        console.warn('Cancel task note:', e);
      }
    }

    const item = activeUploads.find(u => u.id === uploadId);
    if (item?.previewUrl?.startsWith('blob:')) {
      try { URL.revokeObjectURL(item.previewUrl); } catch {}
    }

    setActiveUploads(prev => prev.filter(u => u.id !== uploadId));
    showNotification('Upload cancelled');
  };

  const handlePreviewOutgoingSpreadsheet = async (item: MediaUploadItem) => {
    if (uploadPreviewRequest.current) return;
    uploadPreviewRequest.current = item.id;
    setLoadingUploadPreviewId(item.id);
    try {
      const sheets = await readSpreadsheetPreview(item.file, item.fileName);
      if (uploadPreviewRequest.current === item.id) {
        setOfficeSpreadsheetData({ fileName: item.fileName, sheets, sourceFile: item.file });
      }
    } catch (error) {
      if (uploadPreviewRequest.current === item.id) {
        showNotification(error instanceof Error && item.file.size > MAX_SPREADSHEET_PREVIEW_BYTES
          ? error.message
          : 'Could not preview this spreadsheet. Open the original file in Excel.');
      }
    } finally {
      if (uploadPreviewRequest.current === item.id) {
        uploadPreviewRequest.current = null;
        setLoadingUploadPreviewId(null);
      }
    }
  };

  const handleRetryUpload = (uploadId: string) => {
    const item = activeUploads.find(u => u.id === uploadId);
    if (!item || uploadTasksRef.current[uploadId]) return;

    setActiveUploads(prev => prev.map(u => u.id === uploadId ? { ...u, status: 'uploading', progress: 0, error: undefined } : u));
    executeUpload(item);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, mediaKind: 'media' | 'doc' | 'camera' = 'media') => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !activeChat || !user) return;

    // Request guard
    if (needsChatApproval(activeChat)) {
      showNotification(activeChat.requestSenderId === user.uid ? "Waiting for user to accept your chat request." : "Please accept the chat request to send files.");
      if (e.target) e.target.value = '';
      return;
    }

    // Block guard
    if (activeChat.type === 'dm') {
      const otherUid = activeChat.participants.find(p => p !== user.uid);
      const isBlockedByMe = otherUid ? (user.blockedUsers?.includes(otherUid) || false) : false;
      if (isBlockedByMe) {
        showNotification("You have blocked this contact. Unblock to send files.");
        if (e.target) e.target.value = '';
        return;
      }
    }

    setShowAttachMenu(false);
    const files = Array.from(fileList);
    if (e.target) e.target.value = '';

    for (const file of files) {
      if (file.size > 100 * 1024 * 1024) {
        showNotification(`"${file.name}" exceeds 100MB limit. Maximum allowed is 100MB.`);
        continue;
      }

      const isImg = file.type.startsWith('image/');
      const isVid = file.type.startsWith('video/');
      const isOfficeOrDoc = file.name.match(/\.(xlsx|xls|csv|tsv|ods|pptx|ppt|pps|key|odp|docx|doc|rtf|odt|pdf|txt|md|log|json)$/i);
      const isPureCode = !isOfficeOrDoc && file.name.match(/\.(py|js|ts|tsx|jsx|html|htm|css|sql|sh|yaml|yml|java|c|cpp|h|hpp|rs|go|php|rb|swift|kt|dart)$/i);

      // Only automatically send as standalone code snippets if pure code source file
      if (isPureCode && file.size < 2 * 1024 * 1024) {
        try {
          const codeText = await file.text();
          const ext = file.name.split('.').pop()?.toLowerCase() || 'txt';
          await handleSendCode({
            code: codeText,
            language: ext,
            title: file.name
          });
          continue;
        } catch (codeErr) {
          console.warn('Fallback to standard file upload for code file', codeErr);
        }
      }

      const msgType: 'image' | 'video' | 'file' = isImg ? 'image' : isVid ? 'video' : 'file';
      
      // Instant local preview thumbnail (<1ms via object URL)
      let previewUrl = '';
      try {
        previewUrl = URL.createObjectURL(file);
      } catch {
        previewUrl = '';
      }

      const uploadId = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const newItem: MediaUploadItem = {
        id: uploadId,
        file,
        chatId: activeChat.id,
        fileName: file.name,
        name: file.name,
        fileSize: file.size,
        size: file.size,
        fileType: msgType,
        type: msgType,
        previewUrl,
        progress: 0,
        status: 'uploading',
        createdAt: Date.now(),
      };

      // Add to active uploads state immediately for instant feedback
      setActiveUploads(prev => [...prev, newItem]);

      // Execute upload asynchronously in background
      executeUpload(newItem);
    }
  };

  const handleInputPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (!activeChat || !user) return;
    if (warnIfChatNeedsApproval(activeChat)) return;
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;

    const filesToUpload: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) filesToUpload.push(file);
      }
    }

    if (filesToUpload.length > 0) {
      e.preventDefault();
      for (const file of filesToUpload) {
        let previewUrl = '';
        try {
          previewUrl = URL.createObjectURL(file);
        } catch {
          previewUrl = '';
        }

        const uploadId = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        const pastedName = file.name || `Pasted_Image_${Date.now()}.png`;
        const newItem: MediaUploadItem = {
          id: uploadId,
          file,
          chatId: activeChat.id,
          fileName: pastedName,
          name: pastedName,
          fileSize: file.size,
          size: file.size,
          fileType: 'image',
          type: 'image',
          previewUrl,
          progress: 0,
          status: 'uploading',
          createdAt: Date.now(),
        };

        setActiveUploads(prev => [...prev, newItem]);
        executeUpload(newItem);
      }
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || !user) return;

    const chatRef = doc(collection(db, 'chats'));
    const code = makeGroupInvite(chatRef.id);
    const allParticipants = Array.from(new Set([user.uid, ...selectedGroupMemberUids]));

    const participantsDetails: Record<string, { displayName: string; photoURL?: string }> = {
      [user.uid]: { displayName: user.displayName, photoURL: user.photoURL || '' }
    };

    selectedGroupMemberUids.forEach(mUid => {
      const found = activeUsersList.find(u => u.uid === mUid) || searchedUsers.find(u => u.uid === mUid) || usersCache[mUid];
      participantsDetails[mUid] = {
        displayName: found?.displayName || `User_${mUid.slice(0, 5)}`,
        photoURL: found?.photoURL || ''
      };
    });
    
    try {
      await setDoc(chatRef, {
        name: newGroupName,
        type: 'group',
        participants: allParticipants,
        participantsDetails,
        groupCode: code,
        createdBy: user.uid,
        lastMessage: `${user.displayName} created group "${newGroupName}"`,
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });

      setNewGroupName('');
      setSelectedGroupMemberUids([]);
      setGroupMemberSearch('');
      setIsCreatingGroup(false);
      setShowGroupModal(false);
      setActiveChat({ 
        id: chatRef.id, 
        name: newGroupName, 
        type: 'group', 
        participants: allParticipants, 
        participantsDetails,
        groupCode: code 
      });
      showNotification(`Group "${newGroupName}" created with ${allParticipants.length} members!`);
    } catch (error) {
      console.error('Failed to create group', error);
      handleFirestoreError(error, OperationType.CREATE, 'chats');
      showNotification('Failed to create group.');
    }
  };

  const joinGroupWithInvite = async (code: string) => {
    if (!user) return;
    const chatId = groupInviteChatId(code);
    if (!chatId) {
      showNotification('Enter a current group invite link or code.');
      return;
    }
    try {
      const chatRef = doc(db, 'chats', chatId);
      const existing = chats.find(chat => chat.id === chatId);
      if (existing) {
        setActiveChat(existing);
      } else {
        await updateDoc(chatRef, {
          participants: arrayUnion(user.uid),
          lastJoinCode: code,
          lastJoinAt: serverTimestamp(),
        });
        const joined = await getDocFromServer(chatRef);
        setActiveChat({ ...joined.data(), id: chatId } as Chat);
        showNotification('Joined group.');
      }
      setShowGroupModal(false);
      setGroupCode('');
    } catch (error) {
      console.error('Could not join group:', error);
      showNotification('Could not join. Ask for a current group invite.');
    }
  };

  const handleJoinGroup = () => joinGroupWithInvite(normalizeGroupInvite(groupCode));

  const handleScanQR = async (scannedUid: string) => {
    if (!user) return;
    setShowScanner(false);

    if (groupInviteChatId(scannedUid)) {
      await joinGroupWithInvite(scannedUid);
      return;
    }

    if (scannedUid === user.uid) {
      showNotification("You scanned your own QR code!");
      return;
    }

    try {
      const profile = await getDocFromServer(doc(db, 'users', scannedUid));
      if (!profile.exists()) {
        showNotification('That Chat120 ID is unavailable.');
        return;
      }
      await handleStartDirectChat(profile.data() as UserProfile);
    } catch (error) {
      console.error('Could not look up QR contact:', error);
      showNotification('Could not connect with user.');
    }
  };

  const startVoiceCall = async () => {
    if (!activeChat || !user || activeChat.archived) return;
    const isGroup = activeChat.type === 'group';
    const otherUid = activeChat.participants.find(p => p !== user.uid);

    if (!isGroup && otherUid) {
      if (needsChatApproval(activeChat)) {
        showNotification('Voice call will be available once the chat request is accepted.');
        return;
      }
      const isBlockedByMe = user.blockedUsers?.includes(otherUid) || false;
      if (isBlockedByMe) {
        showNotification('Cannot call a blocked contact. Please unblock first.');
        return;
      }
      if (isBlockedByOther) {
        showNotification('Cannot place call. User is currently unavailable.');
        return;
      }
    }

    try {
      let userStream: MediaStream;
      try {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          showNotification('Microphone is not supported in this browser.');
          return;
        }
        userStream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false 
        });
      } catch (mediaErr) {
        console.warn('Microphone permission denied or unavailable', mediaErr);
        showNotification('Could not access microphone. Please grant permissions.');
        return;
      }

      setStream(userStream);
      setIsMuted(false);

      if (isGroup) {
        const callRef = await addDoc(collection(db, 'calls'), {
          chatId: activeChat.id,
          chatName: activeChat.name,
          callerId: user.uid,
          callerName: user.displayName,
          callerPhoto: user.photoURL || null,
          isGroup: true,
          callType: 'audio',
          participants: [user.uid],
          status: 'active',
          createdAt: serverTimestamp(),
        });

        setActiveCall({ 
          id: callRef.id, 
          chatId: activeChat.id,
          chatName: activeChat.name,
          isGroup: true,
          callType: 'audio',
          isCaller: true,
          participants: [user.uid]
        });

        await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
          chatId: activeChat.id,
          senderId: user.uid,
          senderName: user.displayName,
          text: `📞 Started a group voice call`,
          type: 'call',
          createdAt: serverTimestamp(),
        });
      } else {
        const receiverId = activeChat.participants.find(p => p !== user.uid);
        if (!receiverId) return;

        const callRef = await addDoc(collection(db, 'calls'), {
          chatId: activeChat.id,
          chatName: activeChat.name,
          callerId: user.uid,
          callerName: user.displayName,
          callerPhoto: user.photoURL || null,
          receiverId: receiverId,
          participants: [user.uid, receiverId],
          isGroup: false,
          callType: 'audio',
          status: 'ringing',
          createdAt: serverTimestamp(),
        });

        setActiveCall({ 
          id: callRef.id, 
          receiverId, 
          chatName: activeChat.name,
          isGroup: false,
          callType: 'audio',
          isCaller: true,
          participants: [user.uid, receiverId]
        });

        if (callStatusUnsubRef.current) {
          callStatusUnsubRef.current();
        }

        callStatusUnsubRef.current = onSnapshot(doc(db, 'calls', callRef.id), (docSnapshot) => {
          const data = docSnapshot.data();
          if (data?.status === 'ended') {
            endCall();
          }
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `calls/${callRef.id}`);
        });
      }

      showNotification(`${isGroup ? 'Group' : 'Direct'} voice call started!`);
    } catch (err) {
      console.error('Failed to start voice call', err);
      handleFirestoreError(err, OperationType.CREATE, 'calls');
      showNotification('Failed to initiate voice call.');
    }
  };

  const joinGroupCall = async (groupCall: any) => {
    if (!user) return;
    try {
      let userStream: MediaStream;
      try {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          showNotification('Microphone not supported.');
          return;
        }
        userStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false
        });
      } catch (mediaErr) {
        console.warn('Microphone permission denied', mediaErr);
        showNotification('Could not access microphone.');
        return;
      }

      setStream(userStream);
      setIsMuted(false);

      const updated = Array.from(new Set([...(groupCall.participants || []), user.uid]));
      await updateDoc(doc(db, 'calls', groupCall.id), { participants: updated });

      setActiveCall({
        ...groupCall,
        participants: updated,
        isCaller: false
      });
      setActiveGroupCall(null);
      showNotification('Joined group voice call!');
    } catch (err) {
      console.error('Failed to join group call', err);
      showNotification('Could not join group voice call.');
    }
  };

  const toggleMute = () => {
    if (stream) {
      const audioTracks = stream.getAudioTracks();
      audioTracks.forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
      showNotification(!isMuted ? 'Microphone muted' : 'Microphone unmuted');
    }
  };

  const handleClearChat = async () => {
    if (!activeChat || !user) return;
    showNotification('Messages view cleared.');
    setMessages([]);
  };

  const getShareableGroupCode = async () => {
    if (!activeChat || !user || activeChat.type !== 'group') return;
    if (activeChat.groupCode && groupInviteChatId(activeChat.groupCode) === activeChat.id) {
      return activeChat.groupCode;
    }
    if (activeChat.createdBy !== user.uid) {
      showNotification('Ask the group owner to create a new invite.');
      return;
    }
    const code = makeGroupInvite(activeChat.id);
    await updateDoc(doc(db, 'chats', activeChat.id), { groupCode: code });
    return code;
  };

  const handleCopyGroupInvite = async () => {
    try {
      const code = await getShareableGroupCode();
      if (!code) return;
      await navigator.clipboard.writeText(window.location.origin + '/#join=' + code);
      showNotification('Group invite link copied.');
    } catch {
      showNotification('Could not copy the group invite.');
    }
  };

  const handleShowGroupInviteQr = async () => {
    try {
      const code = await getShareableGroupCode();
      if (code) setShowQR(code);
    } catch {
      showNotification('Could not open the group invite.');
    }
  };

  const handleLeaveGroup = async () => {
    if (!activeChat || !user || activeChat.type !== 'group') return;
    try {
      const updated = activeChat.participants.filter(p => p !== user.uid);
      if (!updated.length) {
        showNotification('This group needs at least one member. It will be removed when your ID expires.');
        return;
      }
      await updateDoc(doc(db, 'chats', activeChat.id), {
        participants: arrayRemove(user.uid),
        ...(activeChat.createdBy === user.uid && { createdBy: updated[0] }),
      });
      setActiveChat(null);
      setShowGroupInfo(false);
      showNotification(`Left group "${activeChat.name}"`);
    } catch (err) {
      console.error('Failed to leave group', err);
      showNotification('Failed to leave group.');
    }
  };

  const acceptCall = async () => {
    if (!incomingCall) return;
    try {
      let userStream: MediaStream;
      try {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          showNotification('Microphone is not supported in this environment.');
          return;
        }
        userStream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false 
        });
      } catch (mediaErr) {
        console.warn('Microphone permission denied or unavailable', mediaErr);
        showNotification('Could not access microphone. Please grant permissions.');
        return;
      }
      setStream(userStream);
      setIsMuted(false);
      await updateDoc(doc(db, 'calls', incomingCall.id), { status: 'active' });
      setActiveCall({ ...incomingCall, isCaller: false });
      setIncomingCall(null);
    } catch (err) {
      console.error('Failed to accept call', err);
      handleFirestoreError(err, OperationType.UPDATE, `calls/${incomingCall.id}`);
    }
  };

  const endCall = async () => {
    const callId = activeCall?.id || incomingCall?.id;
    if (callStatusUnsubRef.current) {
      callStatusUnsubRef.current();
      callStatusUnsubRef.current = null;
    }
    if (callId) {
      try {
        if (activeCall?.isGroup && user) {
          const remaining = (activeCall.participants || []).filter((p: string) => p !== user.uid);
          if (remaining.length === 0) {
            await updateDoc(doc(db, 'calls', callId), { status: 'ended', participants: [] });
          } else {
            await updateDoc(doc(db, 'calls', callId), { participants: remaining });
          }
        } else {
          await updateDoc(doc(db, 'calls', callId), { status: 'ended' });
        }
      } catch (err) {
        console.error('Failed to end call', err);
        handleFirestoreError(err, OperationType.UPDATE, `calls/${callId}`);
      }
    }
    if (peerRef.current) {
      try {
        if (!peerRef.current.destroyed) {
          peerRef.current.destroy();
        }
      } catch (e) {
        console.warn('Error destroying peer:', e);
      }
      peerRef.current = null;
    }
    if (stream) {
      try {
        stream.getTracks().forEach(track => track.stop());
      } catch (e) {
        console.warn('Error stopping stream tracks:', e);
      }
    }
    setStream(null);
    setActiveCall(null);
    setIncomingCall(null);
    showNotification('Voice call ended');
  };

  // Active voice call duration timer
  useEffect(() => {
    if (!activeCall) {
      setActiveCallSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setActiveCallSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeCall]);

  // WebRTC Peer connection with STUN configuration and direct Audio Output
  useEffect(() => {
    if (!activeCall || !stream) return;

    const callDoc = doc(db, 'calls', activeCall.id);
    let peer: any = null;

    try {
      peer = new Peer({ 
        initiator: activeCall.isCaller, 
        trickle: false, 
        stream,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
          ]
        }
      });
      peerRef.current = peer;

      peer.on('error', (err: any) => {
        console.warn('WebRTC peer error:', err);
      });

      peer.on('signal', async (data: any) => {
        try {
          const signalKey = activeCall.isCaller ? 'callerSignal' : 'receiverSignal';
          await updateDoc(callDoc, { [signalKey]: JSON.stringify(data) });
        } catch (e) {
          console.warn('Failed to send peer signal', e);
        }
      });

      peer.on('stream', (remoteStream: MediaStream) => {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(err => {
            console.warn('Auto-play audio blocked:', err);
          });
        }
      });
    } catch (e) {
      console.error('Failed to instantiate Peer:', e);
      return;
    }

    const appliedSignals = new Set<string>();

    const unsubscribe = onSnapshot(callDoc, (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();

      // If other party ended call
      if (data?.status === 'ended') {
        endCall();
        return;
      }

      const signalToReceive = activeCall.isCaller ? data?.receiverSignal : data?.callerSignal;
      if (signalToReceive && peer && !peer.destroyed && !appliedSignals.has(signalToReceive)) {
        appliedSignals.add(signalToReceive);
        try {
          peer.signal(JSON.parse(signalToReceive));
        } catch (e) {
          console.warn('Failed to parse or apply peer signal', e);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `calls/${activeCall.id}`);
    });

    return () => {
      unsubscribe();
      if (peer && !peer.destroyed) {
        try {
          peer.destroy();
        } catch (e) {
          console.warn('Peer destroy error during cleanup:', e);
        }
      }
      peerRef.current = null;
    };
  }, [activeCall?.id, stream]);

  const sessionHasExpired = Boolean(user?.expiresAt && Date.now() >= user.expiresAt);
  if (authLoading || sessionHasExpired) {
    return (
      <div className="h-full h-[100dvh] w-full overflow-hidden bg-[#111b21] flex flex-col items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col items-center text-center"
        >
          <div className="relative mb-6">
            <div className="w-20 h-20 rounded-full bg-[#00a884]/20 animate-ping absolute inset-0"></div>
            <div className="w-20 h-20 rounded-2xl bg-[#00a884] flex items-center justify-center shadow-lg shadow-[#00a884]/30 relative z-10">
              <MessageCircle className="w-10 h-10 text-white" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-[#e9edef] tracking-tight mb-2">Chat 120</h1>
          <div className="flex items-center gap-2 text-[#8696a0] text-sm">
            <div className="w-2 h-2 rounded-full bg-[#00a884] animate-pulse"></div>
            <span role="status">
              {sessionHasExpired ? 'Your session has expired.' : 'Connecting securely…'}
            </span>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return <NameEntryScreen onJoin={(newUser) => setUser(newUser)} onInstall={installApp} restoreError={restoreError} />;
  }

  return (
    <div className="w-full h-full min-h-0 flex-1 flex flex-col md:flex-row bg-[#111b21] overflow-hidden relative">
      {/* Sidebar */}
      <div className={cn(
        "w-full md:w-[400px] border-r border-[#3b4a54] flex flex-col transition-all h-full min-h-0 max-w-full shrink-0",
        activeChat ? "hidden md:flex" : "flex"
      )}>
        {/* Chat 120 Brand Header */}
        <div className="bg-[#111b21] px-4 py-2.5 flex items-center border-b border-[#2e3b43]/40 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-gradient-to-tr from-[#00a884] via-[#05cd99] to-[#25d366] flex items-center justify-center text-white shadow-md shadow-[#00a884]/25 shrink-0">
              <MessageCircle className="w-4 h-4 fill-current" />
            </div>
            <span className="text-white font-extrabold text-base tracking-tight select-none">Chat 120</span>
          </div>
        </div>

        {/* Header */}
        <div className="bg-[#202c33] px-4 py-3 flex justify-between items-center border-b border-[#2e3b43]/40">
          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowProfileModal(true)}
            className="flex items-center gap-3 hover:bg-[#2a3942] p-1.5 rounded-xl transition-colors text-left group"
            title="Edit profile & copy ID"
          >
            <div className="relative">
              <img 
                src={getAvatarUrl(user.uid, user.photoURL)} 
                className="w-10 h-10 rounded-full border-2 border-[#00a884] object-cover group-hover:ring-2 group-hover:ring-[#00a884]/50 transition" 
                alt="Profile" 
              />
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full border-2 border-[#202c33]"></span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[#e9edef] font-semibold text-sm truncate max-w-[170px] leading-tight group-hover:text-[#00a884] transition">{user.displayName}</span>
              <span className="text-[11px] text-[#00a884] font-medium mt-0.5 flex items-center gap-1">
                <span>Online · {user.isPublic ? 'Public' : 'Private'}</span>
              </span>
            </div>
          </motion.button>

          <div className="flex items-center gap-1 text-[#8696a0]">
            <motion.button 
              whileHover={{ scale: 1.1, color: "#00a884" }}
              whileTap={{ scale: 0.92 }}
              onClick={() => { loadActiveUsers(); setShowFindPeopleModal(true); }} 
              title="Find People by Name or ID" 
              className="p-2 hover:bg-[#2a3942] rounded-full transition-colors text-[#8696a0]"
            >
              <UserPlus className="w-5 h-5" />
            </motion.button>
            <motion.button 
              whileHover={{ scale: 1.1, color: "#e9edef" }}
              whileTap={{ scale: 0.92 }}
              onClick={() => { loadActiveUsers(); setIsCreatingGroup(true); setShowGroupModal(true); }} 
              title="Create New Group" 
              className="p-2 hover:bg-[#2a3942] rounded-full transition-colors text-[#8696a0]"
            >
              <Plus className="w-5 h-5" />
            </motion.button>
            <motion.button 
              whileHover={{ scale: 1.1, color: "#e9edef" }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setShowScanner(true)} 
              title="Scan QR Code" 
              className="p-2 hover:bg-[#2a3942] rounded-full transition-colors text-[#8696a0]"
            >
              <Scan className="w-5 h-5" />
            </motion.button>
            <motion.button 
              whileHover={{ scale: 1.1, color: "#ef4444" }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setShowDeleteAccountConfirm(true)} 
              title="End Session & Delete Account" 
              className="p-2 hover:bg-[#2a3942] rounded-full transition-colors text-[#8696a0]"
            >
              <LogOut className="w-5 h-5" />
            </motion.button>
          </div>
        </div>

        {isOffline && (
          <div className="bg-amber-600/90 text-white text-xs px-4 py-2 flex items-center justify-between shadow-sm animate-pulse">
            <span>Offline mode &mdash; checking connection...</span>
          </div>
        )}

        {!alertsDismissed && !notificationsEnabled && typeof Notification !== 'undefined' && (
          <div className="flex items-center gap-2 bg-[#153536] px-4 py-2 text-xs text-emerald-100">
            {Notification.permission === 'denied' ?
              <span>Allow notifications in Chrome site settings, then reload Chat120.</span> :
              <button type="button" className="text-left underline" onClick={toggleMessageNotifications}>
                Enable message alerts for this ID
              </button>}
            <button type="button" aria-label="Dismiss notification reminder" className="ml-auto p-1" onClick={() => setAlertsDismissed(true)}>✕</button>
          </div>
        )}

        {/* Search & Filter bar */}
        <div className="p-2.5 bg-[#111b21] space-y-2">
          <div className="bg-[#202c33] flex items-center gap-3 px-3.5 py-1.5 rounded-xl border border-transparent focus-within:border-[#00a884]/60 transition-all">
            <Search className="w-4 h-4 text-[#8696a0] shrink-0" />
            <input 
              type="text" 
              placeholder="Search people by name or chat" 
              className="bg-transparent border-none outline-none text-[#e9edef] text-sm w-full py-1 placeholder:text-[#8696a0]"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button 
                type="button" 
                onClick={() => setSearchQuery('')}
                className="text-[#8696a0] hover:text-[#e9edef] p-0.5 rounded-full transition"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Filter Tabs (All / Direct / Groups / Requests) */}
          {(() => {
            const incomingRequestsCount = chats.filter(c => needsChatApproval(c) && c.requestReceiverId === user.uid).length;
            return (
              <>
                <div className="flex items-center gap-1.5 px-0.5 overflow-x-auto no-scrollbar">
                  {(['all', 'direct', 'group', 'requests'] as const).map(tab => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setChatFilter(tab)}
                      className={cn(
                        "px-3 py-1 text-xs font-medium rounded-full transition-all capitalize select-none shrink-0 flex items-center gap-1",
                        chatFilter === tab 
                          ? "bg-[#00a884] text-white shadow-sm font-semibold" 
                          : "bg-[#202c33] text-[#8696a0] hover:text-[#e9edef] hover:bg-[#2a3942]"
                      )}
                    >
                      <span>{tab === 'all' ? 'All' : tab === 'direct' ? 'Direct' : tab === 'group' ? 'Groups' : 'Requests'}</span>
                      {tab === 'requests' && incomingRequestsCount > 0 && (
                        <span className={cn(
                          "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                          chatFilter === 'requests' ? "bg-white text-[#00a884]" : "bg-emerald-500 text-white animate-pulse"
                        )}>
                          {incomingRequestsCount}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {incomingRequestsCount > 0 && chatFilter !== 'requests' && (
                  <div 
                    onClick={() => setChatFilter('requests')}
                    className="mt-2 p-2 bg-emerald-950/40 hover:bg-emerald-950/60 border border-emerald-500/40 rounded-xl flex items-center justify-between text-xs text-emerald-300 cursor-pointer transition shadow-sm"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-pulse shrink-0" />
                      <span>{incomingRequestsCount} pending chat request{incomingRequestsCount > 1 ? 's' : ''}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-400 underline">View</span>
                  </div>
                )}

                {chats.length === 0 && !searchQuery && (
                  <div 
                    onClick={handleOpenSelfChat}
                    className="mt-2 p-2.5 bg-gradient-to-r from-[#00a884]/20 via-[#05cd99]/15 to-[#202c33] hover:from-[#00a884]/25 border border-[#00a884]/40 rounded-xl flex items-center justify-between text-xs text-white cursor-pointer transition shadow-sm"
                    title="Tap to open your personal chat box to test sending messages, code & voice notes"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[#00a884] flex items-center justify-center text-white shrink-0 shadow-sm">
                        <MessageCircle className="w-4 h-4 fill-current" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-white text-[12px] truncate">Open Chat Box & Notes</p>
                        <p className="text-[10px] text-[#8696a0] truncate">Tap to test messages, code & media</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-400 shrink-0 ml-2">Open →</span>
                  </div>
                )}
              </>
            );
          })()}
        </div>

        {/* Search Results: People Found on Chat 120 */}
        {searchQuery.trim() && (
          <div className="bg-[#182229] border-b border-[#2e3b43] p-2.5">
            <div className="flex items-center justify-between mb-1.5 px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00a884] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>People on Chat 120 ({searchedUsers.length})</span>
              </span>
              {isSearchingUsers && (
                <span className="w-3 h-3 border border-[#00a884] border-t-transparent rounded-full animate-spin"></span>
              )}
            </div>

            {searchedUsers.length > 0 ? (
              <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5 custom-scrollbar">
                {searchedUsers.map((su) => {
                  const existingChat = chats.find(c => c.type === 'dm' && c.participants.includes(su.uid));
                  const isPending = existingChat ? needsChatApproval(existingChat) : false;
                  const isSender = isPending && existingChat?.requestSenderId === user.uid;
                  const isReceiver = isPending && existingChat?.requestReceiverId === user.uid;
                  const isAccepted = existingChat && !needsChatApproval(existingChat);

                  const now = Date.now();
                  const timeLeft = su.expiresAt ? Math.max(0, Math.floor((su.expiresAt - now) / 60000)) : 120;
                  return (
                    <div key={su.uid} className="flex items-center justify-between p-2 rounded-xl bg-[#202c33] hover:bg-[#2a3942] transition">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img 
                          src={getAvatarUrl(su.uid, su.photoURL)} 
                          className="w-8 h-8 rounded-full object-cover shrink-0" 
                          alt={su.displayName} 
                          onError={(e) => { (e.currentTarget as HTMLImageElement).src = getAvatarUrl(su.uid); }} 
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#e9edef] truncate">{su.displayName}</p>
                          <p className="text-[10px] text-emerald-400 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                            <span>{su.expiresAt ? timeLeft + 'm left' : 'Permanent'}</span>
                          </p>
                        </div>
                      </div>
                      {isAccepted ? (
                        <button
                          onClick={() => handleStartDirectChat(su)}
                          className="px-2.5 py-1 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-lg transition shrink-0 flex items-center gap-1 shadow-sm"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Open</span>
                        </button>
                      ) : isSender && !su.isPublic ? (
                        <button
                          onClick={() => handleStartDirectChat(su)}
                          className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-xs font-semibold rounded-lg transition shrink-0 flex items-center gap-1"
                        >
                          <Clock className="w-3 h-3 animate-pulse" />
                          <span>Requested</span>
                        </button>
                      ) : isReceiver ? (
                        <button
                          onClick={() => handleStartDirectChat(su)}
                          className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold rounded-lg transition shrink-0 flex items-center gap-1 shadow-sm"
                        >
                          <Check className="w-3 h-3" />
                          <span>Respond</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStartDirectChat(su)}
                          className="px-2.5 py-1 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-lg transition shrink-0 flex items-center gap-1 shadow-sm"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>{su.isPublic ? 'Message' : 'Request'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : !isSearchingUsers ? (
              <div className="p-2 text-center text-[#8696a0] text-xs">
                No active users found matching "{searchQuery}".
              </div>
            ) : null}
          </div>
        )}

        {/* Chat List */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar overscroll-contain" style={{ WebkitOverflowScrolling: 'touch' }}>
          {chatsLoading ? (
            <div className="p-4 space-y-4">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="flex items-center gap-3 animate-pulse">
                  <div className="w-12 h-12 rounded-full bg-[#202c33]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-[#202c33] rounded w-2/3" />
                    <div className="h-3 bg-[#202c33] rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : (() => {
            const filteredChats = chats.filter(c => {
              if (chatFilter === 'requests') {
                return needsChatApproval(c) && c.requestReceiverId === user.uid;
              }
              if (chatFilter === 'direct' && c.type !== 'dm') return false;
              if (chatFilter === 'group' && c.type !== 'group') return false;
              const otherUid = c.participants.find(p => p !== user.uid);
              const dName = getChatDisplayName(c, user.uid, otherUid ? usersCache[otherUid]?.displayName : undefined);
              return dName.toLowerCase().includes(searchQuery.toLowerCase());
            });

            if (filteredChats.length === 0) {
              return (
                <div className="flex flex-col items-center justify-center h-full p-8 text-center select-none">
                  <div className="w-16 h-16 rounded-2xl bg-[#202c33] flex items-center justify-center text-[#00a884] mb-3 shadow-md">
                    <MessageCircle className="w-8 h-8" />
                  </div>
                  <h4 className="text-sm font-semibold text-[#e9edef] mb-1">
                    {searchQuery 
                      ? 'No matching chats' 
                      : chatFilter === 'requests'
                      ? 'No pending chat requests'
                      : chatFilter !== 'all' 
                      ? `No ${chatFilter} chats yet` 
                      : 'No conversations yet'}
                  </h4>
                  <p className="text-xs text-[#8696a0] max-w-xs mb-4">
                    {searchQuery 
                      ? 'Try searching a different name or start a new chat.' 
                      : chatFilter === 'requests'
                      ? 'When other users search for your name and request to chat, they will appear here for you to accept or decline.'
                      : 'Scan a friend\'s QR code or start a new group to begin messaging.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenSelfChat}
                      className="px-3.5 py-1.5 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-xl transition shadow flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 fill-current" />
                      <span>Open Chat Box</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { loadActiveUsers(); setShowFindPeopleModal(true); }}
                      className="px-3.5 py-1.5 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] text-xs font-medium rounded-xl transition border border-[#3b4a54] flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#00a884]" />
                      <span>Find People</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { loadActiveUsers(); setIsCreatingGroup(true); setShowGroupModal(true); }}
                      className="px-3.5 py-1.5 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] text-xs font-medium rounded-xl transition border border-[#3b4a54] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Group</span>
                    </button>
                  </div>
                </div>
              );
            }

            return filteredChats.map(chat => {
              const otherUid = chat.participants.find(p => p !== user.uid);
              return (
                <ChatItem 
                  key={chat.id} 
                  chat={chat} 
                  active={activeChat?.id === chat.id} 
                  onClick={() => setActiveChat(chat)}
                  currentUserId={user.uid}
                  cachedName={otherUid ? usersCache[otherUid]?.displayName : undefined}
                  cachedPhoto={otherUid ? usersCache[otherUid]?.photoURL : undefined}
                  onAcceptRequest={(cId) => handleAcceptChatRequest(cId)}
                  onDeclineRequest={(cId) => handleDeclineChatRequest(cId)}
                />
              );
            });
          })()}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className={cn(
        "flex-1 w-full min-w-0 max-w-full flex flex-col bg-[#0b141a] relative overflow-hidden h-full min-h-0",
        !activeChat ? "hidden md:flex items-center justify-center" : "flex"
      )}>
        {activeChat ? (
          <>
            {/* Active Group Call Banner */}
            {activeGroupCall && (
              <div className="bg-[#00a884] text-white px-4 py-2.5 flex items-center justify-between text-sm shadow-md animate-pulse z-20">
                <div className="flex items-center gap-2 font-medium">
                  <Phone className="w-4 h-4" />
                  <span>Group voice call in progress ({activeGroupCall.participants?.length || 1} connected)</span>
                </div>
                <button 
                  onClick={() => joinGroupCall(activeGroupCall)}
                  className="bg-[#111b21] hover:bg-black text-white px-4 py-1 rounded-full text-xs font-bold transition shadow"
                >
                  Join Voice Call
                </button>
              </div>
            )}

            {/* Selection Mode Header or Standard Chat Header */}
            {isSelectMode ? (
              <div className="bg-[#202c33] p-3 flex items-center justify-between shadow-md z-10 border-b border-[#00a884]/30">
                <div className="flex items-center gap-3 text-[#e9edef]">
                  <button 
                    onClick={() => { setIsSelectMode(false); setSelectedMessageIds([]); }} 
                    className="p-1.5 hover:bg-[#3b4a54]/50 rounded-full text-[#8696a0] hover:text-white transition"
                    title="Cancel selection"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <span className="font-semibold text-sm">{selectedMessageIds.length} selected</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedMessageIds.length === visibleMessages.length) {
                        setSelectedMessageIds([]);
                      } else {
                        setSelectedMessageIds(visibleMessages.map(m => m.id));
                      }
                    }}
                    className="text-xs text-[#00a884] hover:underline font-medium px-2 py-1"
                  >
                    {selectedMessageIds.length === visibleMessages.length ? 'Deselect all' : 'Select all'}
                  </button>
                  <button
                    type="button"
                    disabled={selectedMessageIds.length === 0}
                    onClick={() => setShowBatchDeleteModal(true)}
                    className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 disabled:opacity-40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border border-red-500/30"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete ({selectedMessageIds.length})</span>
                  </button>
                </div>
              </div>
            ) : (() => {
              const otherUid = activeChat.type === 'dm' ? activeChat.participants.find(p => p !== user.uid) : undefined;
              const isBlockedByMe = otherUid ? (user.blockedUsers?.includes(otherUid) || false) : false;
              const isChatPending = needsChatApproval(activeChat);
              const isRequestReceiver = isChatPending && activeChat.requestReceiverId === user.uid;
              const isRequestSender = isChatPending && activeChat.requestSenderId === user.uid;

              const headerDisplayName = getChatDisplayName(activeChat, user.uid, otherUid ? usersCache[otherUid]?.displayName : undefined);
              const headerAvatarUrl = getChatAvatar(activeChat, user.uid, otherUid ? usersCache[otherUid]?.photoURL : undefined);

              return (
                <div className="bg-[#202c33] p-2.5 sm:p-3 flex items-center justify-between shadow-md z-20 sticky top-0 w-full min-w-0 max-w-full shrink-0 border-b border-[#2e3b43]/40">
                  <div 
                    onClick={() => {
                      if (activeChat.type === 'dm' && otherUid) {
                        setContactProfileModalUser({ 
                          uid: otherUid, 
                          displayName: headerDisplayName, 
                          photoURL: headerAvatarUrl 
                        });
                      } else {
                        setShowGroupInfo(true);
                      }
                    }}
                    className="flex items-center gap-2 sm:gap-3 cursor-pointer hover:opacity-90 transition group min-w-0 flex-1 mr-2"
                    title={activeChat.type === 'dm' ? "Click to view profile & options" : "Click to view group info"}
                  >
                    <button 
                      onClick={(e) => { e.stopPropagation(); setActiveChat(null); }} 
                      className="md:hidden p-1.5 -ml-1 text-[#8696a0] hover:text-[#e9edef] rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 transition"
                      title="Back to chats"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="relative shrink-0">
                      <img 
                        src={headerAvatarUrl} 
                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover bg-[#3b4a54] border border-white/10 group-hover:ring-2 group-hover:ring-[#00a884] transition" 
                        alt={headerDisplayName}
                        onError={(e) => {
                          if (activeChat.type === 'group') {
                            (e.currentTarget as HTMLImageElement).src = createGroupSvgDataUri(activeChat.id, activeChat.name);
                          } else {
                            (e.currentTarget as HTMLImageElement).src = getAvatarUrl(otherUid || user.uid);
                          }
                        }}
                      />
                      {isBlockedByMe && (
                        <div className="absolute -bottom-1 -right-1 bg-red-500 rounded-full p-0.5" title="You blocked this contact">
                          <Ban className="w-3 h-3 text-white" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="text-[#e9edef] font-medium leading-tight group-hover:text-[#00a884] transition truncate text-sm sm:text-base">{headerDisplayName}</h3>
                        {isBlockedByMe && <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.2 rounded font-medium shrink-0">Blocked</span>}
                        {isRequestReceiver && <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.2 rounded font-medium shrink-0">Incoming Request</span>}
                        {isRequestSender && <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.2 rounded font-medium shrink-0">Request Pending</span>}
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <p className="text-[#8696a0] text-[11px] sm:text-xs truncate flex items-center gap-1">
                          <span className="text-[#00a884] text-[10px]">🔒</span>
                          <span>
                            {activeChat.type === 'group' 
                              ? `${activeChat.participants.length} members • E2EE` 
                              : isBlockedByMe 
                              ? 'Blocked contact • Tap to unblock' 
                              : isRequestReceiver 
                              ? 'Pending request • Tap to accept' 
                              : isRequestSender 
                              ? 'Request sent • Waiting for approval' 
                              : 'online'}
                          </span>
                        </p>
                        <button
                          type="button"
                          disabled={!user.isPublic || !user.expiresAt || isChatPending || (activeChat.type === 'group' && activeChat.createdBy !== user.uid)}
                          onClick={(e) => { e.stopPropagation(); setShowDisappearingModal(true); }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] bg-[#00a884]/15 hover:bg-[#00a884]/25 text-[#00a884] border border-[#00a884]/30 transition shrink-0"
                          title="Change disappearing messages timer"
                        >
                          <Clock className="w-2.5 h-2.5" />
                          <span>
                            {activeChatDisappearingMs !== null
                              ? (DISAPPEARING_MESSAGE_OPTIONS.find(o => o.ms === activeChatDisappearingMs)?.label.replace(' (Instant Burner)', '').replace(' (Ephemeral)', '').replace(' (Default)', '') || 'Custom')
                              : 'Off'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-2 text-[#8696a0] shrink-0">
                    {/* Voice-only calling button */}
                    <button 
                      onClick={startVoiceCall} 
                      title={isBlockedByMe ? "Cannot call a blocked contact" : isChatPending ? "Voice calls available once request is accepted" : "Start voice call"} 
                      disabled={isBlockedByMe || isChatPending || activeChat.archived}
                      className={cn(
                        "p-2 sm:p-2.5 rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center transition",
                        (isBlockedByMe || isChatPending) ? "opacity-30 cursor-not-allowed" : "hover:text-[#00a884] hover:bg-[#3b4a54]/50 text-[#8696a0]"
                      )}
                    >
                      <Phone className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={() => void handleShowGroupInviteQr()}
                      title="Chat QR" 
                      className="hover:text-[#e9edef] p-2 sm:p-2.5 hover:bg-[#3b4a54]/50 rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center transition"
                    >
                      <QrCode className="w-5 h-5" />
                    </button>
                    
                    {/* Three Dots Menu */}
                    <div className="relative">
                      <button 
                        onClick={() => setShowChatMenu(!showChatMenu)} 
                        title="More options" 
                        className="p-2 sm:p-2.5 hover:bg-[#3b4a54]/50 rounded-full hover:text-[#e9edef] min-w-[36px] min-h-[36px] flex items-center justify-center transition"
                      >
                        <MoreVertical className="w-5 h-5" />
                      </button>

                      {showChatMenu && (
                        <div className="absolute right-0 top-10 w-56 bg-[#202c33] rounded-xl shadow-2xl border border-[#3b4a54] py-1.5 z-50 text-sm">
                          <button 
                            onClick={() => { 
                              if (activeChat.type === 'dm' && otherUid) {
                                setContactProfileModalUser({ 
                                  uid: otherUid, 
                                  displayName: headerDisplayName, 
                                  photoURL: headerAvatarUrl 
                                });
                              } else {
                                setShowGroupInfo(true); 
                              }
                              setShowChatMenu(false); 
                            }}
                            className="w-full px-4 py-2.5 text-left text-[#e9edef] hover:bg-[#111b21] flex items-center gap-2.5 transition"
                          >
                            <Info className="w-4 h-4 text-[#00a884]" />
                            <span>{activeChat.type === 'group' ? 'Group info' : 'Contact profile'}</span>
                          </button>

                          {/* Disappearing messages timer action */}
                          <button 
                            disabled={!user.isPublic || !user.expiresAt || isChatPending || (activeChat.type === 'group' && activeChat.createdBy !== user.uid)}
                            onClick={() => { setShowDisappearingModal(true); setShowChatMenu(false); }}
                            className="w-full px-4 py-2.5 text-left text-[#e9edef] hover:bg-[#111b21] flex items-center gap-2.5 transition"
                          >
                            <Clock className="w-4 h-4 text-[#00a884]" />
                            <div className="flex-1 min-w-0">
                              <span className="block text-xs font-medium">Disappearing messages</span>
                              <span className="text-[10px] text-[#8696a0] block truncate">
                                {activeChatDisappearingMs !== null 
                                  ? (DISAPPEARING_MESSAGE_OPTIONS.find(o => o.ms === activeChatDisappearingMs)?.label || 'Active')
                                  : 'Off'}
                              </span>
                            </div>
                          </button>

                          <button 
                            onClick={() => { setIsSelectMode(true); setShowChatMenu(false); }}
                            className="w-full px-4 py-2.5 text-left text-[#e9edef] hover:bg-[#111b21] flex items-center gap-2.5 transition"
                          >
                            <CheckSquare className="w-4 h-4 text-[#00a884]" />
                            <span>Select messages...</span>
                          </button>

                          {activeChat.type === 'group' && (
                            <button 
                              onClick={() => { handleCopyGroupInvite(); setShowChatMenu(false); }}
                              className="w-full px-4 py-2.5 text-left text-[#e9edef] hover:bg-[#111b21] flex items-center gap-2.5 transition"
                            >
                              <Share2 className="w-4 h-4 text-[#00a884]" />
                              <span>Copy invite link</span>
                            </button>
                          )}

                          <button 
                            onClick={() => { void handleShowGroupInviteQr(); setShowChatMenu(false); }}
                            className="w-full px-4 py-2.5 text-left text-[#e9edef] hover:bg-[#111b21] flex items-center gap-2.5 transition"
                          >
                            <QrCode className="w-4 h-4 text-[#00a884]" />
                            <span>Show QR Code</span>
                          </button>

                          <button 
                            onClick={() => { setShowClearChatModal(true); setShowChatMenu(false); }}
                            className="w-full px-4 py-2.5 text-left text-[#e9edef] hover:bg-[#111b21] flex items-center gap-2.5 transition"
                          >
                            <Trash2 className="w-4 h-4 text-[#8696a0]" />
                            <span>Clear chat...</span>
                          </button>

                          {activeChat.type === 'dm' && otherUid && (
                            <button 
                              onClick={() => { handleToggleBlock(otherUid); setShowChatMenu(false); }}
                              className="w-full px-4 py-2.5 text-left text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 transition border-t border-[#3b4a54]/50"
                            >
                              <Ban className="w-4 h-4 text-red-400" />
                              <span>{isBlockedByMe ? 'Unblock contact' : 'Block contact'}</span>
                            </button>
                          )}

                          {activeChat.type === 'group' && (
                            <button 
                              onClick={() => { handleLeaveGroup(); setShowChatMenu(false); }}
                              className="w-full px-4 py-2.5 text-left text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 transition border-t border-[#3b4a54]/50"
                            >
                              <LogOut className="w-4 h-4 text-red-400" />
                              <span>Exit group</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Messages Area - WhatsApp style fluid scrolling with Office Drag & Drop */}
            <div 
              ref={chatContainerRef}
              onScroll={handleChatScroll}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  const syntheticEvent = {
                    target: { files: e.dataTransfer.files, value: '' }
                  } as unknown as React.ChangeEvent<HTMLInputElement>;
                  handleFileUpload(syntheticEvent, 'doc');
                }
              }}
              className="flex-1 w-full min-w-0 min-h-0 max-w-full overflow-y-auto overflow-x-hidden p-2.5 sm:p-4 chat-wallpaper custom-scrollbar overscroll-contain relative"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {/* Drag and drop overlay for Office documents and media */}
              {isDragOver && (
                <div className="absolute inset-0 z-40 bg-[#0b141a]/90 backdrop-blur-sm border-2 border-dashed border-[#00a884] rounded-2xl flex flex-col items-center justify-center p-6 pointer-events-none m-2">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-[#107c41]/20 flex items-center justify-center text-[#107c41]">
                      <OfficeIcon category="excel" className="w-6 h-6" />
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#c43e1c]/20 flex items-center justify-center text-[#c43e1c]">
                      <OfficeIcon category="powerpoint" className="w-6 h-6" />
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#185abd]/20 flex items-center justify-center text-[#185abd]">
                      <OfficeIcon category="word" className="w-6 h-6" />
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#e5252a]/20 flex items-center justify-center text-[#e5252a]">
                      <OfficeIcon category="pdf" className="w-6 h-6" />
                    </div>
                  </div>
                  <p className="text-base font-semibold text-[#e9edef] mb-1">Drop Office Documents & Files Here</p>
                  <p className="text-xs text-[#8696a0]">Excel, PowerPoint, Word, PDFs, CSV, text, and media supported</p>
                </div>
              )}

              <div className="flex flex-col min-h-full w-full min-w-0 max-w-full">
                {/* 1-Hour Disappearing Message Notice */}
                <div className="flex justify-center mb-3">
                  <div className="bg-[#182229]/90 border border-[#00a884]/30 rounded-xl px-3.5 py-1.5 text-center text-xs text-[#8696a0] max-w-md shadow-sm backdrop-blur-sm select-none">
                    <span className="text-[#00a884] font-semibold">⏱️ Disappearing Messages:</span> Messages and files use a two-hour timer by default.
                  </div>
                </div>

                {visibleMessages.length === 0 && (() => {
                  const otherUid = activeChat.type === 'dm' ? activeChat.participants.find(p => p !== user.uid) : undefined;
                  const isChatPending = needsChatApproval(activeChat);
                  const isRequestReceiver = isChatPending && activeChat.approvalVersion === 1 && activeChat.requestReceiverId === user.uid;
                  const isRequestSender = isChatPending && activeChat.approvalVersion === 1 && activeChat.requestSenderId === user.uid;
                  const headerDisplayName = getChatDisplayName(activeChat, user.uid, otherUid ? usersCache[otherUid]?.displayName : undefined);
                  const headerAvatarUrl = getChatAvatar(activeChat, user.uid, otherUid ? usersCache[otherUid]?.photoURL : undefined);

                  if (isRequestReceiver) {
                    return (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex flex-col items-center justify-center my-auto py-8 text-center select-none max-w-sm mx-auto px-4"
                      >
                        <div className="relative mb-3">
                          <img 
                            src={headerAvatarUrl} 
                            className="w-20 h-20 rounded-full object-cover border-2 border-emerald-500 shadow-xl" 
                            alt={headerDisplayName} 
                          />
                          <span className="absolute bottom-0 right-0 p-1.5 bg-emerald-500 text-white rounded-full shadow-md">
                            <Sparkles className="w-4 h-4" />
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-[#e9edef] mb-1">{headerDisplayName} wants to chat!</h3>
                        <p className="text-xs text-[#8696a0] leading-relaxed mb-5">
                          Accept this chat request to exchange messages, voice notes, code snippets, and voice calls.
                        </p>
                        <div className="flex items-center gap-2.5 w-full justify-center">
                          <button
                            type="button"
                            onClick={() => handleAcceptChatRequest(activeChat.id)}
                            className="flex-1 py-2.5 px-4 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 shadow-md"
                          >
                            <Check className="w-4 h-4" />
                            <span>Accept Request</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeclineChatRequest(activeChat.id)}
                            className="py-2.5 px-4 bg-[#202c33] hover:bg-red-500/20 text-[#8696a0] hover:text-red-400 text-xs font-semibold rounded-xl border border-[#3b4a54] transition flex items-center justify-center gap-1.5"
                          >
                            <X className="w-4 h-4" />
                            <span>Decline</span>
                          </button>
                        </div>
                      </motion.div>
                    );
                  }

                  if (isRequestSender) {
                    return (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex flex-col items-center justify-center my-auto py-8 text-center select-none max-w-sm mx-auto px-4"
                      >
                        <div className="w-16 h-16 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mb-3 shadow-inner">
                          <Clock className="w-8 h-8 animate-pulse" />
                        </div>
                        <h3 className="text-lg font-bold text-[#e9edef] mb-1">Chat Request Sent</h3>
                        <p className="text-xs text-[#8696a0] leading-relaxed mb-5">
                          Waiting for <span className="text-[#e9edef] font-semibold">{headerDisplayName}</span> to accept your chat request. Once accepted, you can chat freely.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCancelChatRequest(activeChat.id)}
                          className="px-4 py-2 bg-[#202c33] hover:bg-red-500/20 text-[#8696a0] hover:text-red-400 text-xs font-semibold rounded-xl border border-[#3b4a54] transition shadow-sm"
                        >
                          Cancel Request
                        </button>
                      </motion.div>
                    );
                  }

                  return (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex-1 flex flex-col items-center justify-center my-auto py-8 text-center select-none"
                    >
                      <div className="w-16 h-16 rounded-3xl bg-[#202c33]/80 border border-[#3b4a54]/50 text-[#00a884] flex items-center justify-center mb-3 shadow-inner">
                        <MessageCircle className="w-8 h-8" />
                      </div>
                      <p className="text-[#e9edef] font-semibold text-sm mb-1">No messages here yet</p>
                      <p className="text-[#8696a0] text-xs max-w-xs leading-relaxed">
                        Say hello, share a voice note, or drop code snippets.
                      </p>
                    </motion.div>
                  );
                })()}

                {visibleMessages.map((msg, idx) => {
                  const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                  const currentDatePill = formatDatePill(msg.createdAt);
                  const prevDatePill = prevMsg ? formatDatePill(prevMsg.createdAt) : null;
                  const showDateHeader = idx === 0 || currentDatePill !== prevDatePill;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateHeader && (
                        <div className="flex justify-center my-2.5 sticky top-1 z-10 pointer-events-none">
                          <span className="bg-[#182229]/95 text-[#8696a0] text-[11px] font-semibold px-3 py-1 rounded-lg shadow-sm border border-[#222e35]/80 backdrop-blur-md pointer-events-auto select-none uppercase tracking-wider">
                            {currentDatePill}
                          </span>
                        </div>
                      )}
                      <MessageBubble 
                        message={msg} 
                        isOwn={msg.senderId === user.uid} 
                        receipt={receiptStatus(msg.createdAt, activeChat.participants.filter(uid => uid !== user.uid), activeChat.deliveredThrough, activeChat.readThrough)}
                        onImageClick={(url) => setLightboxImage(url)}
                        onOpenFullscreenCode={(codeData) => setFullscreenCodeData(codeData)}
                        onOpenSpreadsheet={(fileName, sheets, downloadUrl) => setOfficeSpreadsheetData({ fileName, sheets, downloadUrl })}
                        onOpenTextDoc={(fileName, textContent, downloadUrl) => setOfficeTextData({ fileName, textContent, downloadUrl })}
                        onOpenDocDetails={(fileName, fileSize, downloadUrl, onPreviewSpreadsheet) => {
                          setOfficeDocDetails({ fileName, fileSize, downloadUrl, onPreviewSpreadsheet });
                        }}
                        onReact={(msgId, emoji) => handleToggleReaction(msgId, emoji)}
                        onTogglePin={(msgId, currentPin) => handleTogglePin(msgId, currentPin)}
                        onDeleteMessage={(msg) => setDeleteConfirmMessage(msg)}
                        currentUserId={user.uid}
                        isSelectMode={isSelectMode}
                        isSelected={selectedMessageIds.includes(msg.id)}
                        onToggleSelect={(msgId) => {
                          setSelectedMessageIds(prev => 
                            prev.includes(msgId) ? prev.filter(id => id !== msgId) : [...prev, msgId]
                          );
                        }}
                      />
                    </React.Fragment>
                  );
                })}

                {/* Active Media Uploads in current chat stream (WhatsApp-style instant optimistic preview with circular progress & cancel) */}
                {pendingUploads.map(uploadItem => (
                  <div key={uploadItem.id} className="flex mb-3.5 justify-end">
                    <div className="w-fit max-w-[94%] sm:max-w-[85%] md:max-w-[75%] min-w-0 overflow-hidden break-words p-2 sm:p-2.5 rounded-2xl shadow-md relative bg-[#005c4b] text-[#e9edef] rounded-tr-none">
                      <MessageUploadingMedia 
                        item={uploadItem}
                        onCancel={handleCancelUpload}
                        onRetry={handleRetryUpload}
                      />
                      {uploadItem.fileType === 'file' && getOfficeFileInfo(uploadItem.fileName).isSpreadsheet && (
                        <button
                          type="button"
                          onClick={() => handlePreviewOutgoingSpreadsheet(uploadItem)}
                          disabled={loadingUploadPreviewId !== null}
                          className="rounded-lg bg-[#202c33] px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-[#2a3942] disabled:opacity-50"
                        >
                          {loadingUploadPreviewId === uploadItem.id ? 'Loading preview…' : 'Preview spreadsheet'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                <div ref={messagesEndRef} />
              </div>

              {/* Floating WhatsApp-Style Scroll To Bottom Button */}
              <AnimatePresence>
                {showScrollToBottom && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.8, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8, y: 10 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => scrollToBottom(true)}
                    className="fixed sm:absolute bottom-20 right-4 sm:right-6 z-30 w-10 h-10 rounded-full bg-[#202c33]/95 hover:bg-[#2a3942] active:scale-95 text-[#8696a0] hover:text-[#00a884] border border-[#3b4a54] shadow-2xl flex items-center justify-center transition-all cursor-pointer group backdrop-blur-sm"
                    title="Scroll to latest messages"
                  >
                    <ChevronDown className="w-5 h-5 group-hover:translate-y-0.5 transition-transform" />
                    {unreadWhileScrolled > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 bg-[#00a884] text-[#111b21] font-bold text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shadow-lg border border-[#202c33] animate-pulse">
                        {unreadWhileScrolled}
                      </span>
                    )}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Input Area (or Request Actions or Blocked Banner) */}
            {(() => {
              const otherUid = activeChat.type === 'dm' ? activeChat.participants.find(p => p !== user.uid) : undefined;
              const isBlockedByMe = otherUid ? (user.blockedUsers?.includes(otherUid) || false) : false;
              const isChatPending = needsChatApproval(activeChat);
              const isRequestReceiver = isChatPending && activeChat.requestReceiverId === user.uid;
              const isRequestSender = isChatPending && activeChat.requestSenderId === user.uid;
              const headerDisplayName = getChatDisplayName(activeChat, user.uid, otherUid ? usersCache[otherUid]?.displayName : undefined);

              if (activeChat.archived) return <p className="bg-[#202c33] p-4 text-sm text-[#8696a0]">Archived chat. Your saved messages and files are still available.</p>;

              if (isBlockedByMe && otherUid) {
                return (
                  <div className="bg-[#202c33] p-3 sm:p-4 flex items-center justify-between border-t border-red-500/30 gap-2 shrink-0 sticky bottom-0 z-30 pb-[max(0.75rem,env(safe-area-inset-bottom))] w-full min-w-0">
                    <div className="flex items-center gap-2 text-red-400 text-xs sm:text-sm min-w-0">
                      <Ban className="w-5 h-5 shrink-0" />
                      <span className="truncate sm:whitespace-normal">You have blocked this contact. Unblock to send messages or make calls.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBlock(otherUid)}
                      className="px-3.5 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-300 font-semibold rounded-xl border border-red-500/30 text-xs transition shrink-0"
                    >
                      Unblock
                    </button>
                  </div>
                );
              }

              if (isChatPending && activeChat.approvalVersion !== 1) {
                return (
                  <p className="bg-[#202c33] p-4 text-sm text-[#e9edef]">
                    This older chat needs a new request. Both people need a current Chat120 ID.
                  </p>
                );
              }

              if (isRequestReceiver && otherUid) {
                return (
                  <div className="bg-[#202c33] p-3 sm:p-4 flex items-center justify-between border-t border-emerald-500/30 gap-3 shrink-0 sticky bottom-0 z-30 pb-[max(0.75rem,env(safe-area-inset-bottom))] w-full min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span className="text-xs sm:text-sm text-[#e9edef] truncate">
                        <strong className="text-white">{headerDisplayName}</strong> sent you a chat request
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAcceptChatRequest(activeChat.id)}
                        className="px-3.5 py-1.5 bg-[#00a884] hover:bg-[#008f6f] text-white font-semibold rounded-xl text-xs transition shadow-sm flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineChatRequest(activeChat.id)}
                        className="px-3.5 py-1.5 bg-[#111b21] hover:bg-red-500/20 text-[#8696a0] hover:text-red-400 font-semibold rounded-xl text-xs border border-[#3b4a54] transition"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              }

              if (isRequestSender && otherUid) {
                return (
                  <div className="bg-[#202c33] p-3 sm:p-4 flex items-center justify-between border-t border-amber-500/30 gap-3 shrink-0 sticky bottom-0 z-30 pb-[max(0.75rem,env(safe-area-inset-bottom))] w-full min-w-0">
                    <div className="flex items-center gap-2 text-amber-300 text-xs sm:text-sm min-w-0">
                      <Clock className="w-5 h-5 text-amber-400 shrink-0 animate-pulse" />
                      <span className="truncate">Waiting for {headerDisplayName} to accept your request before messaging...</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelChatRequest(activeChat.id)}
                      className="px-3 py-1.5 bg-[#111b21] hover:bg-red-500/20 text-[#8696a0] hover:text-red-400 font-semibold rounded-xl text-xs border border-[#3b4a54] transition shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                );
              }

              if (isChatPending) return null;

              if (isRecordingVoiceNote) {
                return (
                  <div className="bg-[#202c33] p-2.5 flex items-center border-t border-[#2e3b43]/50 shrink-0 sticky bottom-0 z-30 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
                    <VoiceNoteRecorder 
                      onSend={handleSendVoiceNote}
                      onCancel={() => setIsRecordingVoiceNote(false)}
                      showNotification={showNotification}
                    />
                  </div>
                );
              }

              return (
                <div className="bg-[#202c33] p-2.5 sm:p-3 flex flex-col gap-2 relative border-t border-[#2e3b43]/50 shrink-0 sticky bottom-0 z-30 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
                  {/* Quick Emoji Tray */}
                  <AnimatePresence>
                    {showEmojiTray && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        className="bg-[#182229]/95 backdrop-blur-md border border-[#3b4a54] rounded-2xl p-2 flex items-center gap-1.5 overflow-x-auto custom-scrollbar shadow-xl select-none"
                      >
                        {['😀', '😂', '🔥', '❤️', '👍', '🎉', '✨', '🚀', '👋', '💯', '🙌', '😍', '💡', '😎', '👏', '🙏'].map(emoji => (
                          <motion.button
                            key={emoji}
                            whileHover={{ scale: 1.25 }}
                            whileTap={{ scale: 0.95 }}
                            type="button"
                            onClick={() => {
                              setNewMessage(prev => prev + emoji);
                            }}
                            className="p-1.5 text-lg hover:bg-[#202c33] rounded-lg transition"
                          >
                            {emoji}
                          </motion.button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex items-center gap-2">
                    {/* Emoji toggle button */}
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      type="button"
                      onClick={() => setShowEmojiTray(!showEmojiTray)}
                      className={cn(
                        "p-2 rounded-full transition-colors",
                        showEmojiTray ? "text-[#00a884] bg-[#2a3942]" : "text-[#8696a0] hover:text-[#e9edef]"
                      )}
                      title="Quick emojis"
                    >
                      <Smile className="w-5 h-5" />
                    </motion.button>

                    {/* Attachment options dropdown */}
                    <div className="relative">
                      <motion.button 
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={() => setShowAttachMenu(!showAttachMenu)}
                        className={cn(
                          "p-2 rounded-full transition-colors",
                          showAttachMenu ? "bg-[#3b4a54] text-[#00a884]" : "text-[#8696a0] hover:text-[#e9edef]"
                        )}
                        title="Attach media or document"
                      >
                        <Paperclip className="w-5 h-5" />
                      </motion.button>

                      <AnimatePresence>
                        {showAttachMenu && (
                          <motion.div 
                            initial={{ opacity: 0, y: 15, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 15, scale: 0.95 }}
                            transition={{ duration: 0.15 }}
                            className="absolute bottom-14 left-0 bg-[#202c33] rounded-2xl shadow-2xl border border-[#3b4a54] p-2 flex flex-col gap-1 z-50 w-64 text-sm backdrop-blur-md"
                          >
                            <label className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#111b21] cursor-pointer text-[#e9edef] transition group">
                              <div className="w-8 h-8 rounded-lg bg-[#107c41]/20 text-[#107c41] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <OfficeIcon category="excel" className="w-4 h-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="font-medium text-[13px] block">Excel & Spreadsheets</span>
                                <span className="text-[10px] text-[#8696a0] block truncate">.xlsx, .xls, .csv, .tsv, .ods</span>
                              </div>
                              <input 
                                type="file" 
                                className="hidden" 
                                accept=".xlsx,.xls,.csv,.tsv,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" 
                                multiple
                                onChange={(e) => handleFileUpload(e, 'doc')}
                              />
                            </label>

                            <label className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#111b21] cursor-pointer text-[#e9edef] transition group">
                              <div className="w-8 h-8 rounded-lg bg-[#c43e1c]/20 text-[#c43e1c] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <OfficeIcon category="powerpoint" className="w-4 h-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="font-medium text-[13px] block">PowerPoint & Slides</span>
                                <span className="text-[10px] text-[#8696a0] block truncate">.pptx, .ppt, .pps, .key, .odp</span>
                              </div>
                              <input 
                                type="file" 
                                className="hidden" 
                                accept=".pptx,.ppt,.pps,.key,.odp,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint" 
                                multiple
                                onChange={(e) => handleFileUpload(e, 'doc')}
                              />
                            </label>

                            <label className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#111b21] cursor-pointer text-[#e9edef] transition group">
                              <div className="w-8 h-8 rounded-lg bg-[#185abd]/20 text-[#185abd] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <OfficeIcon category="word" className="w-4 h-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="font-medium text-[13px] block">Word & PDF Docs</span>
                                <span className="text-[10px] text-[#8696a0] block truncate">.docx, .doc, .pdf, .rtf, .txt</span>
                              </div>
                              <input 
                                type="file" 
                                className="hidden" 
                                accept=".docx,.doc,.rtf,.odt,.pdf,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/pdf,text/plain" 
                                multiple
                                onChange={(e) => handleFileUpload(e, 'doc')}
                              />
                            </label>

                            <div className="h-px bg-white/10 my-0.5" />

                            <label className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#111b21] cursor-pointer text-[#e9edef] transition group">
                              <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                              <span className="font-medium text-[13px] flex-1">Photos & Videos</span>
                              <input 
                                type="file" 
                                className="hidden" 
                                accept="image/*,video/*" 
                                multiple
                                onChange={(e) => handleFileUpload(e, 'media')}
                              />
                            </label>

                            <label className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#111b21] cursor-pointer text-[#e9edef] transition group">
                              <div className="w-8 h-8 rounded-lg bg-[#0284c7]/20 text-[#0284c7] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <FileText className="w-4 h-4" />
                              </div>
                              <span className="font-medium text-[13px] flex-1">All Files & Archives</span>
                              <input 
                                type="file" 
                                className="hidden" 
                                accept="*/*" 
                                multiple
                                onChange={(e) => handleFileUpload(e, 'doc')}
                              />
                            </label>

                            <label className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#111b21] cursor-pointer text-[#e9edef] transition group">
                              <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <Camera className="w-4 h-4" />
                              </div>
                              <span className="font-medium text-[13px] flex-1">Camera</span>
                              <input 
                                type="file" 
                                className="hidden" 
                                accept="image/*" 
                                capture="environment" 
                                onChange={(e) => handleFileUpload(e, 'camera')}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                setShowAttachMenu(false);
                                setShowCodeModal(true);
                              }}
                              className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#111b21] cursor-pointer text-[#e9edef] transition text-left group"
                            >
                              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <Code className="w-4 h-4" />
                              </div>
                              <span className="font-medium text-[13px] flex-1">Code Snippet</span>
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Quick Code Share Button */}
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      type="button"
                      onClick={() => setShowCodeModal(true)}
                      className="p-2 text-[#8696a0] hover:text-[#00a884] rounded-full transition-colors hidden sm:flex"
                      title="Share code snippet (10,000+ lines)"
                    >
                      <Code className="w-5 h-5" />
                    </motion.button>

                    <form onSubmit={handleSendMessage} className="flex-1 flex items-center gap-2">
                      <div className="flex-1 bg-[#2a3942] rounded-xl px-4 py-2 border border-transparent focus-within:border-[#00a884]/60 transition-all flex items-center">
                        <input 
                          type="text" 
                          placeholder="Type a message" 
                          className="w-full bg-transparent border-none outline-none text-[#e9edef] text-sm placeholder:text-[#8696a0]"
                          value={newMessage}
                          onChange={(e) => setNewMessage(e.target.value)}
                          onPaste={handleInputPaste}
                        />
                      </div>

                      <AnimatePresence mode="wait">
                        {newMessage.trim() ? (
                          <motion.button 
                            key="send-btn"
                            initial={{ scale: 0.7, rotate: -20 }}
                            animate={{ scale: 1, rotate: 0 }}
                            exit={{ scale: 0.7, rotate: 20 }}
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.92 }}
                            type="submit" 
                            className="p-2.5 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-full shadow-md shadow-[#00a884]/25 transition flex items-center justify-center shrink-0"
                            title="Send message"
                          >
                            <Send className="w-5 h-5" />
                          </motion.button>
                        ) : (
                          <motion.button
                            key="mic-btn"
                            initial={{ scale: 0.7 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0.7 }}
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.92 }}
                            type="button"
                            onClick={() => setIsRecordingVoiceNote(true)}
                            className="p-2.5 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-full shadow-md shadow-[#00a884]/25 transition flex items-center justify-center shrink-0"
                            title="Record voice note"
                          >
                            <Mic className="w-5 h-5" />
                          </motion.button>
                        )}
                      </AnimatePresence>
                    </form>
                  </div>
                </div>
              );
            })()}
          </>
        ) : (
          <div className="text-center p-6 max-w-lg mx-auto flex flex-col items-center justify-center select-none my-auto">
            <motion.div 
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
              className="relative mb-4"
            >
              <div className="w-20 h-20 rounded-3xl bg-[#00a884]/20 animate-pulse absolute inset-0 blur-xl"></div>
              <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-[#00a884] to-[#008f6f] flex items-center justify-center shadow-2xl shadow-[#00a884]/30 relative z-10 border border-emerald-400/30">
                <MessageCircle className="w-10 h-10 text-white" />
              </div>
            </motion.div>

            <h2 className="text-xl sm:text-2xl font-bold text-[#e9edef] tracking-tight mb-1.5">
              Chat 120 Secure Messaging
            </h2>
            <p className="text-[#8696a0] text-xs sm:text-sm leading-relaxed mb-5 max-w-md">
              Private chats with peer-to-peer WebRTC voice calling, automatic 120-minute self-destructing messages, 100MB file uploads, and full developer code sharing.
            </p>

            {/* Feature Highlight Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full mb-5">
              <div className="bg-[#202c33]/70 border border-[#3b4a54]/40 rounded-2xl p-3 text-left transition hover:border-[#00a884]/50">
                <div className="w-7 h-7 rounded-xl bg-[#00a884]/15 text-[#00a884] flex items-center justify-center mb-1.5 font-bold text-xs">
                  ⏱️
                </div>
                <h4 className="text-xs font-semibold text-[#e9edef] mb-0.5">120-Min Destruct</h4>
                <p className="text-[10px] text-[#8696a0] leading-snug">Temporary IDs expire after two hours by default. Permanent IDs keep your sent messages and files.</p>
              </div>

              <div className="bg-[#202c33]/70 border border-[#3b4a54]/40 rounded-2xl p-3 text-left transition hover:border-[#00a884]/50">
                <div className="w-7 h-7 rounded-xl bg-[#00a884]/15 text-[#00a884] flex items-center justify-center mb-1.5 font-bold text-xs">
                  📞
                </div>
                <h4 className="text-xs font-semibold text-[#e9edef] mb-0.5">Voice Calling</h4>
                <p className="text-[10px] text-[#8696a0] leading-snug">High-fidelity encrypted WebRTC audio calls.</p>
              </div>

              <div className="bg-[#202c33]/70 border border-[#3b4a54]/40 rounded-2xl p-3 text-left transition hover:border-[#00a884]/50">
                <div className="w-7 h-7 rounded-xl bg-[#00a884]/15 text-[#00a884] flex items-center justify-center mb-1.5 font-bold text-xs">
                  💻
                </div>
                <h4 className="text-xs font-semibold text-[#e9edef] mb-0.5">Code Snippets</h4>
                <p className="text-[10px] text-[#8696a0] leading-snug">Share 10,000+ lines with syntax themes.</p>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleOpenSelfChat}
                className="px-4 py-2.5 bg-[#00a884] hover:bg-[#008f6f] text-white font-bold text-xs sm:text-sm rounded-xl transition shadow-xl shadow-[#00a884]/30 flex items-center gap-2 cursor-pointer"
                title="Open your personal chat box to test sending messages, code & audio"
              >
                <MessageCircle className="w-4 h-4 fill-current" />
                <span>Open Chat Box (Notes to Self & Testing)</span>
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => { loadActiveUsers(); setShowFindPeopleModal(true); }}
                className="px-4 py-2.5 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] font-medium text-xs sm:text-sm rounded-xl transition border border-[#3b4a54] flex items-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-[#00a884]" />
                <span>Find People</span>
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowScanner(true)}
                className="px-4 py-2.5 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] font-medium text-xs sm:text-sm rounded-xl transition border border-[#3b4a54] flex items-center gap-2 cursor-pointer"
              >
                <Scan className="w-4 h-4 text-[#8696a0]" />
                <span>Scan QR</span>
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => { loadActiveUsers(); setIsCreatingGroup(true); setShowGroupModal(true); }}
                className="px-4 py-2.5 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] font-medium text-xs sm:text-sm rounded-xl transition border border-[#3b4a54] flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#8696a0]" />
                <span>Create Group</span>
              </motion.button>
            </div>

            <div className="mt-5 flex items-center gap-1.5 text-[11px] text-[#8696a0]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00a884]"></span>
              <span>🔒 Member-only chats</span>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showProfileModal && (
          <ProfileModal 
            user={user} 
            onClose={() => setShowProfileModal(false)} 
            onUpdate={(data) => setUser(prev => prev ? { ...prev, ...data } : null)} 
            showNotification={showNotification}
            onToggleBlock={handleToggleBlock}
            usersCache={usersCache}
            remainingSeconds={sessionRemainingSeconds}
            onDeleteSession={handleDeleteSession}
            onClearData={handleClearAllData}
            onDeleteAccount={handleDeleteAccount}
            onUpdateExpiry={handleUpdateExpiry}
            onUpdateDisappearingDuration={handleUpdateGlobalDisappearingTimer}
            onTogglePublic={togglePublicProfile}
            onToggleNotifications={toggleMessageNotifications}
            notificationsEnabled={notificationsEnabled}
            onInstall={installApp}
          />
        )}
      </AnimatePresence>

      {/* Disappearing Messages Duration Modal for Active Chat */}
      <AnimatePresence>
        {showDisappearingModal && activeChat && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.94, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.94, opacity: 0 }} 
              className="bg-[#202c33] p-5 sm:p-6 rounded-2xl w-full max-w-sm border border-[#3b4a54] text-left shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto custom-scrollbar"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#00a884]/20 text-[#00a884] flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#e9edef]">Disappearing Messages</h3>
                    <p className="text-[11px] text-[#8696a0]">Self-destruct timer for this chat</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDisappearingModal(false)}
                  className="p-1 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#3b4a54]/50 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-[#111b21] p-3 rounded-xl border border-emerald-500/20 text-xs text-[#8696a0] leading-relaxed">
                When enabled, new messages and media sent in this chat will permanently self-destruct for both participants after the chosen time. All files, photos, and chunks are purged with zero residual database traces.
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-[#8696a0] uppercase tracking-wider block mb-1">
                  Choose Timer
                </label>
                {DISAPPEARING_MESSAGE_OPTIONS.map((opt) => {
                  const isSelected = activeChatDisappearingMs === opt.ms;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleUpdateChatDisappearingTimer(opt.ms)}
                      className={cn(
                        "w-full px-3 py-2.5 rounded-xl border flex items-center justify-between text-xs font-medium transition",
                        isSelected 
                          ? "bg-[#00a884]/20 border-[#00a884] text-white" 
                          : "bg-[#111b21] hover:bg-[#2a3942] border-[#3b4a54]/60 text-[#e9edef]"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <Clock className={cn("w-3.5 h-3.5", isSelected ? "text-[#00a884]" : "text-[#8696a0]")} />
                        <span>{opt.label}</span>
                      </div>
                      {isSelected && (
                        <span className="w-2 h-2 rounded-full bg-[#00a884]"></span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowDisappearingModal(false)}
                  className="w-full py-2.5 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-semibold rounded-xl transition"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Direct Delete Account Confirmation Modal for header logout */}
      <AnimatePresence>
        {showDeleteAccountConfirm && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.92, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.92, opacity: 0 }} 
              className="bg-[#202c33] p-6 rounded-2xl w-full max-w-sm border border-red-500/40 text-center shadow-2xl space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#e9edef]">Delete Account?</h3>
              <p className="text-xs text-[#8696a0] leading-relaxed">
                Your ID <strong className="text-white font-mono">{user.uid}</strong> will be disabled. Keep this window open while your profile, sent messages and files are removed. Other people’s messages and call records may remain.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition shadow"
                >
                  Delete my account
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteAccountConfirm(false)}
                  className="w-full py-2 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-medium rounded-xl transition"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showFindPeopleModal && (
          <FindPeopleModal 
            user={user}
            chats={chats}
            onClose={() => setShowFindPeopleModal(false)}
            onStartChat={handleStartDirectChat}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showGroupInfo && activeChat && (
          <GroupInfoModal 
            chat={activeChat} 
            user={user} 
            onClose={() => setShowGroupInfo(false)} 
            onLeave={handleLeaveGroup} 
            onCopyInvite={handleCopyGroupInvite} 
            showNotification={showNotification} 
            onAddMember={activeChat.createdBy === user.uid ? handleAddMemberToGroup : undefined}
            activeUsers={activeUsersList}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showScanner && (
          <QRScannerModal 
            onClose={() => setShowScanner(false)} 
            onScan={handleScanQR} 
            showNotification={showNotification}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showGroupModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-[#202c33] p-6 rounded-2xl w-full max-w-md border border-[#3b4a54] max-h-[90vh] flex flex-col shadow-2xl">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#e9edef]">{isCreatingGroup ? 'Create New Group' : 'Join Group by Code'}</h2>
                  <p className="text-xs text-[#8696a0]">{isCreatingGroup ? 'Add anyone on Chat 120 by their name' : 'Enter a group invite link or code'}</p>
                </div>
                <button onClick={() => { setShowGroupModal(false); setSelectedGroupMemberUids([]); setGroupMemberSearch(''); }} className="text-[#8696a0] hover:text-[#e9edef] p-1"><X className="w-5 h-5" /></button>
              </div>

              {isCreatingGroup ? (
                <div className="space-y-4 overflow-y-auto flex-1 pr-1 custom-scrollbar">
                  <div>
                    <label className="text-xs font-semibold text-[#00a884] block mb-1.5 uppercase tracking-wider">Group Name</label>
                    <input 
                      type="text" 
                      placeholder="e.g. Project Wave, Gaming Squad..." 
                      className="w-full bg-[#2a3942] border border-[#3b4a54] outline-none text-[#e9edef] rounded-xl px-4 py-2.5 text-sm focus:border-[#00a884] transition" 
                      value={newGroupName} 
                      onChange={(e) => setNewGroupName(e.target.value)} 
                      autoFocus
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="text-xs font-semibold text-[#8696a0] uppercase tracking-wider">
                        Add Members by Name ({selectedGroupMemberUids.length} selected)
                      </label>
                    </div>

                    <div className="relative mb-2">
                      <Search className="w-3.5 h-3.5 text-[#8696a0] absolute left-3 top-2.5" />
                      <input 
                        type="text" 
                        placeholder="Search people to add..." 
                        value={groupMemberSearch}
                        onChange={(e) => setGroupMemberSearch(e.target.value)}
                        className="w-full bg-[#111b21] border border-[#3b4a54] text-xs text-[#e9edef] rounded-lg pl-8 pr-3 py-1.5 outline-none focus:border-[#00a884]"
                      />
                    </div>

                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                      {activeUsersList
                        .filter(cand => cand.uid !== user.uid && (!cand.expiresAt || Date.now() <= cand.expiresAt))
                        .filter(cand => !groupMemberSearch.trim() || (cand.displayName || '').toLowerCase().includes(groupMemberSearch.toLowerCase().trim()))
                        .length === 0 ? (
                        <div className="text-center py-4 text-[#8696a0] text-xs">
                          {activeUsersList.filter(cand => cand.uid !== user.uid).length === 0 
                            ? 'No other users online right now. You can create the group now and share the group code!' 
                            : `No active user matches "${groupMemberSearch}"`}
                        </div>
                      ) : (
                        activeUsersList
                          .filter(cand => cand.uid !== user.uid && (!cand.expiresAt || Date.now() <= cand.expiresAt))
                          .filter(cand => !groupMemberSearch.trim() || (cand.displayName || '').toLowerCase().includes(groupMemberSearch.toLowerCase().trim()))
                          .map(cand => {
                            const isSelected = selectedGroupMemberUids.includes(cand.uid);
                            return (
                              <div 
                                key={cand.uid} 
                                onClick={() => {
                                  setSelectedGroupMemberUids(prev => 
                                    isSelected ? prev.filter(id => id !== cand.uid) : [...prev, cand.uid]
                                  );
                                }}
                                className={cn(
                                  "flex items-center justify-between p-2 rounded-xl cursor-pointer transition text-xs select-none",
                                  isSelected 
                                    ? "bg-[#00a884]/20 border border-[#00a884]/50" 
                                    : "bg-[#111b21] hover:bg-[#182229] border border-[#2e3b43]"
                                )}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <img 
                                    src={getAvatarUrl(cand.uid, cand.photoURL)} 
                                    className="w-7 h-7 rounded-full object-cover shrink-0" 
                                    alt={cand.displayName} 
                                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = getAvatarUrl(cand.uid); }} 
                                  />
                                  <span className="text-[#e9edef] font-medium truncate">{cand.displayName}</span>
                                </div>
                                <div className={cn(
                                  "w-4 h-4 rounded flex items-center justify-center border transition-all",
                                  isSelected ? "bg-[#00a884] border-[#00a884]" : "border-[#8696a0]"
                                )}>
                                  {isSelected && <Check className="w-3 h-3 text-white" />}
                                </div>
                              </div>
                            );
                          })
                      )}
                    </div>
                  </div>

                  <button 
                    onClick={handleCreateGroup} 
                    disabled={!newGroupName.trim()}
                    className="w-full bg-[#00a884] text-white font-bold py-3 rounded-xl hover:bg-[#008f6f] disabled:opacity-50 transition shadow-lg shadow-[#00a884]/20 text-sm flex items-center justify-center gap-2"
                  >
                    <span>Create Group ({selectedGroupMemberUids.length + 1} members)</span>
                  </button>

                  <button 
                    onClick={() => setIsCreatingGroup(false)} 
                    className="w-full text-[#00a884] text-xs font-medium hover:underline text-center"
                  >
                    Have a group invite? Join an existing group instead
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <input 
                    type="text" 
                    placeholder="Invite link or code"
                    maxLength={300}
                    className="w-full bg-[#2a3942] border border-[#3b4a54] outline-none text-[#e9edef] rounded-xl px-4 py-3 text-center text-2xl tracking-widest font-mono focus:border-[#00a884]" 
                    value={groupCode} 
                    onChange={(e) => setGroupCode(e.target.value)} 
                    autoFocus
                  />
                  <button 
                    onClick={handleJoinGroup} 
                    disabled={!groupInviteChatId(normalizeGroupInvite(groupCode))}
                    className="w-full bg-[#00a884] text-white font-bold py-3 rounded-xl hover:bg-[#008f6f] disabled:opacity-50 transition shadow-lg shadow-[#00a884]/20 text-sm"
                  >
                    Join Group
                  </button>
                  <button 
                    onClick={() => { loadActiveUsers(); setIsCreatingGroup(true); }} 
                    className="w-full text-[#00a884] text-xs font-medium hover:underline text-center"
                  >
                    Create a new group instead
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showQR && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 backdrop-blur-md">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white p-8 rounded-3xl flex flex-col items-center">
              <h2 className="text-2xl font-bold text-[#111b21] mb-2">Group Invite</h2>
              <p className="text-gray-500 mb-6 font-mono text-lg">Code: {showQR}</p>
              <div className="p-4 bg-white rounded-xl border-4 border-[#00a884]"><QRCodeSVG value={showQR} size={200} /></div>
              <button onClick={() => setShowQR(null)} className="mt-8 bg-[#111b21] text-white px-8 py-2 rounded-full font-medium">Close</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Lightbox Preview */}
      <AnimatePresence>
        {lightboxImage && (
          <div 
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 bg-black/95 flex items-center justify-center p-4 z-[200] backdrop-blur-md cursor-zoom-out"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
            >
              <button 
                onClick={() => setLightboxImage(null)} 
                className="absolute -top-12 right-0 text-white/80 hover:text-white p-2 rounded-full hover:bg-white/10"
              >
                <X className="w-7 h-7" />
              </button>
              <img 
                src={lightboxImage} 
                className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl" 
                alt="Enlarged preview" 
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Voice-Only Incoming Call Overlay */}
      <AnimatePresence>
        {incomingCall && (
          <div className="fixed inset-0 bg-black/90 flex items-center justify-center p-4 z-[100] backdrop-blur-xl">
            <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex flex-col items-center text-center max-w-sm w-full bg-[#1f2c34] p-8 rounded-3xl border border-[#3b4a54] shadow-2xl">
              <div className="relative mb-6">
                <div className="w-24 h-24 rounded-full bg-[#00a884]/20 animate-ping absolute inset-0"></div>
                <img 
                  src={getAvatarUrl(incomingCall.callerId, incomingCall.callerPhoto)} 
                  alt={incomingCall.callerName}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = getAvatarUrl(incomingCall.callerId); }}
                  className="w-24 h-24 rounded-full object-cover border-4 border-[#00a884] shadow-lg relative z-10"
                />
              </div>
              <h2 className="text-2xl font-bold text-white mb-1">
                {incomingCall.callerName || 'Unknown Caller'}
              </h2>
              <div className="flex items-center gap-2 text-[#00a884] font-medium text-sm mb-8 animate-pulse">
                <Phone className="w-4 h-4" />
                <span>Incoming Voice Call...</span>
              </div>
              
              <div className="flex items-center justify-center gap-12 w-full">
                <div className="flex flex-col items-center gap-2">
                  <button 
                    onClick={endCall} 
                    className="w-16 h-16 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center text-white transition active:scale-95 shadow-lg shadow-red-500/30"
                    title="Decline call"
                  >
                    <Phone className="w-8 h-8 rotate-[135deg]" />
                  </button>
                  <span className="text-xs text-[#8696a0]">Decline</span>
                </div>

                <div className="flex flex-col items-center gap-2">
                  <button 
                    onClick={acceptCall} 
                    className="w-16 h-16 bg-[#00a884] hover:bg-[#008f6f] rounded-full flex items-center justify-center text-white transition active:scale-95 shadow-lg shadow-[#00a884]/30"
                    title="Accept voice call"
                  >
                    <Phone className="w-8 h-8 animate-bounce" />
                  </button>
                  <span className="text-xs text-[#8696a0]">Accept</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Voice-Only Active Call Screen */}
      <AnimatePresence>
        {activeCall && (
          <div className="fixed inset-0 bg-[#0b141a] z-[100] flex flex-col justify-between">
            {/* Hidden audio element receiving remote voice audio stream */}
            <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

            {/* Top Bar */}
            <div className="bg-[#1f2c34] p-4 flex items-center justify-between border-b border-[#3b4a54] shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></div>
                <div>
                  <h3 className="text-white font-medium text-base">
                    {activeCall.chatName || (activeCall.isGroup ? 'Group Voice Call' : 'Direct Voice Call')}
                  </h3>
                  <p className="text-xs text-[#00a884] font-medium flex items-center gap-1.5">
                    <Phone className="w-3 h-3" />
                    <span>Connected • {Math.floor(activeCallSeconds / 60)}:{String(activeCallSeconds % 60).padStart(2, '0')}</span>
                  </p>
                </div>
              </div>
              <button 
                onClick={endCall} 
                className="px-4 py-1.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-xl text-xs font-semibold transition"
              >
                End Call
              </button>
            </div>

            {/* Middle Voice Pulse Animation */}
            <div className="flex-1 relative flex flex-col items-center justify-center p-6 text-center">
              <div className="relative mb-8 flex items-center justify-center">
                <div className="w-44 h-44 rounded-full bg-[#00a884]/10 animate-ping absolute"></div>
                <div className="w-36 h-36 rounded-full bg-[#00a884]/20 animate-pulse absolute"></div>
                <div className="w-28 h-28 rounded-full bg-[#1f2c34] border-4 border-[#00a884] shadow-2xl flex items-center justify-center relative z-10">
                  <Phone className="w-12 h-12 text-[#00a884]" />
                </div>
              </div>

              <h2 className="text-2xl font-bold text-[#e9edef] mb-2">
                {activeCall.chatName || 'In Voice Call'}
              </h2>
              <p className="text-[#8696a0] text-sm max-w-xs mb-4">
                Voice audio is encrypted and connected via WebRTC.
              </p>

              {/* Soundwave bars animation */}
              <div className="flex items-center gap-1.5 h-12">
                {[12, 28, 16, 36, 20, 44, 28, 48, 22, 38, 18, 40, 24, 32, 14, 20].map((maxH, i) => (
                  <motion.div
                    key={i}
                    animate={isMuted ? { height: 4 } : { height: [6, maxH, 10, maxH * 0.8, 6] }}
                    transition={{ repeat: Infinity, duration: 0.65, delay: i * 0.05, ease: "easeInOut" }}
                    className={cn(
                      "w-1.5 rounded-full transition-all",
                      isMuted ? "bg-red-500/40" : "bg-[#00a884] shadow-sm shadow-[#00a884]/50"
                    )}
                  />
                ))}
              </div>
            </div>

            {/* Bottom Controls Bar */}
            <div className="bg-[#1f2c34] p-6 flex justify-center items-center gap-8 border-t border-[#3b4a54]">
              <button 
                onClick={toggleMute}
                className={cn(
                  "w-14 h-14 rounded-full flex flex-col items-center justify-center transition-all shadow-lg active:scale-95",
                  isMuted ? "bg-red-500/20 text-red-400 border border-red-500/40" : "bg-[#2a3942] text-[#e9edef] hover:bg-[#3b4a54]"
                )}
                title={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
              </button>

              <button 
                onClick={endCall} 
                className="w-16 h-16 bg-red-600 hover:bg-red-700 active:scale-95 rounded-full flex items-center justify-center text-white transition-all shadow-xl shadow-red-600/30"
                title="End voice call"
              >
                <Phone className="w-8 h-8 rotate-[135deg]" />
              </button>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* User Blocking & Contact Profile Modal */}
      <AnimatePresence>
        {contactProfileModalUser && (
          <ContactProfileModal
            user={contactProfileModalUser}
            currentUserId={user.uid}
            isBlocked={user.blockedUsers?.includes(contactProfileModalUser.uid) || false}
            onToggleBlock={(uid) => handleToggleBlock(uid)}
            onStartCall={() => {
              setContactProfileModalUser(null);
              startVoiceCall();
            }}
            onClose={() => setContactProfileModalUser(null)}
          />
        )}
      </AnimatePresence>

      {/* Batch Message Deletion Modal */}
      <AnimatePresence>
        {showBatchDeleteModal && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.92, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.92, opacity: 0 }} 
              className="bg-[#202c33] p-6 rounded-2xl w-full max-w-sm border border-[#3b4a54] text-center shadow-2xl"
            >
              <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#e9edef] mb-1">
                Delete {selectedMessageIds.length} message{selectedMessageIds.length > 1 ? 's' : ''}?
              </h3>
              <p className="text-xs text-[#8696a0] mb-5 leading-relaxed">
                Choose whether to delete these messages for everyone or delete them only from your chat history.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  onClick={handleBatchDeleteForEveryone}
                  className="w-full py-2.5 px-4 bg-red-500 hover:bg-red-600 text-white text-xs font-semibold rounded-xl transition shadow"
                >
                  Delete for everyone
                </button>
                <button
                  onClick={handleBatchDeleteForMe}
                  className="w-full py-2.5 px-4 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-semibold rounded-xl transition"
                >
                  Delete for me
                </button>
                <button
                  onClick={() => setShowBatchDeleteModal(false)}
                  className="w-full py-2 text-[#8696a0] hover:text-[#e9edef] text-xs font-medium transition"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* WhatsApp-Style Delete Message Modal (Delete for everyone / Delete for me) */}
      <AnimatePresence>
        {deleteConfirmMessage && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.92, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.92, opacity: 0 }} 
              className="bg-[#202c33] p-6 rounded-2xl w-full max-w-sm border border-[#3b4a54] text-center shadow-2xl"
            >
              <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#e9edef] mb-1">Delete message?</h3>
              <p className="text-xs text-[#8696a0] mb-5 leading-relaxed">
                {deleteConfirmMessage.senderId === user.uid 
                  ? "Choose whether to delete this message for everyone or delete it only from your chat view."
                  : "Remove this message from your chat history."}
              </p>

              <div className="flex flex-col gap-2">
                {deleteConfirmMessage.senderId === user.uid && (
                  <button
                    onClick={() => handleDeleteForEveryone(deleteConfirmMessage)}
                    className="w-full py-2.5 px-4 bg-red-500 hover:bg-red-600 text-white text-xs font-semibold rounded-xl transition shadow"
                  >
                    Delete for everyone
                  </button>
                )}
                <button
                  onClick={() => handleDeleteForMe(deleteConfirmMessage)}
                  className="w-full py-2.5 px-4 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-semibold rounded-xl transition"
                >
                  Delete for me
                </button>
                <button
                  onClick={() => setDeleteConfirmMessage(null)}
                  className="w-full py-2 text-[#8696a0] hover:text-[#e9edef] text-xs font-medium transition"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Clear Chat Confirmation Modal */}
      <AnimatePresence>
        {showClearChatModal && activeChat && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.92, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.92, opacity: 0 }} 
              className="bg-[#202c33] p-6 rounded-2xl w-full max-w-sm border border-[#3b4a54] text-center shadow-2xl"
            >
              <div className="w-12 h-12 rounded-full bg-[#00a884]/20 text-[#00a884] flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#e9edef] mb-1">Clear messages?</h3>
              <p className="text-xs text-[#8696a0] mb-5 leading-relaxed">
                Hide this chat history from your view.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  onClick={handleClearChatForEveryone}
                  className="w-full py-2.5 px-4 bg-red-500 hover:bg-red-600 text-white text-xs font-semibold rounded-xl transition shadow"
                >
                  Clear my sent messages for everyone
                </button>
                <button
                  onClick={handleClearChatForMe}
                  className="w-full py-2.5 px-4 bg-[#2a3942] hover:bg-[#3b4a54] text-[#e9edef] text-xs font-semibold rounded-xl transition"
                >
                  Clear for me
                </button>
                <button
                  onClick={() => setShowClearChatModal(false)}
                  className="w-full py-2 text-[#8696a0] hover:text-[#e9edef] text-xs font-medium transition"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* In-app Toast Banner */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -25, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -25, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-[250] bg-[#202c33]/95 backdrop-blur-md text-[#e9edef] px-5 py-2.5 rounded-2xl border border-[#00a884]/60 shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-medium shadow-[#00a884]/10"
          >
            <span className="w-2 h-2 rounded-full bg-[#00a884] animate-ping shrink-0"></span>
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen IDE Code & HTML File Viewer (never overflows) */}
      <AnimatePresence>
        {fullscreenCodeData && (
          <FullscreenCodeModal 
            data={fullscreenCodeData} 
            onClose={() => setFullscreenCodeData(null)} 
          />
        )}
      </AnimatePresence>

      {/* Code Snippet Share Modal */}
      <AnimatePresence>
        {showCodeModal && (
          <CodeSnippetModal 
            isOpen={showCodeModal} 
            onClose={() => setShowCodeModal(false)} 
            onSend={(data) => handleSendCode(data)} 
          />
        )}
      </AnimatePresence>

      {/* Interactive Office Spreadsheet Table Viewer (Excel, CSV, TSV) */}
      <AnimatePresence>
        {officeSpreadsheetData && (
          <OfficeSpreadsheetModal
            onClose={() => setOfficeSpreadsheetData(null)}
            fileName={officeSpreadsheetData.fileName}
            sheets={officeSpreadsheetData.sheets}
            key={officeSpreadsheetData.downloadUrl ?? officeSpreadsheetData.fileName}
            downloadUrl={officeSpreadsheetData.downloadUrl}
            sourceFile={officeSpreadsheetData.sourceFile}
            showNotification={showNotification}
          />
        )}
      </AnimatePresence>

      {/* Office Text Document & Notes Viewer (Word docs text, TXT, Markdown) */}
      <AnimatePresence>
        {officeTextData && (
          <OfficeTextViewerModal
            onClose={() => setOfficeTextData(null)}
            fileName={officeTextData.fileName}
            textContent={officeTextData.textContent}
            downloadUrl={officeTextData.downloadUrl}
            showNotification={showNotification}
          />
        )}
      </AnimatePresence>

      {/* Office Document Details & Web Viewer (PowerPoint, Word, PDF) */}
      <AnimatePresence>
        {officeDocDetails && (
          <OfficeDocumentModal
            onClose={() => setOfficeDocDetails(null)}
            fileName={officeDocDetails.fileName}
            fileSize={officeDocDetails.fileSize}
            downloadUrl={officeDocDetails.downloadUrl}
            onOpenSpreadsheet={officeDocDetails.onPreviewSpreadsheet}
            showNotification={showNotification}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
