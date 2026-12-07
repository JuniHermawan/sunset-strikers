// Sunset Strikers — every tuning number, colour and name in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of play. */
export const MATCH_SECONDS = 120;

/** The pitch rectangle, in logical pixels. Goals sit on its left and right edges. */
export const PITCH = { x: 84, y: 104, w: 1112, h: 512 };
export const GOAL = { halfMouth: 68, depth: 20, crossbar: 34 };
export const CENTRE = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };

export const BALL = {
  radius: 7,
  /** Rolling friction: velocity is multiplied by exp(-friction * dt) on the ground. */
  friction: 0.9,
  /** How fast a shot leaves the boot, in px/s. */
  shotSpeed: 500,
  /** How fast a pass leaves the boot, in px/s. */
  passSpeed: 430,
  /** How high a shot climbs, in px of arc height. */
  shotLift: 75,
  /** Gravity pulling a lifted ball back to the turf, in px/s^2. */
  gravity: 260,
  /** The distance at which a player can take a loose ball. */
  trapRadius: 20,
  /** How far ahead of a dribbling player the ball is carried. */
  dribbleGap: 15,
};

export const PLAYER = {
  radius: 13,
  jogSpeed: 172,
  sprintSpeed: 252,
  /** Dribbling costs a little pace. */
  dribbleSpeed: 158,
  /** Sprinting with the ball: faster than a dribble, slower than a free sprint. */
  sprintDribbleSpeed: 215,
  /** Acceleration toward the wanted velocity, in px/s^2 (snappy: top speed in ~0.1 s). */
  accel: 1400,
  /** A tackle only wins the ball if the tackler is this close to it. */
  tackleRadius: 19,
  /** Seconds a player must wait between two tackles. */
  tackleCooldown: 0.55,
  /** Seconds a fresh kickoff holder cannot be tackled. */
  kickoffShield: 0.8,
};

export const STAMINA = {
  max: 100,
  /** Points drained per second of sprinting. */
  sprintDrain: 26,
  /** Points recovered per second while not sprinting. */
  recover: 15,
  /** Below this, a player is gassed: slower and their shots lose power. */
  tiredBelow: 25,
  tiredFactor: 0.78,
};

export const AI = {
  /** An outfield AI shoots once it is this close to the goal it attacks. */
  shootRange: 420,
  /** How often, in seconds, the AI re-picks a pass target or a run. */
  decideEvery: 0.25,
  /** A pass is only tried when the lane is this clear of opponents, in px. */
  passLaneClear: 34,
  /** How far ahead of the ball a pressing defender aims. */
  pressLead: 0.35,
  /** Goalkeeper: how far off the line it may wander, in px. */
  keeperRange: 46,
  /** Goalkeeper dive speed when a shot is coming in. */
  keeperDive: 680,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Sunset Strikers',
    short: 'SUN',
    shirt: '#ff7a1a',
    shirtDark: '#c85a08',
    shorts: '#20242e',
    socks: '#ffd23e',
    attack: 1, // attacks the right-hand goal
    names: ['Ravi', 'Kiko', 'Dara', 'Milo', 'Sena'],
    numbers: [1, 7, 8, 9, 10],
  },
  away: {
    key: 'away',
    name: 'Harbor Blues',
    short: 'HAR',
    shirt: '#2f7fe0',
    shirtDark: '#1d5cb0',
    shorts: '#f2f4f7',
    socks: '#2f7fe0',
    attack: -1, // attacks the left-hand goal
    names: ['Bima', 'Luna', 'Tara', 'Nico', 'Eko'],
    numbers: [1, 4, 5, 6, 11],
  },
};

export const PALETTE = {
  backdrop: '#0d1a12',
  stand: '#14261c',
  standEdge: '#0a140e',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: '#eef7ee',
  lineSoft: 'rgba(238,247,238,0.55)',
  net: 'rgba(240,244,240,0.85)',
  post: '#f4f6f4',
  panel: 'rgba(10,18,13,0.88)',
  panelEdge: '#2c4636',
  text: '#f4f7f2',
  muted: '#a9bfae',
  gold: '#ffd23e',
  ball: '#f8f8f2',
  ballPatch: '#20242e',
  shadow: 'rgba(0,0,0,0.28)',
  crowdA: '#ffd23e',
  crowdB: '#ff7a1a',
  crowdC: '#7ec8ff',
  crowdD: '#f4f7f2',
  crowdE: '#ff5d73',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest winning margin) is kept between visits. */
export const BEST_KEY = 'sunset-strikers.best';
