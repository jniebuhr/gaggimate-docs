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
  /** Where the number badge sits (display pixels); default: up and right of the hotspot. */
  badge?: [number, number];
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
    x: 100, y: 410, r: 50, badge: [100, 410],
    title: 'Temperature gauge',
    text: 'The red arc on the left fills up as the boiler heats towards its target temperature.',
  },
  {
    x: 380, y: 410, r: 50, badge: [380, 410],
    title: 'Pressure gauge (Pro)',
    text: 'The blue arc on the right shows the current pressure. Only the Pro board has a pressure sensor.',
  },
];

const readout: Hotspot = {
  x: 240, y: 36, r: 40, badge: [240, 14], // top middle, above the gap between temperature and pressure (the readings vary in width)
  title: 'Live readings',
  text: 'Current boiler temperature and pressure (Pro board). On the Standard board the layout differs: only the temperature is shown.',
};

const swipeUp: Hotspot = {
  x: 240, y: 450, r: 30,
  title: 'Back to the menu',
  text: 'Tap this arrow, or swipe up, to go back to the main menu.',
};

export const SCREENS: Record<ScreenId, ScreenInfo> = {
  starting: {
    title: 'Starting…',
    anchor: 'gaggimate-starting',
    intro:
      'Shown while the display starts up and connects to the controller board over Bluetooth. Touches are ignored until the connection is made.',
    hotspots: [
      { x: 240, y: 240, r: 60, title: 'GaggiMate logo', text: 'The display is starting up.' },
      {
        x: 240, y: 390, r: 40,
        title: 'Status text',
        text: 'What the display is waiting for, e.g. "Starting..." or "Waiting for controller...". Once connected, it makes way for the touch icon.',
      },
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
    anchor: 'welcome-screen',
    intro:
      'Shown when a freshly installed display starts, until the setup wizard in the web UI is finished or skipped.',
    // The docs simulator boots a set-up machine (patch 0007) and never shows this screen;
    // scripts/simulator-screens.mjs renders it from a fresh boot.
    hotspots: [
      // One hotspot for the centred icon row, as on Standby (a fresh display has only the Bluetooth icon).
      {
        x: 240, y: 30, r: 70,
        title: 'Status icons',
        text: 'Bluetooth: the display is connected to the controller board. Wi-Fi: the display is on your Wi-Fi network.',
      },
      { x: 240, y: 230, r: 45, title: 'Setup', text: 'Scan the QR code to start setting up your machine.' },
      {
        x: 240, y: 350, r: 65,
        title: 'QR code',
        text: 'Before Wi-Fi is set up, it connects your phone to the GaggiMate hotspot, which opens the web UI and its setup wizard. Once the display is on your Wi-Fi, it opens the web UI directly.',
      },
      {
        x: 240, y: 450, r: 25,
        title: 'Continue',
        text: 'Skip the welcome screen for now. It comes back at the next start until the setup is finished or skipped in the web UI.',
      },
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
        text: 'Wi-Fi: the display is on your Wi-Fi network. Bluetooth: it is connected to the controller board. A circular-arrow icon appears when a firmware update is available.',
      },
      {
        x: 240, y: 240, r: 60,
        title: 'Clock / logo',
        text: 'The clock appears above the logo once the display is on Wi-Fi and knows the time. Set your time zone and 24h format in the web UI settings.',
      },
      {
        x: 238, y: 390, r: 40,
        title: 'Touch to start',
        text: 'Tap anywhere to leave standby. If something is wrong, an error message is shown here instead.',
      },
    ],
  },
  menu: {
    title: 'Main menu',
    anchor: 'main-menu',
    intro: 'The hub for all modes. Tap an icon to enter that mode.',
    hotspots: [
      { x: 140, y: 150, r: 50, title: 'Brew', text: 'Brew espresso with the selected profile.' },
      { x: 335, y: 140, r: 50, title: 'Steam', text: 'Heat up for steaming milk.' },
      { x: 145, y: 335, r: 50, title: 'Grind', text: 'Run your grinder by time or by weight. Only shown when GaggiMate controls a grinder.' },
      { x: 335, y: 335, r: 50, title: 'Water', text: 'Hot water for tea or an americano.' },
      { x: 240, y: 190, r: 28, badge: [284, 186], title: 'Warnings', text: 'Small icons appear here when something needs your attention. See the On-screen warnings page.' },
      { x: 240, y: 240, r: 25, badge: [284, 240], title: 'Info', text: 'Opens the Info screen: firmware versions, network and a QR code for the web UI.' },
      { x: 240, y: 450, r: 30, badge: [284, 446], title: 'Standby', text: 'Puts GaggiMate into standby (heater and pump off).' },
      ...gauges,
    ],
  },
  info: {
    title: 'Info screen',
    anchor: 'info-screen',
    intro: 'Versions and network details of your GaggiMate, plus a QR code for the web UI.',
    hotspots: [
      { x: 240, y: 95, r: 35, badge: [300, 66], title: 'Version', text: 'Firmware versions of the display and of the controller board.' },
      { x: 240, y: 165, r: 40, badge: [315, 130], title: 'Network', text: 'The IP address of the display and the Wi-Fi network (SSID) it is on.' },
      {
        x: 240, y: 315, r: 80,
        title: 'Open WebUI',
        text: 'Scan the QR code with your phone to open the GaggiMate web UI. In hotspot mode it says "Join WiFi" and connects your phone to the GaggiMate hotspot.',
      },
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
      { x: 240, y: 100, r: 30, title: 'Mode', text: 'The mode you are in: Brew ("Adjust Profile" while you adjust the profile).' },
      {
        x: 228, y: 158, r: 48, badge: [348, 158],
        title: 'Scale',
        text: 'With a scale connected: the weight in the cup right now. Press and hold to tare (zero) the scale. Hidden without a scale.',
      },
      { x: 80, y: 272, r: 32, badge: [78, 234], title: 'Profile selection', text: 'Tap to choose another of your favourite profiles.' },
      { x: 165, y: 272, r: 50, badge: [172, 243], title: 'Selected profile', text: 'The profile that will be used for the next shot.' },
      {
        x: 400, y: 272, r: 30,
        title: 'Adjust profile',
        text: 'Change the temperature and the target time or weight of this profile. Then save, save as a new profile, or tap the checkmark to use the changes without saving.',
      },
      { x: 240, y: 325, r: 28, title: 'Warnings', text: 'Things that need your attention, e.g. a flush reminder or an unstable temperature. See the On-screen warnings page.' },
      { x: 240, y: 370, r: 32, title: 'Start / purge', text: 'Tap to start the shot. Press and hold to purge (flush water through the group head) instead.' },
      swipeUp,
      ...gauges,
    ],
  },
  profile: {
    title: 'Profile selection',
    anchor: 'profile-selection-screen',
    intro: 'Browse your selected profile and the profiles you have marked as favourites in the web UI.',
    hotspots: [
      { x: 240, y: 60, r: 30, title: 'Profile name', text: 'The profile you are looking at. It is highlighted if it is the one selected now.' },
      { x: 240, y: 160, r: 50, badge: [312, 160], title: 'Targets', text: 'Target temperature and target weight or time of this profile.' },
      { x: 240, y: 300, r: 50, badge: [314, 300], title: 'Phases and steps', text: 'How many phases and steps the profile has.' },
      { x: 40, y: 240, r: 30, badge: [44, 208], title: 'Previous profile', text: 'Tap, or swipe right, for the previous profile. Dimmed on the first one.' },
      { x: 440, y: 240, r: 30, badge: [436, 208], title: 'Next profile', text: 'Tap, or swipe left, for the next profile.' },
      { x: 240, y: 430, r: 30, badge: [284, 432], title: 'Select', text: 'Use this profile and go back to the Brew screen.' },
    ],
  },
  status: {
    title: 'Active brew',
    anchor: 'active-brew-screen',
    intro: 'Live status while your shot is running.',
    hotspots: [
      readout,
      { x: 240, y: 120, r: 40, badge: [240, 84], title: 'Targets', text: 'Target temperature and target weight (or time) of this shot.' },
      { x: 240, y: 175, r: 30, badge: [296, 168], title: 'Phase type', text: 'INFUSION or BREW: the kind of step that is running.' },
      { x: 240, y: 200, r: 30, badge: [296, 200], title: 'Step', text: 'The name of the running step, as set in the profile editor. "Finished" once the shot is done.' },
      { x: 240, y: 240, r: 45, badge: [345, 222], title: 'Step progress', text: 'Progress of the current step towards its target, in seconds or grams.' },
      { x: 240, y: 303, r: 40, badge: [360, 303], title: 'Weight / time', text: 'Weight in the cup (with a scale) and the elapsed shot time.' },
      {
        x: 240, y: 370, r: 32, badge: [284, 368],
        title: 'Stop / done',
        text: 'Stops the shot and returns to the Brew screen. When the shot is finished, a checkmark takes you back.',
      },
      swipeUp,
      ...gauges,
    ],
  },
  steam: {
    title: 'Steam screen',
    anchor: 'steam-screen',
    intro: 'On a single-boiler machine, the boiler heats up to the steam temperature as soon as you open this screen.',
    hotspots: [
      readout,
      { x: 240, y: 100, r: 30, title: 'Mode', text: 'The mode you are in: Steam.' },
      { x: 150, y: 238, r: 28, title: 'Lower', text: 'Lower the steam target temperature.' },
      { x: 240, y: 238, r: 40, title: 'Steam target', text: 'The steam target temperature.' },
      { x: 330, y: 238, r: 28, title: 'Raise', text: 'Raise the steam target temperature.' },
      {
        x: 240, y: 370, r: 32,
        title: 'Steam on',
        text: 'Appears once the boiler is close to the steam temperature and steaming starts. With Steam Pump Assist set up, the pump then feeds a little water into the boiler.',
      },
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
      { x: 240, y: 370, r: 32, title: 'Start / stop', text: 'Tap to run the pump for hot water, tap again to stop.' },
      swipeUp,
      ...gauges,
    ],
  },
  grind: {
    title: 'Grinder screen',
    anchor: 'grinder-screen',
    intro: 'Grind by time, or by weight with a scale. Needs a grinder that GaggiMate can switch (Smart Grind plugin, or the Alt Relay on single boiler machines).',
    hotspots: [
      readout,
      { x: 240, y: 108, r: 30, title: 'Mode', text: 'The mode you are in: Grind.' },
      {
        x: 240, y: 166, r: 45, badge: [338, 166],
        title: 'Scale',
        text: 'With a scale connected: the current weight. Tap to switch between grinding by time and by weight; press and hold to tare the scale.',
      },
      { x: 120, y: 247, r: 26, badge: [120, 216], title: 'Target type', text: 'A clock when grinding by time, a scale when grinding by weight.' },
      { x: 180, y: 247, r: 25, title: 'Lower', text: 'Lower the grind time (by 1 s) or weight (by 0.5 g).' },
      { x: 268, y: 247, r: 40, title: 'Grind target', text: 'The grind time (or weight).' },
      { x: 360, y: 247, r: 25, badge: [360, 216], title: 'Raise', text: 'Raise the grind time (by 1 s) or weight (by 0.5 g).' },
      { x: 240, y: 375, r: 32, title: 'Start / stop', text: 'Starts the grinder; tap again to stop it early.' },
      swipeUp,
      ...gauges,
    ],
  },
};

/** Screens the "Take me to" buttons can navigate to, in menu order. */
export const NAV_TARGETS: ScreenId[] = ['standby', 'menu', 'info', 'brew', 'profile', 'steam', 'water', 'grind'];
