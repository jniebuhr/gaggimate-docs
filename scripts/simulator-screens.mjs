#!/usr/bin/env node
// Renders every display screen of the vendored touchscreen simulator (public/simulator/) to a PNG,
// by booting the firmware in Node and navigating with scripted touches. Used to measure the hotspot
// coordinates in src/components/touchscreen/screens.ts, and for the static screenshots on the docs page.
//
//   node scripts/simulator-screens.mjs [outDir] [--hotspots]
//
// outDir defaults to .simulator-screens/. With --hotspots, each hotspot from screens.ts is drawn on top
// (a ring plus a dot per hotspot; needs a Node that runs TypeScript directly, 22.18+ / 23.6+).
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
const outDir = path.resolve(args.find(a => !a.startsWith('--')) ?? path.join(ROOT, '.simulator-screens'));

// ---- PNG (RGB, no dependencies) -----------------------------------------------------------------

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: RGB
  const raw = Buffer.alloc(SIZE * (SIZE * 3 + 1));
  for (let y = 0; y < SIZE; y++) rgb.copy(raw, y * (SIZE * 3 + 1) + 1, y * SIZE * 3, (y + 1) * SIZE * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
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
const sim = new Simulation({ seed: 1, seedProfiles });
await sim.start();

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
const screen = () => sim.displayScreen();

let hotspots = null;
if (withHotspots) {
  ({ SCREENS: hotspots } = await import(pathToFileURL(path.join(ROOT, 'src/components/touchscreen/screens.ts')).href));
}

fs.mkdirSync(outDir, { recursive: true });
let failures = 0;
function capture(id, settleMs = 1500) {
  run(settleMs);
  const got = screen();
  if (got !== id) {
    console.error(`FAIL ${id}: the display shows ${JSON.stringify(got)}`);
    failures++;
    return;
  }
  const rgb = toRgb(sim.framebuffer());
  if (hotspots) drawHotspots(rgb, hotspots[id]?.hotspots ?? []);
  const file = path.join(outDir, `${id}.png`);
  fs.writeFileSync(file, png(rgb));
  console.log(`ok   ${id} -> ${path.relative(ROOT, file)}`);
}

// Boot: the display accepts touches once it is connected to the controller.
for (let t = 0; t < 20000 && !(sim.displayState().connected && screen() === 'standby'); t += 100) run(100);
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

process.exit(failures ? 1 : 0);
