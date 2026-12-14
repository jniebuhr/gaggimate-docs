// Interactive GaggiMate touchscreen for the docs.
//
// Runs the GaggiMate display + controller firmware (compiled to WebAssembly by Pavel Feldman's
// websim, https://github.com/pavelfeldman/gaggimate/tree/main/websim) and explains whatever screen
// is currently shown. Hover (or tap) a part of the screen to see what it does.
//
// The simulator runtime is a pinned build vendored into public/simulator/ by scripts/build-simulator.sh
// (see simulator/README.md).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import poster from '../../assets/images/ScreenUiDescriptions/01_standbyscreen.png';
import { BADGE_RADIUS, DISPLAY_SIZE as SIZE, badgePosition, detectScreen, hotspotAt, nextGesture, screenForAnchor, toPanel, visibleHotspots } from './logic';
import { bootAsFirstRun } from './firstRun';
import { NAV_TARGETS, SCREENS, type ScreenId } from './screens';
import { outline } from './shapes';

const SIM_BASE = '/simulator/';
/** Scripted gestures towards a "Take me to" target before giving up. */
const NAV_MAX_GESTURES = 8;
/** Simulation speed while a "Take me to" button navigates (the display is frozen meanwhile). */
const NAV_SPEEDUP = 6;
/** Simulated time a "Take me to" may take, including waiting for the boot to finish. */
const NAV_TIMEOUT_MS = 25000;

/** The part of websim's Simulation (public/simulator/src/host/Simulation.js) this component uses. */
interface Simulation {
  /** Simulated time in ms. */
  readonly nowMs: number;
  start(): Promise<void>;
  run(ms: number): void;
  touch(x: number, y: number, pressed: boolean): void;
  /** 480x480 RGB565 frame; a view into the display module's memory. */
  framebuffer(): Uint16Array;
  /** Frame counter; changes when the display has drawn something. */
  frames(): number;
  /** `connected` is 1 once the display talks to the controller; `scaleSource` is 0 without a scale. */
  displayState(): { connected: number; scaleSource: number };
  /** The simulated Bluetooth scale. The display notices a change after a moment. */
  readonly scale: { params: { connected: boolean } };
  /** The active screen as a stable id (see simulator/README.md), '' while booting or for other screens. */
  displayScreen(): string;
  /** The display module; only the backlight level is read here. */
  readonly display: { _gm_display_brightness(): number };
}

interface SimulationModule {
  Simulation: new (options: { seed: number; seedProfiles: unknown; scale: { connected: boolean } }) => Simulation;
}

interface TouchAction {
  at: number; // simulated ms
  x: number;
  y: number;
  pressed: boolean;
}

/**
 * The written guide of each screen, rendered once by the docs page from guide/<screenId>.md and passed in as
 * Astro slots named after the screen ids (the same files feed the page's "Written guide" section).
 */
export type Guides = Partial<Record<Exclude<ScreenId, 'other'>, ReactNode>>;

type Tab = 'parts' | 'guide';
const TABS: { id: Tab; label: string }[] = [
  { id: 'parts', label: 'Parts' },
  { id: 'guide', label: 'Full guide' },
];

/** Prose styling for the guide text (the component is not-prose, so the site's prose classes do not reach it). */
const GUIDE_PROSE =
  'text-sm leading-relaxed text-gray-700 [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul_ul]:my-1 [&_li]:my-1 [&_strong]:font-semibold [&_strong]:text-gray-900 [&_a]:font-semibold [&_a]:text-amber-700 [&_a]:underline';

type Status = 'idle' | 'loading' | 'running' | 'error' | 'unsupported';

/** Which explanation to show for what the simulated display shows now. */
function currentScreen(sim: Simulation): ScreenId {
  return detectScreen(sim.displayScreen(), !!sim.displayState().connected);
}

