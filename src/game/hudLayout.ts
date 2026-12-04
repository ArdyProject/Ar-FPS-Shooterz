export type HudControlKey =
  | 'joystick'
  | 'fire'
  | 'ads'
  | 'jump'
  | 'crouch'
  | 'switchSlot'
  | 'reload';

export interface HudControlPlacement {
  xPct: number; // 0..100 from left edge (center of element)
  yPct: number; // 0..100 from top edge (center of element)
  scale: number; // 0.65..1.65
}

export interface HudLayoutConfig {
  opacity: number; // 0.4..1.0
  controls: Record<HudControlKey, HudControlPlacement>;
}

export const HUD_CONTROL_LABELS: Record<HudControlKey, string> = {
  joystick: 'Analog Gerak',
  fire: 'Tembak / Tebas',
  ads: 'Scope / Bidik',
  jump: 'Lompat',
  crouch: 'Jongkok',
  switchSlot: 'Ganti Senjata 1/2',
  reload: 'Reload [R]'
};

export const DEFAULT_HUD_LAYOUT: HudLayoutConfig = {
  opacity: 0.9,
  controls: {
    joystick: { xPct: 14, yPct: 72, scale: 1.0 },
    fire: { xPct: 88, yPct: 72, scale: 1.05 },
    ads: { xPct: 77, yPct: 58, scale: 1.0 },
    switchSlot: { xPct: 77, yPct: 77, scale: 1.0 },
    reload: { xPct: 89, yPct: 48, scale: 0.95 },
    jump: { xPct: 68, yPct: 77, scale: 0.95 },
    crouch: { xPct: 68, yPct: 58, scale: 0.95 }
  }
};

const STORAGE_KEY = 'mb_hud_layout_v2';

export function loadHudLayout(): HudLayoutConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_HUD_LAYOUT);
    const parsed = JSON.parse(raw) as Partial<HudLayoutConfig>;
    const controls = { ...DEFAULT_HUD_LAYOUT.controls };
    if (parsed.controls) {
      for (const key of Object.keys(controls) as HudControlKey[]) {
        const item = parsed.controls[key];
        if (item && typeof item.xPct === 'number' && typeof item.yPct === 'number' && typeof item.scale === 'number') {
          controls[key] = {
            xPct: Math.max(5, Math.min(95, item.xPct)),
            yPct: Math.max(10, Math.min(92, item.yPct)),
            scale: Math.max(0.65, Math.min(1.65, item.scale))
          };
        }
      }
    }
    return {
      opacity:
        typeof parsed.opacity === 'number'
          ? Math.max(0.4, Math.min(1.0, parsed.opacity))
          : DEFAULT_HUD_LAYOUT.opacity,
      controls
    };
  } catch {
    return structuredClone(DEFAULT_HUD_LAYOUT);
  }
}

export function saveHudLayout(layout: HudLayoutConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // ignore storage quota errors
  }
}

export function resetHudLayout(): HudLayoutConfig {
  const fresh = structuredClone(DEFAULT_HUD_LAYOUT);
  saveHudLayout(fresh);
  return fresh;
}
