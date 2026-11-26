// Terrain, runway and ring course for Skyline Courier.
//
// The world is a long valley: the aircraft flies forward along +z, the
// ground falls away below it, ridges roll past on both sides, and a runway
// strip waits at the far end. Everything is generated from one seed, so a
// screenshot taken with ?seed=1 always shows the same valley.
//
// Coordinates: x is lateral (metres from the valley centre line), y is
// altitude above sea level, z is distance flown. The camera sits a little
// behind and above the aircraft and looks forward along +z.

import { makeRandom, range } from './random.js';

// How far ahead the renderer draws the world.
export const VIEW_DISTANCE = 5200;
// Valley floor and the height of the runway threshold.
export const GROUND_Y = 0;
export const RUNWAY_Z = 4800;
export const RUNWAY_HALF_WIDTH = 26;

// One ridge line: a row of peaks at a fixed depth, drawn as a silhouette.
export function makeRidge(rng, depth, baseHeight, peakHeight, count) {
  const peaks = [];
  for (let i = 0; i < count; i++) {
    peaks.push({
      x: range(rng, -2600, 2600),
      height: baseHeight + rng() * peakHeight,
      width: range(rng, 500, 1500),
    });
  }
  peaks.sort((a, b) => a.x - b.x);
  return { depth, peaks };
}

// Build the whole valley: three ridge layers, a runway and a ring course.
export function makeValley(seed) {
  const rng = makeRandom(seed);
  const ridges = [
    makeRidge(rng, 1500, 420, 320, 9),
    makeRidge(rng, 3000, 560, 420, 11),
    makeRidge(rng, 4600, 720, 520, 13),
  ];
  // Rolling hills on the valley floor, left and right of the flight line.
  const hills = [];
  for (let i = 0; i < 46; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    hills.push({
      x: side * range(rng, 180, 1500),
      z: range(rng, 200, VIEW_DISTANCE),
      radius: range(rng, 120, 420),
      height: range(rng, 26, 120),
      trees: Math.floor(range(rng, 3, 14)),
    });
  }
  hills.sort((a, b) => b.z - a.z);
  // Lakes: flat blue ellipses on the floor, for a recognisable landmark.
  const lakes = [];
  for (let i = 0; i < 4; i++) {
    lakes.push({
      x: range(rng, -900, 900),
      z: range(rng, 700, 4400),
      rx: range(rng, 160, 320),
      rz: range(rng, 90, 180),
    });
  }
  // The ring course: five glowing rings strung along the flight line.
  const rings = [];
  const ringZ = [900, 1650, 2400, 3150, 3900];
  for (let i = 0; i < ringZ.length; i++) {
    rings.push({
      x: Math.sin(i * 1.7) * 190,
      y: 190 + ((i * 137) % 260),
      z: ringZ[i],
      radius: 46,
      passed: false,
    });
  }
  // Clouds: soft billboards drifting high above the valley.
  const clouds = [];
  for (let i = 0; i < 18; i++) {
    clouds.push({
      x: range(rng, -2400, 2400),
      y: range(rng, 620, 1050),
      z: range(rng, 300, VIEW_DISTANCE),
      scale: range(rng, 0.7, 1.9),
      speed: range(rng, 2, 7),
    });
  }
  return { ridges, hills, lakes, rings, clouds, seed };
}

// Project a world point into screen space from the camera.
// Returns { x, y, scale } where scale shrinks with distance; points behind
// the camera return null.
export function project(cam, point, focal, cx, horizonY) {
  const dz = point.z - cam.z;
  if (dz < 40) return null;
  const scale = focal / dz;
  const dx = point.x - cam.x;
  const dy = point.y - cam.y;
  return {
    x: cx + dx * scale,
    y: horizonY - dy * scale,
    scale,
  };
}

// Height of the valley floor at lateral position x (gentle bowl shape).
export function groundHeightAt(x) {
  const t = Math.min(1, Math.abs(x) / 1600);
  return GROUND_Y + t * t * 150;
}
