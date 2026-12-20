// hud.js — instruments and screens: heading compass tape, altitude and
// airspeed tapes, fuel / hull / throttle gauges, mission banner, warnings,
// and the title, pause, victory and crash screens. Lit-glass style: dark
// translucent panels, cyan-green digits, amber warnings.

import { clamp } from './input.js';
import { roundRect } from './world.js';

const PANEL = 'rgba(8,26,38,0.72)';
const EDGE = 'rgba(120,230,200,0.55)';
const DIGIT = '#a7f3d0';
const AMBER = '#ffc93c';
const RED = '#ff6b5e';

export function drawHud(ctx, state, W, H, time) {
  drawCompassTape(ctx, state, W, H);
  drawTape(ctx, state, W, H, 'alt');
  drawTape(ctx, state, W, H, 'spd');
  drawGauges(ctx, state, W, H);
  drawMissionCard(ctx, state, W, H);
  drawReticle(ctx, state, W, H);
  drawWarnings(ctx, state, W, H, time);
  if (state.banner && state.banner.until > time) drawBanner(ctx, state, W, H, time);
  if (state.floaters.length) drawFloaters(ctx, state, W, H, time);
}

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawCompassTape(ctx, state, W, H) {
  const w = Math.min(W * 0.46, 560), h = H * 0.062;
  const x = W / 2 - w / 2, y = H * 0.018;
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  ctx.clip();
  const pxPerDeg = w / 90;
  const heading = ((state.plane.heading % 360) + 360) % 360;
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = Math.round((heading + d) / 5) * 5;
    const offset = ((deg - heading + 540) % 360) - 180;
    const tx = W / 2 + offset * pxPerDeg;
    if (tx < x || tx > x + w) continue;
    const norm = ((deg % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.strokeStyle = major ? DIGIT : 'rgba(167,243,208,0.45)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + h * 0.58);
    ctx.lineTo(tx, y + h * (major ? 0.30 : 0.44));
    ctx.stroke();
    if (major) {
      const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm / 10);
      ctx.fillStyle = norm % 90 === 0 ? AMBER : DIGIT;
      ctx.font = `700 ${h * 0.32}px system-ui, sans-serif`;
      ctx.fillText(label, tx, y + h * 0.50);
    }
  }
  ctx.restore();
  // Centre caret and digital heading readout.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + h + 2);
  ctx.lineTo(W / 2 + 8, y + h + 2);
  ctx.lineTo(W / 2, y + h + 13);
  ctx.closePath();
  ctx.fill();
  ctx.font = `800 ${h * 0.42}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,26,38,0.8)';
  const label = `${String(Math.round(heading)).padStart(3, '0')}°`;
  const tw = ctx.measureText(label).width + 18;
  roundRect(ctx, W / 2 - tw / 2, y + h + 14, tw, h * 0.62, 7);
  ctx.fill();
  ctx.fillStyle = DIGIT;
  ctx.fillText(label, W / 2, y + h + 14 + h * 0.47);
}

function drawTape(ctx, state, W, H, kind) {
  const isAlt = kind === 'alt';
  const value = isAlt ? state.plane.alt * 3000 : state.plane.speed;
  const step = isAlt ? 250 : 20;
  const range = isAlt ? 1500 : 120;
  const w = Math.max(76, W * 0.075), h = H * 0.44;
  const x = isAlt ? W - w - W * 0.016 : W * 0.016;
  const y = H * 0.24;
  panel(ctx, x, y, w, h, 12);
  ctx.save();
  roundRect(ctx, x, y, w, h, 12);
  ctx.clip();
  const pxPerUnit = h / range;
  ctx.textAlign = isAlt ? 'left' : 'right';
  const start = Math.floor((value - range / 2) / step) * step;
  for (let v = start; v <= value + range / 2; v += step) {
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    const major = isAlt ? v % 500 === 0 : v % 40 === 0;
    ctx.strokeStyle = major ? DIGIT : 'rgba(167,243,208,0.4)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    if (isAlt) { ctx.moveTo(x + 4, ty); ctx.lineTo(x + (major ? 20 : 12), ty); }
    else { ctx.moveTo(x + w - 4, ty); ctx.lineTo(x + w - (major ? 20 : 12), ty); }
    ctx.stroke();
    if (major) {
      ctx.fillStyle = DIGIT;
      ctx.font = `600 ${Math.max(11, H * 0.021)}px ui-monospace, monospace`;
      ctx.fillText(isAlt ? String(v) : String(v), isAlt ? x + 24 : x + w - 24, ty + H * 0.008);
    }
  }
  // Danger bands: ground proximity on altitude, stall / overspeed on speed.
  if (isAlt && value < 450) {
    ctx.fillStyle = 'rgba(255,80,60,0.28)';
    ctx.fillRect(x, y + h / 2 + (value - 450) * pxPerUnit, w, h);
  }
  if (!isAlt) {
    ctx.fillStyle = 'rgba(255,80,60,0.28)';
    ctx.fillRect(x, y + h / 2 + (value - 78) * pxPerUnit, w, h);
    ctx.fillStyle = 'rgba(255,180,60,0.22)';
    ctx.fillRect(x, y, w, h / 2 - (215 - value) * pxPerUnit);
  }
  ctx.restore();
  // Digital readout box pointing at the tape centre.
  const boxW = w * 0.92, boxH = H * 0.052;
  const bx = x + (w - boxW) / 2, by = y + h / 2 - boxH / 2;
  ctx.fillStyle = 'rgba(4,18,28,0.92)';
  roundRect(ctx, bx, by, boxW, boxH, 8);
  ctx.fill();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.font = `800 ${boxH * 0.52}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(isAlt ? String(Math.round(value)) : String(Math.round(value)), bx + boxW / 2, by + boxH * 0.68);
  ctx.fillStyle = DIGIT;
  ctx.font = `700 ${Math.max(10, H * 0.018)}px system-ui, sans-serif`;
  ctx.fillText(isAlt ? 'ALT · FT' : 'SPD · KT', x + w / 2, y - 8);
  // Vertical-speed / acceleration chevron.
  const rate = isAlt ? -state.plane.pitch : state.plane.accel;
  if (Math.abs(rate) > 0.08) {
    ctx.fillStyle = rate > 0 ? '#5df2a0' : RED;
    const dir = rate > 0 ? -1 : 1;
    const cxp = isAlt ? x - 12 : x + w + 12;
    ctx.beginPath();
    ctx.moveTo(cxp, y + h / 2 + dir * 10);
    ctx.lineTo(cxp - 7, y + h / 2 - dir * 4);
    ctx.lineTo(cxp + 7, y + h / 2 - dir * 4);
    ctx.closePath();
    ctx.fill();
  }
}

