export type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'unconfigured';

export const SERVER_URL_STORAGE_KEY = 'mb_server_url';

export const DEFAULT_ONLINE_SERVER_URL = (
  (import.meta.env?.VITE_SERVER_URL as string | undefined) || ''
).trim();

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  if (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:') return true;
  // Capacitor Android default WebView serves bundled files from http(s)://localhost without a dev port
  if (window.location.hostname === 'localhost' && window.location.port === '') return true;
  return false;
}

function isLocalHostOrPrivateIp(hostWithPort: string): boolean {
  const host = hostWithPort.split(':')[0].toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') return true;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
  return false;
}

/**
 * Normalizes a user-provided or env-configured server URL into a clean HTTP(S) base URL
 * without trailing slash or `/ws` suffix.
 * Example: "https://your-game-server.onrender.com/" -> "https://your-game-server.onrender.com"
 * Example: "your-game-server.onrender.com" -> "https://your-game-server.onrender.com"
 */
export function normalizeServerUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  let candidate = trimmed.replace(/\/+$/, '');
  if (candidate.endsWith('/ws')) {
    candidate = candidate.slice(0, -3).replace(/\/+$/, '');
  }

  if (candidate.startsWith('wss://')) {
    candidate = 'https://' + candidate.slice('wss://'.length);
  } else if (candidate.startsWith('ws://')) {
    candidate = 'http://' + candidate.slice('ws://'.length);
  } else if (!/^https?:\/\//i.test(candidate)) {
    const scheme = isLocalHostOrPrivateIp(candidate) ? 'http://' : 'https://';
    candidate = scheme + candidate;
  }

  const parsed = new URL(candidate);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('URL server harus menggunakan https:// atau http://');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath === '/' ? '' : cleanPath}`;
}

export function getInitialServerUrl(): string {
  try {
    const saved = localStorage.getItem(SERVER_URL_STORAGE_KEY)?.trim() || '';
    if (saved) return normalizeServerUrl(saved);
  } catch {
    // ignore storage/parse errors
  }

  if (DEFAULT_ONLINE_SERVER_URL) {
    try {
      return normalizeServerUrl(DEFAULT_ONLINE_SERVER_URL);
    } catch {
      return DEFAULT_ONLINE_SERVER_URL;
    }
  }

  return '';
}

/**
 * Converts a server base URL (or same-origin web location) into the WebSocket endpoint `/ws`.
 * Automatically converts `https://...` -> `wss://.../ws` and `http://...` -> `ws://.../ws`.
 * Returns `null` inside Capacitor Android when no online server URL is configured yet.
 */
export function deriveWsUrl(httpBase: string): string | null {
  const trimmed = httpBase.trim();
  if (!trimmed) {
    if (typeof window === 'undefined') return null;
    if (isCapacitorNative()) return null;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  try {
    const normalized = normalizeServerUrl(trimmed);
    if (normalized.startsWith('https://')) {
      return `wss://${normalized.slice('https://'.length)}/ws`;
    }
    return `ws://${normalized.slice('http://'.length)}/ws`;
  } catch {
    return null;
  }
}

export function deriveHttpUrl(httpBase: string): string | null {
  const trimmed = httpBase.trim();
  if (!trimmed) {
    if (typeof window === 'undefined') return null;
    if (isCapacitorNative()) return null;
    return window.location.origin;
  }

  try {
    return normalizeServerUrl(trimmed);
  } catch {
    return null;
  }
}

export async function checkServerHealth(
  serverUrl: string,
  timeoutMs = 8000
): Promise<{ ok: boolean; latencyMs: number; rooms?: number; players?: number; error?: string }> {
  const httpBase = deriveHttpUrl(serverUrl);
  if (!httpBase) {
    return { ok: false, latencyMs: 0, error: 'URL server online belum diatur.' };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    const res = await fetch(`${httpBase}/api/health`, {
      signal: controller.signal,
      cache: 'no-store'
    });
    window.clearTimeout(timer);
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    if (!res.ok) {
      return { ok: false, latencyMs, error: `Server merespons status HTTP ${res.status}` };
    }
    const data = (await res.json()) as { ok?: boolean; rooms?: number; players?: number };
    return {
      ok: Boolean(data.ok),
      latencyMs,
      rooms: data.rooms,
      players: data.players
    };
  } catch (err) {
    window.clearTimeout(timer);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      latencyMs: 0,
      error: isAbort
        ? 'Waktu koneksi habis (server mungkin sedang bangun dari mode sleep).'
        : 'Tidak dapat menjangkau server. Periksa URL dan koneksi internet Anda.'
    };
  }
}
