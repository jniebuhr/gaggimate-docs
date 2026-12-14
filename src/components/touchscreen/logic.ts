// Pure logic of the interactive touchscreen (no React, no simulator), so it can be unit-tested.
import { SCREENS, type Hotspot, type ScreenId } from './screens';
import { area, badgeAnchor, contains } from './shapes';

/** The display is 480x480 pixels; hotspots and touches use these coordinates. */
export const DISPLAY_SIZE = 480;

/**
 * Which explanation to show for the firmware's screen id (Simulation.displayScreen()): 'starting'
 * while booting ('' or 'standby' before the display is connected to the controller: the firmware
 * reports standby early, but the screen still says "Starting…" and ignores touches), otherwise the
 * id itself if it has an explanation, else 'other'.
 */
export function detectScreen(screenId: string, connected: boolean): ScreenId {
  if (!connected && (!screenId || screenId === 'standby')) return 'starting';
  if (screenId && Object.hasOwn(SCREENS, screenId)) return screenId as ScreenId;
  return 'other';
}

/** The hotspots of a screen as it looks with or without a scale. */
export function visibleHotspots(id: ScreenId, scale: boolean): Hotspot[] {
  const { hotspots } = SCREENS[id];
  if (scale) return hotspots;
  return hotspots.flatMap(h => {
    if (h.withoutScale === null) return [];
    return h.withoutScale ? [{ ...h, badge: undefined, ...h.withoutScale }] : [h];
  });
}

/** Index of the smallest hotspot containing (x, y), or null. */
export function hotspotAt(hotspots: Hotspot[], x: number, y: number): number | null {
  let best: number | null = null;
  hotspots.forEach((h, i) => {
    if (contains(h.shape, x, y) && (best === null || area(h.shape) < area(hotspots[best].shape))) best = i;
  });
  return best;
}

/** Radius of a hotspot's number badge, in display pixels. */
export const BADGE_RADIUS = 13;

/** Centre of a hotspot's number badge, moved inwards if it would stick out of the canvas. */
export function badgePosition(h: Pick<Hotspot, 'shape' | 'badge'>): [number, number] {
  const min = BADGE_RADIUS + 1;
  const max = DISPLAY_SIZE - BADGE_RADIUS - 1;
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const [x, y] = h.badge ?? badgeAnchor(h.shape);
  return [clamp(x), clamp(y)];
}

/** Maps a pointer position (client pixels) on the displayed canvas to display pixels. */
export function toPanel(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): [number, number] {
  return [((clientX - rect.left) / rect.width) * DISPLAY_SIZE, ((clientY - rect.top) / rect.height) * DISPLAY_SIZE];
}

export type Gesture =
  | { kind: 'none' } // already there
  | { kind: 'wait' } // touches are ignored until the display is connected to the controller
  | { kind: 'tap'; x: number; y: number }
  | { kind: 'swipeUp' };

/** Main menu icon that leads to each target. */
const MENU_ICONS: Partial<Record<ScreenId, [number, number]>> = {
  brew: [140, 150], profile: [140, 150], steam: [335, 140], grind: [145, 335], water: [335, 335],
  info: [240, 240], standby: [240, 450],
};

/** The next gesture on the way from the current screen to the target ("Take me to"). */
export function nextGesture(current: ScreenId, target: ScreenId, connected: boolean): Gesture {
  if (current === target) return { kind: 'none' };
  if (!connected) return { kind: 'wait' };
  const tap = (x: number, y: number): Gesture => ({ kind: 'tap', x, y });
  if (current === 'standby') return tap(240, 240);
  if (current === 'welcome') return tap(240, 450); // Continue
  if (current === 'status') return tap(240, 370); // stop the shot; back to the Brew screen
  if (current === 'brew' && target === 'profile') return tap(80, 259); // on the button with and without a scale
  if (current === 'menu') return tap(...(MENU_ICONS[target] ?? [240, 240]));
  return { kind: 'swipeUp' }; // brew, profile, info, steam, water, grind, other: back to the menu
}

/** The screen whose docs-page section has this anchor (a link inside the written guide), or null. */
export function screenForAnchor(anchor: string): ScreenId | null {
  if (!anchor) return null;
  const hit = Object.entries(SCREENS).find(([, s]) => s.anchor === anchor);
  return hit ? (hit[0] as ScreenId) : null;
}
