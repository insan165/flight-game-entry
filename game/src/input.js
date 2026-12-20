// input.js — keyboard, mouse and touch steering for Sky Betta: Ring Run.
// Arrow keys / A,D bank the plane, ArrowUp/Down (or mouse height) pitch,
// W/S and Shift/Control work the throttle, Space is a short boost,
// P pauses, M mutes, Enter starts or restarts.

export class FlightInput {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.mouseX = 0;        // -1 (left edge) .. 1 (right edge)
    this.mouseY = 0;        // -1 (top) .. 1 (bottom)
    this.mouseActive = false;
    this.touchX = null;
    this.touchY = null;
    this.hooks = hooks;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) hooks.onKey(k);
      this.keys.add(k);
      hooks.onGesture();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      this.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseY = (e.clientY / window.innerHeight) * 2 - 1;
      this.mouseActive = true;
    });
    canvas.addEventListener('mousedown', () => { hooks.onGesture(); hooks.onTap(); });
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      this.touchX = t.clientX;
      this.touchY = t.clientY;
      hooks.onGesture();
      hooks.onTap();
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      this.mouseX = Math.max(-1, Math.min(1, (t.clientX - this.touchX) / 140));
      this.mouseY = Math.max(-1, Math.min(1, (t.clientY - this.touchY) / 140));
      this.mouseActive = true;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', () => { this.mouseActive = false; this.mouseX = 0; this.mouseY = 0; });
  }

  // Desired bank -1..1: keys win while held, otherwise the mouse position steers.
  bankInput() {
    let v = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) v -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) v += 1;
    if (v !== 0) return v;
    return this.mouseActive ? clamp(this.mouseX * 1.4, -1, 1) : 0;
  }

  // Desired pitch -1 (climb) .. 1 (dive). Note ArrowUp climbs, flight-stick style inverted off.
  pitchInput() {
    let v = 0;
    if (this.keys.has('arrowup')) v -= 1;
    if (this.keys.has('arrowdown')) v += 1;
    if (v !== 0) return v;
    return this.mouseActive ? clamp(this.mouseY * 1.3, -1, 1) : 0;
  }

  throttleInput() {
    let v = 0;
    if (this.keys.has('w') || this.keys.has('shift')) v += 1;
    if (this.keys.has('s') || this.keys.has('control')) v -= 1;
    return v;
  }

  boosting() {
    return this.keys.has(' ') || this.keys.has('b');
  }
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
