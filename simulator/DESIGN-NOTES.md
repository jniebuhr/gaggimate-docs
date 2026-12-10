# Touchscreen simulator: design notes

Short record of the decisions behind the simulator in this folder. The how-to is in `README.md`.

**Real firmware via websim, not mock-ups.** The touchscreen runs the actual GaggiMate display and controller firmware, compiled to WebAssembly with Pavel Feldman's websim. The docs therefore show what the machine really does, and they stay true to the firmware when it changes.

**Build from the latest full release, not nightlies.** The pinned tag is a full `vX.Y.Z` release. Important fixes ship as releases, while commits on main after a release are nightly builds that may be unstable or change again before the next release.

**Vendored build plus a weekly PR workflow, not an external host.** The built runtime is committed under `public/simulator/`, so the page never depends on a third-party host. A weekly workflow checks for a newer release and rebuilds. The build job has a read-only token; a separate job with write access only turns the artifact into a pull request, so untrusted build code never gets write access.

**Patches instead of a fork.** The firmware is pinned and the changes needed for websim are kept as small patches, `0001` to `0007`, applied at build time (transport includes, peripheral declarations, the Preferences shim, v1.10 support, the screen export, a stack alignment fix and the setup-done flag). The table in `README.md` explains each one. Fixes worth sharing go back to the websim fork.

**Screen id exported from the firmware (patch 0005), not pixel heuristics.** The page asks the firmware which screen is active. Guessing the screen from pixels would be fragile across firmware versions and themes.

**Boot as a configured machine (patch 0007).** A fresh simulated flash would show the first-run welcome screen, which is not what the docs describe. The docs boot a configured machine instead. The display shows "Starting…" until it connects to the controller (about 7 s); taps are ignored until then, so the component treats that whole phase as "Starting…".

**"Explain only" mode for touch devices.** On touch screens and narrow viewports the component defaults to explain-only: a tap selects a hotspot and shows its explanation, and is not sent to the firmware. There, a tap is the only way to point at a control, so it cannot also operate the simulated machine. A checkbox turns explain-only off, so touch users can operate the display.

**Screenshots rendered from the simulator, with a pixel compare before writing.** `npm run screenshots` renders the screens with a fixed seed and timings. A file is rewritten only when its pixels change, because compressed PNG bytes can differ between CPUs and Node versions. An unchanged simulator therefore leaves no diff, and CI does not report noise.

**Credits and license.** The docs use the firmware and websim with Pavel Feldman's permission (see [jniebuhr/gaggimate#995](https://github.com/jniebuhr/gaggimate/issues/995)). The firmware and websim are licensed under CC BY-NC-SA 4.0. Third-party notices are in `public/simulator/LICENSE-NOTICE.md`.
