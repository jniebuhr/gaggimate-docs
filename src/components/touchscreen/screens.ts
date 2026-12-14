// Explanations for each GaggiMate display screen.
// Coordinates are in display pixels (480x480). Check them with scripts/simulator-screens.mjs --hotspots.
import type { Shape } from './shapes';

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
  /** The highlighted part of the display. Leave room for text that varies, such as readings and names. */
  shape: Shape;
  /** Centre of the number badge, if the default position (see badgeAnchor) is in the way. */
  badge?: [number, number];
  /** What changes when no scale is connected; null if the part is not shown then. */
  withoutScale?: { shape: Shape; badge?: [number, number] } | null;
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
    shape: { from: 109, to: 241 },
    title: 'Temperature gauge',
    text: 'Shows the current boiler temperature.',
  },
  {
    shape: { from: -61, to: 71 },
    title: 'Pressure gauge (Pro)',
    text: 'Shows the current pressure. Only available on the Pro board.',
  },
];

const readout: Hotspot = {
  shape: { x: 150, y: 18, w: 188, h: 36 }, badge: [240, 14],
  title: 'Live readings',
  text: 'Current boiler temperature and pressure. The Standard board only shows the temperature.',
};

const swipeUp: Hotspot = {
  shape: { x: 210, y: 430, w: 60, h: 40 },
  title: 'Back to the menu',
  text: 'Tap here or swipe up to go back to the main menu.',
};

