// Deterministic screenshot scenes for Skyline Courier.
//
// The screenshot script opens the game with ?shot=<name>&seed=1 and waits
// for window.__shotReady. Each scene puts the aircraft, the mission and the
// instruments into one fixed, flattering state and renders a single frame,
// so the screenshots are real renders of the game's own code — never edited
// or composed — and reproducible from the same seed.
//
//   start — title screen over the valley at dawn light
//   play  — mid-flight: banking toward the next ring, runway ahead
//   ring  — about to thread ring 3, low over the lake
//   land  — final approach: runway threshold filling the view

export function applyShotScene(state, name, deps) {
  const { makePlane, makeValley, MISSIONS } = deps;
  state.valley = makeValley(1);
  state.plane = makePlane();
  state.score = 0;
  state.strikes = 0;
  state.time = 12;

  if (name === 'start') {
    state.screen = 'title';
    state.plane.throttle = 0.62;
    return;
  }

  state.screen = 'flying';
  state.mission = {
    id: 1,
    name: MISSIONS[0].name,
    ringsTotal: 5,
    ringsPassed: 0,
    nextRing: 0,
    text: 'Mission 1 — Ring Run: fly through the glowing rings',
  };

  if (name === 'play') {
    // Climbing away from the runway, banked toward ring 1, instruments lit.
    state.plane.x = -40;
    state.plane.y = 260;
    state.plane.z = 620;
    state.plane.heading = 0.06;
    state.plane.pitch = 0.1;
    state.plane.roll = -0.32;
    state.plane.speed = 104;
    state.plane.throttle = 0.78;
    state.plane.fuel = 88;
    state.plane.onGround = false;
    state.score = 250;
    state.mission.ringsPassed = 1;
    state.mission.nextRing = 1;
    state.valley.rings[0].passed = true;
    state.mission.text = 'Ring 2 ahead — follow the amber hoop';
    state.flightTime = 24;
    return;
  }

  if (name === 'ring') {
    // Nose-on with ring 3 over the lake, throttle high, HUD reading fast.
    // The ring sits 300 m ahead so it fills the frame without leaving it.
    state.plane.x = -40;
    state.plane.y = 260;
    state.plane.z = 2050;
    state.plane.heading = -0.04;
    state.plane.pitch = 0.04;
    state.plane.roll = 0.18;
    state.plane.speed = 126;
    state.plane.throttle = 0.92;
    state.plane.fuel = 71;
    state.plane.onGround = false;
    state.score = 500;
    state.mission.ringsPassed = 2;
    state.mission.nextRing = 2;
    state.valley.rings[0].passed = true;
    state.valley.rings[1].passed = true;
    state.mission.text = 'Ring 3 ahead — thread it clean';
    state.flightTime = 61;
    return;
  }

  if (name === 'land') {
    // Final approach: low over the threshold, gear down in spirit, slow.
    state.plane.x = 6;
    state.plane.y = 42;
    state.plane.z = 4320;
    state.plane.heading = 0.01;
    state.plane.pitch = -0.05;
    state.plane.roll = -0.04;
    state.plane.speed = 66;
    state.plane.throttle = 0.34;
    state.plane.fuel = 46;
    state.plane.onGround = false;
    state.score = 1250;
    state.mission.ringsPassed = 5;
    state.mission.nextRing = 5;
    state.valley.rings.forEach((ring) => { ring.passed = true; });
    state.mission.text = 'All rings cleared — land on Runway 27';
    state.flightTime = 132;
    return;
  }

  // Unknown scene name: fall back to the title screen.
  state.screen = 'title';
}
