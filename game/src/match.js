// The match: phases, the clock, the score, kickoffs, tackling, trapping,
// control switching and the goal celebration. A match is a plain state
// object; `stepMatch` advances it one fixed step and returns event flags the
// loop turns into sounds and announcements.

import { AI, BALL, CENTRE, GOAL, MATCH_SECONDS, PLAYER } from './config.js';
import { createBall, passBall, resetBall, shootBall, stepBall } from './ball.js';
import { attackedGoal } from './pitch.js';
import {
  aiShotTarget,
  aiTarget,
  aiUrgentPass,
  aiWantsPass,
  aiWantsShot,
  allPlayers,
  choosePassTarget,
  createSquads,
  movePlayerToward,
  nearestPlayer,
  opponents,
  placeForKickoff,
  topSpeed,
} from './players.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_TRAP = 16;

/** Seconds the goal celebration banner stays up before the next kickoff. */
const GOAL_PAUSE = 2.8;
/** Seconds a kickoff holder is shielded from tackles. */
const KICKOFF_SHIELD = 0.8;

export function createMatch(rng) {
  const squads = createSquads();
  const ball = createBall();
  const state = {
    rng,
    squads,
    ball,
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: 'title',
    phaseTimer: 0,
    lastScorer: null,
    /** The home player the human controls; null in demo mode. */
    controlled: null,
    /** True on the title screen: both sides are AI, the clock does not run. */
    demo: true,
    kickoffTeam: 'home',
    crowd: 0,
    stats: { shotsHome: 0, shotsAway: 0, possessionHome: 0, possessionAway: 0 },
  };
  resetKickoff(state, 'home');
  return state;
}

/** Place the ball at the centre and give it to the kicking team's forward. */
export function resetKickoff(state, kickingTeamKey) {
  state.kickoffTeam = kickingTeamKey;
  const kicker = placeForKickoff(state.squads, kickingTeamKey);
  resetBall(state.ball, CENTRE.x, CENTRE.y);
  state.ball.owner = kicker;
  state.ball.shield = KICKOFF_SHIELD;
  state.controlled = null;
  state.phaseTimer = 0;
}

/** Leave the title screen: the human takes the home side and play begins. */
export function startMatch(state) {
  state.demo = false;
  state.phase = 'play';
  state.scoreHome = 0;
  state.scoreAway = 0;
  state.clock = MATCH_SECONDS;
  state.stats = { shotsHome: 0, shotsAway: 0, possessionHome: 0, possessionAway: 0 };
  state.lastScorer = null;
  state.crowd = 0;
  resetKickoff(state, 'home');
}

/** Back to the title screen (attract mode) after full time. */
export function backToTitle(state) {
  state.demo = true;
  state.phase = 'title';
  state.scoreHome = 0;
  state.scoreAway = 0;
  state.clock = MATCH_SECONDS;
  state.lastScorer = null;
  state.crowd = 0;
  resetKickoff(state, 'home');
}

function switchControl(state) {
  if (state.demo || state.phase !== 'play') {
    state.controlled = null;
    return;
  }
  const ball = state.ball;
  if (ball.owner && ball.owner.team.key === 'home' && ball.owner.role === 'out') {
    state.controlled = ball.owner;
    return;
  }
  state.controlled = nearestPlayer(state.squads.home, ball.x, ball.y, true);
}

function doPass(state, owner) {
  const mates = state.squads[owner.team.key];
  const foes = opponents(state.squads, owner.team.key);
  const target = choosePassTarget(owner, mates, foes);
  if (!target) return false;
  const lead = 0.28;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  passBall(state.ball, tx, ty, target);
  return true;
}

