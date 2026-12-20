// main.js — Sky Betta: Ring Run. Game state, flight model, spawning,
// collisions, scoring and the render loop. Rendering lives in world.js
// (terrain, rings, runway), aircraft.js (the plane and its betta pilot)
// and hud.js (instruments and screens); sound in audio.js, input in
// input.js, sortie structure in missions.js.
//
// Fly three ring missions over a river valley at sunset, watch fuel and
// hull, dodge balloons and rock spires, then land on the home strip.
// Screenshot mode for the entry dossier: ?shot=play|title|win|crash&seed=N
// freezes a representative, deterministic frame of each screen.

import { FlightAudio } from './audio.js';
import { FlightInput, clamp, lerp } from './input.js';
import { MISSIONS, LANDING, SCORING } from './missions.js';
import {
  drawSky, drawTerrain, drawRing, drawBalloon, drawSpire, drawFuelDrum, hash01,
} from './world.js';
import { drawAircraft } from './aircraft.js';
import { drawHud, drawTitleScreen, drawPauseScreen, drawEndScreen } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new FlightAudio();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seedBase = Number(params.get('seed') || 1) * 1000;
let spawnCounter = 0;
function rand() {
  spawnCounter += 1;
  return shotMode ? hash01(seedBase + spawnCounter * 13) : Math.random();
}

function loadBest() {
  try { return Number(localStorage.getItem('sky-betta-best') || 0); } catch { return 0; }
}
function saveBest(v) {
  try { localStorage.setItem('sky-betta-best', String(v)); } catch { /* private mode */ }
}

function freshState() {
  return {
    phase: 'title', // title | flying | landing | won | lost | paused (via prevPhase)
    prevPhase: 'flying',
    plane: {
      x: 0, alt: 0.52, bank: 0, pitch: 0,
      speed: 118, accel: 0, heading: 42, throttle: 0.62,
    },
    distance: 0,
    missionIndex: 0,
    mission: MISSIONS[0],
    ringsDone: 0,
    totalRings: 0,
    combo: 0,
    bestCombo: 0,
    score: 0,
    best: loadBest(),
    fuel: 100,
    hull: 100,
    rings: [],
    obstacles: [],
    fuels: [],
    particles: [],
    floaters: [],
    banner: null,
    endReason: '',
    runwayZ: LANDING.runwayStartZ,
    nextRingIn: 420,
    nextObstacleIn: 900,
    nextFuelIn: 1800,
    invulnerableUntil: 0,
    shake: 0,
    boosting: false,
    stallWarnedAt: -10,
    time: 0,
  };
}

let state = freshState();

function banner(text, sub, dur = 2.6) {
  state.banner = { text, sub, dur, until: state.time + dur };
}

function floater(text, x, y, color) {
  state.floaters.push({ text, x, y, color, born: state.time });
  if (state.floaters.length > 6) state.floaters.shift();
}

function burst(x, y, color, n = 26) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const sp = 0.08 + rand() * 0.30;
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.05,
      life: 0.9 + rand() * 0.7, born: state.time, color,
      r: 2 + rand() * 4,
    });
  }
}

function startSortie() {
  const best = state.best;
  state = freshState();
  state.best = best;
  state.phase = 'flying';
  banner(`MISSION 1 · ${MISSIONS[0].name.toUpperCase()}`, MISSIONS[0].intro, 3.2);
  statusEl.textContent = 'Takeoff. Mission 1: thread 6 golden rings.';
}

function endSortie(won, reason) {
  state.phase = won ? 'won' : 'lost';
  state.endReason = reason;
  if (state.score > state.best) {
    state.best = state.score;
    saveBest(state.best);
  }
  if (won) audio.landingChime(); else audio.crashBoom();
  statusEl.textContent = `${won ? 'Touchdown' : 'Sortie over'}. ${reason} Score ${state.score}.`;
}

