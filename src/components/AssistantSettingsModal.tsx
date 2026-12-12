import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, LogOut, Play, RotateCcw, ShieldCheck, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  AssistantPersonality,
  AssistantSettings,
  FemaleVoiceId,
  LanguageMode,
  MaleVoiceId,
  MicSensitivity,
  ReplyLength,
  SpeechSpeed,
  VoiceGender,
} from '../types';

interface AssistantSettingsModalProps {
  open: boolean;
  settings: AssistantSettings;
  language: LanguageMode;
  voiceGender: VoiceGender;
  voiceEnabled: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AssistantSettings>) => void;
  onChangeLanguage: (lang: LanguageMode) => void;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onToggleVoiceEnabled: () => void;
  onTestVoice: () => void;
  onClearHistory: () => void;
  onResetDefaults: () => void;
  onOpenPermissions: () => void;
  onSignOut: () => void;
}

export function AssistantSettingsModal({
  open,
  settings,
  language,
  voiceGender,
  voiceEnabled,
  onClose,
  onUpdateSettings,
  onChangeLanguage,
  onChangeVoiceGender,
  onToggleVoiceEnabled,
  onTestVoice,
  onClearHistory,
  onResetDefaults,
  onOpenPermissions,
  onSignOut,
}: AssistantSettingsModalProps) {
  // On-device Google voices (free, no server/key) for the native provider.
  const [nativeVoices, setNativeVoices] = useState<
    Array<{ name: string; languageTag: string; gender: string }>
  >([]);
  const nativeBridgeAvailable =
    typeof window !== 'undefined' &&
    Boolean(
      (
        window as unknown as {
          ChikkiAndroid?: { getNativeVoicesJson?: () => string };
        }
      ).ChikkiAndroid?.getNativeVoicesJson
    );

  useEffect(() => {
    if (settings.ttsProvider !== 'native') return;
    const bridge = (
      window as unknown as {
        ChikkiAndroid?: { getNativeVoicesJson?: () => string };
      }
    ).ChikkiAndroid;
    if (!bridge?.getNativeVoicesJson) return;
    let cancelled = false;
    let tries = 0;
    const poll = () => {
      if (cancelled) return;
      try {
        const parsed = JSON.parse(bridge.getNativeVoicesJson() as string) as {
          ready?: boolean;
          voices?: Array<{ name: string; languageTag: string; gender: string }>;
        };
        if (parsed.ready && Array.isArray(parsed.voices)) {
          setNativeVoices(parsed.voices);
          return;
        }
      } catch {
        // Keep polling until the on-device TTS engine is ready
      }
      if (++tries < 12) {
        window.setTimeout(poll, 700);
      }
    };
    poll();
    return () => {
      cancelled = true;
    };
  }, [settings.ttsProvider]);

  const previewNativeVoice = (voice: { name: string; languageTag: string; gender: string }) => {
    const bridge = (
      window as unknown as {
        ChikkiAndroid?: {
          speakTextNative?: (t: string, l: string, m: boolean, v?: string) => void;
          stopSpeaking?: () => void;
        };
      }
    ).ChikkiAndroid;
    if (!bridge?.speakTextNative) return;
    bridge.stopSpeaking?.();
    const isHindi = voice.languageTag.toLowerCase().startsWith('hi');
    const sample = isHindi
      ? 'नमस्ते! मैं चिक्की हूँ, बताइए मैं आपकी क्या मदद कर सकती हूँ?'
      : "Hello! I'm Chikki. How can I help you today?";
    bridge.speakTextNative(sample, isHindi ? 'hindi' : 'english', voice.gender === 'male', voice.name);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Chikki Assistant Settings"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#070f24] border border-cyan-500/25 shadow-2xl overflow-hidden text-slate-100"
          >
            {/* Header */}
            <div className="shrink-0 px-5 py-4 border-b border-cyan-500/15 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-cyan-300 shrink-0" />
                <h2 className="font-display text-base font-semibold tracking-wide text-slate-100 truncate">
                  Assistant Settings
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-xl bg-slate-900/90 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
              {/* 1. Profile & Personality */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold tracking-wide text-cyan-300/90">
                  Identity & Personality
                </h3>

                <div className="space-y-1.5">
                  <label htmlFor="chikki-user-name" className="block text-xs text-slate-300">
                    Your Name / Nickname (short name Chikki will use to address you)
                  </label>
                  <input
                    id="chikki-user-name"
                    type="text"
                    value={settings.userName}
                    onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                    placeholder="e.g. Dost, Boss, Rahul..."
                    maxLength={40}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-300">Personality Style</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                    {(
                      [
                        { id: 'caring', label: 'Caring' },
                        { id: 'playful', label: 'Playful' },
                        { id: 'calm', label: 'Calm' },
                        { id: 'focused', label: 'Focused' },
                      ] as { id: AssistantPersonality; label: string }[]
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onUpdateSettings({ personality: item.id })}
                        className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          settings.personality === item.id
                            ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs text-slate-300">Reply Length</span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                      {(
                        [
                          { id: 'short', label: 'Short' },
                          { id: 'balanced', label: 'Medium' },
                          { id: 'detailed', label: 'Detailed' },
                        ] as { id: ReplyLength; label: string }[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onUpdateSettings({ replyLength: item.id })}
                          className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.replyLength === item.id
                              ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-cyan-500/15">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200">Emotional Tone</div>
                      <div className="text-[11px] text-slate-400">Warm feelings & empathy</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ emotionalMode: !settings.emotionalMode })}
                      aria-pressed={settings.emotionalMode}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                        settings.emotionalMode
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {settings.emotionalMode ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </section>

              <hr className="border-cyan-500/15" />

              {/* 2. Voice & Language */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-cyan-300/90">
                    Voice, Language & Audio
                  </h3>
                  <button
                    type="button"
                    onClick={onTestVoice}
                    className="min-h-[36px] px-3 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Test Voice</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs text-slate-300">Language</span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                      {(
                        [
                          { id: 'hinglish', label: 'Hinglish' },
                          { id: 'hindi', label: 'हिंदी' },
                          { id: 'english', label: 'English' },
                        ] as { id: LanguageMode; label: string }[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onChangeLanguage(item.id)}
                          className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            language === item.id
                              ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs text-slate-300">Voice Persona</span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                      <button
                        type="button"
                        onClick={() => onChangeVoiceGender('female')}
                        className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          voiceGender === 'female'
                            ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Female
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeVoiceGender('male')}
                        className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          voiceGender === 'male'
                            ? 'bg-sky-500/25 text-sky-100 border border-sky-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Male
                      </button>
                    </div>
                  </div>
                </div>

                {/* Voice provider: free on-device Google TTS vs Gemini server voice */}
                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-300">Voice Provider</span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ttsProvider: 'native' })}
                      className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                        settings.ttsProvider === 'native'
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Google Native (Free)
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ttsProvider: 'voiceai' })}
                      className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                        settings.ttsProvider === 'voiceai'
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Voice.ai
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ttsProvider: 'gemini' })}
                      className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                        settings.ttsProvider === 'gemini'
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Gemini AI
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Google Native = phone ke andar free awaaz, bina internet/server. Voice.ai = sabse natural human voice (English replies me; Hindi me Gemini chalegi). Gemini = online voice, internet chahiye.
                  </p>
                </div>

                {settings.ttsProvider === 'native' && (
                  <div className="space-y-2">
                    <span className="block text-xs text-slate-300">Google Voice (Hindi / English)</span>
                    {!nativeBridgeAvailable ? (
                      <p className="text-[11px] text-slate-500">
                        Native voices sirf Android app me milenge. Web par Gemini voice chalegi.
                      </p>
                    ) : nativeVoices.length === 0 ? (
                      <p className="text-[11px] text-slate-400">Voices load ho rahi hain…</p>
                    ) : (
                      <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
                        {nativeVoices.map((v) => {
                          const active = (settings.nativeVoiceName || '') === v.name;
                          return (
                            <div
                              key={v.name}
                              className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
                                active
                                  ? 'bg-cyan-500/20 border-cyan-400/50'
                                  : 'bg-slate-900/80 border-cyan-500/15'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onUpdateSettings({ nativeVoiceName: v.name })}
                                className="flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <span className="block text-xs text-slate-100 truncate">{v.name}</span>
                                <span className="block text-[10px] text-slate-400">
                                  {v.languageTag} ·{' '}
                                  {v.gender === 'female' ? 'Female' : v.gender === 'male' ? 'Male' : 'Voice'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => previewNativeVoice(v)}
                                aria-label={`Preview ${v.name}`}
                                title="Voice preview suno"
                                className="min-h-[32px] px-2.5 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-cyan-100 hover:bg-cyan-500/30 flex items-center gap-1 text-[11px] font-medium shrink-0 cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ nativeVoiceName: '' })}
                      className="text-[11px] text-cyan-300 hover:text-cyan-200 cursor-pointer"
                    >
                      Auto best female voice (recommended)
                    </button>
                  </div>
                )}

                {settings.ttsProvider === 'gemini' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs text-slate-300">Female Voice Tone</span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                      {(
                        [
                          { id: 'Kore', label: 'Kore · Warm' },
                          { id: 'Zephyr', label: 'Zephyr · Bright' },
                        ] as { id: FemaleVoiceId; label: string }[]
                      ).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => onUpdateSettings({ femaleVoice: v.id })}
                          className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.femaleVoice === v.id
                              ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs text-slate-300">Male Voice Tone</span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                      {(
                        [
                          { id: 'Fenrir', label: 'Fenrir · Deep' },
                          { id: 'Charon', label: 'Charon · Calm' },
                        ] as { id: MaleVoiceId; label: string }[]
                      ).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => onUpdateSettings({ maleVoice: v.id })}
                          className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.maleVoice === v.id
                              ? 'bg-sky-500/25 text-sky-100 border border-sky-400/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs text-slate-300">Speech Speed</span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                      {(
                        [
                          { id: 'slow', label: 'Slow' },
                          { id: 'normal', label: 'Normal' },
                          { id: 'fast', label: 'Fast' },
                        ] as { id: SpeechSpeed; label: string }[]
                      ).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onUpdateSettings({ speechSpeed: s.id })}
                          className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.speechSpeed === s.id
                              ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-cyan-500/15">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200">Voice Output</div>
                      <div className="text-[11px] text-slate-400">Speak replies aloud</div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleVoiceEnabled}
                      aria-pressed={voiceEnabled}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                        voiceEnabled
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {voiceEnabled ? 'ON' : 'Muted'}
                    </button>
                  </div>
                </div>
              </section>

              <hr className="border-cyan-500/15" />

              {/* 3. Microphone & Hands-Free */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold tracking-wide text-cyan-300/90">
                  Microphone & Hands-Free
                </h3>

                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-300">Mic Detection Sensitivity</span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-cyan-500/20">
                    {(
                      [
                        { id: 'low', label: 'Noisy Room' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'high', label: 'High / Soft Voice' },
                      ] as { id: MicSensitivity; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateSettings({ micSensitivity: m.id })}
                        className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          settings.micSensitivity === m.id
                            ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-cyan-500/15">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200">Auto Follow-Up</div>
                      <div className="text-[11px] text-slate-400">Keep listening after reply</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ continuousHandsFree: !settings.continuousHandsFree })
                      }
                      aria-pressed={settings.continuousHandsFree}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                        settings.continuousHandsFree
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {settings.continuousHandsFree ? 'ON' : 'Single Turn'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-cyan-500/15">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200">Screen Wake Lock</div>
                      <div className="text-[11px] text-slate-400">Prevent phone sleep in voice</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ keepScreenAwake: !settings.keepScreenAwake })
                      }
                      aria-pressed={settings.keepScreenAwake}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                        settings.keepScreenAwake
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {settings.keepScreenAwake ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </section>

              <hr className="border-cyan-500/15" />

              {/* 4. Memory & Custom Instructions */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-cyan-300/90">
                    Memory & Custom Instructions
                  </h3>
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="min-h-[34px] px-2.5 rounded-lg bg-slate-900/90 border border-rose-500/30 text-xs text-rose-200 hover:bg-rose-950/50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Chat</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-cyan-500/15">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200">Conversation Memory</div>
                    <div className="text-[11px] text-slate-400">Remember recent messages for context</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ keepMemory: !settings.keepMemory })}
                    aria-pressed={settings.keepMemory}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                      settings.keepMemory
                        ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                        : 'bg-slate-800 text-slate-400 border border-white/10'
                    }`}
                  >
                    {settings.keepMemory ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="chikki-custom-notes" className="block text-xs text-slate-300">
                    Custom Instructions (Always follow these preferences)
                  </label>
                  <textarea
                    id="chikki-custom-notes"
                    rows={3}
                    value={settings.customInstructions}
                    onChange={(e) => onUpdateSettings({ customInstructions: e.target.value })}
                    placeholder="e.g. Heater default level 2 rakhna, raat mein lights warm rakhna, subah motivational wish karna..."
                    maxLength={400}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-cyan-500/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
                  />
                </div>
              </section>

              <hr className="border-cyan-500/15" />

              {/* 5. Assistant Capabilities & AI Details */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold tracking-wide text-cyan-300/90">
                  AI Engine & Detailed Capabilities
                </h3>
                <div className="text-xs text-slate-300 leading-relaxed space-y-2 bg-slate-900/60 p-4 rounded-2xl border border-cyan-500/15">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                    <div><strong className="text-cyan-300">LLM Core:</strong> Gemini 3.5 Flash-Lite / 4-Hydrogen</div>
                    <div><strong className="text-cyan-300">Voice Engine:</strong> Real Human Neural TTS (Kore, Fenrir, Zephyr)</div>
                    <div><strong className="text-cyan-300">Emotional Spectrum:</strong> Happy, Sad, Crying, Angry, Jealous, Caring</div>
                    <div><strong className="text-cyan-300">Smart Home & Tools:</strong> Heater, AC, Lights, YouTube, Chrome, Apps</div>
                    <div><strong className="text-cyan-300">Media & 3D Studio:</strong> AI Video Gen, 3D Image Renders, Video-to-3D</div>
                    <div><strong className="text-cyan-300">Memory & Security:</strong> Persistent Vault, Voice Biometrics Lock</div>
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      window.ChikkiAndroid?.checkForUpdates?.();
                    }}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-semibold hover:bg-emerald-500/25 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Check for Updates (नया वर्जन चेक करें)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPermissions();
                    }}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-semibold hover:bg-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Allow All Permissions (माइक, चैट और सब अलाउ करें)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSignOut();
                    }}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-semibold hover:bg-rose-900/70 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Log Out (खाता लॉग आउट करें)</span>
                  </button>
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="shrink-0 px-5 py-3.5 border-t border-cyan-500/15 bg-slate-950/70 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onResetDefaults}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 border border-white/10 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-5 rounded-xl bg-cyan-400 text-slate-950 text-xs font-semibold hover:bg-cyan-300 whitespace-nowrap"
              >
                Save & Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
