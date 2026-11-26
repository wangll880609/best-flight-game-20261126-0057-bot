// Skyline Courier: game loop, screens, missions and scoring.
//
// Three sorties share one valley and one aircraft:
//   1 — Ring Run: fly through all five glowing rings, then land.
//   2 — Courier Dash: reach the runway fast, fuel is the enemy.
//   3 — Sightseeing: a gentle circuit, rings optional, land when ready.
// Score rewards rings, smooth landings and leftover fuel, and punishes
// ground strikes and wasted time. The game runs on requestAnimationFrame
// with a fixed simulation step so replays are deterministic.

import { hashSeed } from './random.js';
import { makeValley } from './terrain.js';
import { makePlane, stepPlane, LIMITS, drawPlane } from './plane.js';
import { renderScene } from './render.js';
import { drawHud, drawInstruments } from './instruments.js';
import { attachInput, readControls, setCanvasHalf } from './input.js';
import { applyShotScene } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
setCanvasHalf(H / 2);

const SEED_TEXT = 'skyline-courier-2026';
const seed = hashSeed(SEED_TEXT);

// Missions: name, blurb, and the rules that score them.
export const MISSIONS = [
  {
    id: 1,
    name: 'Ring Run',
    blurb: 'Thread all five rings, then put her down on Runway 27.',
    ringsRequired: 5,
    timePar: 150,
  },
  {
    id: 2,
    name: 'Courier Dash',
    blurb: 'Full throttle to the runway. Fuel burns fast — make it count.',
    ringsRequired: 0,
    timePar: 75,
  },
  {
    id: 3,
    name: 'Sightseeing',
    blurb: 'A gentle circuit over the valley. Rings are bonus, landing is the job.',
    ringsRequired: 0,
    timePar: 240,
  },
];

function freshState() {
  return {
    screen: 'title', // title | flying | landed | crashed | complete
    plane: makePlane(),
    valley: makeValley(seed),
    mission: {
      id: 1,
      name: MISSIONS[0].name,
      ringsTotal: 5,
      ringsPassed: 0,
      nextRing: 0,
      text: 'Mission 1 — Ring Run: fly through the glowing rings',
    },
    score: 0,
    time: 0,
    flightTime: 0,
    message: '',
    messageUntil: 0,
    strikes: 0,
    bestLanding: null,
  };
}

const state = freshState();

// --- scoring ---------------------------------------------------------------

function award(points, message) {
  state.score += points;
  state.message = `${message}  +${points}`;
  state.messageUntil = state.time + 2.6;
}

function checkRings() {
  const valley = state.valley;
  const plane = state.plane;
  const next = valley.rings[state.mission.nextRing];
  if (!next || next.passed) return;
  const dx = plane.x - next.x;
  const dy = plane.y - next.y;
  const dz = plane.z - next.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < next.radius + 26) {
    next.passed = true;
    state.mission.ringsPassed += 1;
    state.mission.nextRing += 1;
    award(250, `Ring ${state.mission.ringsPassed} threaded`);
    if (state.mission.ringsPassed >= state.mission.ringsTotal) {
      state.mission.text = 'All rings cleared — land on Runway 27';
    } else {
      state.mission.text = `Ring ${state.mission.nextRing + 1} ahead — follow the amber hoop`;
    }
  }
}

function checkLanding() {
  const plane = state.plane;
  const onRunway = Math.abs(plane.x) < 26 && plane.z >= 4780 && plane.z <= 5700;
  if (!plane.onGround || !onRunway || plane.speed > 4) return false;
  if (plane.speed > 30) return false;
  return true;
}

function finishLanding() {
  const plane = state.plane;
  const smooth = plane.hull >= 90 && state.strikes === 0;
  const mission = MISSIONS[state.mission.id - 1];
  let bonus = 400;
  if (smooth) bonus += 250;
  bonus += Math.round(plane.fuel) * 3;
  const timeBonus = Math.max(0, Math.round((mission.timePar - state.flightTime) * 2));
  bonus += timeBonus;
  const ringsDone = state.mission.ringsPassed >= mission.ringsRequired;
  state.score += bonus;
  state.bestLanding = { smooth, bonus, fuelLeft: Math.round(plane.fuel) };
  state.screen = ringsDone ? 'complete' : 'landed';
  state.message = '';
}