const input = new FlightInput(canvas, {
  onGesture: () => audio.start(),
  onTap: () => {
    if (state.phase === 'title' || state.phase === 'won' || state.phase === 'lost') startSortie();
  },
  onKey: (k) => {
    if (k === 'enter' || k === ' ') {
      if (state.phase === 'title' || state.phase === 'won' || state.phase === 'lost') startSortie();
      else if (state.phase === 'paused') state.phase = state.prevPhase;
    } else if (k === 'p' || k === 'escape') {
      if (state.phase === 'flying' || state.phase === 'landing') {
        state.prevPhase = state.phase;
        state.phase = 'paused';
      } else if (state.phase === 'paused') {
        state.phase = state.prevPhase;
      }
    } else if (k === 'r') {
      if (state.phase !== 'title') startSortie();
    } else if (k === 'm') {
      const muted = audio.toggleMute();
      floater(muted ? 'SOUND OFF' : 'SOUND ON', 0.5, 0.30, '#a7f3d0');
    }
  },
});

// ---------- Spawning ----------

function spawnRing(z) {
  const m = state.mission;
  const prev = state.rings[state.rings.length - 1];
  const baseX = prev ? prev.x : state.plane.x;
  const baseY = prev ? prev.y : state.plane.alt;
  state.rings.push({
    x: clamp(baseX + (rand() * 2 - 1) * m.ringSpreadX, -0.92, 0.92),
    y: clamp(baseY + (rand() * 2 - 1) * m.ringSpreadY, 0.20, 0.88),
    z, passed: false, judged: false,
  });
}

function spawnObstacle(z) {
  const kind = rand() < 0.55 ? 'balloon' : 'spire';
  state.obstacles.push({
    kind,
    x: (rand() * 2 - 1) * 0.95,
    y: kind === 'balloon' ? 0.30 + rand() * 0.5 : 0.34 + rand() * 0.34,
    z, seed: rand() * 10, judged: false,
  });
}

function spawnFuel(z) {
  state.fuels.push({
    x: (rand() * 2 - 1) * 0.8,
    y: 0.30 + rand() * 0.45,
    z, seed: rand() * 10, judged: false,
  });
}

// ---------- Flight model & rules ----------

function update(dt) {
  state.time += dt;
  const plane = state.plane;
  const flying = state.phase === 'flying' || state.phase === 'landing';

  if (state.phase === 'title') {
    // Gentle autopilot circle behind the title screen.
    plane.bank = Math.sin(state.time * 0.35) * 0.35;
    plane.pitch = Math.sin(state.time * 0.5) * 0.08;
    plane.heading = (plane.heading + plane.bank * dt * 14 + 360) % 360;
    state.distance += 52 * dt;
    plane.alt = 0.54 + Math.sin(state.time * 0.4) * 0.05;
    ensureScenery();
    advanceWorld(52 * dt, dt, false);
    return;
  }
  if (!flying) {
    audio.update(0, 0, false);
    updateParticles(dt);
    return;
  }

  // Controls: bank and pitch ease toward the pilot's input so the plane
  // answers at every speed without snapping.
  const bankTarget = input.bankInput();
  const pitchTarget = input.pitchInput();
  plane.bank = lerp(plane.bank, bankTarget, 1 - Math.exp(-dt * 4.2));
  plane.pitch = lerp(plane.pitch, pitchTarget, 1 - Math.exp(-dt * 3.4));
  plane.throttle = clamp(plane.throttle + input.throttleInput() * dt * 0.55, 0, 1);
  state.boosting = input.boosting() && state.fuel > 0;

  // Airspeed chases a target set by throttle, boost and climb/dive.
  const targetSpeed = 52 + plane.throttle * 158 + (state.boosting ? 26 : 0) + plane.pitch * 34;
  const prevSpeed = plane.speed;
  plane.speed = lerp(plane.speed, clamp(targetSpeed, 38, 248), 1 - Math.exp(-dt * 0.55));
  plane.accel = clamp((plane.speed - prevSpeed) / Math.max(dt, 0.001) / 30, -1, 1);

  // Lateral and vertical motion; crosswind grows with each mission.
  const wind = state.mission.wind * Math.sin(state.time * 0.4);
  plane.x = clamp(plane.x + (plane.bank * 0.52 * (plane.speed / 135) + wind) * dt, -1.18, 1.18);
  plane.heading = (plane.heading + plane.bank * dt * 24 + 360) % 360;
  const stalled = plane.speed < 82;
  plane.alt -= plane.pitch * dt * 0.30 * (plane.speed / 130);
  if (stalled) {
    plane.alt -= dt * 0.10;
    if (state.time - state.stallWarnedAt > 2.2) {
      state.stallWarnedAt = state.time;
      audio.stallWarning();
    }
  }
  plane.alt = clamp(plane.alt, -0.05, 1.0);

  // Fuel burn: throttle and boost cost; empty tanks mean a glide.
  if (state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - dt * (0.20 + plane.throttle * 0.36 + (state.boosting ? 0.55 : 0)));
    if (state.fuel === 0) {
      plane.throttle = 0;
      banner('ENGINE OUT', 'Glide her in — or find a red fuel drum.', 3);
    }
  } else {
    plane.throttle = 0;
  }

  const travelled = plane.speed * 0.514 * dt;
  state.distance += travelled;
  if (state.phase === 'landing') state.runwayZ -= travelled;
  ensureScenery();
  advanceWorld(travelled, dt, true);
  updateParticles(dt);
  state.shake = Math.max(0, state.shake - dt * 2.4);
  audio.update(plane.throttle, plane.speed, true);

  checkGroundContact();
}

