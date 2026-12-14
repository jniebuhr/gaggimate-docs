# Touchscreen simulator

The interactive touchscreen on the docs page (`src/components/touchscreen/`) runs the GaggiMate
display and controller firmware, compiled to WebAssembly by Pavel Feldman's
[websim](https://github.com/pavelfeldman/gaggimate/tree/main/websim). This folder pins what gets
built; `scripts/build-simulator.sh` builds it and copies the runtime to `public/simulator/` (generated,
do not edit by hand).

- `source.json`: firmware repo + release tag, the websim fork commit (and the upstream commit it
  branched from), the Emscripten version and the third-party libraries.
- `patches/`: small changes so websim builds against the pinned firmware (see below).

## How the build works

1. Shallow-clone `jniebuhr/gaggimate` at the release tag.
2. Copy `websim/` from the pinned fork commit. The fork also changes the desktop simulator in `sim/`;
   only those changes (fork base..commit) are applied, so `sim/` keeps up with the firmware.
3. Apply `patches/*.patch` with `git apply` (the build stops if one does not apply).
4. Clone lvgl, ArduinoJson, nanopb and PSM into `websim/wasm/third_party/` at the pinned versions.
5. Build both `.wasm` modules and the TypeScript host, then run websim's own `npm test`.
6. From websim's build output, copy `src/host/Simulation.js` and everything it imports (`host/`,
   `physics/`, `platform/`) to `public/simulator/src/`, and the two firmware modules and
   `seed-profiles.json` to `public/simulator/wasm/`, with `manifest.json` (firmware
   tag + commit, websim commit, Emscripten version, build time, sha256 per file) and
   `LICENSE-NOTICE.md`.

## Updating

**Automatically:** `.github/workflows/simulator-update.yml` checks weekly for a newer full GaggiMate
release (tags `vX.Y.Z` only: no drafts, prereleases or nightlies). If there is one, it rebuilds and
opens a pull request `simulator/update-<tag>`; if a scheduled build fails it opens an issue naming the
failed step. It can also be started by hand (Actions > Simulator update > Run workflow), optionally
with a `vX.Y.Z` tag. Changes to this folder or the scripts get a build-and-test run.

- The build runs with a read-only token; a separate job with write access only turns its artifact
  into the pull request.
- The repository setting *Settings > Actions > General > Allow GitHub Actions to create and approve
  pull requests* must be on, or the pull request step fails.
- Pull requests created with the workflow token do not trigger other workflows (no checks run on
  them by themselves). Close and reopen the pull request, or push to its branch, to run the checks.

**Locally** (Linux, macOS, or Git Bash on Windows):

```bash
scripts/build-simulator.sh            # tag from source.json
scripts/build-simulator.sh --tag v1.10.0
node scripts/check-simulator-release.mjs [--write]   # is there a newer release?
node scripts/simulator-screens.mjs [outDir] [--hotspots]   # every screen as PNG (default .simulator-screens/)
npm run screenshots   # the docs page screenshots, src/assets/images/ScreenUiDescriptions/
```

After an update, render the screens with `--hotspots` and check that the outlines in
`src/components/touchscreen/screens.ts` still fit. The welcome screen needs a first-run boot, see
`src/components/touchscreen/firstRun.js`.

Needs git, Node 22+, Python 3 with `protobuf` and `grpcio-tools`, `cmake` and `ninja` (both can come
from `pip install cmake ninja`), and [emsdk](https://emscripten.org/docs/getting_started/downloads.html)
6.0.13 at `$EMSDK` or `~/emsdk` (`./emsdk install 6.0.13 && ./emsdk activate 6.0.13`). Work files go to
`$SIM_WORK` (default `.simulator-build/`, git-ignored).

When a new release breaks the build: fix it in `.simulator-build/firmware/`, re-run
`bash websim/wasm/build.sh` there, then save the fix as a new numbered patch (`git diff` from that
checkout: the script commits the overlay and existing patches there, so the diff holds only your fix)
and re-run the script. The script also moves the release tag onto that local commit, so the firmware
reports the plain version (e.g. `v1.10.0`, not `v1.10.0-dirty`).

## Patches

File names in this table are in the firmware / websim checkout (`.simulator-build/firmware/`), not in this repo.

| Patch | Why |
|---|---|
| `0001-wasm-transport-includes` | Uses websim's BLE transport instead of NimBLE in the WebAssembly build. Also in the websim fork. |
| `0002-noreturn-declarations` | Adds `[[noreturn]]` to four task declarations, which clang requires. Also in the websim fork. |
| `0003-sim-preferences-putbytes` | Adds the missing `Preferences::putBytes` to the `sim/` shim. Data containing NUL bytes is cut short; only dual boiler settings are stored this way. |
| `0004-websim-firmware-v1.10` | Makes websim build against v1.10, mainly the new wired UART link (built, but not connected) and stubs for newly used APIs. |
| `0005-display-screen-export` | Adds `Simulation.displayScreen()`, which returns the active screen. |
| `0006-websim-fiber-stack-alignment` | Aligns task stacks to 16 bytes. Without it, saving the history of a long shot could hang. |
| `0007-sim-setup-done` | Marks the setup wizard as done, so the simulator starts in Standby instead of the welcome screen. |

`displayScreen()` returns one of `standby`, `brew`, `status`, `menu`, `steam`, `water`, `grind`, `info`,
`profile` (profile selection) or `welcome` (first-run welcome screen), or `''` while the UI is not up
or for any other screen.

Fixes worth sharing go back to the websim fork.

## Editing the explanations

The "Parts" tab is in `src/components/touchscreen/screens.ts`. Each hotspot has a `shape` in 480x480 display
pixels: a box (`x`, `y`, `w`, `h`, from the top left corner) or, for the gauges, an arc (`from`, `to` in degrees).
To check them, run `node scripts/simulator-screens.mjs --hotspots` (Node 22.18+) and look at the images in
`.simulator-screens/`.
`withoutScale` describes what changes on a screen when no scale is connected (not part of those images).

The "Full guide" tab and the "Written guide" section on the page share their text, in
`src/components/touchscreen/guide/<screenId>.md`. Leave out headings and screenshots there. A new screen needs a
guide file, plus an import, a slot and a section in `usage-touchscreen.mdx`. The `anchor` in `screens.ts` must match
that section's heading.

Screen detection and the "Take me to" gestures are in `src/components/touchscreen/logic.ts`.

Tests: `npm test` (vitest). The page-heading tests read `dist/` and are skipped when it is missing, so
run `npm run build` first; CI builds before testing.
`npm run test:simulator` runs only the firmware integration test.

## License

The firmware and websim are licensed under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (GaggiMate; websim by Pavel
Feldman), used here with permission
([jniebuhr/gaggimate#995](https://github.com/jniebuhr/gaggimate/issues/995)). The build writes the
same attribution to `public/simulator/LICENSE-NOTICE.md`.
