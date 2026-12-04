// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and debrief.
//
// ?seed=N fixes the sector. ?shot=title|flight|scan|beacon (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { createGame, stepWorld, STEP } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const SCREEN_TITLE = 'title';
const SCREEN_PLAY = 'play';
const SCREEN_PAUSED = 'paused';
const SCREEN_OVER = 'over';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const screenEl = document.getElementById('screen');
const hudEl = document.getElementById('hud');
const renderer = createRenderer(canvas);
const hud = createHud();
const sound = createSound();

function announce(text) {
  statusEl.textContent = text;
}

function showScreen(html) {
  screenEl.innerHTML = html;
  screenEl.classList.remove('hidden');
}
function hideScreen() {
  screenEl.innerHTML = '';
  screenEl.classList.add('hidden');
}

function titleCard() {
  return `<div class="card">
    <h1>STARFALL SURVEY</h1>
    <h2>CHART THE VERIDIAN REACH · FIND THE ANCIENT BEACON</h2>
    <p>You fly the survey skiff <b>Kestrel</b>. Ten places in this sector are
    worth reaching — lava Ember, the ice moon Tethys, the ringed giant Kargath,
    a dead colony ship, three relics older than us all. Scan them, log them,
    and the relics will point you to the Beacon.</p>
    <p class="keys">WASD / arrows — thrust &nbsp;·&nbsp; click — set a course<br>
    E — scan what is near &nbsp;·&nbsp; Space — brake &nbsp;·&nbsp; P — pause &nbsp;·&nbsp; N — sound<br>
    Fuel burns when you thrust. Coast when you can, slingshot around planets,
    dock at Harborlight to refuel, and skim Kargath's clouds to scoop.</p>
    <p class="go">PRESS ENTER TO FLY — 12 MINUTES ON THE CLOCK</p>
  </div>`;
}

function debriefCard(game) {
  const s = game.survey;
  const reason = {
    won: 'SURVEY COMPLETE — THE BEACON IS AWAKE',
    adrift: 'ADRIFT — OUT OF FUEL, OUT OF LUCK',
    wrecked: 'HULL LOST — THE KESTREL IS SCRAP',
    time: 'TIME UP — THE WINDOW CLOSED',
  }[game.over] || 'MISSION OVER';
  const flown = Math.round(game.time);
  return `<div class="card">
    <h1>${game.over === 'won' ? 'BEACON FOUND' : 'MISSION OVER'}</h1>
    <h2>${reason}</h2>
    <p class="stats">Worlds charted: <b>${game.sector.chartedCount()} / ${game.sector.totalSites()}</b><br>
    Credits earned: <b>${s.credits}</b> &nbsp;·&nbsp; Time flown: <b>${Math.floor(flown / 60)}:${String(flown % 60).padStart(2, '0')}</b><br>
    Fuel left: <b>${Math.round(game.ship.fuel)}</b> &nbsp;·&nbsp; Hull left: <b>${Math.round(game.ship.hull)}</b></p>
    <p>${game.over === 'won'
      ? 'The Reach finally has a name on every world — and a door to somewhere else. The survey office is already arguing about who gets to go through it first.'
      : 'The Reach keeps its secrets a little longer. The Kestrel will fly again.'}</p>
    <p class="go">PRESS ENTER TO FLY AGAIN</p>
  </div>`;
}

function pausedCard(game) {
  return `<div class="card"><h1>PAUSED</h1><p>Fuel ${Math.round(game.ship.fuel)} · Hull ${Math.round(game.ship.hull)} · Charted ${game.sector.chartedCount()} / ${game.sector.totalSites()}</p><p class="go">PRESS P TO KEEP FLYING</p></div>`;
}

function runShot(name) {
  const { game, screen } = stageShot(name, seed);
  game.input = { waypoint: null }; // staged scenes have no live mouse
  sound.toggleMute(); // screenshots stay silent
  if (screen === SCREEN_TITLE) showScreen(titleCard());
  // Paint twice, right now: a shot is a still, and its screenshot must not
  // wait on the browser's animation frames to see it.
  renderer.draw(game, screen);
  hudEl.classList.remove('hidden');
  hud.update(game);
  renderer.draw(game, screen);
  hud.update(game);
  window.__shotReady = true;
  window.__shotState = {
    charted: game.sector.chartedCount(),
    credits: game.survey.credits,
    log: game.survey.log.length,
    fuel: Math.round(game.ship.fuel),
    hull: Math.round(game.ship.hull),
    over: game.over,
    beaconRevealed: game.sector.beacon.revealed,
    time: Math.round(game.time),
  };
}

function runGame() {
  let game = createGame(seed);
  let screen = SCREEN_TITLE;
  showScreen(titleCard());
  // A handle for the playtest harness: read-only peeks at the live game.
  window.__survey = { get game() { return game; }, get screen() { return screen; } };

  const toWorld = (px, py) => {
    // The camera sits on the ship; invert the renderer's transform.
    const zoom = 0.62;
    const camX = game.ship.x - 1280 / 2 / zoom;
    const camY = game.ship.y - 720 / 2 / zoom;
    return { x: camX + px / zoom, y: camY + py / zoom };
  };
  const input = createInput(canvas, toWorld);
  game.input = input;

  hud.muteBtn.addEventListener('click', () => {
    const muted = sound.toggleMute();
    hud.muteBtn.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  });

  function startMission() {
    game = createGame(seed);
    game.input = input;
    screen = SCREEN_PLAY;
    hideScreen();
    hudEl.classList.remove('hidden');
    announce('Mission started. Fly to a world and press E to scan it.');
    sound.unlock();
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'scan-start') { sound.ping(); announce(`Scanning ${ev.body.name}.`); }
      if (ev.type === 'scanned') {
        sound.discovery();
        announce(`Discovered ${ev.body.name}. ${ev.body.find}`);
      }
      if (ev.type === 'scan-lost') announce('Scan lost — drifted out of range.');
      if (ev.type === 'hit' || ev.type === 'rock') { sound.alarm(); announce('Hull hit.'); }
      if (ev.type === 'won') announce('Survey complete. The Ancient Beacon is awake.');
      if (ev.type === 'over') {
        screen = SCREEN_OVER;
        showScreen(debriefCard(game));
        announce(`Mission over: ${game.over}.`);
      }
    }
  }

  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    if (input.pressed.has('mute')) {
      const muted = sound.toggleMute();
      hud.muteBtn.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
    }
    if (input.pressed.has('pause') && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      showScreen(pausedCard(game));
    } else if (input.pressed.has('pause') && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      hideScreen();
    }
    if (input.pressed.has('confirm') && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startMission();
    }

    if (screen === SCREEN_PLAY && !game.over) {
      // Fixed steps, as many as the frame owes, and never a backlog: a long
      // stall is dropped, not replayed in a burst.
      accumulator += elapsed;
      while (accumulator >= STEP) {
        const events = stepWorld(game, input, STEP);
        handleEvents(events);
        accumulator -= STEP;
        if (game.over) { screen = SCREEN_OVER; showScreen(debriefCard(game)); break; }
      }
      sound.setThrust(game.ship.thrusting);
    } else {
      sound.setThrust(false);
    }
    input.pressed.clear();

    renderer.draw(game, screen);
    if (screen !== SCREEN_TITLE) hud.update(game);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
