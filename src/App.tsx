import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Check,
  Fan,
  Flame,
  Lightbulb,
  Lock,
  LogOut,
  Mic,
  Monitor,
  PhoneOff,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AssistantSettingsModal } from './components/AssistantSettingsModal';
import { ChikkiCore } from './components/ChikkiCore';
import { DevicePanel } from './components/DevicePanel';
import { LoginScreen } from './components/LoginScreen';
import { TranscriptPanel } from './components/TranscriptPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AppUpdatePrompt } from './components/AppUpdatePrompt';
import { AdminPaymentApprovalModal } from './components/AdminPaymentApprovalModal';
import { TokenTopUpModal } from './components/TokenTopUpModal';
import {
  LiveAppPreviewModal,
  extractHtmlCode,
} from './components/LiveAppPreviewModal';
import { VoiceLockOverlay } from './components/VoiceLockOverlay';
import { VoiceBiometricsModal } from './components/VoiceBiometricsModal';
import { PCToolsDock } from './components/PCToolsDock';
import { GoogleAssistantMobileSheet } from './components/GoogleAssistantMobileSheet';
import { AndroidDefaultAssistantModal } from './components/AndroidDefaultAssistantModal';
import { MediaStudioModal } from './components/MediaStudioModal';
import {
  PermissionsModal,
  queryAllPermissions,
  requestAllChikkiPermissions,
  type PermStatus,
} from './components/PermissionsModal';
import { safeParseJson } from './utils/safeJson';
import { deriveFirstName, isGenericUserName, readStoredUserName, storeUserName } from './utils/userName';
import { auth, signOut as firebaseSignOut } from './firebase';
import { SongMelody } from './utils/songMelody';
import { apiUrl, ADMIN_EMAIL, isAdminEmail } from './utils/api';
import type {
  AccessStatusResponse,
  AccessUser,
  AssistantMood,
  AssistantSettings,
  ChatMessage,
  ChikkiEmotion,
  DeviceId,
  LanguageMode,
  PaymentStatusInfo,
  PCAction,
  RememberedItem,
  SceneId,
  SmartHomeState,
  TokenBalanceInfo,
  VoiceGender,
  VoiceLockProfile,
  WebhookMap,
} from './types';

type MobileTab = 'core' | 'devices' | 'chat' | 'pc';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

const SILENT_WAV_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const INITIAL_HOME_STATE: SmartHomeState = {
  heater: { id: 'heater', name: 'Room Heater', isOn: false, level: 2, targetTemp: 25, watts: 1500 },
  ac: { id: 'ac', name: 'Split AC', isOn: false, targetTemp: 23, mode: 'cool', watts: 1350 },
  lights: { id: 'lights', name: 'Room Lights', isOn: true, brightness: 72, tone: 'daylight', watts: 36 },
  fan: { id: 'fan', name: 'Ceiling Fan', isOn: false, speed: 3, watts: 65 },
  speaker: { id: 'speaker', name: 'Smart Speaker', isOn: true, volume: 45, track: 'Ambient Lo-Fi', watts: 18 },
  plug: { id: 'plug', name: 'Desk Plug', isOn: true, watts: 42 },
  roomTemp: 22.0,
  humidity: 46,
  totalWatts: 96,
  activeScene: 'none',
  lastUpdated: new Date().toISOString(),
};

const QUICK_COMMANDS: Record<LanguageMode, string[]> = {
  hinglish: [
    'Hello Chikki, kya kar rahi ho?',
    'Thand lag rahi hai, heater on karo',
    'Ab isko off kar do',
    'Lights thodi warm aur dim karo',
    'Room ka haal batao',
  ],
  hindi: [
    'हेलो चिक्की, क्या कर रही हो?',
    'ठंड लग रही है, हीटर चालू करो',
    'अब इसे बंद कर दो',
    'लाइट्स धीमी कर दो',
  ],
  english: [
    'Hello Chikki, what are you doing?',
    "I'm feeling cold, turn on the heater",
    'Turn off the heater',
    'Dim the lights for a cozy mood',
  ],
};

function getSpeechLang(mode: LanguageMode): string {
  if (mode === 'hindi') return 'hi-IN';
  if (mode === 'english') return 'en-US';
  return 'en-IN';
}

function loadStoredWebhooks(): WebhookMap {
  try {
    const raw = localStorage.getItem('chikki_webhooks_v1');
    return raw ? (JSON.parse(raw) as WebhookMap) : {};
  } catch {
    return {};
  }
}

const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
  userName: '',
  personality: 'caring',
  femaleVoice: 'Kore',
  maleVoice: 'Fenrir',
  speechSpeed: 'normal',
  ttsProvider: 'gemini',
  nativeVoiceName: '',
  micSensitivity: 'balanced',
  replyLength: 'short',
  emotionalMode: true,
  continuousHandsFree: true,
  keepMemory: true,
  keepScreenAwake: true,
  customInstructions: '',
};

function loadStoredGender(): VoiceGender {
  try {
    const raw = localStorage.getItem('chikki_voice_gender_v1');
    return raw === 'male' ? 'male' : 'female';
  } catch {
    return 'female';
  }
}

function loadStoredSettings(): AssistantSettings {
  try {
    const raw = localStorage.getItem('chikki_assistant_settings_v1');
    if (!raw) return DEFAULT_ASSISTANT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AssistantSettings>;
    // Voice migration (one-time): older builds defaulted to on-device /
    // older voices, which sound robotic or inconsistent. Pull those
    // installs onto the natural Gemini AI voice. Users who truly want the
    // free offline voice can re-select Google Native in Settings anytime.
    try {
      if (!localStorage.getItem('chikki_tts_migrated_gemini_v1')) {
        parsed.ttsProvider = 'gemini';
        localStorage.setItem('chikki_tts_migrated_gemini_v1', '1');
      }
    } catch {
      // Storage unavailable — runtime default below still applies
    }
    return { ...DEFAULT_ASSISTANT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_ASSISTANT_SETTINGS;
  }
}

function base64ToWavBlob(base64: string, mimeType = 'audio/wav'): { blob: Blob; bytes: Uint8Array } {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mimeType }), bytes };
}

