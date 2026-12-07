// The pitch's geometry: where the lines are, where the goals are, and what
// happens when the ball meets a wall. The ball bounces off every wall except
// the goal mouths; a ball crossing a mouth below the crossbar is a goal.

import { CENTRE, GOAL, PITCH } from './config.js';

export const GOAL_LEFT = { x: PITCH.x, centreY: CENTRE.y };
export const GOAL_RIGHT = { x: PITCH.x + PITCH.w, centreY: CENTRE.y };

/** The goal a team attacks: home attacks right, away attacks left. */
export function attackedGoal(team) {
  return team.attack === 1 ? GOAL_RIGHT : GOAL_LEFT;
}

/** The goal a team defends. */
export function defendedGoal(team) {
  return team.attack === 1 ? GOAL_LEFT : GOAL_RIGHT;
}

export function clampToPitch(x, y, margin) {
  return {
    x: Math.min(PITCH.x + PITCH.w - margin, Math.max(PITCH.x + margin, x)),
    y: Math.min(PITCH.y + PITCH.h - margin, Math.max(PITCH.y + margin, y)),
  };
}

export function insideMouth(y) {
  return Math.abs(y - CENTRE.y) < GOAL.halfMouth;
}

/**
 * Reflect the ball off the pitch walls. Returns 'goal-home' when the ball
 * crossed the right-hand mouth (Sunset Strikers score), 'goal-away' for the
 * left-hand mouth, or null. A ball above the crossbar bounces off the bar
 * instead of scoring.
 */
export function bounceBall(ball) {
  const r = ball.radius;
  const top = PITCH.y + r;
  const bottom = PITCH.y + PITCH.h - r;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy);
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy);
  }
  const left = PITCH.x + r;
  const right = PITCH.x + PITCH.w - r;
  if (ball.x < left) {
    if (insideMouth(ball.y) && ball.z < GOAL.crossbar) return 'goal-away';
    ball.x = left;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x > right) {
    if (insideMouth(ball.y) && ball.z < GOAL.crossbar) return 'goal-home';
    ball.x = right;
    ball.vx = -Math.abs(ball.vx);
  }
  return null;
}

/** Distance from a point to the goal a team attacks. */
export function distanceToGoal(x, y, team) {
  const goal = attackedGoal(team);
  return Math.hypot(goal.x - x, goal.centreY - y);
}