function crash(reason) {
  state.screen = 'crashed';
  state.message = reason;
}

// --- simulation ------------------------------------------------------------

function step(dt) {
  state.time += dt;
  if (state.screen !== 'flying') return;
  state.flightTime += dt;
  const controls = readControls(W);
  const event = stepPlane(state.plane, controls, dt);
  if (event === 'takeoff') {
    state.message = 'Airborne — gear up, enjoy the valley';
    state.messageUntil = state.time + 2.5;
  }
  if (event === 'ground-strike') {
    state.strikes += 1;
    state.score = Math.max(0, state.score - 120);
    state.message = 'Ground strike! Hull damaged  −120';
    state.messageUntil = state.time + 2.5;
    if (state.plane.hull <= 0) crash('Hull failure — the courier is down in the valley.');
  }
  if (event === 'stalled') {
    crash('Stalled on climb-out — she dropped onto the valley floor.');
  }
  checkRings();
  if (state.plane.fuel <= 0 && state.plane.y < 30 && state.plane.onGround) {
    crash('Out of fuel on the valley floor.');
  }
  // Landing: slow, on the runway, rings done where the mission asks.
  if (state.plane.onGround && state.plane.speed < 4 && state.plane.z > 4700) {
    if (checkLanding()) finishLanding();
  }
  // Ran out of valley.
  if (state.plane.z > 5900 && !state.plane.onGround) {
    crash('Overshot the valley — the courier is lost beyond the ridge.');
  }
  if (state.plane.y <= 0 && !state.plane.onGround) {
    state.plane.y = 4;
  }
}

// --- screens ---------------------------------------------------------------

function drawTitle() {
  state.hidePlane = true;
  renderScene(ctx, W, H, state);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 28, 0.55)';
  ctx.fillRect(0, 0, W, H);
  // The courier jet flies past in the sky, clear of the text.
  drawPlane(ctx, { ...state.plane, roll: -0.22, pitch: 0.08, throttle: 0.7 }, W * 0.8, 168, 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4f1e8';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('SKYLINE COURIER', W / 2, 240);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('A chase-view flight game over a living valley', W / 2, 282);
  ctx.fillStyle = '#dcebff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Fly the courier jet SK-07 through the rings and land her on Runway 27.', W / 2, 330);
  ctx.fillText('Throttle and turn discipline win sorties. Fuel and hull are your budget.', W / 2, 358);
  MISSIONS.forEach((mission, i) => {
    const y = 430 + i * 64;
    ctx.fillStyle = 'rgba(10, 16, 30, 0.75)';
    ctx.fillRect(W / 2 - 320, y - 26, 640, 50);
    ctx.strokeStyle = 'rgba(255, 179, 71, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(W / 2 - 320, y - 26, 640, 50);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${mission.id} — ${mission.name}`, W / 2 - 300, y - 2);
    ctx.fillStyle = '#dcebff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(mission.blurb, W / 2 - 300, y + 18);
  });
  ctx.fillStyle = '#f4f1e8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press 1, 2 or 3 to fly — or click the runway and press Space', W / 2, 660);
  ctx.fillStyle = 'rgba(220, 235, 255, 0.7)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Arrows pitch & roll · W/S throttle · mouse steers · R restart · P pause', W / 2, 692);
  ctx.restore();
}

function drawEndScreen(title, lines) {
  renderScene(ctx, W, H, state);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 28, 0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = title === 'SORTIE COMPLETE' ? '#2fd35a' : title === 'LANDED' ? '#ffb347' : '#ff6b5e';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(title, W / 2, 300);
  ctx.fillStyle = '#f4f1e8';
  ctx.font = '20px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 350 + i * 34));
  ctx.fillStyle = '#dcebff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R to fly again, or 1 / 2 / 3 for another mission', W / 2, 560);
  ctx.restore();
}

