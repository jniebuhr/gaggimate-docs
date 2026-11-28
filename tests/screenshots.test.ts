// The docs screenshots (src/assets/images/ScreenUiDescriptions/, `npm run screenshots`) must match what the
// vendored simulator renders now. Renders every screen with scripts/simulator-screens.mjs into a temporary
// folder and compares the pixels (not the compressed bytes, which may differ per CPU and Node version).
// Not part of `npm run test:simulator`: the simulator-update workflow regenerates the screenshots after it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decodePng } from './helpers/png';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMAGES = path.join(ROOT, 'src/assets/images/ScreenUiDescriptions');
const SIZE = 480;

const FILES: Record<string, string> = {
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

let tmp: string;

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-screens-'));
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/simulator-screens.mjs'), tmp], { cwd: ROOT, stdio: 'pipe' });
}, 300_000);

afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

describe('docs screenshots match the vendored simulator', () => {
  it.each(Object.entries(FILES))('%s -> %s.png', (id, file) => {
    const fresh = decodePng(path.join(tmp, `${id}.png`));
    const docs = decodePng(path.join(IMAGES, `${file}.png`));
    expect(fresh.channels).toBe(3);
    expect(docs.channels).toBe(4);
    let differing = 0;
    for (let i = 0; i < SIZE * SIZE; i++) {
      if (docs.pixels[i * 4 + 3] === 0) continue; // outside the round display
      for (let c = 0; c < 3; c++) {
        if (docs.pixels[i * 4 + c] !== fresh.pixels[i * 3 + c]) {
          differing++;
          break;
        }
      }
    }
    expect(differing, `${file}.png differs from the simulator; run npm run screenshots`).toBe(0);
  });
});
