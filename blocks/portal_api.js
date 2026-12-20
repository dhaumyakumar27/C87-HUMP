// =====================================================================================
// # PORTAL API & C-87 EQUIPMENT CONSOLE KIT (web/blocks/portal_api.js)
//   Provides:
//     1. Retro Olive-Steel Door-Lock styled instrumentation (dials, bars, lamps, switches,
//        knobs, sliders, trim wheels, cranks, push-buttons, and dwell warning alarms).
//     2. C87ConsoleRunner: shared lifecycle for all 10 F01-F10 problems (READY -> ACTIVE
//        with persistent state across [ESC], live F05 breaker bus links CB01-CB05,
//        smooth [ENTER] START / [ENTER] VALIDATE, [TAB] blueprint trigger, and touch/mouse).
//     3. drawWorldEquipmentRig(): authentic hardware visuals drawn onto the Tiled C-87 map.
// =====================================================================================

import { drawPixelText, drawRetroBoldText, drawBoldText, drawRivetedFrame, strokeRect, drawLine, rgba } from '../src/font.js';
import { drawWholePalmHand, drawWholePalmGlassEmblem } from '../src/hands.js';

// Re-export drawing helpers directly as named exports so block_01..block_10 can import them
// individually (e.g. `import { drawLine, strokeRect, drawBoldText } from './portal_api.js'`).
// Without these named exports, ES module static linking throws a SyntaxError before main.js boots.
export { drawPixelText, drawRetroBoldText, drawBoldText, drawRivetedFrame, strokeRect, drawLine, rgba, drawWholePalmHand, drawWholePalmGlassEmblem };

export const PortalStatus = {
  ACTIVE: 'ACTIVE',
  SOLVED: 'SOLVED',
  CANCELLED: 'CANCELLED',
};

export const UI = {
  drawPixelText,
  drawRetroBoldText,
  drawBoldText,
  drawRivetedFrame,
  strokeRect,
  drawLine,
  rgba,
  drawWholePalmHand,
  drawWholePalmGlassEmblem,
};

