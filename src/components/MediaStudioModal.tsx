import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Clapperboard,
  Download,
  Film,
  Gamepad2,
  Loader2,
  Maximize2,
  Sparkles,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import type { PCAction } from '../types';
import { apiUrl } from '../utils/api';
import { buildProceduralGame, type GameTweaks } from '../utils/proceduralGame';

interface MediaStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialAction?: PCAction | null;
  onOpenLiveApp?: (title: string, code: string) => void;
}

type StudioTab = 'video' | 'image_3d' | 'game_3d';

function mediaHeaders(): Record<string, string> {
  let token = '';
  try {
    token = localStorage.getItem('chikki_auth_token') || '';
  } catch {
    token = '';
  }
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const MediaStudioModal: React.FC<MediaStudioModalProps> = ({
  isOpen,
  onClose,
  initialAction,
  onOpenLiveApp,
}) => {
  const mapMediaTab = (mt?: string): StudioTab =>
    mt === 'video' ? 'video' : mt === 'image_3d' ? 'image_3d' : 'game_3d';

  const [activeTab, setActiveTab] = useState<StudioTab>(() =>
    mapMediaTab(initialAction?.mediaType)
  );
  const [prompt, setPrompt] = useState(
    initialAction?.mediaPrompt || initialAction?.query || 'Cinematic futuristic cyberpunk city in neon lights, 4K resolution'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatedResult, setGeneratedResult] = useState<string | null>(null);
  const [gameHtml, setGameHtml] = useState<string | null>(null);
  const [gameTitle, setGameTitle] = useState('');
  const [gameTweaks, setGameTweaks] = useState<GameTweaks>({ night: false, enemies: 8, speed: 1 });
  const autoGenKeyRef = useRef('');

  const runGeneration = async (tab: StudioTab, text: string, tweaks: GameTweaks) => {
    const trimmed = text.trim();
    if (!trimmed || isGenerating) return;
    setIsGenerating(true);
    setErrorMsg(null);
    setGenStatus('');
    try {
      if (tab === 'game_3d') {
        const game = buildProceduralGame(trimmed, tweaks);
        setGameHtml(game.html);
        setGameTitle(game.title);
        setGeneratedResult(null);
        return;
      }
      if (tab === 'video') {
        setGenStatus('Video generation shuru ho gayi hai (Veo)...');
        const res = await fetch(apiUrl('/api/media/generate'), {
          method: 'POST',
          headers: mediaHeaders(),
          body: JSON.stringify({ kind: 'video', prompt: trimmed }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          pending?: boolean;
          operationName?: string;
          videoBase64?: string;
          mimeType?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Video generation failed');
        }
        if (data.pending && data.operationName) {
          setGenStatus('Video ban raha hai... thoda rukiye (1-2 min)');
          let done: { videoBase64?: string; mimeType?: string } | null = null;
          for (let i = 0; i < 36; i++) {
            await sleep(5000);
            const sres = await fetch(
              apiUrl(`/api/media/status?operation=${encodeURIComponent(data.operationName)}`),
              { headers: mediaHeaders() }
            );
            const sd = (await sres.json().catch(() => ({}))) as {
              done?: boolean;
              videoBase64?: string;
              mimeType?: string;
              error?: string;
            };
            if (sd.done && sd.videoBase64) {
              done = sd;
              break;
            }
            if (!sres.ok) {
              throw new Error(sd.error || 'Video status check failed');
            }
          }
          if (!done) {
            throw new Error('Video banne me zyada time lag gaya. Dobara try karo.');
          }
          setGeneratedResult(`data:${done.mimeType || 'video/mp4'};base64,${done.videoBase64}`);
          return;
        }
        if (data.videoBase64) {
          setGeneratedResult(`data:${data.mimeType || 'video/mp4'};base64,${data.videoBase64}`);
          return;
        }
        throw new Error('Video generation failed');
      }
      // image_3d tab -> real AI image generation
      setGenStatus('Photo ban rahi hai (Imagen)...');
      const res = await fetch(apiUrl('/api/media/generate'), {
        method: 'POST',
        headers: mediaHeaders(),
        body: JSON.stringify({ kind: 'image', prompt: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        imageBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.imageBase64) {
        throw new Error(data.error || 'Image generation failed');
      }
      setGeneratedResult(`data:${data.mimeType || 'image/jpeg'};base64,${data.imageBase64}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Generation failed. Dobara try karo.');
    } finally {
      setIsGenerating(false);
      setGenStatus('');
    }
  };

  // Auto-generate when opened from a chat media request (voice/text driven)
  useEffect(() => {
    if (!isOpen) return;
    const actionPrompt = initialAction?.mediaPrompt || initialAction?.query || '';
    const tab = mapMediaTab(initialAction?.mediaType);
    setActiveTab(tab);
    if (actionPrompt.trim()) {
      setPrompt(actionPrompt);
      const key = `${tab}:${actionPrompt.trim()}`;
      if (autoGenKeyRef.current !== key) {
        autoGenKeyRef.current = key;
        void runGeneration(tab, actionPrompt, gameTweaks);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialAction]);

  if (!isOpen) return null;

  const handleGenerate = () => {
    void runGeneration(activeTab, prompt, gameTweaks);
  };

  const regenerateGame = (next: GameTweaks) => {
    setGameTweaks(next);
    const game = buildProceduralGame(prompt, next);
    setGameHtml(game.html);
    setGameTitle(game.title);
  };

  const handleDownloadGame = () => {
    if (!gameHtml) return;
    const blob = new Blob([gameHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(gameTitle || 'chikki-3d-game').replace(/[^\w-]+/g, '-').toLowerCase()}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const downloadName =
    activeTab === 'video' ? 'chikki-video.mp4' : activeTab === 'image_3d' ? 'chikki-image.jpg' : 'chikki-game.html';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-cyan-500/30 rounded-3xl shadow-[0_0_60px_rgba(34,211,238,0.25)] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-cyan-500/20 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-cyan-400/40 text-cyan-300">
              <Clapperboard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-display font-semibold text-white tracking-wide">
                Chikki AI Media & 3D Studio
              </h2>
              <p className="text-xs text-slate-400">
                AI image/video banao, aur prompt se fresh interactive 3D game design karo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
            aria-label="Close studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Studio Navigation Tabs */}
        <div className="flex items-center gap-2 px-6 py-3 border-b border-cyan-500/15 bg-slate-950/35 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'video'
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-[0_0_15px_rgba(34,211,238,0.3)]'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900/60 border border-slate-800'
            }`}
          >
            <Video className="w-4 h-4 text-cyan-400" />
            AI Video Generator
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('image_3d')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'image_3d'
                ? 'bg-purple-500/25 text-purple-200 border border-purple-400/50 shadow-[0_0_15px_rgba(192,132,252,0.3)]'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900/60 border border-slate-800'
            }`}
          >
            <Box className="w-4 h-4 text-purple-400" />
            AI Image Generator
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('game_3d')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'game_3d'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 shadow-[0_0_15px_rgba(52,211,153,0.3)]'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900/60 border border-slate-800'
            }`}
          >
            <Gamepad2 className="w-4 h-4 text-emerald-400" />
            3D Game Engine
          </button>
        </div>

        {/* Studio Content Area */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {/* Prompt / Input Section */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-cyan-300 uppercase tracking-wider">
              {activeTab === 'game_3d'
                ? 'Describe your 3D game (world, theme, mission)'
                : 'Describe your vision for AI Generation'}
            </label>

            <div className="relative">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                className="w-full bg-slate-950/80 border border-cyan-500/30 rounded-2xl p-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all resize-none"
                placeholder={
                  activeTab === 'video'
                    ? 'E.g., Cinematic drone shot flying through a futuristic neon cyberpunk metropolis at sunset...'
                    : activeTab === 'image_3d'
                      ? 'E.g., Photorealistic 3D holographic crystal sphere floating in zero gravity with glowing particles...'
                      : 'E.g., Dark horror forest game, collect 10 crystals, ghosts chase you at night...'
                }
              />
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="absolute right-3 bottom-4 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold text-xs shadow-lg hover:from-cyan-400 hover:to-blue-500 cursor-pointer transition-all disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    {activeTab === 'game_3d' ? 'Design 3D Game' : 'Generate Now'}
                  </>
                )}
              </button>
            </div>

            {activeTab === 'game_3d' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => regenerateGame({ ...gameTweaks, night: false })}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    !gameTweaks.night
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                      : 'bg-slate-900 text-slate-400 border border-slate-700'
                  }`}
                >
                  Day
                </button>
                <button
                  type="button"
                  onClick={() => regenerateGame({ ...gameTweaks, night: true })}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    gameTweaks.night
                      ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/50'
                      : 'bg-slate-900 text-slate-400 border border-slate-700'
                  }`}
                >
                  Night
                </button>
                <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  Enemies
                  <button
                    type="button"
                    onClick={() => regenerateGame({ ...gameTweaks, enemies: Math.max(0, gameTweaks.enemies - 2) })}
                    className="px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                  >
                    -
                  </button>
                  <strong className="text-cyan-200 min-w-[18px] text-center">{gameTweaks.enemies}</strong>
                  <button
                    type="button"
                    onClick={() => regenerateGame({ ...gameTweaks, enemies: Math.min(24, gameTweaks.enemies + 2) })}
                    className="px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                  >
                    +
                  </button>
                </span>
                {[0.8, 1, 1.3].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => regenerateGame({ ...gameTweaks, speed: s })}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      gameTweaks.speed === s
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                        : 'bg-slate-900 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
                <span className="text-[10px] text-slate-500">Tweaks turant world rebuild karenge (voice se bhi: "enemies badhao", "raat karo")</span>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl px-3 py-2">{errorMsg}</p>
            )}
            {genStatus && <p className="text-xs text-cyan-300 animate-pulse">{genStatus}</p>}
          </div>

          {/* Result Preview Area */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Preview & Studio Output
              </span>
              <div className="flex items-center gap-3">
                {activeTab === 'game_3d' && gameHtml && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenLiveApp?.(gameTitle || '3D Game', gameHtml)}
                      className="flex items-center gap-1.5 text-xs text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      Open Full Preview
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadGame}
                      className="flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Game (.html)
                    </button>
                  </>
                )}
                {generatedResult && activeTab !== 'game_3d' && (
                  <a
                    href={generatedResult}
                    download={downloadName}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download File
                  </a>
                )}
              </div>
            </div>

            <div className="relative w-full aspect-video rounded-2xl bg-slate-950 border border-cyan-500/30 overflow-hidden flex items-center justify-center shadow-inner">
              {isGenerating ? (
                <div className="flex flex-col items-center justify-center gap-3 text-cyan-300 px-4 text-center">
                  <div className="relative">
                    <div className="w-16 h-16 rounded-full border-4 border-cyan-500/20 border-t-cyan-400 animate-spin" />
                    <Sparkles className="absolute inset-0 m-auto w-6 h-6 text-cyan-200 animate-pulse" />
                  </div>
                  <p className="text-xs font-medium text-slate-300 animate-pulse">
                    {activeTab === 'video'
                      ? 'Chikki AI Veo se cinematic frames render kar raha hai...'
                      : activeTab === 'image_3d'
                        ? 'Imagen se photorealistic image ban rahi hai...'
                        : 'Procedural 3D world, terrain aur enemies design ho rahe hain...'}
                  </p>
                </div>
              ) : activeTab === 'game_3d' && gameHtml ? (
                <iframe
                  title={gameTitle || '3D Game Preview'}
                  srcDoc={gameHtml}
                  sandbox="allow-scripts allow-same-origin allow-modals allow-popups allow-forms"
                  className="w-full h-full bg-black border-0"
                />
              ) : generatedResult ? (
                activeTab === 'video' ? (
                  <video
                    src={generatedResult}
                    autoPlay
                    loop
                    muted
                    controls
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={generatedResult}
                    alt="AI generated image"
                    className="w-full h-full object-cover"
                  />
                )
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-slate-500 px-4 text-center">
                  <Film className="w-12 h-12 text-slate-600" />
                  <p className="text-xs text-slate-400">
                    "Generate Now" dabao, ya chat me bolo — Chikki image/video/game bana kar yahan dikhayegi
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-cyan-500/20 bg-slate-950/80 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Powered by Gemini Imagen/Veo + procedural Three.js 3D engine
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 cursor-pointer transition-all"
          >
            Close Studio
          </button>
        </div>
      </div>
    </div>
  );
};