export const SCREENS: Record<ScreenId, ScreenInfo> = {
  starting: {
    title: 'Starting…',
    anchor: 'gaggimate-starting',
    intro:
      'Shown while the display starts up and connects to the controller board.',
    hotspots: [
      {
        shape: { x: 110, y: 372, w: 260, h: 36 },
        title: 'Status text',
        text: 'What the display is waiting for, e.g. "Waiting for controller...".',
      },
    ],
  },
  other: {
    title: 'Other screen',
    anchor: '',
    intro:
      'There is no explanation for this screen yet. Swipe up or use the buttons below to leave it.',
    hotspots: [],
  },
  welcome: {
    title: 'Welcome screen',
    anchor: 'welcome-screen',
    intro:
      'Shown when a freshly installed display starts, until the setup wizard in the web UI is finished or skipped.',
    // Only shown after a first-run boot (see firstRun.js).
    hotspots: [
      {
        shape: { x: 205, y: 13, w: 70, h: 34 },
        title: 'Status icons',
        text: 'Show the Wi-Fi and controller connection.',
      },
      {
        shape: { x: 167, y: 278, w: 146, h: 144 },
        title: 'QR code',
        text: 'Scan it with your phone to open the setup wizard.',
      },
      {
        shape: { x: 218, y: 424, w: 44, h: 48 }, badge: [280, 448],
        title: 'Continue',
        text: 'Skip the setup for now.',
      },
    ],
  },
  standby: {
    title: 'Standby screen',
    anchor: 'standby-screen',
    intro:
      'The heater and pump are off. Touch anywhere to wake it up and go to the Brew screen. Once the display is on Wi-Fi, it also shows the time.',
    hotspots: [
      // One hotspot for all icons: they move when the update icon appears.
      {
        shape: { x: 195, y: 13, w: 90, h: 34 },
        title: 'Status icons',
        text: 'Show the Wi-Fi and controller connection, and when an update is available.',
      },
      {
        shape: { x: 206, y: 356, w: 64, h: 68 },
        title: 'Touch to start',
        text: 'Tap anywhere to leave standby.',
      },
    ],
  },
  menu: {
    title: 'Main menu',
    anchor: 'main-menu',
    intro: 'Tap an icon to open that mode.',
    hotspots: [
      { shape: { x: 95, y: 95, w: 100, h: 100 }, title: 'Brew', text: 'Brew espresso with the selected profile.' },
      { shape: { x: 285, y: 95, w: 100, h: 100 }, title: 'Steam', text: 'Heat up for steaming milk.' },
      { shape: { x: 95, y: 285, w: 100, h: 100 }, title: 'Grind', text: 'Run your grinder by time or by weight. Only shown when GaggiMate controls a grinder.' },
      { shape: { x: 285, y: 285, w: 100, h: 100 }, title: 'Water', text: 'Hot water for tea or an americano.' },
      { shape: { x: 207, y: 173, w: 67, h: 35 }, title: 'Warnings', text: 'Shown when something needs your attention. See the On-screen warnings page.' },
      { shape: { x: 212, y: 212, w: 56, h: 56 }, title: 'Info', text: 'Opens the Info screen: firmware versions, network and a QR code for the web UI.' },
      { shape: { x: 211, y: 421, w: 58, h: 58 }, title: 'Standby', text: 'Puts GaggiMate into standby (heater and pump off).' },
      ...gauges,
    ],
  },
  info: {
    title: 'Info screen',
    anchor: 'info-screen',
    intro: 'Versions and network details of your GaggiMate, plus a QR code for the web UI.',
    hotspots: [
      { shape: { x: 166, y: 64, w: 148, h: 60 }, title: 'Version', text: 'Firmware versions of the display and of the controller board.' },
      { shape: { x: 88, y: 134, w: 312, h: 58 }, title: 'Network', text: 'The IP address and Wi-Fi network of the display.' },
      {
        shape: { x: 152, y: 202, w: 176, h: 206 }, badge: [336, 215],
        title: 'Open WebUI',
        text: 'Scan the QR code with your phone to open the web UI.',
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
      { shape: { x: 198, y: 82, w: 84, h: 36 }, title: 'Mode', text: 'The mode you are in.' },
      {
        shape: { x: 150, y: 128, w: 170, h: 58 }, withoutScale: null,
        title: 'Scale',
        text: 'The weight on your scale. Press and hold to tare it.',
      },
      {
        shape: { x: 51, y: 245, w: 58, h: 58 }, badge: [80, 232],
        withoutScale: { shape: { x: 51, y: 215, w: 58, h: 58 }, badge: [80, 202] },
        title: 'Profile selection', text: 'Tap to choose another of your favourite profiles.',
      },
      {
        shape: { x: 112, y: 203, w: 250, h: 94 },
        withoutScale: { shape: { x: 112, y: 173, w: 250, h: 94 } },
        title: 'Selected profile', text: 'The profile that will be used for the next shot.',
      },
      {
        shape: { x: 371, y: 245, w: 58, h: 58 }, badge: [400, 232],
        withoutScale: { shape: { x: 371, y: 215, w: 58, h: 58 }, badge: [400, 202] },
        title: 'Adjust profile',
        text: 'Change the temperature and the target time or weight.',
      },
      { shape: { x: 207, y: 308, w: 67, h: 35 }, badge: [192, 326], title: 'Warnings', text: 'Shown when something needs your attention. See the On-screen warnings page.' },
      { shape: { x: 211, y: 345, w: 58, h: 52 }, title: 'Start / purge', text: 'Tap to start the shot. Press and hold to flush the group head.' },
      swipeUp,
      ...gauges,
    ],
  },
  profile: {
    title: 'Profile selection',
    anchor: 'profile-selection-screen',
    intro: 'Browse your selected profile and the profiles you have marked as favourites in the web UI.',
    hotspots: [
      { shape: { x: 160, y: 43, w: 160, h: 38 }, title: 'Profile name', text: 'The profile you are looking at.' },
      { shape: { x: 165, y: 121, w: 136, h: 80 }, title: 'Targets', text: 'Target temperature and target weight or time of this profile.' },
      { shape: { x: 178, y: 253, w: 124, h: 94 }, title: 'Phases and steps', text: 'The number of phases and steps in this profile.' },
      { shape: { x: 20, y: 210, w: 40, h: 60 }, title: 'Previous profile', text: 'Go to the previous profile.' },
      { shape: { x: 420, y: 210, w: 40, h: 60 }, badge: [416, 206], title: 'Next profile', text: 'Go to the next profile.' },
      { shape: { x: 210, y: 406, w: 60, h: 48 }, title: 'Select', text: 'Use this profile and go back to the Brew screen.' },
    ],
  },
  status: {
    title: 'Active brew',
    anchor: 'active-brew-screen',
    intro: 'Shows how your shot is going while it runs.',
    hotspots: [
      readout,
      { shape: { x: 129, y: 96, w: 224, h: 48 }, title: 'Targets', text: 'Target temperature and target weight (or time) of this shot.' },
      { shape: { x: 188, y: 157, w: 104, h: 24 }, badge: [306, 169], title: 'Phase type', text: 'Infusion or brew.' },
      { shape: { x: 170, y: 183, w: 140, h: 32 }, badge: [324, 199], title: 'Step', text: 'The name of the current step.' },
      { shape: { x: 70, y: 227, w: 340, h: 46 }, title: 'Step progress', text: 'How far along the current step is.' },
      {
        shape: { x: 130, y: 280, w: 220, h: 50 },
        withoutScale: { shape: { x: 190, y: 280, w: 100, h: 50 } },
        title: 'Weight / time', text: 'The weight in the cup and the shot time.',
      },
      {
        shape: { x: 211, y: 341, w: 58, h: 58 },
        title: 'Stop / done',
        text: 'Stop the shot, or go back once it is finished.',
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
      { shape: { x: 191, y: 82, w: 98, h: 36 }, title: 'Mode', text: 'The mode you are in.' },
      { shape: { x: 128, y: 216, w: 44, h: 48 }, title: 'Lower', text: 'Lower the steam target temperature.' },
      { shape: { x: 195, y: 132, w: 90, h: 128 }, title: 'Steam target', text: 'The steam target temperature.' },
      { shape: { x: 308, y: 216, w: 44, h: 48 }, title: 'Raise', text: 'Raise the steam target temperature.' },
      {
        shape: { x: 211, y: 341, w: 58, h: 58 },
        title: 'Steam on',
        text: 'Appears when the boiler is hot enough to steam.',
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
      { shape: { x: 191, y: 82, w: 98, h: 36 }, title: 'Mode', text: 'The mode you are in.' },
      { shape: { x: 128, y: 216, w: 44, h: 48 }, title: 'Lower', text: 'Lower the water target temperature.' },
      { shape: { x: 195, y: 132, w: 90, h: 128 }, title: 'Water target', text: 'The hot water target temperature.' },
      { shape: { x: 308, y: 216, w: 44, h: 48 }, title: 'Raise', text: 'Raise the water target temperature.' },
      { shape: { x: 211, y: 341, w: 58, h: 58 }, title: 'Start / stop', text: 'Tap to run the pump for hot water, tap again to stop.' },
      swipeUp,
      ...gauges,
    ],
  },
  grind: {
    title: 'Grinder screen',
    anchor: 'grinder-screen',
    intro: 'Grind by time, or by weight with a scale. Needs a grinder that GaggiMate can switch on and off.',
    hotspots: [
      readout,
      { shape: { x: 196, y: 90, w: 88, h: 38 }, title: 'Mode', text: 'The mode you are in.' },
      {
        shape: { x: 153, y: 137, w: 172, h: 62 }, withoutScale: null,
        title: 'Scale',
        text: 'The weight on your scale. Tap to switch between grinding by time and by weight, press and hold to tare.',
      },
      { shape: { x: 91, y: 219, w: 58, h: 58 }, title: 'Target type', text: 'Shows if you are grinding by time or by weight.' },
      { shape: { x: 158, y: 223, w: 44, h: 48 }, title: 'Lower', text: 'Lower the grind time or weight.' },
      { shape: { x: 232, y: 227, w: 76, h: 40 }, title: 'Grind target', text: 'The grind time (or weight).' },
      { shape: { x: 338, y: 223, w: 44, h: 48 }, title: 'Raise', text: 'Raise the grind time or weight.' },
      { shape: { x: 211, y: 349, w: 58, h: 58 }, title: 'Start / stop', text: 'Tap to start the grinder, tap again to stop.' },
      swipeUp,
      ...gauges,
    ],
  },
};

/** Screens "Take me to" reaches with taps and swipes, in menu order. (Welcome needs a restart instead.) */
export const NAV_TARGETS: ScreenId[] = ['standby', 'menu', 'info', 'brew', 'profile', 'steam', 'water', 'grind'];