// -------------------------------------------------------------------------------------
// ## C87Bus — SHARED 28.5V DC / 400HZ BREAKER STATE (CROSS-SYSTEM CASCADE)
//   WHAT : Live mirror of Block05's 8 circuit breakers (`CB01..CB08`) and main bus power.
//   USED : Read via `C87Bus.power(cbNum)` by F02 (CB02), F04 (CB04), F06 (CB01), F07 (CB03),
//          F09 (CB05), and F10 (CB02) so pulling breakers in F05 realistically kills power.
//   WHY  : Decouples cross-system electrical dependencies without circular ES imports.
// -------------------------------------------------------------------------------------
export const C87Bus = {
  cb: [true, true, true, true, true, true, true, true],
  busPowered: true,
  power(cbNum) {
    if (!this.busPowered) return false;
    return !!this.cb[cbNum - 1];
  },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const deg = (r) => (r * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;
export const HMath = { clamp, deg, rad };

// -------------------------------------------------------------------------------------
// ## drawDoorLockShell() — OUTER OLIVE-STEEL FRAME FOR ALL F01..F10 CONSOLES
//   WHAT : Dims the plane cutaway, paints the riveted 1208×676 door-lock console frame,
//          header banner, and bottom key-hint footer, returning the inner safe rect.
//   USES : `drawRivetedFrame()`, `drawRetroBoldText()`, `drawBoldText()`, `strokeRect()`.
//   WHY  : Guarantees uniform theme, spacing, and readability across all 10 problem blocks.
// -------------------------------------------------------------------------------------
export function drawDoorLockShell(ctx, title, subtitle, faultCode, domain, footerHint) {
  ctx.fillStyle = rgba(6, 10, 14, 175);
  ctx.fillRect(0, 0, 1280, 720);

  const rx = 36, ry = 22, rw = 1208, rh = 676;
  drawRivetedFrame(ctx, rx, ry, rw, rh, 252);

  // Header strip
  ctx.fillStyle = rgba(15, 21, 25, 255);
  ctx.fillRect(rx + 12, ry + 12, rw - 24, 54);
  strokeRect(ctx, rx + 12, ry + 12, rw - 24, 54, 1.5, rgba(96, 114, 96, 255));

  drawRetroBoldText(ctx, `${faultCode} // ${title}`, rx + 24, ry + 18, { r: 244, g: 236, b: 196, a: 255 }, 2, true);
  drawBoldText(ctx, `SYSTEM: ${domain}${subtitle ? '   |   ' + subtitle : ''}`, rx + 24, ry + 45, 13, 255, { r: 146, g: 214, b: 245 });

  // Footer strip
  ctx.fillStyle = rgba(11, 16, 20, 245);
  ctx.fillRect(rx + 12, ry + rh - 40, rw - 24, 28);
  strokeRect(ctx, rx + 12, ry + rh - 40, rw - 24, 28, 1, rgba(92, 116, 104, 255));
  drawBoldText(
    ctx,
    footerHint || '[W/S] SELECT   [A/D] ADJUST (SHIFT COARSE)   [Q/E] STATION   [SPACE/ENTER] ACTUATE / VERIFY   [ESC] BACK',
    rx + 24,
    ry + rh - 32,
    12,
    255,
    { r: 222, g: 236, b: 218 }
  );

  return { x: rx + 18, y: ry + 74, w: rw - 36, h: rh - 122 };
}

// Legacy fallback exported for compatibility
export function drawDefaultPortalBridge(ctx, g, input, fileHint, specSummary) {
  if (input.justPressed('Escape')) return PortalStatus.CANCELLED;
  if (input.justPressed('Enter')) return PortalStatus.SOLVED;
  const inner = drawDoorLockShell(ctx, g.title, '', g.faultCode, g.domain);
  drawBoldText(ctx, `${fileHint}: ${specSummary}`, inner.x + 20, inner.y + 40, 16, 255, { r: 234, g: 242, b: 228 });
  return PortalStatus.ACTIVE;
}

// -------------------------------------------------------------------------------------
// ## INSTRUMENT PRIMITIVES — drawPlate(), drawDial(), drawBar(), drawLamp()
//   WHAT : Reusable military instrumentation drawing functions (riveted olive sub-plates,
//          270° swept analog dials with colored safe/danger arcs, vertical bars with
//          threshold ticks, and illuminated round indicator lamps).
//   USES : `HMath.clamp()`, `HMath.rad()`, `drawLine()`, `strokeRect()`, `drawBoldText()`.
//   WHY  : Lets each `block_01..10.js` declare gauges declaratively with zero UI boilerplate.
// -------------------------------------------------------------------------------------
function drawPlate(ctx, x, y, w, h, title = '', bg = '#2d372a') {
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(x + 3, y + 4, w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y, 2, h);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, y + h - 2, w, 2);
  ctx.fillRect(x + w - 2, y, 2, h);
  for (const [rx, ry] of [[x + 6, y + 6], [x + w - 7, y + 6], [x + 6, y + h - 7], [x + w - 7, y + h - 7]]) {
    ctx.fillStyle = '#0c1012'; ctx.beginPath(); ctx.arc(rx + 1, ry + 1, 2.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#73828a'; ctx.beginPath(); ctx.arc(rx, ry, 2.5, 0, 7); ctx.fill();
  }
  if (title) {
    ctx.fillStyle = 'rgba(8,11,8,0.65)';
    ctx.fillRect(x + 12, y + 4, w - 24, 17);
    drawBoldText(ctx, title, x + 16, y + 7, 11, 255, { r: 238, g: 226, b: 170 });
  }
}

export function drawDial(ctx, cx, cy, r, val, min, max, label, valueText, arcs = []) {
  const a0 = rad(135), sweep = rad(270);
  const ang = (v) => a0 + sweep * clamp((v - min) / (max - min || 1), 0, 1);
  ctx.fillStyle = '#0a0e10'; ctx.beginPath(); ctx.arc(cx + 2, cy + 2, r + 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#525b50'; ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#0f1518'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();

  for (const a of arcs) {
    ctx.strokeStyle = a.color;
    ctx.lineWidth = Math.max(3, r * 0.11);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, ang(a.from), ang(a.to));
    ctx.stroke();
  }

  for (let i = 0; i <= 8; i++) {
    const a = a0 + (sweep * i) / 8;
    ctx.strokeStyle = '#9aa8a0'; ctx.lineWidth = i % 2 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.stroke();
  }

  const na = ang(Number.isFinite(val) ? val : min);
  ctx.strokeStyle = '#ff6848'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (r - 10), cy + Math.sin(na) * (r - 10)); ctx.stroke();
  ctx.fillStyle = '#d4cbb0'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill();

  ctx.font = 'bold 11px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b4c6bc';
  ctx.fillText(label, cx, cy - r - 8);
  ctx.fillStyle = '#fad656';
  ctx.fillText(valueText, cx, cy + r - 6);
  ctx.textAlign = 'left';
}

export function drawBar(ctx, x, y, w, h, frac, label, valueText, color = '#5ec8f0', marks = []) {
  ctx.fillStyle = '#0c1114'; ctx.fillRect(x, y, w, h);
  strokeRect(ctx, x, y, w, h, 1.5, '#4c594c');
  const f = clamp(frac, 0, 1);
  const fh = Math.max(0, (h - 4) * f);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + h - 2 - fh, w - 4, fh);
  for (const m of marks) {
    const my = y + h - 2 - (h - 4) * clamp(m.at, 0, 1);
    drawLine(ctx, x - 3, my, x + w + 3, my, 2, m.color || '#ff5c4e');
  }
  ctx.font = 'bold 11px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c8d6c8';
  ctx.fillText(label, x + w / 2, y - 6);
  ctx.fillStyle = '#f6e8a6';
  ctx.fillText(valueText, x + w / 2, y + h + 13);
  ctx.textAlign = 'left';
}

export function drawLamp(ctx, x, y, on, label, col = '#4ade80') {
  ctx.fillStyle = '#181e1c'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
  ctx.fillStyle = on ? col : '#26302a';
  ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
  if (on) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.stroke();
  }
  drawBoldText(ctx, label, x + 13, y - 6, 11, 255, on ? { r: 224, g: 248, b: 230 } : { r: 120, g: 138, b: 128 });
}

