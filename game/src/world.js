// world.js — the sky, terrain and everything ahead of the plane: sunset sky,
// layered mountains, a river valley with islands, golden target rings,
// balloons and rock spires to avoid, floating fuel drums, and the home runway.
// Everything is drawn with canvas paths; there are no image assets.

import { clamp, lerp } from './input.js';

// Deterministic pseudo-random from an integer seed, so terrain is stable
// between frames and screenshot runs with the same seed look identical.
export function hash01(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function horizonY(state, H) {
  return H * 0.44 + state.plane.pitch * H * 0.10 + (state.plane.alt - 0.5) * H * 0.06;
}

// Project a world object {x: -1..1 lateral, y: 0..1 altitude, z: metres ahead}
// to screen space. f is 1 at the plane and shrinks with distance.
export function project(state, W, H, obj) {
  const f = 110 / (obj.z + 110);
  const horizon = horizonY(state, H);
  return {
    x: W / 2 + (obj.x - state.plane.x) * W * 0.46 * f - state.plane.bank * W * 0.03 * f,
    y: horizon + (state.plane.alt - obj.y) * H * 0.62 * f,
    f,
  };
}

export function drawSky(ctx, state, W, H) {
  const horizon = horizonY(state, H);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#173a6b');
  sky.addColorStop(0.45, '#2e6ea8');
  sky.addColorStop(0.78, '#e8906f');
  sky.addColorStop(1, '#ffc98a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));

  // Low sun with a soft halo, drifting slowly against heading.
  const sunX = W * 0.72 - ((state.plane.heading % 360) / 360) * W * 0.2;
  const sunY = horizon - H * 0.16;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.34);
  halo.addColorStop(0, 'rgba(255,236,190,0.95)');
  halo.addColorStop(0.25, 'rgba(255,190,120,0.45)');
  halo.addColorStop(1, 'rgba(255,170,110,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - H * 0.34, sunY - H * 0.34, H * 0.68, H * 0.68);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath();
  ctx.arc(sunX, sunY, H * 0.045, 0, Math.PI * 2);
  ctx.fill();

  drawCloudLayer(ctx, state, W, H, horizon, 0.55, 'rgba(255,225,205,0.55)', 7);
  drawMountains(ctx, state, W, H, horizon, 0.16, '#4a5f8a', 11, 0.35);
  drawMountains(ctx, state, W, H, horizon, 0.10, '#33497a', 23, 0.6);
  drawCloudLayer(ctx, state, W, H, horizon, 0.9, 'rgba(255,240,225,0.8)', 31);
}

function drawMountains(ctx, state, W, H, horizon, heightFrac, color, seed, parallax) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, horizon + 2);
  const shift = (state.plane.heading * parallax * 4 + state.distance * parallax * 0.002) % 160;
  for (let x = -160; x <= W + 160; x += 40) {
    const i = Math.round((x + shift) / 40);
    const peak = horizon - H * heightFrac * (0.35 + hash01(seed + i) * 0.95);
    ctx.lineTo(x + 20 - (shift % 40), peak);
    ctx.lineTo(x + 40 - (shift % 40), horizon - H * heightFrac * 0.18 * hash01(seed + i + 50));
  }
  ctx.lineTo(W, horizon + 2);
  ctx.closePath();
  ctx.fill();
  // Snow caps catching the sunset on the taller peaks.
  ctx.fillStyle = 'rgba(255,214,190,0.75)';
  for (let x = -160; x <= W + 160; x += 40) {
    const i = Math.round((x + shift) / 40);
    const hgt = hash01(seed + i);
    if (hgt < 0.72) continue;
    const peak = horizon - H * heightFrac * (0.35 + hgt * 0.95);
    const px = x + 20 - (shift % 40);
    ctx.beginPath();
    ctx.moveTo(px - 13, peak + H * 0.022);
    ctx.lineTo(px, peak);
    ctx.lineTo(px + 13, peak + H * 0.022);
    ctx.lineTo(px + 4, peak + H * 0.016);
    ctx.lineTo(px, peak + H * 0.026);
    ctx.lineTo(px - 5, peak + H * 0.015);
    ctx.closePath();
    ctx.fill();
  }
}

