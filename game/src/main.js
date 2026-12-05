// PERIHELION — main loop and game state. Title → flying → victory or
// defeat, with the corona clock, the fuel budget and the Ephemeris
// driving every decision. `?shot=cover|discovery|risk|gate` freezes a
// lively mid-game frame so screenshots are real renders of this code.

import { createWorld, stepWorld, planetPosition, coronaRadiusAt, GATE_CAPTURE_RADIUS, SCANS_TO_UNLOCK_GATE } from './world.js';
import { createShip, stepShip, shipSpeed } from './physics.js';
import { stepScan, decayScans, stepRift, stepBarge, stepSlingshot, addLogEntry, aimAngle } from './scan.js';
import { makeCamera, updateCamera, drawWorld, makeStarfield } from './render.js';
import { createInput, bindInput, consumeEdgeFlags } from './input.js';
import { createAudio, unlockAudio, playScanTick, playDiscovery, playGateUnlock, playAlarm, playVictory, playDefeat, setThrustHum } from './audio.js';
import { buildHud, updateHud, showTitleScreen, showEndScreen, hideScreen } from './hud.js';

const FUEL_START = 90;
const FUEL_MAX = 120;
const SESSION_SECONDS = 420;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 20261205);
const shotMode = params.get('shot') || '';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

buildHud();
const input = createInput();
bindInput(input, canvas);
const audio = createAudio();
const camera = makeCamera();

let state = null;
let lastTick = 0;
let lastAlarm = 0;

// Debug handle for automated play-testing; harmless in normal play.
window.__perihelion = { get state() { return state; }, startGame };

function newState() {
  const world = createWorld(seed);
  return {
    seed,
    time: 0,
    phase: 'title',
    world,
    ship: createShip(),
    starfield: makeStarfield(seed),
    fuel: FUEL_START,
    fuelMax: FUEL_MAX,
    data: 0,
    heat: 0,
    coronaRadius: coronaRadiusAt(0),
    log: [],
    scan: { active: false, target: null },
    scanAim: 0.3,
    banner: null,
    stats: { scans: 0, slingshots: 0, cleanLocks: 0, navCalibrated: false },
    endReason: '',
    frozen: false,
  };
}

function startGame() {
  state = newState();
  state.phase = 'playing';
  hideScreen();
  unlockAudio(audio);
  updateHud(state);
}

function endGame(won, reason) {
  state.phase = won ? 'won' : 'lost';
  state.endReason = reason;
  setThrustHum(audio, false);
  if (won) playVictory(audio);
  else playDefeat(audio);
  showEndScreen(state, startGame);
  updateHud(state);
}

// Mark a planet charted and write its log entry, as a scan would.
function chartPlanet(state, planet) {
  planet.scanned = true;
  planet.scanProgress = 1;
  state.data += planet.dataValue;
  state.stats.scans += 1;
  addLogEntry(
    state,
    `${planet.name} — ${planet.typeLabel}`,
    planet.blurb,
    `+${planet.dataValue} survey data. ${planet.payoff}`,
  );
  if (planet.type === 'cryo') {
    state.fuel = Math.min(state.fuelMax, state.fuel + 40);
  }
}

