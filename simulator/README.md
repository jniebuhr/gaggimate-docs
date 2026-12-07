# Touchscreen simulator

The interactive touchscreen on the docs page (`src/components/touchscreen/`) runs the real GaggiMate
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

After an update, render the screens with `--hotspots` and check the hotspot coordinates in
`src/components/touchscreen/screens.ts` against them. For the welcome screen the script boots a second
simulator without `gm_display_prepare()` (like a freshly flashed display: no Wi-Fi, setup not done);
the docs page itself always boots past it (patch 0007).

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
| `0001-wasm-transport-includes` | Same as in the websim fork: with `GAGGIMATE_WASM`, `GaggiMateClient.h` / `GaggiMateServer.h` include websim's `WasmBleTransport.h` instead of the NimBLE transports (and the BLE OTA sender). |
| `0002-noreturn-declarations` | Same as in the fork: `[[noreturn]]` on four peripheral task declarations. The definitions carry it, and clang (unlike GCC) rejects it when the first declaration does not. |
| `0003-sim-preferences-putbytes` | The controller (v1.10+) stores its machine-hardware settings with `Preferences::putBytes`, which the `sim/` shim lacked. Blobs do not round-trip faithfully: the shim's `getBytesLength` reports one byte more (it counts a trailing NUL) and its JSON persistence works on C strings, so data with NUL bytes is cut short. Only the dual-boiler path stores this blob, so the simulated Classic Pro never uses it. |
| `0004-websim-firmware-v1.10` | websim predates v1.10.0. v1.10 adds a wired UART link next to BLE (`LinkSelector`, UART transport and OTA): websim now builds those files, with an unwired `Serial1` and a stub `Update`, so the session stays on the simulated BLE link. Also: `setSearchEnabled` / `setAdvertisingEnabled` and a no-op `BleOtaSender` on the simulated transports; LEDC no-ops (`PwmLight`); `xQueueOverwrite`; a `uint8_t` `Wire::requestFrom` overload; the controller's peripherals are `unique_ptr` now (`controller_inspect.cpp`); the machine-profile schema header is generated before the build; the controller links the `Preferences` shim; the desktop sim's scale globals are defined for `blescale_stub.cpp`. |
| `0005-display-screen-export` | Adds `gm_inspect_display_screen()` to the display module and `Simulation.displayScreen()`: the active screen as a stable id, so the docs need not guess it from pixels. |
| `0006-websim-fiber-stack-alignment` | websim bug (not v1.10-specific): firmware task stacks came from `malloc` (8-byte aligned), but clang assumes a 16-byte aligned stack. musl's `fwrite` then built a wrong `iovec` and spun forever when the shot history flushed a long shot (websim's "denser puck" test hung). Task stacks now use `aligned_alloc(16, …)`. |
| `0007-sim-setup-done` | v1.10 boots a fresh flash into the first-run welcome screen until the setup wizard is done. The docs show a configured machine, so `gm_display_prepare` (which already presents Wi-Fi as configured) also marks the setup as done; the display then boots to Standby. |

`displayScreen()` returns one of `standby`, `brew`, `status`, `menu`, `steam`, `water`, `grind`, `info`,
`profile` (profile selection) or `welcome` (first-run welcome screen), or `''` while the UI is not up
or for any other screen.

Fixes worth sharing go back to the websim fork.

## Editing the explanations

The "Parts" tab of the interactive touchscreen (intro, numbered hotspots and their explanations) is in
`src/components/touchscreen/screens.ts`: per screen a title, intro, anchor and hotspots (`x`, `y`, `r` in 480x480 display pixels). To check
hotspot positions, run `node scripts/simulator-screens.mjs --hotspots`; it writes PNGs to the git-ignored
`.simulator-screens/` folder. `--hotspots` needs Node 22.18+ because it imports `screens.ts` directly.
An anchor must match a heading on `src/pages/docs/usage-touchscreen.mdx`; the tests check this.
Screen detection and the "Take me to" gestures live in `src/components/touchscreen/logic.ts`.
The "Full guide" tab and the page's "Written guide" section share one text per screen, in
`src/components/touchscreen/guide/<screenId>.md` (plain markdown, no heading or screenshot; links keep their
`#anchor` or `/docs/...` form). Edit the words only there. `usage-touchscreen.mdx` renders each file once inside the
`<WrittenGuide>` details and once as a named Astro slot of the simulator island (so a new screen needs a guide file,
an import, a slot and a section on the page; the tests check this).

Tests: `npm test` (vitest). The page-heading tests read `dist/` and are skipped when it is missing, so
run `npm run build` first; CI builds before testing.
`npm run test:simulator` runs only the firmware integration test.

## License

The firmware and websim are licensed under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (GaggiMate; websim by Pavel
Feldman), used here with permission
([jniebuhr/gaggimate#995](https://github.com/jniebuhr/gaggimate/issues/995)). The build writes the
same attribution to `public/simulator/LICENSE-NOTICE.md`.
