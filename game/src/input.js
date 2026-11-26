// Keyboard and mouse input for Skyline Courier.
//
// The game is played with keyboard and mouse together: arrows or WASD for
// pitch and roll, W/S (or Shift/Ctrl) for throttle, the mouse steers while
// its button is held, and number keys pick a mission. The module keeps one
// plain object of the current control state; the game loop reads it every
// frame and the module itself never touches the game.

// Keys held down right now, by KeyboardEvent.code.
const keys = new Set();
// Mouse state: position relative to the canvas, and whether steering.
const mouse = { x: 0, y: 0, steering: false, wheel: 0 };

export function attachInput(canvas, hooks) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (hooks.onKey) hooks.onKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) mouse.steering = true;
  });
  window.addEventListener('mouseup', () => {
    mouse.steering = false;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    mouse.wheel += event.deltaY;
  }, { passive: false });
}

// Read the current control state for one simulation step.
// Returns { pitch, roll, throttle, brake } in [-1, 1] (throttle is a delta).
export function readControls(canvasWidth) {
  let pitch = 0;
  let roll = 0;
  let throttle = 0;
  let brake = 0;
  if (keys.has('ArrowUp')) pitch += 1;
  if (keys.has('ArrowDown')) pitch -= 1;
  // W/S are the throttle; Shift and Control nudge it the same way.
  if (keys.has('KeyW')) throttle += 1;
  if (keys.has('KeyS')) throttle -= 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) throttle += 1;
  if (keys.has('ControlLeft') || keys.has('ControlRight')) throttle -= 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
  if (keys.has('KeyB')) brake = 1;
  // Mouse steering: hold the button and the aircraft banks toward the
  // cursor; the wheel nudges the throttle.
  if (mouse.steering) {
    const centre = canvasWidth / 2;
    roll = clamp((mouse.x - centre) / (canvasWidth * 0.3), -1, 1);
    pitch = clamp((canvasHeightHalf() - mouse.y) / 300, -1, 1);
  }
  if (mouse.wheel !== 0) {
    throttle += clamp(-mouse.wheel / 240, -1, 1);
    mouse.wheel = 0;
  }
  return { pitch, roll, throttle, brake };
}

let canvasHalf = 400;
export function setCanvasHalf(value) {
  canvasHalf = value;
}
function canvasHeightHalf() {
  return canvasHalf;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Test hook: pretend a key is held, for the screenshot scenes.
export function pressKey(code) {
  keys.add(code);
}
export function releaseKey(code) {
  keys.delete(code);
}