function doShoot(state, owner, aim) {
  const goal = attackedGoal(owner.team);
  const keeper = state.squads[owner.team.key === 'home' ? 'away' : 'home'][0];
  const farPost = keeper.y > CENTRE.y ? CENTRE.y - GOAL.halfMouth + 16 : CENTRE.y + GOAL.halfMouth - 16;
  // A placed shot (click) goes where it is aimed. A hit-and-hope shot at the
  // far post carries error that grows with distance and angle: some fly wide,
  // some find the keeper, and only a well-struck one finds the corner.
  const dist = Math.hypot(goal.x - owner.x, goal.centreY - owner.y);
  const err = aim ? 0 : (state.rng.next() - 0.5) * (50 + dist * 0.14);
  const tx = aim ? aim.x : goal.x;
  const ty = aim ? aim.y : farPost + err;
  const power = owner.stamina < 25 ? 0.55 : 1;
  shootBall(state.ball, tx, ty, power);
  if (owner.team.key === 'home') state.stats.shotsHome += 1;
  else state.stats.shotsAway += 1;
  return true;
}

/** A loose ball near a player is trapped; a hard shot at the keeper is saved. */
function tryTakeBall(state, player) {
  const ball = state.ball;
  if (ball.owner || ball.z > 26) return 0;
  // A fresh pass belongs to its target for a moment: nobody else may pick it off.
  if (ball.shield > 0 && player !== ball.passTarget) return 0;
  const d = Math.hypot(player.x - ball.x, player.y - ball.y);
  const speed = Math.hypot(ball.vx, ball.vy);
  if (player.role === 'gk' && speed > 420 && d < BALL.trapRadius + 14) {
    // A save: parry the shot to the side and upfield, clear of the goal, so
    // the rebound does not fall to the shooter again.
    const side = state.rng.next() < 0.5 ? -1 : 1;
    ball.vx = -ball.vx * 0.6;
    ball.vy = side * (140 + state.rng.next() * 120);
    ball.vz = 60;
    ball.x += ball.vx * 0.05;
    ball.y += ball.vy * 0.05;
    return EVENT_SAVE;
  }
  // A keeper's reach is longer than an outfield player's.
  const trapRadius = player.role === 'gk' ? BALL.trapRadius + 14 : BALL.trapRadius;
  if (d < trapRadius && speed < 430) {
    ball.owner = player;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    // A fresh trap is protected, like a steal: the new owner gets a moment.
    ball.shield = 0.9;
    return EVENT_TRAP;
  }
  return 0;
}

/** A defender close to the ball carrier wins it with a tackle — but a tackle
 * can miss: a lunging defender who misses is beaten and needs a moment to
 * recover, so attacks can develop instead of dying at the first press. */
function tryTackle(state, player) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team.key === player.team.key) return false;
  if (ball.shield > 0 || player.tackleTimer > 0) return false;
  const d = Math.hypot(player.x - ball.x, player.y - ball.y);
  if (d > PLAYER.tackleRadius) return false;
  if (state.rng.next() > 0.4) {
    player.tackleTimer = 2.0;
    return false;
  }
  ball.owner = player;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.shield = 0.9;
  player.tackleTimer = PLAYER.tackleCooldown;
  return true;
}

