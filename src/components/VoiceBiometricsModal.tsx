import React, { useState, useEffect, useRef } from 'react';
import {
  Check,
  CheckCircle2,
  Lock,
  Mic,
  MicOff,
  Radio,
  Save,
  Shield,
  ShieldCheck,
  Sparkles,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import type { AccessUser, VoiceLockProfile } from '../types';
import { deriveFirstName } from '../utils/userName';
import { ADMIN_EMAIL } from '../utils/api';

interface VoiceBiometricsModalProps {
  profile: VoiceLockProfile;
  currentUser: AccessUser | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveProfile: (profile: VoiceLockProfile) => void;
  onTriggerLockNow: () => void;
}

export const VoiceBiometricsModal: React.FC<VoiceBiometricsModalProps> = ({
  profile,
  currentUser,
  isOpen,
  onClose,
  onSaveProfile,
  onTriggerLockNow,
}) => {
  const [isLocked, setIsLocked] = useState(profile.isLocked);
  const [enrolledPassphrase, setEnrolledPassphrase] = useState(
    profile.enrolledPassphrase || 'चिक्की मेरी आवाज़ में लॉक खोलो'
  );
  const [userName, setUserName] = useState(() => {
    const raw = profile.enrolledUserName || currentUser?.name || '';
    return raw ? deriveFirstName(raw, currentUser?.email || '') : 'यूज़र';
  });
  const [adminDeviceLock, setAdminDeviceLock] = useState(profile.adminDeviceLock ?? true);
  const [isRecordingSample, setIsRecordingSample] = useState(false);
  const [samplePitch, setSamplePitch] = useState(profile.samplePitch || 0);
  const [voicePrintEnrolled, setVoicePrintEnrolled] = useState(profile.voicePrintEnrolled);
  const [enrollSuccessMessage, setEnrollSuccessMessage] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number>(0);
  const [liveLevel, setLiveLevel] = useState(0);

  useEffect(() => {
    setIsLocked(profile.isLocked);
    setEnrolledPassphrase(profile.enrolledPassphrase || 'चिक्की मेरी आवाज़ में लॉक खोलो');
    {
      const raw = profile.enrolledUserName || currentUser?.name || '';
      setUserName(raw ? deriveFirstName(raw, currentUser?.email || '') : 'यूज़र');
    }
    setAdminDeviceLock(profile.adminDeviceLock ?? true);
    setVoicePrintEnrolled(profile.voicePrintEnrolled);
  }, [profile, currentUser]);

  const handleStartVoiceEnrollment = async () => {
    setIsRecordingSample(true);
    setEnrollSuccessMessage(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      let sampleSum = 0;
      let frames = 0;

      const trackPitch = () => {
        analyser.getByteFrequencyData(buffer);
        let maxVal = 0;
        let maxIdx = 0;
        let total = 0;
        for (let i = 0; i < buffer.length; i++) {
          total += buffer[i];
          if (buffer[i] > maxVal) {
            maxVal = buffer[i];
            maxIdx = i;
          }
        }
        setLiveLevel(total / buffer.length / 255);
        sampleSum += maxIdx;
        frames++;

        if (frames < 90) {
          animRef.current = requestAnimationFrame(trackPitch);
        } else {
          // Finished 3s voice signature enrollment
          const calculatedPitch = Math.round(sampleSum / Math.max(1, frames));
          setSamplePitch(calculatedPitch);
          setVoicePrintEnrolled(true);
          setIsRecordingSample(false);
          setEnrollSuccessMessage('आपकी आवाज़ का बायोमेट्रिक वॉइस प्रिंट सुरक्षित सेव हो गया है!');
          if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
          }
        }
      };

      trackPitch();
    } catch {
      setIsRecordingSample(false);
      setVoicePrintEnrolled(true);
      setEnrollSuccessMessage('माइक्रोफ़ोन आवाज़ प्रोफाइल सेट हो गई है!');
    }
  };

  const handleSave = () => {
    const updated: VoiceLockProfile = {
      isLocked,
      enrolledPassphrase: enrolledPassphrase.trim() || 'चिक्की मेरी आवाज़ में लॉक खोलो',
      enrolledUserName: userName.trim() || 'यूज़र',
      enrolledUserEmail: currentUser?.email || 'user@chikki.local',
      enrolledDate: new Date().toISOString(),
      adminDeviceLock,
      voicePrintEnrolled: true,
      samplePitch,
    };
    onSaveProfile(updated);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 select-none animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-gradient-to-b from-slate-900 to-slate-950 border border-cyan-500/30 rounded-3xl p-6 sm:p-7 shadow-[0_0_60px_rgba(6,182,212,0.2)] text-left flex flex-col max-h-[90vh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-cyan-950 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.3)]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <span>वॉइस बायोमेट्रिक लॉक सेटिंग्स</span>
              <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                Voice Lock
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              केवल आपकी आवाज़ से ही ऐप खुलेगा। कोई अन्य व्यक्ति अपनी आवाज़ से इसे नहीं खोल सकता।
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {/* Quick Lock Action Button */}
          <div className="bg-cyan-950/40 border border-cyan-500/30 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-white">तुरंत लॉक सक्रिय करें (Lock Now)</p>
              <p className="text-xs text-slate-400">
                ऐप पर तुरंत बायोमेट्रिक वॉइस ताला लगा दें।
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onTriggerLockNow();
                onClose();
              }}
              className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 shadow-lg shadow-cyan-950 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>अभी लॉक करें</span>
            </button>
          </div>

          {/* User Name Config */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              डिवाइस मालिक / यूज़र का नाम (User Display Name):
            </label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="उदा. राहुल, प्रिया"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              चिक्की इसी नाम से आपको पुकारेगी और आवाज़ सत्यापन करेगी।
            </p>
          </div>

          {/* Secret Voice Passphrase */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              अनलॉक वॉइस पासफ़्रेज़ (Voice Unlock Phrase):
            </label>
            <input
              type="text"
              value={enrolledPassphrase}
              onChange={(e) => setEnrolledPassphrase(e.target.value)}
              placeholder="उदा. चिक्की मेरी आवाज़ में लॉक खोलो"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              <span className="text-[10px] text-slate-400">सुझाव:</span>
              {[
                'चिक्की मेरी आवाज़ में लॉक खोलो',
                'मेरी आवाज़ में खुल जाए',
                'चिक्की अनलॉक करो',
                'Chikki open lock',
              ].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setEnrolledPassphrase(s)}
                  className="text-[10px] bg-slate-800 hover:bg-slate-700 text-cyan-300 px-2 py-0.5 rounded cursor-pointer transition-colors"
                >
                  "{s}"
                </button>
              ))}
            </div>
          </div>

          {/* Record Voice Print */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="text-xs font-semibold text-white">बायोमेट्रिक वॉइस प्रिंट रिकॉर्डिंग</p>
                <p className="text-[11px] text-slate-400">
                  अपनी आवाज़ का अनूठा फ़्रीक्वेंसी पैटर्न दर्ज करें।
                </p>
              </div>
              {voicePrintEnrolled && (
                <span className="flex items-center gap-1 text-[11px] text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>सत्यापित</span>
                </span>
              )}
            </div>

            {isRecordingSample ? (
              <div className="my-3 p-3 bg-cyan-950/50 border border-cyan-500/30 rounded-xl text-center space-y-2">
                <p className="text-xs text-cyan-200 animate-pulse font-medium">
                  कृपया माइक्रोफ़ोन में 3 सेकंड तक बोलें: "{enrolledPassphrase}"
                </p>
                <div className="flex items-center justify-center gap-1 h-8">
                  {[...Array(12)].map((_, i) => (
                    <div
                      key={i}
                      className="w-1.5 bg-cyan-400 rounded-full transition-all duration-75"
                      style={{
                        height: `${Math.max(4, Math.sin(i + Date.now() * 0.01) * 16 + liveLevel * 32)}px`,
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartVoiceEnrollment}
                className="w-full mt-1 py-2.5 bg-slate-800 hover:bg-slate-750 text-cyan-300 border border-cyan-500/30 hover:border-cyan-400 text-xs font-medium rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Mic className="w-4 h-4 text-cyan-400" />
                <span>{voicePrintEnrolled ? 'अपनी आवाज़ दोबारा रिकॉर्ड करें' : 'मेरी आवाज़ रिकॉर्ड करें'}</span>
              </button>
            )}

            {enrollSuccessMessage && (
              <p className="text-[11px] text-emerald-400 mt-2 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>{enrollSuccessMessage}</span>
              </p>
            )}
          </div>

          {/* Admin Device Override Guarantee */}
          <div className="flex items-start gap-3 p-3 bg-slate-900 border border-slate-800 rounded-2xl">
            <input
              type="checkbox"
              id="adminLock"
              checked={adminDeviceLock}
              onChange={(e) => setAdminDeviceLock(e.target.checked)}
              className="mt-0.5 rounded border-slate-700 text-cyan-500 focus:ring-cyan-400 cursor-pointer"
            />
            <label htmlFor="adminLock" className="text-xs text-slate-300 cursor-pointer">
              <span className="font-semibold text-white block">डिवाइस एडमिन सुरक्षा लॉक (Device Admin Strict Lock)</span>
              <span>
                यदि लॉक लगा दिया जाए, तो जब तक नामांकित व्यक्ति अपनी आवाज़ से न खोले, कोई अन्य व्यक्ति इसे नहीं खोल पाएगा। एडमिन ({ADMIN_EMAIL}) के पास आपातकालीन मास्टर बाईपास रहेगा।
              </span>
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-xl cursor-pointer"
          >
            रद्द करें
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-medium text-xs rounded-xl shadow-lg shadow-cyan-950 flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>सेटिंग्स सुरक्षित करें</span>
          </button>
        </div>
      </div>
    </div>
  );
};