function ensureScenery() {
  if (state.phase === 'landing' || state.phase === 'won') return;
  // Keep rings queued ahead until the mission count is met.
  const queued = state.rings.filter((r) => !r.judged).length;
  if (state.phase === 'flying' && state.ringsDone + queued < state.mission.rings + 2) {
    state.nextRingIn -= 0; // distance accounting happens in advanceWorld
  }
}

function advanceWorld(travelled, dt, judge) {
  const m = state.mission;
  if (state.phase === 'flying' || state.phase === 'title') {
    state.nextRingIn -= travelled;
    while (state.nextRingIn <= 0) {
      spawnRing(1500 + state.nextRingIn);
      state.nextRingIn += m.ringGap;
    }
    state.nextObstacleIn -= travelled;
    while (state.nextObstacleIn <= 0) {
      if (state.phase === 'flying') spawnObstacle(1500 + state.nextObstacleIn);
      state.nextObstacleIn += m.obstacleEvery * (0.75 + rand() * 0.5);
    }
    state.nextFuelIn -= travelled;
    while (state.nextFuelIn <= 0) {
      if (state.phase === 'flying') spawnFuel(1500 + state.nextFuelIn);
      state.nextFuelIn += m.fuelEvery * (0.8 + rand() * 0.45);
    }
  }
  for (const list of [state.rings, state.obstacles, state.fuels]) {
    for (const obj of list) obj.z -= travelled;
  }
  if (judge) {
    judgeRings();
    judgeObstacles();
    judgeFuel();
  }
  state.rings = state.rings.filter((r) => r.z > -160);
  state.obstacles = state.obstacles.filter((o) => o.z > -160);
  state.fuels = state.fuels.filter((f) => f.z > -160);
  state.floaters = state.floaters.filter((f) => state.time - f.born < 1.5);
}

function judgeRings() {
  if (state.phase !== 'flying') return;
  for (const ring of state.rings) {
    if (ring.judged || ring.z > 0) continue;
    ring.judged = true;
    const dx = Math.abs(state.plane.x - ring.x);
    const dy = Math.abs(state.plane.alt - ring.y);
    if (dx < 0.30 && dy < 0.24) {
      ring.passed = true;
      state.ringsDone += 1;
      state.totalRings += 1;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      const gained = SCORING.ringBase + (state.combo - 1) * SCORING.ringComboStep;
      state.score += gained;
      audio.ringChime(state.combo);
      burst(0.5, 0.44, '#ffd76a', 30);
      floater(`+${gained}${state.combo > 1 ? `  COMBO ×${state.combo}` : ''}`, 0.5, 0.36, '#ffe9a8');
      statusEl.textContent = `Ring ${state.ringsDone} of ${state.mission.rings}. Score ${state.score}.`;
      if (state.ringsDone >= state.mission.rings) completeMission();
    } else {
      if (state.combo > 0) floater('RING MISSED', 0.5, 0.36, '#ffb3a7');
      state.combo = 0;
    }
  }
}