function drawFrame() {
  ctx.clearRect(0, 0, W, H);
  if (state.screen === 'title') {
    drawTitle();
    return;
  }
  renderScene(ctx, W, H, state);
  drawHud(ctx, W, state);
  drawInstruments(ctx, W, H, state);
  // Transient message line.
  if (state.message && state.time < state.messageUntil) {
    ctx.save();
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(state.message, W / 2, 128);
    ctx.restore();
  }
  if (state.screen === 'landed') {
    const landing = state.bestLanding;
    drawEndScreen('LANDED', [
      `Runway 27, wheels down. Landing bonus +${landing ? landing.bonus : 0}.`,
      `Rings: ${state.mission.ringsPassed}/${state.mission.ringsTotal}  •  Fuel left: ${landing ? landing.fuelLeft : 0}  •  Score: ${state.score}`,
      state.mission.ringsPassed < MISSIONS[state.mission.id - 1].ringsRequired
        ? 'The rings are still out there — fly Ring Run to clear them all.'
        : '',
    ]);
  }
  if (state.screen === 'complete') {
    const landing = state.bestLanding;
    drawEndScreen('SORTIE COMPLETE', [
      `All rings threaded and a clean landing on Runway 27.`,
      `Landing bonus +${landing ? landing.bonus : 0}  •  Fuel left: ${landing ? landing.fuelLeft : 0}`,
      `Final score: ${state.score}  •  Flight time: ${Math.round(state.flightTime)}s  •  Ground strikes: ${state.strikes}`,
    ]);
  }
  if (state.screen === 'crashed') {
    drawEndScreen('COURIER DOWN', [
      state.message,
      `Score: ${state.score}  •  Rings: ${state.mission.ringsPassed}/${state.mission.ringsTotal}  •  Distance: ${Math.round(state.plane.z)} m`,
    ]);
  }
}

// --- input hooks -----------------------------------------------------------

function startMission(id) {
  const mission = MISSIONS[id - 1];
  if (!mission) return;
  const keep = freshState();
  state.hidePlane = false;
  state.screen = 'flying';
  state.plane = keep.plane;
  state.valley = keep.valley;
  state.mission = {
    id: mission.id,
    name: mission.name,
    ringsTotal: 5,
    ringsPassed: 0,
    nextRing: 0,
    text: `Mission ${mission.id} — ${mission.name}: ${mission.blurb}`,
  };
  state.score = 0;
  state.flightTime = 0;
  state.strikes = 0;
  state.bestLanding = null;
  state.message = mission.blurb;
  state.messageUntil = state.time + 3;
}

function restart() {
  const keep = freshState();
  state.hidePlane = false;
  state.screen = 'title';
  state.plane = keep.plane;
  state.valley = keep.valley;
  state.score = 0;
  state.flightTime = 0;
  state.strikes = 0;
  state.bestLanding = null;
  state.mission = keep.mission;
  state.message = '';
}

let paused = false;
attachInput(canvas, {
  onKey(code) {
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      startMission(Number(code.slice(-1)));
    }
    if (code === 'KeyR') restart();
    if (code === 'KeyP' && state.screen === 'flying') paused = !paused;
    if (code === 'Space' && state.screen === 'title') startMission(1);
    if (code === 'Space' && (state.screen === 'landed' || state.screen === 'complete' || state.screen === 'crashed')) restart();
  },
});

// --- deterministic screenshot scenes ---------------------------------------
// ?shot=start|play|ring|land&seed=1 renders one fixed frame and flags it
// ready, so the screenshot script captures the game at its best.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  applyShotScene(state, shot, { makePlane, makeValley, MISSIONS });
  window.__shotReady = true;
}

// --- main loop ---------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused && !shot) step(dt);
  if (shot) state.time += dt;
  drawFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Expose the state for debugging and for the screenshot script.
window.__skyline = { state, MISSIONS, LIMITS };
