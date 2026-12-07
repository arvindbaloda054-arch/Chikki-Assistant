import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Flame, Snowflake, Sparkles } from 'lucide-react';
import type { AssistantMood, ChikkiEmotion, SmartHomeState, VoiceGender } from '../types';

interface ChikkiCoreProps {
  mood: AssistantMood;
  emotion: ChikkiEmotion;
  voiceGender: VoiceGender;
  isVoiceSessionActive: boolean;
  audioLevel: number;
  homeState: SmartHomeState;
  latestCaption: string;
  interimText: string;
  onMicToggle: () => void;
  onQuickHeaterToggle: () => void;
}

interface HaloParticle {
  angle: number;
  orbitFactor: number;
  speed: number;
  size: number;
  phase: number;
}

interface FeatureSpot {
  x: number;
  y: number;
  rx: number;
  ry: number;
  tilt: number;
}

interface PortraitRig {
  leftEye: FeatureSpot;
  rightEye: FeatureSpot;
  mouth: FeatureSpot;
}

interface SampledColors {
  lidSkin: string;
  mouthSkin: string;
  lashColor: string;
}

const ANIME_PORTRAITS: Record<VoiceGender, string> = {
  female: '/src/assets/images/chikki_anime_female_1796287460611.jpg',
  male: '/src/assets/images/chikki_anime_male_1796287460671.jpg',
};

const PORTRAIT_RIGS: Record<VoiceGender, PortraitRig> = {
  female: {
    leftEye: { x: 0.378, y: 0.418, rx: 0.056, ry: 0.036, tilt: -0.07 },
    rightEye: { x: 0.562, y: 0.412, rx: 0.054, ry: 0.036, tilt: 0.06 },
    mouth: { x: 0.464, y: 0.602, rx: 0.055, ry: 0.036, tilt: -0.03 },
  },
  male: {
    leftEye: { x: 0.415, y: 0.448, rx: 0.054, ry: 0.034, tilt: 0.02 },
    rightEye: { x: 0.602, y: 0.448, rx: 0.054, ry: 0.034, tilt: -0.02 },
    mouth: { x: 0.508, y: 0.635, rx: 0.056, ry: 0.035, tilt: 0 },
  },
};

