// Everything the eye sees: the stands and their crowd, the striped pitch
// with its marked areas, the two goals and their nets, the players in their
// kits, the ball with its shadow and trail, the scoreboard and clock, and
// the title, goal, pause and full-time screens over the top.

import { CENTRE, FONT, GOAL, PALETTE, PITCH, TEAMS, VIEW } from './config.js';
import { createRandom } from './random.js';
import { clockText, possessionPercent } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'fulltime';

/** Crowd dots per stand band, and how high they jump when a goal goes in. */
const CROWD_DENSITY = 7;
const CROWD_JUMP = 14;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd();

  function buildCrowd() {
    const rng = createRandom(20261207);
    const dots = [];
    const colours = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD, PALETTE.crowdE];
    const bands = [
      { x0: 8, y0: 60, x1: VIEW.width - 8, y1: PITCH.y - 10 },
      { x0: 8, y0: PITCH.y + PITCH.h + 8, x1: VIEW.width - 8, y1: VIEW.height - 8 },
      { x0: 8, y0: PITCH.y, x1: PITCH.x - 10, y1: PITCH.y + PITCH.h },
      { x0: PITCH.x + PITCH.w + 10, y0: PITCH.y, x1: VIEW.width - 8, y1: PITCH.y + PITCH.h },
    ];
    for (const band of bands) {
      for (let x = band.x0; x < band.x1; x += CROWD_DENSITY) {
        for (let y = band.y0; y < band.y1; y += CROWD_DENSITY) {
          // Keep the scoreboard's clock and team names readable: no crowd
          // in the strip directly beneath the board.
          if (x > 420 && x < 860 && y < 100) continue;
          if (rng.next() < 0.24) continue; // gaps in the stands
          dots.push({
            x: x + rng.range(-2, 2),
            y: y + rng.range(-2, 2),
            r: rng.range(2, 3.4),
            colour: rng.pick(colours),
            phase: rng.range(0, Math.PI * 2),
            speed: rng.range(6, 11),
          });
        }
      }
    }
    return dots;
  }

  function drawStands(time, excitement) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 56, VIEW.width, PITCH.y - 64);
    ctx.fillRect(0, PITCH.y + PITCH.h + 8, VIEW.width, VIEW.height - PITCH.y - PITCH.h - 16);
    ctx.fillRect(0, PITCH.y, PITCH.x - 8, PITCH.h);
    ctx.fillRect(PITCH.x + PITCH.w + 8, PITCH.y, VIEW.width - PITCH.x - PITCH.w - 8, PITCH.h);
    for (const dot of crowd) {
      const jump = excitement > 0.05
        ? Math.max(0, Math.sin(time * dot.speed + dot.phase)) * CROWD_JUMP * excitement
        : Math.max(0, Math.sin(time * 1.4 + dot.phase)) * 1.2;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const stripes = 14;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE.x, PITCH.y);
    ctx.lineTo(CENTRE.x, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = -side;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), CENTRE.y - 132, 150, 264);
      ctx.strokeRect(Math.min(gx, gx + dir * 66), CENTRE.y - 76, 66, 152);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, CENTRE.y, 82, side === 1 ? -0.93 : Math.PI - 0.93, side === 1 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
      ctx.fillStyle = PALETTE.line;
      ctx.beginPath();
      ctx.arc(gx + dir * 108, CENTRE.y, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 14, side === 1 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 1 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 1.5));
        ctx.stroke();
      }
    }
  }

  function drawGoal(side) {
    const gx = side === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = -side;
    const x0 = Math.min(gx, gx + dir * GOAL.depth);
    const y0 = CENTRE.y - GOAL.halfMouth;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x0, y0, GOAL.depth, GOAL.halfMouth * 2);
    // Net mesh.
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = y0 + (GOAL.halfMouth * 2 * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + GOAL.depth, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 2; i += 1) {
      const x = x0 + (GOAL.depth * i) / 2;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + GOAL.halfMouth * 2);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = PALETTE.post;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, y0 - 3);
    ctx.lineTo(gx, y0 + GOAL.halfMouth * 2 + 3);
    ctx.stroke();
  }

  function drawPlayer(player, isControlled, time) {
    const team = player.team;
    const shirt = player.role === 'gk' ? (team.key === 'home' ? '#ffd23e' : '#ff5d73') : team.shirt;
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player marker: a bouncing ring and a name tag.
    if (isControlled) {
      const pulse = 1 + Math.sin(time * 6) * 0.08;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 19 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - 30 - Math.sin(time * 6) * 2);
      ctx.lineTo(player.x - 6, player.y - 38 - Math.sin(time * 6) * 2);
      ctx.lineTo(player.x + 6, player.y - 38 - Math.sin(time * 6) * 2);
      ctx.closePath();
      ctx.fill();
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(player.name, player.x, player.y - 44);
    }
    // Body.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Shorts stripe and number.
    ctx.fillStyle = team.shorts;
    ctx.beginPath();
    ctx.arc(player.x, player.y + 5, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.fill();
    ctx.fillStyle = player.role === 'gk' ? '#20242e' : '#ffffff';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y - 1);
    ctx.textBaseline = 'alphabetic';
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x + player.faceX * 13, player.y + player.faceY * 13);
    ctx.lineTo(player.x + player.faceX * 18, player.y + player.faceY * 18);
    ctx.stroke();
  }

  function drawBall(ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    // Motion trail on a fast ball.
    if (speed > 300 && !ball.owner) {
      ctx.strokeStyle = 'rgba(248,248,242,0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    // Shadow stays on the turf; the ball rises above it.
    const shrink = Math.max(0.45, 1 - ball.z / 130);
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 5, 8 * shrink, 3.5 * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, by, ball.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ballPatch;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballPatch;
    ctx.beginPath();
    ctx.arc(ball.x - 2, by - 1, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 4, by + 3, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 1, by - 5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const w = 360;
    const h = 48;
    const x = (VIEW.width - w) / 2;
    const y = 6;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.fillText(TEAMS.home.short, x + 52, y + h / 2 + 1);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${state.scoreHome}  -  ${state.scoreAway}`, x + w / 2, y + h / 2 + 1);
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.fillText(TEAMS.away.short, x + w - 52, y + h / 2 + 1);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 17px ${FONT}`;
    // A dark pill behind the clock and the team names, so the crowd never
    // crowds the text.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x + 76, y + h + 2, w - 152, 40, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(clockText(state), x + w / 2, y + h + 16);
    ctx.textBaseline = 'alphabetic';
    // Tiny team names under the board.
    ctx.font = `11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SUNSET STRIKERS', x + 52, y + h + 32);
    ctx.fillText('HARBOR BLUES', x + w - 52, y + h + 32);
  }

  function drawStamina(state) {
    const player = state.controlled;
    if (!player) return;
    const x = 16;
    const y = VIEW.height - 34;
    const w = 190;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x - 6, y - 18, w + 12, 30, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`SPRINT  ${player.name.toUpperCase()}`, x, y - 4);
    ctx.fillStyle = '#1d2b22';
    roundRect(ctx, x, y + 2, w, 8, 4);
    ctx.fill();
    const frac = player.stamina / 100;
    ctx.fillStyle = frac < 0.25 ? '#ff5d73' : PALETTE.gold;
    if (frac > 0) {
      roundRect(ctx, x, y + 2, Math.max(8, w * frac), 8, 4);
      ctx.fill();
    }
  }

  function drawHints() {
    const text = 'WASD move · SPACE pass · J / click shoot · SHIFT sprint · P pause';
    ctx.font = `12px ${FONT}`;
    const width = ctx.measureText(text).width;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, VIEW.width - 14 - width - 12, VIEW.height - 24, width + 24, 20, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'right';
    ctx.fillText(text, VIEW.width - 14, VIEW.height - 12);
    ctx.textAlign = 'left';
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(6,12,8,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('SUNSET STRIKERS', VIEW.width / 2, 218);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('5-a-side arcade soccer at golden hour', VIEW.width / 2, 258);
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.fillText('SUNSET STRIKERS', VIEW.width / 2 - 190, 306);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('  vs  ', VIEW.width / 2, 306);
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.fillText('HARBOR BLUES', VIEW.width / 2 + 190, 306);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('You are the Strikers, in orange. Control switches to the Striker nearest the ball.', VIEW.width / 2, 352);
    ctx.fillText('Pass to shape the move, sprint to beat your marker, shoot when the goal opens up.', VIEW.width / 2, 378);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText('WASD / arrows — move      SPACE — pass      J or click — shoot      SHIFT — sprint      P — pause', VIEW.width / 2, 428);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press ENTER or click to kick off  ·  2-minute match', VIEW.width / 2, 480);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(`Best winning margin: ${best} goal${best === 1 ? '' : 's'}`, VIEW.width / 2, 516);
    }
  }

  function drawGoalBanner(state) {
    const scorer = state.lastScorer === 'home' ? TEAMS.home : TEAMS.away;
    const scale = 1 + Math.max(0, state.phaseTimer - 2.2) * 0.25;
    ctx.save();
    ctx.translate(VIEW.width / 2, 250);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.fillStyle = scorer.shirt;
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText('GOAL!', 0, 0);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`${scorer.name}  ${state.scoreHome} – ${state.scoreAway}`, 0, 44);
    ctx.restore();
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6,12,8,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.fillText('Press P or ENTER to keep playing', VIEW.width / 2, 372);
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(6,12,8,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 560;
    const h = 340;
    const x = (VIEW.width - w) / 2;
    const y = 170;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('FULL TIME', VIEW.width / 2, y + 42);
    const homeWon = state.scoreHome > state.scoreAway;
    const draw = state.scoreHome === state.scoreAway;
    ctx.fillStyle = homeWon ? TEAMS.home.shirt : draw ? PALETTE.text : TEAMS.away.shirt;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(
      draw ? 'A hard-fought draw' : homeWon ? 'Strikers win!' : 'Harbor Blues take it',
      VIEW.width / 2,
      y + 96,
    );
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(`${TEAMS.home.short}  ${state.scoreHome} – ${state.scoreAway}  ${TEAMS.away.short}`, VIEW.width / 2, y + 148);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(
      `Shots  ${state.stats.shotsHome} – ${state.stats.shotsAway}      Possession  ${possessionPercent(state)}% – ${100 - possessionPercent(state)}%`,
      VIEW.width / 2,
      y + 196,
    );
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('Press ENTER or R to play again', VIEW.width / 2, y + 252);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Sunset Strikers · a 5-a-side arcade soccer game', VIEW.width / 2, y + 282);
  }

  return {
    draw(state, screen, best, time) {
      drawStands(time, state.crowd);
      drawPitch();
      drawGoal(1);
      drawGoal(-1);
      // Players, sorted so lower ones draw over higher ones.
      const players = [...state.squads.home, ...state.squads.away].sort((a, b) => a.y - b.y);
      for (const player of players) drawPlayer(player, player === state.controlled, time);
      drawBall(state.ball);
      drawScoreboard(state);
      if (screen === SCREEN_PLAY || screen === SCREEN_GOAL || screen === SCREEN_PAUSED) {
        drawStamina(state);
        drawHints();
      }
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_GOAL) drawGoalBanner(state);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawFullTime(state);
    },
  };
}
