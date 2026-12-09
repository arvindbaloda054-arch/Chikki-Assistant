import React from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { useAppUpdate } from '../hooks/useAppUpdate';

export const AppUpdatePrompt: React.FC = () => {
  const { updateAvailable, latest, currentVersion, checking, applyUpdate, dismiss } = useAppUpdate();

  if (!updateAvailable || !latest) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex justify-center p-3 pointer-events-none">
      <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-gradient-to-r from-cyan-950/95 via-slate-900/95 to-indigo-950/95 border border-cyan-500/40 p-3.5 shadow-[0_0_30px_rgba(34,211,238,0.25)] backdrop-blur-md">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
            <Download className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-xs font-bold text-cyan-200">नया अपडेट उपलब्ध है</h4>
            <p className="text-[11px] text-slate-400 leading-snug">
              Version {latest.version} available · आपके पास {currentVersion} है
              {latest.notes ? ` · ${latest.notes}` : ''}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void applyUpdate()}
                className="px-3 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 transition-colors shadow-[0_0_15px_rgba(34,211,238,0.35)]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>Update Now</span>
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-cyan-200"
              >
                Later
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="p-1 rounded-lg bg-slate-800/70 text-slate-400 hover:text-cyan-200 shrink-0"
            aria-label="Dismiss update"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
