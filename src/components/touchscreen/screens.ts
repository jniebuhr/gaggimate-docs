// Explanations for each GaggiMate display screen.
// Coordinates are in display pixels (480x480), measured on the GaggiMate v1.10.0 screens rendered by
// scripts/simulator-screens.mjs (run it with --hotspots to check them).

/**
 * The screen ids the firmware reports (Simulation.displayScreen()), plus 'starting' (booting, not
 * connected yet) and 'other' (any screen without an explanation here).
 */
export type ScreenId =
  | 'starting'
  | 'other'
  | 'welcome'
  | 'standby'
  | 'menu'
  | 'info'
  | 'brew'
  | 'profile'
  | 'status'
  | 'steam'
  | 'water'
  | 'grind';

export interface Hotspot {
  x: number;
  y: number;
  /** Hover/highlight radius in display pixels. */
  r: number;
  title: string;
  text: string;
}

export interface ScreenInfo {
  title: string;
  /** Anchor of the matching section further down the docs page ('' = none). */
  anchor: string;
  intro: string;
  hotspots: Hotspot[];
}

const gauges: Hotspot[] = [
  {
    x: 100, y: 410, r: 50,
    title: 'Temperature gauge',
    text: 'The red arc on the left fills up as the boiler heats towards its target temperature.',
  },
  {
    x: 380, y: 410, r: 50,
    title: 'Pressure gauge (Pro)',
    text: 'The blue arc on the right shows the current pressure. Only the Pro board has a pressure sensor.',
  },
];

const readout: Hotspot = {
  x: 240, y: 36, r: 40,
  title: 'Live readings',
  text: 'Current boiler temperature and, on the Pro board, current pressure.',
};

const swipeUp: Hotspot = {
  x: 240, y: 450, r: 30,
  title: 'Back to the menu',
  text: 'Swipe up from this arrow to return to the main menu.',
};

