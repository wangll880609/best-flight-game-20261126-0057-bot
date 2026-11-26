// Seeded random numbers for Skyline Courier.
//
// Every random choice in the game comes from a mulberry32 stream built from
// one integer seed, so the same seed always builds the same valley, the same
// ring course and the same weather. Nothing here reads Math.random().

// mulberry32: a small deterministic PRNG with a full 32-bit period.
export function makeRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Turn a short string into a stable 32-bit seed.
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// A value in [min, max) from a stream.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Pick one element of an array from a stream.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}

// Smooth interpolation helper used by the terrain ridges.
export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
