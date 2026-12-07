import React, { useState } from 'react';
import { Smartphone, Download, Check, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'banner' | 'modal' }> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  // If already running inside standalone PWA, hide install prompt
  if (isInstalled) {
    return (
      <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] text-emerald-300">
        <Check className="w-3.5 h-3.5" />
        <span>Mobile App Installed</span>
      </div>
    );
  }

  const handleInstallClick = async () => {
    const success = await install();
    if (success) {
      setJustInstalled(true);
      setTimeout(() => setJustInstalled(false), 3000);
    }
  };

  if (variant === 'banner') {
    return (
      <div className="rounded-2xl bg-gradient-to-r from-cyan-950/80 via-slate-900 to-indigo-950/80 border border-cyan-500/30 p-3.5 flex items-center justify-between gap-3 shadow-[0_0_20px_rgba(34,211,238,0.15)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-cyan-200">
              फोन में गूगल असिस्टेंट की तरह जोड़ें (Install Chikki)
            </h4>
            <p className="text-[11px] text-slate-400">
              होम स्क्रीन पर ऐप की तरह इंस्टॉल करें और बिना ब्राउज़र हैंड्स-फ्री बात करें।
            </p>
          </div>
        </div>

        {isInstallable ? (
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors shadow-[0_0_15px_rgba(34,211,238,0.3)]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install on Phone</span>
          </button>
        ) : isIOS ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-medium text-cyan-200 shrink-0"
          >
            Install on iPhone
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              alert('फोन के Chrome मेनू (⋮) पर जाकर "Add to Home screen" या "Install app" चुनें।');
            }}
            className="px-3 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-semibold text-cyan-200 shrink-0"
          >
            Install Guide
          </button>
        )}

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-cyan-500/30 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-cyan-200">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg bg-slate-800 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Safari ब्राउज़र में नीचे दिए गए <strong>Share (शेयर)</strong> आइकन पर टैप करें।<br />
                2. नीचे स्क्रॉल करके <strong>"Add to Home Screen"</strong> चुनें।
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Header Button
  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="h-8 sm:h-9 flex items-center gap-1.5 px-2 sm:px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[11px] sm:text-xs font-medium text-cyan-200 transition-colors shadow-[0_0_12px_rgba(34,211,238,0.2)] whitespace-nowrap shrink-0"
          title="Install Chikki as Mobile App"
        >
          <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="hidden md:inline">Install on Mobile</span>
          <span className="md:hidden">Install</span>
        </button>
      ) : isIOS ? (
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="h-8 sm:h-9 flex items-center gap-1.5 px-2 sm:px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] sm:text-xs font-medium text-slate-300 whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>Install</span>
        </button>
      ) : null}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-cyan-500/30 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-cyan-200">Install on iPhone / iPad</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 rounded-lg bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              1. Safari में <strong>Share</strong> बटन पर टैप करें।<br />
              2. <strong>"Add to Home Screen"</strong> पर टैप करें।
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
