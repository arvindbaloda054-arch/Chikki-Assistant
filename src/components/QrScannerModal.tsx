import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  QrCode,
  RefreshCw,
  Sparkles,
  SwitchCamera,
  X,
} from 'lucide-react';
import jsQR from 'jsqr';

interface QrScannerModalProps {
  onScanSuccess: (scannedText: string) => void;
  onClose: () => void;
}

export function parseScannedQr(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('upi://')) {
    try {
      const url = new URL(trimmed);
      const pa = url.searchParams.get('pa');
      if (pa) return decodeURIComponent(pa);
    } catch {
      const match = trimmed.match(/[?&]pa=([^&]+)/);
      if (match && match[1]) {
        return decodeURIComponent(match[1]);
      }
    }
  }
  return trimmed;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  onScanSuccess,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'official_qr' | 'camera'>('official_qr');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [scannedResult, setScannedResult] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const playBeep = () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(80);
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      }
    } catch {
      // Audio feedback optional
    }
  };

  const handleDetectedCode = useCallback(
    (raw: string) => {
      const cleaned = parseScannedQr(raw);
      setScannedResult(cleaned);
      playBeep();
      setTimeout(() => {
        onScanSuccess(cleaned);
      }, 450);
    },
    [onScanSuccess]
  );

  const stopCameraStream = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCameraStream();
    setCameraError(null);
    setPermissionDenied(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera access is not supported by this browser. Please upload a QR image or enter code manually.'
      );
      return;
    }

    const attempts: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      },
      { video: { facingMode } },
      { video: true },
    ];

    let activeStream: MediaStream | null = null;
    let finalError: unknown = null;

    for (const constraint of attempts) {
      try {
        activeStream = await navigator.mediaDevices.getUserMedia(constraint);
        break;
      } catch (err) {
        finalError = err;
        if (
          err instanceof DOMException &&
          (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
        ) {
          setPermissionDenied(true);
          setCameraError(
            'कैमरा परमिशन अस्वीकार (Denied) है। कृपया ब्राउज़र एड्रेस बार में कैमरा की अनुमति दें, या नीचे से QR इमेज अपलोड करें।'
          );
          return;
        }
      }
    }

    if (!activeStream) {
      const msg = finalError instanceof Error ? finalError.message : 'Camera could not be started.';
      setCameraError(`Camera error: ${msg}. Try uploading a QR image below.`);
      return;
    }

    streamRef.current = activeStream;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = activeStream;
    video.setAttribute('playsinline', 'true');
    video.muted = true;

    try {
      await video.play();
      setCameraActive(true);
    } catch {
      setCameraError('Unable to play camera video feed. Tap Retry Camera.');
      return;
    }

    // Canvas for real-time QR decoding
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let isScanning = true;

    const scanFrame = () => {
      if (!isScanning || !videoRef.current || video.paused || video.ended) {
        return;
      }

      if (
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });

          if (code && code.data && code.data.trim().length > 0) {
            isScanning = false;
            stopCameraStream();
            handleDetectedCode(code.data);
            return;
          }
        }
      }

      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);
  }, [facingMode, handleDetectedCode, stopCameraStream]);

  // Handle activeTab camera start / stop
  useEffect(() => {
    if (activeTab === 'camera') {
      void startCamera();
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [activeTab, startCamera, stopCameraStream]);

  const handleToggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    setCameraError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imgData.data, imgData.width, imgData.height, {
            inversionAttempts: 'attemptBoth',
          });

          if (code && code.data) {
            stopCameraStream();
            handleDetectedCode(code.data);
          } else {
            setCameraError(
              'इस फोटो में QR कोड नहीं मिला। कृपया साफ़ QR कोड फोटो चुनें या सीधे कैमरे से स्कैन करें।'
            );
          }
        }
        setIsProcessingFile(false);
      };
      img.onerror = () => {
        setCameraError('इमेज लोड करने में समस्या हुई। कृपया दोबारा कोशिश करें।');
        setIsProcessingFile(false);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText('8930847747@yapl');
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      stopCameraStream();
      handleDetectedCode(manualCode.trim());
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md hud-panel rounded-3xl p-5 sm:p-6 border border-cyan-500/30 space-y-4 bg-[#060E1B] shadow-[0_0_50px_rgba(34,211,238,0.18)] my-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-cyan-500/15 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold tracking-wider text-cyan-200">
                UPI QR PAYMENT & SCANNER
              </h2>
              <p className="text-[11px] text-slate-400">स्कैन करें और तुरंत एक्सेस पाएं</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 flex items-center justify-center transition-colors"
            aria-label="Close scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Selector: Official QR vs Camera Scanner */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/80 rounded-2xl border border-cyan-500/25">
          <button
            type="button"
            onClick={() => setActiveTab('official_qr')}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'official_qr'
                ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 text-cyan-400" />
            <span>ऑफिशियल QR कोड</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'camera'
                ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Camera className="w-3.5 h-3.5 text-cyan-400" />
            <span>कैमरा स्कैनर</span>
          </button>
        </div>

        {/* TAB 1: Official QR Code Display */}
        {activeTab === 'official_qr' && (
          <div className="space-y-3 flex flex-col items-center">
            {/* White background frame with uploaded image */}
            <div className="relative p-3 rounded-2xl bg-white border-2 border-cyan-400/70 shadow-[0_0_25px_rgba(34,211,238,0.25)] flex flex-col items-center justify-center">
              <img
                src="/assets/aistudio/Screenshot_2026_1203_171145_0323ffa7.png"
                alt="Official Amazon Pay UPI QR Code"
                className="w-56 h-56 sm:w-64 sm:h-64 object-contain rounded-xl"
              />
            </div>

            <div className="w-full text-center space-y-1.5">
              <div className="text-xs text-slate-300 font-medium">
                किसी भी UPI ऐप से स्कैन करें (PhonePe, GPay, Paytm, Amazon Pay)
              </div>

              <div className="flex items-center justify-center gap-2">
                <div className="text-xs font-mono font-bold text-cyan-300 bg-slate-950 px-3 py-1.5 rounded-xl border border-cyan-500/30">
                  8930847747@yapl
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="text-xs px-2.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 flex items-center gap-1 transition-colors"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Quick 1-click apply button */}
            <button
              type="button"
              onClick={() => {
                handleDetectedCode('8930847747@yapl');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-[0_0_20px_rgba(34,211,238,0.2)]"
            >
              <CheckCircle2 className="w-4 h-4 text-slate-950" />
              <span>इस QR कोड से भुगतान करें (Select & Apply 8930847747@yapl)</span>
            </button>
          </div>
        )}

        {/* TAB 2: Live Camera Viewfinder */}
        {activeTab === 'camera' && (
          <div className="space-y-3">
            <div className="relative w-full h-64 rounded-2xl bg-slate-950 border border-cyan-500/35 overflow-hidden flex items-center justify-center shadow-inner">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                  cameraActive ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Scanner targeting reticle */}
              {cameraActive && !scannedResult && (
                <div className="relative z-10 w-44 h-44 border-2 border-cyan-400 rounded-2xl shadow-[0_0_20px_rgba(34,211,238,0.4)] flex flex-col items-center justify-between p-2 pointer-events-none">
                  <div className="w-full flex justify-between">
                    <span className="w-3 h-3 border-t-2 border-l-2 border-cyan-300" />
                    <span className="w-3 h-3 border-t-2 border-r-2 border-cyan-300" />
                  </div>
                  <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_8px_#22d3ee] animate-pulse" />
                  <div className="w-full flex justify-between">
                    <span className="w-3 h-3 border-b-2 border-l-2 border-cyan-300" />
                    <span className="w-3 h-3 border-b-2 border-r-2 border-cyan-300" />
                  </div>
                </div>
              )}

              {/* Scanned Confirmation Screen */}
              {scannedResult && (
                <div className="absolute inset-0 z-20 bg-slate-950/90 flex flex-col items-center justify-center gap-2 p-4 text-center">
                  <CheckCircle2 className="w-12 h-12 text-emerald-400 animate-bounce" />
                  <div className="text-sm font-semibold text-emerald-300">QR Code Scanned!</div>
                  <div className="text-xs text-slate-200 font-mono-tabular bg-slate-900 px-3 py-1.5 rounded-lg border border-emerald-500/30 truncate max-w-[260px]">
                    {scannedResult}
                  </div>
                </div>
              )}

              {/* Error / Permission Overlay */}
              {!cameraActive && !scannedResult && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-slate-950/95 gap-3 z-10">
                  <Camera className="w-10 h-10 text-cyan-400/60 animate-pulse" />
                  <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                    {cameraError || 'कैमरा शुरू किया जा रहा है...'}
                  </p>
                  <button
                    type="button"
                    onClick={startCamera}
                    className="px-3.5 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{permissionDenied ? 'परमिशन पुनः प्रयास करें' : 'Retry Camera'}</span>
                  </button>
                </div>
              )}

              {/* Camera controls overlay */}
              {cameraActive && (
                <div className="absolute top-2 right-2 z-10">
                  <button
                    type="button"
                    onClick={handleToggleFacingMode}
                    className="p-2 rounded-xl bg-slate-900/80 border border-cyan-500/30 text-cyan-300 hover:text-cyan-100 backdrop-blur-sm"
                    title="Switch Front/Back Camera"
                    aria-label="Switch camera"
                  >
                    <SwitchCamera className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Scan Actions: Direct image upload fallback */}
            <div className="grid grid-cols-2 gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessingFile}
                className="h-10 rounded-xl bg-slate-900 border border-cyan-500/25 hover:border-cyan-400/50 text-xs font-medium text-cyan-200 flex items-center justify-center gap-1.5 transition-colors"
              >
                <ImageIcon className="w-3.5 h-3.5 text-cyan-300" />
                <span>{isProcessingFile ? 'Scanning...' : 'Upload QR Image'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  handleDetectedCode('8930847747@yapl');
                }}
                className="h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30 flex items-center justify-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-300" />
                <span>Use 8930847747@yapl</span>
              </button>
            </div>
          </div>
        )}

        {/* Manual Input Fallback */}
        <form onSubmit={handleManualSubmit} className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <span className="block text-xs text-slate-400">या सीधे UPI ID / UTR दर्ज करें:</span>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g. 8930847747@yapl"
              className="flex-1 h-9 px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="h-9 px-3.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              Apply
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
