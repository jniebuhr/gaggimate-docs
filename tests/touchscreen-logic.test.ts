// Unit tests for the pure touchscreen logic (src/components/touchscreen/logic.ts) and the integrity of
// the screen data (screens.ts).
import { describe, expect, it } from 'vitest';
import { BADGE_RADIUS, DISPLAY_SIZE, badgePosition, detectScreen, hotspotAt, nextGesture, screenForAnchor, toPanel } from '../src/components/touchscreen/logic';
import { NAV_TARGETS, SCREENS, type Hotspot, type ScreenId } from '../src/components/touchscreen/screens';

const FIRMWARE_IDS: ScreenId[] = ['welcome', 'standby', 'menu', 'info', 'brew', 'profile', 'status', 'steam', 'water', 'grind'];
const ALL_IDS = Object.keys(SCREENS) as ScreenId[];

describe('detectScreen', () => {
  it.each(FIRMWARE_IDS)('maps the firmware id %s to itself once connected', id => {
    expect(detectScreen(id, true)).toBe(id);
  });

  it.each(FIRMWARE_IDS.filter(id => id !== 'standby'))('maps the firmware id %s to itself while not connected', id => {
    expect(detectScreen(id, false)).toBe(id);
  });

  it("maps 'standby' to 'starting' while not connected (the display still shows \"Starting…\")", () => {
    expect(detectScreen('standby', false)).toBe('starting');
    expect(detectScreen('standby', true)).toBe('standby');
  });

  it("maps '' to 'starting' while not connected", () => {
    expect(detectScreen('', false)).toBe('starting');
  });

  it("maps '' to 'other' once connected", () => {
    expect(detectScreen('', true)).toBe('other');
  });

  it.each(['settings', 'ota', 'Standby', 'BREW', ' menu', 'menu ', 'unknown-screen'])(
    "maps the unknown id %j to 'other'",
    id => {
      expect(detectScreen(id, true)).toBe('other');
      expect(detectScreen(id, false)).toBe('other');
    },
  );

  it.each(['toString', 'constructor', '__proto__', 'hasOwnProperty', 'valueOf', 'isPrototypeOf'])(
    "maps the prototype name %j to 'other'",
    id => {
      expect(detectScreen(id, true)).toBe('other');
      expect(detectScreen(id, false)).toBe('other');
    },
  );

  it('always returns a screen that has an explanation', () => {
    for (const id of [...FIRMWARE_IDS, '', 'x', 'toString']) {
      for (const connected of [true, false]) expect(SCREENS).toHaveProperty([detectScreen(id, connected)]);
    }
  });
});

describe('hotspotAt', () => {
  const h = (x: number, y: number, r: number): Hotspot => ({ x, y, r, title: `${x},${y},${r}`, text: '' });

  it('returns null for an empty list', () => {
    expect(hotspotAt([], 240, 240)).toBeNull();
  });

  it('finds a point inside a hotspot, including its centre and its edge', () => {
    const spots = [h(100, 100, 20), h(300, 300, 30)];
    expect(hotspotAt(spots, 100, 100)).toBe(0);
    expect(hotspotAt(spots, 305, 290)).toBe(1);
    expect(hotspotAt(spots, 120, 100)).toBe(0); // exactly on the edge
    expect(hotspotAt(spots, 300, 270)).toBe(1);
  });

  it('returns null for a point outside every hotspot', () => {
    const spots = [h(100, 100, 20), h(300, 300, 30)];
    expect(hotspotAt(spots, 121, 100)).toBeNull();
    expect(hotspotAt(spots, 115, 115)).toBeNull(); // inside the bounding box, outside the circle
    expect(hotspotAt(spots, 0, 0)).toBeNull();
    expect(hotspotAt(spots, -50, 900)).toBeNull();
  });

  it('picks the smallest hotspot when several overlap, regardless of order', () => {
    const big = h(240, 240, 100);
    const small = h(250, 240, 20);
    const mid = h(240, 240, 50);
    expect(hotspotAt([big, small, mid], 250, 240)).toBe(1);
    expect(hotspotAt([small, mid, big], 250, 240)).toBe(0);
    expect(hotspotAt([mid, big, small], 250, 240)).toBe(2);
    // Outside the small one but inside the other two: the middle one wins.
    expect(hotspotAt([big, small, mid], 200, 240)).toBe(2);
    // Only inside the big one.
    expect(hotspotAt([big, small, mid], 320, 240)).toBe(0);
  });

  it('on equal radii keeps the first match', () => {
    expect(hotspotAt([h(240, 240, 30), h(250, 240, 30)], 245, 240)).toBe(0);
  });

  it('on the real menu, the centre selects the small Info icon', () => {
    const menu = SCREENS.menu.hotspots;
    const i = hotspotAt(menu, 240, 240);
    expect(i).not.toBeNull();
    expect(menu[i!].title).toBe('Info');
  });
});

