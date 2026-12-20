// aircraft.js — the player's plane seen from a chase camera: a teal-and-cream
// seaplane with a betta-fish pilot in sunglasses under a bubble canopy.
// Drawn entirely with canvas paths; bank, pitch bob, propeller blur and
// control-surface deflection all follow the flight state.

export function drawAircraft(ctx, state, W, H, time) {
  const plane = state.plane;
  const cx = W / 2 + plane.bank * W * 0.012;
  const bob = Math.sin(time * 2.1) * H * 0.006 + plane.pitch * H * 0.03;
  const cy = H * 0.74 + bob;
  const s = H * 0.30; // overall scale: wingspan is about 2.1 * s

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.55);
  ctx.scale(1, 1 - Math.abs(plane.pitch) * 0.06);

  drawPropellerBlur(ctx, s, plane.throttle, time);
  drawWing(ctx, s, -1, plane.bank);
  drawWing(ctx, s, 1, plane.bank);
  drawFuselage(ctx, s);
  drawTail(ctx, s, plane.bank, plane.pitch);
  drawCanopyAndPilot(ctx, s, time);
  drawFloats(ctx, s);
  drawNavLights(ctx, s, time);
  if (state.boosting && state.phase === 'flying') drawBoostFlames(ctx, s, time);

  ctx.restore();

  // Soft shadow far below on the valley floor, shrinking with altitude.
  const shadowScale = 1 - plane.alt * 0.55;
  ctx.fillStyle = `rgba(10,35,25,${0.30 - plane.alt * 0.16})`;
  ctx.beginPath();
  ctx.ellipse(W / 2 - plane.bank * W * 0.05, H * 0.955, s * 0.85 * shadowScale, s * 0.10 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPropellerBlur(ctx, s, throttle, time) {
  // Translucent disc ahead of the nose plus two blurred blade arcs.
  const r = s * 0.34;
  const grad = ctx.createRadialGradient(0, -s * 0.30, r * 0.1, 0, -s * 0.30, r);
  grad.addColorStop(0, 'rgba(240,248,255,0.05)');
  grad.addColorStop(0.8, `rgba(230,242,255,${0.10 + throttle * 0.12})`);
  grad.addColorStop(1, 'rgba(230,242,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.30, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(30,40,55,${0.25 + throttle * 0.3})`;
  ctx.lineWidth = s * 0.035;
  for (let i = 0; i < 2; i++) {
    const a = time * (14 + throttle * 30) + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.15, -s * 0.30 + Math.sin(a) * r * 0.14);
    ctx.lineTo(Math.cos(a) * r * 0.95, -s * 0.30 + Math.sin(a) * r * 0.88);
    ctx.stroke();
  }
  // Spinner cone.
  ctx.fillStyle = '#e84a5f';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.30, s * 0.055, s * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWing(ctx, s, side, bank) {
  // Tapered wing with cream top, teal tip, coral stripe and a deflected aileron.
  const rootX = side * s * 0.10;
  const tipX = side * s * 1.05;
  const rootY = -s * 0.02;
  const tipY = s * 0.10 - Math.abs(bank) * s * 0.02;
  const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
  grad.addColorStop(0, '#fdf3d8');
  grad.addColorStop(0.72, '#f7e3b0');
  grad.addColorStop(0.86, '#15917b');
  grad.addColorStop(1, '#0d6e5c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(rootX, rootY - s * 0.13);
  ctx.quadraticCurveTo(side * s * 0.62, rootY - s * 0.10, tipX, tipY - s * 0.055);
  ctx.quadraticCurveTo(side * s * 1.10, tipY, tipX, tipY + s * 0.055);
  ctx.quadraticCurveTo(side * s * 0.60, rootY + s * 0.13, rootX, rootY + s * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.35)';
  ctx.lineWidth = Math.max(1, s * 0.008);
  ctx.stroke();
  // Coral racing stripe.
  ctx.fillStyle = '#ff6b5e';
  ctx.beginPath();
  ctx.moveTo(side * s * 0.66, rootY - s * 0.085);
  ctx.lineTo(side * s * 0.80, rootY - s * 0.065);
  ctx.lineTo(side * s * 0.80, rootY + s * 0.105);
  ctx.lineTo(side * s * 0.66, rootY + s * 0.12);
  ctx.closePath();
  ctx.fill();
  // Aileron deflects opposite on each wing while banking.
  const deflect = bank * side * s * 0.045;
  ctx.fillStyle = 'rgba(13,110,92,0.85)';
  ctx.beginPath();
  ctx.moveTo(side * s * 0.82, rootY + s * 0.055);
  ctx.lineTo(tipX - side * s * 0.03, tipY + s * 0.045 + deflect);
  ctx.lineTo(tipX - side * s * 0.03, tipY + s * 0.095 + deflect);
  ctx.lineTo(side * s * 0.82, rootY + s * 0.115);
  ctx.closePath();
  ctx.fill();
  // Roundel: concentric rings in the game's own colours.
  const rx = side * s * 0.50, ry = rootY + s * 0.005;
  for (const [r, c] of [[0.085, '#15917b'], [0.058, '#fdf3d8'], [0.032, '#ff6b5e']]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(rx, ry, s * r, s * r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFuselage(ctx, s) {
  // Rounded body from nose (top) to tail (bottom of frame), cream over teal.
  const grad = ctx.createLinearGradient(-s * 0.17, 0, s * 0.17, 0);
  grad.addColorStop(0, '#0d6e5c');
  grad.addColorStop(0.28, '#fdf3d8');
  grad.addColorStop(0.55, '#fffaf0');
  grad.addColorStop(0.8, '#f2ddae');
  grad.addColorStop(1, '#0d6e5c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.42);
  ctx.quadraticCurveTo(s * 0.17, -s * 0.34, s * 0.155, -s * 0.05);
  ctx.quadraticCurveTo(s * 0.13, s * 0.28, s * 0.055, s * 0.52);
  ctx.lineTo(-s * 0.055, s * 0.52);
  ctx.quadraticCurveTo(-s * 0.13, s * 0.28, -s * 0.155, -s * 0.05);
  ctx.quadraticCurveTo(-s * 0.17, -s * 0.34, 0, -s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.30)';
  ctx.lineWidth = Math.max(1, s * 0.007);
  ctx.stroke();
  // Engine cowling band and exhaust stubs.
  ctx.fillStyle = '#15917b';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.335, s * 0.145, s * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a4149';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * s * 0.15, -s * 0.20, s * 0.028, s * 0.055, side * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Coral cheatline down the spine.
  ctx.fillStyle = '#ff6b5e';
  ctx.beginPath();
  ctx.moveTo(-s * 0.022, s * 0.10);
  ctx.lineTo(s * 0.022, s * 0.10);
  ctx.lineTo(s * 0.012, s * 0.50);
  ctx.lineTo(-s * 0.012, s * 0.50);
  ctx.closePath();
  ctx.fill();
}

function drawTail(ctx, s, bank, pitch) {
  // Horizontal stabiliser with elevators that move with pitch input.
  const elev = pitch * s * 0.035;
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, 0, side * s * 0.44, 0);
    grad.addColorStop(0, '#f7e3b0');
    grad.addColorStop(1, '#15917b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * s * 0.04, s * 0.44);
    ctx.lineTo(side * s * 0.44, s * 0.50 + elev * side * 0);
    ctx.lineTo(side * s * 0.44, s * 0.565 + elev);
    ctx.lineTo(side * s * 0.04, s * 0.545);
    ctx.closePath();
    ctx.fill();
  }
  // Vertical fin with a betta-tail flourish painted on it.
  ctx.fillStyle = '#0d6e5c';
  ctx.beginPath();
  ctx.moveTo(-s * 0.018, s * 0.30);
  ctx.quadraticCurveTo(0, s * 0.08, s * 0.018, s * 0.30);
  ctx.lineTo(s * 0.03, s * 0.54);
  ctx.lineTo(-s * 0.03, s * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8fab';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.34, s * 0.016, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rudder deflection while banking.
  ctx.fillStyle = 'rgba(255,107,94,0.9)';
  ctx.beginPath();
  ctx.moveTo(0, s * 0.40);
  ctx.lineTo(bank * s * 0.05, s * 0.54);
  ctx.lineTo(0, s * 0.54);
  ctx.closePath();
  ctx.fill();
}

function drawCanopyAndPilot(ctx, s, time) {
  // Bubble canopy; inside, the betta pilot: blue-violet body, flowing
  // pink-orange fins, black sunglasses, scarf fluttering in the slipstream.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.10, s * 0.105, s * 0.17, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#274b73';
  ctx.fillRect(-s * 0.12, -s * 0.30, s * 0.24, s * 0.42);
  const flutter = Math.sin(time * 9) * s * 0.012;
  // Flowing fins behind the body.
  for (const side of [-1, 1]) {
    const finGrad = ctx.createLinearGradient(0, 0, side * s * 0.11, s * 0.14);
    finGrad.addColorStop(0, '#ff8fab');
    finGrad.addColorStop(1, '#ff6b35');
    ctx.fillStyle = finGrad;
    ctx.beginPath();
    ctx.moveTo(side * s * 0.02, -s * 0.06);
    ctx.quadraticCurveTo(side * s * 0.12, s * 0.02 + flutter, side * s * 0.075, s * 0.13);
    ctx.quadraticCurveTo(side * s * 0.03, s * 0.06, side * s * 0.015, s * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  // Body with iridescent scale arcs.
  const bodyGrad = ctx.createRadialGradient(-s * 0.02, -s * 0.14, s * 0.01, 0, -s * 0.08, s * 0.11);
  bodyGrad.addColorStop(0, '#7b8cff');
  bodyGrad.addColorStop(0.6, '#4361ee');
  bodyGrad.addColorStop(1, '#3a0ca3');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.085, s * 0.062, s * 0.105, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,220,255,0.55)';
  ctx.lineWidth = Math.max(0.8, s * 0.005);
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col <= 1; col++) {
      ctx.beginPath();
      ctx.arc(col * s * 0.032, -s * 0.045 + row * s * 0.032, s * 0.018, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }
  // Sunglasses.
  ctx.fillStyle = '#10131a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * s * 0.032, -s * 0.145, s * 0.027, s * 0.021, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(-s * 0.062, -s * 0.152, s * 0.124, s * 0.009);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * s * 0.040, -s * 0.152, s * 0.008, s * 0.005, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grin and scarf.
  ctx.strokeStyle = '#ffd6e0';
  ctx.lineWidth = Math.max(1, s * 0.007);
  ctx.beginPath();
  ctx.arc(0, -s * 0.115, s * 0.020, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = '#ffc93c';
  ctx.beginPath();
  ctx.moveTo(-s * 0.045, -s * 0.035);
  ctx.quadraticCurveTo(0, -s * 0.015, s * 0.045, -s * 0.035);
  ctx.quadraticCurveTo(s * 0.09, s * 0.03 + flutter, s * 0.055, s * 0.075);
  ctx.quadraticCurveTo(s * 0.02, s * 0.03, -s * 0.03, s * 0.01);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Glass over the top: rim, highlight streak.
  ctx.strokeStyle = 'rgba(200,235,255,0.9)';
  ctx.lineWidth = Math.max(1.2, s * 0.009);
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.10, s * 0.105, s * 0.17, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = Math.max(1.5, s * 0.016);
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.10, s * 0.088, s * 0.15, 0, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
}

function drawFloats(ctx, s) {
  // Twin seaplane floats on struts, visible below the wings.
  ctx.strokeStyle = '#5d6b7a';
  ctx.lineWidth = Math.max(1.2, s * 0.012);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * s * 0.08, s * 0.10);
    ctx.lineTo(side * s * 0.30, s * 0.30);
    ctx.moveTo(side * s * 0.08, s * 0.26);
    ctx.lineTo(side * s * 0.30, s * 0.34);
    ctx.stroke();
    const grad = ctx.createLinearGradient(side * s * 0.24, 0, side * s * 0.36, 0);
    grad.addColorStop(0, '#15917b');
    grad.addColorStop(0.5, '#fdf3d8');
    grad.addColorStop(1, '#0d6e5c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(side * s * 0.30, s * 0.34, s * 0.052, s * 0.20, side * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6b5e';
    ctx.beginPath();
    ctx.ellipse(side * s * 0.30, s * 0.20, s * 0.045, s * 0.05, side * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNavLights(ctx, s, time) {
  const blink = (time % 1.2) < 0.12;
  const lights = [[-1.05, 0.10, '#ff4757'], [1.05, 0.10, '#2ed573']];
  for (const [lx, ly, color] of lights) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lx * s, ly * s, s * 0.020, 0, Math.PI * 2);
    ctx.fill();
    const glow = ctx.createRadialGradient(lx * s, ly * s, 1, lx * s, ly * s, s * 0.09);
    glow.addColorStop(0, color + 'aa');
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx * s, ly * s, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, s * 0.545, s * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoostFlames(ctx, s, time) {
  for (const side of [-1, 1]) {
    const flicker = 0.8 + Math.sin(time * 42 + side) * 0.25;
    const grad = ctx.createLinearGradient(0, s * 0.14, 0, s * 0.14 + s * 0.34 * flicker);
    grad.addColorStop(0, 'rgba(255,240,190,0.95)');
    grad.addColorStop(0.4, 'rgba(255,150,60,0.8)');
    grad.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * s * 0.13, s * 0.13);
    ctx.quadraticCurveTo(side * s * 0.17, s * 0.30 * flicker, side * s * 0.145, s * 0.48 * flicker);
    ctx.quadraticCurveTo(side * s * 0.115, s * 0.30 * flicker, side * s * 0.10, s * 0.13);
    ctx.closePath();
    ctx.fill();
  }
}
