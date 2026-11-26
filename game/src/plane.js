// Flight model and the chase-view aircraft for Skyline Courier.
//
// The aircraft is a small courier jet. Its state is position (x lateral, y
// altitude, z distance flown), heading, pitch and roll, plus throttle, fuel
// and hull. The model is deliberately forgiving: lift grows with speed, the
// nose follows the pitch input, and banking turns the heading, so throttle
// and turn discipline are what a good sortie is made of.

import { groundHeightAt } from './terrain.js';

// Limits the model enforces, in game units.
export const LIMITS = {
  minSpeed: 42,
  maxSpeed: 148,
  maxAltitude: 980,
  cruiseSpeed: 92,
  fuelBurn: 0.55, // fuel units per second at full throttle
  tankSize: 100,
};

// A fresh aircraft sitting on the runway threshold, ready for takeoff.
export function makePlane() {
  return {
    x: 0,
    y: 4,
    z: 0,
    heading: 0, // radians, 0 = straight down the valley
    pitch: 0, // radians, positive = nose up
    roll: 0, // radians, positive = bank right
    speed: 0,
    throttle: 0.62,
    fuel: LIMITS.tankSize,
    hull: 100,
    onGround: true,
    flaps: 0,
  };
}

// One simulation step. input: { pitch, roll, throttle, brake } in [-1, 1].
// dt is seconds. Returns an event string: 'takeoff', 'ground-strike',
// 'stalled' or null.
export function stepPlane(plane, input, dt) {
  const prevSpeed = plane.speed;
  // Throttle moves the speed toward its target; drag grows with speed.
  plane.throttle = clamp(plane.throttle + input.throttle * dt * 0.55, 0, 1);
  const targetSpeed = LIMITS.minSpeed + plane.throttle * (LIMITS.maxSpeed - LIMITS.minSpeed);
  plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.55);
  if (input.brake > 0) plane.speed = Math.max(0, plane.speed - input.brake * 90 * dt);

  // Roll follows the stick, then bleeds back toward level flight.
  const rollTarget = clamp(input.roll, -1, 1) * 1.05;
  plane.roll += (rollTarget - plane.roll) * Math.min(1, dt * 3.2);
  // Banking turns the heading; the turn rate grows with the bank.
  plane.heading += -Math.sin(plane.roll) * dt * (0.28 + plane.speed / 320);
  // Pitch follows the stick, eased, and is capped by the airframe.
  const pitchTarget = clamp(input.pitch, -1, 1) * 0.42;
  plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, dt * 2.4);

  // Lift: below flying speed the aircraft stays glued to the runway.
  const flying = plane.speed > 58 || !plane.onGround;
  if (flying && plane.onGround && prevSpeed <= 58 && plane.speed > 58) {
    plane.onGround = false;
    plane.y = Math.max(plane.y, groundHeightAt(plane.x) + 6);
    return 'takeoff';
  }
  if (plane.onGround) {
    plane.y = groundHeightAt(plane.x) + 4;
    plane.pitch = 0;
  } else {
    // Climb rate follows pitch and speed; a slow nose-high attitude stalls.
    const climb = Math.sin(plane.pitch) * plane.speed * 0.92;
    plane.y += climb * dt;
    if (plane.speed < 52 && plane.pitch > 0.25) {
      plane.y -= (52 - plane.speed) * dt * 0.8;
      if (plane.y <= groundHeightAt(plane.x) + 4) {
        return 'stalled';
      }
    }
    plane.y = Math.min(plane.y, LIMITS.maxAltitude);
  }

  // Forward motion along the heading.
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.x += Math.sin(plane.heading) * plane.speed * dt * -1;
  plane.x = clamp(plane.x, -1500, 1500);

  // Fuel burns with throttle; an empty tank means gliding only.
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * LIMITS.fuelBurn * dt);
  if (plane.fuel <= 0 && plane.throttle > 0.15) plane.throttle = 0.15;

  // Ground strike while airborne: a hard hit damages the hull.
  if (!plane.onGround && plane.y <= groundHeightAt(plane.x) + 3) {
    plane.hull = Math.max(0, plane.hull - 34);
    plane.y = groundHeightAt(plane.x) + 4;
    plane.speed *= 0.55;
    plane.pitch = 0;
    return 'ground-strike';
  }
  return null;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Draw the courier jet from directly behind, banking with the roll and
// pitching with the climb. cx, cy is the centre of the fuselage on screen;
// size scales the whole drawing.
export function drawPlane(ctx, plane, cx, cy, size) {
  const bank = plane.roll;
  const s = size / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank * 0.55);
  // Engine glow: brighter with throttle.
  const glow = 0.25 + plane.throttle * 0.75;
  const flame = 26 * s * (0.7 + plane.throttle * 0.9);
  const grad = ctx.createRadialGradient(0, 14 * s, 2, 0, 20 * s, flame);
  grad.addColorStop(0, `rgba(255, 196, 90, ${0.85 * glow})`);
  grad.addColorStop(0.5, `rgba(255, 120, 40, ${0.45 * glow})`);
  grad.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 22 * s, 16 * s, flame, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail fin.
  ctx.fillStyle = '#c94f38';
  ctx.beginPath();
  ctx.moveTo(-7 * s, -26 * s);
  ctx.lineTo(0, -58 * s);
  ctx.lineTo(7 * s, -26 * s);
  ctx.closePath();
  ctx.fill();
  // Wings, swept back, with white tips and red navigation lights.
  ctx.fillStyle = '#e8e4da';
  ctx.beginPath();
  ctx.moveTo(-10 * s, -6 * s);
  ctx.lineTo(-78 * s, 26 * s);
  ctx.lineTo(-70 * s, 34 * s);
  ctx.lineTo(-8 * s, 14 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10 * s, -6 * s);
  ctx.lineTo(78 * s, 26 * s);
  ctx.lineTo(70 * s, 34 * s);
  ctx.lineTo(8 * s, 14 * s);
  ctx.closePath();
  ctx.fill();
  // Wingtip lights: red port, green starboard.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-76 * s, 29 * s, 3.4 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2fd35a';
  ctx.beginPath();
  ctx.arc(76 * s, 29 * s, 3.4 * s, 0, Math.PI * 2);
  ctx.fill();
  // Fuselage: a rounded courier jet body with a red cheatline.
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.moveTo(0, -46 * s);
  ctx.quadraticCurveTo(13 * s, -30 * s, 12 * s, 2 * s);
  ctx.quadraticCurveTo(11 * s, 22 * s, 0, 26 * s);
  ctx.quadraticCurveTo(-11 * s, 22 * s, -12 * s, 2 * s);
  ctx.quadraticCurveTo(-13 * s, -30 * s, 0, -46 * s);
  ctx.fill();
  ctx.fillStyle = '#c94f38';
  ctx.fillRect(-12 * s, -4 * s, 24 * s, 5 * s);
  // Canopy: dark glass catching the sky.
  ctx.fillStyle = '#1d2f4d';
  ctx.beginPath();
  ctx.ellipse(0, -28 * s, 7.5 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(160, 210, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(-2.5 * s, -32 * s, 2.6 * s, 5 * s, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Registration on the tail, for the screenshot to read as a real aircraft.
  ctx.fillStyle = '#f4f1e8';
  ctx.font = `bold ${11 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SK-07', 0, -34 * s);
  ctx.restore();
}
