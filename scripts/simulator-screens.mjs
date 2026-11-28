#!/usr/bin/env node
// Renders every display screen of the vendored touchscreen simulator (public/simulator/) to a PNG,
// by booting the firmware in Node and navigating with scripted touches. Used to measure the hotspot
// coordinates in src/components/touchscreen/screens.ts, and for the static screenshots on the docs page.
//
//   node scripts/simulator-screens.mjs [outDir] [--hotspots]
//   node scripts/simulator-screens.mjs --docs        (npm run screenshots)
//
// outDir defaults to .simulator-screens/ (one <screen id>.png per screen). With --hotspots, each hotspot
// from screens.ts is drawn on top (a ring plus a dot per hotspot; needs a Node that runs TypeScript
// directly, 22.18+ / 23.6+).
// With --docs, the screenshots for the docs page are written to src/assets/images/ScreenUiDescriptions/
// (00_initscreen.png … 10_welcomescreen.png), transparent outside the round display. Fixed seed and
// timings give the same pixels on every run, and a file whose pixels are unchanged is not rewritten
// (compressed bytes can differ per CPU and Node version), so an unchanged simulator leaves no git diff.
// Exits 1 if a screen cannot be reached.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIM = path.join(ROOT, 'public/simulator');
const SIZE = 480;

const args = process.argv.slice(2);
const withHotspots = args.includes('--hotspots');
const docs = args.includes('--docs');
if (docs && (withHotspots || args.some(a => !a.startsWith('--')))) {
  console.error('--docs writes to src/assets/images/ScreenUiDescriptions/ and takes no outDir or --hotspots');
  process.exit(2);
}
const outDir = docs
  ? path.join(ROOT, 'src/assets/images/ScreenUiDescriptions')
  : path.resolve(args.find(a => !a.startsWith('--')) ?? path.join(ROOT, '.simulator-screens'));

/** File names of the docs page screenshots (src/pages/docs/usage-touchscreen.mdx). */
const DOCS_FILES = {
  starting: '00_initscreen',
  standby: '01_standbyscreen',
  menu: '02_menuscreen',
  brew: '03_brewscreen',
  profile: '04_profilescreen',
  status: '05_statusscreen',
  steam: '06_steamscreen',
  water: '07_waterscreen',
  grind: '08_grindscreen',
  info: '09_infoscreen',
  welcome: '10_welcomescreen',
};

// ---- PNG (RGB or RGBA, no dependencies) -----------------------------------------------------------

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** PNG from 3 (RGB) or 4 (RGBA) bytes per pixel. */
function png(pixels, channels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8; // bit depth
  header[9] = channels === 4 ? 6 : 2; // colour type: RGBA or RGB
  const row = SIZE * channels;
  const raw = Buffer.alloc(SIZE * (row + 1));
  for (let y = 0; y < SIZE; y++) pixels.copy(raw, y * (row + 1) + 1, y * row, (y + 1) * row);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Pixels of an existing SIZE x SIZE, 8-bit PNG with `channels` bytes per pixel (no interlacing), or null
 * if the file is missing or has another format.
 */
function readPixels(file, channels) {
  let data;
  try {
    data = fs.readFileSync(file);
  } catch {
    return null;
  }
  const idat = [];
  let header = null;
  for (let pos = 8; pos + 8 <= data.length; ) {
    const len = data.readUInt32BE(pos);
    const type = data.toString('ascii', pos + 4, pos + 8);
    const body = data.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') header = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const colourType = channels === 4 ? 6 : 2;
  if (!header || header.readUInt32BE(0) !== SIZE || header.readUInt32BE(4) !== SIZE || header[8] !== 8 ||
      header[9] !== colourType || header[12] !== 0) {
    return null;
  }
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idat));
  } catch {
    return null;
  }
  const row = SIZE * channels;
  if (raw.length !== SIZE * (row + 1)) return null;
  // Undo the per-row filters (PNG spec, section 9).
  const out = Buffer.alloc(SIZE * row);
  for (let y = 0; y < SIZE; y++) {
    const filter = raw[y * (row + 1)];
    const src = y * (row + 1) + 1;
    const dst = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= channels ? out[dst + x - channels] : 0;
      const b = y > 0 ? out[dst - row + x] : 0;
      const c = x >= channels && y > 0 ? out[dst - row + x - channels] : 0;
      let pred;
      if (filter === 0) pred = 0;
      else if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else return null;
      out[dst + x] = (raw[src + x] + pred) & 0xff;
    }
  }
  return out;
}

/** RGB565 framebuffer -> RGB888. */
function toRgb(fb) {
  const rgb = Buffer.alloc(SIZE * SIZE * 3);
  for (let i = 0, j = 0; i < fb.length; i++, j += 3) {
    const v = fb[i];
    rgb[j] = ((v >> 11) & 31) * 8.226;
    rgb[j + 1] = ((v >> 5) & 63) * 4.048;
    rgb[j + 2] = (v & 31) * 8.226;
  }
  return rgb;
}

/** RGB888 -> RGBA, transparent outside the round display (anti-aliased edge). */
function roundMask(rgb) {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  const c = SIZE / 2;
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      rgba[i * 4] = rgb[i * 3];
      rgba[i * 4 + 1] = rgb[i * 3 + 1];
      rgba[i * 4 + 2] = rgb[i * 3 + 2];
      rgba[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, c + 0.5 - d)) * 255);
    }
  }
  return rgba;
}