// -------------------------------------------------------------------------------------
// ## C87ConsoleRunner — SHARED SIMULATION, INPUT & RENDER ENGINE FOR F01..F10
//   WHAT : Executes any level definition `{ code, stations, init, controls, gauges,
//          drawSchematic, step, won }` through a deterministic 3-state machine:
//          `READY` (briefing card) → `ACTIVE` (live physics + dwell alarms) → `SOLVED`.
//   USES : `C87Bus`, `drawDoorLockShell()`, `drawPlate()`, `drawDial()`, `drawBar()`, `drawLamp()`.
//   WHY  : Keeps every `block_XX.js` focused purely on real C-87 physics and schematic
//          drawing while centralizing multi-station tab switching (`[Q/E]`), keyboard
//          auto-repeat, mouse/touch hits, wheel control, dwell timers, and win-hold logic.
//   HOW  : `stepBackground(dt)` advances physics every frame even when the modal is closed
//          (enabling simultaneous emergencies). `updateAndDraw()` handles input and draws
//          the console; `[ESC]` returns `CANCELLED` WITHOUT calling `reset()`.
// -------------------------------------------------------------------------------------
export class C87ConsoleRunner {
  constructor(def) {
    this.def = def;
    this.stations = def.stations || [def.controls[0]?.portal || 'PANEL'];
    this.repeatTimer = 0;
    this.repeatAcc = 0;
    this.dwells = {};
    this.budgets = {};
    this.reset(true);
  }

  reset(full = true) {
    this.s = this.def.init();
    this.dwells = {};
    this.budgets = {};
    this.warnings = [];
    this.flash = '';
    this.flashT = 0;
    this.winHold = 0;
    this.failMsg = '';
    this.failT = 0;
    this.elapsed = 0;
    this.uiT = 0;
    this.stationIdx = 0;
    this.focus = 0;
    this.controlRects = [];
    this.tabRects = [];
    this.startRect = null;
    if (full) this.phase = 'READY'; // READY -> ACTIVE -> SOLVED
  }

  get activeStation() {
    return this.stations[clamp(this.stationIdx, 0, this.stations.length - 1)] || 'PANEL';
  }

  visibleControls() {
    const st = this.activeStation;
    const all = this.def.controls || [];
    const sub = all.filter((c) => c.portal === st);
    return sub.length ? sub : all;
  }

  ctrlValue(c) {
    return c.get ? c.get(this.s) : this.s[c.id];
  }

  ctrlEnabled(c) {
    if (this.phase !== 'ACTIVE') return false;
    return c.enabled ? !!c.enabled(this.s, C87Bus) : true;
  }

  setCtrlValue(c, nv) {
    if (c.set) c.set(this.s, nv);
    else this.s[c.id] = nv;
  }

  adjustCtrl(c, dir, big = false) {
    if (!this.ctrlEnabled(c)) return false;
    const v = this.ctrlValue(c);
    let nv = v;
    if (c.type === 'toggle') nv = dir > 0 ? true : (dir < 0 ? false : !v);
    else if (c.type === 'select') {
      const idx = c.options.indexOf(v);
      nv = c.options[(idx + dir + c.options.length) % c.options.length];
    } else if (c.type === 'button' || c.type === 'crank') {
      return false;
    } else {
      const st = big ? (c.big || c.step * 10) : c.step;
      nv = clamp(+(Math.round((v + dir * st) / c.step) * c.step).toFixed(6), c.min, c.max);
    }
    if (nv === v) return false;
    this.setCtrlValue(c, nv);
    return true;
  }

  activateCtrl(c, api) {
    if (!this.ctrlEnabled(c)) return false;
    if (c.type === 'toggle') { this.setCtrlValue(c, !this.ctrlValue(c)); return true; }
    if (c.type === 'select') {
      const opts = c.options;
      this.setCtrlValue(c, opts[(opts.indexOf(this.ctrlValue(c)) + 1) % opts.length]);
      return true;
    }
    if (c.type === 'button' && c.press) {
      c.press(this.s, api);
      return true;
    }
    return false;
  }

  makeApi() {
    const self = this;
    let lostReason = null;
    let explicitWin = false;
    const api = {
      power: (cb) => C87Bus.power(cb),
      flash: (msg) => { self.flash = msg; self.flashT = 3.2; },
      lose: (why) => { if (!lostReason) lostReason = why; },
      win: () => { if (!lostReason) explicitWin = true; },
      warn: (label, frac, left) => {
        const f = clamp(frac, 0, 1);
        if (f > 0) self.warnings.push({ label, frac: f, left });
      },
      dwell: (key, cond, need, label, dt = 1 / 60) => {
        const t = cond ? (self.dwells[key] || 0) + dt : 0;
        self.dwells[key] = t;
        if (t > 0) self.warnings.push({ label: label || key, frac: clamp(t / need, 0, 1), left: Math.max(0, need - t) });
        return t >= need;
      },
      budget: (key, start, drain, label, dt = 1 / 60) => {
        if (self.budgets[key] === undefined) self.budgets[key] = start;
        self.budgets[key] = Math.max(0, self.budgets[key] - drain * dt);
        const f = 1 - self.budgets[key] / start;
        if (drain > 0) self.warnings.push({ label: label || key, frac: f, left: self.budgets[key] });
        return self.budgets[key] <= 0;
      },
      _consumeResult: () => ({ lostReason, explicitWin }),
    };
    return api;
  }

  stepBackground(dt) {
    this.uiT += dt;
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
    if (this.failT > 0) this.failT = Math.max(0, this.failT - dt);
    if (this.phase !== 'ACTIVE') return;

    this.elapsed += dt;
    this.warnings = [];
    const api = this.makeApi();
    this.def.step(this.s, dt, api, C87Bus);
    const res = api._consumeResult();

    if (res.lostReason) {
      const why = res.lostReason;
      this.reset(false);
      this.phase = 'READY';
      this.failMsg = why;
      this.failT = 7.0;
      return;
    }
    if (res.explicitWin) {
      this.phase = 'SOLVED';
      return;
    }
    if (this.def.won && this.def.won(this.s, C87Bus)) {
      this.winHold += dt;
      if (this.winHold >= 2.2) this.phase = 'SOLVED';
    } else {
      this.winHold = Math.max(0, this.winHold - dt * 2);
    }
  }