function completeMission() {
  state.score += SCORING.missionBonus;
  audio.missionFanfare();
  if (state.missionIndex < MISSIONS.length - 1) {
    state.missionIndex += 1;
    state.mission = MISSIONS[state.missionIndex];
    state.ringsDone = 0;
    state.rings = [];
    state.nextRingIn = 520;
    banner(`MISSION ${state.missionIndex + 1} · ${state.mission.name.toUpperCase()}`,
      `${state.mission.intro}  (+${SCORING.missionBonus})`, 3.4);
  } else {
    state.phase = 'landing';
    state.rings = [];
    state.runwayZ = LANDING.runwayStartZ;
    banner('ALL RINGS THREADED', `Line up on the home strip and land gently. (+${SCORING.missionBonus})`, 3.6);
  }
  statusEl.textContent = state.banner.text;
}

function judgeObstacles() {
  for (const ob of state.obstacles) {
    if (ob.judged || ob.z > 0) continue;
    ob.judged = true;
    const dx = Math.abs(state.plane.x - ob.x);
    const hit = ob.kind === 'balloon'
      ? dx < 0.20 && Math.abs(state.plane.alt - ob.y) < 0.17
      : dx < 0.17 && state.plane.alt < ob.y;
    if (hit && state.time > state.invulnerableUntil) {
      state.invulnerableUntil = state.time + 1.3;
      state.hull = Math.max(0, state.hull - 24);
      state.combo = 0;
      state.shake = 1;
      audio.damageThud();
      burst(0.5, 0.62, '#ff8c69', 34);
      floater(ob.kind === 'balloon' ? 'BALLOON STRIKE −24 HULL' : 'SPIRE CLIP −24 HULL', 0.5, 0.34, '#ff9d8a');
      if (state.hull <= 0) {
        endSortie(false, 'The airframe gave up after one hit too many.');
      }
    }
  }
}

function judgeFuel() {
  for (const fuel of state.fuels) {
    if (fuel.judged || fuel.z > 0) continue;
    fuel.judged = true;
    if (Math.abs(state.plane.x - fuel.x) < 0.26 && Math.abs(state.plane.alt - fuel.y) < 0.22) {
      state.fuel = Math.min(100, state.fuel + 34);
      state.score += SCORING.fuelPickup;
      audio.fuelPickup();
      burst(0.5, 0.5, '#ff9d6b', 20);
      floater(`+34 FUEL`, 0.5, 0.38, '#ffc4a3');
    }
  }
}

