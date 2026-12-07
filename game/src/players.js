// The two squads: who they are, where they stand, and how the ones nobody
// controls think. Each side is five players — a goalkeeper and four outfield
// players — with a name, a number and a shirt. The AI has three jobs:
// support a teammate who has the ball, press the one who does not, and keep
// the goalkeeper between the ball and the goal it defends.

import { AI, BALL, CENTRE, GOAL, PITCH, PLAYER, STAMINA, TEAMS } from './config.js';
import { attackedGoal, clampToPitch, defendedGoal, distanceToGoal } from './pitch.js';
import { goalLineIntercept, predictBall } from './ball.js';

/** Formation spots as fractions across the pitch, from the defending goal. */
const FORMATION = [
  { fx: 0.06, fy: 0.5 }, // goalkeeper
  { fx: 0.3, fy: 0.26 }, // defender
  { fx: 0.3, fy: 0.74 }, // defender
  { fx: 0.52, fy: 0.5 }, // midfielder
  { fx: 0.68, fy: 0.5 }, // forward
];

function makePlayer(team, index) {
  return {
    team,
    index,
    role: index === 0 ? 'gk' : 'out',
    name: team.names[index],
    number: team.numbers[index],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team.attack,
    faceY: 0,
    stamina: STAMINA.max,
    tackleTimer: 0,
    decideTimer: 0,
    targetX: 0,
    targetY: 0,
    /** Where this player wants to be when the shape resets (kickoff). */
    homeX: 0,
    homeY: 0,
  };
}

export function createSquads() {
  return {
    home: TEAMS.home.names.map((_, i) => makePlayer(TEAMS.home, i)),
    away: TEAMS.away.names.map((_, i) => makePlayer(TEAMS.away, i)),
  };
}

function spotFor(team, index) {
  const spot = FORMATION[index];
  const fx = team.attack === 1 ? spot.fx : 1 - spot.fx;
  return {
    x: PITCH.x + PITCH.w * fx,
    y: PITCH.y + PITCH.h * spot.fy,
  };
}

/** Put both squads on their kickoff spots; the kicking side's forward starts on the ball. */
export function placeForKickoff(squads, kickingTeamKey) {
  for (const key of ['home', 'away']) {
    const team = TEAMS[key];
    squads[key].forEach((player, index) => {
      const spot = spotFor(team, index);
      player.x = spot.x;
      player.y = spot.y;
      player.homeX = spot.x;
      player.homeY = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.tackleTimer = 0;
      player.decideTimer = 0;
      player.faceX = team.attack;
      player.faceY = 0;
    });
  }
  const kicker = squads[kickingTeamKey][4];
  kicker.x = CENTRE.x - TEAMS[kickingTeamKey].attack * 26;
  kicker.y = CENTRE.y;
  return kicker;
}

export function allPlayers(squads) {
  return [...squads.home, ...squads.away];
}

export function teammates(squads, teamKey) {
  return squads[teamKey];
}

export function opponents(squads, teamKey) {
  return squads[teamKey === 'home' ? 'away' : 'home'];
}

export function nearestPlayer(players, x, y, onlyOutfield) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (onlyOutfield && player.role === 'gk') continue;
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** Steer a player toward (tx, ty) at `speed`, with acceleration and stamina. */
export function movePlayerToward(player, tx, ty, speed, dt, sprinting, accelOverride) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.hypot(dx, dy);
  let wantX = 0;
  let wantY = 0;
  if (len > 4) {
    wantX = (dx / len) * speed;
    wantY = (dy / len) * speed;
    player.faceX = dx / len;
    player.faceY = dy / len;
  }
  const accel = (accelOverride ?? PLAYER.accel) * dt;
  player.vx += Math.max(-accel, Math.min(accel, wantX - player.vx));
  player.vy += Math.max(-accel, Math.min(accel, wantY - player.vy));
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const clamped = clampToPitch(player.x, player.y, PLAYER.radius);
  player.x = clamped.x;
  player.y = clamped.y;
  if (sprinting && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - STAMINA.sprintDrain * dt);
  } else {
    player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.recover * dt);
  }
}

/** A player's top speed right now: sprinting costs stamina, tired legs are slower. */
export function topSpeed(player, hasBall, sprinting) {
  let speed = hasBall ? PLAYER.dribbleSpeed : PLAYER.jogSpeed;
  if (sprinting && player.stamina > 1) speed = hasBall ? PLAYER.sprintDribbleSpeed : PLAYER.sprintSpeed;
  if (player.stamina < STAMINA.tiredBelow) speed *= STAMINA.tiredFactor;
  return speed;
}

