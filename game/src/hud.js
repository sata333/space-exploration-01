// HUD for PERIHELION: the DOM overlay that sits over the canvas — big
// resource figures, the corona countdown, the Celestial Log, discovery
// banners, and the title / victory / game-over screens.

import { drawMinimap } from './render.js';

const $ = (id) => document.getElementById(id);

export function buildHud() {
  document.body.insertAdjacentHTML('beforeend', `
    <div id="hud" class="hud" hidden>
      <div class="panel resources">
        <div class="res"><span class="label">FUEL</span><span id="fuel-value" class="big">100</span><span class="unit">/ 120</span></div>
        <div class="bar"><div id="fuel-bar" class="fill fuel"></div></div>
        <div class="res"><span class="label">SURVEY DATA</span><span id="data-value" class="big">0</span><span class="unit">pts</span></div>
        <div class="res"><span class="label">HULL HEAT</span><span id="heat-value" class="big">0%</span></div>
        <div class="bar"><div id="heat-bar" class="fill heat"></div></div>
        <div class="res small"><span class="label">CHARTED</span><span id="charted-value">0 / 8</span></div>
        <div class="res small"><span class="label">SAIL</span><span id="sail-value">OPEN</span></div>
      </div>
      <div class="panel corona">
        <div class="label">CORONA FRONT</div>
        <div class="big" id="corona-value">7:00</div>
        <div class="small" id="gate-value">Gate locked — chart 6 bodies</div>
      </div>
      <div class="panel logpanel">
        <div class="label" id="log-title">CELESTIAL LOG — SECTOR EPHEMERIS</div>
        <div id="log-list" class="loglist"></div>
      </div>
      <div class="panel minimap-panel"><div class="label">SYSTEM MAP</div><canvas id="minimap" width="230" height="140"></canvas></div>
      <div id="banner" class="banner" hidden></div>
      <div class="panel keys">W/S thrust · brake &nbsp; A/D turn &nbsp; SHIFT boost &nbsp; SPACE sail &nbsp; LMB scan &nbsp; RMB zoom &nbsp; TAB log &nbsp; R restart</div>
      <div id="toast" class="toast" hidden></div>
    </div>
    <div id="screen" class="screen"></div>
  `);
}

