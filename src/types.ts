export type DeviceId = 'heater' | 'ac' | 'lights' | 'fan' | 'speaker' | 'plug';

export type AssistantMood = 'idle' | 'listening' | 'thinking' | 'speaking';

export type LanguageMode = 'hinglish' | 'hindi' | 'english';

export type VoiceGender = 'female' | 'male';

export type ChikkiEmotion =
  | 'warm'
  | 'happy'
  | 'caring'
  | 'excited'
  | 'calm'
  | 'playful'
  | 'sad'
  | 'crying'
  | 'emotional'
  | 'angry'
  | 'jealous';

export type SceneId = 'none' | 'winter' | 'focus' | 'sleep';

export interface HeaterState {
  id: 'heater';
  name: string;
  isOn: boolean;
  level: 1 | 2 | 3;
  targetTemp: number;
  watts: number;
}

export interface AcState {
  id: 'ac';
  name: string;
  isOn: boolean;
  targetTemp: number;
  mode: 'cool' | 'eco' | 'fan';
  watts: number;
}

export interface LightsState {
  id: 'lights';
  name: string;
  isOn: boolean;
  brightness: number;
  tone: 'warm' | 'daylight' | 'night';
  watts: number;
}

export interface FanState {
  id: 'fan';
  name: string;
  isOn: boolean;
  speed: 1 | 2 | 3 | 4 | 5;
  watts: number;
}

export interface SpeakerState {
  id: 'speaker';
  name: string;
  isOn: boolean;
  volume: number;
  track: string;
  watts: number;
}

export interface PlugState {
  id: 'plug';
  name: string;
  isOn: boolean;
  watts: number;
}

export interface SmartHomeState {
  heater: HeaterState;
  ac: AcState;
  lights: LightsState;
  fan: FanState;
  speaker: SpeakerState;
  plug: PlugState;
  roomTemp: number;
  humidity: number;
  totalWatts: number;
  activeScene: SceneId;
  lastUpdated: string;
}

export interface DeviceActionRecord {
  deviceId: string;
  summary: string;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'chikki';
  text: string;
  timestamp: string;
  actions?: DeviceActionRecord[];
  pcAction?: PCAction;
}

export interface DeviceWebhookConfig {
  onUrl?: string;
  offUrl?: string;
}

export type WebhookMap = Partial<Record<DeviceId, DeviceWebhookConfig>>;

export type AssistantPersonality = 'caring' | 'playful' | 'calm' | 'focused';
export type SpeechSpeed = 'slow' | 'normal' | 'fast';
export type MicSensitivity = 'low' | 'balanced' | 'high';
export type ReplyLength = 'short' | 'balanced' | 'detailed';
export type FemaleVoiceId = 'Kore' | 'Zephyr';
export type MaleVoiceId = 'Fenrir' | 'Charon';

export interface RememberedItem {
  id: string;
  name: string;
  category?: 'person' | 'place' | 'note' | 'task' | 'other';
  relationship?: string;
  note?: string;
  timestamp: string;
}

export interface AssistantSettings {
  userName: string;
  personality: AssistantPersonality;
  femaleVoice: FemaleVoiceId;
  maleVoice: MaleVoiceId;
  speechSpeed: SpeechSpeed;
  /** Voice engine: 'gemini' = server Gemini TTS, 'native' = free on-device Google TTS. */
  ttsProvider?: 'gemini' | 'native';
  /** Selected on-device voice name (empty = auto best female/male voice). */
  nativeVoiceName?: string;
  micSensitivity: MicSensitivity;
  replyLength: ReplyLength;
  emotionalMode: boolean;
  continuousHandsFree: boolean;
  keepMemory: boolean;
  keepScreenAwake: boolean;
  customInstructions: string;
  rememberedItems?: RememberedItem[];
}

export type PaymentPlanId = 'free' | 'monthly' | 'yearly' | 'lifetime' | 'permanent' | 'permanent500';
export type PaymentMethod = 'upi' | 'card' | 'netbanking';

export interface PlanConfig {
  id: PaymentPlanId;
  title: string;
  price: string;
  amount: number;
  tokens: number;
  tokensLabel: string;
  validity: string;
  badge?: string;
  features: string[];
}

