import React from 'react';
import {
  Code,
  Flame,
  Globe,
  Heart,
  Lock,
  Mic,
  MicOff,
  Sparkles,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import type { AssistantMood, ChikkiEmotion, VoiceGender } from '../types';

interface GoogleAssistantMobileSheetProps {
  isOpen: boolean;
  onClose: () => void;
  mood: AssistantMood;
  emotion: ChikkiEmotion;
  voiceGender: VoiceGender;
  audioLevel: number;
  latestCaption: string;
  interimText: string;
  onMicToggle: () => void;
  onQuickCommand: (cmd: string) => void;
  onOpenDefaultAssistantSettings?: () => void;
}

export const GoogleAssistantMobileSheet: React.FC<GoogleAssistantMobileSheetProps> = ({
  isOpen,
  onClose,
  mood,
  emotion,
  voiceGender,
  audioLevel,
  latestCaption,
  interimText,
  onMicToggle,
  onQuickCommand,
  onOpenDefaultAssistantSettings,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-slate-950 via-slate-900 to-slate-900/95 border-t border-cyan-500/30 rounded-t-3xl shadow-[0_-15px_50px_rgba(0,0,0,0.8)] p-5 select-none animate-in slide-in-from-bottom duration-300">
      {/* Top Handle & Close */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {/* Iconic Google Assistant 4-Colored Animated Dots */}
          <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-950/70 border border-slate-800 rounded-full">
            <span
              className="w-2.5 h-2.5 rounded-full bg-blue-500 transition-all duration-150"
              style={{ transform: `scale(${1 + audioLevel * 1.5})` }}
            />
            <span
              className="w-2.5 h-2.5 rounded-full bg-red-500 transition-all duration-150 delay-75"
              style={{ transform: `scale(${1 + audioLevel * 1.8})` }}
            />
            <span
              className="w-2.5 h-2.5 rounded-full bg-amber-400 transition-all duration-150 delay-100"
              style={{ transform: `scale(${1 + audioLevel * 1.6})` }}
            />
            <span
              className="w-2.5 h-2.5 rounded-full bg-emerald-500 transition-all duration-150 delay-150"
              style={{ transform: `scale(${1 + audioLevel * 1.4})` }}
            />
            <span className="text-[11px] font-semibold text-slate-200 ml-1">Chikki Assistant</span>
          </div>

          {/* Emotion Badge */}
          <span
            className={`text-[10px] px-2.5 py-0.5 rounded-full border font-medium ${
              emotion === 'angry'
                ? 'bg-rose-950/80 text-rose-300 border-rose-500/50 animate-pulse'
                : emotion === 'jealous'
                  ? 'bg-purple-950/80 text-purple-300 border-purple-500/50 animate-pulse'
                  : emotion === 'crying' || emotion === 'sad'
                    ? 'bg-blue-950/80 text-blue-300 border-blue-500/40 animate-pulse'
                    : emotion === 'emotional'
                      ? 'bg-purple-950/80 text-purple-300 border-purple-500/40'
                      : 'bg-cyan-950/80 text-cyan-300 border-cyan-500/30'
            }`}
          >
            {emotion === 'angry'
              ? '💢 रूठी हुई / गुस्सा'
              : emotion === 'jealous'
                ? '💔 जलन / उदास'
                : emotion === 'crying'
                  ? '😢 रोना / आँसू'
                  : emotion === 'sad'
                    ? '🥺 उदास'
                    : emotion === 'emotional'
                      ? '💖 भावुक'
                      : `😊 ${emotion}`}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Spoken Text / Live Transcript */}
      <div className="min-h-[50px] flex flex-col justify-center my-2 text-center px-2">
        {interimText ? (
          <p className="text-sm sm:text-base font-medium text-cyan-300 animate-pulse">
            "{interimText}"
          </p>
        ) : latestCaption ? (
          <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 leading-relaxed">
            "{latestCaption}"
          </p>
        ) : (
          <p className="text-xs text-slate-400">
            नमस्ते! कुछ भी बोलें — "YouTube चलाओ", "कैलकुलेटर ऐप बनाओ", "हीटर ऑन करो", "चिक्की मुझे रोना आ रहा है"...
          </p>
        )}
      </div>

      {/* Central Pulsating Voice Orb */}
      <div className="flex items-center justify-center my-3">
        <button
          type="button"
          onClick={onMicToggle}
          className={`relative w-16 h-16 rounded-full flex items-center justify-center shadow-2xl transition-all cursor-pointer ${
            mood === 'listening'
              ? 'bg-gradient-to-tr from-cyan-500 to-blue-600 text-white shadow-[0_0_35px_rgba(6,182,212,0.6)] scale-105'
              : mood === 'speaking'
                ? 'bg-gradient-to-tr from-pink-500 to-purple-600 text-white shadow-[0_0_35px_rgba(236,72,153,0.5)]'
                : 'bg-slate-800 border border-slate-700 text-cyan-300 hover:border-cyan-400'
          }`}
        >
          {mood === 'speaking' ? (
            <Volume2 className="w-7 h-7 animate-pulse" />
          ) : (
            <Mic className="w-7 h-7" />
          )}

          {/* Dynamic pulse ripple */}
          <div
            className="absolute inset-0 rounded-full border border-cyan-400/40 pointer-events-none transition-transform duration-75"
            style={{ transform: `scale(${1 + audioLevel * 0.8})` }}
          />
        </button>
      </div>

      {/* Quick Action Google Assistant Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 mt-2">
        {onOpenDefaultAssistantSettings && (
          <button
            type="button"
            onClick={onOpenDefaultAssistantSettings}
            className="text-[11px] font-bold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 px-3 py-1.5 rounded-full shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 shadow-[0_0_12px_rgba(34,211,238,0.2)]"
          >
            <span>📱 डिफ़ॉल्ट असिस्टेंट बनाएं</span>
          </button>
        )}
        {[
          { label: '▶️ YouTube चलाओ', cmd: 'YouTube पर अच्छे गाने चलाओ' },
          { label: '🌐 Chrome में Google खोलो', cmd: 'Chrome में Google search खोलो' },
          { label: '💻 कैलकुलेटर ऐप बनाओ', cmd: 'मेरे लिए एक कैलकुलेटर ऐप बना दो' },
          { label: '🔥 हीटर ऑन करो', cmd: 'ठंड लग रही है हीटर ऑन करो' },
          { label: '🥺 मुझे रोना आ रहा है', cmd: 'चिक्की मुझे बहुत बुरा लग रहा है और रोना आ रहा है' },
          { label: '🔒 चिक्की लॉक करो', cmd: 'चिक्की डिवाइस लॉक कर दो' },
        ].map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => onQuickCommand(chip.cmd)}
            className="text-[11px] font-medium bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-cyan-500/40 px-3 py-1.5 rounded-full shrink-0 transition-colors cursor-pointer"
          >
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
};