export const SCREENS: Record<ScreenId, ScreenInfo> = {
  starting: {
    title: 'Starting…',
    anchor: 'gaggimate-starting',
    intro:
      'Shown while the display boots and looks for the controller board over Bluetooth. It disappears as soon as the connection is made.',
    hotspots: [
      { x: 240, y: 240, r: 60, title: 'GaggiMate logo', text: 'The display is booting.' },
      { x: 240, y: 390, r: 40, title: 'Status text', text: 'Stays on "Starting…" until the controller board is connected.' },
    ],
  },
  other: {
    title: 'Other screen',
    anchor: '',
    intro:
      'This screen has no explanation here yet. Swipe up or use the buttons below to go back to a screen this page explains.',
    hotspots: [],
  },
  welcome: {
    title: 'Welcome screen',
    anchor: '', // no section on the page yet
    intro:
      'Shown once, the first time a freshly flashed display starts. It stays until you finish (or skip) the setup in the web UI.',
    // Measured on a build without patch 0007 (which boots to Standby instead), so
    // scripts/simulator-screens.mjs does not render or check this screen.
    hotspots: [
      { x: 215, y: 30, r: 22, title: 'Wi-Fi', text: 'Shown when the display is connected to a Wi-Fi network.' },
      { x: 265, y: 30, r: 22, title: 'Bluetooth', text: 'Shown when the display is connected to the controller board.' },
      { x: 240, y: 230, r: 45, title: 'Setup', text: 'Scan the QR code with your phone to open the setup in the web UI.' },
      { x: 240, y: 350, r: 65, title: 'QR code', text: 'Opens the GaggiMate web UI, where the setup wizard guides you through the first configuration.' },
      { x: 240, y: 450, r: 25, title: 'Continue', text: 'Skip the welcome screen for now and go to the Standby screen.' },
    ],
  },
  standby: {
    title: 'Standby screen',
    anchor: 'standby-screen',
    intro:
      'The machine is connected but idle: heater and pump are off. Touch anywhere to wake it up and go to the Brew screen.',
    hotspots: [
      // One hotspot for the centred icon row (20 px icons, 50 px apart): the row re-centres when the
      // update icon appears, so the single icons move.
      {
        x: 240, y: 30, r: 70,
        title: 'Status icons',
        text: 'Wi-Fi: the display is connected to your Wi-Fi network. Bluetooth: it is connected to the controller board. A circular-arrow icon appears when a firmware update for the display or controller is available (needs internet).',
      },
      { x: 240, y: 240, r: 60, title: 'Clock / logo', text: 'Shows the time once it has been synced from the internet. Set your timezone in the web UI settings.' },
      { x: 238, y: 390, r: 40, title: 'Touch to start', text: 'Tap anywhere to leave standby.' },
    ],
  },
  menu: {
    title: 'Main menu',
    anchor: 'main-menu',
    intro: 'The hub for all modes. Tap an icon to enter that mode.',
    hotspots: [
      { x: 140, y: 150, r: 50, title: 'Brew', text: 'Brew espresso using the selected profile.' },
      { x: 335, y: 140, r: 50, title: 'Steam', text: 'Heat up for steaming milk.' },
      { x: 145, y: 335, r: 50, title: 'Grind', text: 'Control a Tasmota-connected grinder, by time or by weight.' },
      { x: 335, y: 335, r: 50, title: 'Water', text: 'Hot water for tea or an americano.' },
      { x: 240, y: 190, r: 28, title: 'Warnings', text: 'Small icons appear here when something needs your attention. See the On-screen warnings page.' },
      { x: 240, y: 240, r: 25, title: 'Info', text: 'Opens an information screen about your machine.' },
      { x: 240, y: 450, r: 30, title: 'Standby', text: 'Puts GaggiMate into standby (heater and pump off).' },
      ...gauges,
    ],
  },
  info: {
    title: 'Info screen',
    anchor: '', // no section on the page yet
    intro: 'Information about your machine and GaggiMate.',
    hotspots: [
      { x: 240, y: 95, r: 35, title: 'Version', text: 'Firmware versions of the display and the controller board.' },
      { x: 240, y: 165, r: 40, title: 'Network', text: 'The IP address and Wi-Fi network (SSID) of the display.' },
      { x: 240, y: 315, r: 80, title: 'Open WebUI', text: 'Scan the QR code with your phone to open the GaggiMate web UI.' },
      swipeUp,
      ...gauges,
    ],
  },
  brew: {
    title: 'Brew screen',
    anchor: 'brew-screen',
    intro: 'Get ready to brew. What you see depends on your board (Standard or Pro) and whether a scale is connected.',
    hotspots: [
      readout,
      { x: 240, y: 100, r: 30, title: 'Mode', text: 'The mode you are in: Brew.' },
      { x: 228, y: 158, r: 48, title: 'Brew by weight / time', text: 'With a Bluetooth scale connected you can brew to a target weight. Without one, you brew by time.' },
      { x: 80, y: 272, r: 32, title: 'Profile selection', text: 'Tap to choose a different brew profile.' },
      { x: 165, y: 272, r: 50, title: 'Selected profile', text: 'The profile that will be used for the next shot.' },
      { x: 400, y: 272, r: 30, title: 'Brew settings', text: 'Quick adjustments for the current brew.' },
      { x: 240, y: 325, r: 28, title: 'Warnings', text: 'Things that need attention before brewing, e.g. still heating or the water tank is low.' },
      { x: 240, y: 370, r: 32, title: 'Start / purge', text: 'Tap to start the shot. Press and hold to purge (flush water through the group head).' },
      swipeUp,
      ...gauges,
    ],
  },
  profile: {
    title: 'Profile selection',
    anchor: 'profile-selection-screen',
    intro: 'Browse the profiles you have marked as favourites in the web UI.',
    hotspots: [
      { x: 240, y: 60, r: 30, title: 'Profile name', text: 'The name of the profile you are looking at.' },
      { x: 240, y: 160, r: 50, title: 'Targets', text: 'Target temperature and target weight or time for this profile.' },
      { x: 240, y: 300, r: 50, title: 'Phases and steps', text: 'How many phases and steps the profile has.' },
      { x: 40, y: 240, r: 30, title: 'Previous profile', text: 'Tap, or swipe right, for the previous favourite.' },
      { x: 440, y: 240, r: 30, title: 'Next profile', text: 'Tap, or swipe left, for the next favourite.' },
      { x: 240, y: 430, r: 30, title: 'Select', text: 'Use this profile and go back to the Brew screen.' },
    ],
  },
  status: {
    title: 'Active brew',
    anchor: 'active-brew-screen',
    intro: 'Live status while your shot is running.',
    hotspots: [
      readout,
      { x: 240, y: 120, r: 40, title: 'Targets', text: 'Target temperature and target weight (or time) for this shot.' },
      { x: 240, y: 175, r: 30, title: 'Phase', text: 'The phase of the profile that is running now.' },
      { x: 240, y: 200, r: 30, title: 'Step', text: 'The label of the active step, as set in the profile editor.' },
      { x: 240, y: 240, r: 45, title: 'Step progress', text: 'Progress of the current step towards its target.' },
      { x: 240, y: 303, r: 40, title: 'Weight / time', text: 'Current weight in the cup and elapsed time.' },
      { x: 240, y: 370, r: 32, title: 'Stop', text: 'Stops the shot and returns to the Brew screen.' },
      swipeUp,
      ...gauges,
    ],
  },
  steam: {
    title: 'Steam screen',
    anchor: 'steam-screen',
    intro: 'The boiler heats up to steam temperature as soon as you enter this screen.',
    hotspots: [
      readout,
      { x: 240, y: 100, r: 30, title: 'Mode', text: 'The mode you are in: Steam.' },
      { x: 150, y: 238, r: 28, title: 'Lower', text: 'Lower the steam target temperature.' },
      { x: 240, y: 238, r: 40, title: 'Steam target', text: 'The steam target temperature.' },
      { x: 330, y: 238, r: 28, title: 'Raise', text: 'Raise the steam target temperature.' },
      swipeUp,
      ...gauges,
    ],
  },
  water: {
    title: 'Water screen',
    anchor: 'water-screen',
    intro: 'Hot water for tea or an americano.',
    hotspots: [
      readout,
      { x: 240, y: 100, r: 30, title: 'Mode', text: 'The mode you are in: Water.' },
      { x: 150, y: 238, r: 28, title: 'Lower', text: 'Lower the water target temperature.' },
      { x: 240, y: 238, r: 40, title: 'Water target', text: 'The hot water target temperature.' },
      { x: 330, y: 238, r: 28, title: 'Raise', text: 'Raise the water target temperature.' },
      { x: 240, y: 370, r: 32, title: 'Start', text: 'Runs the pump to dispense hot water.' },
      swipeUp,
      ...gauges,
    ],
  },
  grind: {
    title: 'Grinder screen',
    anchor: 'grinder-screen',
    intro: 'Grind-by-time or grind-by-weight with a Tasmota smart plug (and a scale for weight).',
    hotspots: [
      readout,
      { x: 240, y: 108, r: 30, title: 'Mode', text: 'The mode you are in: Grind.' },
      { x: 240, y: 166, r: 45, title: 'Grind by weight', text: 'With a scale connected, switch to grinding to a target weight.' },
      { x: 120, y: 247, r: 26, title: 'Grind by time', text: 'Grind for a fixed time.' },
      { x: 180, y: 247, r: 25, title: 'Lower', text: 'Lower the grind time (or weight).' },
      { x: 268, y: 247, r: 40, title: 'Grind target', text: 'The grind time (or weight).' },
      { x: 360, y: 247, r: 25, title: 'Raise', text: 'Raise the grind time (or weight).' },
      { x: 240, y: 375, r: 32, title: 'Start', text: 'Starts the grinder.' },
      swipeUp,
      ...gauges,
    ],
  },
};

/** Screens the "Take me to" buttons can navigate to, in menu order. */
export const NAV_TARGETS: ScreenId[] = ['standby', 'menu', 'info', 'brew', 'profile', 'steam', 'water', 'grind'];
