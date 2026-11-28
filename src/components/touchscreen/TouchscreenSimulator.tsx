// POC: interactive GaggiMate touchscreen for the docs.
//
// Runs the real GaggiMate display + controller firmware (compiled to WebAssembly by Pavel Feldman's
// websim, https://github.com/pavelfeldman/gaggimate/tree/main/websim) and explains whatever screen
// is currently shown. Hover (or tap) a part of the screen to see what it does.
//
// The simulator runtime is a pinned build vendored into public/simulator/ by scripts/build-simulator.sh
// (see simulator/README.md).
import { useCallback, useEffect, useRef, useState } from 'react';
import poster from '../../assets/images/ScreenUiDescriptions/01_standbyscreen.png';
import { NAV_TARGETS, SCREENS, type Hotspot, type ScreenId } from './screens';

const SIM_BASE = '/simulator/';
const SIZE = 480;

type Sim = any; // the vendored simulator is plain JS loaded at runtime from /simulator/, so untyped here

interface TouchAction {
  at: number; // simulated ms
  x: number;
  y: number;
  pressed: boolean;
}

function luminance(fb: Uint16Array, x: number, y: number): number {
  const v = fb[y * SIZE + x];
  return 0.3 * ((v >> 11) & 31) * 8.2 + 0.59 * ((v >> 5) & 63) * 4.05 + 0.11 * (v & 31) * 8.2;
}

/**
 * Works out which screen the firmware is showing. The vendored build names the active screen
 * (displayScreen()); otherwise, and for screens without an explanation, fall back to the mode, with
 * Menu / Brew / Profile selection (all mode 1) told apart by a few pixels.
 */
function detectScreen(sim: Sim): ScreenId {
  const s = sim.displayState();
  if (!s.connected) return 'starting';
  const id: string = typeof sim.displayScreen === 'function' ? sim.displayScreen() : '';
  if (id in SCREENS) return id as ScreenId;
  switch (s.mode) {
    case 0: return 'standby';
    case 2: return 'steam';
    case 3: return 'water';
    case 4: return 'grind';
  }
  if (s.processActive) return 'status';
  const fb: Uint16Array = sim.framebuffer();
  const bright = (x: number, y: number) => luminance(fb, x, y) > 200;
  if (bright(150, 240) && bright(330, 240)) return 'profile'; // white profile card
  if (bright(140, 180) && !bright(150, 240)) return 'menu'; // saucer of the brew cup icon
  return 'brew';
}

function hotspotAt(hotspots: Hotspot[], x: number, y: number): number | null {
  let best: number | null = null;
  let bestR = Infinity;
  hotspots.forEach((h, i) => {
    if (Math.hypot(h.x - x, h.y - y) <= h.r && h.r < bestR) {
      best = i;
      bestR = h.r;
    }
  });
  return best;
}

