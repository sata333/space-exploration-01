// Spectrometer scanning for PERIHELION: aim the beam with the mouse,
// hold the trigger, and a planet within range and inside the cone fills
// its scan ring. A completed scan writes a discovery to the Ephemeris,
// pays out survey data, and can reveal a hidden site that changes the
// next leg of the route.

import { planetPosition } from './world.js';

export const SCAN_RANGE = 620;
export const SCAN_CONE_HALF_ANGLE = 0.42; // radians either side of aim
export const SCAN_FUEL_PER_SECOND = 2.0;
export const SCAN_DECAY_PER_SECOND = 0.5;

// Aim the spectrometer at a world point. Returns the angle to aim at.
export function aimAngle(ship, targetX, targetY) {
  return Math.atan2(targetY - ship.y, targetX - ship.x);
}

function angleDifference(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Is the beam touching this body? Range plus cone check.
export function beamHitsBody(ship, aim, bodyX, bodyY, bodyRadius) {
  const dx = bodyX - ship.x;
  const dy = bodyY - ship.y;
  const d = Math.hypot(dx, dy);
  if (d > SCAN_RANGE + bodyRadius) return false;
  const toBody = Math.atan2(dy, dx);
  const spread = Math.abs(angleDifference(toBody, aim));
  const slack = Math.atan2(bodyRadius, Math.max(d, 1));
  return spread < SCAN_CONE_HALF_ANGLE + slack;
}

// One scan step while the trigger is held. Mutates scan progress, fuel,
// and the discovery log; returns the body currently being scanned, if any.
export function stepScan(state, aim, triggerHeld, dt) {
  const ship = state.ship;
  state.scan.active = false;
  state.scan.target = null;

  // A hot spectrometer locks out until the hull cools.
  if (state.heat >= 80) return null;
  if (!triggerHeld || state.fuel <= 0) return null;

  // Comets first: their tails siphon fuel instead of survey data.
  for (const comet of state.world.comets) {
    if (comet.siphoned >= comet.siphonCap) continue;
    if (!beamHitsBody(ship, aim, comet.x, comet.y, comet.radius)) continue;
    const take = Math.min(5 * dt, comet.siphonCap - comet.siphoned);
    comet.siphoned += take;
    state.fuel = Math.min(state.fuelMax, state.fuel + take);
    state.scan.active = true;
    state.scan.target = { kind: 'comet', ref: comet };
    if (comet.siphoned >= comet.siphonCap) {
      addLogEntry(state, 'COMET TAIL SIPHONED', 'Ice comet drained dry.', '+25 fuel banked from the tail.');
    }
    return state.scan.target;
  }

  // Then planets: the beam fills the scan ring.
  for (const planet of state.world.planets) {
    if (planet.scanned) continue;
    const pos = planetPosition(planet);
    if (!beamHitsBody(ship, aim, pos.x, pos.y, planet.radius)) continue;
    state.scan.active = true;
    state.scan.target = { kind: 'planet', ref: planet };
    state.fuel = Math.max(0, state.fuel - SCAN_FUEL_PER_SECOND * dt);
    planet.scanProgress += dt / planet.scanSeconds;
    if (planet.scanProgress >= 1) {
      completeScan(state, planet);
    }
    return state.scan.target;
  }
  return null;
}

// Decay the scan rings of planets the beam has left.
export function decayScans(state, dt) {
  for (const planet of state.world.planets) {
    if (planet.scanned) continue;
    if (state.scan.target && state.scan.target.kind === 'planet'
      && state.scan.target.ref === planet) continue;
    if (planet.scanProgress > 0) {
      planet.scanProgress = Math.max(0, planet.scanProgress - SCAN_DECAY_PER_SECOND * dt);
      if (planet.scanProgress === 0) planet.cleanLock = true;
    }
  }
}

// A scan that finished without ever breaking the beam earns a bonus.
export function completeScan(state, planet) {
  planet.scanned = true;
  planet.scanProgress = 1;
  state.data += planet.dataValue;
  state.stats.scans += 1;
  if (planet.cleanLock) {
    state.data += 50;
    state.stats.cleanLocks += 1;
  }
  const cleanNote = planet.cleanLock ? ' Clean lock: +50.' : '';
  addLogEntry(
    state,
    `${planet.name} — ${planet.typeLabel}`,
    planet.blurb,
    `+${planet.dataValue} survey data.${cleanNote} ${planet.payoff}`,
  );
  state.banner = {
    title: `DISCOVERY — ${planet.name}`,
    text: `${planet.typeLabel} charted. +${planet.dataValue} data.${cleanNote}`,
    until: state.time + 4,
  };

  // Discovery payoffs that change the next move.
  if (planet.type === 'cryo') {
    state.fuel = Math.min(state.fuelMax, state.fuel + 40);
  }
  if (planet.type === 'cinder') {
    revealRift(state);
  }
  if (planet.type === 'relic') {
    revealBarge(state);
  }
  if (planet.type === 'miasma') {
    state.stats.navCalibrated = true;
  }

  // Six charted bodies unlock the gate.
  if (state.stats.scans >= 6 && !state.world.gate.unlocked) {
    state.world.gate.unlocked = true;
    addLogEntry(state, 'HELIOPAUSE GATE UNLOCKED', 'Ephemeris complete — jump harmonics received.', 'Fly through the gate before the corona takes it.');
    state.banner = {
      title: 'GATE UNLOCKED',
      text: 'Six bodies charted. Burn for the Heliopause Gate!',
      until: state.time + 5,
    };
  }
}

// The Graviton Rift: a free slingshot corridor revealed by a Cinder-Husk.
function revealRift(state) {
  if (state.world.rift) return;
  const angle = 0.25;
  state.world.rift = {
    x: Math.cos(angle) * 4400,
    y: Math.sin(angle) * 4400,
    radius: 320,
  };
  addLogEntry(state, 'GRAVITON RIFT MARKED', 'An unmapped shear corridor, Ring 4-North.', 'Fly through it for a free outward fling.');
}

// The Drift-Barge: a derelict fuel tender revealed by a Relic-Monolith.
function revealBarge(state) {
  if (state.world.barge) return;
  const angle = -0.55;
  state.world.barge = {
    x: Math.cos(angle) * 5600,
    y: Math.sin(angle) * 5600,
    radius: 60,
    collected: false,
  };
  addLogEntry(state, 'DRIFT-BARGE MARKED', 'Derelict fuel tender adrift, Ring 6-South.', 'Close within 120u to dock and take +50 fuel.');
}

// Flying through the rift flings the ship outward for free.
export function stepRift(state, dt) {
  const rift = state.world.rift;
  if (!rift) return;
  const ship = state.ship;
  const d = Math.hypot(rift.x - ship.x, rift.y - ship.y);
  if (d < rift.radius) {
    const outward = Math.atan2(ship.y, ship.x);
    ship.vx += Math.cos(outward) * 260 * dt;
    ship.vy += Math.sin(outward) * 260 * dt;
  }
}

// Docking with the barge takes its fuel.
export function stepBarge(state) {
  const barge = state.world.barge;
  if (!barge || barge.collected) return;
  const ship = state.ship;
  const d = Math.hypot(barge.x - ship.x, barge.y - ship.y);
  if (d < 120) {
    barge.collected = true;
    state.fuel = Math.min(state.fuelMax, state.fuel + 50);
    addLogEntry(state, 'DRIFT-BARGE DOCKED', 'Fuel tender cracked open.', '+50 fuel. Tanks topped up.');
    state.banner = { title: 'FUEL +50', text: 'Drift-Barge docked.', until: state.time + 3 };
  }
}

// Track gravity-well entries and exits to pay the slingshot bonus.
export function stepSlingshot(state, dt) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  for (const planet of state.world.planets) {
    const pos = planetPosition(planet);
    const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
    const well = planet.radius * 2.5;
    if (d < well && !planet.wellEntrySpeed) {
      planet.wellEntrySpeed = speed;
      planet.wellThrustUsed = ship.thrusting;
    }
    if (d >= well && planet.wellEntrySpeed) {
      if (!planet.wellThrustUsed && !ship.thrusting
        && speed > planet.wellEntrySpeed + 60 && !planet.slingshotPaid) {
        planet.slingshotPaid = true;
        state.data += 75;
        state.stats.slingshots += 1;
        addLogEntry(state, 'TRUE SLINGSHOT', `Whipped around ${planet.name} on gravity alone.`, '+75 data. Free velocity, no fuel burned.');
      }
      planet.wellEntrySpeed = 0;
    }
    if (ship.thrusting) planet.wellThrustUsed = true;
  }
}

// Append one entry to the Celestial Log (newest first, capped at 8).
export function addLogEntry(state, title, detail, payoff) {
  state.log.unshift({ time: state.time, title, detail, payoff });
  if (state.log.length > 8) state.log.pop();
}