export default function TouchscreenSimulator(guides: Guides) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Simulation | null>(null);
  const bootRef = useRef(0); // bumped on every (re)start and on unmount; stale boots are dropped
  const queueRef = useRef<TouchAction[]>([]);
  const goalRef = useRef<{ target: ScreenId; tries: number; readyAt: number; deadline: number } | null>(null);
  const pressedRef = useRef(false);
  const visibleRef = useRef(true);
  const scaleRef = useRef(true);

  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [firmware, setFirmware] = useState('');
  const [screen, setScreen] = useState<ScreenId>('starting');
  const [scaleOn, setScaleOn] = useState(true); // what the button last asked for
  const [scaleShown, setScaleShown] = useState(true); // what the display shows
  const [hovered, setHovered] = useState<number | null>(null);
  const [showMarkers, setShowMarkers] = useState(true);
  const [explainOnly, setExplainOnly] = useState(false);
  const [navigating, setNavigating] = useState<ScreenId | null>(null);
  const [navFailed, setNavFailed] = useState<ScreenId | null>(null);
  const [tab, setTab] = useState<Tab>('parts');
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ parts: null, guide: null });
  const guideRef = useRef<HTMLDivElement>(null);

  const info = SCREENS[screen];
  const hotspots = visibleHotspots(screen, scaleShown);
  const guide = screen === 'other' ? undefined : guides[screen];
  // The chosen tab stays when the screen changes; a screen without a guide shows Parts.
  const shownTab: Tab = guide ? tab : 'parts';

  useEffect(() => {
    if (typeof WebAssembly !== 'object') setStatus('unsupported');
    // Firmware version for the credit line; the page works without it.
    fetch(`${SIM_BASE}manifest.json`)
      .then(r => (r.ok ? r.json() : null))
      .then(m => typeof m?.firmwareTag === 'string' && setFirmware(m.firmwareTag))
      .catch(() => {});
    return () => {
      bootRef.current++;
      simRef.current = null;
    };
  }, []);

  const toggleScale = () => {
    const on = !scaleRef.current;
    scaleRef.current = on;
    setScaleOn(on);
    if (simRef.current) simRef.current.scale.params.connected = on;
  };

  // ---- scripted gestures (used by the "Take me to" buttons) ----
  const tap = (sim: Simulation, x: number, y: number) => {
    const t = sim.nowMs;
    queueRef.current.push({ at: t, x, y, pressed: true }, { at: t + 80, x, y, pressed: false });
  };
  const swipeUp = (sim: Simulation) => {
    const t = sim.nowMs;
    for (let k = 0; k <= 10; k++) queueRef.current.push({ at: t + k * 20, x: 240, y: 455 - k * 20, pressed: true });
    queueRef.current.push({ at: t + 240, x: 240, y: 255, pressed: false });
  };

  const stopNavigating = (failed: ScreenId | null) => {
    goalRef.current = null;
    setNavigating(null);
    setNavFailed(failed);
  };

  /** One gesture towards the goal screen; called again once the display has settled. */
  const navStep = (sim: Simulation) => {
    const goal = goalRef.current;
    if (!goal || queueRef.current.length || sim.nowMs < goal.readyAt) return;
    const connected = !!sim.displayState().connected;
    const gesture = nextGesture(currentScreen(sim), goal.target, connected);
    // The welcome screen appears before the display is connected, when it still ignores taps.
    if (gesture.kind === 'none' && (connected || goal.target !== 'welcome')) return stopNavigating(null);
    if (sim.nowMs > goal.deadline || goal.tries >= NAV_MAX_GESTURES) return stopNavigating(goal.target);
    if (gesture.kind === 'wait' || gesture.kind === 'none') {
      goal.readyAt = sim.nowMs + 500;
      return;
    }
    goal.tries++;
    if (gesture.kind === 'tap') tap(sim, gesture.x, gesture.y);
    else swipeUp(sim);
    goal.readyAt = sim.nowMs + 1300;
  };

  const goTo = (target: ScreenId) => {
    const sim = simRef.current;
    if (!sim) return;
    if (target === 'welcome') {
      start('welcome');
      return;
    }
    bootRef.current++; // drop a restart that is still loading
    goalRef.current = { target, tries: 0, readyAt: 0, deadline: sim.nowMs + NAV_TIMEOUT_MS };
    setNavigating(target);
    setNavFailed(null);
  };

  // ---- boot (also used by Reset) + main loop ----
  // A running simulator stays on screen until the new one is ready. With 'welcome', the new one boots
  // like a newly flashed display and is shown once it is on the welcome screen.
  const start = useCallback(async (target?: 'welcome') => {
    const boot = ++bootRef.current;
    goalRef.current = null;
    setNavigating(target ?? null);
    setNavFailed(null);
    if (!simRef.current) setStatus('loading');
    try {
      const { Simulation } = (await import(/* @vite-ignore */ `${SIM_BASE}src/host/Simulation.js`)) as SimulationModule;
      const res = await fetch(`${SIM_BASE}wasm/seed-profiles.json`);
      if (!res.ok) throw new Error(`seed profiles: HTTP ${res.status}`);
      const sim = new Simulation({ seed: 1 + Math.floor(Math.random() * 1e6), seedProfiles: await res.json(), scale: { connected: scaleRef.current } });
      if (target === 'welcome') bootAsFirstRun(sim);
      await sim.start();
      if (boot !== bootRef.current) return; // reset again or unmounted meanwhile
      sim.scale.params.connected = scaleRef.current; // may have changed while loading
      simRef.current = sim;
      queueRef.current = [];
      pressedRef.current = false;
      if (target) goalRef.current = { target, tries: 0, readyAt: 0, deadline: NAV_TIMEOUT_MS };
      else {
        goalRef.current = null;
        setNavigating(null);
        setScreen('starting');
      }
      setHovered(null);
      setStatus('running');
    } catch (e) {
      if (boot !== bootRef.current) return;
      console.error(e);
      simRef.current = null;
      setNavigating(null);
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (status !== 'running') return;
    let shown: Simulation | null = null;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(SIZE, SIZE);
    let lastFrame = -1;
    let lastBrightness = -1;
    let last = performance.now();
    let lastDetect = 0;
    let raf = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const real = Math.min(250, now - last);
      last = now;
      const sim = simRef.current;
      if (!sim || !visibleRef.current || document.hidden) return; // pause off-screen to save CPU
      if (sim !== shown) {
        shown = sim; // restarted
        lastFrame = -1;
      }

      // Advance the simulation in real time, delivering scripted touches when they are due.
      // While a "Take me to" button is working, the display is frozen and the simulation runs faster,
      // so the screens passed on the way (e.g. the main menu) are not shown.
      const navigatingNow = goalRef.current !== null;
      let todo = Math.floor(real) * (navigatingNow ? NAV_SPEEDUP : 1);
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

      if (navigatingNow) {
        navStep(sim);
        if (goalRef.current) return; // still on the way: keep the display and explanations as they are
        setScreen(currentScreen(sim));
      }

      const frame = sim.frames();
      if (frame !== lastFrame) {
        lastFrame = frame;
        const fb = sim.framebuffer();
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

      // Backlight (dims in standby), shown the way websim's own page does.
      const brightness = sim.display._gm_display_brightness();
      if (brightness !== lastBrightness) {
        lastBrightness = brightness;
        canvas.style.filter = `brightness(${0.35 + 0.65 * Math.min(1, brightness / 16)})`;
      }

      if (now - lastDetect > 250) {
        lastDetect = now;
        setScreen(currentScreen(sim));
        setScaleShown(sim.displayState().scaleSource !== 0);
        navStep(sim);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [status]);

  // A new screen has other hotspots.
  useLayoutEffect(() => setHovered(null), [screen, scaleShown]);

  // Links in the guide text: a link to another screen's section drives the simulator there, the others
  // (e.g. the warnings page) open in a new tab.
  useEffect(() => {
    guideRef.current?.querySelectorAll('a').forEach(a => {
      if (!a.getAttribute('href')?.startsWith('#')) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
    });
  }, [screen, shownTab, status]);
  const onGuideClick = (e: React.MouseEvent) => {
    const a = (e.target as Element).closest('a');
    const href = a?.getAttribute('href') ?? '';
    const target = href.startsWith('#') ? screenForAnchor(href.slice(1)) : null;
    if (!target || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (target !== screen) goTo(target);
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    const enabled = TABS.filter(t => t.id === 'parts' || guide);
    const at = enabled.findIndex(t => t.id === shownTab);
    const next =
      e.key === 'ArrowRight' ? (at + 1) % enabled.length
      : e.key === 'ArrowLeft' ? (at + enabled.length - 1) % enabled.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? enabled.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(enabled[next].id);
    tabRefs.current[enabled[next].id]?.focus();
  };

  // iOS Safari only sends touches to areas with a touch listener. React puts its listeners on Astro's
  // island element, which is display: contents and so has no area. This one covers the display.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (status !== 'running' || !canvas) return;
    const noop = () => {};
    canvas.addEventListener('touchstart', noop, { passive: true });
    return () => canvas.removeEventListener('touchstart', noop);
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
  const toDisplay = (e: React.PointerEvent) => toPanel(e.clientX, e.clientY, canvasRef.current!.getBoundingClientRect());
  const onDown = (e: React.PointerEvent) => {
    const sim = simRef.current;
    if (!sim) return;
    const [x, y] = toDisplay(e);
    setHovered(hotspotAt(hotspots, x, y));
    if (explainOnly) return; // explain only: the firmware never sees the tap
    goalRef.current = null; // a real finger cancels scripted navigation
    setNavigating(null);
    setNavFailed(null);
    canvasRef.current!.setPointerCapture(e.pointerId);
    pressedRef.current = true;
    sim.touch(x, y, true);
  };
  const onMove = (e: React.PointerEvent) => {
    const [x, y] = toDisplay(e);
    if (pressedRef.current) simRef.current?.touch(x, y, true);
    else if (e.pointerType === 'mouse') setHovered(hotspotAt(hotspots, x, y));
  };
  const onUp = (e: React.PointerEvent) => {
    if (!pressedRef.current) return;
    pressedRef.current = false;
    simRef.current?.touch(...toDisplay(e), false);
  };

  const active = hovered !== null ? hotspots[hovered] : null;
  const running = status === 'running';
  const failed = status === 'error' || status === 'unsupported';

  return (
    <div ref={rootRef} className="not-prose my-8 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm md:p-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        {/* Display */}
        <div className="mx-auto w-full max-w-[340px] shrink-0 md:sticky md:top-24">
          <div className="relative aspect-square w-full rounded-full bg-black shadow-[0_0_0_10px_#2b2a28,0_0_0_11px_#555]">
            {running ? (
              <>
                <canvas
                  ref={canvasRef}
                  width={SIZE}
                  height={SIZE}
                  className={`block h-full w-full cursor-pointer rounded-full ${explainOnly ? '' : 'touch-none'}`}
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  onPointerLeave={e => e.pointerType === 'mouse' && !pressedRef.current && setHovered(null)}
                  aria-label={`Simulated GaggiMate display, showing the ${info.title}`}
                />
                <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                  {active && (
                    <path d={outline(active.shape)} fill="rgba(245,158,11,0.18)" stroke="#f59e0b" strokeWidth={3} />
                  )}
                  {showMarkers &&
                    hotspots.map((h, i) => {
                      const [bx, by] = badgePosition(h);
                      return (
                        <g key={i} opacity={hovered === null || hovered === i ? 1 : 0.35}>
                          <circle cx={bx} cy={by} r={BADGE_RADIUS} fill="#f59e0b" />
                          <text x={bx} y={by + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill="#1c1917">
                            {i + 1}
                          </text>
                        </g>
                      );
                    })}
                </svg>
              </>
            ) : failed ? (
              <img
                src={poster.src}
                alt="The GaggiMate standby screen"
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <button
                type="button"
                onClick={() => start()}
                disabled={status === 'loading'}
                className="group relative block h-full w-full overflow-hidden rounded-full"
              >
                <img src={poster.src} alt="" className="h-full w-full object-cover opacity-50 transition group-hover:opacity-35" />
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                  <span className="rounded-full bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-900 shadow">
                    {status === 'loading' ? 'Booting firmware…' : '▶ Try the touchscreen'}
                  </span>
                  <span className="text-xs text-gray-300">Downloads about 3 MB</span>
                </span>
              </button>
            )}
          </div>
          {/* On narrow screens the list of parts is below the fold, so show the tapped part here. */}
          {running && hotspots.length > 0 && (
            <p data-tapped-part className="mt-5 min-h-[4rem] text-sm text-gray-600 md:hidden">
              {active ? (
                <>
                  <span className="font-semibold text-gray-900">{active.title}</span>: {active.text}
                </>
              ) : (
                'Tap a part of the display to see what it does.'
              )}
            </p>
          )}
          {status === 'unsupported' && (
            <p className="mt-3 text-sm text-gray-600">
              Your browser cannot run the simulator (it needs WebAssembly). The picture shows the Standby screen.
            </p>
          )}
          {status === 'error' && (
            <p className="mt-3 text-sm text-gray-600">
              The simulator could not start ({error}). The picture shows the Standby screen.{' '}
              <button type="button" onClick={() => start()} className="text-amber-700 underline">
                Try again
              </button>
            </p>
          )}
        </div>

        {/* Explanations */}
        <div className="min-w-0 flex-1">
          {running && (
            <div role="tablist" aria-label="Explanation" onKeyDown={onTabKey} className="mb-4 flex gap-1 border-b border-gray-200">
              {TABS.map(t => {
                const disabled = t.id === 'guide' && !guide;
                return (
                  <button
                    key={t.id}
                    ref={el => {
                      tabRefs.current[t.id] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`gm-tab-${t.id}`}
                    aria-selected={shownTab === t.id}
                    aria-controls={disabled ? undefined : `gm-panel-${t.id}`}
                    aria-disabled={disabled || undefined}
                    disabled={disabled}
                    tabIndex={shownTab === t.id ? 0 : -1}
                    onClick={() => setTab(t.id)}
                    className={`-mb-px rounded-t-lg border-b-2 px-4 py-2 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      shownTab === t.id
                        ? 'border-amber-500 text-gray-900'
                        : disabled
                          ? 'cursor-not-allowed border-transparent text-gray-300'
                          : 'border-transparent text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}
          <div
            role={running ? 'tabpanel' : undefined}
            id={running ? 'gm-panel-parts' : undefined}
            aria-labelledby={running ? 'gm-tab-parts' : undefined}
            hidden={running && shownTab !== 'parts'}
          >
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
            {running ? 'You are looking at' : 'Interactive touchscreen'}
          </p>
          <div aria-live="polite">
            <h3 className="mt-1 text-xl font-bold text-gray-900">{running ? info.title : 'Try the GaggiMate display'}</h3>
          </div>
          <p className="mt-2 text-sm text-gray-600">
            {running
              ? info.intro
              : 'Start the simulator, then tap, hold and swipe like on your machine. Hover over a part of the screen, or tap it, to see what it does.'}
          </p>

          {running && hotspots.length > 0 && (
            <ol className="mt-4 space-y-1">
              {hotspots.map((h, i) => (
                <li
                  key={i}
                  tabIndex={0}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(null)}
                  className={`flex cursor-default gap-3 rounded-lg px-2 py-1.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-amber-500 ${hovered === i ? 'bg-amber-50 ring-1 ring-amber-300' : ''}`}
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-stone-900">
                    {i + 1}
                  </span>
                  <span>
                    <span className="font-semibold text-gray-900">{h.title}</span>
                    <span className="text-gray-600">: {h.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          </div>

          {running && guide && (
            <div
              role="tabpanel"
              id="gm-panel-guide"
              aria-labelledby="gm-tab-guide"
              hidden={shownTab !== 'guide'}
            >
              <h3 className="text-xl font-bold text-gray-900">{info.title}</h3>
              <div
                ref={guideRef}
                tabIndex={0}
                role="region"
                aria-label={`Full guide: ${info.title}`}
                onClick={onGuideClick}
                className={`mt-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-amber-500 md:max-h-[26rem] md:overflow-y-auto md:pr-2 ${GUIDE_PROSE}`}
              >
                {guide}
              </div>
            </div>
          )}

          {running && (
            <>
              {navigating && (
                <p className="mt-3 text-sm text-gray-600" role="status">
                  Taking you to the {SCREENS[navigating].title}…
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 text-sm">
                <span className="text-gray-500">Take me to:</span>
                {(['welcome', ...NAV_TARGETS] as ScreenId[]).map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => goTo(t)}
                    disabled={screen === t}
                    aria-pressed={screen === t}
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
              {navFailed && (
                <p className="mt-2 text-sm text-gray-600" role="status">
                  Could not get to the {SCREENS[navFailed].title} automatically. Try it on the display yourself.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <label className="flex items-center gap-2 text-gray-600">
                  <input type="checkbox" checked={showMarkers} onChange={e => setShowMarkers(e.target.checked)} />
                  Show numbers on screen
                </label>
                <label className="flex items-center gap-2 text-gray-600">
                  <input type="checkbox" checked={explainOnly} onChange={e => setExplainOnly(e.target.checked)} />
                  Explain only (taps do not operate the display)
                </label>
                <button type="button" onClick={toggleScale} className="rounded-full border border-gray-300 px-3 py-1 hover:border-amber-500">
                  {scaleOn ? 'Disconnect scale' : 'Connect scale'}
                </button>
                <button type="button" onClick={() => start()} className="rounded-full border border-gray-300 px-3 py-1 hover:border-amber-500">
                  Reset
                </button>
                {info.anchor && (
                  <a href={`#${info.anchor}`} className="text-amber-700 underline">
                    Read more about this screen ↓
                  </a>
                )}
              </div>
            </>
          )}
          <p className="mt-4 text-xs text-gray-400">
            Simulator by{' '}
            <a className="underline" href="https://github.com/pavelfeldman/gaggimate/tree/main/websim">
              Pavel Feldman
            </a>
            , running the GaggiMate {firmware ? `${firmware} ` : ''}firmware (CC BY-NC-SA 4.0). Simulated Pro board.
          </p>
        </div>
      </div>
    </div>
  );
}