function samplePortraitColors(img: HTMLImageElement, rig: PortraitRig): SampledColors {
  const fallback: SampledColors = {
    lidSkin: 'rgb(242, 198, 174)',
    mouthSkin: 'rgb(238, 190, 166)',
    lashColor: 'rgb(24, 24, 34)',
  };
  try {
    const size = 256;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    if (!octx) return fallback;
    octx.drawImage(img, 0, 0, size, size);

    const sampleAvg = (nx: number, ny: number) => {
      const px = Math.max(2, Math.min(size - 3, Math.round(nx * size)));
      const py = Math.max(2, Math.min(size - 3, Math.round(ny * size)));
      const d = octx.getImageData(px - 1, py - 1, 3, 3).data;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
      }
      const n = d.length / 4;
      return `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
    };

    return {
      lidSkin: sampleAvg(rig.leftEye.x, rig.leftEye.y - 0.052),
      mouthSkin: sampleAvg(rig.mouth.x, rig.mouth.y + 0.034),
      lashColor: 'rgb(22, 22, 32)',
    };
  } catch {
    return fallback;
  }
}

function buildOrbitParticles(): HaloParticle[] {
  const particles: HaloParticle[] = [];
  for (let i = 0; i < 48; i++) {
    particles.push({
      angle: (i / 48) * Math.PI * 2,
      orbitFactor: 1.08 + (i % 5) * 0.055,
      speed: (i % 2 === 0 ? 1 : -1) * (0.18 + (i % 4) * 0.06),
      size: 1.1 + (i % 3) * 0.55,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return particles;
}

function getEmotionPalette(emotion: ChikkiEmotion, heaterOn: boolean) {
  if (heaterOn) {
    return {
      aura: 'rgba(251, 146, 60, 0.22)',
      ringRgb: '251, 146, 60',
      borderClass: 'border-amber-400/55 shadow-[0_0_32px_rgba(251,146,60,0.32)]',
    };
  }
  switch (emotion) {
    case 'sad':
      return {
        aura: 'rgba(96, 165, 250, 0.24)',
        ringRgb: '96, 165, 250',
        borderClass: 'border-blue-400/60 shadow-[0_0_32px_rgba(96,165,250,0.35)]',
      };
    case 'crying':
      return {
        aura: 'rgba(56, 189, 248, 0.3)',
        ringRgb: '56, 189, 248',
        borderClass: 'border-sky-300/75 shadow-[0_0_36px_rgba(56,189,248,0.45)]',
      };
    case 'emotional':
      return {
        aura: 'rgba(192, 132, 252, 0.26)',
        ringRgb: '192, 132, 252',
        borderClass: 'border-purple-400/65 shadow-[0_0_32px_rgba(192,132,252,0.38)]',
      };
    case 'caring':
      return {
        aura: 'rgba(244, 114, 182, 0.2)',
        ringRgb: '244, 114, 182',
        borderClass: 'border-pink-400/50 shadow-[0_0_30px_rgba(244,114,182,0.28)]',
      };
    case 'happy':
    case 'excited':
    case 'playful':
      return {
        aura: 'rgba(56, 189, 248, 0.24)',
        ringRgb: '103, 232, 249',
        borderClass: 'border-cyan-300/60 shadow-[0_0_32px_rgba(34,211,238,0.35)]',
      };
    case 'calm':
      return {
        aura: 'rgba(99, 102, 241, 0.2)',
        ringRgb: '129, 140, 248',
        borderClass: 'border-indigo-400/50 shadow-[0_0_28px_rgba(129,140,248,0.28)]',
      };
    default:
      return {
        aura: 'rgba(56, 189, 248, 0.2)',
        ringRgb: '56, 189, 248',
        borderClass: 'border-cyan-400/50 shadow-[0_0_28px_rgba(56,189,248,0.28)]',
      };
  }
}

const EMOTION_TEXT: Record<ChikkiEmotion, string> = {
  warm: 'Warm',
  happy: 'Happy',
  caring: 'Caring',
  excited: 'Excited',
  calm: 'Calm',
  playful: 'Playful',
  sad: 'Sad (उदास)',
  crying: 'Tears (रोना)',
  emotional: 'Emotional (भावुक)',
};

export function ChikkiCore({
  mood,
  emotion,
  voiceGender,
  isVoiceSessionActive,
  audioLevel,
  homeState,
  latestCaption,
  interimText,
  onMicToggle,
  onQuickHeaterToggle,
}: ChikkiCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const particlesRef = useRef<HaloParticle[]>(buildOrbitParticles());

  const loadedPortraitsRef = useRef<
    Record<VoiceGender, { img: HTMLImageElement; colors: SampledColors } | null>
  >({
    female: null,
    male: null,
  });

  const [imgFailed, setImgFailed] = useState<Record<VoiceGender, boolean>>({
    female: false,
    male: false,
  });

  const stateRef = useRef({
    mood,
    emotion,
    voiceGender,
    audioLevel,
    heaterOn: homeState.heater.isOn,
  });

  useEffect(() => {
    stateRef.current = {
      mood,
      emotion,
      voiceGender,
      audioLevel,
      heaterOn: homeState.heater.isOn,
    };
  }, [mood, emotion, voiceGender, audioLevel, homeState.heater.isOn]);

  // Preload anime portraits and sample real skin tones for seamless blinks and lip-sync
  useEffect(() => {
    (['female', 'male'] as VoiceGender[]).forEach((g) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        loadedPortraitsRef.current[g] = {
          img,
          colors: samplePortraitColors(img, PORTRAIT_RIGS[g]),
        };
      };
      img.onerror = () => {
        setImgFailed((prev) => ({ ...prev, [g]: true }));
      };
      img.src = ANIME_PORTRAITS[g];
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = 0;
    let smoothLevel = 0;
    let mouthOpen = 0;
    let nextBlinkAt = performance.now() + 2400;
    let blinkProgress = -1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    if (stageRef.current) ro?.observe(stageRef.current);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w < 8 || h < 8) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const cx = w / 2;
      const cy = h / 2;
      const avatarRadius = Math.max(44, Math.min(w * 0.27, h * 0.36, 98));

      const {
        mood: curMood,
        emotion: curEmotion,
        voiceGender: curGender,
        audioLevel: rawLevel,
        heaterOn,
      } = stateRef.current;
      const palette = getEmotionPalette(curEmotion, heaterOn);

      smoothLevel = smoothLevel * 0.45 + rawLevel * 0.55;

      const speed = reducedMotion
        ? 0.004
        : curMood === 'thinking'
          ? 0.036
          : curMood === 'speaking'
            ? 0.034
            : curMood === 'listening'
              ? 0.022
              : curEmotion === 'excited' || curEmotion === 'playful'
                ? 0.015
                : 0.01;
      t += speed;

      // Update natural eye blink timing
      const now = performance.now();
      let blinkAmt = 0;
      if (!reducedMotion) {
        if (blinkProgress < 0 && now >= nextBlinkAt) {
          blinkProgress = 0;
        }
        if (blinkProgress >= 0) {
          blinkProgress += 0.14;
          blinkAmt = Math.sin(Math.min(1, blinkProgress) * Math.PI);
          if (blinkProgress >= 1) {
            blinkProgress = -1;
            nextBlinkAt = now + 2600 + Math.random() * 2400;
          }
        }
      }

      // Smooth lip-sync opening driven by live voice audio
      const targetMouth =
        curMood === 'speaking'
          ? Math.min(1, Math.max(0.06, smoothLevel * 1.15))
          : 0;
      mouthOpen =
        targetMouth > mouthOpen
          ? mouthOpen * 0.4 + targetMouth * 0.6
          : mouthOpen * 0.52 + targetMouth * 0.48;

      ctx.clearRect(0, 0, w, h);

      // Ambient radial aura behind anime avatar
      const auraRadius = Math.max(40, avatarRadius * (1.85 + smoothLevel * 0.25));
      const bgGrad = ctx.createRadialGradient(
        cx,
        cy,
        Math.max(4, avatarRadius * 0.5),
        cx,
        cy,
        auraRadius
      );
      bgGrad.addColorStop(0, curMood === 'listening' ? 'rgba(34, 211, 238, 0.28)' : palette.aura);
      bgGrad.addColorStop(0.6, 'rgba(14, 116, 144, 0.09)');
      bgGrad.addColorStop(1, 'rgba(4, 8, 20, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Draw animated anime companion inside circular portrait clip
      const loaded = loadedPortraitsRef.current[curGender];
      const rig = PORTRAIT_RIGS[curGender];

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, avatarRadius, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#040814';
      ctx.fillRect(cx - avatarRadius, cy - avatarRadius, avatarRadius * 2, avatarRadius * 2);

      if (loaded) {
        const { img, colors } = loaded;
        const breatheY = reducedMotion ? 0 : Math.sin(t * 2.1) * (avatarRadius * 0.018);
        const swayX = reducedMotion
          ? 0
          : curMood === 'speaking'
            ? Math.sin(t * 1.6) * (avatarRadius * 0.018)
            : Math.sin(t * 0.8) * (avatarRadius * 0.01);
        const nodY =
          !reducedMotion && curMood === 'speaking'
            ? Math.sin(t * 6.8) * (1 + smoothLevel * 2.2)
            : 0;
        const headTilt = reducedMotion
          ? 0
          : curMood === 'thinking'
            ? 0.055 + Math.sin(t * 1.3) * 0.02
            : curMood === 'listening'
              ? -0.025 + Math.sin(t * 1.4) * 0.015
              : curMood === 'speaking'
                ? Math.sin(t * 2.4) * (0.022 + smoothLevel * 0.028)
                : Math.sin(t * 0.9) * 0.014;

        const zoom =
          1.1 +
          (curMood === 'listening' ? 0.025 : 0) +
          (curMood === 'speaking' ? smoothLevel * 0.022 : 0);
        const drawSize = avatarRadius * 2 * zoom;

        ctx.save();
        // Pivot gently near lower chest so head sways/nods naturally while staying framed
        ctx.translate(cx + swayX, cy + avatarRadius * 0.85 + breatheY + nodY);
        ctx.rotate(headTilt);
        ctx.translate(-(cx + swayX), -(cy + avatarRadius * 0.85 + breatheY + nodY));

        const imgX = cx + swayX - drawSize / 2;
        const imgY = cy + breatheY + nodY - drawSize * 0.47;

        ctx.drawImage(img, imgX, imgY, drawSize, drawSize);

        // Eye Blinking Animation (upper eyelid descending smoothly with lash curve)
        if (blinkAmt > 0.03) {
          const drawBlink = (eye: FeatureSpot) => {
            const ex = imgX + eye.x * drawSize;
            const ey = imgY + eye.y * drawSize;
            const erx = eye.rx * drawSize;
            const ery = eye.ry * drawSize;
            const lidDrop = ery * 2.05 * blinkAmt;

            ctx.save();
            ctx.translate(ex, ey);
            ctx.rotate(eye.tilt);

            // Feathered eyelid skin fill matching actual portrait cheek/brow tone
            ctx.beginPath();
            ctx.ellipse(0, -ery * 0.95 + lidDrop * 0.5, erx * 1.12, Math.max(1, lidDrop * 0.65), 0, 0, Math.PI * 2);
            ctx.fillStyle = colors.lidSkin;
            ctx.fill();

            // Crisp curved anime eyelash arc
            ctx.beginPath();
            ctx.moveTo(-erx * 0.96, -ery * 0.65 + lidDrop * 0.72);
            ctx.quadraticCurveTo(
              0,
              -ery * 0.45 + lidDrop * 0.95,
              erx * 0.96,
              -ery * 0.65 + lidDrop * 0.72
            );
            ctx.strokeStyle = colors.lashColor;
            ctx.lineWidth = Math.max(1.5, avatarRadius * 0.024);
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();
          };
          drawBlink(rig.leftEye);
          drawBlink(rig.rightEye);
        }

        // Deep Emotional Tears & Sorrowful Anime Weeping Expressions
        if (curEmotion === 'crying' || curEmotion === 'sad' || curEmotion === 'emotional') {
          const isCrying = curEmotion === 'crying';
          const isEmotional = curEmotion === 'emotional';
          const tearIntensity = isCrying ? 1.0 : isEmotional ? 0.72 : 0.5;

          const drawTear = (eye: FeatureSpot, side: 'left' | 'right') => {
            const ex = imgX + eye.x * drawSize + (side === 'left' ? -1 : 1) * eye.rx * drawSize * 0.2;
            const ey = imgY + eye.y * drawSize + eye.ry * drawSize * 0.95;
            const tearLen = drawSize * 0.13 * tearIntensity;
            const cycle = (t * (isCrying ? 1.1 : 0.65) + (side === 'left' ? 0 : 0.5)) % 1;
            const dropY = ey + cycle * tearLen;

            ctx.save();
            // Glistening tear streak trail
            ctx.beginPath();
            ctx.moveTo(ex, ey);
            ctx.quadraticCurveTo(
              ex + (side === 'left' ? -2 : 2),
              ey + tearLen * 0.5,
              ex + (side === 'left' ? -1 : 1),
              dropY
            );
            ctx.strokeStyle = isCrying
              ? 'rgba(224, 242, 254, 0.65)'
              : 'rgba(215, 245, 255, 0.42)';
            ctx.lineWidth = Math.max(1.3, avatarRadius * 0.02);
            ctx.stroke();

            // Luminous tear drop
            ctx.beginPath();
            ctx.ellipse(
              ex + (side === 'left' ? -1 : 1),
              dropY,
              Math.max(2.2, avatarRadius * 0.026),
              Math.max(3.2, avatarRadius * 0.038),
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = 'rgba(240, 249, 255, 0.92)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
            ctx.lineWidth = 1;
            ctx.stroke();

            // Water drop reflection gleam
            ctx.beginPath();
            ctx.arc(ex + (side === 'left' ? -1.8 : 0.2), dropY - 1.2, 1.2, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();

            // Soft emotional sorrow flush
            ctx.beginPath();
            ctx.ellipse(
              ex,
              ey + eye.ry * drawSize * 0.6,
              eye.rx * drawSize * 1.15,
              eye.ry * drawSize * 0.85,
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = 'rgba(244, 114, 182, 0.14)';
            ctx.fill();
            ctx.restore();
          };

          drawTear(rig.leftEye, 'left');
          drawTear(rig.rightEye, 'right');
        }

        // Real-Time Lip-Sync Speaking Mouth
        if (mouthOpen > 0.05) {
          const mx = imgX + rig.mouth.x * drawSize;
          const my = imgY + rig.mouth.y * drawSize;
          const baseW = rig.mouth.rx * drawSize;
          const baseH = rig.mouth.ry * drawSize;

          const syllableShape = 0.84 + Math.sin(t * 11.5) * 0.16;
          const openW = baseW * (0.76 + mouthOpen * 0.24) * syllableShape;
          const openH = Math.max(1.8, baseH * mouthOpen * 1.25);

          ctx.save();
          ctx.translate(mx, my + mouthOpen * 1.2);
          ctx.rotate(rig.mouth.tilt);

          // Softly blend over the portrait's closed smile line
          const coverAlpha = Math.min(1, (mouthOpen - 0.04) * 5.5);
          const coverGrad = ctx.createRadialGradient(0, 0, openW * 0.2, 0, 0, baseW * 1.45);
          coverGrad.addColorStop(0, colors.mouthSkin);
          coverGrad.addColorStop(0.7, colors.mouthSkin);
          coverGrad.addColorStop(1, 'rgba(238, 190, 166, 0)');
          ctx.save();
          ctx.globalAlpha = coverAlpha;
          ctx.fillStyle = coverGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, baseW * 1.4, Math.max(baseH * 0.95, openH * 1.2), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Expressive anime open mouth cavity
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(-openW, -openH * 0.22);
          ctx.quadraticCurveTo(0, -openH * 0.65, openW, -openH * 0.22);
          ctx.quadraticCurveTo(openW * 0.72, openH * 1.05, 0, openH * 1.08);
          ctx.quadraticCurveTo(-openW * 0.72, openH * 1.05, -openW, -openH * 0.22);
          ctx.closePath();

          const mouthGrad = ctx.createLinearGradient(0, -openH * 0.5, 0, openH);
          mouthGrad.addColorStop(0, '#4f1821');
          mouthGrad.addColorStop(0.55, '#862c3a');
          mouthGrad.addColorStop(1, '#a94250');
          ctx.fillStyle = mouthGrad;
          ctx.fill();
          ctx.clip();

          // Hint of upper teeth when speaking clearly
          if (mouthOpen > 0.24) {
            ctx.fillStyle = 'rgba(255, 248, 246, 0.94)';
            ctx.beginPath();
            ctx.ellipse(0, -openH * 0.45, openW * 0.72, openH * 0.36, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Warm coral tongue curve on wider vowels
          if (mouthOpen > 0.32) {
            ctx.fillStyle = '#dc6b77';
            ctx.beginPath();
            ctx.ellipse(0, openH * 0.72, openW * 0.66, openH * 0.48, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          // Clean anime lip rim
          ctx.beginPath();
          ctx.moveTo(-openW, -openH * 0.22);
          ctx.quadraticCurveTo(0, -openH * 0.65, openW, -openH * 0.22);
          ctx.quadraticCurveTo(openW * 0.72, openH * 1.05, 0, openH * 1.08);
          ctx.quadraticCurveTo(-openW * 0.72, openH * 1.05, -openW, -openH * 0.22);
          ctx.strokeStyle = 'rgba(46, 17, 24, 0.92)';
          ctx.lineWidth = Math.max(1.1, avatarRadius * 0.015);
          ctx.stroke();

          ctx.restore();
        }

        ctx.restore();
      }

      // Subtle speaking voice glow wash inside portrait rim
      if (curMood === 'speaking' || curMood === 'listening') {
        const rimGlow = ctx.createRadialGradient(
          cx,
          cy,
          avatarRadius * 0.65,
          cx,
          cy,
          avatarRadius
        );
        rimGlow.addColorStop(0, 'rgba(0,0,0,0)');
        rimGlow.addColorStop(1, `rgba(${palette.ringRgb}, ${0.14 + smoothLevel * 0.26})`);
        ctx.fillStyle = rimGlow;
        ctx.fillRect(cx - avatarRadius, cy - avatarRadius, avatarRadius * 2, avatarRadius * 2);
      }
      ctx.restore();

      // Portrait circular glass frame border
      ctx.beginPath();
      ctx.arc(cx, cy, avatarRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${palette.ringRgb}, ${0.55 + smoothLevel * 0.35})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      const pulse =
        curMood === 'speaking'
          ? smoothLevel * 10 + Math.sin(t * 5) * 2.5
          : curMood === 'listening'
            ? smoothLevel * 9
            : Math.sin(t * 2) * 1.5;

      const r1 = Math.max(avatarRadius + 7, avatarRadius + 9 + pulse * 0.45);
      const r2 = Math.max(r1 + 8, avatarRadius + 20 + pulse * 0.7);

      ctx.save();
      ctx.translate(cx, cy);

      // Outer calibrated HUD ring
      ctx.beginPath();
      ctx.arc(0, 0, r2, 0, Math.PI * 2);
      ctx.strokeStyle =
        curMood === 'listening'
          ? 'rgba(34, 211, 238, 0.4)'
          : `rgba(${palette.ringRgb}, 0.22)`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Rotating dual HUD arcs hugging the anime portrait
      ctx.save();
      ctx.rotate(t * 0.45);
      ctx.beginPath();
      ctx.arc(0, 0, r1, 0, Math.PI * 0.68);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r1, Math.PI, Math.PI * 1.68);
      ctx.strokeStyle = `rgba(${palette.ringRgb}, 0.62)`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      // Subtle floating holographic particles orbiting around the anime portrait
      for (const p of particlesRef.current) {
        const ang = p.angle + t * p.speed;
        const rad = r1 * p.orbitFactor + Math.sin(t * 2 + p.phase) * 3;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        const alpha = 0.25 + (Math.sin(t * 2.5 + p.phase) + 1) * 0.25;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${palette.ringRgb}, ${alpha})`;
        ctx.fill();
      }

      // Reactive voice waveform spikes around outer ring when listening or speaking
      if (curMood === 'listening' || curMood === 'speaking') {
        const waveBars = 56;
        for (let i = 0; i < waveBars; i++) {
          const ang = (i / waveBars) * Math.PI * 2;
          const harmonic = Math.abs(Math.sin(t * 6.5 + i * 0.55));
          const amp =
            curMood === 'speaking'
              ? 4 + harmonic * (7 + smoothLevel * 22)
              : 4 + harmonic * (6 + smoothLevel * 18);
          const x1 = Math.cos(ang) * (r1 + 4);
          const y1 = Math.sin(ang) * (r1 + 4);
          const x2 = Math.cos(ang) * (r1 + 4 + amp);
          const y2 = Math.sin(ang) * (r1 + 4 + amp);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = `rgba(${palette.ringRgb}, 0.72)`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
    };
  }, []);

  const hasPortraitError = imgFailed[voiceGender];

  const moodLabel =
    mood === 'listening'
      ? isVoiceSessionActive
        ? voiceGender === 'male'
          ? 'Live Connected · Sun raha hoon...'
          : 'Live Connected · Sun rahi hoon...'
        : 'Listening...'
      : mood === 'thinking'
        ? 'Feeling & Thinking...'
        : mood === 'speaking'
          ? `${EMOTION_TEXT[emotion]} · Speaking`
          : isVoiceSessionActive
            ? 'Live Connected · Ready'
            : `${EMOTION_TEXT[emotion]} · Ready`;

  return (
    <div className="relative flex flex-col items-center justify-between w-full h-full min-h-[175px] select-none overflow-hidden">
      {/* Interactive Anime Hologram Stage */}
      <div
        ref={stageRef}
        className="relative w-full flex-1 min-h-[120px] flex items-center justify-center overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Accessible Interactive Hit Target over Animated Anime Avatar */}
        <button
          type="button"
          onClick={onMicToggle}
          className="relative z-10 w-28 h-28 sm:w-36 sm:h-36 lg:w-48 lg:h-48 rounded-full bg-transparent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 flex items-center justify-center"
          aria-label="Chikki anime companion, tap to connect or pause voice"
        >
          {hasPortraitError && (
            <div className="w-24 h-24 rounded-full flex flex-col items-center justify-center bg-gradient-to-b from-cyan-950/90 to-slate-950 text-cyan-200 gap-1 border border-cyan-400/40">
              <Sparkles className="w-7 h-7 text-cyan-300" />
              <span className="font-display text-xs tracking-wider font-semibold">CHIKKI</span>
            </div>
          )}
        </button>

        {/* Animated Heater / AC Hologram Widget */}
        <AnimatePresence>
          {homeState.heater.isOn && (
            <motion.button
              key="heater-widget"
              type="button"
              initial={{ opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 8 }}
              transition={{ duration: 0.2 }}
              onClick={onQuickHeaterToggle}
              className="absolute right-2 bottom-2 sm:right-4 sm:bottom-4 z-20 flex items-center gap-2.5 px-3 py-2 rounded-2xl hud-panel border-amber-400/35 text-left active:scale-95 min-h-[44px]"
              aria-label="Room Heater active, tap to toggle"
            >
              <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300">
                <Flame className="w-4 h-4" />
              </span>
              <div className="leading-tight">
                <div className="text-xs font-medium text-amber-200 whitespace-nowrap">Heater ON</div>
                <div className="text-[11px] font-mono-tabular text-amber-300/80 whitespace-nowrap">
                  Lv {homeState.heater.level} · {homeState.heater.targetTemp}°C
                </div>
              </div>
            </motion.button>
          )}

          {!homeState.heater.isOn && homeState.ac.isOn && (
            <motion.div
              key="ac-widget"
              initial={{ opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 8 }}
              transition={{ duration: 0.2 }}
              className="absolute right-2 bottom-2 sm:right-4 sm:bottom-4 z-20 flex items-center gap-2.5 px-3 py-2 rounded-2xl hud-panel border-cyan-400/30 text-left"
            >
              <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-300">
                <Snowflake className="w-4 h-4" />
              </span>
              <div className="leading-tight">
                <div className="text-xs font-medium text-cyan-100 whitespace-nowrap">AC Cooling</div>
                <div className="text-[11px] font-mono-tabular text-cyan-300/80 whitespace-nowrap">
                  {homeState.ac.targetTemp}°C · {homeState.ac.mode}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Live Emotional Status & Animated Subtitles */}
      <div className="shrink-0 w-full max-w-lg px-4 pt-1 pb-2.5 text-center space-y-1">
        <div className="text-xs font-medium tracking-wide text-cyan-300/85">{moodLabel}</div>
        <AnimatePresence mode="wait">
          {(interimText || latestCaption) && (
            <motion.p
              key={interimText ? 'interim' : latestCaption}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="text-sm sm:text-[15px] text-slate-100 leading-snug line-clamp-2"
            >
              {interimText ? (
                <span className="text-cyan-200 italic">{interimText}</span>
              ) : (
                <span>{latestCaption}</span>
              )}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

