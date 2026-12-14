// Unit tests for the pure touchscreen logic (src/components/touchscreen/logic.ts) and the integrity of
// the screen data (screens.ts).
import { describe, expect, it } from 'vitest';
import { DISPLAY_SIZE, badgePosition, detectScreen, hotspotAt, nextGesture, screenForAnchor, toPanel, visibleHotspots } from '../src/components/touchscreen/logic';
import { NAV_TARGETS, SCREENS, type Hotspot, type ScreenId } from '../src/components/touchscreen/screens';
import { outline } from '../src/components/touchscreen/shapes';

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
  const box = (x: number, y: number, w: number, h: number): Hotspot => ({ shape: { x, y, w, h }, title: '', text: '' });

  it('returns null for an empty list', () => {
    expect(hotspotAt([], 240, 240)).toBeNull();
  });

  it('finds a point inside a box, including its corners', () => {
    const spots = [box(100, 100, 40, 20), box(300, 300, 60, 60)];
    expect(hotspotAt(spots, 120, 110)).toBe(0);
    expect(hotspotAt(spots, 100, 100)).toBe(0);
    expect(hotspotAt(spots, 140, 120)).toBe(0);
    expect(hotspotAt(spots, 330, 330)).toBe(1);
  });

  it('returns null for a point outside every box', () => {
    const spots = [box(100, 100, 40, 20)];
    expect(hotspotAt(spots, 141, 110)).toBeNull();
    expect(hotspotAt(spots, 120, 121)).toBeNull();
    expect(hotspotAt(spots, -50, 900)).toBeNull();
  });

  it('picks the smallest hotspot when several overlap, regardless of order', () => {
    const big = box(100, 100, 200, 200);
    const small = box(150, 150, 20, 20);
    expect(hotspotAt([big, small], 160, 160)).toBe(1);
    expect(hotspotAt([small, big], 160, 160)).toBe(0);
    expect(hotspotAt([small, big], 120, 120)).toBe(1);
  });

  it('finds the gauges along the edge of the display only', () => {
    const { hotspots } = SCREENS.brew;
    const at = (x: number, y: number) => hotspots[hotspotAt(hotspots, x, y) ?? -1]?.title;
    expect(at(22, 240)).toBe('Temperature gauge');
    expect(at(155, 440)).toBe('Temperature gauge'); // icon at the lower end
    expect(at(458, 240)).toBe('Pressure gauge (Pro)');
    expect(at(325, 440)).toBe('Pressure gauge (Pro)');
    expect(at(240, 22)).toBe('Live readings');
    expect(at(240, 475)).toBeUndefined();
  });

  it('on the real menu, the centre selects the small Info icon', () => {
    const menu = SCREENS.menu.hotspots;
    const i = hotspotAt(menu, 240, 240);
    expect(i).not.toBeNull();
    expect(menu[i!].title).toBe('Info');
  });
});

describe('visibleHotspots', () => {
  const find = (scale: boolean, title: string) => visibleHotspots('brew', scale).find(h => h.title === title);

  it('hides the scale and moves the profile row when no scale is connected', () => {
    expect(find(true, 'Scale')).toBeDefined();
    expect(find(false, 'Scale')).toBeUndefined();
    expect(find(true, 'Profile selection')?.shape).toMatchObject({ y: 245 });
    expect(find(false, 'Profile selection')?.shape).toMatchObject({ y: 215 });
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
});

describe('badgePosition', () => {
  it('puts the badge outside the top right corner of a box', () => {
    expect(badgePosition({ shape: { x: 100, y: 200, w: 50, h: 30 } })).toEqual([154, 196]);
  });

  it('puts the badge halfway along an arc', () => {
    const [x, y] = badgePosition({ shape: { from: 90, to: 270 } });
    expect(x).toBeCloseTo(20.5);
    expect(y).toBeCloseTo(240);
  });

  it('uses an explicit badge position', () => {
    expect(badgePosition({ shape: { x: 100, y: 200, w: 50, h: 30 }, badge: [60, 70] })).toEqual([60, 70]);
  });

  it('keeps the whole badge on the canvas', () => {
    expect(badgePosition({ shape: { x: 440, y: 5, w: 40, h: 30 } })).toEqual([466, 14]);
    expect(badgePosition({ shape: { x: 0, y: 0, w: 10, h: 10 }, badge: [-5, 900] })).toEqual([14, 466]);
  });
});

describe('outline', () => {
  it('draws a closed path for boxes and arcs', () => {
    expect(outline({ x: 10, y: 20, w: 100, h: 50 })).toBe(
      'M22 20h76a12 12 0 0 1 12 12v26a12 12 0 0 1 -12 12h-76a12 12 0 0 1 -12 -12v-26a12 12 0 0 1 12 -12z',
    );
    expect(outline({ from: 109, to: 241 })).toMatch(/^M[^NaN]+z$/);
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
    expect(nextGesture('brew', 'profile', true)).toEqual({ kind: 'tap', x: 80, y: 259 });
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

  const layouts = ALL_IDS.flatMap(id => [[id, true], [id, false]] as [ScreenId, boolean][]);
  it.each(layouts)('%s (scale: %s): every box is on the canvas and does not overlap another one', (id, scale) => {
    const boxes = visibleHotspots(id, scale).flatMap(({ shape, title }) => ('w' in shape ? [{ ...shape, title }] : []));
    boxes.forEach((a, i) => {
      expect(Math.min(a.x, a.y, a.w, a.h), a.title).toBeGreaterThan(0);
      expect(Math.max(a.x + a.w, a.y + a.h), a.title).toBeLessThanOrEqual(DISPLAY_SIZE);
      for (const b of boxes.slice(i + 1)) {
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `${a.title} / ${b.title}`).toBe(false);
      }
    });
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