  updateAndDraw(ctx, g, input) {
    const dt = Math.min(0.05, g.dt || 1 / 60);
    if (input.justPressed('Escape')) return PortalStatus.CANCELLED;

    // -- // Station switching [Q / E] or clicking station tabs
    if (input.justPressed('KeyQ')) {
      this.stationIdx = (this.stationIdx - 1 + this.stations.length) % this.stations.length;
      this.focus = 0;
    }
    if (input.justPressed('KeyE')) {
      this.stationIdx = (this.stationIdx + 1) % this.stations.length;
      this.focus = 0;
    }
    if (input.mouseClicked && this.tabRects.length) {
      const ti = this.tabRects.findIndex((r) => input.mouse.x >= r.x && input.mouse.x <= r.x + r.w && input.mouse.y >= r.y && input.mouse.y <= r.y + r.h);
      if (ti >= 0) { this.stationIdx = ti; this.focus = 0; }
    }

    // -- // READY state: [ENTER] / [SPACE] / click button starts emergency
    if (this.phase === 'READY') {
      const clickedStart = input.mouseClicked && this.startRect &&
        input.mouse.x >= this.startRect.x && input.mouse.x <= this.startRect.x + this.startRect.w &&
        input.mouse.y >= this.startRect.y && input.mouse.y <= this.startRect.y + this.startRect.h;
      if (input.justPressed('Enter') || input.justPressed('Space') || clickedStart) {
        this.reset(false);
        this.phase = 'ACTIVE';
      }
    } else if (this.phase === 'ACTIVE') {
      const cs = this.visibleControls();
      this.focus = clamp(this.focus, 0, Math.max(0, cs.length - 1));
      if (input.justPressed('ArrowDown') || input.justPressed('KeyS')) {
        if (cs.length) this.focus = (this.focus + 1) % cs.length;
      }
      if (input.justPressed('ArrowUp') || input.justPressed('KeyW')) {
        if (cs.length) this.focus = (this.focus - 1 + cs.length) % cs.length;
      }

      // Click/tap control tile
      if (input.mouseClicked && this.controlRects.length) {
        const ci = this.controlRects.findIndex((r) => input.mouse.x >= r.x && input.mouse.x <= r.x + r.w && input.mouse.y >= r.y && input.mouse.y <= r.y + r.h);
        if (ci >= 0 && cs[ci]) {
          this.focus = ci;
          const c = cs[ci], r = this.controlRects[ci];
          const big = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
          if (c.type === 'toggle' || c.type === 'select' || c.type === 'button') {
            this.activateCtrl(c, this.makeApi());
          } else if (c.type !== 'crank') {
            this.adjustCtrl(c, input.mouse.x < r.x + r.w * 0.5 ? -1 : 1, big);
          }
        }
      }

      const c = cs[this.focus];
      const big = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
      const dir = (input.isDown('ArrowRight') || input.isDown('KeyD') ? 1 : 0) -
                  (input.isDown('ArrowLeft') || input.isDown('KeyA') ? 1 : 0);

      if (c) {
        if (c.type === 'crank') {
          if ((dir > 0 || input.isDown('Space') || input.isDown('Enter') || input.mouseDown) && this.ctrlEnabled(c) && c.hold) {
            c.hold(this.s, dt, this.makeApi());
          }
        } else {
          if (input.justPressed('ArrowRight') || input.justPressed('KeyD')) {
            this.adjustCtrl(c, 1, big);
            this.repeatTimer = 0; this.repeatAcc = 0;
          } else if (input.justPressed('ArrowLeft') || input.justPressed('KeyA')) {
            this.adjustCtrl(c, -1, big);
            this.repeatTimer = 0; this.repeatAcc = 0;
          } else if (dir !== 0) {
            this.repeatTimer += dt;
            if (this.repeatTimer >= 0.30) {
              this.repeatAcc += dt * 14;
              while (this.repeatAcc >= 1) { this.repeatAcc -= 1; this.adjustCtrl(c, dir, big); }
            }
          } else {
            this.repeatTimer = 0;
          }

          if (input.wheel) this.adjustCtrl(c, Math.sign(input.wheel), big);

          // [SPACE] actuates focused toggle / select / button
          if (input.justPressed('Space')) {
            this.activateCtrl(c, this.makeApi());
          } else if (c.repeat && input.isDown('Space')) {
            this.repeatAcc += dt * c.repeat;
            while (this.repeatAcc >= 1) { this.repeatAcc -= 1; this.activateCtrl(c, this.makeApi()); }
          }

          // [ENTER]: Hard check if problem condition is already met, else actuate button/toggle!
          if (input.justPressed('Enter')) {
            if (this.def.won && this.def.won(this.s, C87Bus)) {
              this.phase = 'SOLVED';
              return PortalStatus.SOLVED;
            }
            if (!this.activateCtrl(c, this.makeApi())) {
              this.flash = 'HOLD SAFE OPERATING PARAMETERS TO VALIDATE SYSTEM';
              this.flashT = 2.4;
            }
          }
        }
      }

      if (this.phase === 'SOLVED') return PortalStatus.SOLVED;
    }

    if (this.phase === 'SOLVED') return PortalStatus.SOLVED;

    this.draw(ctx, g);
    return PortalStatus.ACTIVE;
  }

