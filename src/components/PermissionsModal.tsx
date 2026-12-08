import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Camera,
  CheckCircle2,
  Database,
  MessageSquare,
  Mic,
  ShieldCheck,
  Volume2,
  X,
  AlertCircle,
} from 'lucide-react';

export type PermStatus = 'granted' | 'denied' | 'prompt' | 'unavailable';

export interface PermissionSummary {
  microphone: PermStatus;
  camera: PermStatus;
  notifications: PermStatus;
  audio: PermStatus;
  chatStorage: PermStatus;
}

interface PermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlockAudio: () => void;
  onPermissionsUpdated?: (summary: PermissionSummary) => void;
}

export async function queryAllPermissions(): Promise<PermissionSummary> {
  let microphone: PermStatus = 'prompt';
  let camera: PermStatus = 'prompt';
  let notifications: PermStatus = 'prompt';
  let audio: PermStatus = 'granted';
  let chatStorage: PermStatus = 'granted';

  try {
    if (navigator.permissions && navigator.permissions.query) {
      try {
        const micPerm = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        microphone = micPerm.state as PermStatus;
      } catch {
        microphone = navigator.mediaDevices ? 'prompt' : 'unavailable';
      }

      try {
        const camPerm = await navigator.permissions.query({ name: 'camera' as PermissionName });
        camera = camPerm.state as PermStatus;
      } catch {
        camera = navigator.mediaDevices ? 'prompt' : 'unavailable';
      }
    }
  } catch {
    // Ignore unsupported permissions query
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    notifications =
      Notification.permission === 'granted'
        ? 'granted'
        : Notification.permission === 'denied'
          ? 'denied'
          : 'prompt';
  } else {
    notifications = 'unavailable';
  }

  try {
    localStorage.setItem('__chikki_perm_test', '1');
    localStorage.removeItem('__chikki_perm_test');
    chatStorage = 'granted';
  } catch {
    chatStorage = 'denied';
  }

  if (typeof window !== 'undefined') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      audio = 'unavailable';
    }
  }

  if (typeof window !== 'undefined' && window.ChikkiAndroid?.isNativeAndroid()) {
    try {
      const nativePerms = JSON.parse(window.ChikkiAndroid.getPermissionSummaryJson()) as {
        microphone?: boolean;
        camera?: boolean;
        notifications?: boolean;
      };
      if (nativePerms.microphone) microphone = 'granted';
      if (nativePerms.camera) camera = 'granted';
      if (nativePerms.notifications) notifications = 'granted';
    } catch {
      // Ignore native bridge parse fallback
    }
  }

  return { microphone, camera, notifications, audio, chatStorage };
}

export async function requestAllChikkiPermissions(
  onUnlockAudio: () => void
): Promise<{ summary: PermissionSummary; errorMsg: string | null }> {
  let errorMsg: string | null = null;

  // 0. If running inside the native Chikki Android APK, trigger Android OS runtime permission prompt
  if (typeof window !== 'undefined' && window.ChikkiAndroid?.isNativeAndroid()) {
    try {
      window.ChikkiAndroid.requestNativePermissions();
    } catch {
      // Ignore
    }
  }

  // 1. Unlock Audio & Speaker Playback
  try {
    onUnlockAudio();
  } catch {
    // Ignore
  }

  // 2. Request Microphone Permission
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStream.getTracks().forEach((track) => track.stop());
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errorMsg = `माइक परमिशन ब्लॉक है (${msg})। कृपया ब्राउज़र सेटिंग्स से Allow करें।`;
    }

    // 3. Request Camera Permission (graceful if no camera present)
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
      camStream.getTracks().forEach((track) => track.stop());
    } catch {
      // Camera might not exist on desktop or may be optional; do not override mic error
    }
  } else {
    errorMsg = 'इस ब्राउज़र में माइक/मीडिया एक्सेस उपलब्ध नहीं है।';
  }

  // 4. Request Notification Permission
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      // Ignore
    }
  }

  // 5. Request Persistent Storage for Chat & Memory
  try {
    if (navigator.storage && navigator.storage.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Ignore
  }

  const summary = await queryAllPermissions();
  return { summary, errorMsg };
}