function carryBall(state) {
  const ball = state.ball;
  if (!ball.owner) return;
  const owner = ball.owner;
  ball.x = owner.x + owner.faceX * BALL.dribbleGap;
  ball.y = owner.y + owner.faceY * BALL.dribbleGap;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

function aiDecide(state, player, dt) {
  player.decideTimer -= dt;
  if (player.decideTimer > 0) return 0;
  player.decideTimer = AI.decideEvery;
  if (state.ball.owner !== player) return 0;
  if (aiWantsShot(player, state, state.rng)) {
    const target = aiShotTarget(player, state);
    doShoot(state, player, target);
    return EVENT_KICK;
  }
  // Pressed hard: move the ball on now, to the most open teammate.
  const urgent = aiUrgentPass(player, state);
  if (urgent) {
    const lead = 0.28;
    passBall(state.ball, urgent.x + urgent.vx * lead, urgent.y + urgent.vy * lead, urgent);
    return EVENT_KICK;
  }
  const target = aiWantsPass(player, state, state.rng);
  if (target) {
    const lead = 0.28;
    passBall(state.ball, target.x + target.vx * lead, target.y + target.vy * lead, target);
    return EVENT_KICK;
  }
  return 0;
}

function onGoal(state, which) {
  const homeScored = which === 'goal-home';
  if (homeScored) state.scoreHome += 1;
  else state.scoreAway += 1;
  // A goal that came off a pass still counts as a shot for the stats.
  if (!state.ball.lastKickWasShot) {
    if (homeScored) state.stats.shotsHome += 1;
    else state.stats.shotsAway += 1;
  }
  state.lastScorer = homeScored ? 'home' : 'away';
  state.phase = 'goal';
  state.phaseTimer = GOAL_PAUSE;
  state.crowd = 1;
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  return EVENT_GOAL;
}

/**
 * Advance the match one fixed step. `control` is the human's input for the
 * controlled player ({ move, sprint, pass, shoot, shootAim }) or null in
 * demo mode, where the AI runs both sides.
 */
export function stepMatch(state, dt, control) {
  let events = 0;
  const ball = state.ball;

  // The crowd's excitement fades back to a murmur after a goal.
  state.crowd = Math.max(0, state.crowd - dt * 0.25);

  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      // The team that conceded kicks off.
      resetKickoff(state, state.lastScorer === 'home' ? 'away' : 'home');
      state.phase = state.demo ? 'title' : 'play';
    }
    return events;
  }
  if (state.phase === 'fulltime') return events;
  if (state.phase !== 'play' && state.phase !== 'title') return events;

  if (state.phase === 'play') {
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'fulltime';
      state.phaseTimer = 0;
      return EVENT_FULLTIME;
    }
  }

  // Possession, for the full-time stats.
  if (ball.owner) {
    if (ball.owner.team.key === 'home') state.stats.possessionHome += dt;
    else state.stats.possessionAway += dt;
  }

  switchControl(state);

  // Human actions on the controlled player.
  if (control && state.controlled && ball.owner === state.controlled) {
    if (control.pass) {
      if (doPass(state, state.controlled)) events |= EVENT_KICK;
    } else if (control.shoot) {
      if (doShoot(state, state.controlled, control.shootAim)) events |= EVENT_KICK;
    }
  }

  // Move every player: the controlled one by the human, the rest by AI.
  for (const player of allPlayers(state.squads)) {
    player.tackleTimer = Math.max(0, player.tackleTimer - dt);
    const isControlled = control && player === state.controlled;
    if (isControlled) {
      const hasBall = ball.owner === player;
      const speed = topSpeed(player, hasBall, control.sprint);
      const tx = player.x + control.move.x * 60;
      const ty = player.y + control.move.y * 60;
      movePlayerToward(player, tx, ty, speed, dt, control.sprint);
      if (control.move.x !== 0 || control.move.y !== 0) {
        player.faceX = control.move.x;
        player.faceY = control.move.y;
      }
    } else {
      const target = aiTarget(player, state);
      const hasBall = ball.owner === player;
      // The keeper's dive is its own speed; everyone else runs at their top
      // speed for the job (a sprinting carrier dribbles faster, at a cost).
      const speed = player.role === 'gk' ? target.speed : topSpeed(player, hasBall, target.sprint);
      movePlayerToward(player, target.x, target.y, speed, dt, target.sprint, target.accel);
      events |= aiDecide(state, player, dt);
    }
  }

  carryBall(state);

  // Steals and traps.
  for (const player of allPlayers(state.squads)) {
    if (tryTackle(state, player)) events |= EVENT_TRAP;
    events |= tryTakeBall(state, player);
  }
  carryBall(state);

  const goal = stepBall(ball, dt);
  if (goal) {
    if (state.demo) {
      // Attract mode: a goal is just a reset, the score stays 0-0.
      state.crowd = 1;
      resetKickoff(state, goal === 'goal-home' ? 'away' : 'home');
      state.phase = 'title';
      return EVENT_GOAL;
    }
    return onGoal(state, goal);
  }
  return events;
}

/** "MM:SS" for the scoreboard clock. */
export function clockText(state) {
  const total = Math.max(0, Math.ceil(state.clock));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Possession split as a percentage for the home side, for full time. */
export function possessionPercent(state) {
  const total = state.stats.possessionHome + state.stats.possessionAway;
  if (total <= 0) return 50;
  return Math.round((state.stats.possessionHome / total) * 100);
}
