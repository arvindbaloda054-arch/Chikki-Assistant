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

// Administrator account: separate admin login uses this Gmail.
// The previous admin Gmail is still accepted as a legacy fallback so the
// owner is never locked out during the switch.
export const ADMIN_EMAIL = 'arvindbaloda12@gmail.com';
export const LEGACY_ADMIN_EMAIL = 'pikik6426@gmail.com';

export function isAdminEmail(email?: string | null): boolean {
  const v = (email || '').trim().toLowerCase();
  return v === ADMIN_EMAIL || v === LEGACY_ADMIN_EMAIL;
}
