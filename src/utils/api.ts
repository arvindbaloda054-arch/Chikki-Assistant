// Native app ka backend origin. Vercel (ya kisi aur host) par shift karte waqt
// build ke waqt VITE_API_ORIGIN set karein, e.g. VITE_API_ORIGIN=https://chikki.vercel.app
const REMOTE_ORIGIN = (
  (import.meta.env.VITE_API_ORIGIN as string | undefined)?.trim() ||
  'https://chikki-assistant.vercel.app'
).replace(/\/+$/, '');

type CapacitorWindow = Window & {
  Capacitor?: { isNativePlatform?: () => boolean };
  ChikkiAndroid?: { isNativeAndroid?: () => boolean };
};

export function isNativeShell(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as CapacitorWindow;
  try {
    if (w.Capacitor?.isNativePlatform?.()) return true;
  } catch {
    // Ignore bridge errors
  }
  try {
    if (w.ChikkiAndroid?.isNativeAndroid?.()) return true;
  } catch {
    // Ignore bridge errors
  }
  const { protocol, hostname } = window.location;
  if (protocol === 'capacitor:' || protocol === 'ionic:' || protocol === 'file:') return true;
  return protocol === 'https:' && hostname === 'localhost';
}

export function apiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  return isNativeShell() ? `${REMOTE_ORIGIN}${path}` : path;
}