function drawCloudLayer(ctx, state, W, H, horizon, scale, color, seed) {
  ctx.fillStyle = color;
  for (let i = 0; i < 14; i++) {
    const speed = 0.004 * scale;
    let cx = (hash01(seed + i * 3) * 1.3 - ((state.distance * speed + state.plane.heading * 0.0006 * scale) % 1.3)) * W;
    if (cx < -W * 0.25) cx += W * 1.3;
    const cy = horizon - H * (0.06 + hash01(seed + i * 7) * 0.34) * scale + state.plane.pitch * H * 0.05;
    const r = H * (0.028 + hash01(seed + i * 13) * 0.045) * scale;
    for (let puff = 0; puff < 5; puff++) {
      ctx.beginPath();
      ctx.ellipse(cx + (puff - 2) * r * 0.95, cy + Math.sin(puff * 1.7 + i) * r * 0.22,
        r * (1.25 - Math.abs(puff - 2) * 0.18), r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawTerrain(ctx, state, W, H) {
  const horizon = horizonY(state, H);
  const ground = ctx.createLinearGradient(0, horizon, 0, H);
  ground.addColorStop(0, '#7fae6d');
  ground.addColorStop(0.25, '#4e8a58');
  ground.addColorStop(0.7, '#2f6b4a');
  ground.addColorStop(1, '#1d4d38');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, W, H - horizon);

  // Patchwork fields: perspective bands rushing under the plane.
  const segLen = 90;
  const firstSeg = Math.floor(state.distance / segLen);
  for (let s = 26; s >= 0; s--) {
    const seg = firstSeg + s;
    const zNear = s * segLen - (state.distance % segLen);
    const zFar = zNear + segLen;
    const yNear = groundY(state, H, zNear);
    const yFar = groundY(state, H, zFar);
    if (yNear < horizon) continue;
    for (let lane = -4; lane < 4; lane++) {
      const tone = hash01(seg * 17 + lane * 31);
      ctx.fillStyle = tone < 0.33 ? 'rgba(214,178,84,0.30)'
        : tone < 0.66 ? 'rgba(64,140,74,0.34)' : 'rgba(38,104,66,0.36)';
      const xNearL = groundX(state, W, lane * 0.55, zNear);
      const xNearR = groundX(state, W, (lane + 1) * 0.55, zNear);
      const xFarL = groundX(state, W, lane * 0.55, zFar);
      const xFarR = groundX(state, W, (lane + 1) * 0.55, zFar);
      ctx.beginPath();
      ctx.moveTo(xFarL, yFar);
      ctx.lineTo(xFarR, yFar);
      ctx.lineTo(xNearR, yNear);
      ctx.lineTo(xNearL, yNear);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawRiver(ctx, state, W, H, horizon);
  drawIslandsAndTrees(ctx, state, W, H);
  if (state.phase === 'landing' || state.phase === 'won') drawRunway(ctx, state, W, H);
}

function groundY(state, H, z) {
  const horizon = horizonY(state, H);
  const f = 110 / (Math.max(z, 0) + 110);
  return horizon + (state.plane.alt + 0.12) * H * 0.62 * f + (1 - f) * 0;
}

function groundX(state, W, worldX, z) {
  const f = 110 / (Math.max(z, 0) + 110);
  return W / 2 + (worldX - state.plane.x) * W * 0.46 * f;
}

function drawRiver(ctx, state, W, H, horizon) {
  // A winding river down the valley floor, its centreline a sine of distance.
  ctx.beginPath();
  const pts = [];
  for (let z = 2400; z >= 0; z -= 80) {
    const centre = Math.sin((state.distance + z) * 0.0016) * 0.85;
    pts.push([groundX(state, W, centre - 0.16, z), groundY(state, H, z), z]);
  }
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  for (let z = 0; z <= 2400; z += 80) {
    const centre = Math.sin((state.distance + z) * 0.0016) * 0.85;
    ctx.lineTo(groundX(state, W, centre + 0.16, z), groundY(state, H, z));
  }
  ctx.closePath();
  const water = ctx.createLinearGradient(0, horizon, 0, H);
  water.addColorStop(0, '#8fd0e8');
  water.addColorStop(0.4, '#3f8fc4');
  water.addColorStop(1, '#1d5f96');
  ctx.fillStyle = water;
  ctx.fill();
  // Sun glitter down the middle of the river.
  ctx.strokeStyle = 'rgba(255,225,170,0.55)';
  ctx.lineWidth = Math.max(1, H * 0.004);
  ctx.beginPath();
  for (let z = 1600; z >= 0; z -= 90) {
    const centre = Math.sin((state.distance + z) * 0.0016) * 0.85;
    const x = groundX(state, W, centre, z);
    const y = groundY(state, H, z);
    if (z === 1600) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawIslandsAndTrees(ctx, state, W, H) {
  const segLen = 130;
  const firstSeg = Math.floor(state.distance / segLen);
  for (let s = 18; s >= 0; s--) {
    const seg = firstSeg + s;
    const z = s * segLen - (state.distance % segLen) + 40;
    const f = 110 / (z + 110);
    for (let k = 0; k < 3; k++) {
      const wx = (hash01(seg * 41 + k * 7) - 0.5) * 4.4;
      if (Math.abs(wx - Math.sin((state.distance + z) * 0.0016) * 0.85) < 0.35) continue;
      const x = groundX(state, W, wx, z);
      const y = groundY(state, H, z);
      if (x < -80 || x > W + 80 || y < horizonY(state, H)) continue;
      const r = H * 0.05 * f + 2;
      // Tree cluster: dark canopy blobs on short trunks, warm rim light.
      ctx.fillStyle = 'rgba(20,70,44,0.9)';
      for (let t = 0; t < 4; t++) {
        ctx.beginPath();
        ctx.ellipse(x + (t - 1.5) * r * 0.55, y - r * (0.5 + hash01(seg + t) * 0.4),
          r * 0.62, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,190,130,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.35, y - r * 0.85, r * 0.5, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawRunway(ctx, state, W, H) {
  // Home strip straight ahead during the landing phase: asphalt trapezoid,
  // threshold bars, centreline dashes, edge lights and PAPI lamps.
  const zFar = Math.max(60, state.runwayZ);
  const zNear = Math.max(0, state.runwayZ - 620);
  const halfW = 0.34;
  const corners = [
    [groundX(state, W, -halfW, zFar), groundY(state, H, zFar)],
    [groundX(state, W, halfW, zFar), groundY(state, H, zFar)],
    [groundX(state, W, halfW, zNear), groundY(state, H, zNear)],
    [groundX(state, W, -halfW, zNear), groundY(state, H, zNear)],
  ];
  ctx.beginPath();
  ctx.moveTo(corners[0][0], corners[0][1]);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i][0], corners[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#3a4149';
  ctx.fill();
  ctx.strokeStyle = '#e8eef2';
  ctx.lineWidth = Math.max(1.5, H * 0.005);
  ctx.stroke();

  // Threshold piano keys at the far end.
  ctx.fillStyle = '#f4f7f9';
  for (let i = 0; i < 6; i++) {
    const wx = -halfW + 0.05 + i * 0.105;
    const z1 = zFar - 8, z2 = zFar - 70;
    ctx.beginPath();
    ctx.moveTo(groundX(state, W, wx, z1), groundY(state, H, z1));
    ctx.lineTo(groundX(state, W, wx + 0.055, z1), groundY(state, H, z1));
    ctx.lineTo(groundX(state, W, wx + 0.055, z2), groundY(state, H, z2));
    ctx.lineTo(groundX(state, W, wx, z2), groundY(state, H, z2));
    ctx.closePath();
    ctx.fill();
  }
  // Centreline dashes running toward the plane.
  for (let z = zNear + 30; z < zFar - 90; z += 85) {
    ctx.beginPath();
    ctx.moveTo(groundX(state, W, -0.022, z), groundY(state, H, z));
    ctx.lineTo(groundX(state, W, 0.022, z), groundY(state, H, z));
    ctx.lineTo(groundX(state, W, 0.022, z + 42), groundY(state, H, z + 42));
    ctx.lineTo(groundX(state, W, -0.022, z + 42), groundY(state, H, z + 42));
    ctx.closePath();
    ctx.fill();
  }
  // Edge lights and a pair of approach strobes.
  for (let z = zNear; z <= zFar; z += 78) {
    const f = 110 / (z + 110);
    for (const side of [-1, 1]) {
      const x = groundX(state, W, side * (halfW + 0.045), z);
      const y = groundY(state, H, z);
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.2, H * 0.008 * f + 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Hangar and windsock beside the strip so the field reads as a place.
  const hx = groundX(state, W, 0.95, zFar - 120);
  const hy = groundY(state, H, zFar - 120);
  const hs = H * 0.09 * (110 / (zFar - 10));
  if (hs > 4) {
    ctx.fillStyle = '#8a4b3a';
    ctx.fillRect(hx - hs, hy - hs * 0.62, hs * 2, hs * 0.62);
    ctx.fillStyle = '#5d3125';
    ctx.beginPath();
    ctx.moveTo(hx - hs * 1.12, hy - hs * 0.62);
    ctx.lineTo(hx, hy - hs * 1.05);
    ctx.lineTo(hx + hs * 1.12, hy - hs * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2c2f36';
    ctx.fillRect(hx - hs * 0.62, hy - hs * 0.5, hs * 1.24, hs * 0.5);
  }
}

export function drawRing(ctx, state, W, H, ring, isNext, time) {
  const p = project(state, W, H, ring);
  if (p.x < -W * 0.4 || p.x > W * 1.4 || p.y < -H * 0.4 || p.y > H * 1.3) return;
  const r = H * 0.44 * p.f + 7;
  const pulse = isNext ? 1 + Math.sin(time * 5) * 0.035 : 1;
  // Glow halo, then the golden torus with a bright inner edge.
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.55, p.x, p.y, r * 1.45);
  glow.addColorStop(0, 'rgba(255,205,80,0)');
  glow.addColorStop(0.72, isNext ? 'rgba(120,255,170,0.34)' : 'rgba(255,195,70,0.30)');
  glow.addColorStop(1, 'rgba(255,195,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = Math.max(2.5, r * 0.13);
  ctx.strokeStyle = ring.passed ? 'rgba(140,255,190,0.9)' : isNext ? '#5df2a0' : '#ffc93c';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r * pulse, r * 0.96 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, r * 0.045);
  ctx.strokeStyle = 'rgba(255,250,220,0.95)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r * 0.93 * pulse, r * 0.89 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Chevrons on the rim pointing the way through, plus orbiting sparkles.
  ctx.fillStyle = isNext ? '#baffd9' : '#ffe9a8';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + time * 0.7;
    const cx = p.x + Math.cos(a) * r * pulse;
    const cy = p.y + Math.sin(a) * r * 0.96 * pulse;
    const s = Math.max(2, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.8, cy + s * 0.7);
    ctx.lineTo(cx - s * 0.8, cy + s * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  if (isNext && ring.z > 60) {
    ctx.font = `700 ${Math.max(11, H * 0.024)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(6,40,26,0.65)';
    const label = `${Math.round(ring.z)} m`;
    const tw = ctx.measureText(label).width + 16;
    roundRect(ctx, p.x - tw / 2, p.y - r - H * 0.052, tw, H * 0.04, 8);
    ctx.fill();
    ctx.fillStyle = '#d8ffe9';
    ctx.fillText(label, p.x, p.y - r - H * 0.052 + H * 0.029);
  }
}

export function drawBalloon(ctx, state, W, H, ob, time) {
  const p = project(state, W, H, ob);
  const r = H * 0.23 * p.f + 4;
  const bob = Math.sin(time * 1.3 + ob.seed) * r * 0.06;
  const stripes = ['#e84a5f', '#ffb84d', '#2ec4b6', '#4361ee'];
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = stripes[i % stripes.length];
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + bob, r * Math.abs(Math.cos((i / 8) * Math.PI)) + r * 0.12, r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x - r * 0.34, p.y + bob - r * 0.36, r * 0.3, r * 0.44, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Ropes and basket.
  ctx.strokeStyle = 'rgba(60,40,25,0.85)';
  ctx.lineWidth = Math.max(1, r * 0.035);
  for (const side of [-0.5, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(p.x + side * r, p.y + bob + r * 0.72);
    ctx.lineTo(p.x + side * r * 0.42, p.y + bob + r * 1.42);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(p.x - r * 0.42, p.y + bob + r * 1.42, r * 0.84, r * 0.55);
  ctx.fillStyle = '#6d4423';
  ctx.fillRect(p.x - r * 0.42, p.y + bob + r * 1.42, r * 0.84, r * 0.14);
}

export function drawSpire(ctx, state, W, H, ob) {
  // A rock spire rising from the valley floor; its tip is at ob.y altitude.
  const tip = project(state, W, H, ob);
  const baseY = groundY(state, H, ob.z);
  const halfBase = H * 0.13 * tip.f + 4;
  const grad = ctx.createLinearGradient(tip.x - halfBase, 0, tip.x + halfBase, 0);
  grad.addColorStop(0, '#5b4a63');
  grad.addColorStop(0.55, '#8a6f7d');
  grad.addColorStop(1, '#463a52');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x + halfBase, baseY);
  ctx.lineTo(tip.x - halfBase, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,205,170,0.8)';
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x + halfBase * 0.34, tip.y + (baseY - tip.y) * 0.3);
  ctx.lineTo(tip.x - halfBase * 0.2, tip.y + (baseY - tip.y) * 0.24);
  ctx.closePath();
  ctx.fill();
  // Red warning beacon on the tip.
  ctx.fillStyle = '#ff4757';
  ctx.beginPath();
  ctx.arc(tip.x, tip.y - 3, Math.max(1.6, H * 0.009 * tip.f + 1), 0, Math.PI * 2);
  ctx.fill();
}

export function drawFuelDrum(ctx, state, W, H, fuel, time) {
  const p = project(state, W, H, fuel);
  const r = H * 0.075 * p.f + 3;
  const bob = Math.sin(time * 2.2 + fuel.seed) * r * 0.18;
  const glow = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, r * 2.6);
  glow.addColorStop(0, 'rgba(255,120,80,0.5)');
  glow.addColorStop(1, 'rgba(255,120,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Parachute canopy above the drum.
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + bob - r * 1.55, r * 1.25, r * 0.62, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,50,30,0.8)';
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (const side of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.moveTo(p.x + side * r * 1.2, p.y + bob - r * 1.55);
    ctx.lineTo(p.x + side * r * 0.3, p.y + bob - r * 0.55);
    ctx.stroke();
  }
  // The drum itself, with FUEL stencilled on when big enough to read.
  ctx.fillStyle = '#d63c2f';
  roundRect(ctx, p.x - r * 0.62, p.y + bob - r * 0.55, r * 1.24, r * 1.5, r * 0.18);
  ctx.fill();
  ctx.fillStyle = '#a82a20';
  ctx.fillRect(p.x - r * 0.62, p.y + bob - r * 0.1, r * 1.24, r * 0.16);
  ctx.fillRect(p.x - r * 0.62, p.y + bob + r * 0.45, r * 1.24, r * 0.16);
  if (r > 13) {
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${r * 0.42}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('FUEL', p.x, p.y + bob + r * 0.32);
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export { clamp, lerp };
