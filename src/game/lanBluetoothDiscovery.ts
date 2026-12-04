import type { RoomSummary } from '../shared/types';

export interface DiscoveredHost {
  ip: string;
  port: number;
  url: string;
  hostname: string;
  transport: 'wifi' | 'hotspot' | 'bluetooth' | 'lan';
  rooms: RoomSummary[];
  latencyMs: number;
}

export interface NativeBluetoothSnapshot {
  interfaces: Array<{ name: string; ip: string; kind: 'wifi' | 'hotspot' | 'bluetooth' }>;
  bluetoothSupported: boolean;
  bluetoothEnabled: boolean;
  pairedDevices: Array<{ name: string; address: string }>;
}

declare global {
  interface Window {
    ArFpsNativeNetwork?: {
      getNetworkSnapshot: () => string;
    };
  }
}

export function getNativeNetworkSnapshot(): NativeBluetoothSnapshot | null {
  try {
    if (typeof window !== 'undefined' && window.ArFpsNativeNetwork?.getNetworkSnapshot) {
      return JSON.parse(window.ArFpsNativeNetwork.getNetworkSnapshot()) as NativeBluetoothSnapshot;
    }
  } catch {
    // Browser mode
  }
  return null;
}

export async function detectLocalDeviceIps(): Promise<string[]> {
  const found = new Set<string>();

  const nativeSnap = getNativeNetworkSnapshot();
  if (nativeSnap?.interfaces) {
    for (const iface of nativeSnap.interfaces) {
      if (iface.ip) found.add(iface.ip);
    }
  }

  if (typeof window !== 'undefined' && 'RTCPeerConnection' in window) {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('ar_fps_probe');
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => resolve(), 650);
        pc.onicecandidate = (evt) => {
          if (!evt.candidate) {
            clearTimeout(timeout);
            resolve();
            return;
          }
          const match = evt.candidate.candidate.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
          if (match) {
            const ip = match[1];
            if (!ip.startsWith('127.') && ip !== '0.0.0.0') {
              found.add(ip);
            }
          }
        };
      });
      pc.close();
    } catch {
      // Ignore WebRTC ICE error
    }
  }

  return Array.from(found);
}

function classifyTransport(ip: string): DiscoveredHost['transport'] {
  if (ip.startsWith('192.168.44.') || ip.startsWith('192.168.45.') || ip.startsWith('192.168.42.')) {
    return 'bluetooth';
  }
  if (ip.startsWith('192.168.43.') || ip.startsWith('192.168.137.') || ip.startsWith('172.20.10.')) {
    return 'hotspot';
  }
  return 'wifi';
}

async function probeHost(ip: string, port = 3000, timeoutMs = 600): Promise<DiscoveredHost | null> {
  const url = `http://${ip}:${port}`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    const res = await fetch(`${url}/api/discover`, {
      signal: controller.signal,
      cache: 'no-store'
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      app?: string;
      hostname?: string;
      rooms?: RoomSummary[];
    };
    if (data.app !== 'Ar FPS Shooterz') return null;

    return {
      ip,
      port,
      url,
      hostname: data.hostname || ip,
      transport: classifyTransport(ip),
      rooms: data.rooms || [],
      latencyMs: Math.max(1, Math.round(performance.now() - start))
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function scanWifiAndBluetoothHosts(
  knownServerIps: string[] = [],
  onProgress?: (percent: number) => void
): Promise<DiscoveredHost[]> {
  const localIps = await detectLocalDeviceIps();
  const candidates = new Set<string>([
    ...knownServerIps,
    ...localIps,
    // Hotspot Android, Windows, iOS
    '192.168.43.1',
    '192.168.137.1',
    '172.20.10.1',
    // Bluetooth PAN / Bluetooth Tethering Android
    '192.168.44.1',
    '192.168.45.1',
    '192.168.42.129'
  ]);

  const prefixes = new Set<string>(['192.168.1', '192.168.0', '192.168.43', '192.168.44']);
  for (const ip of [...localIps, ...knownServerIps]) {
    const parts = ip.split('.');
    if (parts.length === 4) {
      prefixes.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
    }
  }

  for (const prefix of prefixes) {
    for (let host = 1; host <= 254; host++) {
      candidates.add(`${prefix}.${host}`);
    }
  }

  const list = Array.from(candidates);
  const discovered: DiscoveredHost[] = [];
  const batchSize = 56;

  for (let i = 0; i < list.length; i += batchSize) {
    const batch = list.slice(i, i + batchSize);
    const results = await Promise.all(batch.map((ip) => probeHost(ip, 3000, 500)));
    for (const item of results) {
      if (item) discovered.push(item);
    }
    onProgress?.(Math.min(100, Math.round(((i + batch.length) / list.length) * 100)));
  }

  return discovered;
}