  draw(ctx, g) {
    const inner = drawDoorLockShell(ctx, g.title, `STATIONS: ${this.stations.join(' / ')}`, g.faultCode, g.domain);

    // -- // Station Portal Selector Tabs
    this.tabRects = [];
    let tx = inner.x;
    this.stations.forEach((st, i) => {
      const r = { x: tx, y: inner.y, w: 158, h: 30 };
      this.tabRects.push(r);
      const sel = i === this.stationIdx;
      ctx.fillStyle = sel ? '#4d5b34' : '#222a2e';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      strokeRect(ctx, r.x, r.y, r.w, r.h, sel ? 2.5 : 1, sel ? '#fad656' : '#586860');
      drawBoldText(ctx, `[${i === 0 ? 'Q/E' : i + 1}] ${st}`, r.x + 10, r.y + 8, 12, 255, sel ? { r: 255, g: 240, b: 170 } : { r: 176, g: 196, b: 204 });
      tx += 166;
    });

    const statusCol = this.phase === 'ACTIVE' ? { r: 250, g: 214, b: 86 } : { r: 120, g: 230, b: 160 };
    drawBoldText(ctx, `MODE: ${this.phase}  ${this.phase === 'ACTIVE' ? (this.winHold > 0 ? `(LOCKING ${this.winHold.toFixed(1)}/2.2S)` : '') : ''}`,
      inner.x + inner.w - 310, inner.y + 8, 13, 255, statusCol);

    // -- // Top Row: C-87 Structural Schematic (left 340px) + Gauges (right)
    const schRect = { x: inner.x, y: inner.y + 38, w: 344, h: 208 };
    drawPlate(ctx, schRect.x, schRect.y, schRect.w, schRect.h, `C-87 STRUCTURE // ${this.def.code}`, '#18242c');
    if (this.def.drawSchematic) {
      this.def.drawSchematic(ctx, this.s, schRect.x + 8, schRect.y + 24, schRect.w - 16, schRect.h - 32, this.uiT, C87Bus);
    }

    const gX0 = schRect.x + schRect.w + 10;
    const gWAvail = inner.w - schRect.w - 10;
    const gList = this.def.gauges || [];
    const gSlotW = Math.floor((gWAvail - (gList.length - 1) * 8) / Math.max(1, gList.length));
    gList.forEach((gg, i) => {
      const gx = gX0 + i * (gSlotW + 8), gy = schRect.y, gw = gSlotW, gh = 208;
      drawPlate(ctx, gx, gy, gw, gh, gg.label || '', '#273124');
      if (gg.kind === 'dial') {
        drawDial(ctx, gx + gw / 2, gy + 106, Math.min(54, gw * 0.38), gg.get(this.s), gg.min, gg.max, '', gg.text(this.s), gg.arcs || []);
      } else if (gg.kind === 'bar') {
        drawBar(ctx, gx + gw / 2 - 20, gy + 44, 40, 128, gg.get(this.s), '', gg.text(this.s), gg.color || '#5ec8f0', gg.marks || []);
      } else if (gg.kind === 'readouts') {
        gg.items.forEach((it, k) => {
          const ry = gy + 28 + k * 42;
          ctx.fillStyle = '#0e1418'; ctx.fillRect(gx + 8, ry, gw - 16, 36);
          strokeRect(ctx, gx + 8, ry, gw - 16, 36, 1, '#445244');
          drawBoldText(ctx, it.label, gx + 14, ry + 4, 10, 255, { r: 152, g: 184, b: 174 });
          const col = it.color ? it.color(this.s, C87Bus) : '#fad656';
          ctx.font = 'bold 13px "Courier New", Consolas, monospace';
          ctx.fillStyle = col;
          ctx.fillText(it.text(this.s, C87Bus), gx + 14, ry + 29);
        });
      } else if (gg.kind === 'lamps') {
        gg.items.forEach((it, k) => {
          drawLamp(ctx, gx + 20, gy + 44 + k * 46, !!it.on(this.s, C87Bus), it.label, it.color || '#4ade80');
        });
      } else if (gg.kind === 'custom') {
        gg.draw(ctx, this.s, gx + 6, gy + 24, gw - 12, gh - 30, C87Bus);
      }
    });

    // -- // Bottom-Right Alarms & Brief Panel (310px wide)
    const almRect = { x: inner.x + inner.w - 310, y: schRect.y + 216, w: 310, h: inner.h - 254 };
    drawPlate(ctx, almRect.x, almRect.y, almRect.w, almRect.h, 'DWELL ALARMS / TARGET', '#232824');
    const ws = this.warnings.slice().sort((a, b) => b.frac - a.frac).slice(0, 5);
    if (!ws.length) {
      drawBoldText(ctx, this.phase === 'READY' ? 'STANDBY — REVIEW BRIEFING' : 'SYSTEM PARAMETERS NOMINAL', almRect.x + 14, almRect.y + 38, 12, 255, { r: 136, g: 224, b: 162 });
    }
    ws.forEach((w, i) => {
      const yy = almRect.y + 30 + i * 36;
      drawBoldText(ctx, w.label + (w.left !== undefined ? `  ${Math.ceil(w.left)}s` : ''), almRect.x + 12, yy, 11, 255, { r: 246, g: 212, b: 186 });
      ctx.fillStyle = '#140f10'; ctx.fillRect(almRect.x + 12, yy + 15, almRect.w - 24, 9);
      ctx.fillStyle = w.frac > 0.72 ? '#ff5442' : '#eba838';
      ctx.fillRect(almRect.x + 13, yy + 16, (almRect.w - 26) * w.frac, 7);
    });

    // -- // Bottom-Left Interactive Controls Grid
    const ctrlArea = { x: inner.x, y: schRect.y + 216, w: inner.w - 320, h: inner.h - 254 };
    const cs = this.visibleControls();
    this.controlRects = [];
    const cols = Math.min(5, Math.max(1, cs.length));
    const cw = Math.min(168, Math.floor((ctrlArea.w - (cols - 1) * 8) / cols));
    const ch = cs.length > 5 ? Math.floor((ctrlArea.h - 8) / 2) : ctrlArea.h;

    cs.forEach((c, i) => {
      const row = Math.floor(i / 5), col = i % 5;
      const r = { x: ctrlArea.x + col * (cw + 8), y: ctrlArea.y + row * (ch + 8), w: cw, h: ch };
      this.controlRects.push(r);
      const isFoc = i === this.focus && this.phase === 'ACTIVE';
      const en = this.ctrlEnabled(c);
      drawPlate(ctx, r.x, r.y, r.w, r.h, '', isFoc ? '#3c4932' : '#293228');
      if (isFoc) strokeRect(ctx, r.x, r.y, r.w, r.h, 2.5, '#fad656');
      drawBoldText(ctx, c.label, r.x + 8, r.y + 10, 11, 255, en ? { r: 236, g: 242, b: 226 } : { r: 140, g: 150, b: 140 });

      const v = this.ctrlValue(c);
      const cy = r.y + r.h * 0.56;
      if (c.type === 'toggle') {
        const on = !!v;
        ctx.fillStyle = on ? '#2a6f42' : '#3d2828';
        ctx.fillRect(r.x + 14, cy - 16, r.w - 28, 32);
        strokeRect(ctx, r.x + 14, cy - 16, r.w - 28, 32, 1.5, on ? '#60e28e' : '#aa5852');
        ctx.font = 'bold 13px "Courier New", Consolas, monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
        ctx.fillText(on ? (c.on || 'ON') : (c.off || 'OFF'), r.x + r.w / 2, cy + 5);
        ctx.textAlign = 'left';
      } else if (c.type === 'select') {
        const idx = Math.max(0, c.options.indexOf(v));
        const lbl = (c.short && c.short[idx]) || String(v);
        ctx.fillStyle = '#152028'; ctx.fillRect(r.x + 10, cy - 16, r.w - 20, 32);
        strokeRect(ctx, r.x + 10, cy - 16, r.w - 20, 32, 1.5, '#5ec8f0');
        ctx.font = 'bold 12px "Courier New", Consolas, monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#9cd8f5';
        ctx.fillText(lbl, r.x + r.w / 2, cy + 5);
        ctx.textAlign = 'left';
      } else if (c.type === 'button' || c.type === 'crank') {
        const act = c.type === 'button' && c.get && c.get(this.s);
        ctx.fillStyle = act ? '#2a6f42' : (c.color || '#7c5824');
        ctx.fillRect(r.x + 12, cy - 18, r.w - 24, 36);
        strokeRect(ctx, r.x + 12, cy - 18, r.w - 24, 36, 1.5, '#fad656');
        ctx.font = 'bold 12px "Courier New", Consolas, monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
        const txt = c.valueText ? c.valueText(v, this.s) : (c.format ? c.format(v) : (act ? (c.onText || 'ON') : (c.idleText || 'HOLD / PRESS')));
        ctx.fillText(txt, r.x + r.w / 2, cy + 5);
        ctx.textAlign = 'left';
      } else {
        // Numeric slider / knob / wheel readout + mini gauge bar
        const f = clamp((v - c.min) / (c.max - c.min || 1), 0, 1);
        ctx.fillStyle = '#10161a'; ctx.fillRect(r.x + 10, cy - 6, r.w - 20, 14);
        ctx.fillStyle = '#fad656'; ctx.fillRect(r.x + 12, cy - 4, (r.w - 24) * f, 10);
        const txt = (c.signed && v > 0 ? '+' : '') + Number(v).toFixed(c.decimals !== undefined ? c.decimals : 1) + (c.unit ? ' ' + c.unit : '');
        ctx.font = 'bold 14px "Courier New", Consolas, monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#f8ec9c';
        ctx.fillText(txt, r.x + r.w / 2, cy + 28);
        ctx.textAlign = 'left';
      }
      if (!en && c.why && this.phase === 'ACTIVE') {
        drawBoldText(ctx, `LOCK: ${c.why}`, r.x + 8, r.y + r.h - 20, 10, 255, { r: 255, g: 132, b: 108 });
      }
    });

    // -- // READY Briefing Card Overlay (covers controls cleanly until started)
    if (this.phase === 'READY') {
      ctx.fillStyle = 'rgba(8, 12, 16, 0.90)';
      ctx.fillRect(ctrlArea.x, ctrlArea.y, ctrlArea.w, ctrlArea.h);
      strokeRect(ctx, ctrlArea.x, ctrlArea.y, ctrlArea.w, ctrlArea.h, 2, '#f4c64e');
      drawBoldText(ctx, `${this.def.code} BRIEFING // ${this.def.short}`, ctrlArea.x + 16, ctrlArea.y + 12, 13, 255, { r: 250, g: 214, b: 86 });
      let by = ctrlArea.y + 38;
      for (const line of this.def.brief) {
        drawBoldText(ctx, line, ctrlArea.x + 16, by, 12, 255, { r: 224, g: 236, b: 224 });
        by += 22;
      }
      const sr = { x: ctrlArea.x + Math.floor(ctrlArea.w / 2) - 140, y: ctrlArea.y + ctrlArea.h - 54, w: 280, h: 42 };
      this.startRect = sr;
      ctx.fillStyle = '#9c2d24'; ctx.fillRect(sr.x, sr.y, sr.w, sr.h);
      strokeRect(ctx, sr.x, sr.y, sr.w, sr.h, 2, '#fad656');
      ctx.font = 'bold 16px "Courier New", Consolas, monospace';
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText('[ENTER] ENGAGE & DIAGNOSE', sr.x + sr.w / 2, sr.y + 27);
      ctx.textAlign = 'left';
    }

    if (this.flashT > 0 && this.flash) {
      ctx.fillStyle = rgba(12, 30, 52, 235); ctx.fillRect(260, 74, 760, 30);
      strokeRect(ctx, 260, 74, 760, 30, 1.5, '#6ee2ff');
      drawBoldText(ctx, this.flash, 280, 82, 13, 255, { r: 216, g: 246, b: 255 });
    }
    if (this.failT > 0 && this.failMsg) {
      ctx.fillStyle = rgba(96, 18, 18, 240); ctx.fillRect(200, 64, 880, 38);
      strokeRect(ctx, 200, 64, 880, 38, 2, '#ff5c4e');
      drawBoldText(ctx, `FAILED: ${this.failMsg} — LEVEL RESET`, 220, 76, 14, 255, { r: 255, g: 222, b: 208 });
    }
  }
}

