// Scanning: hold still near something worth knowing, and the skiff's array
// does the rest. A scan takes a couple of seconds — long enough to feel like
// work, short enough to chain — and every find goes in the log, pays credits,
// and can change what you do next: relics triangulate the Beacon, the ice
// moon teaches scooping, the derelict patches the hull.
import { RELICS_NEEDED } from './sector.js';

export function scanRangeOf(body) {
  return body.radius + 280;
}

export function nearestScannable(sector, x, y) {
  const all = sector.beacon.revealed ? [...sector.bodies, sector.beacon] : sector.bodies;
  let best = null, bestD = Infinity;
  for (const body of all) {
    if (body.charted) continue;
    const d = Math.hypot(body.x - x, body.y - y);
    if (d < scanRangeOf(body) && d < bestD) { best = body; bestD = d; }
  }
  return best;
}

export function createSurvey() {
  return {
    credits: 0,
    log: [],          // { text, gain } newest first, capped in the HUD
    scanning: null,   // { body, progress }
    toast: null,      // { title, name, text, until }
    beaconRevealed: false,
    scoopingLearned: false,
    finished: null,   // 'won' | 'adrift' | 'wrecked' | 'time'
  };
}

function addLog(survey, html, gain) {
  survey.log.unshift({ html, gain: gain || '' });
  if (survey.log.length > 40) survey.log.length = 40;
}

export function startScan(survey, body, now) {
  survey.scanning = { body, progress: 0, started: now };
}

export function cancelScan(survey) {
  survey.scanning = null;
}

export function stepScan(survey, sector, ship, dt, now) {
  const s = survey.scanning;
  if (!s) return null;
  const body = s.body;
  // Drift out of range and the array loses lock.
  if (Math.hypot(body.x - ship.x, body.y - ship.y) > scanRangeOf(body) + 40 || ship.docked) {
    survey.scanning = null;
    return { lost: true, body };
  }
  s.progress += dt / body.scanSeconds;
  if (s.progress < 1) return null;
  survey.scanning = null;
  body.charted = true;
  survey.credits += body.credits;

  if (body.kind === 'ice') survey.scoopingLearned = true;
  if (body.kind === 'derelict') ship.hull = Math.min(100, ship.hull + 30);
  if (body.kind === 'beacon') {
    survey.finished = 'won';
  }

  const relics = sector.relicsFound();
  let relicNews = '';
  if (body.kind === 'relic' && relics >= RELICS_NEEDED && !sector.beacon.revealed) {
    sector.beacon.revealed = true;
    survey.beaconRevealed = true;
    relicNews = ' Triangulation complete — the Ancient Beacon is on the charts, bearing 3220 / 1820.';
  }
  addLog(survey, `<b>${body.name}</b> — ${body.find}${relicNews}`, body.credits > 0 ? `+${body.credits} cr` : '');
  survey.toast = {
    title: body.kind === 'beacon' ? 'SURVEY COMPLETE' : 'DISCOVERY',
    name: body.name,
    text: body.detail + relicNews,
    until: now + 4.5,
  };
  return { done: true, body, relics, extra: relicNews };
}

export function checkEnd(survey, ship, timeLeft) {
  if (survey.finished) return survey.finished;
  if (ship.hull <= 0) { survey.finished = 'wrecked'; return 'wrecked'; }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (ship.fuel <= 0 && speed < 8 && !ship.docked && !ship.scooping) {
    survey.finished = 'adrift'; return 'adrift';
  }
  if (timeLeft <= 0) { survey.finished = 'time'; return 'time'; }
  return null;
}
