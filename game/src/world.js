// One game, one step: the clock, the ship, the rocks, the scan, and the
// question of whether the mission is over. Live play and the screenshot
// autopilot both step through here, so a staged scene is a real game played
// forward, not a posed picture.
import { createRandom } from './random.js';
import { createSector, MISSION_SECONDS } from './sector.js';
import { createShip, stepShip } from './ship.js';
import { cancelScan, checkEnd, createSurvey, nearestScannable, startScan, stepScan } from './scan.js';

export const STEP = 1 / 60;

export function createGame(seed) {
  const random = createRandom(seed);
  const sector = createSector(random);
  const ship = createShip(sector);
  return {
    seed,
    sector,
    ship,
    survey: createSurvey(),
    time: 0,
    timeLeft: MISSION_SECONDS,
    over: null,
  };
}

function stepRocks(sector, dt) {
  for (const rock of sector.rocks) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    // Rocks stay inside their own belt — they drift, they never wander off
    // across the whole sector.
    if (rock.x < rock.bx - rock.hx) { rock.x = rock.bx - rock.hx; rock.vx = Math.abs(rock.vx); }
    if (rock.x > rock.bx + rock.hx) { rock.x = rock.bx + rock.hx; rock.vx = -Math.abs(rock.vx); }
    if (rock.y < rock.by - rock.hy) { rock.y = rock.by - rock.hy; rock.vy = Math.abs(rock.vy); }
    if (rock.y > rock.by + rock.hy) { rock.y = rock.by + rock.hy; rock.vy = -Math.abs(rock.vy); }
  }
}

function checkRocks(state) {
  const { ship, sector } = state;
  if (ship.invulnerable > 0) return null;
  for (const rock of sector.rocks) {
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < rock.radius + 14) {
      const nx = (ship.x - rock.x) / (d || 1), ny = (ship.y - rock.y) / (d || 1);
      ship.x = rock.x + nx * (rock.radius + 14);
      ship.y = rock.y + ny * (rock.radius + 14);
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.6 * into * nx; ship.vy -= 1.6 * into * ny;
        ship.hull = Math.max(0, ship.hull - 8);
        ship.invulnerable = 1;
        return { type: 'rock', rock };
      }
    }
  }
  return null;
}

/**
 * Advance the game one fixed step. `input` is the live keyboard/mouse state
 * or a synthetic one from the autopilot — the world cannot tell the
 * difference. Returns the events that happened, for sounds and the log.
 */
export function stepWorld(state, input, dt) {
  const events = [];
  if (state.over) return events;
  state.time += dt;
  state.timeLeft -= dt;

  // A fresh scan request: E scans whatever is in range; a click scans the
  // world it lands on, but only if the skiff is close enough to reach it.
  if (input.pressed.has('scan') || input.pressed.has('click-scan')) {
    let target = null;
    if (input.pressed.has('click-scan') && input.clickPoint) {
      const clicked = nearestScannable(state.sector, input.clickPoint.x, input.clickPoint.y);
      if (clicked && Math.hypot(clicked.x - state.ship.x, clicked.y - state.ship.y) < scanRangeOf(clicked)) target = clicked;
    } else {
      target = nearestScannable(state.sector, state.ship.x, state.ship.y);
    }
    if (target && !state.survey.scanning) {
      startScan(state.survey, target, state.time);
      events.push({ type: 'scan-start', body: target });
    }
  }
  if (input.pressed.has('cancel-scan')) cancelScan(state.survey);

  const hit = stepShip(state.ship, state.sector, input, dt);
  if (hit) events.push({ type: 'hit', ...hit });
  const rock = checkRocks(state);
  if (rock) events.push(rock);
  stepRocks(state.sector, dt);

  const scanEvent = stepScan(state.survey, state.sector, state.ship, dt, state.time);
  if (scanEvent && scanEvent.done) {
    events.push({ type: 'scanned', ...scanEvent });
    if (scanEvent.body.kind === 'beacon') events.push({ type: 'won' });
  }
  if (scanEvent && scanEvent.lost) events.push({ type: 'scan-lost', body: scanEvent.body });

  const end = checkEnd(state.survey, state.ship, state.timeLeft);
  if (end) {
    state.over = end;
    events.push({ type: 'over', reason: end });
  }
  return events;
}
