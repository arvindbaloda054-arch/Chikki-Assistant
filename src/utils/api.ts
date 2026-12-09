const REMOTE_ORIGIN = 'https://chikki-assistant.fly.dev';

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