function checkGroundContact() {
  const plane = state.plane;
  if (state.phase === 'landing' && state.runwayZ < -420 && plane.alt > 0.10) {
    // Flew past the strip: go around for another approach.
    state.runwayZ = LANDING.runwayStartZ;
    state.score = Math.max(0, state.score - 150);
    banner('MISSED APPROACH', 'Go around — the strip is ahead again. (−150)', 3);
    return;
  }
  if (plane.alt > 0.035) return;
  const onStrip = state.phase === 'landing'
    && state.runwayZ < 680 && state.runwayZ > -420
    && Math.abs(plane.x) < LANDING.maxCentreOffset;
  if (onStrip && plane.speed < LANDING.maxTouchdownSpeed && plane.pitch < LANDING.maxTouchdownSink) {
    const smooth = plane.pitch < 0.22 && plane.speed < 128 && Math.abs(plane.x) < 0.18;
    state.score += SCORING.landingBonus + (smooth ? SCORING.smoothLandingBonus : 0)
      + Math.round(state.fuel) * 5 + Math.round(state.hull) * 5;
    burst(0.5, 0.78, '#a7f3d0', 44);
    endSortie(true, smooth
      ? 'A greaser of a landing — the betta barely rippled his scarf.'
      : 'Down in one piece, with a bounce the hangar crew will retell.');
  } else if (onStrip) {
    endSortie(false, plane.speed >= LANDING.maxTouchdownSpeed
      ? 'Too hot over the threshold — she bounced off the strip.'
      : 'Came down too steep and folded the floats.');
  } else {
    endSortie(false, state.phase === 'landing'
      ? 'Touched down beside the strip in the rough.'
      : 'Flew into the valley floor. The river keeps the wreck.');
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += dt * 0.12;
  }
  state.particles = state.particles.filter((p) => state.time - p.born < p.life);
  // Wingtip contrails while banking hard, smoke when the hull is hurt.
  if ((state.phase === 'flying' || state.phase === 'landing') && Math.abs(state.plane.bank) > 0.55) {
    state.particles.push({
      x: 0.5 - state.plane.bank * 0.30, y: 0.76, vx: 0, vy: 0.05,
      life: 0.7, born: state.time, color: 'rgba(255,255,255,0.8)', r: 3,
    });
  }
  if (state.hull < 45 && (state.phase === 'flying' || state.phase === 'landing') && rand() < 0.5) {
    state.particles.push({
      x: 0.5 + (rand() - 0.5) * 0.05, y: 0.70, vx: (rand() - 0.5) * 0.05, vy: -0.06,
      life: 1.1, born: state.time, color: 'rgba(70,70,80,0.75)', r: 5 + rand() * 5,
    });
  }
}

