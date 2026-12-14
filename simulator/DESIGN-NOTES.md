# Touchscreen simulator: design notes

Why the simulator is set up this way. See `README.md` for how to build and edit it.

- **Firmware:** the page runs the GaggiMate firmware through Pavel Feldman's websim, so it behaves like the machine. It is built from full releases, because nightlies can be unstable.
- **Hosting:** the build is committed under `public/simulator/`, so the page does not depend on another host. A weekly workflow opens a pull request when there is a new release. The build runs third-party code, so it only gets a read-only token.
- **Patches:** the changes websim needs are small patches applied at build time, so there is no firmware fork to maintain.
- **Current screen:** the firmware reports which screen is active (patch 0005). Guessing it from pixels would break when the design changes.
- **Startup:** the simulated machine is already set up (patch 0007). The "Welcome" button restarts it as a new one. It ignores taps until the display has connected to the controller, and the page shows "Starting…" until then.
- **Explain only:** on by default on phones, where tapping is the only way to select a part. Taps then show the explanation and do not reach the firmware.
- **Screenshots:** `npm run screenshots` renders them from the simulator and only rewrites a file when its pixels change.

The license is covered in `README.md` and `public/simulator/LICENSE-NOTICE.md`.