function createWavAmplitudeSampler(bytes: Uint8Array): ((timeSec: number) => number) | null {
  try {
    if (bytes.length < 44) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (riff !== 'RIFF' || wave !== 'WAVE') return null;

    let sampleRate = 24000;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOffset = -1;
    let dataSize = 0;

    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
      const chunkSize = view.getUint32(offset + 4, true);
      if (id === 'fmt ' && offset + 24 <= bytes.length) {
        numChannels = view.getUint16(offset + 10, true) || 1;
        sampleRate = view.getUint32(offset + 12, true) || 24000;
        bitsPerSample = view.getUint16(offset + 22, true) || 16;
      } else if (id === 'data') {
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, bytes.length - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (dataOffset < 0 || bitsPerSample !== 16 || dataSize < 4) return null;

    const bytesPerFrame = 2 * numChannels;
    const totalFrames = Math.floor(dataSize / bytesPerFrame);

    return (timeSec: number) => {
      const centerFrame = Math.floor(Math.max(0, timeSec) * sampleRate);
      if (centerFrame >= totalFrames) return 0;
      const halfWindow = 320;
      const start = Math.max(0, centerFrame - halfWindow);
      const end = Math.min(totalFrames - 1, centerFrame + halfWindow);
      let sqSum = 0;
      let count = 0;
      for (let f = start; f <= end; f += 3) {
        const byteIdx = dataOffset + f * bytesPerFrame;
        if (byteIdx + 1 >= bytes.length) break;
        const sample = view.getInt16(byteIdx, true) / 32768;
        sqSum += sample * sample;
        count++;
      }
      if (count === 0) return 0;
      const rms = Math.sqrt(sqSum / count);
      return Math.min(1, Math.pow(rms * 5.2, 0.78));
    };
  } catch {
    return null;
  }
}

function isSongRequest(text: string): boolean {
  const t = text.toLowerCase();
  const hasSongWord = /(gaana|gana|गाना|गीत|song)/.test(t);
  const hasSingWord = /(sunao|sunaye|suna do|gao|gaao|ga do|sing|सुनाओ|गाओ|गा दो|बजाओ)/.test(t);
  return /sing a song/.test(t) || (hasSongWord && hasSingWord);
}

function isStopRequest(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (
    /^(stop|ruk|ruko|ruk jao|rukjao|band|band karo|bas|bas karo|chup|chup karo|chup ho jao|shant|stop it|stop karo|please stop|ab bas|रुको|रुक जाओ|बस|बस करो|चुप|चुप हो जाओ|बंद|बंद करो)[\s.!]*$/i.test(
      t
    )
  ) {
    return true;
  }
  // Short utterances containing a stop word ("are bas bas", "stop stop")
  const words = t.split(/\s+/).filter(Boolean);
  return (
    words.length >= 1 &&
    words.length <= 5 &&
    words.some((w) => ['stop', 'ruk', 'ruko', 'bas', 'chup', 'shant'].includes(w.replace(/[^a-z]/g, '')))
  );
}

function friendlyErrorText(message: string): string {
  if (/503|high demand|UNAVAILABLE|overloaded/i.test(message)) {
    return 'Chikki abhi thodi busy hai — AI server par bheed hai. Ek pal me dobara try karo, main turant jawab dungi.';
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(message)) {
    return 'Thoda ruk jao, Chikki ki speed limit aa gayi hai. Ek pal me phir try karo.';
  }
  return /failed to fetch|networkerror|load failed|network request failed/i.test(message)
    ? 'Server se connection nahi ho paya. Internet check karein ya thodi der baad try karein.'
    : message;
}

export default function App() {
  const [gateStage, setGateStage] = useState<'checking' | 'login' | 'ready'>('checking');
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [tokenBalance, setTokenBalance] = useState<TokenBalanceInfo | null>(null);
  const [permanentUnlocked, setPermanentUnlocked] = useState(false);
  const [requiresAccountSetup, setRequiresAccountSetup] = useState(true);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AccessUser | null>(null);
  const [userDisplayName, setUserDisplayName] = useState<string>(() => {
    // Normalize any previously persisted full name to its short form on load.
    const stored = readStoredUserName();
    return stored ? deriveFirstName(stored, '') : '';
  });
  const greetedUsersRef = useRef<Set<string>>(new Set());
  const authTokenRef = useRef<string | null>(null);

  const persistAdminFlags = useCallback((active: boolean) => {
    try {
      if (active) {
        localStorage.setItem('chikki_admin_mode', 'true');
        localStorage.setItem('chikki_admin_email', ADMIN_EMAIL);
      } else {
        localStorage.removeItem('chikki_admin_mode');
        localStorage.removeItem('chikki_admin_email');
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  // Persists the session (including admin sessions) across app restarts
  const persistAuthToken = useCallback((token: string | null) => {
    authTokenRef.current = token;
    setAuthToken(token);
    try {
      if (token) localStorage.setItem('chikki_auth_token', token);
      else localStorage.removeItem('chikki_auth_token');
    } catch {
      // Storage unavailable
    }
  }, []);

  // Persist the signed-in user so the session can be restored silently after
  // the app is closed/reopened (needed for offline + token-refresh restore).
  const persistLocalUser = useCallback((user: AccessUser | null) => {
    try {
      if (user) localStorage.setItem('chikki_local_user', JSON.stringify(user));
      else localStorage.removeItem('chikki_local_user');
    } catch {
      // Storage unavailable
    }
  }, []);

  const refreshGateInFlightRef = useRef<Promise<void> | null>(null);

  const [homeState, setHomeState] = useState<SmartHomeState>(INITIAL_HOME_STATE);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'chikki',
      text: 'Namaste! Main Chikki hoon. Ek baar voice connect karein aur jo chahein bolein!',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [mood, setMood] = useState<AssistantMood>('idle');
  const [emotion, setEmotion] = useState<ChikkiEmotion>('warm');
  const [isVoiceSessionActive, setIsVoiceSessionActive] = useState(false);
  const [speechDetected, setSpeechDetected] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [language, setLanguage] = useState<LanguageMode>('hinglish');
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(loadStoredGender);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [mobileTab, setMobileTab] = useState<MobileTab>('core');
  const [inputText, setInputText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [webhooks, setWebhooks] = useState<WebhookMap>(loadStoredWebhooks);
  const [settings, setSettings] = useState<AssistantSettings>(loadStoredSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminApprovalsOpen, setAdminApprovalsOpen] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [livePreview, setLivePreview] = useState<{ title: string; code: string } | null>(null);
  // Live execution status (Plan -> Act -> Observe -> Verify) for the header badge
  const [execStatus, setExecStatus] = useState<{ phase: string; label: string } | null>(null);
  const execClearTimerRef = useRef<number | null>(null);
  const showExecStatus = useCallback((phase: string, label: string) => {
    setExecStatus({ phase, label });
    if (execClearTimerRef.current) {
      window.clearTimeout(execClearTimerRef.current);
      execClearTimerRef.current = null;
    }
    if (phase === 'verified' || phase === 'failed') {
      execClearTimerRef.current = window.setTimeout(() => setExecStatus(null), 2500);
    }
  }, []);
  // Persistent local memory (native JSON store mirrored into settings)
  const [recentTasks, setRecentTasks] = useState<string[]>([]);
  const recentTasksRef = useRef<string[]>([]);
  const completionCounterRef = useRef(0);
  // Task-completion greeting: "<Name>, aapka kaam ho gaya।" — short name
  // when known (e.g. Arvind), rotating Sir/Jaanu/Babu/Yaar otherwise.
  const withCompletionGreeting = useCallback(
    (text: string): string => {
      const rawName = (userDisplayName || '').trim();
      const name =
        rawName && !isGenericUserName(rawName) ? deriveFirstName(rawName, '') : '';
      const greetings = ['Sir', 'Jaanu', 'Babu', 'Yaar'];
      const who =
        name && name !== 'Dost'
          ? name
          : greetings[(completionCounterRef.current++) % greetings.length];
      const base = text.trim().replace(/।+$/, '');
      return `${base}। ${who}, aapka kaam ho gaya।`;
    },
    [userDisplayName]
  );

  // Keep the native completion greeting in sync with the short display name
  useEffect(() => {
    try {
      (
        window as unknown as {
          ChikkiAndroid?: { setUserShortName?: (n: string) => void };
        }
      ).ChikkiAndroid?.setUserShortName?.(userDisplayName || '');
    } catch {
      // Bridge unavailable (web) — greetings stay web-side only
    }
  }, [userDisplayName]);
  const lastForegroundAppRef = useRef('');
  const recordTask = useCallback((label: string) => {
    const clean = label.trim().slice(0, 80);
    if (!clean) return;
    setRecentTasks((prev) => {
      const next = [clean, ...prev.filter((x) => x !== clean)].slice(0, 20);
      recentTasksRef.current = next;
      return next;
    });
  }, []);
  const [mediaStudioOpen, setMediaStudioOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [micPermStatus, setMicPermStatus] = useState<PermStatus>('granted');
  const [permBannerDismissed, setPermBannerDismissed] = useState(false);
  const [requestingAllPerms, setRequestingAllPerms] = useState(false);

  // Voice Biometrics & Device Lock State
  const [voiceLockProfile, setVoiceLockProfile] = useState<VoiceLockProfile>(() => {
    try {
      const raw = localStorage.getItem('chikki_voice_lock_profile_v2');
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore
    }
    return {
      isLocked: false,
      enrolledPassphrase: 'चिक्की मेरी आवाज़ में लॉक खोलो',
      enrolledUserName: '',
      enrolledUserEmail: '',
      enrolledDate: '',
      adminDeviceLock: true,
      voicePrintEnrolled: false,
    };
  });
  const [voiceLockModalOpen, setVoiceLockModalOpen] = useState(false);

  // PC Tools & Multi-Platform Mode
  const [latestPcAction, setLatestPcAction] = useState<PCAction | null>(null);
  const [assistantMode, setAssistantMode] = useState<'pc' | 'mobile'>('pc');
  const [desktopLeftTab, setDesktopLeftTab] = useState<'devices' | 'pc'>('devices');
  const [mobileAssistantSheetOpen, setMobileAssistantSheetOpen] = useState(false);
  const [androidAssistantModalOpen, setAndroidAssistantModalOpen] = useState(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const activeBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioUnlockedRef = useRef(false);
  const activeObjectUrlRef = useRef<string | null>(null);
  const playbackRafRef = useRef<number>(0);
  const playbackResolveRef = useRef<(() => void) | null>(null);
  const isPlayingRef = useRef(false);
  const speakSeqRef = useRef(0);
  // Strict speaking lock: true from TTS start until playback fully ends
  // (onend). While locked, no mic/listening restart may run.
  const isSpeakingRef = useRef(false);
  // Scheduled streaming-TTS sources (stopped together on interrupt).
  const streamingSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const genderSwitchSeqRef = useRef(0);

  const voiceSessionRef = useRef(false);
  // In-flight chat generation (aborted instantly on interrupt/stop) and
  // flag set when the native interrupt-watch stopped playback mid-speech.
  const chatAbortRef = useRef<AbortController | null>(null);
  const interruptStopRef = useRef(false);
  const rearmTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const songMelodyRef = useRef<SongMelody | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number>(0);
  const forceSendUtteranceRef = useRef(false);

  const messagesRef = useRef<ChatMessage[]>(messages);
  const voiceEnabledRef = useRef(voiceEnabled);
  const languageRef = useRef(language);
  const voiceGenderRef = useRef(voiceGender);
  const webhooksRef = useRef(webhooks);
  const settingsRef = useRef(settings);
  const beginListeningTurnRef = useRef<() => void>(() => {});

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    voiceGenderRef.current = voiceGender;
    try {
      localStorage.setItem('chikki_voice_gender_v1', voiceGender);
    } catch {
      // Ignore storage errors
    }
  }, [voiceGender]);

  useEffect(() => {
    settingsRef.current = settings;
    try {
      localStorage.setItem('chikki_assistant_settings_v1', JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    webhooksRef.current = webhooks;
  }, [webhooks]);

  const buildAuthHeaders = useCallback((json = false): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (json) headers['Content-Type'] = 'application/json';
    if (authTokenRef.current) {
      headers.Authorization = `Bearer ${authTokenRef.current}`;
    }
    return headers;
  }, []);

  const signInAsGuest = useCallback(async (): Promise<AccessUser | null> => {
    try {
      let guestId = localStorage.getItem('chikki_guest_id');
      if (!guestId) {
        guestId = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('chikki_guest_id', guestId);
      }
      const res = await fetch(apiUrl('/api/auth/guest'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestId, name: 'Chikki User' }),
      });
      if (!res.ok) return null;
      const data = await safeParseJson<{ token?: string; user?: AccessUser }>(res);
      if (!data.token) return null;
      persistAuthToken(data.token);
      return data.user ?? { name: 'Chikki User', email: `guest-${guestId}@chikki.local` };
    } catch {
      return null;
    }
  }, [persistAuthToken]);

  // Silent session restore: reissue a server token from an existing verified
  // identity (persisted Firebase user, else the stored signed-in user) so the
  // user is NOT asked to pick a Google account again on every app reopen.
  // Returns true when a session was restored (gate already set to 'ready').
  const trySilentRestore = useCallback(async (): Promise<boolean> => {
    const applySession = async (email: string, name: string): Promise<boolean> => {
      try {
        const res = await fetch(apiUrl('/api/auth/session-token'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, name, isAdmin: isAdminEmail(email) }),
        });
        const data = await safeParseJson<{ token?: string; user?: AccessUser }>(res);
        if (!res.ok || !data.token) return false;
        const user = data.user || { name, email };
        persistAuthToken(data.token);
        persistLocalUser(user);
        setCurrentUser(user);
        setRequiresAccountSetup(false);
        const isAdmin = isAdminEmail(email);
        setIsAdminMode(isAdmin);
        persistAdminFlags(isAdmin);
        setGateStage('ready');
        try {
          const statusRes = await fetch(apiUrl('/api/access/status'), {
            headers: { Authorization: `Bearer ${data.token}` },
          });
          if (statusRes.ok) {
            const status = await safeParseJson<AccessStatusResponse>(statusRes);
            if (status.tokenBalance) setTokenBalance(status.tokenBalance);
            setPermanentUnlocked(Boolean(status.permanent));
          }
        } catch {
          // Balance refresh is best-effort
        }
        return true;
      } catch {
        return false;
      }
    };

    // 1) Persisted Firebase user (web Google / email+password sign-ins).
    // authStateReady waits for Firebase to restore its persisted session —
    // no account picker, no popup.
    try {
      const readyFn = (
        auth as unknown as { authStateReady?: () => Promise<void> }
      ).authStateReady;
      if (readyFn) {
        await Promise.race([
          readyFn.call(auth),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      }
    } catch {
      // Ignore: fall through to the stored-user restore below
    }
    const fbUser = auth.currentUser;
    if (fbUser?.email) {
      const fbEmail = fbUser.email.toLowerCase();
      if (await applySession(fbEmail, fbUser.displayName || fbEmail.split('@')[0])) {
        return true;
      }
    }

    // 2) Stored signed-in user (native Google-picker sign-ins keep no
    // Firebase user; their verified identity is the stored account).
    try {
      const raw = localStorage.getItem('chikki_local_user');
      if (raw) {
        const stored = JSON.parse(raw) as AccessUser;
        const storedEmail = (stored.email || '').toLowerCase();
        if (storedEmail.includes('@') && !isAdminEmail(storedEmail)) {
          if (await applySession(storedEmail, stored.name || storedEmail.split('@')[0])) {
            return true;
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
    return false;
  }, [persistAuthToken, persistLocalUser, persistAdminFlags]);

  const refreshAccessGateInner = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/access/status'), {
        headers: buildAuthHeaders(false),
      });
      if (!res.ok) throw new Error('Unable to check access status.');
      const status = await safeParseJson<AccessStatusResponse>(res);
      if (status.tokenBalance) {
        setTokenBalance(status.tokenBalance);
      }
      setPermanentUnlocked(Boolean(status.permanent));
      setRequiresAccountSetup(status.requiresAccountSetup);

      // Administrator mode (activated via secret gesture) must never be bounced
      // back to login by this status check — its server token syncs in the
      // background, so an unauthenticated response here is expected briefly.
      let adminFlag = false;
      try {
        adminFlag = localStorage.getItem('chikki_admin_mode') === 'true';
      } catch {
        adminFlag = false;
      }

      if (!status.authenticated) {
        if (adminFlag) {
          // Only bypass to the app when a real admin session is stored;
          // otherwise this is the separate administrator LOGIN screen.
          let storedAdminSession = false;
          try {
            const storedToken = localStorage.getItem('chikki_auth_token') || '';
            const rawStoredUser = localStorage.getItem('chikki_local_user');
            if (storedToken && rawStoredUser) {
              const parsedStored = JSON.parse(rawStoredUser) as AccessUser;
              storedAdminSession = isAdminEmail(parsedStored.email);
            }
          } catch {
            storedAdminSession = false;
          }
          if (storedAdminSession) {
            setIsAdminMode(true);
            setCurrentUser({ name: 'Administrator', email: ADMIN_EMAIL });
            setGateStage('ready');
            // Refresh the server admin token in the background so API calls
            // stop failing with "Authentication required".
            void fetch(apiUrl('/api/auth/admin'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: ADMIN_EMAIL, name: 'Administrator' }),
            })
              .then((res) => safeParseJson<{ token?: string }>(res))
              .then((data) => {
                if (data.token) persistAuthToken(data.token);
              })
              .catch(() => {
                // Keep working with the stored session
              });
            return;
          }
          setIsAdminMode(true);
          setGateStage('login');
          return;
        }
        // Expired/rotated server token does NOT mean signed out: silently
        // restore the session from Firebase / stored user first. Only show
        // the login screen when no verified identity exists anymore.
        if (await trySilentRestore()) {
          return;
        }
        persistAuthToken(null);
        setCurrentUser(null);
        setIsAdminMode(false);
        setGateStage('login');
        return;
      }

      const authenticatedEmail = status.user?.email?.toLowerCase();
      if (isAdminEmail(authenticatedEmail)) {
        setIsAdminMode(true);
        persistAdminFlags(true);
      } else if (isAdminMode && !adminFlag) {
        setIsAdminMode(false);
        persistAdminFlags(false);
      }
      if (status.user) persistLocalUser(status.user);
      setCurrentUser(status.user);
      setGateStage('ready');
    } catch {
      // Backend unreachable: keep working with the locally stored session
      try {
        const storedToken = localStorage.getItem('chikki_auth_token');
        const storedUser = localStorage.getItem('chikki_local_user');
        if (storedToken && storedUser) {
          const parsedUser = JSON.parse(storedUser) as AccessUser;
          authTokenRef.current = storedToken;
          setAuthToken(storedToken);
          setCurrentUser(parsedUser);
          setGateStage('ready');
          return;
        }
      } catch {
        // Ignore storage errors
      }
      setGateStage((prev) => (prev === 'checking' ? 'login' : prev));
    }
  }, [buildAuthHeaders, isAdminMode, persistAdminFlags, trySilentRestore, persistLocalUser]);

  // Dedupe concurrent gate checks (startup + polls + manual refresh must not
  // race each other or clear a just-issued token).
  const refreshAccessGate = useCallback(async () => {
    if (refreshGateInFlightRef.current) {
      return refreshGateInFlightRef.current;
    }
    const task = refreshAccessGateInner();
    refreshGateInFlightRef.current = task;
    try {
      await task;
    } finally {
      if (refreshGateInFlightRef.current === task) {
        refreshGateInFlightRef.current = null;
      }
    }
  }, [refreshAccessGateInner]);

  const refreshTokenBalance = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/access/status'), { headers: buildAuthHeaders(false) });
      if (!res.ok) return;
      const status = await safeParseJson<AccessStatusResponse>(res);
      if (status.tokenBalance) {
        setTokenBalance(status.tokenBalance);
      }
      setPermanentUnlocked(Boolean(status.permanent));
    } catch {
      // Balance refresh is best-effort
    }
  }, [buildAuthHeaders]);

  useEffect(() => {
    void refreshAccessGate();
  }, [refreshAccessGate]);

  // Check browser/device permission status once inside app
  useEffect(() => {
    if (gateStage !== 'ready') return;
    let mounted = true;
    void queryAllPermissions().then((res) => {
      if (mounted) {
        setMicPermStatus(res.microphone);
      }
    });
    return () => {
      mounted = false;
    };
  }, [gateStage]);

  // Synchronize active user name & dynamically personalize greetings for whoever logs in.
  // The assistant ALWAYS addresses the user by a short name/nickname — never by
  // their complete Google account name (which is left untouched on Google's side).
  // Precedence: user's own nickname in settings > stored nickname > short first name.
  useEffect(() => {
    if (!currentUser) return;
    const accountFullName = (currentUser.name || '').trim();
    const accountShortName = deriveFirstName(currentUser.name, currentUser.email);

    const storedNickRaw = readStoredUserName();
    const storedNick =
      storedNickRaw &&
      !(storedNickRaw === 'Administrator' && !isAdminEmail(currentUser.email))
        ? deriveFirstName(storedNickRaw, currentUser.email)
        : '';

    const prevSettingsName = (settingsRef.current.userName || '').trim();
    const customNickname =
      prevSettingsName &&
      !isGenericUserName(prevSettingsName) &&
      prevSettingsName !== accountFullName &&
      prevSettingsName !== accountShortName &&
      prevSettingsName !== 'Administrator'
        ? prevSettingsName
        : '';

    const desiredShortName = deriveFirstName(
      customNickname || storedNick || accountShortName,
      currentUser.email
    );
    const effectiveFirstName = isGenericUserName(desiredShortName)
      ? accountShortName
      : desiredShortName;
    if (!isGenericUserName(effectiveFirstName)) {
      storeUserName(effectiveFirstName);
    }
    setUserDisplayName(effectiveFirstName);

    setSettings((prev) => {
      if (prev.userName === effectiveFirstName) {
        return prev;
      }
      // Never store the complete Google name into settings.userName.
      const updated = { ...prev, userName: effectiveFirstName };
      try {
        localStorage.setItem('chikki_assistant_settings_v1', JSON.stringify(updated));
      } catch {
        // Ignore
      }
      settingsRef.current = updated;
      return updated;
    });

    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-1') {
        return [
          {
            id: 'welcome-1',
            role: 'chikki',
            text: `नमस्ते ${effectiveFirstName}! मैं चिक्की हूँ, बताइए मैं आपकी क्या मदद कर सकती हूँ?`,
            timestamp: new Date().toISOString(),
          },
        ];
      }
      return prev;
    });
  }, [currentUser]);

  // Poll device state from backend only after Payment + Login verification
  useEffect(() => {
    if (gateStage !== 'ready' || !authToken) return;
    let active = true;
    const fetchDevices = async () => {
      try {
        const res = await fetch(apiUrl('/api/devices'), {
          headers: buildAuthHeaders(false),
        });
        if (res.status === 401 || res.status === 402) {
          if (res.status === 402) setTopUpOpen(true);
          if (active) void refreshAccessGate();
          return;
        }
        if (!res.ok) return;
        const data = await safeParseJson<SmartHomeState>(res);
        if (active) setHomeState(data);
      } catch {
        // Ignore background poll error
      }
    };
    fetchDevices();
    const timer = window.setInterval(fetchDevices, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [authToken, buildAuthHeaders, gateStage, refreshAccessGate]);

  const clearRearmTimer = useCallback(() => {
    if (rearmTimerRef.current !== null) {
      window.clearTimeout(rearmTimerRef.current);
      rearmTimerRef.current = null;
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const requestWakeLock = useCallback(() => {
    if (!settingsRef.current.keepScreenAwake) return;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    nav.wakeLock
      ?.request('screen')
      .then((sentinel) => {
        wakeLockRef.current = sentinel;
      })
      .catch(() => {
        // Wake lock optional
      });
  }, []);

  // Synchronously unlock Web Audio AudioContext + persistent HTMLAudioElement inside any user gesture
  const unlockMobileAudioElement = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
          playbackCtxRef.current = new AudioCtx();
        }
        if (playbackCtxRef.current.state === 'suspended') {
          void playbackCtxRef.current.resume().catch(() => {});
        }
      }
    } catch {
      // AudioContext optional
    }

    if (!audioElRef.current) {
      const el = new Audio();
      el.setAttribute('playsinline', 'true');
      el.preload = 'auto';
      audioElRef.current = el;
    }
    if (!audioUnlockedRef.current && !isPlayingRef.current) {
      const el = audioElRef.current;
      el.src = SILENT_WAV_URI;
      el.volume = 0.001;
      el.onended = () => {
        audioUnlockedRef.current = true;
        if (!isPlayingRef.current) {
          el.volume = 1.0;
        }
      };
      el.play().catch(() => {
        // Will retry on next user tap
      });
    }
  }, []);

  const triggerLanWebhooks = useCallback((nextState: SmartHomeState, prevState: SmartHomeState) => {
    const map = webhooksRef.current;
    const heaterCfg = map.heater;
    if (heaterCfg && nextState.heater.isOn !== prevState.heater.isOn) {
      const targetUrl = nextState.heater.isOn ? heaterCfg.onUrl : heaterCfg.offUrl;
      if (targetUrl && targetUrl.startsWith('http')) {
        fetch(targetUrl, { mode: 'no-cors' }).catch(() => {
          // Local LAN bridge best-effort trigger
        });
      }
    }
  }, []);

  const stopAudioPlayback = useCallback(() => {
    speakSeqRef.current += 1;
    isSpeakingRef.current = false;
    streamingSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Already finished
      }
    });
    streamingSourcesRef.current = [];
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore unavailable speechSynthesis
    }
    try {
      (
        window as unknown as { ChikkiAndroid?: { stopSpeaking?: () => void } }
      ).ChikkiAndroid?.stopSpeaking?.();
    } catch {
      // Ignore bridge errors
    }
    isPlayingRef.current = false;
    if (playbackRafRef.current) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = 0;
    }
    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.onended = null;
        activeBufferSourceRef.current.stop();
        activeBufferSourceRef.current.disconnect();
      } catch {
        // Ignore already stopped source
      }
      activeBufferSourceRef.current = null;
    }
    if (audioElRef.current && audioElRef.current.src !== SILENT_WAV_URI) {
      try {
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
      } catch {
        // Ignore pause error
      }
    }
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    if (playbackResolveRef.current) {
      const resolve = playbackResolveRef.current;
      playbackResolveRef.current = null;
      resolve();
    }
    setAudioLevel(0);
  }, []);

  // Human Gemini TTS playback using unlocked Web Audio AudioContext with HTMLAudio fallback
  const speakText = useCallback(
    async (
      text: string,
      overrideGender?: VoiceGender,
      overrideEmotion?: ChikkiEmotion,
      silent = false,
      speedOverride?: number,
      queueMode = false
    ) => {
      if (!text.trim()) return;
      // Queue mode: never interrupt — the previous chunk already finished
      // (strict sequential queue), and the queue owner manages mic pause.
      if (!queueMode) {
        stopAudioPlayback();
      }
      const mySeq = ++speakSeqRef.current;
      // Stop any active mic/recognition FIRST and give Android's audio
      // channel 250ms to free up for the speaker. In WebView an active
      // SpeechRecognizer ducks/blocks speaker output (the 2-3 word cut-off).
      const recognitionWasActive = recognitionRef.current !== null;
      if (recognitionWasActive) {
        try {
          recognitionRef.current?.abort();
        } catch {
          // Ignore abort errors
        }
        recognitionRef.current = null;
      }
      stopTurnRecorderOnly();
      if (recognitionWasActive) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      // Strict speaking lock: held until playback fully ends (finally).
      isSpeakingRef.current = true;
      setMood('speaking');
      const gender = overrideGender ?? voiceGenderRef.current;
      const targetEmotion = overrideEmotion ?? emotion;
      const curSettings = settingsRef.current;
      const selectedVoiceName =
        gender === 'male' ? curSettings.maleVoice : curSettings.femaleVoice;

      // Suspend mic AudioContext while speaking so mobile speakers stay full-volume and echo-free
      if (micAudioCtxRef.current && micAudioCtxRef.current.state === 'running') {
        void micAudioCtxRef.current.suspend().catch(() => {});
      }
      // Pause the native wake-word mic during playback so Chikki never hears
      // (and triggers on) her own speaker output.
      if (!queueMode) {
        try {
          const ttsBridge = (
            window as unknown as {
              ChikkiAndroid?: {
                setTtsPlaying?: (playing: boolean) => void;
                pauseWakeService?: () => void;
              };
            }
          ).ChikkiAndroid;
          // Interrupt-watch: while speaking, the native recognizer keeps
          // listening ONLY for stop/chup/bas so the user can interrupt.
          if (ttsBridge?.setTtsPlaying) {
            ttsBridge.setTtsPlaying(true);
          } else {
            ttsBridge?.pauseWakeService?.();
          }
        } catch {
          // Ignore bridge errors
        }
      }

      // Streaming TTS: play each server chunk as it arrives (1.15x rate) so
      // speech starts on the first generated audio instead of waiting for
      // the full clip. Returns false if nothing played (caller falls back
      // to the full-clip Gemini path below).
      const speakViaStream = async (): Promise<boolean> => {
        const ctx = playbackCtxRef.current;
        if (!ctx || ctx.state === 'closed') return false;
        let res: Response;
        try {
          res = await fetch(apiUrl('/api/chikki/tts/stream'), {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify({
              text,
              language: languageRef.current,
              voiceGender: gender,
              voiceName: selectedVoiceName,
              speechSpeed: speedOverride ?? curSettings.speechSpeed,
              emotion: targetEmotion,
              ttsProvider: curSettings.ttsProvider || 'gemini',
            }),
          });
        } catch {
          return false;
        }
        if (!res.ok || !res.body) return false;
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {
            return false;
          }
        }
        if (ctx.state !== 'running') return false;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let nextStartTime = 0;
        let playedAny = false;
        const streamRate = 1.0;
        const scheduleBuffer = (audioBuf: AudioBuffer) => {
          const src = ctx.createBufferSource();
          src.buffer = audioBuf;
          src.playbackRate.value = streamRate;
          src.connect(ctx.destination);
          const startAt = Math.max(ctx.currentTime + 0.02, nextStartTime);
          src.start(startAt);
          nextStartTime = startAt + audioBuf.duration / streamRate;
          streamingSourcesRef.current.push(src);
          activeBufferSourceRef.current = src;
          playedAny = true;
        };
        const playChunk = async (b64: string, mimeType: string) => {
          const binary = atob(b64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          if (/mpeg|mp3/i.test(mimeType)) {
            const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
            scheduleBuffer(decoded);
            return;
          }
          const rateMatch = /rate=(\d+)/i.exec(mimeType);
          const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
          const samples = Math.floor(bytes.length / 2);
          if (!samples) return;
          const audioBuf = ctx.createBuffer(1, samples, sampleRate);
          const channelData = audioBuf.getChannelData(0);
          const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          for (let i = 0; i < samples; i++) {
            channelData[i] = dv.getInt16(i * 2, true) / 32768;
          }
          scheduleBuffer(audioBuf);
        };
        try {
          let streamDone = false;
          while (!streamDone) {
            if (mySeq !== speakSeqRef.current) {
              try {
                void reader.cancel();
              } catch {
                // Reader already closed
              }
              break;
            }
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let nl = buffer.indexOf('\n');
            while (nl >= 0) {
              const line = buffer.slice(0, nl).trim();
              buffer = buffer.slice(nl + 1);
              if (line.startsWith('data:')) {
                const payload = line.slice(5).trim();
                if (payload) {
                  try {
                    const evt = JSON.parse(payload) as {
                      audioBase64?: string;
                      mimeType?: string;
                      done?: boolean;
                    };
                    if (evt.done) {
                      streamDone = true;
                      break;
                    }
                    if (evt.audioBase64) {
                      await playChunk(evt.audioBase64, evt.mimeType || '');
                    }
                  } catch {
                    // Ignore malformed chunk
                  }
                }
              }
              nl = buffer.indexOf('\n');
            }
          }
        } catch {
          // Stream broke mid-way — whatever already played stands
        }
        if (!playedAny) return false;
        const remainingMs = Math.max(0, (nextStartTime - ctx.currentTime) * 1000);
        await new Promise((r) => setTimeout(r, remainingMs + 80));
        return true;
      };

      try {
        // Free on-device Google TTS provider (chosen in Settings): no
        // server, no API key — speaks with the selected device voice.
        // Falls through to Gemini server TTS when no native bridge exists.
        if (curSettings.ttsProvider === 'native') {
          const nativeBridge = (
            window as unknown as {
              ChikkiAndroid?: {
                speakTextNative?: (t: string, l: string, m: boolean, v?: string) => void;
              };
            }
          ).ChikkiAndroid;
          if (nativeBridge?.speakTextNative) {
            await new Promise<void>((resolve) => {
              let settled = false;
              const finishNativePrimary = () => {
                if (settled) return;
                settled = true;
                resolve();
              };
              window.__chikkiNativeTtsEnded = finishNativePrimary;
              window.setTimeout(finishNativePrimary, 25000);
              try {
                nativeBridge.speakTextNative(
                  text,
                  languageRef.current,
                  gender === 'male',
                  curSettings.nativeVoiceName || ''
                );
              } catch {
                finishNativePrimary();
              }
            });
            return;
          }
        }
        // Streaming first: audio starts on the first generated chunk.
        // Full-clip path below runs only if the stream produced nothing.
        if (!queueMode) {
          const streamedOk = await speakViaStream();
          if (streamedOk) return;
          if (mySeq !== speakSeqRef.current) return;
        }
        const fetchTtsAudio = () =>
          fetch(apiUrl('/api/chikki/tts'), {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify({
              text,
              language: languageRef.current,
              voiceGender: gender,
              voiceName: selectedVoiceName,
            speechSpeed: speedOverride ?? curSettings.speechSpeed,
            emotion: targetEmotion,
            ttsProvider: curSettings.ttsProvider || 'gemini',
            }),
          });
        let res = await fetchTtsAudio();
        if (res.status === 401 || res.status === 403) {
          // Stale/rotated session token: silently restore it, then retry
          // the Gemini TTS call once with the fresh token.
          await refreshAccessGate();
          res = await fetchTtsAudio();
        }

        const data = await safeParseJson<{
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        }>(res);

        if (mySeq !== speakSeqRef.current) return;

        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || 'Voice audio could not be generated.');
        }

        const { blob: wavBlob, bytes: wavBytes } = base64ToWavBlob(
          data.audioBase64,
          data.mimeType ?? 'audio/wav'
        );
        const sampleAmplitude = createWavAmplitudeSampler(wavBytes);

        // Try Web Audio API first (with bounded resume timeout so it never hangs inside iframes)
        let playedWithWebAudio = false;
        let htmlAudioStarted = false;
        const ctx = playbackCtxRef.current;
        if (ctx && ctx.state !== 'closed') {
          try {
            if (ctx.state === 'suspended') {
              await Promise.race([
                ctx.resume(),
                new Promise<void>((_, reject) =>
                  window.setTimeout(() => reject(new Error('AudioContext resume timeout')), 350)
                ),
              ]);
            }
            if (ctx.state === 'running') {
              const pcmCopy = wavBytes.slice(0).buffer;
              const audioBuffer = await ctx.decodeAudioData(pcmCopy);
              if (mySeq !== speakSeqRef.current) return;

              await new Promise<void>((resolve) => {
              let settled = false;
              const safetyTimer = window.setTimeout(() => finish(), 28000);

              const finish = () => {
                if (settled) return;
                settled = true;
                window.clearTimeout(safetyTimer);
                isPlayingRef.current = false;
                if (playbackRafRef.current) {
                  cancelAnimationFrame(playbackRafRef.current);
                  playbackRafRef.current = 0;
                }
                if (activeBufferSourceRef.current === source) {
                  try {
                    source.onended = null;
                    source.disconnect();
                  } catch {
                    // Ignore
                  }
                  activeBufferSourceRef.current = null;
                }
                playbackResolveRef.current = null;
                setAudioLevel(0);
                resolve();
              };

              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              activeBufferSourceRef.current = source;
              playbackResolveRef.current = finish;

              const startCtxTime = ctx.currentTime;
              let smoothedLevel = 0;
              const tickSpeakingWave = () => {
                if (!isPlayingRef.current || mySeq !== speakSeqRef.current) return;
                const elapsedSec = Math.max(0, ctx.currentTime - startCtxTime);
                const rawLevel = sampleAmplitude
                  ? sampleAmplitude(elapsedSec)
                  : 0.4 + Math.abs(Math.sin(elapsedSec * 7.5)) * 0.45;
                smoothedLevel = smoothedLevel * 0.35 + rawLevel * 0.65;
                setAudioLevel(Math.min(1, smoothedLevel));
                playbackRafRef.current = requestAnimationFrame(tickSpeakingWave);
              };

              source.onended = finish;
              isPlayingRef.current = true;
              source.start(0);
              playbackRafRef.current = requestAnimationFrame(tickSpeakingWave);
            });

              playedWithWebAudio = true;
            }
          } catch {
            playedWithWebAudio = false;
          }
        }

        if (playedWithWebAudio || mySeq !== speakSeqRef.current) return;

        // Fallback to pre-unlocked HTMLAudioElement + Blob URL
        const objectUrl = URL.createObjectURL(wavBlob);
        activeObjectUrlRef.current = objectUrl;

        const audio = audioElRef.current ?? new Audio();
        audio.setAttribute('playsinline', 'true');
        audioElRef.current = audio;

        await new Promise<void>((resolve) => {
          let settled = false;
          const safetyTimer = window.setTimeout(() => {
            finish();
          }, 28000);

          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(safetyTimer);
            isPlayingRef.current = false;
            if (playbackRafRef.current) {
              cancelAnimationFrame(playbackRafRef.current);
              playbackRafRef.current = 0;
            }
            if (activeObjectUrlRef.current === objectUrl) {
              URL.revokeObjectURL(objectUrl);
              activeObjectUrlRef.current = null;
            }
            playbackResolveRef.current = null;
            setAudioLevel(0);
            resolve();
          };

          playbackResolveRef.current = finish;

          const startTime = performance.now();
          let smoothedLevel = 0;
          const tickSpeakingWave = () => {
            if (!isPlayingRef.current || audio.paused || audio.ended) return;
            let rawLevel: number;
            if (sampleAmplitude && Number.isFinite(audio.currentTime)) {
              rawLevel = sampleAmplitude(audio.currentTime);
            } else {
              const elapsed = (performance.now() - startTime) * 0.008;
              rawLevel =
                0.35 +
                Math.abs(Math.sin(elapsed * 2.9)) * 0.36 +
                Math.abs(Math.cos(elapsed * 4.7)) * 0.24;
            }
            smoothedLevel = smoothedLevel * 0.35 + rawLevel * 0.65;
            setAudioLevel(Math.min(1, smoothedLevel));
            playbackRafRef.current = requestAnimationFrame(tickSpeakingWave);
          };

          audio.onended = finish;
          audio.onerror = finish;
          audio.src = objectUrl;
          audio.volume = 1.0;
          audio.load();

          isPlayingRef.current = true;
          audio
            .play()
            .then(() => {
              htmlAudioStarted = true;
              audioUnlockedRef.current = true;
              playbackRafRef.current = requestAnimationFrame(tickSpeakingWave);
            })
            .catch(() => {
              // Fallback chain below decides the user-facing message
              finish();
            });
        });

        // Neither WebAudio nor HTMLAudio actually started: no robotic
        // fallback voice — just tell the user (server chain already tried
        // Gemini chain before failing).
        if (!playedWithWebAudio && !htmlAudioStarted && mySeq === speakSeqRef.current) {
          if (!silent) {
            setErrorBanner('Tap the speaker icon on a message to unmute browser audio.');
          }
        }
      } catch (err: unknown) {
        if (mySeq !== speakSeqRef.current) return;
        setAudioLevel(0);
        if (!silent) {
          const msg = err instanceof Error ? err.message : 'Voice playback unavailable right now.';
          setErrorBanner(friendlyErrorText(msg));
        }
      } finally {
        // Release the speaking lock only when this call still owns it
        // (a newer call/stop may already have taken over).
        if (mySeq === speakSeqRef.current) {
          isSpeakingRef.current = false;
        }
        if (!queueMode) {
          try {
            const ttsBridge = (
              window as unknown as {
                ChikkiAndroid?: {
                  setTtsPlaying?: (playing: boolean) => void;
                  resumeWakeService?: () => void;
                };
              }
            ).ChikkiAndroid;
            if (ttsBridge?.setTtsPlaying) {
              ttsBridge.setTtsPlaying(false);
            } else {
              ttsBridge?.resumeWakeService?.();
            }
          } catch {
            // Ignore bridge errors
          }
        }
        if (mySeq === speakSeqRef.current && !voiceSessionRef.current) {
          setMood('idle');
        }
      }
    },
    [emotion, stopAudioPlayback]
  );

  const speakWelcome = useCallback(
    (text: string) => {
      if (!voiceEnabledRef.current) return;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (!offline) {
        void speakText(text, undefined, undefined, true);
        return;
      }
      // Backend unreachable: use the browser TTS so the greeting is still spoken
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
        }
      } catch {
        // Browser TTS unavailable
      }
    },
    [speakText]
  );

  // Full-reply speech: the WHOLE reply goes to TTS in one call (no small
  // sentence chunks — splitting cut the audio after 2-3 words). The native
  // wake mic stays paused for the entire reply (no echo self-trigger) and
  // hands-free listening rearms only in the caller, after this resolves.
  const speakFullReply = useCallback(
    async (fullText: string, emotionOverride?: ChikkiEmotion, speedOverride?: number) => {
      if (!fullText.trim()) return;
      // speakText owns the interrupt-watch (setTtsPlaying) + speaking lock.
      await speakText(fullText, voiceGenderRef.current, emotionOverride, false, speedOverride);
    },
    [speakText]
  );

  // Personalized welcome (text + voice) once per signed-in user
  useEffect(() => {
    if (gateStage !== 'ready' || !currentUser) return;
    const firstName =
      userDisplayName || deriveFirstName(currentUser.name, currentUser.email) || 'Dost';
    if (greetedUsersRef.current.has(currentUser.email)) return;
    greetedUsersRef.current.add(currentUser.email);
    speakWelcome(
      `Namaste ${firstName}! Main Chikki hoon, bataiye main aapki kya madad kar sakti hoon?`
    );
  }, [currentUser, gateStage, userDisplayName, speakWelcome]);

  const stopTurnRecorderOnly = useCallback(() => {
    clearRearmTimer();
    if (analyserRafRef.current) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = 0;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      mediaRecorderRef.current = null;
    }
    setSpeechDetected(false);
    setAudioLevel(0);
  }, [clearRearmTimer]);

  const releaseAllMicHardware = useCallback(() => {
    stopTurnRecorderOnly();
    if (micAudioCtxRef.current) {
      micAudioCtxRef.current.close().catch(() => {});
      micAudioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, [stopTurnRecorderOnly]);

  // Native "Hey Chikki" wake service aur WebView mic ek hi microphone share karte hain:
  // web recording ke dauraan native recognizer pause karna zaroori hai.
  const pauseNativeWakeWord = useCallback(() => {
    (
      window as unknown as { ChikkiAndroid?: { pauseWakeService?: () => void } }
    ).ChikkiAndroid?.pauseWakeService?.();
  }, []);

  const resumeNativeWakeWord = useCallback(() => {
    (
      window as unknown as { ChikkiAndroid?: { resumeWakeService?: () => void } }
    ).ChikkiAndroid?.resumeWakeService?.();
  }, []);

  const sendMessageToChikki = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      // Hands-free loop helper: after any reply, resume listening on its own
      // (Maya-AI style) so the user never has to tap the mic again.
      const rearmHandsFree = () => {
        // Strict lock: never restart the mic while TTS is still speaking;
        // wait 400ms after playback fully ends before listening again.
        if (isSpeakingRef.current) return;
        if (voiceSessionRef.current && settingsRef.current.continuousHandsFree) {
          rearmTimerRef.current = window.setTimeout(() => {
            if (voiceSessionRef.current && !isSpeakingRef.current) {
              beginListeningTurnRef.current();
            }
          }, 250);
        }
      };

      // "Stop" / "Chup" / "Bas" / "Ruko": stop speaking instantly (song or
      // TTS) and, in hands-free mode, go straight back to listening.
      if (
        isStopRequest(trimmed) &&
        (songMelodyRef.current || isPlayingRef.current || voiceSessionRef.current)
      ) {
        const wasSong = !!songMelodyRef.current;
        songMelodyRef.current?.stop();
        songMelodyRef.current = null;
        stopAudioPlayback();
        chatAbortRef.current?.abort();
        setMessages((prev) => [
          ...prev,
          {
            id: `c-${Date.now()}`,
            role: 'chikki',
            text: wasSong
              ? 'Theek hai, gaana ruk gaya. Main sun rahi hoon.'
              : 'Theek hai, main sun rahi hoon.',
            timestamp: new Date().toISOString(),
          },
        ]);
        if (voiceSessionRef.current) {
          setMood('listening');
        }
        rearmHandsFree();
        return;
      }
      const songRequested = isSongRequest(trimmed);

      unlockMobileAudioElement();
      clearRearmTimer();
      setErrorBanner(null);
      setInterimText('');
      stopAudioPlayback();

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
        timestamp: new Date().toISOString(),
      };

      const prevHistory = settingsRef.current.keepMemory
        ? messagesRef.current.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          }))
        : [];

      setMessages((prev) => [...prev, userMsg]);
      setMood('thinking');

      // WhatsApp invite / wa.me links (pasted, typed or spoken): open WhatsApp
      // natively right away — no AI round-trip, no token spent.
      const waLinkMatch = trimmed.match(
        /(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|www\.whatsapp\.com|whatsapp\.com\/dl)[^\s)]*/i
      );
      if (waLinkMatch) {
        let waUrl = waLinkMatch[0];
        if (!/^https?:\/\//i.test(waUrl)) waUrl = 'https://' + waUrl;
        const waBridge = (
          window as unknown as {
            ChikkiAndroid?: {
              openExternalUrl?: (u: string) => void;
              openWhatsApp?: (p: string, t: string) => void;
            };
          }
        ).ChikkiAndroid;
        if (waBridge?.openExternalUrl) {
          waBridge.openExternalUrl(waUrl);
        } else if (waBridge?.openWhatsApp && /(wa\.me|api\.whatsapp\.com)/i.test(waUrl)) {
          const phoneMatch = waUrl.match(/wa\.me\/(\d+)/i);
          const textMatch = waUrl.match(/[?&]text=([^&]+)/i);
          waBridge.openWhatsApp(
            phoneMatch ? phoneMatch[1] : '',
            textMatch ? decodeURIComponent(textMatch[1].replace(/\+/g, ' ')) : ''
          );
        } else {
          window.open(waUrl, '_blank');
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `c-${Date.now()}`,
            role: 'chikki',
            text: 'WhatsApp khol rahi hoon...',
            timestamp: new Date().toISOString(),
          },
        ]);
        recordTask(trimmed);
        setMood('idle');
        rearmHandsFree();
        return;
      }

      // Instagram app links (instagram://app, instagram://user?...) pasted or
      // spoken: open the Instagram app natively, same as WhatsApp links above.
      const igLinkMatch = trimmed.match(/instagram:\/\/[^\s)]*/i);
      if (igLinkMatch) {
        const igBridge = (
          window as unknown as {
            ChikkiAndroid?: { openExternalUrl?: (u: string) => void; openTarget?: (t: string, q: string) => void };
          }
        ).ChikkiAndroid;
        if (igBridge?.openExternalUrl) {
          igBridge.openExternalUrl(igLinkMatch[0]);
        } else if (igBridge?.openTarget) {
          const igUser = igLinkMatch[0].match(/username=([A-Za-z0-9._-]+)/i);
          igBridge.openTarget('instagram', igUser ? igUser[1] : '');
        } else {
          window.open('https://www.instagram.com/', '_blank');
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `c-${Date.now()}`,
            role: 'chikki',
            text: 'Instagram khol rahi hoon...',
            timestamp: new Date().toISOString(),
          },
        ]);
        recordTask(trimmed);
        setMood('idle');
        rearmHandsFree();
        return;
      }

      // Identity question ("tumhe kisne banaya?", "tumhara naam kya hai?"):
      // answer instantly & locally — name is Chikki, maker is Arvind.
      // ("mera naam ..." is the USER's own name — never intercept that.)
      const identityAsk =
        !/mera naam|मेरा नाम/i.test(trimmed) &&
        /(kisne banaya|kisne banai|kisne banayi|banaya kisne|tumhe kisne|tumhara naam|tumhara naam|aapka naam|apna naam batao|naam batao|किसने बनाया|किसने बनाई|तुम्हारा नाम|आपका नाम|नाम बताओ|who made you|who created you|who built you|your (?:name|maker|creator|developer)|what(?:'s| is) your name|tell me your name)/i.test(
          trimmed
        );
      if (identityAsk) {
        const isEnglishAsk =
          /who|your name|made you|created you/i.test(trimmed) && !/[\u0900-\u097F]/.test(trimmed);
        const identityReply = isEnglishAsk
          ? 'My name is Chikki, and I was made by Arvind!'
          : 'Mera naam Chikki hai, aur mujhe Arvind ne banaya hai!';
        setMessages((prev) => [
          ...prev,
          {
            id: `c-${Date.now()}`,
            role: 'chikki',
            text: identityReply,
            timestamp: new Date().toISOString(),
          },
        ]);
        setMood('idle');
        await speakFullReply(identityReply, 'happy');
        rearmHandsFree();
        return;
      }

      // Native mobile-control commands (torch, volume, brightness, call,
      // alarm, settings, app opening, home/back, screenshot, ...): execute
      // on-device via the Android bridge — no AI round-trip, no token spent.
      // Wake-word commands already handled natively never reach here, and
      // unhandled ones return null from the bridge and fall through below.
      const nativeControlBridge = (
        window as unknown as {
          ChikkiAndroid?: { executeCommand?: (command: string) => string | null };
        }
      ).ChikkiAndroid;
      if (nativeControlBridge?.executeCommand) {
        try {
          showExecStatus('acting', 'Acting on phone…');
          const controlResult = nativeControlBridge.executeCommand(trimmed);
          if (controlResult) {
            showExecStatus('verified', 'Verified ✓');
            recordTask(trimmed);
            const spokenControl = withCompletionGreeting(controlResult);
            setMessages((prev) => [
              ...prev,
              {
                id: `c-${Date.now()}`,
                role: 'chikki',
                text: spokenControl,
                timestamp: new Date().toISOString(),
              },
            ]);
            setMood('idle');
            // Speak the personalized confirmation, then resume hands-free
            // listening so the loop never breaks on a device command.
            await speakFullReply(spokenControl);
            rearmHandsFree();
            return;
          }
        } catch {
          // Fall through to the AI below
        }
      }

      // Instant rival AI detection for immediate emotional reaction on canvas
      if (/(chatgpt|chat gpt|gemini|google gemini|openai|claude|siri|alexa)/i.test(trimmed)) {
        setEmotion('jealous');
      }

      const fgApp = (() => {
        try {
          return (
            (
              window as unknown as {
                ChikkiAndroid?: { getForegroundAppPackage?: () => string };
              }
            ).ChikkiAndroid?.getForegroundAppPackage?.() || ''
          );
        } catch {
          return '';
        }
      })();
      lastForegroundAppRef.current = fgApp;

      try {
        // Cancel any previous in-flight generation (interrupt/new message)
        chatAbortRef.current?.abort();
        const chatController = new AbortController();
        chatAbortRef.current = chatController;
        const looksTaskLike =
          /(karo|kholo|bhejo|chalao|banao|play|search|open|send|message|torch|volume|call|alarm)/i.test(
            trimmed
          );
        if (looksTaskLike) {
          showExecStatus('planning', 'Planning…');
        }
        const res = await fetch(apiUrl('/api/chikki/chat'), {
          method: 'POST',
          headers: buildAuthHeaders(true),
          signal: chatController.signal,
          body: JSON.stringify({
            message: trimmed,
            currentApp: fgApp,
            memoryContext: { recentTasks: recentTasksRef.current },
            history: prevHistory,
            language: languageRef.current,
            voiceGender: voiceGenderRef.current,
            settings: {
              // Assistant must address the user by short name/nickname only,
              // never by their complete Google account name.
              userName: (settingsRef.current.userName || '').trim()
                ? deriveFirstName(settingsRef.current.userName, '')
                : settingsRef.current.userName,
              personality: settingsRef.current.personality,
              replyLength: settingsRef.current.replyLength,
              emotionalMode: settingsRef.current.emotionalMode,
              customInstructions: settingsRef.current.customInstructions,
              rememberedItems: settingsRef.current.rememberedItems || [],
            },
          }),
        });

        const data = await safeParseJson<{
          reply?: string;
          ttsLine?: string;
          emotion?: ChikkiEmotion;
          actions?: ChatMessage['actions'];
          pcAction?: PCAction;
          rememberedUserName?: string;
          newRememberedItem?: {
            id?: string;
            name?: string;
            category?: 'person' | 'place' | 'note' | 'task' | 'other';
            relationship?: string;
            note?: string;
          };
          allMemories?: RememberedItem[];
          state?: SmartHomeState;
          tokenBalance?: TokenBalanceInfo;
          error?: string;
          tokenExhausted?: boolean;
        }>(res);

        if (data.tokenBalance) {
          setTokenBalance(data.tokenBalance);
        }

        if (!res.ok) {
          if (res.status === 402 || data.tokenExhausted) {
            // Tokens exhausted: open the Token Store / UPI / UTR modal
            setTopUpOpen(true);
          }
          throw new Error(data.error || 'Chikki could not respond right now.');
        }

        if (data.state) {
          setHomeState((prev) => {
            triggerLanWebhooks(data.state!, prev);
            return data.state!;
          });
        }

        // Remember user's own name if they introduced themselves
        // (store short form only — the assistant never speaks the full name)
        if (data.rememberedUserName && data.rememberedUserName.trim()) {
          const cleanName = deriveFirstName(data.rememberedUserName.trim(), '');
          if (cleanName) storeUserName(cleanName);
          setSettings((prev) => {
            const updated = { ...prev, userName: cleanName };
            try {
              localStorage.setItem('chikki_assistant_settings_v1', JSON.stringify(updated));
            } catch {
              // Ignore
            }
            return updated;
          });
        }

        // Remember any new name or note user asked to remember
        if (data.newRememberedItem && data.newRememberedItem.name && data.newRememberedItem.name.trim()) {
          const newItem: RememberedItem = {
            id: data.newRememberedItem.id || `mem-${Date.now()}`,
            name: data.newRememberedItem.name.trim(),
            category: data.newRememberedItem.category || 'person',
            relationship: data.newRememberedItem.relationship?.trim(),
            note: data.newRememberedItem.note?.trim() || `Remembered ${data.newRememberedItem.name}`,
            timestamp: new Date().toISOString(),
          };
          setSettings((prev) => {
            const existing = prev.rememberedItems || [];
            const filtered = existing.filter(
              (m) => m.name.toLowerCase() !== newItem.name.toLowerCase()
            );
            const updatedList = [...filtered, newItem];
            const updated = { ...prev, rememberedItems: updatedList };
            try {
              localStorage.setItem('chikki_assistant_settings_v1', JSON.stringify(updated));
            } catch {
              // Ignore
            }
            return updated;
          });
        }

        // PC Actions & Voice Lock Trigger
        if (data.pcAction) {
          // Live App: strict code extraction (structured field first, then
          // reply code blocks) and auto-open the full-screen WebView preview.
          if (data.pcAction.actionType === 'code_app') {
            const extractedCode =
              data.pcAction.code?.trim() || extractHtmlCode(data.reply || '');
            if (extractedCode) {
              data.pcAction = { ...data.pcAction, code: extractedCode };
              setLivePreview({
                title: data.pcAction.appName || 'Live App',
                code: extractedCode,
              });
            }
          }
          showExecStatus(
            'acting',
            data.pcAction.actionType === 'code_app'
              ? 'Acting: building app…'
              : data.pcAction.actionType === 'youtube'
                ? 'Acting on YouTube…'
                : data.pcAction.actionType === 'whatsapp' || data.pcAction.actionType === 'open_app'
                  ? 'Acting on app…'
                  : 'Acting…'
          );
          recordTask(trimmed);
          setLatestPcAction(data.pcAction);
          setDesktopLeftTab('pc');
          if (data.pcAction.actionType === 'lock_control' && data.pcAction.command === 'lock') {
            setVoiceLockProfile((prev) => {
              const updated = { ...prev, isLocked: true };
              try {
                localStorage.setItem('chikki_voice_lock_profile_v2', JSON.stringify(updated));
              } catch {
                // Ignore
              }
              return updated;
            });
          }
          if (
            data.pcAction.actionType === 'media_generation' ||
            data.pcAction.actionType === '3d_studio'
          ) {
            setMediaStudioOpen(true);
          }
        }

        const nextEmotion: ChikkiEmotion = data.emotion ?? 'warm';
        setEmotion(nextEmotion);

        const replyText = data.reply || 'Done.';
        const spokenText = data.ttsLine || replyText;
        const chikkiMsg: ChatMessage = {
          id: `c-${Date.now()}`,
          role: 'chikki',
          text: replyText,
          timestamp: new Date().toISOString(),
          actions: data.actions,
          pcAction: data.pcAction,
        };

        setMessages((prev) => [...prev, chikkiMsg]);

        if (data.pcAction || (data.actions && data.actions.length > 0)) {
          showExecStatus('verified', 'Verified ✓');
        }

        if (voiceEnabledRef.current) {
          if (songRequested) {
            if (!songMelodyRef.current) {
              songMelodyRef.current = new SongMelody();
            }
            songMelodyRef.current.start();
          }
          try {
            if (songRequested) {
              await speakText(
                spokenText,
                voiceGenderRef.current,
                'happy',
                false,
                0.85
              );
            } else {
              // Full reply in ONE TTS call (no sentence splitting — splitting
              // cut the audio after a few words). The speaking lock is held
              // until playback fully ends; the hands-free mic re-arms in
              // the finally below only after that.
              await speakFullReply(spokenText, nextEmotion);
            }
          } finally {
            if (songRequested) {
              songMelodyRef.current?.stop();
              songMelodyRef.current = null;
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          // Interrupted by user stop / new message — generation stopped
          // immediately, stay silent (no error banner).
        } else {
          const msg = err instanceof Error ? err.message : 'Request failed';
          setErrorBanner(friendlyErrorText(msg));
        }
      } finally {
        void refreshTokenBalance();
        // Mic rearms only after the speaking lock is released (full reply
        // finished playing), 400ms later — never during TTS playback. When
        // the native interrupt-watch stopped this reply, it already owns
        // the conversation mic, so the web loop must not rearm here.
        const wasInterrupted = interruptStopRef.current;
        interruptStopRef.current = false;
        if (
          !wasInterrupted &&
          voiceSessionRef.current &&
          settingsRef.current.continuousHandsFree &&
          !isSpeakingRef.current
        ) {
          rearmTimerRef.current = window.setTimeout(() => {
            if (voiceSessionRef.current && !isSpeakingRef.current) {
              beginListeningTurnRef.current();
            }
          }, 250);
        } else if (!wasInterrupted) {
          if (voiceSessionRef.current && !settingsRef.current.continuousHandsFree) {
            voiceSessionRef.current = false;
            setIsVoiceSessionActive(false);
            releaseAllMicHardware();
            releaseWakeLock();
            resumeNativeWakeWord();
          }
          setMood('idle');
        }
      }
    },
    [
      clearRearmTimer,
      releaseAllMicHardware,
      releaseWakeLock,
      resumeNativeWakeWord,
      speakText,
      stopAudioPlayback,
      refreshTokenBalance,
      triggerLanWebhooks,
      unlockMobileAudioElement,
    ]
  );

  // Hands-free bridge: a command captured by the native Android wake-word service
  // ("Hey Chikki") is queued before the web layer loads; run it through Chikki once.
  useEffect(() => {
    const bridge = (
      window as unknown as { ChikkiAndroid?: { consumePendingQuery?: () => string | null } }
    ).ChikkiAndroid;
    const pending = bridge?.consumePendingQuery?.();
    if (!pending) return;
    unlockMobileAudioElement();
    void sendMessageToChikki(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Runtime bridge: queries forwarded from the native assistant while the app is open
  useEffect(() => {
    const onNativeQuery = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (!detail) return;
      unlockMobileAudioElement();
      void sendMessageToChikki(detail);
    };
    window.addEventListener('chikki-native-query', onNativeQuery as EventListener);
    return () => {
      window.removeEventListener('chikki-native-query', onNativeQuery as EventListener);
    };
  }, [sendMessageToChikki, unlockMobileAudioElement]);

  // Native PAOV execution status (Planning/Acting/Observing/Verified) → header badge
  useEffect(() => {
    const onExecStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ phase?: string; label?: string }>).detail;
      if (detail?.label) {
        showExecStatus(detail.phase || 'acting', detail.label);
      }
    };
    window.addEventListener('chikki-exec-status', onExecStatus as EventListener);
    return () => {
      window.removeEventListener('chikki-exec-status', onExecStatus as EventListener);
    };
  }, [showExecStatus]);

  // Native persistent memory: load facts/recent tasks from the on-device
  // JSON store once, then keep it synced whenever memories/tasks change.
  useEffect(() => {
    try {
      const bridge = (
        window as unknown as {
          ChikkiAndroid?: { getMemoryJson?: () => string };
        }
      ).ChikkiAndroid;
      const raw = bridge?.getMemoryJson?.();
      if (!raw) return;
      const mem = JSON.parse(raw) as {
        facts?: AssistantSettings['rememberedItems'];
        recentTasks?: Array<{ label: string }>;
      };
      if (Array.isArray(mem.recentTasks) && mem.recentTasks.length) {
        const labels = mem.recentTasks
          .map((t) => t?.label)
          .filter((x): x is string => Boolean(x))
          .slice(0, 20);
        recentTasksRef.current = labels;
        setRecentTasks(labels);
      }
      if (Array.isArray(mem.facts) && mem.facts.length) {
        setSettings((prev) => {
          const existing = prev.rememberedItems || [];
          const seen = new Set(existing.map((f) => f.name.toLowerCase()));
          const merged = [...existing];
          for (const fact of mem.facts || []) {
            if (fact?.name && !seen.has(fact.name.toLowerCase())) {
              merged.push(fact);
              seen.add(fact.name.toLowerCase());
            }
          }
          return merged.length === existing.length ? prev : { ...prev, rememberedItems: merged };
        });
      }
    } catch {
      // Native memory unavailable — localStorage memory still applies
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      const bridge = (
        window as unknown as {
          ChikkiAndroid?: { saveMemoryJson?: (json: string) => void };
        }
      ).ChikkiAndroid;
      if (!bridge?.saveMemoryJson) return;
      bridge.saveMemoryJson(
        JSON.stringify({
          facts: settings.rememberedItems || [],
          recentTasks: recentTasksRef.current.map((label) => ({ label, ts: Date.now() })),
          lastApp: lastForegroundAppRef.current,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // Best-effort native persistence
    }
  }, [settings.rememberedItems, recentTasks]);

  // Native interrupt-watch: user said stop/chup/bas while Chikki was speaking.
  // Stop playback + abort any in-flight generation immediately; the native
  // wake service already resumed conversation listening, so web must not
  // rearm its own mic here (interruptStopRef guards the finally block).
  useEffect(() => {
    const onInterruptStop = () => {
      interruptStopRef.current = true;
      chatAbortRef.current?.abort();
      stopAudioPlayback();
      if (voiceSessionRef.current) {
        setMood('listening');
      }
    };
    window.addEventListener('chikki-interrupt-stop', onInterruptStop);
    return () => {
      window.removeEventListener('chikki-interrupt-stop', onInterruptStop);
    };
  }, [stopAudioPlayback]);

  // Primary Voice Engine: MediaRecorder + Adaptive Noise-Floor VAD + Gemini Transcription
  // Works reliably inside AI Studio preview iframe, mobile Chrome, iOS Safari, and desktop browsers
  const startVadRecorderTurn = useCallback(async () => {
    if (!voiceSessionRef.current) return;
    // Speaking lock: never start listening while TTS is still playing.
    if (isSpeakingRef.current) return;
    stopTurnRecorderOnly();
    // Release the microphone from the native wake-word recognizer first.
    pauseNativeWakeWord();

    try {
      let stream = mediaStreamRef.current;
      if (!stream || stream.getAudioTracks().every((t) => t.readyState !== 'live')) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;
      }

      if (!voiceSessionRef.current) return;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      let audioCtx = micAudioCtxRef.current;
      if (!audioCtx || audioCtx.state === 'closed') {
        audioCtx = new AudioCtx();
        micAudioCtxRef.current = audioCtx;
      }
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      const actualMimeType = recorder.mimeType || mimeType || 'audio/webm';
      mediaRecorderRef.current = recorder;
      const chunks: BlobPart[] = [];
      forceSendUtteranceRef.current = false;

      let hasSpoken = false;
      const startedAt = performance.now();
      let lastSpeechAt = startedAt;
      let noiseSamples = 0;
      let noiseSum = 0;
      let noiseFloor = 0.015;

      const tickVad = () => {
        if (!voiceSessionRef.current || recorder.state === 'inactive') return;
        analyser.getByteTimeDomainData(dataArray);
        let sqSum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sqSum += v * v;
        }
        const rms = Math.sqrt(sqSum / dataArray.length);
        const norm = Math.min(1, rms * 5.0);
        setAudioLevel(norm);

        const now = performance.now();
        const elapsedMs = now - startedAt;

        // Calibrate room noise floor only on quiet background frames during initial 320ms
        if (elapsedMs < 320 && norm < 0.08) {
          noiseSamples++;
          noiseSum += norm;
          noiseFloor = noiseSum / Math.max(1, noiseSamples);
        }

        const minThreshold =
          settingsRef.current.micSensitivity === 'high'
            ? 0.016
            : settingsRef.current.micSensitivity === 'low'
              ? 0.048
              : 0.028;
        const speechThreshold = Math.max(minThreshold, Math.min(0.15, noiseFloor * 1.85 + 0.016));
        if (norm > speechThreshold) {
          if (!hasSpoken) {
            hasSpoken = true;
            setSpeechDetected(true);
            setInterimText(
              voiceGenderRef.current === 'male'
                ? 'Awaaz sun raha hoon... bolte rahiye'
                : 'Awaaz sun rahi hoon... bolte rahiye'
            );
          }
          lastSpeechAt = now;
        }

        const silenceMs = now - lastSpeechAt;

        if ((hasSpoken && silenceMs > 550) || elapsedMs > 14000) {
          recorder.stop();
          return;
        }
        if (!hasSpoken && elapsedMs > 7500) {
          recorder.stop();
          return;
        }

        analyserRafRef.current = requestAnimationFrame(tickVad);
      };

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        cancelAnimationFrame(analyserRafRef.current);
        analyserRafRef.current = 0;
        try {
          source.disconnect();
          analyser.disconnect();
        } catch {
          // Ignore disconnect error
        }
        setAudioLevel(0);
        setSpeechDetected(false);

        if (!voiceSessionRef.current) {
          setInterimText('');
          setMood('idle');
          return;
        }

        const forced = forceSendUtteranceRef.current;
        forceSendUtteranceRef.current = false;

        if (!hasSpoken && !forced) {
          setInterimText('');
          rearmTimerRef.current = window.setTimeout(() => {
            if (voiceSessionRef.current) beginListeningTurnRef.current();
          }, 120);
          return;
        }

        const blob = new Blob(chunks, { type: actualMimeType });
        if (blob.size < 300) {
          setInterimText('');
          rearmTimerRef.current = window.setTimeout(() => {
            if (voiceSessionRef.current) beginListeningTurnRef.current();
          }, 120);
          return;
        }

        setInterimText(
          voiceGenderRef.current === 'male' ? 'Samajh raha hoon...' : 'Samajh rahi hoon...'
        );
        setMood('thinking');
        try {
          const buffer = await blob.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const audioBase64 = btoa(binary);

          const res = await fetch(apiUrl('/api/chikki/transcribe'), {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify({ audioBase64, mimeType: actualMimeType }),
          });
          const data = await safeParseJson<{ transcript?: string; error?: string }>(res);
          if (!res.ok) throw new Error(data.error || 'Could not transcribe voice.');

          if (data.transcript && data.transcript.trim()) {
            await sendMessageToChikki(data.transcript);
          } else {
            setInterimText('');
            if (voiceSessionRef.current) {
              rearmTimerRef.current = window.setTimeout(() => {
                if (voiceSessionRef.current) beginListeningTurnRef.current();
              }, 160);
            } else {
              setMood('idle');
            }
          }
        } catch (err: unknown) {
          setInterimText('');
          setErrorBanner(err instanceof Error ? err.message : 'Voice transcription failed.');
          if (voiceSessionRef.current) {
            rearmTimerRef.current = window.setTimeout(() => {
              if (voiceSessionRef.current) beginListeningTurnRef.current();
            }, 1200);
          } else {
            setMood('idle');
          }
        }
      };

      recorder.start(250);
      setMood('listening');
      setSpeechDetected(false);
      setInterimText(
        voiceGenderRef.current === 'male'
          ? 'Boliye, main sun raha hoon...'
          : 'Boliye, main sun rahi hoon...'
      );
      analyserRafRef.current = requestAnimationFrame(tickVad);
    } catch {
      // No SpeechRecognition restart loop: repeated recognizer start/stop
      // caused the "tuduk-tuduk" beeps. The VAD recorder above is the only
      // voice-input path; without mic access the user types instead.
      voiceSessionRef.current = false;
      setIsVoiceSessionActive(false);
      releaseWakeLock();
      setErrorBanner('Microphone access blocked. Please allow microphone permission or type below.');
      setMood('idle');
      resumeNativeWakeWord();
    }
  }, [pauseNativeWakeWord, releaseWakeLock, resumeNativeWakeWord, sendMessageToChikki, stopTurnRecorderOnly]);

  const beginListeningTurn = useCallback(() => {
    if (!voiceSessionRef.current) return;
    void startVadRecorderTurn();
  }, [startVadRecorderTurn]);

  useEffect(() => {
    beginListeningTurnRef.current = beginListeningTurn;
  }, [beginListeningTurn]);

  useEffect(() => {
    return () => {
      voiceSessionRef.current = false;
      releaseAllMicHardware();
      stopAudioPlayback();
      releaseWakeLock();
      resumeNativeWakeWord();
      songMelodyRef.current?.stop();
      songMelodyRef.current = null;
    };
  }, [releaseAllMicHardware, releaseWakeLock, resumeNativeWakeWord, stopAudioPlayback]);

  const handleFlushCurrentUtterance = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      forceSendUtteranceRef.current = true;
      mediaRecorderRef.current.stop();
    }
  }, []);

  // Single-tap toggle for continuous hands-free conversation
  const handleMicToggle = useCallback(() => {
    unlockMobileAudioElement();
    setErrorBanner(null);

    if (voiceSessionRef.current) {
      voiceSessionRef.current = false;
      setIsVoiceSessionActive(false);
      setInterimText('');
      releaseAllMicHardware();
      stopAudioPlayback();
      releaseWakeLock();
      resumeNativeWakeWord();
      setMood('idle');
      return;
    }

    voiceSessionRef.current = true;
    setIsVoiceSessionActive(true);
    requestWakeLock();
    stopAudioPlayback();
    beginListeningTurn();
  }, [
    beginListeningTurn,
    releaseAllMicHardware,
    releaseWakeLock,
    requestWakeLock,
    resumeNativeWakeWord,
    stopAudioPlayback,
    unlockMobileAudioElement,
  ]);

  // Listen for native Android Assist / Voice Command invocation when set as Default Digital Assistant
  useEffect(() => {
    let lastAssistAt = 0;
    const onAssistLaunch = () => {
      const now = Date.now();
      // Guard against duplicate assist broadcasts opening the assistant repeatedly
      if (now - lastAssistAt < 1200) return;
      lastAssistAt = now;
      setMobileAssistantSheetOpen(true);
      unlockMobileAudioElement();
      if (!voiceSessionRef.current) {
        handleMicToggle();
      }
    };
    window.addEventListener('chikki-assist-launch', onAssistLaunch);
    return () => {
      window.removeEventListener('chikki-assist-launch', onAssistLaunch);
    };
  }, [handleMicToggle, unlockMobileAudioElement]);

  const handleUpdateDevice = useCallback(
    async (deviceId: DeviceId, patch: Record<string, unknown>) => {
      try {
        const res = await fetch(apiUrl('/api/devices/update'), {
          method: 'POST',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ deviceId, ...patch }),
        });
        if (res.status === 401 || res.status === 402) {
          if (res.status === 402) setTopUpOpen(true);
          void refreshAccessGate();
          return;
        }
        const data = await safeParseJson<{ state?: SmartHomeState; error?: string }>(res);
        if (!res.ok) throw new Error(data.error || 'Failed to update device');
        if (data.state) {
          setHomeState((prev) => {
            triggerLanWebhooks(data.state!, prev);
            return data.state!;
          });
        }
      } catch (err: unknown) {
        setErrorBanner(err instanceof Error ? err.message : 'Device update failed');
      }
    },
    [buildAuthHeaders, refreshAccessGate, triggerLanWebhooks]
  );

  const handleActivateScene = useCallback(
    async (scene: SceneId) => {
      try {
        const res = await fetch(apiUrl('/api/devices/update'), {
          method: 'POST',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ scene }),
        });
        if (res.status === 401 || res.status === 402) {
          if (res.status === 402) setTopUpOpen(true);
          void refreshAccessGate();
          return;
        }
        const data = await safeParseJson<{ state?: SmartHomeState; error?: string }>(res);
        if (!res.ok) throw new Error(data.error || 'Failed to activate scene');
        if (data.state) setHomeState(data.state);
      } catch (err: unknown) {
        setErrorBanner(err instanceof Error ? err.message : 'Scene update failed');
      }
    },
    [buildAuthHeaders, refreshAccessGate]
  );

  const handleSaveWebhooks = useCallback((next: WebhookMap) => {
    setWebhooks(next);
    try {
      localStorage.setItem('chikki_webhooks_v1', JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const cycleLanguage = () => {
    setLanguage((prev) => (prev === 'hinglish' ? 'hindi' : prev === 'hindi' ? 'english' : 'hinglish'));
  };

  const handleUpdateSettings = useCallback((patch: Partial<AssistantSettings>) => {
    // A manually set name is the user's preferred nickname: remember its
    // short form so greetings never use the complete name.
    if (patch.userName !== undefined && patch.userName.trim() && patch.userName !== 'Administrator') {
      const shortNick = deriveFirstName(patch.userName, '');
      if (shortNick) storeUserName(shortNick);
    }
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      settingsRef.current = next;
      return next;
    });
  }, []);

  // Administrator entry: opens the SEPARATE administrator login screen.
  // Admin access is granted only after signing in there with the admin
  // Gmail (ADMIN_EMAIL) — Google picker, email form, or 1-click button.
  // (Previously this instantly entered a local-only admin mode whose token
  // the server rejected, causing "Authentication required" banners.)
  const activateAdminMode = useCallback(() => {
    setIsAdminMode(true);
    persistAdminFlags(true);
    setRequiresAccountSetup(false);
    setErrorBanner(null);
    setGateStage('login');
  }, [persistAdminFlags]);

  const handleExitAdmin = useCallback(() => {
    setIsAdminMode(false);
    persistAdminFlags(false);
    setAdminApprovalsOpen(false);
    persistAuthToken(null);
    setCurrentUser(null);
    setGateStage('checking');
    void signInAsGuest().then((guestUser) => {
      if (guestUser) {
        persistLocalUser(guestUser);
        setCurrentUser(guestUser);
        setGateStage('ready');
      } else {
        persistLocalUser(null);
        setGateStage('login');
      }
    });
  }, [persistAdminFlags, persistAuthToken, persistLocalUser, signInAsGuest]);

  const adminTapTimesRef = useRef<number[]>([]);
  const handleAdminTitleTap = useCallback(() => {
    const now = Date.now();
    // Invisible secret gesture: 5 quick taps within 2.5 seconds
    const times = adminTapTimesRef.current.filter((t) => now - t < 2500);
    times.push(now);
    adminTapTimesRef.current = times;
    if (times.length >= 5) {
      adminTapTimesRef.current = [];
      activateAdminMode();
    }
  }, [activateAdminMode]);

  const handleVoiceGenderChange = useCallback(
    async (next: VoiceGender) => {
      const switchSeq = ++genderSwitchSeqRef.current;
      setErrorBanner(null);
      setInterimText('');
      voiceGenderRef.current = next;
      setVoiceGender(next);
      setEmotion(next === 'male' ? 'warm' : 'happy');

      if (!voiceEnabledRef.current) {
        voiceEnabledRef.current = true;
        setVoiceEnabled(true);
      }

      const wasLive = voiceSessionRef.current;
      if (wasLive) {
        stopTurnRecorderOnly();
      }
      stopAudioPlayback();
      unlockMobileAudioElement();

      const sample =
        next === 'male'
          ? languageRef.current === 'english'
            ? "Hey, I'm here with you. Tell me what you need."
            : languageRef.current === 'hindi'
              ? 'हाँजी, मैं यहीं हूँ आपके साथ। बोलिए क्या करना है?'
              : 'Haanji, main yahin hoon aapke saath. Boliye kya karna hai?'
          : languageRef.current === 'english'
            ? "Hey! I'm right here with you. How are you feeling today?"
            : languageRef.current === 'hindi'
              ? 'हाँजी! मैं बिल्कुल यहीं हूँ आपके पास। बताइए आज क्या हाल है?'
              : 'Haanji! Main bilkul yahin hoon aapke paas. Bataiye aaj kya haal hai?';

      setMessages((prev) => [
        ...prev,
        {
          id: `v-${Date.now()}`,
          role: 'chikki',
          text: sample,
          timestamp: new Date().toISOString(),
        },
      ]);

      await speakText(sample, next, next === 'male' ? 'warm' : 'happy');

      if (wasLive && voiceSessionRef.current && switchSeq === genderSwitchSeqRef.current) {
        rearmTimerRef.current = window.setTimeout(() => {
          if (voiceSessionRef.current && switchSeq === genderSwitchSeqRef.current) {
            beginListeningTurnRef.current();
          }
        }, 250);
      }
    },
    [speakText, stopAudioPlayback, stopTurnRecorderOnly, unlockMobileAudioElement]
  );

  const languageLabel = language === 'hinglish' ? 'Hinglish' : language === 'hindi' ? 'हिंदी' : 'English';
  const latestChikkiCaption =
    [...messages].reverse().find((m) => m.role === 'chikki')?.text ??
    'Namaste! Main Chikki hoon. Ek baar voice connect karein aur jo chahein bolein!';

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || mood === 'thinking') return;
    unlockMobileAudioElement();
    const toSend = inputText;
    setInputText('');
    void sendMessageToChikki(toSend);
  };

  const isMale = voiceGender === 'male';
  const voiceButtonLabel = isVoiceSessionActive
    ? mood === 'thinking'
      ? isMale
        ? 'Soch raha hoon...'
        : 'Soch rahi hoon...'
      : mood === 'speaking'
        ? isMale
          ? 'Bol raha hoon...'
          : 'Bol rahi hoon...'
        : speechDetected
          ? 'Awaaz mil rahi hai...'
          : language === 'hindi'
            ? 'लाइव चालू है · बंद करने के लिए टैप करें'
            : language === 'english'
              ? 'Live Hands-Free · Tap to End'
              : 'Live ON · Bolte rahiye (Tap to End)'
    : language === 'hindi'
      ? 'एक बार दबाएं और बात करें'
      : language === 'english'
        ? 'Tap Once to Connect Voice'
        : 'Ek baar dabake baat karein';

  const handleSignOut = () => {
    stopAudioPlayback();
    // Explicit logout: clear the server token AND the stored user AND the
    // Firebase session, so silent restore cannot bring the session back.
    persistAuthToken(null);
    persistLocalUser(null);
    persistAdminFlags(false);
    setCurrentUser(null);
    setIsAdminMode(false);
    setTokenBalance(null);
    setGateStage('login');
    void firebaseSignOut(auth).catch(() => {
      // Firebase session already gone — local logout still stands
    });
  };

  if (gateStage === 'checking') {
    return (
      <div className="min-h-screen bg-[#030812] text-cyan-200 flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-10 h-10 rounded-full border-2 border-cyan-400/30 border-t-cyan-300 animate-spin" />
        <p className="text-xs tracking-wider uppercase text-cyan-300/80">
          Starting Chikki...
        </p>
      </div>
    );
  }

  if (gateStage === 'login') {
    return (
      <LoginScreen
        isAdminMode={isAdminMode}
        payment={null}
        requiresAccountSetup={requiresAccountSetup}
        onBack={() => {
          setIsAdminMode(false);
          persistAdminFlags(false);
          void refreshAccessGate();
        }}
        onRefresh={() => {
          void refreshAccessGate();
        }}
        onSecretAdminGesture={activateAdminMode}
        onExitAdmin={handleExitAdmin}
        onAuthenticated={(token, user) => {
          persistAuthToken(token);
          persistLocalUser(user);
          setCurrentUser(user);
          setRequiresAccountSetup(false);
          // Short name/nickname only — never store the full Google name.
          const storedNick = readStoredUserName();
          const shortName =
            storedNick &&
            !isGenericUserName(storedNick) &&
            !(storedNick === 'Administrator' && !isAdminEmail(user.email))
              ? deriveFirstName(storedNick, user.email)
              : deriveFirstName(user.name, user.email);
          handleUpdateSettings({ userName: shortName });
          const isAdminUser = isAdminEmail(user.email);
          setIsAdminMode(isAdminUser);
          persistAdminFlags(isAdminUser);
          setGateStage('ready');
          void refreshTokenBalance();
          // Show the Token Store right after a fresh login (dismissible via
          // the ✕ on top — it never blocks entry). Session restores via
          // trySilentRestore do NOT trigger this popup.
          if (!isAdminUser) {
            setTopUpOpen(true);
          }
        }}
      />
    );
  }

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,_#0c1e4a_0%,_#040814_65%)] text-slate-100">
      {/* Compact Responsive Top Bar */}
      <header
        // Keep CHIKKI + Tokens clear of the phone status bar / notch clock:
        // top padding follows the safe-area inset (min 0.5rem).
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
        className="min-h-12 sm:h-12 shrink-0 px-2.5 sm:px-4 py-1.5 sm:py-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-cyan-500/15 bg-[#040814]/85 backdrop-blur-md"
      >
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <span
            onClick={handleAdminTitleTap}
            className="font-display text-base sm:text-lg font-bold tracking-wider text-cyan-300 whitespace-nowrap shrink-0 select-none"
          >
            CHIKKI
          </span>
          {userDisplayName && (
            <span className="hidden sm:inline text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
              {userDisplayName}
            </span>
          )}
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-mono-tabular text-slate-300 whitespace-nowrap shrink-0 hidden sm:inline">
            {homeState.roomTemp.toFixed(1)}°C
          </span>

          {/* Permanent status chip (tap for ₹500 unlock details) */}
          <button
            type="button"
            onClick={() => setTopUpOpen(true)}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg border text-xs shrink-0 transition-colors cursor-pointer ${
              isAdminMode || permanentUnlocked
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                : 'bg-amber-500/15 border-amber-400/50 text-amber-200 hover:bg-amber-500/25 shadow-[0_0_12px_rgba(245,158,11,0.18)]'
            }`}
            title={
              isAdminMode || permanentUnlocked
                ? 'Permanent unlocked — unlimited chat'
                : 'Chat ke liye sirf ₹500 ek baar permanent unlock'
            }
          >
            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400 shrink-0 animate-pulse" />
            <span className="font-semibold font-mono text-[11px] whitespace-nowrap">
              {isAdminMode || permanentUnlocked ? '♾️ Permanent' : '🔒 ₹500 Unlock'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap justify-end min-w-0">
          <PWAInstallButton variant="header" />

          {/* Voice Biometrics Lock Button */}
          <button
            type="button"
            onClick={() => setVoiceLockModalOpen(true)}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0 ${
              voiceLockProfile.isLocked
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-[0_0_15px_rgba(244,63,94,0.3)]'
                : 'bg-slate-900/90 border-cyan-500/20 text-slate-300 hover:text-cyan-200 hover:bg-slate-800'
            }`}
            title="वॉइस बायोमेट्रिक लॉक सेटिंग्स"
          >
            <Lock className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline">Voice Lock</span>
          </button>

          {/* Google Assistant Mobile Sheet Trigger */}
          <button
            type="button"
            onClick={() => setMobileAssistantSheetOpen(true)}
            className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-400/30 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 flex items-center gap-1.5 shrink-0"
            title="Google Assistant Mobile Experience"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Assistant</span>
          </button>

          {/* Android Default Digital Assistant Setup Button */}
          <button
            type="button"
            onClick={() => setAndroidAssistantModalOpen(true)}
            className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 flex items-center gap-1.5 shrink-0 shadow-[0_0_12px_rgba(34,211,238,0.15)]"
            title="Android Default Digital Assistant App (डिफ़ॉल्ट डिजिटल असिस्टेंट)"
          >
            <Bot className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Default Assistant</span>
          </button>

          {/* Administrator controls only exist in Administrator Mode.
              In user mode there is just a tiny discreet dot trigger. */}
          {isAdminMode ? (
            <>
              <span className="h-8 sm:h-9 px-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold tracking-widest text-amber-300 flex items-center shrink-0">
                ADMIN
              </span>
              <button
                type="button"
                onClick={() => setAdminApprovalsOpen(true)}
                className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[11px] sm:text-xs font-semibold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap shrink-0"
                title="Admin Payment Approval Portal"
              >
                Admin Portal
              </button>
              <button
                type="button"
                onClick={handleExitAdmin}
                className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] sm:text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                title="Switch to User View"
              >
                User View
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={cycleLanguage}
            className="h-8 sm:h-9 px-2 sm:px-3 rounded-lg bg-slate-900/90 border border-cyan-500/20 text-[11px] sm:text-xs font-medium text-cyan-200 hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
            aria-label="Switch assistant language"
          >
            {languageLabel}
          </button>

          <button
            type="button"
            onClick={() => {
              unlockMobileAudioElement();
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) {
                stopAudioPlayback();
                if (!voiceSessionRef.current) setMood('idle');
              }
            }}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
              voiceEnabled
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/25'
                : 'bg-slate-900/80 text-slate-500 border border-white/10'
            }`}
            aria-label={voiceEnabled ? 'Mute Chikki voice' : 'Unmute Chikki voice'}
            aria-pressed={voiceEnabled}
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setPermissionsOpen(true)}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
              micPermStatus === 'granted'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-amber-500/20 border-amber-400/50 text-amber-200 animate-pulse hover:bg-amber-500/30'
            }`}
            aria-label="Manage Mic, Chat & App Permissions"
            title="Permissions (माइक, चैट और सभी परमिशन)"
          >
            <ShieldCheck className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-900/90 border border-cyan-500/20 text-cyan-200 hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
            aria-label="Open Assistant Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-900/90 border border-cyan-500/20 text-slate-300 hover:text-cyan-200 hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
            aria-label={currentUser ? `Sign out (${currentUser.email})` : 'Sign out'}
            title={currentUser ? `Signed in as ${currentUser.email}` : 'Sign out'}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Live execution status (Plan -> Act -> Observe -> Verify) */}
      {execStatus && (
        <div className="px-3 pt-2 shrink-0">
          <div className="mx-auto w-fit max-w-full flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/40 shadow-[0_0_14px_rgba(34,211,238,0.15)]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                execStatus.phase === 'failed'
                  ? 'bg-rose-400'
                  : execStatus.phase === 'verified'
                    ? 'bg-emerald-400'
                    : 'bg-cyan-300 animate-pulse'
              }`}
            />
            <span className="text-[11px] font-semibold text-cyan-100 truncate">{execStatus.label}</span>
          </div>
        </div>
      )}

      {/* Mobile Segmented Navigation (hidden on lg desktop) */}
      <div className="lg:hidden shrink-0 px-3 pt-2 pb-1">
        <div className="grid grid-cols-4 gap-1 p-1 hud-panel-subtle rounded-xl">
          {(
            [
              { id: 'core', label: 'Chikki' },
              { id: 'pc', label: 'PC Tools' },
              { id: 'devices', label: 'Devices' },
              { id: 'chat', label: 'Chat' },
            ] as const
          ).map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick One-Tap Permission Banner when Mic/Audio permission is not yet granted */}
      <AnimatePresence>
        {micPermStatus !== 'granted' && !permBannerDismissed && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="shrink-0 mx-3 mt-1.5 px-3 py-2 rounded-xl bg-cyan-950/75 border border-cyan-400/40 text-xs text-cyan-100 flex flex-wrap items-center justify-between gap-2 shadow-[0_0_20px_rgba(34,211,238,0.18)]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0" />
              <span className="truncate">
                माइक, चैट, आवाज़ और सभी परमिशन एक क्लिक में अलाउ करें
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={requestingAllPerms}
                onClick={async () => {
                  setRequestingAllPerms(true);
                  const { summary, errorMsg } = await requestAllChikkiPermissions(
                    unlockMobileAudioElement
                  );
                  setMicPermStatus(summary.microphone);
                  setRequestingAllPerms(false);
                  if (errorMsg) {
                    setErrorBanner(errorMsg);
                  }
                }}
                className="px-3 py-1 rounded-lg bg-cyan-400 text-slate-950 font-semibold hover:bg-cyan-300 cursor-pointer disabled:opacity-50"
              >
                {requestingAllPerms ? 'Allowing...' : 'Allow All'}
              </button>
              <button
                type="button"
                onClick={() => setPermissionsOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-cyan-500/30 text-cyan-200 hover:bg-slate-800 cursor-pointer"
              >
                Details
              </button>
              <button
                type="button"
                onClick={() => setPermBannerDismissed(true)}
                className="text-cyan-300/70 hover:text-cyan-200 px-1.5 py-1"
                aria-label="Dismiss permission banner"
              >
                ✕
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Optional Error Banner */}
      <AnimatePresence>
        {errorBanner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="shrink-0 mx-3 mt-1.5 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2"
          >
            <span className="truncate">{friendlyErrorText(errorBanner)}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-300 font-medium shrink-0 px-2 py-1"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Responsive HUD Workspace */}
      <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-3 py-2 lg:px-5 lg:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
        {/* Left Column: Devices OR PC Tools & App Studio */}
        <section
          className={`lg:col-span-4 xl:col-span-4 min-h-0 overflow-y-auto no-scrollbar ${
            mobileTab === 'devices' || mobileTab === 'pc' ? 'block h-full' : 'hidden lg:block'
          }`}
        >
          {/* Desktop Left Tab Toggle */}
          <div className="hidden lg:flex items-center gap-1 p-1 mb-2.5 bg-slate-900/90 border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setDesktopLeftTab('devices')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                desktopLeftTab === 'devices'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Smart Devices
            </button>
            <button
              type="button"
              onClick={() => setDesktopLeftTab('pc')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                desktopLeftTab === 'pc'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>PC Studio & Apps</span>
            </button>
          </div>

          {(mobileTab === 'pc' || (mobileTab !== 'devices' && desktopLeftTab === 'pc')) ? (
            <PCToolsDock
              currentAction={latestPcAction}
              onClearAction={() => setLatestPcAction(null)}
              voiceLockProfile={voiceLockProfile}
              onOpenVoiceLockSettings={() => setVoiceLockModalOpen(true)}
              onTriggerVoiceLock={() => {
                setVoiceLockProfile((prev) => {
                  const updated = { ...prev, isLocked: true };
                  try {
                    localStorage.setItem('chikki_voice_lock_profile_v2', JSON.stringify(updated));
                  } catch {
                    // Ignore
                  }
                  return updated;
                });
              }}
              onSendChatMessage={(msg) => {
                unlockMobileAudioElement();
                void sendMessageToChikki(msg);
              }}
              mode={assistantMode}
              onToggleMode={(m) => setAssistantMode(m)}
            />
          ) : (
            <DevicePanel
              homeState={homeState}
              webhooks={webhooks}
              onUpdateDevice={handleUpdateDevice}
              onActivateScene={handleActivateScene}
              onSaveWebhooks={handleSaveWebhooks}
            />
          )}
        </section>

        {/* Center Column: Chikki Hologram + Hands-Free Voice Dock + Quick Devices */}
        <section
          className={`lg:col-span-4 xl:col-span-6 min-h-0 flex flex-col justify-between gap-2.5 ${
            mobileTab === 'core' ? 'flex h-full' : 'hidden lg:flex'
          }`}
        >
          <div className="flex-1 min-h-0 hud-panel rounded-3xl overflow-hidden flex flex-col justify-between">
            <div className="flex-1 min-h-0">
              <ChikkiCore
                mood={mood}
                emotion={emotion}
                voiceGender={voiceGender}
                isVoiceSessionActive={isVoiceSessionActive}
                audioLevel={audioLevel}
                homeState={homeState}
                latestCaption={latestChikkiCaption}
                interimText={interimText}
                onMicToggle={handleMicToggle}
                onQuickHeaterToggle={() =>
                  handleUpdateDevice('heater', { power: !homeState.heater.isOn })
                }
              />
            </div>

            {/* Dedicated Hands-Free Voice Control Dock (Separated from Chat Input) */}
            <div className="shrink-0 px-4 py-2.5 border-t border-cyan-500/15 bg-slate-950/55 flex flex-col sm:flex-row items-center justify-between gap-2.5">
              {/* Male / Female Voice Switcher */}
              <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
                <span className="text-xs text-slate-400 whitespace-nowrap">Voice</span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                  <button
                    type="button"
                    onClick={() => handleVoiceGenderChange('female')}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      voiceGender === 'female'
                        ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    aria-pressed={voiceGender === 'female'}
                  >
                    Female
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVoiceGenderChange('male')}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      voiceGender === 'male'
                        ? 'bg-sky-500/25 text-sky-100 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    aria-pressed={voiceGender === 'male'}
                  >
                    Male
                  </button>
                </div>
              </div>

              {/* Standalone One-Tap Continuous Hands-Free Voice Orb + Send Now Trigger */}
              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-center sm:justify-end">
                {isVoiceSessionActive && mood === 'listening' && (
                  <button
                    type="button"
                    onClick={handleFlushCurrentUtterance}
                    className="min-h-[38px] px-3 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30 flex items-center gap-1 whitespace-nowrap shrink-0"
                    aria-label="Send spoken sentence now"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Send Now</span>
                  </button>
                )}

                <span
                  className={`text-xs font-medium truncate max-w-[190px] ${
                    isVoiceSessionActive ? 'text-emerald-300' : 'text-cyan-200/90'
                  }`}
                >
                  {voiceButtonLabel}
                </span>

                <div className="relative flex items-center justify-center shrink-0">
                  {isVoiceSessionActive && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.9, opacity: 0.6 }}
                      animate={{ scale: [1, 1.48, 1.65], opacity: [0.7, 0.25, 0] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut' }}
                      className={`absolute inset-0 rounded-full ${
                        mood === 'speaking' ? 'bg-cyan-400/45' : 'bg-emerald-400/40'
                      }`}
                    />
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    animate={
                      isVoiceSessionActive
                        ? { scale: [1, 1.05, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 1.2, repeat: isVoiceSessionActive ? Infinity : 0 }}
                    onClick={handleMicToggle}
                    className={`relative w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isVoiceSessionActive
                        ? 'bg-emerald-400 text-slate-950 shadow-[0_0_28px_rgba(52,211,153,0.6)] ring-4 ring-emerald-400/30'
                        : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.45)] ring-4 ring-cyan-400/20'
                    }`}
                    aria-label={
                      isVoiceSessionActive
                        ? 'Disconnect hands-free voice mode'
                        : 'Connect hands-free voice mode'
                    }
                    aria-pressed={isVoiceSessionActive}
                  >
                    {isVoiceSessionActive ? (
                      <PhoneOff className="w-5 h-5" />
                    ) : (
                      <Mic className="w-6 h-6" />
                    )}
                  </motion.button>
                </div>
              </div>
            </div>
          </div>

          {/* One-Tap Quick Smart Device Strip */}
          <div className="grid grid-cols-4 gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => handleUpdateDevice('heater', { power: !homeState.heater.isOn })}
              className={`min-h-[52px] px-2 py-1.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                homeState.heater.isOn
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'hud-panel-subtle text-slate-300 hover:text-white'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span className="text-[11px] font-medium whitespace-nowrap">
                Heater {homeState.heater.isOn ? 'ON' : 'OFF'}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => handleUpdateDevice('ac', { power: !homeState.ac.isOn })}
              className={`min-h-[52px] px-2 py-1.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                homeState.ac.isOn
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'hud-panel-subtle text-slate-300 hover:text-white'
              }`}
            >
              <Snowflake className="w-4 h-4" />
              <span className="text-[11px] font-medium whitespace-nowrap">
                AC {homeState.ac.isOn ? `${homeState.ac.targetTemp}°` : 'OFF'}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => handleUpdateDevice('lights', { power: !homeState.lights.isOn })}
              className={`min-h-[52px] px-2 py-1.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                homeState.lights.isOn
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'hud-panel-subtle text-slate-300 hover:text-white'
              }`}
            >
              <Lightbulb className="w-4 h-4" />
              <span className="text-[11px] font-medium whitespace-nowrap">
                Lights {homeState.lights.isOn ? `${homeState.lights.brightness}%` : 'OFF'}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => handleUpdateDevice('fan', { power: !homeState.fan.isOn })}
              className={`min-h-[52px] px-2 py-1.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                homeState.fan.isOn
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'hud-panel-subtle text-slate-300 hover:text-white'
              }`}
            >
              <Fan className={`w-4 h-4 ${homeState.fan.isOn ? 'animate-spin' : ''}`} />
              <span className="text-[11px] font-medium whitespace-nowrap">
                Fan {homeState.fan.isOn ? `S${homeState.fan.speed}` : 'OFF'}
              </span>
            </motion.button>
          </div>

          {/* Horizontal Quick Command Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 pb-0.5">
            {QUICK_COMMANDS[language].map((cmd) => (
              <motion.button
                key={cmd}
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={mood === 'thinking'}
                onClick={() => {
                  unlockMobileAudioElement();
                  void sendMessageToChikki(cmd);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl hud-panel-subtle text-xs text-cyan-100 hover:bg-cyan-500/15 hover:border-cyan-400/35 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
              >
                {cmd}
              </motion.button>
            ))}
          </div>
        </section>

        {/* Right Column: Live Transcript */}
        <section
          className={`lg:col-span-4 xl:col-span-3 min-h-0 overflow-hidden ${
            mobileTab === 'chat' ? 'block h-full' : 'hidden lg:block'
          }`}
        >
          <TranscriptPanel
            messages={messages}
            onReplayVoice={(text) => {
              unlockMobileAudioElement();
              void speakText(text);
            }}
            onClear={() => setMessages([])}
            onOpenLiveApp={(action) => {
              const code = action.code?.trim() || extractHtmlCode(action.query || '');
              if (code) {
                setLivePreview({ title: action.appName || 'Live App', code });
              }
            }}
            onOpenMedia={(action) => {
              setLatestPcAction(action);
              setMediaStudioOpen(true);
            }}
          />
        </section>
      </main>

      {/* Separate Text Chat Bar (Strictly for typing, separate from Voice button) */}
      <footer className="shrink-0 px-3 pt-2 pb-safe border-t border-cyan-500/15 bg-[#040814]/95 backdrop-blur-md">
        <form onSubmit={handleSubmitText} className="max-w-3xl mx-auto flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              language === 'hindi'
                ? 'Chikki ko message likhein...'
                : language === 'english'
                  ? 'Type a chat message to Chikki...'
                  : 'Chikki ko chat message likhein...'
            }
            className="flex-1 min-h-[46px] px-4 rounded-2xl bg-slate-900/90 border border-cyan-500/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />

          <motion.button
            type="submit"
            whileTap={{ scale: 0.94 }}
            disabled={!inputText.trim() || mood === 'thinking'}
            className="min-w-[46px] h-[46px] px-4 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 flex items-center justify-center gap-1.5 hover:bg-cyan-500/30 transition-colors shrink-0 disabled:opacity-40"
            aria-label="Send chat message"
          >
            <Send className="w-4 h-4" />
            <span className="text-xs font-medium hidden sm:inline">Send</span>
          </motion.button>
        </form>
      </footer>

      {/* AI Assistant Full Settings Modal */}
      <AssistantSettingsModal
        open={settingsOpen}
        settings={settings}
        language={language}
        voiceGender={voiceGender}
        voiceEnabled={voiceEnabled}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onChangeLanguage={(lang) => setLanguage(lang)}
        onChangeVoiceGender={(gender) => {
          void handleVoiceGenderChange(gender);
        }}
        onToggleVoiceEnabled={() => {
          unlockMobileAudioElement();
          const next = !voiceEnabled;
          setVoiceEnabled(next);
          if (!next) {
            stopAudioPlayback();
            if (!voiceSessionRef.current) setMood('idle');
          }
        }}
        onTestVoice={() => {
          void handleVoiceGenderChange(voiceGender);
        }}
        onClearHistory={() => setMessages([])}
        onResetDefaults={() => {
          setSettings(DEFAULT_ASSISTANT_SETTINGS);
          settingsRef.current = DEFAULT_ASSISTANT_SETTINGS;
        }}
        onOpenPermissions={() => setPermissionsOpen(true)}
        onSignOut={handleSignOut}
      />

      <AdminPaymentApprovalModal
        isOpen={adminApprovalsOpen}
        onClose={() => setAdminApprovalsOpen(false)}
        adminToken={authToken}
        adminEmail={currentUser?.email}
      />

      {/* Token store / top-up (non-blocking; the app stays free) */}
      <LiveAppPreviewModal
        open={!!livePreview}
        title={livePreview?.title || 'Live App'}
        code={livePreview?.code || ''}
        onClose={() => setLivePreview(null)}
      />

      <TokenTopUpModal
        isOpen={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        adminToken={authToken}
        onPaymentCompleted={() => {
          setTopUpOpen(false);
          void refreshTokenBalance();
          void refreshAccessGate();
        }}
        onOpenAdminLogin={() => {
          setTopUpOpen(false);
          setIsAdminMode(true);
          persistAdminFlags(true);
          setGateStage('login');
        }}
      />

      {/* Voice Biometric Security Lock Overlay (Locks app until authentic voice matches) */}
      {voiceLockProfile.isLocked && (
        <VoiceLockOverlay
          profile={voiceLockProfile}
          currentUser={currentUser}
          onUnlock={() => {
            setVoiceLockProfile((prev) => {
              const updated = { ...prev, isLocked: false };
              try {
                localStorage.setItem('chikki_voice_lock_profile_v2', JSON.stringify(updated));
              } catch {
                // Ignore
              }
              return updated;
            });
          }}
          onOpenSettings={() => setVoiceLockModalOpen(true)}
        />
      )}

      {/* Voice Biometric Settings & Enrollment Modal */}
      <VoiceBiometricsModal
        isOpen={voiceLockModalOpen}
        profile={voiceLockProfile}
        currentUser={currentUser}
        onClose={() => setVoiceLockModalOpen(false)}
        onSaveProfile={(updated) => {
          setVoiceLockProfile(updated);
          try {
            localStorage.setItem('chikki_voice_lock_profile_v2', JSON.stringify(updated));
          } catch {
            // Ignore
          }
        }}
        onTriggerLockNow={() => {
          setVoiceLockProfile((prev) => {
            const updated = { ...prev, isLocked: true };
            try {
              localStorage.setItem('chikki_voice_lock_profile_v2', JSON.stringify(updated));
            } catch {
              // Ignore
            }
            return updated;
          });
        }}
      />

      {/* Mobile Google Assistant Experience Sheet */}
      <GoogleAssistantMobileSheet
        isOpen={mobileAssistantSheetOpen}
        onClose={() => setMobileAssistantSheetOpen(false)}
        mood={mood}
        emotion={emotion}
        voiceGender={voiceGender}
        audioLevel={audioLevel}
        latestCaption={latestChikkiCaption}
        interimText={interimText}
        onMicToggle={handleMicToggle}
        onQuickCommand={(cmd) => {
          unlockMobileAudioElement();
          void sendMessageToChikki(cmd);
        }}
        onOpenDefaultAssistantSettings={() => setAndroidAssistantModalOpen(true)}
      />

      {/* Android Default Digital Assistant Setup & Screen Replicator Modal */}
      <AndroidDefaultAssistantModal
        isOpen={androidAssistantModalOpen}
        onClose={() => setAndroidAssistantModalOpen(false)}
        onLaunchAssistant={() => {
          setMobileAssistantSheetOpen(true);
          unlockMobileAudioElement();
          if (!voiceSessionRef.current) {
            handleMicToggle();
          }
        }}
      />

      {/* AI Video & 3D Studio Modal */}
      <MediaStudioModal
        isOpen={mediaStudioOpen}
        onClose={() => setMediaStudioOpen(false)}
        initialAction={latestPcAction}
        onOpenLiveApp={(title, code) => setLivePreview({ title, code })}
      />

      {/* Permissions Center Modal */}
      <PermissionsModal
        isOpen={permissionsOpen}
        onClose={() => setPermissionsOpen(false)}
        onUnlockAudio={unlockMobileAudioElement}
        onPermissionsUpdated={(summary) => setMicPermStatus(summary.microphone)}
      />

      {/* In-app version check: shows an Update button when a newer build is deployed */}
      <AppUpdatePrompt />
    </div>
  );
}
