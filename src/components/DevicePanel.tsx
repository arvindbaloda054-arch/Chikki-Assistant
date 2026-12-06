import { useState } from 'react';
import {
  Fan,
  Flame,
  Lightbulb,
  Link2,
  Minus,
  PlugZap,
  Plus,
  Power,
  Snowflake,
  Volume2,
} from 'lucide-react';
import type { DeviceId, SceneId, SmartHomeState, WebhookMap } from '../types';

interface DevicePanelProps {
  homeState: SmartHomeState;
  webhooks: WebhookMap;
  onUpdateDevice: (deviceId: DeviceId, patch: Record<string, unknown>) => void;
  onActivateScene: (scene: SceneId) => void;
  onSaveWebhooks: (next: WebhookMap) => void;
  compact?: boolean;
}

export function DevicePanel({
  homeState,
  webhooks,
  onUpdateDevice,
  onActivateScene,
  onSaveWebhooks,
  compact = false,
}: DevicePanelProps) {
  const [showBridge, setShowBridge] = useState(false);

  const scenes: Array<{ id: SceneId; label: string }> = [
    { id: 'winter', label: 'Winter Warmth' },
    { id: 'focus', label: 'Focus Studio' },
    { id: 'sleep', label: 'Night Sleep' },
  ];

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Room Telemetry Summary Strip (Unboxed tabular figures) */}
      <div className="grid grid-cols-3 gap-2 hud-panel rounded-2xl p-3">
        <div>
          <div className="text-[11px] text-slate-400">Room Temp</div>
          <div className="text-lg font-semibold font-mono-tabular text-slate-50 mt-0.5">
            {homeState.roomTemp.toFixed(1)}°C
          </div>
        </div>
        <div className="border-l border-cyan-500/15 pl-3">
          <div className="text-[11px] text-slate-400">Humidity</div>
          <div className="text-lg font-semibold font-mono-tabular text-slate-50 mt-0.5">
            {homeState.humidity}%
          </div>
        </div>
        <div className="border-l border-cyan-500/15 pl-3">
          <div className="text-[11px] text-slate-400">Load</div>
          <div className="text-lg font-semibold font-mono-tabular text-cyan-300 mt-0.5">
            {homeState.totalWatts} W
          </div>
        </div>
      </div>

      {/* Scene Segmented Selector */}
      <div>
        <div className="text-xs font-medium text-slate-400 mb-2">Quick Scenes</div>
        <div className="grid grid-cols-3 gap-1.5 p-1 hud-panel-subtle rounded-xl">
          {scenes.map((scene) => {
            const active = homeState.activeScene === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => onActivateScene(scene.id)}
                className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {scene.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Smart Home Devices Grid */}
      <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-1'}`}>
        {/* Room Heater (Hero Device from Video) */}
        <div
          className={`rounded-2xl p-4 transition-colors border ${
            homeState.heater.isOn
              ? 'bg-amber-950/35 border-amber-400/40'
              : 'hud-panel border-cyan-400/15'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  homeState.heater.isOn
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-slate-800/80 text-slate-400'
                }`}
              >
                <Flame className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">Room Heater</div>
                <div className="text-xs text-slate-400 font-mono-tabular">
                  {homeState.heater.isOn
                    ? `Active · Level ${homeState.heater.level} · ${homeState.heater.targetTemp}°C`
                    : 'Standby'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateDevice('heater', { power: !homeState.heater.isOn })}
              className={`min-h-[44px] min-w-[58px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                homeState.heater.isOn
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
              aria-pressed={homeState.heater.isOn}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{homeState.heater.isOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {([1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onUpdateDevice('heater', { level: lvl, power: true })}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-mono-tabular transition-colors ${
                    homeState.heater.isOn && homeState.heater.level === lvl
                      ? 'bg-amber-400/25 text-amber-200 border border-amber-400/40'
                      : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  L{lvl}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateDevice('heater', {
                    temperature: Math.max(18, homeState.heater.targetTemp - 1),
                    power: true,
                  })
                }
                className="w-10 h-10 rounded-lg bg-slate-900/80 text-slate-200 flex items-center justify-center hover:bg-slate-800"
                aria-label="Decrease heater temperature"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono-tabular w-9 text-center text-slate-200">
                {homeState.heater.targetTemp}°C
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateDevice('heater', {
                    temperature: Math.min(32, homeState.heater.targetTemp + 1),
                    power: true,
                  })
                }
                className="w-10 h-10 rounded-lg bg-slate-900/80 text-slate-200 flex items-center justify-center hover:bg-slate-800"
                aria-label="Increase heater temperature"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Split AC */}
        <div
          className={`rounded-2xl p-4 transition-colors border ${
            homeState.ac.isOn
              ? 'bg-cyan-950/35 border-cyan-400/40'
              : 'hud-panel border-cyan-400/15'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  homeState.ac.isOn ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-800/80 text-slate-400'
                }`}
              >
                <Snowflake className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">Split AC</div>
                <div className="text-xs text-slate-400 font-mono-tabular">
                  {homeState.ac.isOn
                    ? `${homeState.ac.targetTemp}°C · ${homeState.ac.mode}`
                    : 'Off'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateDevice('ac', { power: !homeState.ac.isOn })}
              className={`min-h-[44px] min-w-[58px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                homeState.ac.isOn
                  ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
              aria-pressed={homeState.ac.isOn}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{homeState.ac.isOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(['cool', 'eco', 'fan'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateDevice('ac', { mode: m, power: true })}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs capitalize transition-colors ${
                    homeState.ac.isOn && homeState.ac.mode === m
                      ? 'bg-cyan-400/25 text-cyan-200 border border-cyan-400/40'
                      : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateDevice('ac', {
                    temperature: Math.max(16, homeState.ac.targetTemp - 1),
                    power: true,
                  })
                }
                className="w-10 h-10 rounded-lg bg-slate-900/80 text-slate-200 flex items-center justify-center hover:bg-slate-800"
                aria-label="Decrease AC temperature"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono-tabular w-9 text-center text-slate-200">
                {homeState.ac.targetTemp}°C
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateDevice('ac', {
                    temperature: Math.min(30, homeState.ac.targetTemp + 1),
                    power: true,
                  })
                }
                className="w-10 h-10 rounded-lg bg-slate-900/80 text-slate-200 flex items-center justify-center hover:bg-slate-800"
                aria-label="Increase AC temperature"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Room Lights */}
        <div className="hud-panel rounded-2xl p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  homeState.lights.isOn
                    ? 'bg-sky-400/20 text-sky-200'
                    : 'bg-slate-800/80 text-slate-400'
                }`}
              >
                <Lightbulb className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">Room Lights</div>
                <div className="text-xs text-slate-400 font-mono-tabular">
                  {homeState.lights.isOn
                    ? `${homeState.lights.brightness}% · ${homeState.lights.tone}`
                    : 'Off'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateDevice('lights', { power: !homeState.lights.isOn })}
              className={`min-h-[44px] min-w-[58px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                homeState.lights.isOn
                  ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
              aria-pressed={homeState.lights.isOn}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{homeState.lights.isOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10 flex items-center gap-3">
            <input
              type="range"
              min={5}
              max={100}
              value={homeState.lights.brightness}
              onChange={(e) => onUpdateDevice('lights', { brightness: Number(e.target.value) })}
              className="w-full accent-cyan-400 h-2 cursor-pointer"
              aria-label="Room lights brightness"
            />
            <span className="text-xs font-mono-tabular text-slate-300 w-10 text-right">
              {homeState.lights.brightness}%
            </span>
          </div>
        </div>

        {/* Ceiling Fan */}
        <div className="hud-panel rounded-2xl p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  homeState.fan.isOn ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-800/80 text-slate-400'
                }`}
              >
                <Fan className={`w-5 h-5 ${homeState.fan.isOn ? 'animate-spin' : ''}`} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">Ceiling Fan</div>
                <div className="text-xs text-slate-400 font-mono-tabular">
                  {homeState.fan.isOn ? `Speed ${homeState.fan.speed} / 5` : 'Off'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateDevice('fan', { power: !homeState.fan.isOn })}
              className={`min-h-[44px] min-w-[58px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                homeState.fan.isOn
                  ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
              aria-pressed={homeState.fan.isOn}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{homeState.fan.isOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-1.5">
            {([1, 2, 3, 4, 5] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onUpdateDevice('fan', { speed: spd, power: true })}
                className={`flex-1 min-h-[38px] rounded-lg text-xs font-mono-tabular transition-colors ${
                  homeState.fan.isOn && homeState.fan.speed === spd
                    ? 'bg-cyan-400/25 text-cyan-200 border border-cyan-400/40'
                    : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {spd}
              </button>
            ))}
          </div>
        </div>

        {/* Smart Speaker & Desk Plug compact row */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onUpdateDevice('speaker', { power: !homeState.speaker.isOn })}
            className={`hud-panel rounded-2xl p-3.5 text-left transition-colors min-h-[76px] flex flex-col justify-between border ${
              homeState.speaker.isOn ? 'border-cyan-400/35' : 'border-cyan-400/12'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <Volume2
                className={`w-4 h-4 ${homeState.speaker.isOn ? 'text-cyan-300' : 'text-slate-500'}`}
              />
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {homeState.speaker.isOn ? `${homeState.speaker.volume}%` : 'OFF'}
              </span>
            </div>
            <div className="text-xs font-semibold text-slate-100 mt-2">Speaker</div>
          </button>

          <button
            type="button"
            onClick={() => onUpdateDevice('plug', { power: !homeState.plug.isOn })}
            className={`hud-panel rounded-2xl p-3.5 text-left transition-colors min-h-[76px] flex flex-col justify-between border ${
              homeState.plug.isOn ? 'border-cyan-400/35' : 'border-cyan-400/12'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <PlugZap
                className={`w-4 h-4 ${homeState.plug.isOn ? 'text-cyan-300' : 'text-slate-500'}`}
              />
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {homeState.plug.isOn ? 'ON' : 'OFF'}
              </span>
            </div>
            <div className="text-xs font-semibold text-slate-100 mt-2">Desk Plug</div>
          </button>
        </div>
      </div>

      {/* Optional LAN Smart Plug Bridge */}
      <div className="hud-panel-subtle rounded-2xl p-3">
        <button
          type="button"
          onClick={() => setShowBridge((v) => !v)}
          className="w-full min-h-[40px] flex items-center justify-between text-xs font-medium text-slate-300"
        >
          <span className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-cyan-400" />
            <span>Smart Plug LAN Webhook Bridge</span>
          </span>
          <span className="text-slate-400">{showBridge ? 'Hide' : 'Configure'}</span>
        </button>
        {showBridge && (
          <div className="mt-3 pt-3 border-t border-white/10 space-y-2.5 text-xs">
            <p className="text-slate-400 leading-relaxed">
              Optional: Connect a real Wi-Fi smart plug on your local network (Tasmota, Shelly, or ESP8266) for the Room Heater.
            </p>
            <div>
              <label className="block text-slate-400 mb-1">Heater ON URL</label>
              <input
                type="url"
                placeholder="http://192.168.1.50/cm?cmnd=Power%20On"
                value={webhooks.heater?.onUrl ?? ''}
                onChange={(e) =>
                  onSaveWebhooks({
                    ...webhooks,
                    heater: { ...webhooks.heater, onUrl: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-cyan-500/20 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Heater OFF URL</label>
              <input
                type="url"
                placeholder="http://192.168.1.50/cm?cmnd=Power%20Off"
                value={webhooks.heater?.offUrl ?? ''}
                onChange={(e) =>
                  onSaveWebhooks({
                    ...webhooks,
                    heater: { ...webhooks.heater, offUrl: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-cyan-500/20 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