function gauge(ctx, x, y, r, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(4,18,28,0.9)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const start = Math.PI * 0.75, sweep = Math.PI * 1.5;
  ctx.strokeStyle = 'rgba(167,243,208,0.25)';
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.78, start, start + sweep);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.78, start, start + sweep * clamp(frac, 0, 1));
  ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const a = start + (i / 4) * sweep;
    ctx.strokeStyle = DIGIT;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.60, y + Math.sin(a) * r * 0.60);
    ctx.lineTo(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68);
    ctx.stroke();
  }
  const na = start + sweep * clamp(frac, 0, 1);
  ctx.strokeStyle = '#fff7e0';
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.62, y + Math.sin(na) * r * 0.62);
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.10, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = DIGIT;
  ctx.font = `700 ${r * 0.30}px system-ui, sans-serif`;
  ctx.fillText(label, x, y + r * 0.52);
  ctx.fillStyle = '#fff7e0';
  ctx.font = `800 ${r * 0.34}px ui-monospace, monospace`;
  ctx.fillText(valueText, x, y + r * 0.86);
}

function drawGauges(ctx, state, W, H) {
  const r = Math.min(H * 0.072, 64);
  const y = H - r - H * 0.022;
  const x0 = W * 0.016 + r;
  const gap = r * 2 + 14;
  panel(ctx, x0 - r - 12, y - r - 12, gap * 2 + r * 2 + 24, r * 2 + 24, 16);
  const fuelColor = state.fuel < 22 ? RED : state.fuel < 45 ? AMBER : '#5df2a0';
  const hullColor = state.hull < 30 ? RED : state.hull < 60 ? AMBER : '#5df2a0';
  gauge(ctx, x0, y, r, state.fuel / 100, fuelColor, 'FUEL', `${Math.round(state.fuel)}%`);
  gauge(ctx, x0 + gap, y, r, state.hull / 100, hullColor, 'HULL', `${Math.round(state.hull)}%`);
  gauge(ctx, x0 + gap * 2, y, r, state.plane.throttle, '#6ecbff', 'THR', `${Math.round(state.plane.throttle * 100)}%`);
}

