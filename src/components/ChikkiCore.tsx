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
  female: '/src/assets/images/chikki_female_standing_1796720460327.jpg',
  male: '/src/assets/images/chikki_male_standing_1796720480593.jpg',
};

const PORTRAIT_RIGS: Record<VoiceGender, PortraitRig> = {
  female: {
    leftEye: { x: 0.388, y: 0.247, rx: 0.038, ry: 0.022, tilt: -0.04 },
    rightEye: { x: 0.527, y: 0.235, rx: 0.038, ry: 0.022, tilt: 0.04 },
    mouth: { x: 0.465, y: 0.336, rx: 0.034, ry: 0.018, tilt: -0.01 },
  },
  male: {
    leftEye: { x: 0.385, y: 0.212, rx: 0.036, ry: 0.020, tilt: 0.02 },
    rightEye: { x: 0.554, y: 0.213, rx: 0.036, ry: 0.020, tilt: -0.02 },
    mouth: { x: 0.490, y: 0.298, rx: 0.036, ry: 0.018, tilt: 0 },
  },
};

function drawRoundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof c.roundRect === 'function') {
    c.roundRect(x, y, w, h, r);
  } else {
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r);
    c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h);
    c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r);
    c.arcTo(x, y, x + r, y, r);
  }
}

function samplePortraitColors(img: HTMLImageElement, rig: PortraitRig): SampledColors {
  const fallback: SampledColors = {
    lidSkin: 'rgb(252, 198, 172)',
    mouthSkin: 'rgb(228, 160, 145)',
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

    const sampleY = rig.leftEye.y > 0.23 ? rig.leftEye.y - 0.035 : rig.leftEye.y + 0.02;
    return {
      lidSkin: sampleAvg(rig.leftEye.x, sampleY),
      mouthSkin: sampleAvg(rig.mouth.x, rig.mouth.y - 0.02),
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
    case 'angry':
      return {
        aura: 'rgba(239, 68, 68, 0.32)',
        ringRgb: '244, 63, 94',
        borderClass: 'border-rose-500/75 shadow-[0_0_36px_rgba(244,63,94,0.48)]',
      };
    case 'jealous':
      return {
        aura: 'rgba(168, 85, 247, 0.3)',
        ringRgb: '192, 132, 252',
        borderClass: 'border-purple-400/75 shadow-[0_0_36px_rgba(168,85,247,0.45)]',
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
  angry: 'Angry (रूठी हुई / गुस्सा)',
  jealous: 'Jealous (उदास / जलन)',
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

      // Standing Anime Assistant Hologram Stage (3:4 ratio, standing back at pleasant distance)
      const maxStageH = Math.min(h - 16, 440);
      const stageH = Math.max(140, maxStageH);
      const stageW = Math.min(w - 24, stageH * (3 / 4));
      const finalH = stageW * (4 / 3);
      const finalW = stageW;
      const cornerR = Math.min(22, finalW * 0.08);

      const stageX = cx - finalW / 2;
      const stageY = cy - finalH / 2;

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

      // Ambient radial aura behind the standing hologram stage
      const auraRadius = Math.max(finalW, finalH) * 0.85;
      const bgGrad = ctx.createRadialGradient(
        cx,
        cy,
        Math.max(8, finalW * 0.2),
        cx,
        cy,
        auraRadius
      );
      bgGrad.addColorStop(0, curMood === 'listening' ? 'rgba(34, 211, 238, 0.28)' : palette.aura);
      bgGrad.addColorStop(0.55, 'rgba(14, 116, 144, 0.08)');
      bgGrad.addColorStop(1, 'rgba(4, 8, 20, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Draw animated anime assistant standing comfortably on stage
      const loaded = loadedPortraitsRef.current[curGender];
      const rig = PORTRAIT_RIGS[curGender];

      ctx.save();
      ctx.beginPath();
      drawRoundRect(ctx, stageX, stageY, finalW, finalH, cornerR);
      ctx.clip();

      ctx.fillStyle = '#030712';
      ctx.fillRect(stageX, stageY, finalW, finalH);

      if (loaded) {
        const { img, colors } = loaded;
        const breatheY = reducedMotion ? 0 : Math.sin(t * 2.1) * (finalH * 0.007);
        const swayX = reducedMotion
          ? 0
          : curMood === 'speaking'
            ? Math.sin(t * 1.5) * (finalW * 0.008)
            : Math.sin(t * 0.8) * (finalW * 0.004);
        const nodY =
          !reducedMotion && curMood === 'speaking'
            ? Math.sin(t * 6.5) * (0.8 + smoothLevel * 1.6)
            : 0;
        const headTilt = reducedMotion
          ? 0
          : curMood === 'thinking'
            ? 0.025 + Math.sin(t * 1.3) * 0.012
            : curMood === 'listening'
              ? -0.015 + Math.sin(t * 1.4) * 0.01
              : curMood === 'speaking'
                ? Math.sin(t * 2.4) * (0.012 + smoothLevel * 0.015)
                : Math.sin(t * 0.9) * 0.008;

        ctx.save();
        // Pivot around waist/torso so the standing posture sways naturally
        const pivotX = stageX + finalW / 2 + swayX;
        const pivotY = stageY + finalH * 0.65 + breatheY + nodY;
        ctx.translate(pivotX, pivotY);
        ctx.rotate(headTilt);
        ctx.translate(-pivotX, -pivotY);

        const imgX = stageX + swayX;
        const imgY = stageY + breatheY + nodY;

        ctx.drawImage(img, imgX, imgY, finalW, finalH);

        // Natural Eye Blinking Animation
        if (blinkAmt > 0.03) {
          const drawBlink = (eye: FeatureSpot) => {
            const ex = imgX + eye.x * finalW;
            const ey = imgY + eye.y * finalH;
            const erx = eye.rx * finalW;
            const ery = eye.ry * finalH;
            const lidDrop = ery * 2.05 * blinkAmt;

            ctx.save();
            ctx.translate(ex, ey);
            ctx.rotate(eye.tilt);

            // Eyelid skin fill matching sampled skin tone
            ctx.beginPath();
            ctx.ellipse(0, -ery * 0.95 + lidDrop * 0.5, erx * 1.15, Math.max(1, lidDrop * 0.65), 0, 0, Math.PI * 2);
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
            ctx.lineWidth = Math.max(1.3, finalW * 0.007);
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();
          };
          drawBlink(rig.leftEye);
          drawBlink(rig.rightEye);
        }

        // Deep Emotional Tears & Sorrowful Anime Weeping Expressions
        if (
          curEmotion === 'crying' ||
          curEmotion === 'sad' ||
          curEmotion === 'emotional' ||
          curEmotion === 'jealous'
        ) {
          const isCrying = curEmotion === 'crying';
          const isEmotional = curEmotion === 'emotional';
          const isJealous = curEmotion === 'jealous';
          const tearIntensity = isCrying ? 1.0 : isEmotional ? 0.72 : isJealous ? 0.82 : 0.5;

          const drawTear = (eye: FeatureSpot, side: 'left' | 'right') => {
            const ex = imgX + eye.x * finalW + (side === 'left' ? -1 : 1) * eye.rx * finalW * 0.2;
            const ey = imgY + eye.y * finalH + eye.ry * finalH * 0.95;
            const tearLen = finalH * 0.09 * tearIntensity;
            const cycle = (t * (isCrying ? 1.1 : 0.65) + (side === 'left' ? 0 : 0.5)) % 1;
            const dropY = ey + cycle * tearLen;

            ctx.save();
            // Glistening tear streak trail
            ctx.beginPath();
            ctx.moveTo(ex, ey);
            ctx.quadraticCurveTo(
              ex + (side === 'left' ? -1.5 : 1.5),
              ey + tearLen * 0.5,
              ex + (side === 'left' ? -1 : 1),
              dropY
            );
            ctx.strokeStyle = isCrying
              ? 'rgba(224, 242, 254, 0.65)'
              : isJealous
                ? 'rgba(232, 215, 255, 0.58)'
                : 'rgba(215, 245, 255, 0.42)';
            ctx.lineWidth = Math.max(1.2, finalW * 0.006);
            ctx.stroke();

            // Luminous tear drop
            ctx.beginPath();
            ctx.ellipse(
              ex + (side === 'left' ? -1 : 1),
              dropY,
              Math.max(1.8, finalW * 0.009),
              Math.max(2.6, finalH * 0.011),
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = 'rgba(240, 249, 255, 0.92)';
            ctx.fill();
            ctx.strokeStyle = isJealous ? 'rgba(192, 132, 252, 0.95)' : 'rgba(125, 211, 252, 0.95)';
            ctx.lineWidth = 1;
            ctx.stroke();

            // Soft emotional sorrow flush
            ctx.beginPath();
            ctx.ellipse(
              ex,
              ey + eye.ry * finalH * 0.6,
              eye.rx * finalW * 1.15,
              eye.ry * finalH * 0.85,
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = isJealous ? 'rgba(192, 132, 252, 0.18)' : 'rgba(244, 114, 182, 0.14)';
            ctx.fill();
            ctx.restore();
          };

          drawTear(rig.leftEye, 'left');
          drawTear(rig.rightEye, 'right');
        }

        // Cute Anime Anger Mark (💢) and Flushed Cheeks for 'angry'
        if (curEmotion === 'angry') {
          // Anime anger mark (💢) pulsating at the temple
          const templeX = imgX + (rig.rightEye.x + 0.10) * finalW;
          const templeY = imgY + (rig.rightEye.y - 0.07) * finalH;
          const markSize = finalW * 0.11;
          const pulse = 1 + Math.sin(t * 7.5) * 0.2;

          ctx.save();
          ctx.translate(templeX, templeY);
          ctx.scale(pulse, pulse);
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = Math.max(1.8, markSize * 0.17);
          ctx.lineCap = 'round';

          const s = markSize * 0.45;
          ctx.beginPath();
          ctx.arc(-s * 0.45, -s * 0.45, s * 0.55, 0, Math.PI * 0.6);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(s * 0.45, -s * 0.45, s * 0.55, Math.PI * 0.4, Math.PI);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(-s * 0.45, s * 0.45, s * 0.55, -Math.PI * 0.5, 0);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(s * 0.45, s * 0.45, s * 0.55, Math.PI, Math.PI * 1.5);
          ctx.stroke();
          ctx.restore();

          // Flushed indignant cheeks
          ctx.save();
          const leftCheekX = imgX + (rig.leftEye.x - 0.01) * finalW;
          const rightCheekX = imgX + (rig.rightEye.x + 0.01) * finalW;
          const cheekY = imgY + (rig.mouth.y - 0.02) * finalH;
          const cheekRx = finalW * 0.045;
          const cheekRy = finalH * 0.02;

          ctx.fillStyle = 'rgba(244, 63, 94, 0.32)';
          ctx.beginPath();
          ctx.ellipse(leftCheekX, cheekY, cheekRx, cheekRy, -0.05, 0, Math.PI * 2);
          ctx.fill();

          ctx.beginPath();
          ctx.ellipse(rightCheekX, cheekY, cheekRx, cheekRy, 0.05, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Floating Heartbroken Shimmer for 'jealous'
        if (curEmotion === 'jealous') {
          const cycle = (t * 0.45 + 0.25) % 1;
          const hx = imgX + rig.mouth.x * finalW + Math.sin(t * 2) * (finalW * 0.18);
          const hy = imgY + rig.mouth.y * finalH + finalH * 0.14 - cycle * (finalH * 0.32);
          const heartAlpha = Math.sin(cycle * Math.PI) * 0.85;

          ctx.save();
          ctx.translate(hx, hy);
          const hs = finalW * 0.07;
          ctx.scale(hs, hs);
          ctx.fillStyle = `rgba(217, 70, 239, ${heartAlpha})`;
          ctx.beginPath();
          ctx.moveTo(0, 0.25);
          ctx.bezierCurveTo(-0.5, -0.3, -1, 0.1, 0, 1);
          ctx.bezierCurveTo(1, 0.1, 0.5, -0.3, 0, 0.25);
          ctx.fill();

          // Heartbreak crack
          ctx.strokeStyle = `rgba(255, 255, 255, ${heartAlpha * 0.95})`;
          ctx.lineWidth = 0.14;
          ctx.beginPath();
          ctx.moveTo(0, 0.25);
          ctx.lineTo(-0.12, 0.5);
          ctx.lineTo(0.12, 0.72);
          ctx.lineTo(0, 1);
          ctx.stroke();
          ctx.restore();
        }

        // Real-Time Lip-Sync Speaking Mouth
        if (mouthOpen > 0.05) {
          const mx = imgX + rig.mouth.x * finalW;
          const my = imgY + rig.mouth.y * finalH;
          const baseW = rig.mouth.rx * finalW;
          const baseH = rig.mouth.ry * finalH;

          const syllableShape = 0.84 + Math.sin(t * 11.5) * 0.16;
          const openW = baseW * (0.76 + mouthOpen * 0.24) * syllableShape;
          const openH = Math.max(1.4, baseH * mouthOpen * 1.35);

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

          // Teeth
          if (mouthOpen > 0.24) {
            ctx.fillStyle = 'rgba(255, 248, 246, 0.94)';
            ctx.beginPath();
            ctx.ellipse(0, -openH * 0.45, openW * 0.72, openH * 0.36, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Tongue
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
          ctx.lineWidth = Math.max(1, finalW * 0.005);
          ctx.stroke();

          ctx.restore();
        }

        ctx.restore();
      }

      // Voice glow wash inside stage frame
      if (curMood === 'speaking' || curMood === 'listening') {
        const rimGlow = ctx.createRadialGradient(
          cx,
          cy,
          finalW * 0.35,
          cx,
          cy,
          finalW * 0.65
        );
        rimGlow.addColorStop(0, 'rgba(0,0,0,0)');
        rimGlow.addColorStop(1, `rgba(${palette.ringRgb}, ${0.12 + smoothLevel * 0.22})`);
        ctx.fillStyle = rimGlow;
        ctx.fillRect(stageX, stageY, finalW, finalH);
      }
      ctx.restore();

      // Holographic Stage Outer Border
      ctx.beginPath();
      drawRoundRect(ctx, stageX, stageY, finalW, finalH, cornerR);
      ctx.strokeStyle = `rgba(${palette.ringRgb}, ${0.45 + smoothLevel * 0.35})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Sleek Cyber Corner Brackets
      const cornerL = Math.min(22, finalW * 0.12);
      ctx.strokeStyle = curMood === 'listening' ? '#22d3ee' : `rgb(${palette.ringRgb})`;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';

      // Top-left
      ctx.beginPath();
      ctx.moveTo(stageX, stageY + cornerL);
      ctx.lineTo(stageX, stageY + cornerR);
      ctx.arcTo(stageX, stageY, stageX + cornerR, stageY, cornerR);
      ctx.lineTo(stageX + cornerL, stageY);
      ctx.stroke();

      // Top-right
      ctx.beginPath();
      ctx.moveTo(stageX + finalW - cornerL, stageY);
      ctx.lineTo(stageX + finalW - cornerR, stageY);
      ctx.arcTo(stageX + finalW, stageY, stageX + finalW, stageY + cornerR, cornerR);
      ctx.lineTo(stageX + finalW, stageY + cornerL);
      ctx.stroke();

      // Bottom-left
      ctx.beginPath();
      ctx.moveTo(stageX, stageY + finalH - cornerL);
      ctx.lineTo(stageX, stageY + finalH - cornerR);
      ctx.arcTo(stageX, stageY + finalH, stageX + cornerR, stageY + finalH, cornerR);
      ctx.lineTo(stageX + cornerL, stageY + finalH);
      ctx.stroke();

      // Bottom-right
      ctx.beginPath();
      ctx.moveTo(stageX + finalW - cornerL, stageY + finalH);
      ctx.lineTo(stageX + finalW - cornerR, stageY + finalH);
      ctx.arcTo(stageX + finalW, stageY + finalH, stageX + finalW, stageY + finalH - cornerR, cornerR);
      ctx.lineTo(stageX + finalW, stageY + finalH - cornerL);
      ctx.stroke();

      // Holographic stage emitter base at feet
      const baseRx = finalW * 0.44;
      const baseRy = Math.max(8, finalH * 0.038);
      const baseY = stageY + finalH - 12;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, baseY, baseRx, baseRy, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${palette.ringRgb}, ${0.55 + smoothLevel * 0.35})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Reactive waveform voice spikes on stage base when listening or speaking
      if (curMood === 'listening' || curMood === 'speaking') {
        const waveBars = 36;
        for (let i = 0; i < waveBars; i++) {
          const ang = (i / waveBars) * Math.PI * 2;
          const harmonic = Math.abs(Math.sin(t * 6.5 + i * 0.6));
          const amp = 3 + harmonic * (5 + smoothLevel * 16);
          const x1 = cx + Math.cos(ang) * (baseRx + 2);
          const y1 = baseY + Math.sin(ang) * (baseRy + 2);
          const x2 = cx + Math.cos(ang) * (baseRx + 2 + amp);
          const y2 = baseY + Math.sin(ang) * (baseRy + 2 + amp * 0.35);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = `rgba(${palette.ringRgb}, 0.7)`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }
      ctx.restore();

      // Subtle orbiting holographic particles
      for (const p of particlesRef.current) {
        const ang = p.angle + t * p.speed;
        const radX = finalW * (0.55 + (p.size % 3) * 0.04);
        const radY = finalH * (0.55 + (p.size % 3) * 0.04);
        const px = cx + Math.cos(ang) * radX;
        const py = cy + Math.sin(ang) * radY;
        const alpha = 0.2 + (Math.sin(t * 2.5 + p.phase) + 1) * 0.25;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${palette.ringRgb}, ${alpha})`;
        ctx.fill();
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
          className="relative z-10 w-full max-w-[320px] h-full max-h-[440px] rounded-3xl bg-transparent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 flex items-center justify-center"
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