describe('toPanel', () => {
  it('maps the corners and centre of a canvas shown at its native size', () => {
    const rect = { left: 0, top: 0, width: 480, height: 480 };
    expect(toPanel(0, 0, rect)).toEqual([0, 0]);
    expect(toPanel(240, 240, rect)).toEqual([240, 240]);
    expect(toPanel(480, 480, rect)).toEqual([480, 480]);
  });

  it('scales a smaller (or larger) canvas to display pixels', () => {
    expect(toPanel(160, 40, { left: 0, top: 0, width: 320, height: 320 })).toEqual([240, 60]);
    expect(toPanel(960, 480, { left: 0, top: 0, width: 960, height: 960 })).toEqual([480, 240]);
  });

  it('subtracts the canvas offset before scaling', () => {
    const rect = { left: 100, top: 50, width: 240, height: 240 };
    expect(toPanel(100, 50, rect)).toEqual([0, 0]);
    expect(toPanel(220, 170, rect)).toEqual([240, 240]);
    expect(toPanel(340, 290, rect)).toEqual([480, 480]);
  });

  it('handles non-square rects and points outside the canvas', () => {
    expect(toPanel(150, 100, { left: 50, top: 0, width: 200, height: 400 })).toEqual([240, 120]);
    expect(toPanel(0, 0, { left: 100, top: 100, width: 480, height: 480 })).toEqual([-100, -100]);
  });

  it('uses a 480 pixel display', () => {
    expect(DISPLAY_SIZE).toBe(480);
  });
});

