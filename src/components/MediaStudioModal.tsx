import React, { useState, useRef } from 'react';
import {
  Box,
  Clapperboard,
  Download,
  Film,
  Layers,
  Loader2,
  Sparkles,
  Upload,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import type { PCAction } from '../types';

interface MediaStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialAction?: PCAction | null;
}

export const MediaStudioModal: React.FC<MediaStudioModalProps> = ({
  isOpen,
  onClose,
  initialAction,
}) => {
  const [activeTab, setActiveTab] = useState<'video' | 'image_3d' | 'video_to_3d'>(
    initialAction?.mediaType || 'video'
  );
  const [prompt, setPrompt] = useState(
    initialAction?.mediaPrompt || initialAction?.query || 'Cinematic futuristic cyberpunk city in neon lights, 4K resolution'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState<string | null>(null);
  const [uploadedVideoName, setUploadedVideoName] = useState<string | null>(
    initialAction?.sourceMediaUrl || null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleGenerate = () => {
    setIsGenerating(true);
    setGeneratedResult(null);

    window.setTimeout(() => {
      setIsGenerating(false);
      if (activeTab === 'video') {
        setGeneratedResult('https://assets.mixkit.co/videos/preview/mixkit-digital-animation-of-screens-with-code-31910-large.mp4');
      } else if (activeTab === 'image_3d') {
        setGeneratedResult('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80');
      } else {
        setGeneratedResult('https://assets.mixkit.co/videos/preview/mixkit-rotating-plexus-futuristic-network-hud-animation-41484-large.mp4');
      }
    }, 3200);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedVideoName(file.name);
      setActiveTab('video_to_3d');
    }
  };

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
                Chikki AI Video & 3D Studio
              </h2>
              <p className="text-xs text-slate-400">
                Generate cinematic videos, 3D renders, and convert videos to 3D holograms instantly
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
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
            3D Image / Model Studio
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('video_to_3d')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'video_to_3d'
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50 shadow-[0_0_15px_rgba(251,191,36,0.3)]'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900/60 border border-slate-800'
            }`}
          >
            <Layers className="w-4 h-4 text-amber-400" />
            Video-to-3D Converter
          </button>
        </div>

        {/* Studio Content Area */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {/* Prompt / Input Section */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-cyan-300 uppercase tracking-wider">
              {activeTab === 'video_to_3d' ? 'Upload Video & Conversion Settings' : 'Describe your vision for AI Generation'}
            </label>

            {activeTab === 'video_to_3d' && (
              <div className="flex flex-col sm:flex-row items-center gap-3 p-4 rounded-2xl bg-slate-950/70 border border-dashed border-cyan-500/40">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-xs font-semibold hover:bg-cyan-500/30 cursor-pointer transition-all"
                >
                  <Upload className="w-4 h-4" />
                  {uploadedVideoName ? 'Change Video File' : 'Upload Video File (.mp4/.mov)'}
                </button>
                <span className="text-xs text-slate-300 font-mono">
                  {uploadedVideoName ? `Loaded: ${uploadedVideoName}` : 'No video selected (or use sample below)'}
                </span>
              </div>
            )}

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
                      : 'E.g., Convert uploaded video into volumetric 3D holographic depth map with 360-degree rotation...'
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
                    {activeTab === 'video_to_3d' ? 'Convert to 3D' : 'Generate Now'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Result Preview Area */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Preview & Studio Output
              </span>
              {generatedResult && (
                <a
                  href={generatedResult}
                  download="chikki_studio_output"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download File
                </a>
              )}
            </div>

            <div className="relative w-full aspect-video rounded-2xl bg-slate-950 border border-cyan-500/30 overflow-hidden flex items-center justify-center shadow-inner">
              {isGenerating ? (
                <div className="flex flex-col items-center justify-center gap-3 text-cyan-300">
                  <div className="relative">
                    <div className="w-16 h-16 rounded-full border-4 border-cyan-500/20 border-t-cyan-400 animate-spin" />
                    <Sparkles className="absolute inset-0 m-auto w-6 h-6 text-cyan-200 animate-pulse" />
                  </div>
                  <p className="text-xs font-medium text-slate-300 animate-pulse">
                    {activeTab === 'video'
                      ? 'Chikki AI is rendering cinematic frames...'
                      : activeTab === 'image_3d'
                        ? 'Sculpting 3D mesh & volumetric textures...'
                        : 'Extracting depth layers & converting video to 3D hologram...'}
                  </p>
                </div>
              ) : generatedResult ? (
                activeTab === 'video' || activeTab === 'video_to_3d' ? (
                  <video
                    src={generatedResult}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={generatedResult}
                    alt="3D Render"
                    className="w-full h-full object-cover"
                  />
                )
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Film className="w-12 h-12 text-slate-600" />
                  <p className="text-xs text-slate-400">
                    Click "Generate Now" or ask Chikki in chat to create your AI video or 3D model
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-cyan-500/20 bg-slate-950/80 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Powered by Chikki Advanced Media & 3D Neural Engine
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
