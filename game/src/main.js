// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title (with a demo match playing behind it), play, goal, paused and
// full time.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createSoundBank } from './audio.js';
import { createMatch, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_SAVE, backToTitle, startMatch, stepMatch } from './match.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_GOAL, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;
const status = document.getElementById('status');
const state = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const sounds = createSoundBank();

// A handle for automated play-testing (and nothing else): the match state.
window.__sunset = { state };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const screen = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, screen, 0, 1.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let paused = false;
  let swallowClick = false;
  let pendingPass = false;
  let pendingShoot = false;
  let pendingAim = null;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function kickOff() {
    startMatch(state);
    screen = SCREEN_PLAY;
    paused = false;
    pendingPass = false;
    pendingShoot = false;
    pendingAim = null;
    sounds.unlock();
    sounds.whistle(1);
    sounds.click();
    announce('Kick off. Sunset Strikers against Harbor Blues. Two minutes on the clock.');
  }

  function finishMatch() {
    screen = SCREEN_OVER;
    sounds.whistle(3);
    const margin = state.scoreHome - state.scoreAway;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    announce(
      `Full time. Sunset Strikers ${state.scoreHome}, Harbor Blues ${state.scoreAway}. ` +
        (margin > 0 ? 'Strikers win.' : margin < 0 ? 'Harbor Blues win.' : 'A draw.'),
    );
  }

  function playEvents(events) {
    if (events & EVENT_GOAL) {
      if (state.lastScorer === 'home') sounds.cheer();
      else sounds.groan();
      sounds.whistle(1);
      announce(`Goal! ${state.lastScorer === 'home' ? 'Sunset Strikers' : 'Harbor Blues'} score. ${state.scoreHome} to ${state.scoreAway}.`);
    }
    if (events & EVENT_FULLTIME) finishMatch();
    if (events & EVENT_KICK) sounds.kick(state.ball.lastPower);
    if (events & EVENT_SAVE) sounds.kick(0.5);
  }

  function handleActions(actions) {
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        swallowClick = true; // the click that started the game must not also shoot
        kickOff();
      }
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        swallowClick = true;
        kickOff();
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_GOAL) {
        paused = !paused;
        // A pass or shot pressed while pausing must not fire on resume.
        pendingPass = false;
        pendingShoot = false;
        pendingAim = null;
        announce(paused ? 'Paused.' : 'Playing.');
      }
      return;
    }
    if (paused && actions & ACTION_CONFIRM) {
      paused = false;
      announce('Playing.');
    }
  }

  /**
   * One control object per step, from this frame's input. One-shot presses
   * (pass, shoot) wait in `pending*` until a step actually runs: on a fast
   * display a frame can be shorter than the fixed step, and a press rebuilt
   * fresh each frame would be lost on the frames no step runs.
   */
  function buildControl() {
    return {
      move: input.move(),
      sprint: input.sprinting(),
      pass: pendingPass,
      shoot: pendingShoot,
      shootAim: pendingAim,
    };
  }

  function step(control) {
    if (screen === SCREEN_TITLE) {
      const events = stepMatch(state, STEP, null);
      playEvents(events);
      return;
    }
    if (screen === SCREEN_OVER || paused) return;
    const events = stepMatch(state, STEP, control);
    playEvents(events);
    if (state.phase === 'fulltime') finishMatch();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    // Input is taken once per frame, here. One-shot presses join the pending
    // set and stay there until a step consumes them.
    const actions = input.takeActions();
    const click = input.takeClick();
    handleActions(actions);
    if (actions & ACTION_PASS) pendingPass = true;
    if (actions & ACTION_SHOOT) pendingShoot = true;
    if (click !== null && !swallowClick) {
      pendingShoot = true;
      pendingAim = click;
    }
    swallowClick = false;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_GOAL || screen === SCREEN_OVER) {
      accumulator += dt;
      let control = buildControl();
      let stepped = false;
      while (accumulator >= STEP) {
        step(control);
        stepped = true;
        // One-shot presses fire on the first step of the frame only.
        control = { move: control.move, sprint: control.sprint, pass: false, shoot: false, shootAim: null };
        accumulator -= STEP;
        if (screen === SCREEN_OVER) {
          accumulator = 0;
          break;
        }
      }
      if (stepped) {
        pendingPass = false;
        pendingShoot = false;
        pendingAim = null;
      }
    } else {
      accumulator = 0;
    }
    let shown = screen;
    if (screen === SCREEN_PLAY) {
      if (paused) shown = SCREEN_PAUSED;
      else if (state.phase === 'goal') shown = SCREEN_GOAL;
    }
    renderer.draw(state, shown, best, time);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY && !paused) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Sunset Strikers. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