export const PermissionsModal: React.FC<PermissionsModalProps> = ({
  isOpen,
  onClose,
  onUnlockAudio,
  onPermissionsUpdated,
}) => {
  const [summary, setSummary] = useState<PermissionSummary>({
    microphone: 'prompt',
    camera: 'prompt',
    notifications: 'prompt',
    audio: 'granted',
    chatStorage: 'granted',
  });
  const [requesting, setRequesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const refresh = useCallback(async () => {
    const res = await queryAllPermissions();
    setSummary(res);
    onPermissionsUpdated?.(res);
  }, [onPermissionsUpdated]);

  useEffect(() => {
    if (isOpen) {
      setStatusMessage(null);
      setIsError(false);
      void refresh();
    }
  }, [isOpen, refresh]);

  const handleAllowAll = async () => {
    setRequesting(true);
    setStatusMessage(null);
    setIsError(false);

    const { summary: next, errorMsg } = await requestAllChikkiPermissions(onUnlockAudio);
    setSummary(next);
    onPermissionsUpdated?.(next);
    setRequesting(false);

    if (errorMsg || next.microphone === 'denied') {
      setIsError(true);
      setStatusMessage(
        errorMsg ||
          'ब्राउज़र के एड्रेस बार में लॉक (🔒) आइकन पर क्लिक करके Microphone और Camera को Allow करें।'
      );
    } else {
      setIsError(false);
      setStatusMessage('माइक, चैट, आवाज़ और सभी जरूरी परमिशन अलाउ हो चुकी हैं!');
    }
  };

  const renderBadge = (status: PermStatus) => {
    if (status === 'granted') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-medium">
          <CheckCircle2 className="w-3 h-3" />
          Allowed
        </span>
      );
    }
    if (status === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-300 text-[11px] font-medium">
          <AlertCircle className="w-3 h-3" />
          Blocked
        </span>
      );
    }
    if (status === 'unavailable') {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-400 text-[11px]">
          N/A
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-medium">
        Prompt / Ready
      </span>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="App Permissions"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-[#070f24] border border-cyan-500/30 shadow-2xl overflow-hidden text-slate-100"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-cyan-500/15 flex items-center justify-between gap-3 bg-slate-950/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Permissions Center (परमिशन सेटिंग्स)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    माइक, चैट, स्पीकर और कैमरे के सभी परमिशन एक टैप में चालू करें
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center"
                aria-label="Close permissions dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/70 border border-cyan-500/15">
                <div className="flex items-center gap-3 min-w-0">
                  <Mic className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">Microphone (माइक)</div>
                    <div className="text-[11px] text-slate-400">वॉइस बात और हैंड्स-फ्री सुनने के लिए</div>
                  </div>
                </div>
                {renderBadge(summary.microphone)}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/70 border border-cyan-500/15">
                <div className="flex items-center gap-3 min-w-0">
                  <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">Chat & Memory (चैट व मेमोरी)</div>
                    <div className="text-[11px] text-slate-400">चैट हिस्ट्री और याद रखे गए नाम सेव करने के लिए</div>
                  </div>
                </div>
                {renderBadge(summary.chatStorage)}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/70 border border-cyan-500/15">
                <div className="flex items-center gap-3 min-w-0">
                  <Volume2 className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">Voice Playback (आवाज़ व स्पीकर)</div>
                    <div className="text-[11px] text-slate-400">चिक्की की आवाज़ और AI रिप्लाई सुनने के लिए</div>
                  </div>
                </div>
                {renderBadge(summary.audio)}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/70 border border-cyan-500/15">
                <div className="flex items-center gap-3 min-w-0">
                  <Camera className="w-4 h-4 text-purple-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">Camera (कैमरा)</div>
                    <div className="text-[11px] text-slate-400">QR स्कैनर और 3D मीडिया फीचर्स के लिए</div>
                  </div>
                </div>
                {renderBadge(summary.camera)}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/70 border border-cyan-500/15">
                <div className="flex items-center gap-3 min-w-0">
                  <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">Notifications (नोटिफिकेशन)</div>
                    <div className="text-[11px] text-slate-400">रिमाइंडर और स्मार्ट होम अलर्ट्स के लिए</div>
                  </div>
                </div>
                {renderBadge(summary.notifications)}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/70 border border-cyan-500/15">
                <div className="flex items-center gap-3 min-w-0">
                  <Database className="w-4 h-4 text-teal-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">AI Chat & Media Access</div>
                    <div className="text-[11px] text-slate-400">चैट, वीडियो स्टूडियो और सभी टूल्स एक्टिव</div>
                  </div>
                </div>
                {renderBadge('granted')}
              </div>

              {statusMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs ${
                    isError
                      ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                      : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                  }`}
                >
                  {statusMessage}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-cyan-500/15 bg-slate-950/70 flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (window.ChikkiAndroid?.isNativeAndroid()) {
                    window.ChikkiAndroid.openAppPermissionsSettings();
                  } else {
                    window.location.href =
                      'intent:#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:com.chikki.smarthome;end';
                  }
                }}
                className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl bg-slate-900 border border-emerald-500/35 text-xs font-medium text-emerald-300 hover:bg-slate-800 cursor-pointer"
              >
                Phone App Info
              </button>
              <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => void handleAllowAll()}
                  disabled={requesting}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 text-xs font-bold hover:from-cyan-300 hover:to-sky-300 shadow-[0_0_20px_rgba(34,211,238,0.35)] disabled:opacity-50 cursor-pointer"
                >
                  {requesting ? 'Requesting...' : 'Allow All Permissions (सभी अलाउ करें)'}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