export interface TokenBalanceInfo {
  totalTokens: number;
  usedTokens: number;
  remainingTokens: number;
  expiryDate: string;
  planId: PaymentPlanId;
}

export interface PaymentStatusInfo {
  completed: boolean;
  planId: PaymentPlanId;
  amountLabel: string;
  method: PaymentMethod;
  receiptId: string | null;
  paidAt: string | null;
  payerEmail: string | null;
  tokens?: number;
  tokensLabel?: string;
  validity?: string;
}

export interface AccessUser {
  name: string;
  email: string;
}

export interface AccessStatusResponse {
  paymentCompleted: boolean;
  payment: PaymentStatusInfo;
  tokenBalance?: TokenBalanceInfo;
  permanent?: boolean;
  requiresAccountSetup: boolean;
  authenticated: boolean;
  user: AccessUser | null;
}

export interface PaymentSubmission {
  id: string;
  utr: string;
  payerName: string;
  payerEmail: string;
  planId: PaymentPlanId;
  amountLabel: string;
  method: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  createdAt: string;
  approvedAt?: string;
}

export interface VoiceLockProfile {
  isLocked: boolean;
  enrolledPassphrase: string;
  enrolledUserName: string;
  enrolledUserEmail: string;
  enrolledDate: string;
  adminDeviceLock: boolean;
  voicePrintEnrolled: boolean;
  speakerConfidence?: number;
  samplePitch?: number;
}

export interface PCAction {
  actionType:
    | 'youtube'
    | 'chrome'
    | 'code_app'
    | 'lock_control'
    | 'whatsapp'
    | 'open_app'
    | 'media_generation'
    | '3d_studio';
  target?: string;
  query?: string;
  url?: string;
  code?: string;
  language?: string;
  appName?: string;
  command?: string;
  phone?: string;
  message?: string;
  mediaType?: 'video' | 'image_3d' | 'video_to_3d' | 'game_3d';
  mediaPrompt?: string;
  sourceMediaUrl?: string;
}

export interface ChikkiAndroidBridge {
  isNativeAndroid: () => boolean;
  getAppVersion: () => string;
  getPackageName: () => string;
  getForegroundAppPackage?: () => string;
  setUserShortName?: (name: string) => void;
  getMemoryJson?: () => string;
  saveMemoryJson?: (json: string) => void;
  isDefaultAssistant: () => boolean;
  getPermissionSummaryJson: () => string;
  requestNativePermissions: () => void;
  openDefaultAssistantSettings: () => void;
  openAppPermissionsSettings: () => void;
  hasMicrophonePermission?: () => boolean;
  startWakeListening?: () => void;
  stopWakeListening?: () => void;
  pauseWakeService?: () => void;
  resumeWakeService?: () => void;
  setTtsPlaying?: (playing: boolean) => void;
  requestIgnoreBatteryOptimizations?: () => void;
  openOverlayPermissionSettings?: () => void;
  consumePendingQuery?: () => string | null;
  executeCommand?: (command: string) => string | null;
  isWakeEnabled?: () => boolean;
  isWakeServiceRunning?: () => boolean;
  getAssistantStatusJson?: () => string;
  setWakeEnabled?: (enabled: boolean) => void;
  isConversationMode?: () => boolean;
  setConversationMode?: (enabled: boolean) => void;
  openBatteryOptimizationSettings?: () => void;
  pickGoogleAccount?: () => void;
  checkForUpdates?: () => void;
  openYouTube?: (query: string) => void;
  openTarget?: (target: string, query: string) => void;
  openWhatsApp?: (phone: string, text: string) => void;
  openExternalUrl?: (url: string) => void;
  openAppPackage?: (packageName: string) => void;
  speakTextNative?: (text: string, language: string, isMale: boolean, voiceName?: string) => void;
  getNativeVoicesJson?: () => string;
  stopSpeaking?: () => void;
}

declare global {
  interface Window {
    ChikkiAndroid?: ChikkiAndroidBridge;
    __chikkiNativeTtsEnded?: () => void;
  }
}
