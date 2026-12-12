import { apiUrl } from './api';

// Agora Conversational AI voice (optional, server-configured).
// The SDK is loaded lazily from CDN only when the server reports Agora is
// configured — otherwise the existing Gemini chat + TTS loop runs unchanged
// and nothing extra is downloaded.

type AgoraClientLike = {
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  join: (appId: string, channel: string, token: string, uid: number) => Promise<unknown>;
  publish: (track: unknown) => Promise<unknown>;
  subscribe: (user: unknown, mediaType: string) => Promise<unknown>;
  leave: () => Promise<unknown>;
};

let sdkPromise: Promise<unknown> | null = null;
let client: AgoraClientLike | null = null;
let micTrack: { close: () => void } | null = null;
let activeAgentId = '';

function loadAgoraSdk(): Promise<unknown> {
  const w = window as unknown as { AgoraRTC?: unknown };
  if (w.AgoraRTC) return Promise.resolve(w.AgoraRTC);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/agora-rtc-sdk-ng@4.22.0/AgoraRTC_N-production.js';
      script.async = true;
      script.onload = () => resolve((window as unknown as { AgoraRTC?: unknown }).AgoraRTC);
      script.onerror = () => {
        sdkPromise = null;
        reject(new Error('Agora SDK load failed'));
      };
      document.head.appendChild(script);
    });
  }
  return sdkPromise;
}

function authHeaders(): Record<string, string> {
  let token = '';
  try {
    token = localStorage.getItem('chikki_auth_token') || '';
  } catch {
    token = '';
  }
  return token
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' };
}

export async function isAgoraVoiceEnabled(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/api/agora/config'), { headers: authHeaders() });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => ({}))) as { enabled?: boolean; appId?: string };
    return Boolean(data?.enabled && data?.appId);
  } catch {
    return false;
  }
}

export async function startAgoraVoiceSession(): Promise<boolean> {
  try {
    const tokenRes = await fetch(apiUrl('/api/agora/token'), {
      method: 'POST',
      headers: authHeaders(),
      body: '{}',
    });
    if (!tokenRes.ok) return false;
    const t = (await tokenRes.json().catch(() => ({}))) as {
      appId?: string;
      channel?: string;
      uid?: number;
      token?: string;
      agentToken?: string;
      agentUid?: number;
    };
    if (!t?.token || !t?.appId || !t?.channel) return false;

    const startRes = await fetch(apiUrl('/api/agora/agent/start'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        channel: t.channel,
        agentToken: t.agentToken,
        agentUid: t.agentUid,
        uid: t.uid,
      }),
    });
    if (!startRes.ok) return false;
    const started = (await startRes.json().catch(() => ({}))) as { agentId?: string };
    activeAgentId = started?.agentId || '';

    const AgoraRTC = (await loadAgoraSdk()) as {
      createClient: (config: { mode: string; codec: string }) => AgoraClientLike;
      createMicrophoneAudioTrack: () => Promise<{ close: () => void }>;
    };
    client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
    client.on('user-published', (...args: unknown[]) => {
      const user = args[0] as {
        audioTrack?: { play: () => void };
      };
      const mediaType = args[1] as string;
      void (async () => {
        try {
          await client?.subscribe(user, mediaType);
          if (mediaType === 'audio') {
            user.audioTrack?.play();
          }
        } catch {
          // Ignore subscribe errors
        }
      })();
    });
    await client.join(t.appId, t.channel, t.token, t.uid ?? 0);
    micTrack = await AgoraRTC.createMicrophoneAudioTrack();
    await client.publish(micTrack);
    return true;
  } catch {
    await stopAgoraVoiceSession().catch(() => {});
    return false;
  }
}

export async function stopAgoraVoiceSession(): Promise<void> {
  try {
    if (activeAgentId) {
      await fetch(apiUrl('/api/agora/agent/stop'), {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ agentId: activeAgentId }),
      }).catch(() => {});
      activeAgentId = '';
    }
    try {
      micTrack?.close();
    } catch {
      // Ignore close errors
    }
    micTrack = null;
    if (client) {
      await client.leave().catch(() => {});
      client = null;
    }
  } catch {
    // Best-effort cleanup
  }
}