// Deterministic mid-game frames for screenshots. The world is the same
// seeded sector; only the ship, the clock and the log are staged.
function applyShotState(mode) {
  state.phase = 'playing';
  state.frozen = true;
  hideScreen();
  const world = state.world;

  if (mode === 'cover') {
    // Mid-expedition decision: three worlds charted, fuel half gone,
    // heat climbing, a Graviton Rift glowing ahead of the ship.
    state.time = 165;
    state.coronaRadius = coronaRadiusAt(165);
    chartPlanet(state, world.planets[0]); // KESTREL-I Cinder-Husk
    chartPlanet(state, world.planets[1]); // BRINE-II Cryo-Skerry
    chartPlanet(state, world.planets[2]); // OBELISK-III Relic-Monolith
    state.fuel = 48;
    state.heat = 28;
    state.data = 800; // keep the figure round for the frame
    const target = planetPosition(world.planets[3]); // VESPER-IV Miasma-Titan
    state.ship.x = target.x - 420;
    state.ship.y = target.y + 280;
    state.ship.vx = 90;
    state.ship.vy = -30;
    state.ship.angle = -0.2;
    state.ship.sailUnfurled = true;
    state.ship.thrusting = true;
    state.ship.trail = [];
    for (let i = 0; i < 40; i++) {
      state.ship.trail.push({
        x: state.ship.x - i * 11,
        y: state.ship.y + i * 4.2 + Math.sin(i * 0.5) * 6,
      });
    }
    state.scanAim = aimAngle(state.ship, target.x, target.y);
    // The Rift the Cinder-Husk revealed, placed in-frame to the left.
    world.rift = { x: state.ship.x - 650, y: state.ship.y - 180, radius: 300 };
  } else if (mode === 'discovery') {
    // The moment a scan lands: NYX-V fully charted, the payoff banner
    // up, and the Drift-Barge the Relic revealed glowing in-frame.
    state.time = 150;
    state.coronaRadius = coronaRadiusAt(150);
    chartPlanet(state, world.planets[0]);
    chartPlanet(state, world.planets[1]);
    chartPlanet(state, world.planets[2]);
    chartPlanet(state, world.planets[4]); // NYX-V Cryo-Skerry
    state.fuel = 55;
    state.heat = 15;
    state.data = 950;
    const target = planetPosition(world.planets[4]);
    // Ship to the right of the planet, so the charted world sits
    // centre-left, clear of the log panel.
    state.ship.x = target.x + 330;
    state.ship.y = target.y + 120;
    state.ship.vx = -12;
    state.ship.vy = 6;
    state.ship.angle = Math.PI - 0.35;
    state.scanAim = aimAngle(state.ship, target.x, target.y);
    state.banner = {
      title: 'DISCOVERY — NYX-V',
      text: 'Cryo-Skerry charted. +150 data · scoop +40 fuel · clean lock +50.',
      until: Infinity,
    };
    // The Drift-Barge the Relic marked, placed in-frame upper-left.
    world.barge = { x: state.ship.x - 150, y: state.ship.y - 300, radius: 60, collected: false };
  } else if (mode === 'risk') {
    // Low fuel, high heat, corona on the heels: the Rift or a
    // slingshot is the only way out now.
    state.time = 300;
    state.coronaRadius = coronaRadiusAt(300);
    chartPlanet(state, world.planets[0]);
    chartPlanet(state, world.planets[1]);
    chartPlanet(state, world.planets[2]);
    chartPlanet(state, world.planets[3]);
    chartPlanet(state, world.planets[4]);
    state.fuel = 18;
    state.heat = 62;
    state.data = 1400;
    const target = planetPosition(world.planets[5]); // HALCYON-VI Miasma-Titan
    // Ship to the right of the planet, so the charted world sits
    // centre-left, clear of the log panel.
    state.ship.x = target.x + 380;
    state.ship.y = target.y + 150;
    state.ship.vx = -120;
    state.ship.vy = -40;
    state.ship.angle = Math.PI + 0.25;
    state.ship.sailUnfurled = false; // furled: heat shield up
    state.ship.thrusting = true;
    state.ship.trail = [];
    for (let i = 0; i < 40; i++) {
      state.ship.trail.push({
        x: state.ship.x + i * 11,
        y: state.ship.y + i * 4.0,
      });
    }
    state.scanAim = aimAngle(state.ship, target.x, target.y);
    world.rift = { x: state.ship.x + 600, y: state.ship.y + 430, radius: 300 };
    state.banner = {
      title: 'HULL HEAT 62% — FUEL 18',
      text: 'Sail furled to cool. Ride the Rift or slingshot — no fuel to waste.',
      until: Infinity,
    };
  } else if (mode === 'gate') {
    // Ephemeris complete, gate unlocked, burning for the exit on
    // fumes with 45 seconds left.
    state.time = 375;
    state.coronaRadius = coronaRadiusAt(375);
    for (let i = 0; i < 6; i++) chartPlanet(state, world.planets[i]);
    world.gate.unlocked = true;
    state.fuel = 16;
    state.heat = 45;
    state.data = 1950;
    // Ship up-left of the gate, so the gate sits lower-right, clear
    // of the log panel, burning straight into it.
    state.ship.x = world.gate.x - 150;
    state.ship.y = world.gate.y - 250;
    state.ship.vx = 90;
    state.ship.vy = 150;
    state.ship.angle = Math.atan2(250, 150);
    state.ship.sailUnfurled = true;
    state.ship.thrusting = true;
    state.ship.trail = [];
    for (let i = 0; i < 40; i++) {
      state.ship.trail.push({
        x: state.ship.x - i * 7,
        y: state.ship.y - i * 12,
      });
    }
    addLogEntry(state, 'HELIOPAUSE GATE UNLOCKED', 'Ephemeris complete — jump harmonics received.', 'Fly through the gate before the corona takes it.');
    state.banner = {
      title: 'GATE UNLOCKED',
      text: 'Six bodies charted. Burn for the Heliopause Gate!',
      until: Infinity,
    };
  }
  updateCamera(camera, state.ship, canvas.width, canvas.height, false);
  updateHud(state);
}

