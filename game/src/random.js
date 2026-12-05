// Seeded random numbers for PERIHELION, so every run of the same seed
// builds the same star system and the same screenshots stay reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick one element of an array with a seeded random function.
export function pickOne(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

// A number in [min, max) from a seeded random function.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Roman numerals for catalog names (I .. XII).
export function romanNumeral(n) {
  const table = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let out = '';
  let rest = n;
  for (const [value, glyph] of table) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}
