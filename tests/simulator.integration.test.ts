// Integration test: boots the vendored touchscreen simulator (public/simulator/, the real GaggiMate
// display + controller firmware compiled to WASM) in Node and drives it with the same navigation planner
// the docs page uses (logic.ts nextGesture). Run on its own with `npm run test:simulator`; the
// simulator-update workflow runs it after every rebuild.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootAsFirstRun } from '../src/components/touchscreen/firstRun';
import { detectScreen, nextGesture } from '../src/components/touchscreen/logic';
import { NAV_TARGETS, type ScreenId } from '../src/components/touchscreen/screens';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIM = path.join(ROOT, 'public/simulator');

// Simulated time, not wall-clock time: generous, so that only a real navigation bug trips them.
const BOOT_LIMIT_MS = 20_000;
const MAX_GESTURES = 12;
const TIMEOUT = 300_000; // wall-clock per test (slow CI runners)

interface Sim {
  start(): Promise<void>;
  run(ms: number): void;
  touch(x: number, y: number, down: boolean): void;
  displayScreen(): string;
  displayState(): { connected: boolean | number; scaleSource: number };
  scale: { params: { connected: boolean } };
}

let sim: Sim;

const run = (ms: number) => {
  for (let t = 0; t < ms; t += 10) sim.run(10);
};
const tap = (x: number, y: number) => {
  sim.touch(x, y, true);
  run(60);
  sim.touch(x, y, false);
  run(1300);
};
const swipeUp = () => {
  // (240,455) -> (240,250) in 11 steps of 20 ms (~200 ms).
  for (let k = 0; k <= 10; k++) {
    sim.touch(240, 455 - k * 20.5, true);
    run(20);
  }
  sim.touch(240, 250, false);
  run(1300);
};
const connected = () => Boolean(sim.displayState().connected);
const current = (): ScreenId => detectScreen(sim.displayScreen(), connected());

/** Follows nextGesture until the target is shown; returns the gestures used (throws if it gives up). */
function navigate(target: ScreenId): string[] {
  const trail: string[] = [];
  for (let i = 0; i < MAX_GESTURES; i++) {
    const from = current();
    const g = nextGesture(from, target, connected());
    trail.push(`${from}:${g.kind === 'tap' ? `tap(${g.x},${g.y})` : g.kind}`);
    if (g.kind === 'none') return trail;
    if (g.kind === 'wait') run(500);
    else if (g.kind === 'tap') tap(g.x, g.y);
    else swipeUp();
  }
  throw new Error(`could not reach ${target}: ${trail.join(' -> ')} -> ${current()}`);
}

describe('vendored simulator manifest', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(SIM, 'manifest.json'), 'utf8'));

  it('names a full release tag (vX.Y.Z)', () => {
    expect(manifest.firmwareTag).toMatch(/^v\d+\.\d+\.\d+$/);
  });

  it('lists the runtime files the page and this test load', () => {
    for (const f of ['src/host/Simulation.js', 'wasm/display.mjs', 'wasm/display.wasm', 'wasm/controller.mjs', 'wasm/controller.wasm', 'wasm/seed-profiles.json']) {
      expect(manifest.files, f).toHaveProperty([f]);
    }
  });

  it('sha256 of every listed file matches', () => {
    const entries = Object.entries(manifest.files as Record<string, string>);
    expect(entries.length).toBeGreaterThan(0);
    for (const [file, sha] of entries) {
      const actual = createHash('sha256').update(fs.readFileSync(path.join(SIM, file))).digest('hex');
      expect(actual, file).toBe(sha);
    }
  });
});

describe('simulator navigation', () => {
  let bootScreens: string[] = [];
  /** detectScreen() results sampled every 100 ms before the display connected. */
  let detectedBeforeConnect: ScreenId[] = [];
  /** Firmware screen ids sampled before the display connected. */
  let idsBeforeConnect: string[] = [];

  beforeAll(async () => {
    const { Simulation } = await import(/* @vite-ignore */ pathToFileURL(path.join(SIM, 'src/host/Simulation.js')).href);
    const seedProfiles = JSON.parse(fs.readFileSync(path.join(SIM, 'wasm/seed-profiles.json'), 'utf8'));
    sim = new Simulation({ seed: 1, seedProfiles }) as Sim;
    await sim.start();
    const seen = new Set<string>();
    const detected = new Set<ScreenId>();
    const ids = new Set<string>();
    for (let t = 0; t < BOOT_LIMIT_MS && !(connected() && sim.displayScreen() !== ''); t += 100) {
      if (!connected()) {
        detected.add(current());
        ids.add(sim.displayScreen());
      }
      run(100);
      seen.add(sim.displayScreen());
    }
    detectedBeforeConnect = [...detected];
    idsBeforeConnect = [...ids];
    run(1000); // let a possible welcome screen appear
    seen.add(sim.displayScreen());
    bootScreens = [...seen];
  }, TIMEOUT);

  it('boots, connects and lands on Standby (setup done, no welcome screen)', () => {
    expect(connected()).toBeTruthy();
    expect(sim.displayScreen()).toBe('standby');
    expect(bootScreens).not.toContain('welcome');
  });

  it("detectScreen reports 'starting' before the display connects and 'standby' after", () => {
    // The firmware already reports 'standby' while the display still says "Starting…"; this checks the
    // sampling actually covered that phase, not only the first empty frames.
    expect(idsBeforeConnect).toContain('standby');
    expect(detectedBeforeConnect).toEqual(['starting']);
    expect(connected()).toBe(true);
    expect(current()).toBe('standby');
  });

  it('every "Take me to" target is reached from every other target', () => {
    // Start from each target in turn and visit every other target from there.
    const failures: string[] = [];
    let visits = 0;
    for (const start of NAV_TARGETS) {
      navigate(start);
      for (const target of NAV_TARGETS) {
        if (target === start) continue;
        try {
          navigate(start);
          const trail = navigate(target);
          visits++;
          if (sim.displayScreen() !== target) failures.push(`${start} -> ${target}: displayScreen()=${sim.displayScreen()} (${trail.join(' -> ')})`);
        } catch (e) {
          failures.push(`${start} -> ${target}: ${(e as Error).message}`);
        }
      }
    }
    expect(failures).toEqual([]);
    expect(visits).toBe(NAV_TARGETS.length * (NAV_TARGETS.length - 1));
  }, TIMEOUT);

  it('tapping play on Brew starts a shot (status), and the planner gets out of it again', () => {
    navigate('brew');
    expect(sim.displayScreen()).toBe('brew');
    tap(240, 370);
    run(1500);
    expect(sim.displayScreen()).toBe('status');
    navigate('menu');
    expect(sim.displayScreen()).toBe('menu');
  }, TIMEOUT);

  it('notices when the scale is disconnected and connected, and still reaches the profile selection', () => {
    navigate('brew');
    sim.scale.params.connected = false;
    run(3000);
    expect(sim.displayState().scaleSource).toBe(0);
    navigate('profile');
    sim.scale.params.connected = true;
    run(1000);
    expect(sim.displayState().scaleSource).not.toBe(0);
  }, TIMEOUT);

  it('boots into the welcome screen as a first run, and continues to the other screens', async () => {
    const { Simulation } = await import(/* @vite-ignore */ pathToFileURL(path.join(SIM, 'src/host/Simulation.js')).href);
    sim = new Simulation({ seed: 1 }) as Sim;
    bootAsFirstRun(sim);
    await sim.start();
    run(10_000);
    expect(current()).toBe('welcome');
    navigate('brew');
  }, TIMEOUT);
});
