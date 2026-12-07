// The ball: position, height, velocity, friction, and every kind of kick.
// A ball has a z height so a shot can rise over a defender and dip under the
// crossbar; its shadow stays on the turf and shrinks as it climbs.

import { BALL } from './config.js';
import { bounceBall } from './pitch.js';

export function createBall() {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: BALL.radius,
    /** The player carrying it, or null while it is loose. */
    owner: null,
    /** Seconds since the last kick: a fresh ball cannot be stolen at once. */
    sinceKick: 99,
    /** Seconds a fresh holder cannot be tackled (kickoff, steal, trap). */
    shield: 0,
    /** The player a pass was aimed at: only they may trap it while shielded. */
    passTarget: null,
    /** Whether the last kick was a shot (for the shots stat). */
    lastKickWasShot: false,
    /** How hard the last kick was (0..1), for the kick sound and the trail. */
    lastPower: 0,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.sinceKick = 99;
  ball.shield = 0;
  ball.passTarget = null;
  ball.lastKickWasShot = false;
  ball.lastPower = 0;
}

/**
 * Launch the ball toward (tx, ty) at `speed`, optionally with a lift (vz).
 * A pass is shielded for a moment and only its target may trap it, so a
 * defender standing next to the passer cannot pick it off at once; a shot
 * has no shield, so a keeper can always save it.
 */
export function kickBall(ball, tx, ty, speed, lift, isShot, target) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = lift ?? 0;
  ball.owner = null;
  ball.sinceKick = 0;
  ball.lastKickWasShot = Boolean(isShot);
  ball.passTarget = isShot ? null : (target ?? null);
  ball.shield = isShot ? 0 : 0.6;
  ball.lastPower = Math.min(1, speed / BALL.shotSpeed);
}

/** A shot: hard, and lifted so it rises off the turf. */
export function shootBall(ball, tx, ty, power) {
  const speed = BALL.shotSpeed * (0.75 + 0.25 * power);
  kickBall(ball, tx, ty, speed, BALL.shotLift * (0.7 + 0.5 * power), true, null);
}

/** A pass: firm along the ground, with a little lead for the receiver. */
export function passBall(ball, tx, ty, target) {
  kickBall(ball, tx, ty, BALL.passSpeed, 0, false, target ?? null);
}

/** Advance the ball one fixed step. Returns a goal string from bounceBall, or null. */
export function stepBall(ball, dt) {
  ball.sinceKick += dt;
  ball.shield = Math.max(0, ball.shield - dt);
  if (ball.owner) return null;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      // A bouncing shot loses half its lift each time it lands.
      ball.vz = ball.vz < -60 ? -ball.vz * 0.45 : 0;
    }
  }
  const drag = Math.exp(-BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }
  return bounceBall(ball);
}

/** Where the ball will be in `seconds` if nobody touches it. */
export function predictBall(ball, seconds) {
  const drag = Math.exp(-BALL.friction * seconds);
  return {
    x: ball.x + ball.vx * ((1 - drag) / BALL.friction || seconds),
    y: ball.y + ball.vy * ((1 - drag) / BALL.friction || seconds),
  };
}

/**
 * Where a ball heading for the goal line at `goalX` will cross it, allowing
 * for drag — the point a goalkeeper dives for. Null when the ball is not
 * moving toward that line, or would stop before it.
 */
export function goalLineIntercept(ball, goalX) {
  const f = BALL.friction;
  const dx = goalX - ball.x;
  if (dx === 0 || Math.sign(ball.vx) !== Math.sign(dx) || Math.abs(ball.vx) < 40) return null;
  const reach = Math.abs(ball.vx) / f;
  if (Math.abs(dx) >= reach) return null;
  const t = -Math.log(1 - (Math.abs(dx) * f) / Math.abs(ball.vx)) / f;
  const travel = (1 - Math.exp(-f * t)) / f;
  return { x: goalX, y: ball.y + ball.vy * travel };
}
