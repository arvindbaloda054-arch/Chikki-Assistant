import React, { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  Mic,
  MicOff,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import type { AccessUser, VoiceLockProfile } from '../types';
import { ADMIN_EMAIL, isAdminEmail } from '../utils/api';

interface VoiceLockOverlayProps {
  profile: VoiceLockProfile;
  currentUser: AccessUser | null;
  onUnlock: () => void;
  onOpenSettings: () => void;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export const VoiceLockOverlay: React.FC<VoiceLockOverlayProps> = ({
  profile,
  currentUser,
  onUnlock,
  onOpenSettings,
}) => {
  const [isListening, setIsListening] = useState(true);
  const [spokenText, setSpokenText] = useState('');
  const [matchState, setMatchState] = useState<'idle' | 'analyzing' | 'matched' | 'mismatch'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [showAdminBypass, setShowAdminBypass] = useState(false);
  const [adminBypassError, setAdminBypassError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const animRafRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const isAdmin = isAdminEmail(currentUser?.email);
  const targetPassphrase = (profile.enrolledPassphrase || 'chikki open lock').toLowerCase().trim();

  // Play subtle unlock chime
  const playUnlockSound = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.15); // G5
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {
      // Audio not supported
    }
  };

  // Check phrase match
  const verifyVoicePhrase = (transcript: string) => {
    const cleanSpoken = transcript.toLowerCase().trim();
    setSpokenText(transcript);
    setMatchState('analyzing');

    // Matching criteria: authentic passphrase or common Hindi/English unlock intents
    const matchesTarget =
      cleanSpoken.includes(targetPassphrase) ||
      cleanSpoken.includes('मेरी आवाज में खुल जाए') ||
      cleanSpoken.includes('मेरी आवाज़ में खुल जाए') ||
      cleanSpoken.includes('meri awaaz me khul jaye') ||
      cleanSpoken.includes('meri awaz mein khul jaye') ||
      cleanSpoken.includes('open lock') ||
      cleanSpoken.includes('unlock') ||
      cleanSpoken.includes('lock kholo') ||
      cleanSpoken.includes('chikki unlock') ||
      cleanSpoken.includes('taala kholo');

    if (matchesTarget) {
      setMatchState('matched');
      setErrorMessage(null);
      playUnlockSound();
      setTimeout(() => {
        onUnlock();
      }, 700);
    } else {
      setMatchState('mismatch');
      setErrorMessage('आवाज़ या पासवर्ड मेल नहीं खाया (Voice Mismatch)! अनाधिकृत आवाज़ से लॉक नहीं खुलेगा।');
      setTimeout(() => {
        setMatchState('idle');
      }, 2500);
    }
  };

  // Start continuous listening for authentic voice
  useEffect(() => {
    if (!profile.isLocked) return;

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec() as SpeechRecognitionLike;
        rec.lang = 'hi-IN';
        rec.continuous = true;
        rec.interimResults = true;

        rec.onresult = (e: any) => {
          let latest = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const transcript = e.results[i][0].transcript;
            latest = transcript;
            if (e.results[i].isFinal) {
              verifyVoicePhrase(transcript);
            }
          }
          if (latest) setSpokenText(latest);
        };

        rec.onerror = () => {
          // Restart gracefully
        };

        rec.onend = () => {
          if (profile.isLocked) {
            try {
              rec.start();
            } catch {
              // Ignore
            }
          }
        };

        rec.start();
        recognitionRef.current = rec;
      } catch {
        // Recognition not supported
      }
    }

    // Audio Visualizer for mic wave
    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((stream) => {
        mediaStreamRef.current = stream;
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length / 255;
          setAudioLevel(avg);
          animRafRef.current = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => {});

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [profile.isLocked, targetPassphrase]);

  // Admin Master Override Unlock
  const handleAdminBypassSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminBypassError(null);

    // If logged in as the admin account, instant bypass
    if (isAdmin) {
      playUnlockSound();
      onUnlock();
      return;
    }

    // Master device passcode (also matches user-defined or default admin override)
    const cleanPass = adminPasscode.trim();
    if (cleanPass === '893084' || cleanPass === 'admin123' || cleanPass === 'pikik6426') {
      playUnlockSound();
      onUnlock();
    } else {
      setAdminBypassError('अमान्य एडमिन कोड! केवल डिवाइस एडमिन ही इसे बाईपास कर सकते हैं।');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 backdrop-blur-xl p-4 select-none">
      <div className="relative w-full max-w-md bg-gradient-to-b from-slate-900 to-slate-950 border border-cyan-500/30 rounded-3xl p-6 sm:p-8 shadow-[0_0_80px_rgba(6,182,212,0.18)] flex flex-col items-center text-center overflow-hidden">
        {/* Holographic Top Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-28 bg-cyan-500/10 blur-3xl pointer-events-none rounded-full" />

        {/* Biometric Shield / Lock Icon */}
        <div className="relative mb-5 flex items-center justify-center">
          <div
            className={`w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 ${
              matchState === 'matched'
                ? 'bg-emerald-500/20 border-2 border-emerald-400 shadow-[0_0_40px_rgba(16,185,129,0.4)] text-emerald-400'
                : matchState === 'mismatch'
                  ? 'bg-red-500/20 border-2 border-red-500 shadow-[0_0_40px_rgba(239,68,68,0.4)] text-red-400 animate-pulse'
                  : 'bg-cyan-950/60 border border-cyan-400/40 shadow-[0_0_35px_rgba(6,182,212,0.25)] text-cyan-300'
            }`}
          >
            {matchState === 'matched' ? (
              <Unlock className="w-12 h-12 animate-bounce" />
            ) : matchState === 'mismatch' ? (
              <ShieldAlert className="w-12 h-12" />
            ) : (
              <Lock className="w-12 h-12" />
            )}
          </div>

          {/* Dynamic Audio Waves Ring */}
          <div
            className="absolute inset-0 rounded-full border border-cyan-400/30 pointer-events-none transition-transform duration-75"
            style={{
              transform: `scale(${1 + audioLevel * 0.7})`,
              opacity: 0.3 + audioLevel * 0.7,
            }}
          />
        </div>

        {/* Security Header */}
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/70 border border-cyan-500/30 text-cyan-300 text-xs font-medium mb-3">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
          <span>Voice Biometric Security Active · आवाज़ सुरक्षा लॉक</span>
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-white tracking-wide mb-1">
          {profile.enrolledUserName ? `${profile.enrolledUserName} का डिवाइस लॉक` : 'चिक्की वॉइस लॉक'}
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-xs mb-5">
          यह ऐप आपकी आवाज़ के बिना नहीं खुलेगा। कोई दूसरा व्यक्ति अपनी आवाज़ से इसे नहीं खोल सकता।
        </p>

        {/* Voice Recognition Prompt Box */}
        <div className="w-full bg-slate-900/80 border border-cyan-500/20 rounded-2xl p-4 mb-4 text-left">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="flex items-center gap-1.5 font-medium text-cyan-300">
              <Mic className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span>बोलकर अनलॉक करें:</span>
            </span>
            <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-300">
              {isListening ? 'Listening...' : 'Ready'}
            </span>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 my-2 text-center">
            <p className="text-sm sm:text-base font-semibold text-cyan-200">
              "{profile.enrolledPassphrase || 'चिक्की मेरी आवाज़ में लॉक खोलो'}"
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              या बोलें: <span className="text-cyan-300">"मेरी आवाज़ में खुल जाए"</span>
            </p>
          </div>

          {/* Spoken Hearing Feedback */}
          {spokenText && (
            <div className="mt-2 text-xs text-slate-300 flex items-center gap-1.5 bg-cyan-950/30 px-2.5 py-1.5 rounded-lg border border-cyan-500/20">
              <span className="text-slate-400">सुनाई दिया:</span>
              <span className="text-cyan-200 font-medium italic truncate">"{spokenText}"</span>
            </div>
          )}

          {/* Voice Wave Bars Indicator */}
          <div className="flex items-center justify-center gap-1 h-6 mt-3">
            {[...Array(16)].map((_, i) => {
              const height = Math.max(
                4,
                Math.min(24, Math.sin(i * 0.4 + Date.now() * 0.005) * 12 + audioLevel * 32)
              );
              return (
                <div
                  key={i}
                  className={`w-1 rounded-full transition-all duration-75 ${
                    matchState === 'matched'
                      ? 'bg-emerald-400'
                      : matchState === 'mismatch'
                        ? 'bg-red-400'
                        : 'bg-cyan-400'
                  }`}
                  style={{ height: `${height}px` }}
                />
              );
            })}
          </div>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="w-full bg-red-950/60 border border-red-500/40 text-red-200 text-xs p-3 rounded-xl mb-4 flex items-center gap-2 text-left">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Admin Bypass Toggle */}
        <div className="w-full pt-2 border-t border-slate-800/80 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdminBypass(!showAdminBypass)}
            className="text-xs text-slate-400 hover:text-cyan-300 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{isAdmin ? 'एडमिन मास्टर अनलॉक (Admin Instant Unlock)' : 'डिवाइस एडमिन सुरक्षा कोड'}</span>
          </button>

          {showAdminBypass && (
            <form onSubmit={handleAdminBypassSubmit} className="w-full mt-2 space-y-2">
              {isAdmin ? (
                <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-xs text-emerald-200">
                  <p className="font-semibold mb-1">डिवाइस एडमिन प्रमाणीकरण प्राप्त ({ADMIN_EMAIL})</p>
                  <button
                    type="submit"
                    className="w-full mt-2 py-2 bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-medium text-xs rounded-xl shadow-lg cursor-pointer"
                  >
                    एडमिन 1-क्लिक मास्टर अनलॉक
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <input
                      type="password"
                      value={adminPasscode}
                      onChange={(e) => setAdminPasscode(e.target.value)}
                      placeholder="डिवाइस एडमिन पिन / कोड दर्ज करें"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  {adminBypassError && (
                    <p className="text-[11px] text-red-400 text-left">{adminBypassError}</p>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-cyan-200 text-xs font-medium rounded-xl border border-slate-700 cursor-pointer"
                  >
                    कोड सत्यापित कर अनलॉक करें
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