/** The best teammate to pass to: forward, open, and not too far away. */
export function choosePassTarget(owner, mates, foes) {
  const goal = attackedGoal(owner.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    if (mate === owner || mate.role === 'gk') continue;
    const forward = (mate.x - owner.x) * owner.team.attack;
    const dist = Math.hypot(mate.x - owner.x, mate.y - owner.y);
    if (dist < 30) continue;
    let nearestFoe = Infinity;
    for (const foe of foes) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    const score = forward * 1.1 + Math.min(nearestFoe, 220) - dist * 0.55;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where an AI player wants to go this step, given the match state. */
export function aiTarget(player, state) {
  const ball = state.ball;
  const teamKey = player.team.key;
  const ownGoal = defendedGoal(player.team);
  const mates = state.squads[teamKey];
  const foes = opponents(state.squads, teamKey);
  const hasBall = ball.owner === player;
  const teamHasBall = ball.owner && ball.owner.team.key === teamKey;
  const ballLoose = !ball.owner;

  if (player.role === 'gk') {
    // Stay on the line, shuffle with the ball, and dive at a shot.
    const ballComing = ball.vx * player.team.attack < -260;
    const danger = Math.abs(ball.x - ownGoal.x) < 560;
    const gx = ownGoal.x + player.team.attack * 26;
    let gy = CENTRE.y + (ball.y - CENTRE.y) * 0.9;
    gy = Math.max(CENTRE.y - GOAL.halfMouth - 26, Math.min(CENTRE.y + GOAL.halfMouth + 26, gy));
    if (ballComing && danger && Math.abs(ball.y - player.y) < 190) {
      // Dive for where the ball will cross the line, not where it is now.
      // A dive is explosive: far quicker off the mark than a run.
      const crossing = goalLineIntercept(ball, ownGoal.x);
      if (crossing) return { x: crossing.x, y: crossing.y, speed: AI.keeperDive, sprint: false, accel: 2600 };
      const predicted = predictBall(ball, 0.45);
      return { x: predicted.x, y: predicted.y, speed: AI.keeperDive, sprint: false, accel: 2600 };
    }
    return { x: gx, y: gy, speed: PLAYER.jogSpeed, sprint: false };
  }

  // A pass is coming to this player: run to meet it, don't wait for it.
  if (ball.passTarget === player) {
    const predicted = predictBall(ball, 0.25);
    return { x: predicted.x, y: predicted.y, speed: PLAYER.jogSpeed, sprint: true };
  }

  if (hasBall) {
    // Dribble at a shooting spot in front of the goal — never at the goal
    // line itself, where the angle dies and the keeper has the carrier.
    // With room ahead in the attacking half, burst past at a sprint.
    const goal = attackedGoal(player.team);
    const spotX = goal.x - player.team.attack * 180;
    let tx = spotX;
    let ty = goal.centreY;
    let nearestFoe = null;
    let nearestDist = Infinity;
    for (const foe of foes) {
      const d = Math.hypot(foe.x - player.x, foe.y - player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestFoe = foe;
      }
    }
    if (nearestFoe && nearestDist < 130) {
      // Sidestep the press: run past on the side with more room.
      const side = player.y < nearestFoe.y ? -1 : 1;
      tx = player.x + player.team.attack * 190;
      ty = player.y + side * 130;
    }
    const inAttackingHalf = (player.x - CENTRE.x) * player.team.attack > 0;
    return { x: tx, y: ty, speed: PLAYER.dribbleSpeed, sprint: inAttackingHalf && nearestDist > 90 };
  }

  if (teamHasBall) {
    // Support: hold the shape, shifted upfield with the ball, and offer a lane.
    const shift = (ball.x - CENTRE.x) * 0.35;
    const lane = (ball.x - CENTRE.x) * 0.12;
    const tx = Math.max(PITCH.x + 40, Math.min(PITCH.x + PITCH.w - 40, player.homeX + shift + lane * player.team.attack));
    const ty = player.homeY + (ball.y - CENTRE.y) * 0.25;
    const forward = mates.find((m) => m.role === 'out' && m !== ball.owner);
    if (player === forward && ball.owner !== player) {
      // One runner stretches beyond the ball toward goal.
      return { x: ball.x + player.team.attack * 190, y: ball.y + (player.index % 2 === 0 ? -90 : 90), speed: PLAYER.jogSpeed, sprint: false };
    }
    return { x: tx, y: ty, speed: PLAYER.jogSpeed, sprint: false };
  }

  // Defending: the nearest outfield player presses the ball, the rest fall back.
  // A loose ball in the defensive third is an emergency: the two nearest press it.
  const outfield = mates.filter((m) => m.role === 'out');
  const sorted = [...outfield].sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  const presser = sorted[0];
  const second = sorted[1];
  const defensiveThird = Math.abs(ball.x - ownGoal.x) < 380;
  if (player === presser || (ballLoose && defensiveThird && player === second)) {
    const predicted = ball.owner ? predictBall(ball, AI.pressLead) : { x: ball.x, y: ball.y };
    // The presser jogs at the carrier rather than sprinting: a sprinting press
    // closes down in a blink and no attack can develop.
    return { x: predicted.x, y: predicted.y, speed: PLAYER.jogSpeed, sprint: false };
  }
  const tx = player.homeX + (ball.x - CENTRE.x) * 0.3;
  const ty = player.homeY + (ball.y - CENTRE.y) * 0.3;
  return { x: tx, y: ty, speed: PLAYER.jogSpeed, sprint: false };
}

/** Should this AI owner shoot now? Close enough, with a lane to a corner. */
export function aiWantsShot(player, state, rng) {
  const goal = attackedGoal(player.team);
  const dist = Math.hypot(goal.x - player.x, goal.centreY - player.y);
  if (dist > AI.shootRange) return false;
  const keeper = state.squads[player.team.key === 'home' ? 'away' : 'home'][0];
  const farPost = keeper.y > CENTRE.y ? CENTRE.y - GOAL.halfMouth + 14 : CENTRE.y + GOAL.halfMouth - 14;
  // The angle between the line to the far post and the line to the goal's
  // centre: small when the shooter is square on, wide when they are out on
  // the angle. (atan2 of the post alone is near PI for the left-hand goal.)
  const toPost = Math.atan2(farPost - player.y, goal.x - player.x);
  const toCentre = Math.atan2(CENTRE.y - player.y, goal.x - player.x);
  let angle = Math.abs(toPost - toCentre);
  if (angle > Math.PI) angle = 2 * Math.PI - angle;
  // A wide angle is hopeless from distance, but a toe-poke from point-blank range goes in.
  if (angle > 0.9 && dist > 150) return false;
  return rng.next() < 0.55;
}

/** Where an AI owner aims a shot: the corner farthest from the keeper. */
export function aiShotTarget(player, state) {
  const goal = attackedGoal(player.team);
  const keeper = state.squads[player.team.key === 'home' ? 'away' : 'home'][0];
  const farPost = keeper.y > CENTRE.y ? CENTRE.y - GOAL.halfMouth + 16 : CENTRE.y + GOAL.halfMouth - 16;
  return { x: goal.x, y: farPost };
}

/** A carrier pressed hard moves the ball on at once — but only forward, to a
 * teammate clearly closer to the goal. A sideways safety pass just hands
 * the attack back, so when no forward lane is open the carrier dribbles on. */
export function aiUrgentPass(player, state) {
  const foes = opponents(state.squads, player.team.key);
  let nearestFoe = Infinity;
  for (const foe of foes) {
    nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - player.x, foe.y - player.y));
  }
  if (nearestFoe > 70) return null;
  const mates = state.squads[player.team.key];
  const target = choosePassTarget(player, mates, foes);
  if (!target) return null;
  const progress = distanceToGoal(player.x, player.y, player.team) - distanceToGoal(target.x, target.y, target.team);
  return progress >= 40 ? target : null;
}

/** Should this AI owner pass now? A teammate is clearly better placed. */
export function aiWantsPass(player, state, rng) {
  const mates = state.squads[player.team.key];
  const foes = opponents(state.squads, player.team.key);
  const target = choosePassTarget(player, mates, foes);
  if (!target) return null;
  const dist = distanceToGoal(player.x, player.y, player.team);
  const targetDist = distanceToGoal(target.x, target.y, target.team);
  const progress = dist - targetDist;
  if (progress < 60 && rng.next() < 0.7) return null;
  // Check the lane is clear.
  for (const foe of foes) {
    const lane = distancePointToSegment(foe.x, foe.y, player.x, player.y, target.x, target.y);
    if (lane < AI.passLaneClear) return null;
  }
  return target;
}

function distancePointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