function drawMissionCard(ctx, state, W, H) {
  const w = Math.min(W * 0.36, 430), h = H * 0.145;
  const x = W - w - W * 0.016, y = H - h - H * 0.022;
  panel(ctx, x, y, w, h, 14);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = `800 ${H * 0.024}px system-ui, sans-serif`;
  ctx.fillText(state.phase === 'landing' ? 'FINAL · LANDING' : `M${state.missionIndex + 1} · ${state.mission.name.toUpperCase()}`, x + 16, y + H * 0.040);
  ctx.fillStyle = '#eafff3';
  ctx.font = `600 ${H * 0.022}px system-ui, sans-serif`;
  const goal = state.phase === 'landing'
    ? 'Line up with the runway, ease down gently'
    : `Fly through ${state.mission.rings} golden rings`;
  ctx.fillText(goal, x + 16, y + H * 0.072);
  // Ring pips.
  const total = state.mission.rings;
  const pipR = Math.min(11, (w - 40) / (total * 2.4));
  for (let i = 0; i < total; i++) {
    const px = x + 18 + pipR + i * pipR * 2.4;
    const py = y + H * 0.108;
    ctx.strokeStyle = i < state.ringsDone ? '#5df2a0' : 'rgba(255,201,60,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, py, pipR, 0, Math.PI * 2);
    ctx.stroke();
    if (i < state.ringsDone) {
      ctx.fillStyle = '#5df2a0';
      ctx.beginPath();
      ctx.arc(px, py, pipR * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff7e0';
  ctx.font = `800 ${H * 0.030}px ui-monospace, monospace`;
  ctx.fillText(String(state.score).padStart(6, '0'), x + w - 16, y + H * 0.040);
  ctx.fillStyle = DIGIT;
  ctx.font = `700 ${H * 0.017}px system-ui, sans-serif`;
  ctx.fillText(state.combo > 1 ? `SCORE · COMBO ×${state.combo}` : 'SCORE', x + w - 16, y + H * 0.066);
  if (state.best > 0) {
    ctx.fillStyle = 'rgba(167,243,208,0.75)';
    ctx.fillText(`BEST ${state.best}`, x + w - 16, y + H * 0.092);
  }
}

function drawReticle(ctx, state, W, H) {
  const cx = W / 2, cy = H * 0.44 + state.plane.pitch * H * 0.10;
  ctx.strokeStyle = 'rgba(167,243,208,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.stroke();
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 22, cy + dy * 22);
    ctx.lineTo(cx + dx * 38, cy + dy * 38);
    ctx.stroke();
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  // Bank indicator arc under the reticle.
  ctx.strokeStyle = 'rgba(167,243,208,0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy + 64, 46, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  const ba = Math.PI * 1.5 + state.plane.bank * 0.7;
  ctx.fillStyle = '#5df2a0';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ba) * 46, cy + 64 + Math.sin(ba) * 46, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawWarnings(ctx, state, W, H, time) {
  const warnings = [];
  if (state.plane.speed < 82 && state.phase !== 'won') warnings.push(['STALL — ADD THROTTLE', RED]);
  if (state.fuel < 22 && state.fuel > 0) warnings.push(['LOW FUEL — FIND A RED DRUM', AMBER]);
  if (state.fuel <= 0) warnings.push(['ENGINE OUT — GLIDE TO THE STRIP', RED]);
  if (state.plane.alt < 0.07 && state.phase === 'flying') warnings.push(['PULL UP — TERRAIN', RED]);
  if (state.hull < 30) warnings.push(['HULL CRITICAL', RED]);
  if (!warnings.length) return;
  if (Math.floor(time * 2.4) % 2 === 1 && warnings[0][1] === RED) return; // blink hard warnings
  ctx.textAlign = 'center';
  warnings.slice(0, 2).forEach(([text, color], i) => {
    const y = H * 0.175 + i * H * 0.052;
    ctx.font = `800 ${H * 0.027}px system-ui, sans-serif`;
    const tw = ctx.measureText(text).width + 34;
    ctx.fillStyle = 'rgba(40,8,8,0.72)';
    roundRect(ctx, W / 2 - tw / 2, y - H * 0.034, tw, H * 0.048, 9);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, W / 2, y);
  });
}

function drawBanner(ctx, state, W, H, time) {
  const remain = state.banner.until - time;
  const alpha = clamp(Math.min(remain / 0.4, 1), 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = `900 ${H * 0.052}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(6,30,24,0.55)';
  const tw = ctx.measureText(state.banner.text).width + 56;
  roundRect(ctx, W / 2 - tw / 2, H * 0.24, tw, H * 0.085, 16);
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.stroke();
  ctx.fillStyle = '#eafff3';
  ctx.fillText(state.banner.text, W / 2, H * 0.24 + H * 0.058);
  if (state.banner.sub) {
    ctx.font = `600 ${H * 0.024}px system-ui, sans-serif`;
    ctx.fillStyle = DIGIT;
    ctx.fillText(state.banner.sub, W / 2, H * 0.24 + H * 0.118);
  }
  ctx.restore();
}

function drawFloaters(ctx, state, W, H, time) {
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const age = time - f.born;
    if (age > 1.4) continue;
    ctx.save();
    ctx.globalAlpha = clamp(1.4 - age, 0, 1);
    ctx.font = `900 ${H * 0.036}px system-ui, sans-serif`;
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(6,30,24,0.8)';
    ctx.lineWidth = 4;
    const y = f.y * H - age * H * 0.07;
    ctx.strokeText(f.text, f.x * W, y);
    ctx.fillText(f.text, f.x * W, y);
    ctx.restore();
  }
}

// ---------- Full screens ----------

function dim(ctx, W, H, alpha = 0.42) {
  ctx.fillStyle = `rgba(6,20,34,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

export function drawTitleScreen(ctx, state, W, H, time) {
  dim(ctx, W, H, 0.30);
  ctx.textAlign = 'center';
  const titleY = H * 0.20;
  ctx.font = `900 ${Math.min(H * 0.105, W * 0.085)}px system-ui, sans-serif`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(6,40,50,0.85)';
  ctx.strokeText('SKY BETTA', W / 2, titleY);
  const grad = ctx.createLinearGradient(0, titleY - H * 0.09, 0, titleY);
  grad.addColorStop(0, '#fff3cf');
  grad.addColorStop(0.55, '#ffc93c');
  grad.addColorStop(1, '#ff8c42');
  ctx.fillStyle = grad;
  ctx.fillText('SKY BETTA', W / 2, titleY);
  ctx.font = `800 ${H * 0.040}px system-ui, sans-serif`;
  ctx.fillStyle = '#a7f3d0';
  ctx.strokeStyle = 'rgba(6,40,50,0.8)';
  ctx.lineWidth = 6;
  ctx.strokeText('— RING RUN —', W / 2, titleY + H * 0.058);
  ctx.fillText('— RING RUN —', W / 2, titleY + H * 0.058);
  ctx.font = `600 ${H * 0.026}px system-ui, sans-serif`;
  ctx.fillStyle = '#eafff3';
  ctx.fillText('Thread the golden rings over the river valley, mind your fuel,', W / 2, titleY + H * 0.108);
  ctx.fillText('dodge balloons and rock spires, then bring her home to the strip.', W / 2, titleY + H * 0.142);

  const cardW = Math.min(W * 0.62, 760), cardH = H * 0.235;
  const cx = W / 2 - cardW / 2, cy = H * 0.545;
  panel(ctx, cx, cy, cardW, cardH, 18);
  ctx.textAlign = 'left';
  ctx.font = `700 ${H * 0.024}px system-ui, sans-serif`;
  const lines = [
    ['Steer', 'Arrow keys / A D · mouse · touch drag'],
    ['Pitch', 'Arrow Up climbs · Arrow Down dives'],
    ['Throttle', 'W / S or Shift / Ctrl · Space = boost'],
    ['Pause · Mute', 'P · M'],
  ];
  lines.forEach(([k, v], i) => {
    const ly = cy + H * 0.048 + i * H * 0.045;
    ctx.fillStyle = AMBER;
    ctx.fillText(k, cx + 30, ly);
    ctx.fillStyle = '#eafff3';
    ctx.fillText(v, cx + cardW * 0.30, ly);
  });
  if (Math.floor(time * 1.6) % 2 === 0) {
    ctx.textAlign = 'center';
    ctx.font = `900 ${H * 0.036}px system-ui, sans-serif`;
    ctx.fillStyle = '#5df2a0';
    ctx.strokeStyle = 'rgba(6,40,30,0.85)';
    ctx.lineWidth = 6;
    const msg = 'PRESS ENTER OR CLICK TO TAKE OFF';
    ctx.strokeText(msg, W / 2, H * 0.865);
    ctx.fillText(msg, W / 2, H * 0.865);
  }
  if (state.best > 0) {
    ctx.textAlign = 'center';
    ctx.font = `700 ${H * 0.023}px system-ui, sans-serif`;
    ctx.fillStyle = DIGIT;
    ctx.fillText(`Best score so far: ${state.best}`, W / 2, H * 0.915);
  }
}

export function drawPauseScreen(ctx, W, H) {
  dim(ctx, W, H, 0.5);
  ctx.textAlign = 'center';
  ctx.font = `900 ${H * 0.07}px system-ui, sans-serif`;
  ctx.fillStyle = '#eafff3';
  ctx.fillText('PAUSED', W / 2, H * 0.44);
  ctx.font = `600 ${H * 0.027}px system-ui, sans-serif`;
  ctx.fillStyle = DIGIT;
  ctx.fillText('Press P or Enter to keep flying · R to restart the sortie', W / 2, H * 0.52);
}

export function drawEndScreen(ctx, state, W, H, time) {
  const won = state.phase === 'won';
  dim(ctx, W, H, won ? 0.34 : 0.52);
  ctx.textAlign = 'center';
  const headY = H * 0.26;
  ctx.font = `900 ${Math.min(H * 0.085, W * 0.07)}px system-ui, sans-serif`;
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(6,40,50,0.85)';
  const head = won ? 'TOUCHDOWN!' : 'SORTIE OVER';
  ctx.strokeText(head, W / 2, headY);
  ctx.fillStyle = won ? '#5df2a0' : RED;
  ctx.fillText(head, W / 2, headY);
  ctx.font = `600 ${H * 0.028}px system-ui, sans-serif`;
  ctx.fillStyle = '#eafff3';
  ctx.fillText(state.endReason, W / 2, headY + H * 0.055);

  const cardW = Math.min(W * 0.52, 620), cardH = H * 0.30;
  const cx = W / 2 - cardW / 2, cy = H * 0.40;
  panel(ctx, cx, cy, cardW, cardH, 18);
  const rows = [
    ['Rings threaded', `${state.totalRings}`],
    ['Best combo', `×${Math.max(1, state.bestCombo)}`],
    ['Fuel left', `${Math.max(0, Math.round(state.fuel))}%`],
    ['Hull left', `${Math.max(0, Math.round(state.hull))}%`],
    ['Final score', `${state.score}`],
  ];
  ctx.font = `700 ${H * 0.027}px system-ui, sans-serif`;
  rows.forEach(([k, v], i) => {
    const ly = cy + H * 0.052 + i * H * 0.052;
    ctx.textAlign = 'left';
    ctx.fillStyle = i === rows.length - 1 ? AMBER : DIGIT;
    ctx.fillText(k, cx + 34, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(v, cx + cardW - 34, ly);
  });
  if (state.score >= state.best && state.score > 0) {
    ctx.textAlign = 'center';
    ctx.font = `800 ${H * 0.024}px system-ui, sans-serif`;
    ctx.fillStyle = AMBER;
    ctx.fillText('★ NEW BEST SCORE ★', W / 2, cy + cardH + H * 0.045);
  }
  if (Math.floor(time * 1.6) % 2 === 0) {
    ctx.textAlign = 'center';
    ctx.font = `900 ${H * 0.033}px system-ui, sans-serif`;
    ctx.fillStyle = '#5df2a0';
    ctx.strokeStyle = 'rgba(6,40,30,0.85)';
    ctx.lineWidth = 6;
    const msg = 'PRESS ENTER TO FLY AGAIN';
    ctx.strokeText(msg, W / 2, H * 0.86);
    ctx.fillText(msg, W / 2, H * 0.86);
  }
}
