import React, { useEffect, useRef } from 'react';
import { Mic, X } from 'lucide-react';

/**
 * STONIC AI showcase experience inside Chikki (adapted from the STONIC
 * website: hero, problem, operating layer, one mind, agent system, action
 * loop, device control, memory, voice, capabilities, parallel work,
 * ecosystem, built-different, technology, Gen 1). Text adapted for Android.
 */

const CAPABILITIES: Array<{ id: string; title: string; body: string }> = [
  {
    id: 'computer',
    title: 'Phone control',
    body: 'Operates apps, settings and controls on your phone, and checks that each step actually worked.',
  },
  {
    id: 'agents',
    title: 'Agent system',
    body: 'Brings in specialist agents for a task, coordinates them, and retires them when the work is done.',
  },
  {
    id: 'voice',
    title: 'Natural voice',
    body: 'Talk to Chikki out loud and hear it answer, with text always available as the fallback.',
  },
  {
    id: 'memory',
    title: 'Persistent memory',
    body: 'Carries relevant context forward between sessions so you stop re-explaining yourself.',
  },
  {
    id: 'web',
    title: 'Web research',
    body: 'Gathers and cross-checks information from the web and brings back what matters.',
  },
  {
    id: 'code',
    title: 'Code work',
    body: 'Writes, edits and runs code across your projects, then verifies the result live on screen.',
  },
  {
    id: 'files',
    title: 'Apps & projects',
    body: 'Finds, organizes and works with your apps, grouped around the projects you care about.',
  },
  {
    id: 'comms',
    title: 'Communication',
    body: 'Helps draft and send messages, with you approving anything that gets sent.',
  },
];

function StonicWaveCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);
    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const hues = [190, 220, 260];
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        ctx.strokeStyle = `hsla(${hues[layer]}, 90%, 65%, ${0.5 - layer * 0.12})`;
        ctx.lineWidth = 1.6;
        for (let x = 0; x <= w; x += 4) {
          const y =
            h * (0.35 + layer * 0.16) +
            Math.sin(x * 0.012 + t * (0.6 + layer * 0.25)) * (18 + layer * 8) +
            Math.sin(x * 0.03 - t * 0.9) * 6;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      t += 0.016;
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full opacity-70" aria-hidden="true" />;
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-cyan-300/90">{children}</p>
  );
}

function SectionHead({
  eyebrow,
  title,
  lede,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
}) {
  return (
    <div className="space-y-3 mb-6">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-2xl sm:text-3xl font-bold leading-tight text-white">{title}</h2>
      {lede && <p className="text-sm sm:text-base leading-relaxed text-slate-300/90">{lede}</p>}
    </div>
  );
}