function formatTime(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function updateHud(state) {
  const hud = $('hud');
  if (state.phase === 'title') {
    hud.hidden = true;
    return;
  }
  hud.hidden = false;

  $('fuel-value').textContent = Math.round(state.fuel);
  $('fuel-value').classList.toggle('low', state.fuel < 25);
  $('fuel-bar').style.width = `${(state.fuel / state.fuelMax) * 100}%`;
  $('data-value').textContent = state.data.toLocaleString('en-US');
  $('heat-value').textContent = `${Math.round(state.heat)}%`;
  $('heat-value').classList.toggle('hot', state.heat >= 60);
  $('heat-bar').style.width = `${state.heat}%`;
  $('heat-bar').classList.toggle('hot', state.heat >= 80);
  $('charted-value').textContent = `${state.stats.scans} / 8`;
  $('sail-value').textContent = state.ship.sailUnfurled ? 'OPEN' : 'FURLED';
  $('log-title').textContent = `CELESTIAL LOG — ${state.stats.scans}/8 CHARTED`;

  const minimap = $('minimap');
  if (minimap) drawMinimap(minimap.getContext('2d'), state);

  const secondsLeft = 420 - state.time;
  $('corona-value').textContent = formatTime(secondsLeft);
  $('corona-value').classList.toggle('urgent', secondsLeft < 90);
  $('gate-value').textContent = state.world.gate.unlocked
    ? 'Gate open — fly through it!'
    : `Gate locked — chart ${Math.max(0, 6 - state.stats.scans)} more bodies`;

  // Discovery banner.
  const banner = $('banner');
  if (state.banner && state.time < state.banner.until) {
    banner.hidden = false;
    banner.innerHTML = `<strong>${escapeHtml(state.banner.title)}</strong><span>${escapeHtml(state.banner.text)}</span>`;
  } else {
    banner.hidden = true;
  }

  // Celestial Log, newest first — show the latest five so the panel
  // never swallows the screen.
  const list = $('log-list');
  const html = state.log.slice(0, 5).map((entry) => `
    <div class="logentry">
      <div class="logtitle">${escapeHtml(entry.title)}</div>
      <div class="logdetail">${escapeHtml(entry.detail)}</div>
      <div class="logpayoff">${escapeHtml(entry.payoff)}</div>
    </div>`).join('');
  if (list.dataset.rendered !== html) {
    list.innerHTML = html || '<div class="logempty">No discoveries yet — aim the spectrometer at a planet and hold LMB.</div>';
    list.dataset.rendered = html;
  }
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// Title screen: the fiction, the goal, the controls.
export function showTitleScreen(onStart) {
  const screen = $('screen');
  screen.className = 'screen title';
  screen.innerHTML = `
    <div class="card">
      <div class="kicker">SECTOR EPHEMERIS · EXPEDITION 07</div>
      <h1>PERIHELION</h1>
      <p class="tagline">The star is dying. Chart its worlds before the corona takes them.</p>
      <p>Fly the solar-sail survey ship <b>ISV Lantern</b> through a dying star system.
      Scan <b>6 of 8 worlds</b> to unlock the Heliopause Gate, then escape through it
      before the corona front swallows the sector at <b>7:00</b>.</p>
      <ul>
        <li><b>W / S</b> thrust &amp; brake — <b>A / D</b> turn — <b>SHIFT</b> boost</li>
        <li><b>SPACE</b> furl the sail (free push, but less heat shield)</li>
        <li><b>Mouse + hold LMB</b> aim and fire the spectrometer scan</li>
        <li><b>RMB</b> zoom out &nbsp;·&nbsp; <b>TAB</b> log &nbsp;·&nbsp; <b>R</b> restart</li>
      </ul>
      <p class="hint">Cryo-Skerries refill your tanks. Relics mark hidden fuel.
      Miasma-Titans slingshot you for free. The Umbral-Shatter pays 700 data — if you dare.</p>
      <button id="start-button">LAUNCH EXPEDITION</button>
      <p class="hint small">Click, or press ENTER.</p>
    </div>`;
  $('start-button').addEventListener('click', onStart);
}

// Victory / defeat screen with the final score breakdown.
export function showEndScreen(state, onRestart) {
  const screen = $('screen');
  const won = state.phase === 'won';
  const secondsLeft = Math.max(0, Math.round(420 - state.time));
  const fuelBonus = Math.round(state.fuel) * 2;
  const timeBonus = won ? secondsLeft : 0;
  const total = state.data + (won ? fuelBonus + timeBonus : 0);
  const rank = !won ? '—' : total >= 3400 ? 'S' : total >= 2600 ? 'A' : total >= 2000 ? 'B' : 'C';
  screen.className = `screen ${won ? 'won' : 'lost'}`;
  screen.innerHTML = `
    <div class="card">
      <div class="kicker">${won ? 'EXPEDITION COMPLETE' : 'EXPEDITION LOST'}</div>
      <h1>${won ? 'GATE CROSSED' : 'SIGNAL LOST'}</h1>
      <p class="tagline">${escapeHtml(state.endReason || '')}</p>
      <div class="score">
        <div><span>Survey data</span><b>${state.data.toLocaleString('en-US')}</b></div>
        <div><span>Fuel bonus (+2 / unit)</span><b>${won ? fuelBonus : 0}</b></div>
        <div><span>Time bonus (+1 / sec left)</span><b>${timeBonus}</b></div>
        <div><span>Worlds charted</span><b>${state.stats.scans} / 8</b></div>
        <div><span>Slingshots</span><b>${state.stats.slingshots}</b></div>
        <div class="total"><span>FINAL SCORE</span><b>${total.toLocaleString('en-US')}${won ? ` · RANK ${rank}` : ''}</b></div>
      </div>
      <button id="restart-button">FLY AGAIN</button>
      <p class="hint small">Click, or press R.</p>
    </div>`;
  $('restart-button').addEventListener('click', onRestart);
}

export function hideScreen() {
  const screen = $('screen');
  screen.className = 'screen';
  screen.innerHTML = '';
}