export default function TouchscreenSimulator() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Sim>(null);
  const queueRef = useRef<TouchAction[]>([]);
  const goalRef = useRef<{ target: ScreenId; tries: number; readyAt: number } | null>(null);
  const pressedRef = useRef(false);
  const visibleRef = useRef(true);

  const [status, setStatus] = useState<'idle' | 'loading' | 'running' | 'error'>('idle');
  const [error, setError] = useState('');
  const [screen, setScreen] = useState<ScreenId>('starting');
  const [hovered, setHovered] = useState<number | null>(null);
  const [showMarkers, setShowMarkers] = useState(true);
  const [navigating, setNavigating] = useState<ScreenId | null>(null);

  const info = SCREENS[screen];

  // ---- scripted gestures (used by the "Take me to" buttons) ----
  const tap = (x: number, y: number) => {
    const t = simRef.current.nowMs;
    queueRef.current.push({ at: t, x, y, pressed: true }, { at: t + 80, x, y, pressed: false });
  };
  const swipeUp = () => {
    const t = simRef.current.nowMs;
    for (let k = 0; k <= 10; k++) queueRef.current.push({ at: t + k * 20, x: 240, y: 455 - k * 20, pressed: true });
    queueRef.current.push({ at: t + 240, x: 240, y: 255, pressed: false });
  };

  /** One gesture towards the goal screen; called again once the display has settled. */
  const navStep = (sim: Sim) => {
    const goal = goalRef.current;
    if (!goal || queueRef.current.length || sim.nowMs < goal.readyAt) return;
    const cur = detectScreen(sim);
    if (cur === goal.target || ++goal.tries > 8 || cur === 'starting') {
      goalRef.current = null;
      setNavigating(null);
      return;
    }
    const icons: Partial<Record<ScreenId, [number, number]>> = {
      brew: [140, 150], profile: [140, 150], steam: [335, 140], grind: [145, 335], water: [335, 335], standby: [240, 450],
    };
    if (cur === 'standby') tap(240, 240);
    else if (cur === 'brew' && goal.target === 'profile') tap(80, 272);
    else if (cur === 'menu') tap(...(icons[goal.target] ?? [240, 240]));
    else swipeUp();
    goal.readyAt = sim.nowMs + 1300;
  };

  const goTo = (target: ScreenId) => {
    if (!simRef.current) return;
    goalRef.current = { target, tries: 0, readyAt: 0 };
    setNavigating(target);
  };

  // ---- boot + main loop ----
  const start = useCallback(async () => {
    setStatus('loading');
    try {
      const { Simulation } = await import(/* @vite-ignore */ `${SIM_BASE}src/host/Simulation.js`);
      const seedProfiles = await (await fetch(`${SIM_BASE}wasm/seed-profiles.json`)).json();
      const sim = new Simulation({ seed: 1 + Math.floor(Math.random() * 1e6), seedProfiles });
      await sim.start();
      simRef.current = sim;
      setStatus('running');
    } catch (e) {
      console.error(e);
      setError(String(e));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (status !== 'running') return;
    const sim = simRef.current;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(SIZE, SIZE);
    let lastFrame = -1;
    let last = performance.now();
    let lastDetect = 0;
    let raf = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const real = Math.min(250, now - last);
      last = now;
      if (!visibleRef.current || document.hidden) return; // pause off-screen to save CPU

      // Advance the simulation in real time, delivering scripted touches when they are due.
      let todo = Math.floor(real);
      const budgetEnd = now + 30;
      while (todo > 0 && performance.now() < budgetEnd) {
        const q = queueRef.current;
        while (q.length && q[0].at <= sim.nowMs) {
          const a = q.shift()!;
          sim.touch(a.x, a.y, a.pressed);
        }
        const chunk = Math.min(10, todo);
        sim.run(chunk);
        todo -= chunk;
      }

      const frame = sim.frames();
      if (frame !== lastFrame) {
        lastFrame = frame;
        const fb: Uint16Array = sim.framebuffer();
        const px = image.data;
        for (let i = 0, j = 0; i < fb.length; i++, j += 4) {
          const v = fb[i];
          px[j] = ((v >> 11) & 31) * 8.226;
          px[j + 1] = ((v >> 5) & 63) * 4.048;
          px[j + 2] = (v & 31) * 8.226;
          px[j + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
      }

      if (now - lastDetect > 250) {
        lastDetect = now;
        const s = detectScreen(sim);
        setScreen(prev => {
          if (prev !== s) setHovered(null);
          return s;
        });
        navStep(sim);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [status]);

  // Pause when scrolled out of view.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => (visibleRef.current = e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // ---- pointer input: real touches for the firmware + hover explanations ----
  const toPanel = (e: React.PointerEvent): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE];
  };
  const onDown = (e: React.PointerEvent) => {
    const sim = simRef.current;
    if (!sim) return;
    goalRef.current = null; // a real finger cancels scripted navigation
    setNavigating(null);
    canvasRef.current!.setPointerCapture(e.pointerId);
    pressedRef.current = true;
    const [x, y] = toPanel(e);
    setHovered(hotspotAt(info.hotspots, x, y));
    sim.touch(x, y, true);
  };
  const onMove = (e: React.PointerEvent) => {
    const [x, y] = toPanel(e);
    if (pressedRef.current) simRef.current?.touch(x, y, true);
    else if (e.pointerType === 'mouse') setHovered(hotspotAt(info.hotspots, x, y));
  };
  const onUp = (e: React.PointerEvent) => {
    if (!pressedRef.current) return;
    pressedRef.current = false;
    simRef.current?.touch(...toPanel(e), false);
  };

  const active = hovered !== null ? info.hotspots[hovered] : null;

  return (
    <div ref={rootRef} className="not-prose my-8 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm md:p-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        {/* Display */}
        <div className="mx-auto w-full max-w-[340px] shrink-0 md:sticky md:top-24">
          <div className="relative aspect-square w-full rounded-full bg-black shadow-[0_0_0_10px_#2b2a28,0_0_0_11px_#555]">
            {status === 'running' ? (
              <>
                <canvas
                  ref={canvasRef}
                  width={SIZE}
                  height={SIZE}
                  className="block h-full w-full cursor-pointer touch-none rounded-full"
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  onPointerLeave={() => !pressedRef.current && setHovered(null)}
                  aria-label={`Simulated GaggiMate display, showing the ${info.title}`}
                />
                <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                  {active && (
                    <circle cx={active.x} cy={active.y} r={active.r} fill="rgba(245,158,11,0.18)" stroke="#f59e0b" strokeWidth={4} />
                  )}
                  {showMarkers &&
                    info.hotspots.map((h, i) => (
                      <g key={i} opacity={hovered === null || hovered === i ? 1 : 0.35}>
                        <circle cx={h.x + h.r * 0.6} cy={h.y - h.r * 0.6} r={13} fill="#f59e0b" />
                        <text x={h.x + h.r * 0.6} y={h.y - h.r * 0.6 + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill="#1c1917">
                          {i + 1}
                        </text>
                      </g>
                    ))}
                </svg>
              </>
            ) : (
              <button
                type="button"
                onClick={start}
                disabled={status === 'loading'}
                className="group relative block h-full w-full overflow-hidden rounded-full"
              >
                <img src={poster.src} alt="" className="h-full w-full object-cover opacity-50 transition group-hover:opacity-35" />
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                  <span className="rounded-full bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-900 shadow">
                    {status === 'loading' ? 'Booting firmware…' : '▶ Try the touchscreen'}
                  </span>
                  <span className="text-xs text-gray-300">Runs the real firmware in your browser (~3 MB)</span>
                </span>
              </button>
            )}
          </div>
          {status === 'error' && <p className="mt-3 text-sm text-red-600">The simulator could not start: {error}</p>}
        </div>

        {/* Explanations */}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
            {status === 'running' ? 'You are looking at' : 'Interactive touchscreen'}
          </p>
          <h3 className="mt-1 text-xl font-bold text-gray-900">
            {status === 'running' ? info.title : 'Explore the GaggiMate display'}
          </h3>
          <p className="mt-2 text-sm text-gray-600">
            {status === 'running'
              ? info.intro
              : 'Start the simulator and use the screen just like on your machine: tap, hold and swipe. Hover over (or tap) any part of the screen and this panel explains what it does.'}
          </p>

          {status === 'running' && (
            <>
              <ol className="mt-4 space-y-1">
                {info.hotspots.map((h, i) => (
                  <li
                    key={i}
                    onMouseEnter={() => setHovered(i)}
                    onMouseLeave={() => setHovered(null)}
                    className={`flex cursor-default gap-3 rounded-lg px-2 py-1.5 text-sm transition ${hovered === i ? 'bg-amber-50 ring-1 ring-amber-300' : ''}`}
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-stone-900">
                      {i + 1}
                    </span>
                    <span>
                      <span className="font-semibold text-gray-900">{h.title}</span>
                      <span className="text-gray-600"> — {h.text}</span>
                    </span>
                  </li>
                ))}
              </ol>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 text-sm">
                <span className="text-gray-500">Take me to:</span>
                {NAV_TARGETS.map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => goTo(t)}
                    disabled={screen === t}
                    className={`rounded-full border px-3 py-1 transition ${
                      navigating === t
                        ? 'animate-pulse border-amber-500 bg-amber-100'
                        : screen === t
                          ? 'border-amber-500 bg-amber-500 font-semibold text-stone-900'
                          : 'border-gray-300 hover:border-amber-500'
                    }`}
                  >
                    {SCREENS[t].title.replace(' screen', '')}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-2 text-gray-600">
                  <input type="checkbox" checked={showMarkers} onChange={e => setShowMarkers(e.target.checked)} />
                  Show numbers on screen
                </label>
                <a href={`#${info.anchor}`} className="text-amber-700 underline">
                  Read more about this screen ↓
                </a>
              </div>
            </>
          )}
          <p className="mt-4 text-xs text-gray-400">
            Simulator by{' '}
            <a className="underline" href="https://github.com/pavelfeldman/gaggimate/tree/main/websim">
              Pavel Feldman
            </a>
            , running the GaggiMate firmware (CC BY-NC-SA 4.0). Simulated Pro board with a Bluetooth scale.
          </p>
        </div>
      </div>
    </div>
  );
}