describe('badgePosition', () => {
  const at = (x: number, y: number, r: number) => badgePosition({ x, y, r });

  it('uses a 13 pixel badge radius', () => {
    expect(BADGE_RADIUS).toBe(13);
  });

  it('puts the badge up and to the right: (x + 0.6r, y - 0.6r)', () => {
    expect(at(240, 240, 50)).toEqual([270, 210]);
    expect(at(100, 300, 20)).toEqual([112, 288]);
    const [bx, by] = at(165, 272, 50);
    expect(bx).toBeCloseTo(195);
    expect(by).toBeCloseTo(242);
  });

  it('uses an explicit badge position when the hotspot has one (clamped to the display)', () => {
    expect(badgePosition({ x: 100, y: 410, r: 50, badge: [100, 410] })).toEqual([100, 410]);
    expect(badgePosition({ x: 240, y: 36, r: 40, badge: [236, 2] })).toEqual([236, 14]);
  });

  it('accepts a full Hotspot (only x, y and r matter)', () => {
    expect(badgePosition({ x: 240, y: 240, r: 50, title: 't', text: 'x' } as Hotspot)).toEqual([270, 210]);
  });

  it('clamps to 14 at the top and left edges', () => {
    expect(at(240, 30, 70)).toEqual([282, 14]); // standby "Status icons": 30 - 42 = -12 -> 14
    expect(at(240, 36, 40)).toEqual([264, 14]); // "Live readings": 36 - 24 = 12 -> 14
    expect(at(-50, 240, 10)).toEqual([14, 234]);
    expect(at(0, 0, 0)).toEqual([14, 14]);
  });

  it('clamps to 466 at the bottom and right edges', () => {
    expect(at(460, 240, 30)).toEqual([466, 222]);
    expect(at(240, 600, 10)).toEqual([246, 466]);
    expect(at(480, 480, 0)).toEqual([466, 466]);
  });

  it('keeps exact boundary values', () => {
    expect(at(14, 14, 0)).toEqual([14, 14]);
    expect(at(466, 466, 0)).toEqual([466, 466]);
    expect(at(13.99, 466.01, 0)).toEqual([14, 466]);
  });

  it('keeps the whole badge on the 480x480 canvas', () => {
    for (const x of [-100, 0, 10, 240, 470, 480, 600]) {
      for (const y of [-100, 0, 10, 240, 470, 480, 600]) {
        for (const r of [0, 10, 40, 120]) {
          const [bx, by] = at(x, y, r);
          expect(bx - BADGE_RADIUS).toBeGreaterThanOrEqual(0);
          expect(by - BADGE_RADIUS).toBeGreaterThanOrEqual(0);
          expect(bx + BADGE_RADIUS).toBeLessThanOrEqual(DISPLAY_SIZE);
          expect(by + BADGE_RADIUS).toBeLessThanOrEqual(DISPLAY_SIZE);
        }
      }
    }
  });
});

describe('nextGesture', () => {
  it.each(ALL_IDS)('returns none when already on %s (connected or not)', id => {
    expect(nextGesture(id, id, true)).toEqual({ kind: 'none' });
    expect(nextGesture(id, id, false)).toEqual({ kind: 'none' });
  });

  it('waits while not connected', () => {
    for (const current of ALL_IDS) {
      for (const target of NAV_TARGETS) {
        if (current !== target) expect(nextGesture(current, target, false)).toEqual({ kind: 'wait' });
      }
    }
  });

  it.each(NAV_TARGETS.filter(t => t !== 'standby'))('taps the middle of standby to wake it (target %s)', target => {
    expect(nextGesture('standby', target, true)).toEqual({ kind: 'tap', x: 240, y: 240 });
  });

  it.each(NAV_TARGETS)('taps Continue on welcome (target %s)', target => {
    expect(nextGesture('welcome', target, true)).toEqual({ kind: 'tap', x: 240, y: 450 });
  });

  it.each(NAV_TARGETS)('taps Stop on status (target %s)', target => {
    expect(nextGesture('status', target, true)).toEqual({ kind: 'tap', x: 240, y: 370 });
  });

  it('taps profile selection on brew when the target is profile', () => {
    expect(nextGesture('brew', 'profile', true)).toEqual({ kind: 'tap', x: 80, y: 272 });
  });

  it.each<[ScreenId, number, number]>([
    ['brew', 140, 150],
    ['profile', 140, 150],
    ['steam', 335, 140],
    ['grind', 145, 335],
    ['water', 335, 335],
    ['info', 240, 240],
    ['standby', 240, 450],
  ])('taps the %s icon (%i, %i) on the menu', (target, x, y) => {
    expect(nextGesture('menu', target, true)).toEqual({ kind: 'tap', x, y });
  });

  it('menu icons match the menu hotspots', () => {
    for (const target of NAV_TARGETS.filter(t => t !== 'menu')) {
      const g = nextGesture('menu', target, true);
      expect(g.kind).toBe('tap');
      if (g.kind !== 'tap') continue;
      const i = hotspotAt(SCREENS.menu.hotspots, g.x, g.y);
      expect(i, `menu tap for ${target}`).not.toBeNull();
    }
  });

  it.each<ScreenId>(['welcome', 'status', 'starting', 'other'])(
    'taps the middle of the menu for a target without an icon (%s)',
    target => {
      expect(nextGesture('menu', target, true)).toEqual({ kind: 'tap', x: 240, y: 240 });
    },
  );

  it.each<ScreenId>(['brew', 'profile', 'info', 'steam', 'water', 'grind', 'other', 'starting'])(
    'swipes up from %s to get back to the menu',
    current => {
      for (const target of NAV_TARGETS) {
        if (current === target) continue;
        if (current === 'brew' && target === 'profile') continue;
        expect(nextGesture(current, target, true)).toEqual({ kind: 'swipeUp' });
      }
    },
  );
});

