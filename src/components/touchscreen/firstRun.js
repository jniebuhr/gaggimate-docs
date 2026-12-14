/**
 * Makes a Simulation boot like a newly flashed display: no Wi-Fi, setup not done, welcome screen.
 * Call it before start(), which otherwise sets the display up through _gm_display_prepare().
 * @param {object} sim
 */
export function bootAsFirstRun(sim) {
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