function Card({
  children,
  highlight = false,
}: {
  children: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-3xl p-5 border backdrop-blur ${
        highlight
          ? 'bg-gradient-to-b from-cyan-500/20 via-cyan-500/10 to-slate-900/80 border-cyan-400/60 shadow-[0_0_28px_rgba(34,211,238,0.22)]'
          : 'bg-slate-900/60 border-cyan-500/20 shadow-[0_8px_24px_rgba(2,12,27,0.45)]'
      }`}
    >
      {children}
    </div>
  );
}

function OperatingLayer() {
  const layers: Array<[string, string]> = [
    ['Interface', 'Voice and text'],
    ['Core intelligence', 'One persistent mind'],
    ['Agent coordination', 'Temporary specialists'],
    ['Memory', 'Context carried forward'],
    ['Tools & device control', 'Tap · scroll · type · verify'],
    ['Models', 'Language and speech intelligence'],
  ];
  return (
    <div className="space-y-2">
      {layers.map(([a, b], i) => (
        <div
          key={a}
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900/70 border border-cyan-500/20"
          style={{ marginLeft: `${i * 10}px`, marginRight: `${(layers.length - 1 - i) * 10}px` }}
        >
          <span className="text-sm font-semibold text-cyan-100">{a}</span>
          <span className="text-xs text-slate-400 text-right">{b}</span>
        </div>
      ))}
    </div>
  );
}

function AgentGraph() {
  const specialists = ['Research', 'Code', 'Files', 'Web', 'Phone Control', 'Voice'];
  return (
    <div className="rounded-3xl p-5 bg-slate-900/60 border border-cyan-500/20 flex flex-col items-center gap-4">
      <div className="w-20 h-20 rounded-full bg-gradient-to-b from-cyan-500/30 to-violet-500/20 border border-cyan-400/60 shadow-[0_0_24px_rgba(34,211,238,0.35)] flex items-center justify-center">
        <img src="/brand/stonic-s-symbol-256.png" alt="STONIC" className="w-11 h-11 object-contain" />
      </div>
      <p className="text-xs font-bold tracking-[0.2em] text-cyan-200">MAIN MIND · CHIKKI</p>
      <div className="flex flex-wrap justify-center gap-2">
        {specialists.map((s) => (
          <span
            key={s}
            className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-cyan-500/10 text-cyan-200 border border-cyan-400/35"
          >
            {s}
          </span>
        ))}
      </div>
      <p className="text-[11px] text-slate-400 text-center">
        Temporary specialists on demand — dismissed when the job is done.
      </p>
    </div>
  );
}

function FlowChips({ steps }: { steps: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => (
        <span key={s} className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-100 border border-cyan-400/40">
            {s}
          </span>
          {i < steps.length - 1 && <span className="text-cyan-300 font-bold">→</span>}
        </span>
      ))}
    </div>
  );
}

function VoiceBars() {
  return (
    <div className="flex items-end justify-center gap-1.5 h-16" aria-hidden="true">
      {[0.4, 0.7, 1, 0.6, 0.9, 0.5, 0.8, 1, 0.65, 0.85, 0.45, 0.75, 0.95, 0.55, 0.8, 0.6, 0.9, 0.5].map(
        (amp, i) => (
          <span
            key={i}
            className="w-1.5 rounded-full bg-gradient-to-t from-cyan-500 to-violet-400 animate-pulse"
            style={{ height: `${Math.round(amp * 56)}px`, animationDelay: `${i * 90}ms` }}
          />
        )
      )}
    </div>
  );
}

interface StonicShowcaseProps {
  open: boolean;
  onClose: () => void;
  onTryVoice: () => void;
}

export const StonicShowcase: React.FC<StonicShowcaseProps> = ({ open, onClose, onTryVoice }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[96] flex flex-col bg-[#030712] text-slate-100 overflow-hidden">
      {/* Top bar */}
      <div className="shrink-0 flex items-center gap-2 px-3 py-2.5 border-b border-cyan-500/25 bg-[#060e1d]/95 z-10">
        <img src="/brand/stonic-s-symbol-256.png" alt="STONIC" className="w-7 h-7 object-contain shrink-0" />
        <span className="flex-1 min-w-0 truncate text-sm font-bold tracking-wide text-cyan-100">
          STONIC AI <span className="text-slate-400 font-medium">· inside Chikki</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close STONIC showcase (बंद करें)"
          className="p-2 rounded-xl bg-slate-900/90 border border-cyan-500/40 text-slate-100 hover:text-white hover:border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.18)] transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* 01 Hero */}
        <section className="relative px-5 pt-14 pb-16 text-center overflow-hidden">
          <StonicWaveCanvas />
          <div className="absolute left-1/2 top-10 -translate-x-1/2 w-72 h-72 rounded-full bg-cyan-500/20 blur-3xl pointer-events-none" aria-hidden="true" />
          <div className="relative space-y-4 max-w-2xl mx-auto">
            <img
              src="/brand/stonic-ai-logo-640.png"
              alt="STONIC AI"
              className="mx-auto w-52 max-w-[70vw] object-contain drop-shadow-[0_0_18px_rgba(34,211,238,0.35)]"
            />
            <Eyebrow>STONIC Gen 1 · In development</Eyebrow>
            <h1 className="text-4xl sm:text-5xl font-black leading-tight text-white">
              Your phone is
              <br />
              <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-violet-400 bg-clip-text text-transparent">
                about to become intelligent.
              </span>
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-slate-300/90">
              STONIC is a personal AI that doesn&apos;t stop at answering. It plans the work, acts on
              your phone, watches what happens, and verifies the result.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onTryVoice}
                className="px-5 py-2.5 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                Try Chikki Voice
              </button>
              <a
                href="https://github.com/arvindbaloda054-arch/Chikki-Assistant/releases"
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2.5 rounded-2xl bg-slate-800/80 border border-cyan-500/30 text-cyan-100 font-semibold text-sm hover:bg-slate-700/80 transition-colors"
              >
                Get Releases
              </a>
            </div>
          </div>
        </section>

        {/* 02 Problem */}
        <section className="px-5 py-10">
          <div className="max-w-2xl mx-auto">
            <SectionHead
              eyebrow="The problem"
              title="AI that only answers leaves the work to you."
            />
            <div className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-300/90">
              <p>
                Most AI tools stop at a reply. You still copy it, switch windows, click through the
                steps and find out later whether it worked.
              </p>
              <p>
                The assistant is smart, but it never touches your actual work. The gap between an
                answer and a finished task is still entirely yours.
              </p>
            </div>
          </div>
        </section>

        {/* 03 Introducing */}
        <section className="px-5 py-10 bg-slate-900/30">
          <div className="max-w-2xl mx-auto space-y-5">
            <SectionHead
              eyebrow="Introducing STONIC"
              title="A personal AI operating layer."
              lede="STONIC sits between you and your phone. You state the intent; it connects voice, memory, agents, files and the web to get it done."
            />
            <OperatingLayer />
          </div>
        </section>

        {/* 04 One Mind */}
        <section className="px-5 py-10">
          <div className="max-w-2xl mx-auto">
            <SectionHead
              eyebrow="One mind"
              title="One continuous intelligence."
              lede="Not a new chat every time. STONIC is built as a single, persistent intelligence, so what it learns about your work and preferences continues across tasks."
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                ['Continuity', 'Work picks up where it left off instead of starting from zero.'],
                ['Coherence', 'The same intelligence handles the plan, the action and the follow-up.'],
                ['Context', 'Your projects, preferences and history stay part of the conversation.'],
              ].map(([t, b]) => (
                <Card key={t}>
                  <h3 className="text-base font-bold text-white mb-1.5">{t}</h3>
                  <p className="text-sm leading-relaxed text-slate-300/90">{b}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 05 Agent System */}
        <section className="px-5 py-10 bg-slate-900/30">
          <div className="max-w-2xl mx-auto space-y-5">
            <SectionHead
              eyebrow="Agent system"
              title="A main mind. Specialists on demand."
              lede="STONIC coordinates the work. When a task needs it, it brings in temporary specialists for research, code, files or the web, and lets them go when the job is done."
            />
            <AgentGraph />
          </div>
        </section>

        {/* 06 Action */}
        <section className="px-5 py-10">
          <div className="max-w-2xl mx-auto">
            <SectionHead
              eyebrow="Action"
              title="From intent to execution."
              lede="Say what you want done. STONIC turns the intent into steps, carries them out, and reports back with what actually happened."
            />
            <FlowChips steps={['Intent', 'Plan', 'Execution', 'Verified result']} />
          </div>
        </section>

        {/* 07 Device Control */}
        <section className="px-5 py-10 bg-slate-900/30">
          <div className="max-w-2xl mx-auto">
            <SectionHead
              eyebrow="Phone control"
              title="Plan. Act. Observe. Verify."
              lede="The loop is the difference. STONIC doesn't assume a step succeeded. It checks, then moves on or corrects."
            />
            <div className="grid grid-cols-2 gap-3">
              {[
                ['PLAN', 'Break the goal into concrete steps.'],
                ['ACT', 'Carry out a step on your phone.'],
                ['OBSERVE', 'Look at what actually changed.'],
                ['VERIFY', 'Confirm it worked, or adjust and try again.'],
              ].map(([k, v]) => (
                <Card key={k}>
                  <b className="block text-cyan-300 text-sm tracking-wide mb-1">{k}</b>
                  <span className="text-sm leading-relaxed text-slate-300/90">{v}</span>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 08 Memory */}
        <section className="px-5 py-10">
          <div className="max-w-2xl mx-auto grid gap-6 sm:grid-cols-2 items-center">
            <div>
              <SectionHead
                eyebrow="Memory"
                title="Remembers what matters."
                lede="Relevant context is carried forward, so you stop re-explaining your projects, preferences and past decisions every time."
              />
            </div>
            <div className="relative pl-6 space-y-4 before:absolute before:left-[5px] before:top-1 before:bottom-1 before:w-px before:bg-cyan-500/40">
              {['Your name & nickname', 'Projects & preferences', 'Past decisions', 'People & places'].map(
                (t) => (
                  <div key={t} className="relative">
                    <span className="absolute -left-6 top-1 w-[11px] h-[11px] rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.7)]" />
                    <p className="text-sm font-medium text-slate-200">{t}</p>
                  </div>
                )
              )}
            </div>
          </div>
        </section>

        {/* 09 Voice */}
        <section className="px-5 py-10 bg-slate-900/30">
          <div className="max-w-2xl mx-auto grid gap-6 sm:grid-cols-2 items-center">
            <VoiceBars />
            <div>
              <SectionHead
                eyebrow="Voice"
                title="Just talk to it."
                lede="Natural, conversational interaction. Speak the task, hear the answer. Text is always there when voice isn't the right fit."
              />
            </div>
          </div>
        </section>

        {/* 10 Capabilities */}
        <section className="px-5 py-10">
          <div className="max-w-2xl mx-auto">
            <SectionHead
              eyebrow="Capabilities"
              title="Built to do real work."
              lede="Each capability is labelled with its real status. We only mark something Available once it ships."
            />
          </div>
          <div className="flex gap-3 overflow-x-auto px-5 pb-2 -mx-0 snap-x">
            {CAPABILITIES.map((c, i) => (
              <article
                key={c.id}
                className="snap-start shrink-0 w-[240px] rounded-3xl p-5 bg-slate-900/60 border border-cyan-500/20 flex flex-col justify-between min-h-[180px]"
              >
                <div>
                  <span className="text-xs font-bold text-cyan-400/80">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 className="text-base font-bold text-white mt-2 mb-1.5">{c.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-300/90">{c.body}</p>
                </div>
                <span className="mt-4 self-start px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  Available
                </span>
              </article>
            ))}
          </div>
        </section>

        {/* 11 Parallel Work */}
        <section className="px-5 py-10 bg-slate-900/30">
          <div className="max-w-2xl mx-auto">
            <SectionHead
              eyebrow="Parallel work"
              title="Many things at once."
              lede="STONIC can work on several tasks concurrently. Real limits apply: your hardware, available models and the tasks themselves decide how much runs in parallel."
            />
            <div className="space-y-3">
              {[
                ['Researching the web', '82%'],
                ['Writing your code', '64%'],
                ['Controlling the phone', '91%'],
              ].map(([label, pct]) => (
                <div key={label}>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>{label}</span>
                    <span className="text-cyan-300 font-semibold">{pct}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
                      style={{ width: pct }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 12 Ecosystem */}
        <section className="px-5 py-10">
          <div className="max-w-2xl mx-auto text-center space-y-4">
            <SectionHead
              eyebrow="Ecosystem · Concept"
              title="Starts on your phone. Designed to extend."
            />
            <p className="text-sm sm:text-base leading-relaxed text-slate-300/90 -mt-2">
              The phone is where this companion begins. A PC companion and cloud connection are
              part of the longer-term concept.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              {['Phone', 'Cloud', 'Tools'].map((t) => (
                <span
                  key={t}
                  className="px-4 py-2 rounded-full text-xs font-bold bg-cyan-500/10 text-cyan-100 border border-cyan-400/40"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 13 Built Different */}
        <section className="px-5 py-10 bg-slate-900/30">
          <div className="max-w-2xl mx-auto">
            <SectionHead eyebrow="Built different" title="Answering is not doing." />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Card>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-400/30">
                  Answer-only AI
                </span>
                <h3 className="text-base font-bold text-white mt-3 mb-1.5">You do the work.</h3>
                <p className="text-sm leading-relaxed text-slate-300/90">
                  It produces text. You copy, click, switch apps and find out later whether it
                  worked.
                </p>
                <div className="mt-4">
                  <FlowChips steps={['Prompt', 'Response', 'You']} />
                </div>
              </Card>
              <Card highlight>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  STONIC
                </span>
                <h3 className="text-base font-bold text-white mt-3 mb-1.5">It closes the loop.</h3>
                <p className="text-sm leading-relaxed text-slate-300/90">
                  It plans, acts, observes the outcome and verifies, then tells you what actually
                  happened.
                </p>
                <div className="mt-4">
                  <FlowChips steps={['Plan', 'Act', 'Observe', 'Verify']} />
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* 14 Technology */}
        <section className="px-5 py-10">
          <div className="max-w-2xl mx-auto">
            <SectionHead
              eyebrow="Technology"
              title="The architecture, at a glance."
              lede="A high-level view of how STONIC is layered. This is a conceptual overview, not an implementation guide."
            />
            <div className="space-y-2">
              {[
                ['Interface', 'Voice and text'],
                ['Core intelligence', 'One persistent mind'],
                ['Agent coordination', 'Temporary specialists'],
                ['Memory', 'Context carried forward'],
                ['Tools & device control', 'Plan · act · observe · verify'],
                ['Models', 'Language and speech intelligence'],
              ].map(([a, b]) => (
                <div
                  key={a}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900/70 border border-cyan-500/20"
                >
                  <span className="text-sm font-semibold text-cyan-100">{a}</span>
                  <span className="text-xs text-slate-400 text-right">{b}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 15 Gen 1 + Final CTA */}
        <section className="px-5 py-12 bg-slate-900/30 text-center">
          <div className="max-w-2xl mx-auto space-y-4">
            <Eyebrow>STONIC Gen 1 · Available in Chikki</Eyebrow>
            <h2 className="text-3xl sm:text-4xl font-black leading-tight text-white">
              Meet <span className="bg-gradient-to-r from-cyan-300 to-violet-400 bg-clip-text text-transparent">STONIC</span>.
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-slate-300/90">
              Gen 1 is the first complete STONIC — voice, agents, memory and device control working
              together as one assistant, right here in your Chikki app.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onTryVoice}
                className="px-5 py-2.5 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm transition-colors cursor-pointer flex items-center gap-2"
              >
                <Mic className="w-4 h-4" />
                Try Chikki Voice
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-2xl bg-slate-800/80 border border-cyan-500/30 text-cyan-100 font-semibold text-sm hover:bg-slate-700/80 transition-colors cursor-pointer"
              >
                Back to Chikki
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
