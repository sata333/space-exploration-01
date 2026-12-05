// Flight physics for PERIHELION: Newtonian thrust and drift, gravity
// wells around planets, free solar-sail push away from the star, and
// hull heat from the corona and the Cinder-Husk. Fuel is the currency
// every maneuver spends.

import { bandAt, planetPosition } from './world.js';

export const SHIP_RADIUS = 14;
export const MAIN_THRUST = 95; // world units / s^2
export const RETRO_THRUST = 60;
export const BOOST_MULTIPLIER = 1.9;
export const TURN_RATE = 2.8; // radians / s
export const FUEL_BURN_MAIN = 4.0; // fuel / s
export const FUEL_BURN_RETRO = 3.5;
export const FUEL_BURN_BOOST = 10.0;
export const FUEL_BURN_TURN = 0.4;
export const SAIL_PUSH = { inner: 30, mid: 15, outer: 6 };

// Heat gained while the sail is furled is cut by 40%: the sail doubles
// as a thermal shield when you need to fly hot.
function addHeat(state, amount) {
  const factor = state.ship.sailUnfurled ? 1 : 0.6;
  state.heat = Math.min(100, state.heat + amount * factor);
}

export function createShip() {
  return {
    x: 1350,
    y: 260,
    vx: 0,
    vy: 0,
    angle: 0.15,
    sailUnfurled: true,
    thrusting: false,
    boosting: false,
    trail: [],
  };
}

// One physics step. `input` carries the held keys; `state` carries fuel,
// heat and the world. Returns nothing — it mutates the ship and state.
export function stepShip(state, input, dt) {
  const ship = state.ship;
  const starDistance = Math.hypot(ship.x, ship.y);
  let ax = 0;
  let ay = 0;

  // Solar sail: free push straight away from the star, weaker far out.
  if (ship.sailUnfurled) {
    const push = SAIL_PUSH[bandAt(starDistance)];
    ax += (ship.x / starDistance) * push;
    ay += (ship.y / starDistance) * push;
  }

  // Rotation burns a trickle of fuel; thrust burns a lot.
  const turning = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  if (turning !== 0 && state.fuel > 0) {
    ship.angle += turning * TURN_RATE * dt;
    state.fuel = Math.max(0, state.fuel - FUEL_BURN_TURN * dt);
  }

  const boost = input.boost && state.fuel > 0;
  const thrust = (input.thrust ? 1 : 0) - (input.retro ? 1 : 0);
  ship.thrusting = false;
  ship.boosting = false;
  if (thrust !== 0 && state.fuel > 0) {
    const power = (thrust > 0 ? MAIN_THRUST : RETRO_THRUST)
      * (boost && thrust > 0 ? BOOST_MULTIPLIER : 1);
    ax += Math.cos(ship.angle) * power * thrust;
    ay += Math.sin(ship.angle) * power * thrust;
    const burn = boost && thrust > 0 ? FUEL_BURN_BOOST
      : thrust > 0 ? FUEL_BURN_MAIN : FUEL_BURN_RETRO;
    state.fuel = Math.max(0, state.fuel - burn * dt);
    ship.thrusting = true;
    ship.boosting = boost && thrust > 0;
  }

  // Gravity wells: every planet bends the ship's path. Close passes
  // slingshot for free; grazing the shear zone heats the hull.
  for (const planet of state.world.planets) {
    const pos = planetPosition(planet);
    const dx = pos.x - ship.x;
    const dy = pos.y - ship.y;
    const d = Math.hypot(dx, dy);
    const well = planet.radius * 2.5;
    if (d < well && d > planet.radius) {
      const strength = Math.min(42, (planet.radius * planet.radius * 0.55) / (d * d) * 60);
      ax += (dx / d) * strength;
      ay += (dy / d) * strength;
    }
    if (d < planet.radius * 1.25 && d > planet.radius) {
      addHeat(state, 12 * dt);
    }
    // Solid impact.
    if (d < planet.radius + SHIP_RADIUS * 0.6) {
      state.phase = 'lost';
      state.endReason = `Hull shattered against ${planet.name} (${planet.typeLabel}).`;
    }
  }

  // The dying star itself is a wall of fire.
  if (starDistance < 560) {
    addHeat(state, 60 * dt);
  }

  ship.vx += ax * dt;
  ship.vy += ay * dt;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Exhaust trail for the visible drift: newest point first, capped.
  ship.trail.unshift({ x: ship.x, y: ship.y });
  if (ship.trail.length > 46) ship.trail.pop();

  // Heat: radiates away in cool space, climbs near the corona wall.
  // Distance ahead of the corona wall: negative means inside the fire.
  const coronaGap = starDistance - state.coronaRadius;
  if (coronaGap < 0) {
    addHeat(state, 35 * dt);
  } else if (coronaGap < 600) {
    const closeness = 1 - coronaGap / 600;
    addHeat(state, (4 + 11 * closeness) * dt);
  } else {
    state.heat = Math.max(0, state.heat - 8 * dt);
  }

  // Cinder-Husk heat aura.
  for (const planet of state.world.planets) {
    if (planet.type !== 'cinder' || planet.scanned) continue;
    const pos = planetPosition(planet);
    const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
    if (d < 450) addHeat(state, 6 * dt);
  }

  if (state.heat >= 100 && state.phase === 'playing') {
    state.phase = 'lost';
    state.endReason = 'Hull heat hit 100% — the ship cooked in the corona.';
  }
}

// Speed of the ship, for HUD and slingshot detection.
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}
