// HUD and cockpit instruments for Skyline Courier.
//
// Everything the pilot needs is drawn on the canvas so the screenshots
// carry it: a top HUD bar with altitude, speed and heading, a bottom
// instrument panel with a lit artificial horizon, airspeed and altitude
// tapes, a compass strip, and fuel and hull gauges. The instruments are
// "lit": warm amber faces on dark bezels, with glowing needles.

import { clamp } from './plane.js';

const AMBER = '#ffb347';
const PANEL = 'rgba(10, 16, 30, 0.82)';
const BEZEL = '#1c2739';

// Draw the top HUD bar: ALT / SPD / HDG readouts plus mission progress.
export function drawHud(ctx, w, state) {
  const plane = state.plane;
  const mission = state.mission;
  ctx.save();
  ctx.fillStyle = PANEL;
  roundRect(ctx, 16, 14, w - 32, 54, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SKYLINE COURIER', 32, 42);
  // Readouts, evenly spaced.
  const readouts = [
    ['ALT', `${Math.round(plane.y * 3.28)} ft`],
    ['SPD', `${Math.round(plane.speed * 3.6)} km/h`],
    ['HDG', `${headingDegrees(plane.heading)}°`],
    ['THR', `${Math.round(plane.throttle * 100)}%`],
    ['RINGS', `${mission.ringsPassed} / ${mission.ringsTotal}`],
    ['SCORE', `${state.score}`],
  ];
  const startX = 260;
  const gap = (w - 32 - startX) / readouts.length;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220, 235, 255, 0.65)';
  readouts.forEach(([label], i) => {
    ctx.fillText(label, startX + i * gap, 30);
  });
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = '#f4f1e8';
  readouts.forEach(([, value], i) => {
    ctx.fillText(value, startX + i * gap, 52);
  });
  ctx.restore();
}

// Compass heading in degrees, 0 = north down the valley.
export function headingDegrees(heading) {
  const deg = Math.round(((heading * 180) / Math.PI) % 360);
  return ((deg % 360) + 360) % 360;
}

// Draw the bottom instrument panel: artificial horizon, tapes, compass,
// fuel and hull gauges.
export function drawInstruments(ctx, w, h, state) {
  const plane = state.plane;
  const panelY = h - 132;
  ctx.save();
  ctx.fillStyle = PANEL;
  roundRect(ctx, 16, panelY, w - 32, 118, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Artificial horizon, centre-left.
  const ahX = 108;
  const ahY = panelY + 59;
  const ahR = 46;
  drawArtificialHorizon(ctx, ahX, ahY, ahR, plane);

  // Airspeed tape, left of centre.
  drawTape(ctx, 218, panelY + 14, 62, 90, 'AIRSPEED', Math.round(plane.speed * 3.6), 'km/h', 0, 540);
  // Altimeter tape, right of centre.
  drawTape(ctx, w - 300, panelY + 14, 62, 90, 'ALTITUDE', Math.round(plane.y * 3.28), 'ft', 0, 3200);
  // Compass strip across the middle.
  drawCompass(ctx, w / 2 - 130, panelY + 22, 260, plane.heading);
  // Fuel gauge.
  drawGauge(ctx, w - 212, panelY + 14, 84, 90, 'FUEL', plane.fuel, 100, '#ffb347');
  // Hull gauge.
  drawGauge(ctx, w - 112, panelY + 14, 84, 90, 'HULL', plane.hull, 100, plane.hull > 40 ? '#2fd35a' : '#ff3b30');
  ctx.restore();
}

function drawArtificialHorizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  // Sky and ground halves, rotated by the bank, shifted by the pitch.
  ctx.translate(x, y);
  ctx.rotate(plane.roll);
  const pitchPx = clamp(plane.pitch, -0.42, 0.42) * r * 2.2;
  ctx.fillStyle = '#2f6fb2';
  ctx.fillRect(-r, -r - pitchPx, r * 2, r + pitchPx);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-r, pitchPx, r * 2, r - pitchPx + 2);
  ctx.strokeStyle = '#f4f1e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, pitchPx);
  ctx.lineTo(r, pitchPx);
  ctx.stroke();
  ctx.restore();
  // Fixed wings marker and bezel.
  ctx.strokeStyle = BEZEL;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - 26, y);
  ctx.lineTo(x - 8, y);
  ctx.moveTo(x + 8, y);
  ctx.lineTo(x + 26, y);
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x, y + 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(220, 235, 255, 0.65)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r + 13);
}

function drawTape(ctx, x, y, w, h, label, value, unit, min, max) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Tick marks for the range.
  const span = max - min;
  ctx.fillStyle = 'rgba(220, 235, 255, 0.5)';
  ctx.font = '9px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (let i = 0; i <= 4; i++) {
    const ty = y + 8 + ((h - 16) * i) / 4;
    ctx.fillRect(x + 5, ty, 8, 1);
    ctx.fillText(String(Math.round(max - (span * i) / 4)), x + 16, ty + 3);
  }
  // Needle for the current value.
  const frac = clamp((value - min) / span, 0, 1);
  const ny = y + 8 + (h - 16) * (1 - frac);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(x + w - 4, ny);
  ctx.lineTo(x + w - 14, ny - 5);
  ctx.lineTo(x + w - 14, ny + 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f1e8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(value), x + w / 2, y + h - 22);
  ctx.fillStyle = 'rgba(220, 235, 255, 0.6)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillText(`${label} ${unit}`, x + w / 2, y + h - 8);
  ctx.restore();
}

function drawCompass(ctx, x, y, w, heading) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, x, y, w, 44, 6);
  ctx.fill();
  const deg = headingDegrees(heading);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const a = ((deg + d) % 360 + 360) % 360;
    const px = x + w / 2 + (d / 60) * (w / 2 - 8);
    const major = a % 45 === 0;
    ctx.fillStyle = major ? AMBER : 'rgba(220, 235, 255, 0.55)';
    ctx.font = major ? 'bold 12px system-ui, sans-serif' : '10px system-ui, sans-serif';
    ctx.fillText(major ? points[Math.round(a / 45) % 8] : String(a), px, y + 18);
    ctx.fillRect(px - 0.5, y + 26, 1, major ? 8 : 5);
  }
  // Centre lubber line.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.moveTo(x + w / 2 - 6, y + 36);
  ctx.lineTo(x + w / 2 + 6, y + 36);
  ctx.lineTo(x + w / 2, y + 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(220, 235, 255, 0.6)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillText('HEADING', x + w / 2, y + 58);
  ctx.restore();
}

function drawGauge(ctx, x, y, w, h, label, value, max, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  const frac = clamp(value / max, 0, 1);
  const barH = (h - 34) * frac;
  ctx.fillStyle = color;
  roundRect(ctx, x + 8, y + 26 + (h - 34 - barH), w - 16, barH, 4);
  ctx.fill();
  ctx.fillStyle = '#f4f1e8';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(value)}`, x + w / 2, y + 18);
  ctx.fillStyle = 'rgba(220, 235, 255, 0.6)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillText(label, x + w / 2, y + h - 8);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