// ---------- Rendering ----------

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function render() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 9;
    ctx.translate((rand() - 0.5) * s, (rand() - 0.5) * s);
  }
  // Roll the whole world a little against the bank for a chase-camera feel.
  ctx.translate(W / 2, H * 0.46);
  ctx.rotate(-state.plane.bank * 0.10);
  ctx.translate(-W / 2, -H * 0.46);

  drawSky(ctx, state, W, H);
  drawTerrain(ctx, state, W, H);

  // Far-to-near so nearer objects paint over farther ones.
  const drawables = [
    ...state.rings.map((o) => ({ o, kind: 'ring' })),
    ...state.obstacles.map((o) => ({ o, kind: o.kind })),
    ...state.fuels.map((o) => ({ o, kind: 'fuel' })),
  ].sort((a, b) => b.o.z - a.o.z);
  const nextRing = state.rings.find((r) => !r.judged && r.z > 0);
  for (const { o, kind } of drawables) {
    if (kind === 'ring') drawRing(ctx, state, W, H, o, o === nextRing, state.time);
    else if (kind === 'balloon') drawBalloon(ctx, state, W, H, o, state.time);
    else if (kind === 'spire') drawSpire(ctx, state, W, H, o);
    else drawFuelDrum(ctx, state, W, H, o, state.time);
  }

  drawAircraft(ctx, state, W, H, state.time);

  for (const p of state.particles) {
    const age = (state.time - p.born) / p.life;
    ctx.save();
    ctx.globalAlpha = clamp(1 - age, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * W, p.y * H, p.r * (1 + age), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  if (state.phase === 'title') {
    drawTitleScreen(ctx, state, W, H, state.time);
  } else {
    drawHud(ctx, state, W, H, state.time);
    if (state.phase === 'paused') drawPauseScreen(ctx, W, H);
    if (state.phase === 'won' || state.phase === 'lost') drawEndScreen(ctx, state, W, H, state.time);
  }
  // Vignette to seat the instruments.
  const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,16,28,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

// ---------- Screenshot staging (deterministic dossier frames) ----------

function stageShot(kind) {
  state = freshState();
  state.time = 11.4;
  state.distance = 4200;
  state.best = 8450;
  if (kind === 'title') {
    state.phase = 'title';
    state.plane.bank = 0.30;
    state.plane.heading = 68;
    state.rings = [
      { x: 0.12, y: 0.56, z: 620, passed: false, judged: false },
      { x: -0.34, y: 0.66, z: 1150, passed: false, judged: false },
    ];
    state.obstacles = [{ kind: 'balloon', x: -0.72, y: 0.62, z: 780, seed: 3, judged: false }];
    return;
  }
  // Shared mid-sortie setup: mission 2, combo running, traffic in frame.
  state.phase = 'flying';
  state.missionIndex = 1;
  state.mission = MISSIONS[1];
  state.ringsDone = 5;
  state.totalRings = 11;
  state.combo = 4;
  state.bestCombo = 5;
  state.score = 3925;
  state.fuel = 63;
  state.hull = 76;
  state.plane = {
    x: 0.06, alt: 0.56, bank: 0.34, pitch: -0.10,
    speed: 146, accel: 0.3, heading: 73, throttle: 0.74,
  };
  state.rings = [
    { x: 0.14, y: 0.58, z: 185, passed: false, judged: false },
    { x: -0.34, y: 0.70, z: 640, passed: false, judged: false },
    { x: 0.42, y: 0.48, z: 1100, passed: false, judged: false },
  ];
  state.obstacles = [
    { kind: 'balloon', x: -0.78, y: 0.68, z: 500, seed: 2, judged: false },
    { kind: 'spire', x: 0.78, y: 0.46, z: 900, seed: 5, judged: false },
    { kind: 'balloon', x: 0.55, y: 0.78, z: 1350, seed: 7, judged: false },
  ];
  state.fuels = [{ x: -0.42, y: 0.44, z: 680, seed: 4, judged: false }];
  if (kind === 'play') {
    floater('+400  COMBO ×4', 0.5, 0.20, '#ffe9a8');
    state.floaters[0].born = state.time - 0.25;
    return;
  }
  if (kind === 'landing') {
    state.phase = 'landing';
    state.missionIndex = 2;
    state.mission = MISSIONS[2];
    state.ringsDone = 10;
    state.totalRings = 24;
    state.score = 9875;
    state.fuel = 38;
    state.hull = 76;
    state.runwayZ = 520;
    state.rings = [];
    state.obstacles = [{ kind: 'balloon', x: -0.85, y: 0.70, z: 980, seed: 2, judged: false }];
    state.fuels = [];
    state.plane = {
      x: 0.03, alt: 0.24, bank: 0.08, pitch: 0.16,
      speed: 112, accel: -0.2, heading: 90, throttle: 0.34,
    };
    banner('FINAL APPROACH', 'Runway ahead — ease her down gently', 99);
    return;
  }
  if (kind === 'win') {
    state.phase = 'won';
    state.missionIndex = 2;
    state.mission = MISSIONS[2];
    state.ringsDone = 10;
    state.totalRings = 24;
    state.bestCombo = 7;
    state.score = 12450;
    state.best = 12450;
    state.fuel = 34;
    state.hull = 76;
    state.runwayZ = 300;
    state.rings = [];
    state.obstacles = [];
    state.fuels = [];
    state.plane = {
      x: 0.02, alt: 0.05, bank: 0.02, pitch: 0.05,
      speed: 84, accel: -0.4, heading: 90, throttle: 0.12,
    };
    state.endReason = 'A greaser of a landing — the betta barely rippled his scarf.';
    return;
  }
  if (kind === 'crash') {
    state.phase = 'lost';
    state.hull = 0;
    state.fuel = 21;
    state.score = 3925;
    state.plane.bank = -0.55;
    state.plane.pitch = 0.35;
    state.plane.alt = 0.16;
    state.plane.speed = 96;
    state.endReason = 'The airframe gave up after one hit too many.';
  }
}

// ---------- Main loop ----------

let lastTs = performance.now();
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  if (shotMode) {
    render();
    return; // one deterministic frame; headless Chrome captures it
  }
  if (state.phase !== 'paused') update(dt);
  render();
  requestAnimationFrame(frame);
}

if (shotMode) {
  stageShot(shotMode);
  render();
} else {
  requestAnimationFrame(frame);
}
