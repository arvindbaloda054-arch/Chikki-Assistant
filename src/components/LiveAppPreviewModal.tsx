import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, Play, X } from 'lucide-react';

/**
 * Extracts HTML/JS code from an AI reply (fenced code blocks first, then a
 * raw HTML slice) so generated games/apps open instead of showing blank.
 */
export function extractHtmlCode(text: string): string | null {
  if (!text) return null;
  const fences = [...text.matchAll(/```(?:html|javascript|js|typescript|ts|css)?\s*\n?([\s\S]*?)```/gi)];
  const candidates = fences
    .map((m) => m[1].trim())
    .filter((c) => c && (c.includes('<') || /\b(function|const|let|var)\b/.test(c)));
  if (candidates.length > 0) {
    candidates.sort((a, b) => b.length - a.length);
    return candidates[0];
  }
  const start = text.indexOf('<');
  if (start >= 0) {
    const slice = text.slice(start).trim();
    if (slice.includes('</')) {
      return slice;
    }
  }
  return null;
}

/**
 * Normalizes AI-generated code into a complete HTML document for the
 * preview iframe (the srcDoc equivalent of loadDataWithBaseURL): full
 * documents pass through, fragments get wrapped, bare JS gets a script tag.
 */
export function normalizeLiveAppCode(code: string, language?: string): string {
  const trimmed = (code || '').trim();
  if (!trimmed) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower.includes('<html') || lower.includes('<!doctype')) {
    return trimmed;
  }
  const shell = (body: string) =>
    `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0">` +
    `<style>body{margin:0;font-family:sans-serif}</style></head><body>${body}</body></html>`;
  if (lower.includes('<script') || lower.includes('<body') || lower.includes('<div')) {
    return shell(trimmed);
  }
  const lang = (language || '').toLowerCase();
  if (lang === 'javascript' || lang === 'js' || lang === 'typescript' || lang === 'ts') {
    return shell(`<script>${trimmed}</script>`);
  }
  return shell(trimmed);
}

interface LiveAppPreviewModalProps {
  open: boolean;
  title: string;
  code: string;
  language?: string;
  onClose: () => void;
}

/**
 * Full-screen in-app WebView preview for AI-generated games/live apps:
 * JavaScript + DOM storage enabled (sandboxed iframe with allow-same-origin
 * so localStorage/scores work), Close/Back and View Code buttons on top.
 */
export const LiveAppPreviewModal: React.FC<LiveAppPreviewModalProps> = ({
  open,
  title,
  code,
  language,
  onClose,
}) => {
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setShowCode(false);
      setCopied(false);
    }
  }, [open, title, code]);

  if (!open) return null;

  const doc = normalizeLiveAppCode(code, language);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable in this WebView
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-[#030812] text-slate-100">
      {/* Top bar: title + View Code + Close/Back */}
      <div className="shrink-0 flex items-center gap-2 px-3 py-2.5 border-b border-cyan-500/25 bg-[#060e1d]/95">
        <span className="flex-1 min-w-0 truncate text-sm font-semibold text-cyan-100">
          {title || 'Live App'}
        </span>
        <button
          type="button"
          onClick={() => setShowCode((v) => !v)}
          className="min-h-[36px] px-3 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 hover:bg-cyan-500/30 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
        >
          {showCode ? <Play className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
          <span>{showCode ? 'Run Preview' : 'View Code'}</span>
        </button>
        {showCode && (
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium bg-slate-800 border border-white/10 text-slate-200 hover:bg-slate-700 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview (बंद करें)"
          className="p-2 rounded-xl bg-slate-900/90 border border-cyan-500/40 text-slate-100 hover:text-white hover:border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.18)] transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* WebView preview (JS + DOM storage enabled) or source code */}
      {showCode ? (
        <pre className="flex-1 overflow-auto p-4 text-xs leading-relaxed font-mono whitespace-pre-wrap break-words bg-[#050b18] text-slate-200">
          {code}
        </pre>
      ) : (
        <iframe
          key={doc}
          title={title || 'Live App Preview'}
          srcDoc={doc}
          sandbox="allow-scripts allow-same-origin allow-modals allow-popups allow-forms"
          className="flex-1 w-full h-full bg-white border-0"
        />
      )}
    </div>
  );
};
