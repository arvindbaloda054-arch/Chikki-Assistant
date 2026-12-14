import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Info,
  Mic,
  Settings,
  ShieldCheck,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';

interface AndroidDefaultAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchAssistant: () => void;
  onOpenStonic?: () => void;
}

interface NativePermStatus {
  microphone: boolean;
  camera: boolean;
  notifications: boolean;
  isDefaultAssistant: boolean;
}

export const AndroidDefaultAssistantModal: React.FC<AndroidDefaultAssistantModalProps> = ({
  isOpen,
  onClose,
  onLaunchAssistant,
  onOpenStonic,
}) => {
  const [hasNativeBridge, setHasNativeBridge] = useState(false);
  const [nativeStatus, setNativeStatus] = useState<NativePermStatus>({
    microphone: false,
    camera: false,
    notifications: false,
    isDefaultAssistant: false,
  });
  const [packageName, setPackageName] = useState('com.chikki.smarthome');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [assistantStatus, setAssistantStatus] = useState({
    wakeEnabled: true,
    serviceRunning: false,
    conversationMode: true,
  });

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);

    const refreshBridgeState = () => {
      const bridge = typeof window !== 'undefined' ? window.ChikkiAndroid : undefined;
      if (bridge && bridge.isNativeAndroid()) {
        setHasNativeBridge(true);
        try {
          setPackageName(bridge.getPackageName() || 'com.chikki.smarthome');
        } catch {
          setPackageName('com.chikki.smarthome');
        }
        try {
          const parsed = JSON.parse(bridge.getPermissionSummaryJson()) as Partial<NativePermStatus>;
          setNativeStatus({
            microphone: Boolean(parsed.microphone),
            camera: Boolean(parsed.camera),
            notifications: Boolean(parsed.notifications),
            isDefaultAssistant: Boolean(parsed.isDefaultAssistant ?? bridge.isDefaultAssistant()),
          });
        } catch {
          setNativeStatus((prev) => ({
            ...prev,
            isDefaultAssistant: Boolean(bridge.isDefaultAssistant()),
          }));
        }
        try {
          const parsedStatus = JSON.parse(bridge.getAssistantStatusJson()) as {
            wakeEnabled?: boolean;
            serviceRunning?: boolean;
            conversationMode?: boolean;
          };
          setAssistantStatus({
            wakeEnabled: Boolean(parsedStatus.wakeEnabled),
            serviceRunning: Boolean(parsedStatus.serviceRunning),
            conversationMode: Boolean(parsedStatus.conversationMode),
          });
        } catch {
          // Older native build without assistant status
        }
      } else {
        setHasNativeBridge(false);
      }
    };

    refreshBridgeState();
    const onPermEvent = () => refreshBridgeState();
    const onRoleEvent = () => refreshBridgeState();
    window.addEventListener('chikki-native-permissions-updated', onPermEvent);
    window.addEventListener('chikki-assistant-role-updated', onRoleEvent);
    const statusTimer = window.setInterval(refreshBridgeState, 2500);
    return () => {
      window.removeEventListener('chikki-native-permissions-updated', onPermEvent);
      window.removeEventListener('chikki-assistant-role-updated', onRoleEvent);
      window.clearInterval(statusTimer);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleOpenRealDefaultAssistantSettings = () => {
    const bridge = window.ChikkiAndroid;
    if (bridge && bridge.isNativeAndroid()) {
      bridge.openDefaultAssistantSettings();
      setFeedback('असली Android Default Digital Assistant सेटिंग्स/डायलॉग खोला गया है।');
      return;
    }

    try {
      window.location.href = 'intent:#Intent;action=android.settings.VOICE_INPUT_SETTINGS;end';
      setFeedback(
        'Android Voice / Digital Assistant Settings खोलने की कोशिश की गई। अगर आप ब्राउज़र या वेब-रैपर APK में हैं, तो पहले अपडेटेड composeApp Android APK इंस्टॉल करें।'
      );
    } catch {
      setFeedback('कृपया फ़ोन Settings > Apps > Default apps > Digital assistant app खोलें।');
    }
  };

  const handleOpenRealAppPermissions = () => {
    const bridge = window.ChikkiAndroid;
    if (bridge && bridge.isNativeAndroid()) {
      bridge.requestNativePermissions();
      bridge.openAppPermissionsSettings();
      setFeedback('फ़ोन की असली App Info > Permissions स्क्रीन खोली गई है।');
      return;
    }

    try {
      window.location.href = `intent:#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:${packageName};end`;
      setFeedback('App Info सेटिंग्स खोलने की कोशिश की गई।');
    } catch {
      setFeedback('फ़ोन Settings > Apps > Chikki Assistant > Permissions में जाएं।');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-3xl bg-[#121316] border border-cyan-500/30 text-slate-100 shadow-[0_0_60px_rgba(0,0,0,0.9)] overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto">
        {/* Header */}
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
                Real Android System Integration
              </span>
              <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                Default Digital Assistant &amp; App Permissions
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Real Environment Check */}
          <div
            className={`rounded-2xl p-4 border text-xs space-y-2 ${
              hasNativeBridge
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-100'
                : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                {hasNativeBridge ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span>
                  {hasNativeBridge
                    ? 'Native Chikki Android APK Detected'
                    : 'Running in Browser / Web-Wrapper APK'}
                </span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/40 border border-white/10">
                {packageName}
              </span>
            </div>

            {hasNativeBridge ? (
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div className="px-2.5 py-1.5 rounded-lg bg-black/30 border border-white/10">
                  Default Assistant:{' '}
                  <strong className={nativeStatus.isDefaultAssistant ? 'text-emerald-300' : 'text-amber-300'}>
                    {nativeStatus.isDefaultAssistant ? 'Active in OS' : 'Not Selected Yet'}
                  </strong>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-black/30 border border-white/10">
                  OS Mic Permission:{' '}
                  <strong className={nativeStatus.microphone ? 'text-emerald-300' : 'text-rose-300'}>
                    {nativeStatus.microphone ? 'Allowed' : 'Needed'}
                  </strong>
                </div>
              </div>
            ) : (
              <p className="leading-relaxed text-amber-100/90">
                अगर आपके फ़ोन के <strong>App Info &gt; Permissions</strong> में{' '}
                <em>"No permissions requested"</em> दिख रहा है या{' '}
                <strong>Default digital assistant app</strong> लिस्ट में सिर्फ़{' '}
                <em>None, ChatGPT, Google</em> आ रहे हैं, तो इसका कारण यह है कि अभी फ़ोन पर पुराना या
                वेब-रैपर APK इंस्टॉल है। ब्राउज़र/वेब-रैपर Android OS की सिस्टम लिस्ट में नहीं जुड़ सकता।
              </p>
            )}
          </div>

          {/* Background Assistant Controls */}
          {hasNativeBridge && (
            <div className="rounded-2xl bg-[#1b1c22] border border-white/10 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-cyan-300">
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Background Assistant</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    assistantStatus.serviceRunning
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-slate-700/40 text-slate-300 border-white/10'
                  }`}
                >
                  {assistantStatus.serviceRunning ? '● Active' : '○ Inactive'}
                </span>
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-slate-300">Enable Background Assistant (CHI KI wake word)</span>
                <input
                  type="checkbox"
                  checked={assistantStatus.wakeEnabled}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setAssistantStatus((prev) => ({ ...prev, wakeEnabled: enabled }));
                    if (enabled) window.ChikkiAndroid?.setWakeEnabled?.(true);
                    else window.ChikkiAndroid?.setWakeEnabled?.(false);
                  }}
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-slate-300">Conversation Mode (follow-up commands)</span>
                <input
                  type="checkbox"
                  checked={assistantStatus.conversationMode}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setAssistantStatus((prev) => ({ ...prev, conversationMode: enabled }));
                    window.ChikkiAndroid?.setConversationMode?.(enabled);
                  }}
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    window.ChikkiAndroid?.startWakeListening?.();
                    setFeedback('Background listening शुरू कर दी गई।');
                  }}
                  className="py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 font-semibold text-[11px] transition-colors"
                >
                  Start Listening
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.ChikkiAndroid?.stopWakeListening?.();
                    setFeedback('Background listening बंद कर दी गई।');
                  }}
                  className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 font-semibold text-[11px] transition-colors"
                >
                  Stop Listening
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Mic:{' '}
                  <strong className={nativeStatus.microphone ? 'text-emerald-300' : 'text-rose-300'}>
                    {nativeStatus.microphone ? 'Allowed' : 'Needed'}
                  </strong>
                </span>
                <span>
                  Wake word: <strong className="text-cyan-300">CHI KI</strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  window.ChikkiAndroid?.requestIgnoreBatteryOptimizations?.();
                  setFeedback('Battery optimization ignore dialog khola gaya hai — Allow kar dein taaki background listening band na ho.');
                }}
                className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/30 text-amber-300 font-semibold text-[11px] transition-colors"
              >
                Battery Optimization Ignore Karo (Background Listening)
              </button>
              <button
                type="button"
                onClick={() => {
                  window.ChikkiAndroid?.openOverlayPermissionSettings?.();
                  setFeedback('Floating bubble permission khula hai — Allow kar dein taaki app band ho to bhi bubble dikhe.');
                }}
                className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/30 text-cyan-200 font-semibold text-[11px] transition-colors"
              >
                Floating Bubble Permission (Display Over Apps)
              </button>
              <button
                type="button"
                onClick={() => onOpenStonic?.()}
                className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500/25 to-violet-500/25 hover:from-cyan-500/35 hover:to-violet-500/35 border border-cyan-400/50 text-cyan-100 font-bold text-[11px] transition-colors"
              >
                STONIC AI Experience (Website Features)
              </button>
              <p className="text-[10px] leading-relaxed text-slate-400">
                <strong className="text-cyan-300">Background Mode (0 tokens):</strong> app band ho to bhi sirf phone actions — WhatsApp/Instagram message, Chrome search, apps, torch, settings (Accessibility se).{' '}
                <strong className="text-cyan-300">In-App Mode:</strong> app kholkar baat karo to full AI jawab aur coding (tokens lagte hain).
              </p>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Always-on listening ke liye notifications allowed rakhein aur battery optimization se
                Chikki ko exempt karein. Force-stop karne par Android service band kar deta hai.
              </p>
            </div>
          )}

          {/* Native APK Fix Summary */}
          <div className="rounded-2xl bg-[#1b1c22] border border-white/10 p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-cyan-300 font-semibold">
              <Wrench className="w-4 h-4 shrink-0" />
              <span>Real Android OS Integration (composeApp APK):</span>
            </div>
            <ul className="space-y-1.5 text-slate-300 pl-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  <strong>AndroidManifest.xml</strong> में{' '}
                  <code className="text-cyan-300">RECORD_AUDIO</code>,{' '}
                  <code className="text-cyan-300">CAMERA</code>,{' '}
                  <code className="text-cyan-300">POST_NOTIFICATIONS</code> और{' '}
                  <code className="text-cyan-300">ChikkiVoiceInteractionService</code> सेट कर दिए गए हैं।
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  <code className="text-cyan-300">voice_interaction_service.xml</code> और{' '}
                  <code className="text-cyan-300">recognition_service.xml</code> को असली Android OS
                  स्पेसिफिकेशन के हिसाब से फिक्स कर दिया गया है ताकि <strong>Chikki Assistant</strong>{' '}
                  असली <em>Default digital assistant app</em> लिस्ट में दिखे।
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  अपडेटेड <strong>composeApp</strong> प्रोजेक्ट से नया APK बनाकर फ़ोन में इंस्टॉल करते ही
                  दोनों असली सिस्टम स्क्रीन में दिखने लगेंगे।
                </span>
              </li>
            </ul>
          </div>

          {/* Real System Action Buttons */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleOpenRealDefaultAssistantSettings}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(6,182,212,0.35)] transition-all cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Open Android Default Assistant Settings (असली सेटिंग)</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </button>

            <button
              type="button"
              onClick={handleOpenRealAppPermissions}
              className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-emerald-500/35 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Open Phone App Info &amp; Permissions (ऐप परमिशन खोलें)</span>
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
              <span>Launch Chikki Voice Assistant Now</span>
            </button>
          </div>

          {feedback && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-xs leading-relaxed">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-400" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/5 text-slate-400 text-[11px] leading-relaxed">
            <Smartphone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong>APK कैसे अपडेट करें:</strong> Android Studio में इस प्रोजेक्ट का{' '}
              <code>composeApp</code> खोलें और <strong>Build &gt; Build APK(s)</strong> चलाकर नया APK
              फ़ोन में इंस्टॉल करें।
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