// -------------------------------------------------------------------------------------
// ## drawWorldEquipmentRig() — ON-MAP C-87 HARDWARE SILHOUETTES (F01..F10)
//   WHAT : Draws distinct pixel-style physical machinery directly onto the Tiled cutaway
//          at each station's `(gfx_x, gfx_y, gfx_w, gfx_h)` rectangle (instead of plain
//          identical boxes): manifold valves, B-22 turbo scroll, twin 10" accumulators,
//          yellow O2 bottles, Homelite APU breakers, bilge louvers, boot separator, 23E50
//          feather dome, green J-Scope CRT, and tail servo clutch drum.
//   USES : `eq.prop()` from TmxMap, `C87Bus.cb` live breaker LEDs, `drawLine()`, `strokeRect()`.
//   WHY  : Gives each station unmistakable visual identity inside the plane interior,
//          framed with a calm steady green border (brightening when captain stands near).
// -------------------------------------------------------------------------------------
export function drawWorldEquipmentRig(ctx, eq, solved, isNear, uiTime) {
  const gx = parseFloat(eq.prop('gfx_x', String(eq.rect.x)));
  const gy = parseFloat(eq.prop('gfx_y', String(eq.rect.y)));
  const gw = parseFloat(eq.prop('gfx_w', String(eq.rect.w)));
  const gh = parseFloat(eq.prop('gfx_h', String(eq.rect.h)));
  const pnum = parseInt(eq.prop('problem_num', '0'), 10);
  if (pnum < 1 || pnum > 10) return;

  ctx.save();
  // Dark bay backing niche
  ctx.fillStyle = 'rgba(14, 19, 23, 0.88)';
  ctx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);

  const cx = gx + gw * 0.5, cy = gy + gh * 0.5;
  if (pnum === 1) {
    // F01: Overhead cross-feed 4-valve fuel manifold & trim drum
    drawLine(ctx, gx + 10, gy + 24, gx + gw - 10, gy + 24, 4, '#c9a25a');
    for (let i = 0; i < 3; i++) {
      const vx = gx + 28 + i * 36;
      ctx.fillStyle = '#a4362a'; ctx.beginPath(); ctx.arc(vx, gy + 24, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#38462c'; ctx.fillRect(vx - 8, gy + 44, 16, 26);
    }
  } else if (pnum === 2) {
    // F02: GE Type B-22 Turbosupercharger scroll + exhaust manifold + intercooler fins
    ctx.fillStyle = '#3f483e'; ctx.beginPath(); ctx.arc(cx - 18, cy, 30, 0, 7); ctx.fill();
    ctx.fillStyle = solved ? '#4ade80' : '#ff7a38'; ctx.beginPath(); ctx.arc(cx - 18, cy, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#56646c'; ctx.fillRect(cx + 18, cy - 34, 34, 68);
    for (let fy = cy - 28; fy <= cy + 28; fy += 10) drawLine(ctx, cx + 22, fy, cx + 48, fy, 2, '#9eb2c0');
  } else if (pnum === 3) {
    // F03: Twin 10" 1050 PSI Hydraulic Accumulator Spheres & 120:1 Manual Gear Crank
    ctx.fillStyle = '#4e5d3a'; ctx.fillRect(gx + 14, gy + 10, gw - 28, gh - 20);
    for (const ay of [gy + 42, gy + 88]) {
      ctx.fillStyle = '#284d72'; ctx.beginPath(); ctx.arc(cx, ay, 18, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8ccdf2'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.strokeStyle = '#fad656'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, gy + gh - 28, 13, 0, 7); ctx.stroke();
  } else if (pnum === 4) {
    // F04: Stewart-Warner 906-A Heater + 4x Yellow G-1 Oxygen Cylinders
    ctx.fillStyle = '#3b4238'; ctx.fillRect(gx + 10, gy + 24, 48, gh - 34);
    ctx.fillStyle = solved ? '#5ec8f0' : '#f26238'; ctx.beginPath(); ctx.arc(gx + 34, cy + 8, 9, 0, 7); ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#d4b23c'; ctx.fillRect(gx + 68 + i * 12, gy + 16, 9, gh - 26);
      ctx.fillStyle = '#30383a'; ctx.fillRect(gx + 68 + i * 12, gy + 12, 9, 6);
    }
  } else if (pnum === 5) {
    // F05: Homelite HRU-28 APU + Carbon-Pile + CB01-08 Breaker Panel
    ctx.fillStyle = '#3c4a32'; ctx.fillRect(gx + 10, gy + 16, 46, gh - 24);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = C87Bus.cb[i] ? '#4ade80' : '#f87171';
      ctx.fillRect(gx + 14 + (i % 4) * 9, gy + 24 + Math.floor(i / 4) * 14, 6, 8);
    }
    ctx.fillStyle = '#50564a'; ctx.fillRect(gx + 66, gy + 26, 48, gh - 36);
    ctx.strokeStyle = '#c9a25a'; ctx.lineWidth = 2; ctx.strokeRect(gx + 70, gy + 32, 20, 20);
  } else if (pnum === 6) {
    // F06: Sub-Floor Mareng Fuel Sump, LEL Sniffer & Belly Purge Louver
    ctx.fillStyle = '#2d3a2c'; ctx.fillRect(gx + 12, gy + 16, gw - 24, gh - 26);
    ctx.fillStyle = solved ? '#386e46' : '#c95c2a'; ctx.fillRect(gx + 20, gy + 24, 34, 42);
    for (let ly = gy + 28; ly < gy + gh - 20; ly += 8) drawLine(ctx, gx + 62, ly, gx + gw - 18, ly, 3, '#728088');
  } else if (pnum === 7) {
    // F07: Dorsal Oil Separator + 10-Port Boot Distributor & Pitot Box
    ctx.fillStyle = '#2e382e'; ctx.fillRect(gx + 12, gy + 14, gw - 24, gh - 24);
    ctx.fillStyle = '#5ec8f0'; ctx.beginPath(); ctx.arc(gx + 38, cy, 15, 0, 7); ctx.fill();
    for (let i = 0; i < 5; i++) drawLine(ctx, gx + 60, gy + 20 + i * 11, gx + gw - 16, gy + 20 + i * 11, 2, '#b8a056');
  } else if (pnum === 8) {
    // F08: 23E50 Red Feathering Overhead + Prop Pitch Hub
    ctx.fillStyle = '#384038'; ctx.fillRect(gx + 10, gy + 12, gw - 20, gh - 22);
    ctx.fillStyle = solved ? '#32824c' : '#c8352a'; ctx.beginPath(); ctx.arc(gx + 34, cy, 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#b4c0c8'; ctx.fillRect(gx + 56, cy - 4, 46, 8);
    drawLine(ctx, gx + 78, gy + 18, gx + 78, gy + gh - 18, 4, '#cfd8dc');
  } else if (pnum === 9) {
    // F09: SCR-718 Green J-Scope CRT + AN/APN-4B LORAN Rack
    ctx.fillStyle = '#242e2a'; ctx.fillRect(gx + 10, gy + 12, gw - 20, gh - 22);
    ctx.fillStyle = '#072412'; ctx.beginPath(); ctx.arc(gx + 38, cy, 20, 0, 7); ctx.fill();
    ctx.strokeStyle = '#60e28e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#092218'; ctx.fillRect(gx + 66, gy + 22, 44, 24);
    drawLine(ctx, gx + 70, gy + 36, gx + 106, gy + 36, 1.5, '#60e28e');
  } else if (pnum === 10) {
    // F10: Type C-1 Tail Servo & G1002A Mechanical Cable Clutch Drum
    ctx.fillStyle = '#323a32'; ctx.fillRect(gx + 10, gy + 14, gw - 20, gh - 24);
    ctx.strokeStyle = '#b9a25a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx - 10, cy, 22, 0, 7); ctx.stroke();
    drawLine(ctx, cx + 12, cy - 10, gx + gw - 8, cy - 10, 2, '#9ea8ae');
    drawLine(ctx, cx + 12, cy + 10, gx + gw - 8, cy + 10, 2, '#9ea8ae');
  }

  // Optimal calm green-line frame (or highlight near captain) instead of strobe flashing
  const borderCol = solved
    ? 'rgba(84, 232, 138, 0.92)'
    : isNear
      ? 'rgba(130, 248, 174, 0.98)'
      : 'rgba(72, 186, 114, 0.78)';
  strokeRect(ctx, gx, gy, gw, gh, isNear ? 3 : 2, borderCol);

  // Clean stenciled F0X badge above each machine
  ctx.fillStyle = 'rgba(12, 18, 22, 0.9)';
  ctx.fillRect(gx, gy - 16, 44, 15);
  drawBoldText(ctx, `F${String(pnum).padStart(2, '0')}`, gx + 8, gy - 14, 11, 255, solved ? { r: 104, g: 240, b: 148 } : { r: 246, g: 224, b: 118 });
  ctx.restore();
}
