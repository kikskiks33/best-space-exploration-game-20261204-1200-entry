// The console DOM: fuel and hull bars, credits, the survey log, the toast,
// and the minimap. The canvas paints space; this paints the numbers, in
// plain HTML so they stay crisp when the screenshot shrinks.
import { SECTOR } from './sector.js';

export function createHud() {
  const fuelFill = document.getElementById('fuelFill');
  const hullFill = document.getElementById('hullFill');
  const fuelNum = document.getElementById('fuelNum');
  const hullNum = document.getElementById('hullNum');
  const credits = document.getElementById('credits');
  const charted = document.getElementById('charted');
  const clock = document.getElementById('clock');
  const logEl = document.getElementById('log');
  const toastEl = document.getElementById('toast');
  const muteBtn = document.getElementById('muteBtn');
  const mini = document.getElementById('minimap');
  const mctx = mini.getContext('2d');
  let lastLogLength = -1;

  function clockText(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  return {
    muteBtn,
    update(state) {
      const { ship, survey, timeLeft } = state;
      fuelFill.style.width = `${ship.fuel}%`;
      hullFill.style.width = `${ship.hull}%`;
      fuelFill.classList.toggle('low', ship.fuel < 25);
      hullFill.classList.toggle('low', ship.hull < 30);
      fuelNum.textContent = String(Math.round(ship.fuel));
      hullNum.textContent = String(Math.round(ship.hull));
      credits.textContent = String(survey.credits);
      charted.textContent = `${state.sector.chartedCount()} / ${state.sector.totalSites()}`;
      clock.textContent = clockText(timeLeft);

      if (survey.log.length !== lastLogLength) {
        lastLogLength = survey.log.length;
        logEl.innerHTML = survey.log.length === 0
          ? '<li class="dim">Nothing charted yet. Fly to a world and press E to scan it.</li>'
          : survey.log.slice(0, 5).map((e) => `<li>${e.html} <span class="gain">${e.gain}</span></li>`).join('');
      }

      const t = survey.toast;
      if (t && state.time < t.until) {
        toastEl.classList.remove('hidden');
        toastEl.innerHTML = `<div class="t1">${t.title}</div><div class="t2">${t.name}</div><div class="t3">${t.text}</div>`;
      } else {
        toastEl.classList.add('hidden');
      }
      drawMinimap(mctx, state);
    },
  };
}

function drawMinimap(mctx, state) {
  const { sector, ship } = state;
  mctx.clearRect(0, 0, 220, 150);
  mctx.fillStyle = 'rgba(6, 12, 26, 0.9)';
  mctx.fillRect(0, 0, 220, 150);
  const sx = (x) => (x / SECTOR.width) * 220;
  const sy = (y) => (y / SECTOR.height) * 150;
  mctx.strokeStyle = 'rgba(90, 140, 190, 0.35)';
  mctx.strokeRect(0.5, 0.5, 219, 149);
  for (const body of sector.bodies) {
    mctx.fillStyle = body.charted ? '#8ff0c8' : body.color;
    mctx.beginPath(); mctx.arc(sx(body.x), sy(body.y), body.kind === 'gas' ? 6 : 4, 0, Math.PI * 2); mctx.fill();
  }
  if (sector.beacon.revealed) {
    mctx.fillStyle = sector.beacon.charted ? '#8ff0c8' : '#ffe27a';
    mctx.beginPath(); mctx.arc(sx(sector.beacon.x), sy(sector.beacon.y), 5, 0, Math.PI * 2); mctx.fill();
  }
  // The ship, gold and blinking, with a box for the camera's view.
  mctx.fillStyle = '#ffd76a';
  mctx.beginPath(); mctx.arc(sx(ship.x), sy(ship.y), 3.5, 0, Math.PI * 2); mctx.fill();
  mctx.strokeStyle = 'rgba(255, 215, 106, 0.5)';
  const vw = (1280 / 0.62 / SECTOR.width) * 220;
  const vh = (720 / 0.62 / SECTOR.height) * 150;
  mctx.strokeRect(sx(ship.x) - vw / 2, sy(ship.y) - vh / 2, vw, vh);
}