function frame(now) {
  const dt = 0.016;
  // Phase-level keys work on every screen, not just while flying.
  const edges = consumeEdgeFlags(input);
  if (edges.start && state.phase === 'title') startGame();
  else if (edges.restart && (state.phase === 'won' || state.phase === 'lost')) startGame();
  if (state && state.phase === 'playing' && !state.frozen) {
    stepPlaying(dt, edges);
  }
  if (state) {
    updateCamera(camera, state.ship, canvas.width, canvas.height, input.zoomHeld);
    drawWorld(ctx, state, camera, canvas.width, canvas.height);
    updateHud(state);
  }
  requestAnimationFrame(frame);
}

function stepPlaying(dt, edges) {
  state.time += dt;
  state.coronaRadius = coronaRadiusAt(state.time);
  stepWorld(state.world, dt);

  if (edges.sailToggle) state.ship.sailUnfurled = !state.ship.sailUnfurled;
  if (edges.restart) {
    startGame();
    return;
  }
  if (edges.logToggle) {
    document.body.classList.toggle('log-focus');
  }

  // Mouse aim, in world coordinates.
  const aimX = camera.x + input.mouseX / camera.scale;
  const aimY = camera.y + input.mouseY / camera.scale;
  state.scanAim = aimAngle(state.ship, aimX, aimY);

  const scansBefore = state.stats.scans;
  stepShip(state, input, dt);
  if (state.phase !== 'playing') {
    endGame(false, state.endReason);
    return;
  }
  const scanned = stepScan(state, state.scanAim, input.scanHeld, dt);
  decayScans(state, dt);
  stepRift(state, dt);
  stepBarge(state);
  stepSlingshot(state, dt);
  setThrustHum(audio, state.ship.thrusting);

  if (scanned && state.time - lastTick > 0.25) {
    lastTick = state.time;
    playScanTick(audio);
  }
  if (state.stats.scans > scansBefore) {
    playDiscovery(audio);
    if (state.world.gate.unlocked) playGateUnlock(audio);
  }
  if (state.heat >= 80 && state.time - lastAlarm > 2) {
    lastAlarm = state.time;
    playAlarm(audio);
  }

  // Win: through the unlocked gate.
  const gate = state.world.gate;
  const gateDistance = Math.hypot(gate.x - state.ship.x, gate.y - state.ship.y);
  if (gate.unlocked && gateDistance < GATE_CAPTURE_RADIUS) {
    endGame(true, 'ISV Lantern crossed the Heliopause Gate with the Ephemeris complete. The sector is charted — the crew goes home.');
    return;
  }
  // Lose: the corona swallows the gate at 7:00.
  if (state.time >= SESSION_SECONDS) {
    endGame(false, 'The corona front swallowed the Heliopause Gate at 7:00. The sector is ash.');
  }
}

// Boot.
state = newState();
if (shotMode === 'cover' || shotMode === 'discovery' || shotMode === 'risk' || shotMode === 'gate') {
  applyShotState(shotMode);
} else {
  showTitleScreen(startGame);
}
requestAnimationFrame(frame);