/** Draws a ring (radius r) and a centre dot for each hotspot, in amber. */
function drawHotspots(rgb, hotspots) {
  const plot = (x, y) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const j = (y * SIZE + x) * 3;
    rgb[j] = 245;
    rgb[j + 1] = 158;
    rgb[j + 2] = 11;
  };
  for (const h of hotspots) {
    for (let y = Math.floor(h.y - h.r - 2); y <= h.y + h.r + 2; y++) {
      for (let x = Math.floor(h.x - h.r - 2); x <= h.x + h.r + 2; x++) {
        const d = Math.hypot(x - h.x, y - h.y);
        if (Math.abs(d - h.r) <= 1.2 || d <= 3) plot(x, y);
      }
    }
  }
}

// ---- simulator -------------------------------------------------------------------------------------

const { Simulation } = await import(pathToFileURL(path.join(SIM, 'src/host/Simulation.js')).href);
const seedProfiles = JSON.parse(fs.readFileSync(path.join(SIM, 'wasm/seed-profiles.json'), 'utf8'));

/**
 * Boots a simulator. With firstRun, the display skips gm_display_prepare(), so it boots like a freshly
 * flashed display (no Wi-Fi configured, setup not done) into the welcome screen. Only this script does
 * that; the docs page always boots a configured machine (patch 0007).
 */
async function boot({ firstRun = false } = {}) {
  const sim = new Simulation({ seed: 1, seedProfiles });
  if (firstRun) {
    // Simulation.start() assigns the display module and then calls _gm_display_prepare() on it.
    let display;
    Object.defineProperty(sim, 'display', {
      configurable: true,
      get: () => display,
      set: module => {
        module._gm_display_prepare = () => {};
        display = module;
      },
    });
  }
  await sim.start();
  return sim;
}

let hotspots = null;
if (withHotspots) {
  ({ SCREENS: hotspots } = await import(pathToFileURL(path.join(ROOT, 'src/components/touchscreen/screens.ts')).href));
}

fs.mkdirSync(outDir, { recursive: true });
let failures = 0;

function session(sim) {
  const run = ms => {
    for (let t = 0; t < ms; t += 10) sim.run(10);
  };
  const tap = (x, y) => {
    sim.touch(x, y, true);
    run(60);
    sim.touch(x, y, false);
    run(1300);
  };
  const swipeUp = () => {
    for (let k = 0; k <= 10; k++) {
      sim.touch(240, 455 - k * 20.5, true);
      run(20);
    }
    sim.touch(240, 250, false);
    run(1300);
  };
  const connected = () => Boolean(sim.displayState().connected);
  /** Waits until the display is connected to the controller (touches work from then on). */
  const waitConnected = () => {
    for (let t = 0; t < 20000 && !connected(); t += 100) run(100);
  };
  /** Saves the screen as `id` after settleMs, if the display shows it ('starting' = booting, not connected). */
  const capture = (id, settleMs = 1500) => {
    run(settleMs);
    const got = sim.displayScreen();
    const ok = id === 'starting' ? !connected() && (got === '' || got === 'standby') : got === id;
    if (!ok) {
      console.error(`FAIL ${id}: the display shows ${JSON.stringify(got)}${connected() ? '' : ' (not connected)'}`);
      failures++;
      return;
    }
    const rgb = toRgb(sim.framebuffer());
    if (hotspots) drawHotspots(rgb, hotspots[id]?.hotspots ?? []);
    const file = path.join(outDir, `${docs ? DOCS_FILES[id] : id}.png`);
    if (docs) {
      // Deflate output can differ per CPU and Node version: keep the file if its pixels are unchanged.
      const rgba = roundMask(rgb);
      if (rgba.equals(readPixels(file, 4) ?? Buffer.alloc(0))) {
        console.log(`same ${id} -> ${path.relative(ROOT, file)}`);
        return;
      }
      fs.writeFileSync(file, png(rgba, 4));
    } else {
      fs.writeFileSync(file, png(rgb, 3));
    }
    console.log(`ok   ${id} -> ${path.relative(ROOT, file)}`);
  };
  return { run, tap, swipeUp, waitConnected, capture };
}

// A configured machine: every screen the docs page explains.
{
  const { tap, swipeUp, waitConnected, capture } = session(await boot());
  capture('starting', 3000); // after the start-up fade, long before the controller connects
  waitConnected();
  capture('standby');
  tap(240, 240);
  capture('brew');
  tap(80, 272);
  capture('profile');
  swipeUp();
  capture('menu');
  tap(240, 240);
  capture('info');
  swipeUp();
  tap(335, 140);
  capture('steam');
  swipeUp();
  tap(335, 335);
  capture('water');
  swipeUp();
  tap(145, 335);
  capture('grind');
  swipeUp();
  tap(140, 150);
  tap(240, 370); // start a shot
  capture('status', 4000);
}

// A freshly flashed display: the first-run welcome screen.
{
  const { waitConnected, capture } = session(await boot({ firstRun: true }));
  waitConnected();
  capture('welcome');
}

process.exit(failures ? 1 : 0);
