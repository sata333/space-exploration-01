// World generation for PERIHELION: one dying star, eight planets on
// concentric rings, two wandering ice comets, and the Heliopause Gate.
// Everything is built from a seed, so the same seed always yields the
// same sector. Planet types, scan rewards and colours live here.

import { mulberry32, pickOne, range, romanNumeral } from './random.js';

// The sector is a wedge of space around a dying red giant at the origin.
export const STAR_RADIUS = 520;
export const GATE_DISTANCE = 8000;
export const GATE_CAPTURE_RADIUS = 170;
export const CORONA_START = 1000;
export const CORONA_END_TIME = 420; // 7:00 — the corona swallows the gate
export const SCANS_TO_UNLOCK_GATE = 6;

// Corona advance in world units per second, in three escalating stages.
export function coronaRadiusAt(elapsedSeconds) {
  const t = Math.max(0, elapsedSeconds);
  if (t <= 120) return CORONA_START + 12 * t;
  if (t <= 270) return CORONA_START + 12 * 120 + 16 * (t - 120);
  return CORONA_START + 12 * 120 + 16 * 150 + 21 * (t - 270);
}

// Planet archetypes: what a scan is worth and what it gives the pilot.
export const PLANET_TYPES = {
  cinder: {
    label: 'Cinder-Husk',
    data: 300,
    scanSeconds: 6,
    blurb: 'Tidally locked iron-slag world, blistered by the dying star.',
    payoff: 'Revealed a Graviton Rift — a free slingshot corridor.',
  },
  cryo: {
    label: 'Cryo-Skerry',
    data: 150,
    scanSeconds: 6,
    blurb: 'Fractured ammonia-ice dwarf trailing frost plumes.',
    payoff: 'Magnetic scoop filled the tanks: +40 fuel.',
  },
  relic: {
    label: 'Relic-Monolith',
    data: 250,
    scanSeconds: 6,
    blurb: 'Dead precursor relay station circling a barren moon.',
    payoff: 'Decrypted a transit ping — a Drift-Barge is marked.',
  },
  miasma: {
    label: 'Miasma-Titan',
    data: 400,
    scanSeconds: 8,
    blurb: 'Banded gas giant with a deep gravity well and dusty rings.',
    payoff: 'Nav-computer calibrated — slingshots pay out more.',
  },
  umbral: {
    label: 'Umbral-Shatter',
    data: 700,
    scanSeconds: 8,
    blurb: 'Rogue dark-matter dwarf, core pulsing with unstable gravity.',
    payoff: 'High-priority telemetry logged. The Ephemeris glows.',
  },
};

const CATALOG_NAMES = [
  'KESTREL', 'BRINE', 'OBELISK', 'VESPER', 'NYX',
  'HALCYON', 'MERIDIAN', 'SOLACE',
];

// The fixed eight-ring layout: which archetype lives on each ring.
const RING_TYPES = [
  'cinder', 'cryo', 'relic', 'miasma',
  'cryo', 'miasma', 'relic', 'umbral',
];

const RING_COLORS = {
  cinder: ['#c96a2e', '#8f3b1d', '#e8a04c'],
  cryo: ['#9fd8e8', '#5f9fb8', '#d8f2fa'],
  relic: ['#b8b0a4', '#7d7468', '#d8d2c4'],
  miasma: ['#d8b25e', '#a87e35', '#f0d48a'],
  umbral: ['#6a5a9e', '#3a2f5e', '#9a8ad0'],
};

// Build the whole sector from a seed. Planets drift slowly along their
// rings; the wedge spans -52 to +52 degrees around the +x axis.
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const planets = RING_TYPES.map((type, i) => {
    const ring = i + 1;
    const orbitRadius = 1600 + i * 800;
    const angle = range(rng, -0.9, 0.9);
    const baseRadius = type === 'miasma' ? range(rng, 150, 190)
      : type === 'umbral' ? range(rng, 95, 115)
      : range(rng, 70, 110);
    const typeDef = PLANET_TYPES[type];
    return {
      id: i,
      name: `${CATALOG_NAMES[i]}-${romanNumeral(i + 1)}`,
      type,
      typeLabel: typeDef.label,
      ring,
      orbitRadius,
      angle,
      angularSpeed: range(rng, 0.004, 0.009) * (rng() < 0.5 ? 1 : -1),
      radius: baseRadius,
      colors: RING_COLORS[type],
      seedOffset: rng() * Math.PI * 2,
      scanned: false,
      scanProgress: 0,
      scanSeconds: typeDef.scanSeconds,
      dataValue: ring >= 6 && type === 'miasma' ? 550 : typeDef.data,
      blurb: typeDef.blurb,
      payoff: typeDef.payoff,
      slingshotPaid: false,
      cleanLock: true,
    };
  });

  // Two ice comets crossing the mid system; scanning a tail siphons fuel.
  const comets = [0, 1].map((i) => ({
    id: i,
    x: range(rng, 3200, 5200),
    y: (i === 0 ? -1 : 1) * range(rng, 900, 1600),
    vx: range(rng, -26, -14),
    vy: (i === 0 ? 1 : -1) * range(rng, 6, 14),
    radius: 26,
    siphoned: 0,
    siphonCap: 25,
  }));

  const gateAngle = range(rng, -0.35, 0.35);
  const gate = {
    x: Math.cos(gateAngle) * GATE_DISTANCE,
    y: Math.sin(gateAngle) * GATE_DISTANCE,
    angle: gateAngle,
    unlocked: false,
  };

  return {
    seed,
    starRadius: STAR_RADIUS,
    planets,
    comets,
    gate,
    // Hidden sites, revealed by discoveries mid-flight.
    rift: null,
    barge: null,
  };
}

// Advance the sector's slow motion: planets drift on their rings and
// comets coast across the mid system.
export function stepWorld(world, dt) {
  for (const planet of world.planets) {
    planet.angle += planet.angularSpeed * dt;
  }
  for (const comet of world.comets) {
    comet.x += comet.vx * dt;
    comet.y += comet.vy * dt;
    if (comet.x < 2600 || comet.y < -2200 || comet.y > 2200) {
      comet.vx = -comet.vx;
      comet.vy = -comet.vy;
    }
  }
}

// Cartesian position of a planet from its ring and angle.
export function planetPosition(planet) {
  return {
    x: Math.cos(planet.angle) * planet.orbitRadius,
    y: Math.sin(planet.angle) * planet.orbitRadius,
  };
}

// Which band a distance from the star falls in, for sail strength.
export function bandAt(distanceFromStar) {
  if (distanceFromStar < 3200) return 'inner';
  if (distanceFromStar < 5600) return 'mid';
  return 'outer';
}
