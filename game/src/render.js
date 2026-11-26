// Scene renderer for Skyline Courier.
//
// The view is a chase camera: the sky and ridges fill the top half, the
// valley floor fills the bottom, the runway and the ring course lead the eye
// forward, and the courier jet sits low-centre in frame. Everything is
// drawn with canvas paths from the seeded valley, so the same seed always
// renders the same picture.

import { project, RUNWAY_Z, RUNWAY_HALF_WIDTH, groundHeightAt } from './terrain.js';
import { drawPlane } from './plane.js';
import { clamp } from './plane.js';

// The camera: a little behind and above the aircraft, looking forward.
export function makeCamera(plane) {
  const behind = 46;
  return {
    x: plane.x - Math.sin(plane.heading) * behind * -1,
    y: plane.y + 16,
    z: plane.z - Math.cos(plane.heading) * behind,
    heading: plane.heading,
    roll: plane.roll,
  };
}

// Render one frame. state holds plane, valley, mission, score, time and
// the current screen (title / flying / landed / crashed / complete).
export function renderScene(ctx, w, h, state) {
  const plane = state.plane;
  const valley = state.valley;
  const cam = makeCamera(plane);
  // The horizon sits where the camera looks: higher when diving, lower
  // when climbing, and tilting with the bank.
  const horizonY = h * 0.52 - plane.pitch * h * 0.55;
  const cx = w / 2;
  const focal = h * 1.05;

  ctx.save();
  // Bank the whole world slightly so the horizon tilts with the aircraft.
  ctx.translate(cx, horizonY);
  ctx.rotate(plane.roll * 0.28);
  ctx.translate(-cx, -horizonY);
  drawSky(ctx, w, h, horizonY, state.time);
  drawRidges(ctx, w, h, valley, cam, focal, cx, horizonY);
  drawGround(ctx, w, h, valley, cam, focal, cx, horizonY, plane);
  drawRunway(ctx, valley, cam, focal, cx, horizonY, plane);
  drawRings(ctx, valley, cam, focal, cx, horizonY, state);
  drawClouds(ctx, valley, cam, focal, cx, horizonY, state.time);
  ctx.restore();

  // The aircraft, low-centre, in front of the world — unless the current
  // screen draws it somewhere else itself (the title screen does).
  if (!state.hidePlane) {
    const planeY = h * 0.66 + plane.pitch * 40;
    drawPlane(ctx, plane, cx, planeY, 150);
  }
  drawSpeedLines(ctx, w, h, plane);
  drawRingPrompt(ctx, w, h, state);
}

// Sky gradient, sun and a soft horizon haze band.
function drawSky(ctx, w, h, horizonY, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
  sky.addColorStop(0, '#1e4d8f');
  sky.addColorStop(0.55, '#5f9fd0');
  sky.addColorStop(1, '#cfe8f5');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 42);
  // Sun, upper right, with a warm halo.
  const sx = w * 0.8;
  const sy = horizonY - h * 0.26;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
  halo.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
  halo.addColorStop(0.35, 'rgba(255, 214, 120, 0.55)');
  halo.addColorStop(1, 'rgba(255, 214, 120, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - 150, sy - 150, 300, 300);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(sx, sy, 30, 0, Math.PI * 2);
  ctx.fill();
  // Haze band hugging the horizon.
  ctx.fillStyle = 'rgba(207, 232, 245, 0.55)';
  ctx.fillRect(0, horizonY - 8, w, 26);
}

// Ridge silhouettes, far to near, each a jagged skyline.
function drawRidges(ctx, w, h, valley, cam, focal, cx, horizonY) {
  const colors = ['#8aa8c8', '#6d8fb0', '#4d6f92'];
  valley.ridges.forEach((ridge, layer) => {
    const dz = ridge.depth - (cam.z % 1200);
    const depth = dz < 120 ? dz + 1200 : dz;
    const scale = focal / depth;
    const baseY = horizonY + 6 - (cam.y - 260 - layer * 120) * scale * 0.12;
    ctx.fillStyle = colors[layer];
    ctx.beginPath();
    ctx.moveTo(-40, horizonY + 40);
    ridge.peaks.forEach((peak) => {
      const px = cx + (peak.x - cam.x) * scale * 0.55;
      const py = baseY - peak.height * scale * 0.55;
      ctx.lineTo(px - peak.width * scale * 0.28, baseY);
      ctx.lineTo(px, py);
      ctx.lineTo(px + peak.width * scale * 0.28, baseY);
    });
    ctx.lineTo(w + 40, horizonY + 40);
    ctx.closePath();
    ctx.fill();
    // Snow caps on the farthest ridge.
    if (layer === 2) {
      ctx.fillStyle = 'rgba(244, 248, 252, 0.85)';
      ridge.peaks.forEach((peak) => {
        const px = cx + (peak.x - cam.x) * scale * 0.55;
        const py = baseY - peak.height * scale * 0.55;
        ctx.beginPath();
        ctx.moveTo(px - 26 * scale * 0.28, py + 34 * scale * 0.28);
        ctx.lineTo(px, py);
        ctx.lineTo(px + 26 * scale * 0.28, py + 34 * scale * 0.28);
        ctx.closePath();
        ctx.fill();
      });
    }
  });
}

