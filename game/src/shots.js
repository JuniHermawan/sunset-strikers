// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh match for a fixed number of steps, steered by
// an autopilot that drives the controlled Striker the way a decent player
// would — chase the ball, pass to the open teammate, shoot when the goal
// opens up — so the frame is what a real game looks like and the same seed
// always gives the same frame.

import { STEP } from './config.js';
import { attackedGoal } from './pitch.js';
import { aiShotTarget, aiUrgentPass, aiWantsPass, aiWantsShot } from './players.js';
import { startMatch, stepMatch } from './match.js';
import { SCREEN_GOAL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 48;
/** Long enough for the clock to reach zero even with goal celebrations pausing it. */
const END_LIMIT_SECONDS = 160;

/** The autopilot's view of the game: a control object, as the human's input would be. */
export function autopilot(state) {
  const idle = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, shootAim: null };
  const me = state.controlled;
  if (!me) return idle;
  const ball = state.ball;
  if (ball.owner === me) {
    // Decide like the AI does, on the same beat: re-rolling the dice every
    // step would pass the ball away at the first chance instead of attacking.
    me.decideTimer -= STEP;
    if (me.decideTimer > 0) {
      const goal = attackedGoal(me.team);
      const tx = goal.x - me.team.attack * 180;
      const ty = goal.centreY;
      const len = Math.hypot(tx - me.x, ty - me.y) || 1;
      return { move: { x: (tx - me.x) / len, y: (ty - me.y) / len }, sprint: false, pass: false, shoot: false, shootAim: null };
    }
    me.decideTimer = 0.3;
    // Decide exactly as the away AI does, so the staged match is a fair game.
    if (aiWantsShot(me, state, state.rng)) {
      const target = aiShotTarget(me, state);
      return { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: true, shootAim: target };
    }
    const urgent = aiUrgentPass(me, state);
    if (urgent) return { move: { x: 0, y: 0 }, sprint: false, pass: true, shoot: false, shootAim: null };
    const passTarget = aiWantsPass(me, state, state.rng);
    if (passTarget) return { move: { x: 0, y: 0 }, sprint: false, pass: true, shoot: false, shootAim: null };
    // Dribble at a shooting spot in front of the goal, sidestepping the nearest marker.
    const goal = attackedGoal(me.team);
    let nearest = null;
    let nearestDist = Infinity;
    for (const foe of state.squads.away) {
      const d = Math.hypot(foe.x - me.x, foe.y - me.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = foe;
      }
    }
    let tx = goal.x - me.team.attack * 180;
    let ty = goal.centreY;
    if (nearest && nearestDist < 120) {
      const side = me.y < nearest.y ? -1 : 1;
      tx = me.x + me.team.attack * 160;
      ty = me.y + side * 130;
    }
    const len = Math.hypot(tx - me.x, ty - me.y) || 1;
    return { move: { x: (tx - me.x) / len, y: (ty - me.y) / len }, sprint: nearestDist > 170, pass: false, shoot: false, shootAim: null };
  }
  // Chase the ball, sprinting when it is far away.
  const dx = ball.x - me.x;
  const dy = ball.y - me.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    move: { x: dx / len, y: dy / len },
    sprint: len > 170,
    pass: false,
    shoot: false,
    shootAim: null,
  };
}

function runSteps(state, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(state, STEP, pilot ? autopilot(state) : null);
    if (state.phase === 'fulltime') break;
  }
}

function screenFor(state) {
  if (state.phase === 'goal') return SCREEN_GOAL;
  if (state.phase === 'fulltime') return SCREEN_OVER;
  if (state.phase === 'title') return SCREEN_TITLE;
  return SCREEN_PLAY;
}

/**
 * Set `state` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, state) {
  if (name === 'play') {
    startMatch(state);
    runSteps(state, PLAY_SECONDS, true);
    return screenFor(state);
  }
  if (name === 'end') {
    startMatch(state);
    runSteps(state, END_LIMIT_SECONDS, true);
    return screenFor(state);
  }
  runSteps(state, START_SECONDS, false);
  return SCREEN_TITLE;
}
