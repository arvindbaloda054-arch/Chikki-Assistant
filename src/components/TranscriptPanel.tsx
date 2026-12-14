import { useEffect, useRef } from 'react';
import { Trash2, Volume2 } from 'lucide-react';
import type { ChatMessage, PCAction } from '../types';

interface TranscriptPanelProps {
  messages: ChatMessage[];
  onReplayVoice: (text: string) => void;
  onClear: () => void;
  onOpenLiveApp?: (action: PCAction) => void;
  onOpenMedia?: (action: PCAction) => void;
}

export function TranscriptPanel({ messages, onReplayVoice, onClear, onOpenLiveApp, onOpenMedia }: TranscriptPanelProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="flex flex-col h-full w-full hud-panel rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/15 shrink-0">
        <h2 className="text-sm font-semibold text-slate-100">Chikki Transcript</h2>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="min-h-[36px] px-2.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-white/5 flex items-center gap-1.5 transition-colors"
            aria-label="Clear conversation history"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 text-slate-400 text-xs leading-relaxed">
            <p className="text-slate-300 font-medium mb-1">Chikki is ready</p>
            <p>Say &ldquo;Heater on karo&rdquo; or &ldquo;Lights dim kar do&rdquo; in Hindi, Hinglish, or English.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-cyan-500/20 border border-cyan-400/30 text-slate-50'
                      : 'bg-slate-900/80 border border-white/10 text-slate-100'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-white/10 space-y-1">
                      {msg.actions.map((act, idx) => (
                        <div
                          key={`${msg.id}-act-${idx}`}
                          className="text-[11px] font-mono-tabular text-cyan-300"
                        >
                          {act.summary}
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.pcAction && (
                    <div className="mt-2 pt-2 border-t border-cyan-500/20 text-[11px] space-y-1">
                      <div className="flex items-center gap-1.5 text-cyan-300 font-semibold">
                        {msg.pcAction.actionType === 'code_app' && msg.pcAction.code && onOpenLiveApp ? (
                          <button
                            type="button"
                            onClick={() => onOpenLiveApp(msg.pcAction!)}
                            className="underline decoration-cyan-400/60 underline-offset-2 cursor-pointer text-left"
                          >
                            {`💻 Live App Created: ${msg.pcAction.appName || 'Application'} — Tap to Open ▶️`}
                          </button>
                        ) : (msg.pcAction.actionType === 'media_generation' ||
                            msg.pcAction.actionType === '3d_studio') &&
                          onOpenMedia ? (
                          <button
                            type="button"
                            onClick={() => onOpenMedia(msg.pcAction!)}
                            className="underline decoration-cyan-400/60 underline-offset-2 cursor-pointer text-left"
                          >
                            {`🎬 Media: ${(msg.pcAction.mediaPrompt || msg.pcAction.query || 'AI Creation').slice(0, 40)} — Tap to Open ▶️`}
                          </button>
                        ) : (
                          <span>
                            {msg.pcAction.actionType === 'youtube'
                              ? `▶️ YouTube: ${msg.pcAction.query || 'Video'}`
                              : msg.pcAction.actionType === 'chrome'
                                ? `🌐 Chrome: ${msg.pcAction.query || msg.pcAction.url || 'Web Search'}`
                                : msg.pcAction.actionType === 'code_app'
                                  ? `💻 Live App Created: ${msg.pcAction.appName || 'Application'}`
                                  : msg.pcAction.actionType === 'whatsapp'
                                    ? `💬 WhatsApp: ${msg.pcAction.phone || 'Message'}`
                                    : '🔒 Voice Lock Command'}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 mt-1 px-1 text-[11px] text-slate-500">
                  <span>{isUser ? 'You' : 'Chikki'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {!isUser && (
                    <button
                      type="button"
                      onClick={() => onReplayVoice(msg.text)}
                      className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg text-cyan-400 hover:text-cyan-200 hover:bg-white/5"
                      aria-label="Speak response again"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}