// Valley floor: green bowl, field patches, hills, lakes and a centre road.
function drawGround(ctx, w, h, valley, cam, focal, cx, horizonY, plane) {
  const ground = ctx.createLinearGradient(0, horizonY, 0, h);
  ground.addColorStop(0, '#7fae62');
  ground.addColorStop(0.5, '#5d9148');
  ground.addColorStop(1, '#3f7034');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizonY, w, h - horizonY);
  // Field patches: long strips along the valley, projected by depth.
  for (let i = 0; i < 14; i++) {
    const z = 300 + i * 340 - (cam.z % 340);
    const p0 = project(cam, { x: -1400, y: 0, z: cam.z + z }, focal, cx, horizonY);
    const p1 = project(cam, { x: 1400, y: 0, z: cam.z + z }, focal, cx, horizonY);
    if (!p0 || !p1) continue;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.07)';
    ctx.fillRect(0, p0.y, w, Math.max(1, p1.y - p0.y));
  }
  // Lakes, flat and blue. Near lakes are skipped like near hills.
  valley.lakes.forEach((lake) => {
    if (lake.z - cam.z < 300) return;
    const p = project(cam, { x: lake.x, y: 2, z: lake.z }, focal, cx, horizonY);
    if (!p) return;
    const lrx = Math.min(320, Math.max(2, lake.rx * p.scale));
    const lrz = Math.min(160, Math.max(1, lake.rz * p.scale * 0.6));
    ctx.fillStyle = '#3f8fbf';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, lrx, lrz, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x - lrx * 0.2, p.y - 1, Math.max(1, lrx * 0.4), Math.max(1, lrz * 0.4), 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Hills with little tree dots. Near hills are skipped: their projection
  // would blow up to cover the screen.
  valley.hills.forEach((hill) => {
    const dz = hill.z - cam.z;
    if (dz < 350) return;
    const p = project(cam, { x: hill.x, y: 0, z: hill.z }, focal, cx, horizonY);
    if (!p) return;
    const r = Math.min(320, Math.max(2, hill.radius * p.scale));
    ctx.fillStyle = '#4a7d3c';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.42, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#2f5a28';
    for (let t = 0; t < hill.trees; t++) {
      const tx = p.x + ((t * 37) % 100 / 100 - 0.5) * r * 1.6;
      const ty = p.y - ((t * 53) % 100 / 100) * r * 0.3;
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(1, 2.2 * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  // Centre road running down the valley toward the runway, drawn as a
  // projected quad so it narrows with distance like the runway does.
  const roadHalf = 9;
  const roadNear = project(cam, { x: -roadHalf, y: 1, z: cam.z + 150 }, focal, cx, horizonY);
  const roadNearR = project(cam, { x: roadHalf, y: 1, z: cam.z + 150 }, focal, cx, horizonY);
  const roadFar = project(cam, { x: -roadHalf, y: 1, z: cam.z + 2400 }, focal, cx, horizonY);
  const roadFarR = project(cam, { x: roadHalf, y: 1, z: cam.z + 2400 }, focal, cx, horizonY);
  if (roadNear && roadNearR && roadFar && roadFarR) {
    ctx.fillStyle = '#5a5148';
    ctx.beginPath();
    ctx.moveTo(roadNear.x, roadNear.y);
    ctx.lineTo(roadNearR.x, roadNearR.y);
    ctx.lineTo(roadFarR.x, roadFarR.y);
    ctx.lineTo(roadFar.x, roadFar.y);
    ctx.closePath();
    ctx.fill();
    // Dashed centre line, one dash per 60 m of road.
    ctx.strokeStyle = 'rgba(244, 241, 232, 0.8)';
    ctx.lineWidth = Math.max(1, 1.6 * roadNear.scale);
    for (let z = 200; z < 2400; z += 120) {
      const d0 = project(cam, { x: 0, y: 1, z: cam.z + z }, focal, cx, horizonY);
      const d1 = project(cam, { x: 0, y: 1, z: cam.z + z + 50 }, focal, cx, horizonY);
      if (!d0 || !d1) continue;
      ctx.beginPath();
      ctx.moveTo(d0.x, d0.y);
      ctx.lineTo(d1.x, d1.y);
      ctx.stroke();
    }
  }
}

// The runway: a long grey strip with threshold marks and a lit centre line,
// drawn as a projected quad so it reads as a real runway ahead.
function drawRunway(ctx, valley, cam, focal, cx, horizonY, plane) {
  const z0 = RUNWAY_Z;
  const z1 = RUNWAY_Z + 900;
  const left0 = project(cam, { x: -RUNWAY_HALF_WIDTH, y: 1, z: z0 }, focal, cx, horizonY);
  const right0 = project(cam, { x: RUNWAY_HALF_WIDTH, y: 1, z: z0 }, focal, cx, horizonY);
  const left1 = project(cam, { x: -RUNWAY_HALF_WIDTH, y: 1, z: z1 }, focal, cx, horizonY);
  const right1 = project(cam, { x: RUNWAY_HALF_WIDTH, y: 1, z: z1 }, focal, cx, horizonY);
  if (!left0 || !right0 || !left1 || !right1) return;
  ctx.fillStyle = '#3c3f45';
  ctx.beginPath();
  ctx.moveTo(left0.x, left0.y);
  ctx.lineTo(right0.x, right0.y);
  ctx.lineTo(right1.x, right1.y);
  ctx.lineTo(left1.x, left1.y);
  ctx.closePath();
  ctx.fill();
  // Threshold bars.
  ctx.fillStyle = '#f4f1e8';
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const bx = (left0.x + right0.x) / 2 + i * ((right0.x - left0.x) / 8);
    ctx.fillRect(bx - 2, left0.y - 4, 4, 10);
  }
  // Centre line dashes, amber and lit.
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = Math.max(1, 3 * left0.scale);
  ctx.setLineDash([16 * left0.scale, 22 * left0.scale]);
  ctx.beginPath();
  ctx.moveTo((left0.x + right0.x) / 2, left0.y);
  ctx.lineTo((left1.x + right1.x) / 2, left1.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Runway label: distance to threshold, set to the left of the strip so
  // the aircraft never covers it.
  const dist = Math.max(0, Math.round(RUNWAY_Z - plane.z));
  ctx.fillStyle = '#f4f1e8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`RUNWAY 27  •  ${dist} m`, left0.x - 14, left0.y - 6);
}

// Target rings: glowing hoops the pilot flies through, green once passed.
function drawRings(ctx, valley, cam, focal, cx, horizonY, state) {
  valley.rings.forEach((ring, i) => {
    const p = project(cam, { x: ring.x, y: ring.y, z: ring.z }, focal, cx, horizonY);
    if (!p) return;
    const r = Math.max(3, ring.radius * p.scale);
    const passed = ring.passed;
    const next = !passed && i === state.mission.nextRing;
    ctx.save();
    ctx.strokeStyle = passed ? 'rgba(47, 211, 90, 0.9)' : next ? '#ffb347' : 'rgba(244, 241, 232, 0.85)';
    ctx.lineWidth = Math.max(2, r * 0.12);
    if (next) {
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 18;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Inner glow disc so the ring reads at a glance when shrunk.
    ctx.fillStyle = passed ? 'rgba(47, 211, 90, 0.10)' : next ? 'rgba(255, 179, 71, 0.12)' : 'rgba(244, 241, 232, 0.05)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    if (next) {
      ctx.fillStyle = '#ffb347';
      ctx.font = `bold ${Math.max(11, r * 0.32)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`RING ${i + 1}`, p.x, p.y - r - 10);
    }
    ctx.restore();
  });
}

// Clouds: soft white billboards high above the valley.
function drawClouds(ctx, valley, cam, focal, cx, horizonY, time) {
  ctx.save();
  valley.clouds.forEach((cloud) => {
    const drift = ((time * cloud.speed + cloud.z) % 5200) - 0;
    const z = cloud.z + drift * 0.02;
    const p = project(cam, { x: cloud.x, y: cloud.y, z: cam.z + z }, focal, cx, horizonY);
    if (!p) return;
    const s = Math.max(4, 46 * p.scale * cloud.scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s * 1.6, s * 0.55, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x - s * 0.7, p.y + s * 0.1, s * 0.9, s * 0.45, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + s * 0.7, p.y + s * 0.1, s * 0.9, s * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

// Speed lines at the screen edges when flying fast.
function drawSpeedLines(ctx, w, h, plane) {
  if (plane.speed < 80 || plane.onGround) return;
  const strength = clamp((plane.speed - 80) / 68, 0, 1);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const y = ((i * 97 + 40) % (h - 160)) + 80;
    const len = 26 + strength * 60;
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(14 + len, y);
    ctx.moveTo(w - 14, y);
    ctx.lineTo(w - 14 - len, y);
    ctx.stroke();
  }
  ctx.restore();
}

// A small prompt naming the next objective, under the HUD.
function drawRingPrompt(ctx, w, h, state) {
  if (state.screen !== 'flying') return;
  const mission = state.mission;
  const text = mission.text;
  if (!text) return;
  ctx.save();
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10, 16, 30, 0.6)';
  const tw = ctx.measureText(text).width;
  ctx.fillRect(w / 2 - tw / 2 - 14, 78, tw + 28, 30);
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(text, w / 2, 98);
  ctx.restore();
}
