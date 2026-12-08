import React, { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  ExternalLink,
  Info,
  Mic,
  MinusCircle,
  Radio,
  Settings,
  Share2,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';

interface AndroidDefaultAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchAssistant: () => void;
}

type AssistantOption = 'none' | 'chatgpt' | 'google' | 'chikki';

export const AndroidDefaultAssistantModal: React.FC<AndroidDefaultAssistantModalProps> = ({
  isOpen,
  onClose,
  onLaunchAssistant,
}) => {
  const [selectedAssistant, setSelectedAssistant] = useState<AssistantOption>('chikki');
  const [showDirectGuide, setShowDirectGuide] = useState(false);

  if (!isOpen) return null;

  const handleOpenAndroidSettings = () => {
    // Attempt standard Android Voice Input / Assist Settings Intent URI
    try {
      window.location.href = 'intent:#Intent;action=android.settings.VOICE_INPUT_SETTINGS;end';
    } catch {
      // Fallback
      setShowDirectGuide(true);
    }
    // Also display the step-by-step guide
    setTimeout(() => {
      setShowDirectGuide(true);
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-3xl bg-[#121316] border border-cyan-500/30 text-slate-100 shadow-[0_0_60px_rgba(0,0,0,0.9)] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Native-style Android Settings Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#16171c]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -ml-1.5 rounded-full hover:bg-white/10 text-slate-300 transition-colors"
              title="Close"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex flex-col">
              <span className="text-[11px] font-mono text-cyan-400 uppercase tracking-widest">
                Android System Settings
              </span>
              <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                Default digital assistant app
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Exact Recreation of Android Assistant Picker Screen */}
          <div className="rounded-2xl bg-[#1b1c22] border border-white/10 overflow-hidden divide-y divide-white/5">
            {/* 1. None */}
            <button
              type="button"
              onClick={() => setSelectedAssistant('none')}
              className={`w-full flex items-center justify-between px-4 py-3.5 text-left transition-colors cursor-pointer ${
                selectedAssistant === 'none' ? 'bg-white/5' : 'hover:bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors border-slate-500">
                  {selectedAssistant === 'none' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  )}
                </div>
                <div className="w-8 h-8 rounded-full bg-rose-600/90 flex items-center justify-center text-white shrink-0">
                  <MinusCircle className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-slate-200">None</span>
              </div>
            </button>

            {/* 2. ChatGPT */}
            <button
              type="button"
              onClick={() => setSelectedAssistant('chatgpt')}
              className={`w-full flex items-center justify-between px-4 py-3.5 text-left transition-colors cursor-pointer ${
                selectedAssistant === 'chatgpt' ? 'bg-white/5' : 'hover:bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors border-slate-500">
                  {selectedAssistant === 'chatgpt' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  )}
                </div>
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-900 shrink-0 font-bold text-xs shadow-sm">
                  <Bot className="w-4 h-4 text-emerald-600" />
                </div>
                <span className="text-sm font-medium text-slate-200">ChatGPT</span>
              </div>
            </button>

            {/* 3. Google */}
            <button
              type="button"
              onClick={() => setSelectedAssistant('google')}
              className={`w-full flex items-center justify-between px-4 py-3.5 text-left transition-colors cursor-pointer ${
                selectedAssistant === 'google' ? 'bg-white/5' : 'hover:bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors border-slate-500">
                  {selectedAssistant === 'google' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  )}
                </div>
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-slate-900 shrink-0 font-bold text-sm shadow-sm">
                  <span className="bg-gradient-to-r from-blue-600 via-red-500 via-amber-500 to-emerald-600 bg-clip-text text-transparent font-black">
                    G
                  </span>
                </div>
                <span className="text-sm font-medium text-slate-200">Google</span>
              </div>
            </button>

            {/* 4. CHIKKI AI ASSISTANT (Selected / Recommended) */}
            <button
              type="button"
              onClick={() => setSelectedAssistant('chikki')}
              className={`w-full flex items-center justify-between px-4 py-3.5 text-left transition-colors cursor-pointer ${
                selectedAssistant === 'chikki'
                  ? 'bg-cyan-500/10 border-l-4 border-cyan-400'
                  : 'hover:bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="w-5 h-5 rounded-full border-2 border-cyan-400 flex items-center justify-center transition-colors shadow-[0_0_10px_rgba(34,211,238,0.5)]">
                  {selectedAssistant === 'chikki' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  )}
                </div>

                <div className="relative w-8 h-8 rounded-full overflow-hidden border border-cyan-400/50 shadow-[0_0_12px_rgba(34,211,238,0.3)] shrink-0 bg-slate-900">
                  <img
                    src="/icon-192.png"
                    alt="Chikki AI"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/pwa-192x192.png';
                    }}
                  />
                </div>

                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-cyan-200">Chikki AI Assistant</span>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-400/20 text-[10px] font-bold text-cyan-300 border border-cyan-400/30">
                      Recommended
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Smart Home · Voice AI · Code Builder · Biometric Lock
                  </span>
                </div>
              </div>

              {selectedAssistant === 'chikki' && (
                <div className="flex items-center gap-1 text-cyan-400 text-xs font-semibold shrink-0">
                  <Check className="w-4 h-4" />
                  <span className="hidden sm:inline">Active</span>
                </div>
              )}
            </button>
          </div>

          {/* Android Assist Apps Info Section from screenshot */}
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/5 text-slate-400 text-xs leading-relaxed">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p>
              Assist apps can help you based on information from the screen you're viewing. Some apps
              support both launcher and voice input services to give you integrated assistance.
            </p>
          </div>

          {/* Action Buttons: Set on Android & Test Assistant */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleOpenAndroidSettings}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(6,182,212,0.4)] transition-all cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>फ़ोन की सेटिंग्स में डिफ़ॉल्ट सेट करें (Open Android Settings)</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLaunchAssistant();
              }}
              className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/30 text-cyan-300 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Mic className="w-4 h-4 text-cyan-400" />
              <span>मोबाइल फ्लोटिंग असिस्टेंट टेस्ट करें (Launch Assistant Now)</span>
            </button>
          </div>

          {/* Step-by-Step Android Setup Instructions */}
          <div className="rounded-2xl bg-cyan-950/20 border border-cyan-500/20 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 text-cyan-300 font-bold">
              <Smartphone className="w-4 h-4" />
              <span>Android में चिक्की को डिफ़ॉल्ट असिस्टेंट कैसे बनाएं:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-300 leading-relaxed pl-1">
              <li>
                फ़ोन की <strong>Settings (सेटिंग्स)</strong> खोलें।
              </li>
              <li>
                <strong>Apps (ऐप्स)</strong> &gt; <strong>Default Apps (डिफ़ॉल्ट ऐप्स)</strong> पर
                टैप करें।
              </li>
              <li>
                <strong>Digital assistant app (डिजिटल असिस्टेंट ऐप)</strong> चुनें।
              </li>
              <li>
                वहां <strong>Chikki (या Chikki AI)</strong> पर टिक करें!
              </li>
              <li>
                अब फ़ोन का <strong>होम बटन दबाकर रखने पर</strong> या कोने से स्वाइप करने पर सीधे
                चिक्की खुल जाएगी!
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