describe('screens.ts data integrity', () => {
  it('has an entry for every firmware screen id plus starting and other', () => {
    for (const id of [...FIRMWARE_IDS, 'starting', 'other']) expect(Object.hasOwn(SCREENS, id)).toBe(true);
  });

  it('every NAV_TARGET exists in SCREENS, without duplicates', () => {
    expect(NAV_TARGETS.length).toBeGreaterThan(0);
    for (const t of NAV_TARGETS) expect(Object.hasOwn(SCREENS, t), t).toBe(true);
    expect(new Set(NAV_TARGETS).size).toBe(NAV_TARGETS.length);
    expect(NAV_TARGETS).not.toContain('starting');
    expect(NAV_TARGETS).not.toContain('other');
  });

  it.each(ALL_IDS)('%s: every hotspot lies within the 480x480 round display with r > 0', id => {
    for (const h of SCREENS[id].hotspots) {
      const label = `${id} / ${h.title}`;
      expect(Number.isFinite(h.x) && Number.isFinite(h.y) && Number.isFinite(h.r), label).toBe(true);
      expect(h.r, label).toBeGreaterThan(0);
      expect(h.x, label).toBeGreaterThanOrEqual(0);
      expect(h.x, label).toBeLessThanOrEqual(DISPLAY_SIZE);
      expect(h.y, label).toBeGreaterThanOrEqual(0);
      expect(h.y, label).toBeLessThanOrEqual(DISPLAY_SIZE);
      // The centre lies on the round display (radius 240 around its middle).
      expect(Math.hypot(h.x - 240, h.y - 240), label).toBeLessThanOrEqual(DISPLAY_SIZE / 2);
    }
  });

  it.each(ALL_IDS)('%s: no duplicate hotspot titles; title, text and intro are filled in', id => {
    const s = SCREENS[id];
    expect(s.title.trim(), id).not.toBe('');
    expect(s.intro.trim(), id).not.toBe('');
    const titles = s.hotspots.map(h => h.title);
    expect(new Set(titles).size, `${id}: ${titles.join(', ')}`).toBe(titles.length);
    for (const h of s.hotspots) {
      expect(h.title.trim(), id).not.toBe('');
      expect(h.text.trim(), `${id} / ${h.title}`).not.toBe('');
    }
  });

  it.each(ALL_IDS)('%s: every number badge centre lies inside the round display', id => {
    for (const h of SCREENS[id].hotspots) {
      const [bx, by] = badgePosition(h);
      expect(Math.hypot(bx - 240, by - 240), `${id} / ${h.title} badge at ${bx},${by}`).toBeLessThanOrEqual(DISPLAY_SIZE / 2);
    }
  });

  it("'other' has no hotspots", () => {
    expect(SCREENS.other.hotspots).toEqual([]);
  });
});

describe('screenForAnchor', () => {
  it('maps every screen anchor back to its screen', () => {
    for (const id of ALL_IDS) if (SCREENS[id].anchor) expect(screenForAnchor(SCREENS[id].anchor)).toBe(id);
  });

  it('returns null for unknown or empty anchors', () => {
    expect(screenForAnchor('')).toBeNull();
    expect(screenForAnchor('simulator')).toBeNull();
    expect(screenForAnchor('written-guide')).toBeNull();
  });
});
