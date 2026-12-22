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

import { drawPixelText, drawRetroBoldText, drawBoldText, drawRivetedFrame, strokeRect, drawLine, rgba } from '../core/font.js';
import { drawWholePalmHand, drawWholePalmGlassEmblem } from '../character/hands.js';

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
// ## DIRECT_SPOTS — 1-TO-1 INTERACTIVE HOTSPOT MAP ON EACH f01..f10_zoom.png SILHOUETTE
//   Each entry maps a block control `id` directly onto its real painted hardware part
//   using normalized coordinates (u, v) in [0..1] measured from scratch/zoom_coord_grids.png.
//   This makes the zoomed solving view THE EXACT SAME equipment seen on the cutaway map!
// -------------------------------------------------------------------------------------
export const DIRECT_SPOTS = {
  F01: {
    valveAft: { u: 0.18, v: 0.18, lbl: 'AFT', kind: 'valve' },
    valveP:   { u: 0.50, v: 0.18, lbl: 'PORT', kind: 'valve' },
    valveS:   { u: 0.83, v: 0.18, lbl: 'STBD', kind: 'valve' },
    trim:     { u: 0.51, v: 0.40, lbl: 'TRIM', kind: 'dial', min: -10, max: 10 },
    pump:     { u: 0.51, v: 0.73, lbl: 'PUMP', kind: 'lamp' },
  },
  F02: {
    mix:       { u: 0.22, v: 0.26, lbl: 'MIX', kind: 'chip' },
    bridgeIso: { u: 0.35, v: 0.44, lbl: 'ISO', kind: 'switch' },
    wgCmd:     { u: 0.31, v: 0.63, lbl: 'WG', kind: 'ring', min: 0, max: 60 },
    ic:        { u: 0.79, v: 0.52, lbl: 'IC%', kind: 'bar', min: 0, max: 100 },
  },
  F03: {
    iso:     { u: 0.50, v: 0.17, lbl: 'ISO', kind: 'switch' },
    wobble:  { u: 0.20, v: 0.36, lbl: 'WOBBLE', kind: 'chip' },
    flapSel: { u: 0.50, v: 0.36, lbl: 'FLAPS', kind: 'chip' },
    air:     { u: 0.80, v: 0.36, lbl: 'AIR', kind: 'ring', min: 0, max: 500 },
    iasCmd:  { u: 0.50, v: 0.56, lbl: 'IAS', kind: 'ring', min: 85, max: 160 },
    arm:     { u: 0.20, v: 0.68, lbl: 'ARM', kind: 'switch' },
    turns:   { u: 0.50, v: 0.84, lbl: 'CRANK', kind: 'crank', maxV: 30 },
    commit:  { u: 0.82, v: 0.84, lbl: 'COMMIT', kind: 'commit' },
  },
  F04: {
    vent:    { u: 0.14, v: 0.24, lbl: 'VENT', kind: 'ring', min: 0, max: 100 },
    cutoff:  { u: 0.29, v: 0.53, lbl: 'CUT', kind: 'burn' },
    manual:  { u: 0.44, v: 0.53, lbl: 'MAN', kind: 'crank', maxV: 1 },
    map:     { u: 0.14, v: 0.79, lbl: 'MAP', kind: 'bar', min: 10, max: 42 },
    bankIso: { u: 0.67, v: 0.17, lbl: 'BANK A', kind: 'switch' },
    a12:     { u: 0.86, v: 0.26, lbl: 'A-12', kind: 'chip' },
  },
  F05: {
    apuStart: { u: 0.21, v: 0.46, lbl: 'APU', kind: 'lamp' },
    busSw:    { u: 0.45, v: 0.48, lbl: 'BUS', kind: 'switch' },
    cb1:      { u: 0.618, v: 0.23, lbl: '1', kind: 'cb' },
    cb2:      { u: 0.680, v: 0.23, lbl: '2', kind: 'cb' },
    cb3:      { u: 0.742, v: 0.23, lbl: '3', kind: 'cb' },
    cb4:      { u: 0.805, v: 0.23, lbl: '4', kind: 'cb' },
    cb5:      { u: 0.618, v: 0.38, lbl: '5', kind: 'cb' },
    cb6:      { u: 0.680, v: 0.38, lbl: '6', kind: 'cb' },
    cb7:      { u: 0.742, v: 0.38, lbl: '7', kind: 'cb' },
    cb8:      { u: 0.805, v: 0.38, lbl: '8', kind: 'cb' },
    spring:   { u: 0.82, v: 0.70, lbl: 'PILE', kind: 'ring', min: 8, max: 25 },
  },
  F06: {
    tx:    { u: 0.25, v: 0.16, lbl: 'TX INH', kind: 'switch' },
    xfeed: { u: 0.05, v: 0.50, lbl: 'XFEED', kind: 'switch' },
    boost: { u: 0.26, v: 0.50, lbl: 'BOOST', kind: 'ring', min: 0, max: 18 },
    vent:  { u: 0.72, v: 0.50, lbl: 'VENT', kind: 'bar', min: 0, max: 100 },
  },
  F07: {
    alc:    { u: 0.23, v: 0.14, lbl: 'ALC', kind: 'ring', min: 0, max: 5 },
    drain:  { u: 0.16, v: 0.46, lbl: 'DRAIN', kind: 'switch' },
    boot:   { u: 0.47, v: 0.50, lbl: 'BOOT', kind: 'ring', min: 0, max: 15 },
    cycle:  { u: 0.47, v: 0.76, lbl: 'CYCLE', kind: 'ring', min: 10, max: 70 },
    pitot:  { u: 0.81, v: 0.23, lbl: 'PITOT', kind: 'chip' },
    heat:   { u: 0.81, v: 0.43, lbl: 'HEAT', kind: 'switch' },
    iasCmd: { u: 0.81, v: 0.65, lbl: 'IAS', kind: 'bar', min: 100, max: 180 },
    rpm:    { u: 0.81, v: 0.83, lbl: 'RPM', kind: 'ring', min: 1500, max: 2400 },
  },
  F08: {
    feather: { u: 0.16, v: 0.48, lbl: 'FEATHER', kind: 'burn' },
    mixCut:  { u: 0.34, v: 0.48, lbl: 'MIX', kind: 'switch' },
    relief:  { u: 0.49, v: 0.48, lbl: 'RELIEF', kind: 'dial', min: 400, max: 900 },
    rudder:  { u: 0.76, v: 0.30, lbl: 'RUDDER', kind: 'ring', min: -25, max: 25 },
    bank:    { u: 0.76, v: 0.57, lbl: 'BANK', kind: 'ring', min: -10, max: 10 },
    iasCmd:  { u: 0.76, v: 0.82, lbl: 'IAS', kind: 'bar', min: 95, max: 150 },
  },
  F09: {
    range:  { u: 0.26, v: 0.49, lbl: 'RANGE', kind: 'chip' },
    altCmd: { u: 0.55, v: 0.22, lbl: 'ALT', kind: 'bar', min: 19000, max: 23000 },
    plot:   { u: 0.78, v: 0.34, lbl: 'PLOT', kind: 'lamp' },
    raw1:   { u: 0.70, v: 0.60, lbl: 'L1', kind: 'ring', min: 1000, max: 3000 },
    raw2:   { u: 0.79, v: 0.60, lbl: 'L2', kind: 'ring', min: 1000, max: 3000 },
    fx:     { u: 0.88, v: 0.60, lbl: 'X', kind: 'ring', min: 0, max: 210 },
    fy:     { u: 0.88, v: 0.78, lbl: 'Y', kind: 'ring', min: 0, max: 125 },
    hdgCmd: { u: 0.55, v: 0.82, lbl: 'HDG', kind: 'ring', min: 0, max: 359.9 },
  },
  F10: {
    clutchBtn: { u: 0.08, v: 0.88, lbl: 'CLUTCH', kind: 'burn' },
    relief:    { u: 0.46, v: 0.15, lbl: 'VAC', kind: 'dial', min: 2, max: 5.5 },
    center:    { u: 0.51, v: 0.54, lbl: '2.CTR', kind: 'ring', min: -800, max: 800 },
    ratio:     { u: 0.67, v: 0.50, lbl: '1.RAT', kind: 'ring', min: 0.5, max: 2.5 },
    vac:       { u: 0.72, v: 0.24, lbl: 'PUMP', kind: 'chip' },
    sens:      { u: 0.83, v: 0.55, lbl: '3.SNS', kind: 'ring', min: 1, max: 10 },
  },
};

function fmtCtrlVal(c, v, s) {
  if (c.type === 'toggle') return v ? (c.on || 'ON') : (c.off || 'OFF');
  if (c.type === 'select') {
    const idx = Math.max(0, c.options.indexOf(v));
    return (c.short && c.short[idx]) || String(v);
  }
  if (c.type === 'crank') return c.format ? c.format(v) : String(v);
  if (c.type === 'button') {
    const act = c.get && c.get(s);
    return c.valueText ? c.valueText(v, s) : (act ? (c.onText || 'ON') : (c.idleText || 'PRESS'));
  }
  return (c.signed && v > 0 ? '+' : '') + Number(v).toFixed(c.decimals !== undefined ? c.decimals : 1) + (c.unit ? ' ' + c.unit : '');
}

// Legacy compatibility constant retained for callers
export const PANEL_BAYS = {
  title:     { x: 330, y: 22,  w: 620, h: 38 },
  schematic: { x: 135, y: 146, w: 290, h: 175 },
  gauges:    { x: 520, y: 137, w: 633, h: 191 },
  controls:  { x: 125, y: 414, w: 710, h: 196 },
  alarms:    { x: 923, y: 414, w: 230, h: 196 },
  footer:    { x: 152, y: 650, w: 976, h: 22 },
};

export function drawPanelChassisShell(ctx, panelTex, title, faultCode, domain, footerHint, modalAlpha = 1) {
  return drawDoorLockShell(ctx, title, '', faultCode, domain, footerHint);
}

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

  // Drop shadow + chunky riveted gunmetal bezel (matches door_lock_panel.png GEN VOLTAGE)
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.arc(cx + 2, cy + 3, r + 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#5c6654';
  ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#181e1c'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#384038';
  ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, 7); ctx.fill();

  // Vintage cream dial face with subtle inner shadow ring
  ctx.fillStyle = '#ede4c8';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,26,18,0.28)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1.5, 0, 7); ctx.stroke();

  // Colored operating arcs (red/amber/green)
  for (const a of arcs) {
    ctx.strokeStyle = a.color === '#3c6' ? '#2c9652' : a.color === '#d33' ? '#c83a2c' : a.color === '#e9b12b' ? '#d49220' : a.color;
    ctx.lineWidth = Math.max(3.5, r * 0.13);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, ang(a.from), ang(a.to));
    ctx.stroke();
  }

  // Ink graduation ticks
  for (let i = 0; i <= 8; i++) {
    const a = a0 + (sweep * i) / 8;
    ctx.strokeStyle = '#202220'; ctx.lineWidth = i % 2 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
    ctx.lineTo(cx + Math.cos(a) * (r - 2.5), cy + Math.sin(a) * (r - 2.5));
    ctx.stroke();
  }

  // Crisp red painted needle + shadow + brass cap
  const na = ang(Number.isFinite(val) ? val : min);
  ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx + 1, cy + 2); ctx.lineTo(cx + 1 + Math.cos(na) * (r - 9), cy + 2 + Math.sin(na) * (r - 9)); ctx.stroke();
  ctx.strokeStyle = '#c82b22'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (r - 9), cy + Math.sin(na) * (r - 9)); ctx.stroke();
  ctx.fillStyle = '#222628'; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#c8a85c'; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, 7); ctx.fill();

  // Subtle curved glass glare highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, rad(205), rad(255)); ctx.stroke();

  // Dark digital readout pill tucked beneath center pivot
  const pillW = Math.min(r * 1.65, 76), pillH = 16;
  ctx.fillStyle = '#12181c';
  ctx.fillRect(cx - pillW / 2, cy + r - 18, pillW, pillH);
  strokeRect(ctx, cx - pillW / 2, cy + r - 18, pillW, pillH, 1, '#586452');
  ctx.font = 'bold 10px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fad656';
  ctx.fillText(valueText, cx, cy + r - 6);
  if (label) {
    ctx.fillStyle = '#c8d6c4';
    ctx.fillText(label, cx, cy - r - 9);
  }
  ctx.textAlign = 'left';
}

export function drawBar(ctx, x, y, w, h, frac, label, valueText, color = '#5ec8f0', marks = []) {
  // Graduated glass sight-tube with brass end-caps
  ctx.fillStyle = '#161d22'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#a48440';
  ctx.fillRect(x - 3, y - 5, w + 6, 6);
  ctx.fillRect(x - 3, y + h - 1, w + 6, 6);
  strokeRect(ctx, x - 3, y - 5, w + 6, 6, 1, '#1a1e1a');
  strokeRect(ctx, x - 3, y + h - 1, w + 6, 6, 1, '#1a1e1a');
  strokeRect(ctx, x, y, w, h, 1.5, '#4c594c');

  const f = clamp(frac, 0, 1);
  const fh = Math.max(0, (h - 4) * f);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + h - 2 - fh, w - 4, fh);
  // Glass specular vertical highlight
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fillRect(x + 5, y + 3, Math.max(3, w * 0.16), h - 6);
  // Tick marks
  for (let i = 1; i < 6; i++) {
    const ty = y + (h * i) / 6;
    drawLine(ctx, x + 2, ty, x + 9, ty, 1, 'rgba(220,232,226,0.45)');
  }
  for (const m of marks) {
    const my = y + h - 2 - (h - 4) * clamp(m.at, 0, 1);
    drawLine(ctx, x - 4, my, x + w + 4, my, 2, m.color || '#ff5c4e');
  }

  ctx.font = 'bold 10px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center';
  if (label) { ctx.fillStyle = '#c8d6c8'; ctx.fillText(label, x + w / 2, y - 9); }
  ctx.fillStyle = '#12181c'; ctx.fillRect(x - 10, y + h + 7, w + 20, 15);
  strokeRect(ctx, x - 10, y + h + 7, w + 20, 15, 1, '#4c584a');
  ctx.fillStyle = '#f6e8a6';
  ctx.fillText(valueText, x + w / 2, y + h + 18);
  ctx.textAlign = 'left';
}

export function drawLamp(ctx, x, y, on, label, col = '#4ade80') {
  // Beveled metallic jewel annunciator socket
  if (on) {
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.24;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#5c6654'; ctx.beginPath(); ctx.arc(x, y, 9.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#161b18'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = on ? col : '#222b26';
  ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 7); ctx.fill();
  if (on) {
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.beginPath(); ctx.arc(x - 2, y - 2, 2.2, 0, 7); ctx.fill();
  }
  drawBoldText(ctx, label, x + 14, y - 5, 10, 255, on ? { r: 224, g: 248, b: 230 } : { r: 126, g: 142, b: 132 });
}

// -------------------------------------------------------------------------------------
// ## TACTILE HARDWARE CONTROL PAINTERS (match door_lock_panel.png metal/bakelite look)
// -------------------------------------------------------------------------------------
function drawToggleSwitch(ctx, cx, cy, on, text) {
  // Brass mounting plate + dark slot + chrome lever
  ctx.fillStyle = '#202624'; ctx.beginPath(); ctx.arc(cx - 26, cy, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#a68844'; ctx.beginPath(); ctx.arc(cx - 26, cy, 8, 0, 7); ctx.fill();
  ctx.strokeStyle = '#181c1a'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#121614'; ctx.beginPath(); ctx.arc(cx - 26, cy, 4, 0, 7); ctx.fill();
  // Bat-handle lever pointing UP when ON, DOWN when OFF
  const tipY = on ? cy - 18 : cy + 18;
  drawLine(ctx, cx - 26, cy, cx - 26, tipY, 5, '#181c1a');
  drawLine(ctx, cx - 26, cy, cx - 26, tipY, 3, '#c8d2d0');
  ctx.fillStyle = on ? '#e8f0ec' : '#96a09e';
  ctx.beginPath(); ctx.arc(cx - 26, tipY, 3.8, 0, 7); ctx.fill();

  // Jewel lamp + stenciled state pill on right side
  drawLamp(ctx, cx + 10, cy - 8, on, '', on ? '#4ade80' : '#ff5c4e');
  ctx.fillStyle = on ? '#1e4a30' : '#3a2220';
  ctx.fillRect(cx - 6, cy + 4, 52, 16);
  strokeRect(ctx, cx - 6, cy + 4, 52, 16, 1, on ? '#60e28e' : '#a8544c');
  ctx.font = 'bold 9px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center'; ctx.fillStyle = on ? '#d8ffe4' : '#f4cbc6';
  ctx.fillText(String(text).slice(0, 8), cx + 20, cy + 15);
  ctx.textAlign = 'left';
}

function drawRotaryKnob(ctx, cx, cy, r, frac, valueText, ticks = 9) {
  const a0 = rad(135), sweep = rad(270);
  const f = clamp(frac, 0, 1);
  const ang = a0 + sweep * f;
  // Brass dial ticks around Bakelite knob
  for (let i = 0; i < ticks; i++) {
    const a = a0 + (sweep * i) / (ticks - 1);
    drawLine(ctx, cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3),
      cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7), 1.5, i / (ticks - 1) <= f ? '#fad656' : '#586658');
  }
  // Knurled dark Bakelite body + metallic center cap
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(cx + 1, cy + 2, r + 1, 0, 7); ctx.fill();
  ctx.fillStyle = '#222628'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#525c54'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#343b3e'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, 7); ctx.fill();
  // Pointer line
  drawLine(ctx, cx + Math.cos(ang) * 3, cy + Math.sin(ang) * 3, cx + Math.cos(ang) * (r - 2), cy + Math.sin(ang) * (r - 2), 2.5, '#fad656');
  ctx.fillStyle = '#c8a85c'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
  // Value pill
  ctx.fillStyle = '#10161a'; ctx.fillRect(cx - 34, cy + r + 5, 68, 14);
  strokeRect(ctx, cx - 34, cy + r + 5, 68, 14, 1, '#4c584a');
  ctx.font = 'bold 10px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center'; ctx.fillStyle = '#f8ec9c';
  ctx.fillText(valueText, cx, cy + r + 15);
  ctx.textAlign = 'left';
}

function drawTrimWheel(ctx, cx, cy, w, frac, valueText) {
  const f = clamp(frac, 0, 1);
  // Recessed slotted wheel frame + rotating ribbed drum stripes
  const x = cx - w / 2, h = 24;
  ctx.fillStyle = '#0e1416'; ctx.fillRect(x, cy - h / 2, w, h);
  strokeRect(ctx, x, cy - h / 2, w, h, 2, '#5c6654');
  ctx.fillStyle = '#a48440'; ctx.fillRect(x + 4, cy - h / 2 + 3, w - 8, h - 6);
  const offset = (f * 64) % 10;
  for (let gx = x + 6 + offset; gx < x + w - 6; gx += 10) {
    drawLine(ctx, gx, cy - h / 2 + 3, gx, cy + h / 2 - 3, 2, '#3a2e16');
  }
  // Center brass marker notch
  const nx = x + 6 + f * (w - 12);
  ctx.fillStyle = '#ff5c4e'; ctx.fillRect(nx - 2, cy - h / 2 - 3, 4, h + 6);
  ctx.fillStyle = '#10161a'; ctx.fillRect(cx - 36, cy + h / 2 + 5, 72, 15);
  strokeRect(ctx, cx - 36, cy + h / 2 + 5, 72, 15, 1, '#4c584a');
  ctx.font = 'bold 10px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center'; ctx.fillStyle = '#f8ec9c';
  ctx.fillText(valueText, cx, cy + h / 2 + 16);
  ctx.textAlign = 'left';
}

function drawBrassSlider(ctx, x, cy, w, frac, valueText) {
  const f = clamp(frac, 0, 1);
  ctx.fillStyle = '#0e1416'; ctx.fillRect(x, cy - 6, w, 12);
  strokeRect(ctx, x, cy - 6, w, 12, 1.5, '#546050');
  ctx.fillStyle = '#d49a30'; ctx.fillRect(x + 2, cy - 4, Math.max(0, (w - 4) * f), 8);
  // T-handle metallic fader block
  const kx = x + 6 + f * (w - 12);
  ctx.fillStyle = '#6e7868'; ctx.fillRect(kx - 7, cy - 12, 14, 24);
  strokeRect(ctx, kx - 7, cy - 12, 14, 24, 1.5, '#181e1a');
  drawLine(ctx, kx, cy - 9, kx, cy + 9, 2, '#f8ec9c');
  ctx.fillStyle = '#10161a'; ctx.fillRect(x + w / 2 - 34, cy + 15, 68, 14);
  strokeRect(ctx, x + w / 2 - 34, cy + 15, 68, 14, 1, '#4c584a');
  ctx.font = 'bold 10px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center'; ctx.fillStyle = '#f8ec9c';
  ctx.fillText(valueText, x + w / 2, cy + 25);
  ctx.textAlign = 'left';
}

function drawCrankMini(ctx, cx, cy, r, prog, valueText) {
  const ang = prog * Math.PI * 6;
  // Progress ring
  ctx.strokeStyle = '#2c3430'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, 7); ctx.stroke();
  ctx.strokeStyle = prog >= 1 ? '#60e28e' : '#fad656'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, -Math.PI / 2, -Math.PI / 2 + clamp(prog, 0, 1) * Math.PI * 2); ctx.stroke();
  // Spoked brass crank wheel
  ctx.strokeStyle = '#b48c3e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  for (let k = 0; k < 4; k++) {
    const a = ang + (k * Math.PI) / 2;
    drawLine(ctx, cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.5, '#c8a252');
  }
  ctx.fillStyle = '#222628'; ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * (r - 2), cy + Math.sin(ang) * (r - 2), 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#10161a'; ctx.fillRect(cx - 38, cy + r + 8, 76, 13);
  ctx.font = 'bold 9px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center'; ctx.fillStyle = '#f8ec9c';
  ctx.fillText(valueText, cx, cy + r + 18);
  ctx.textAlign = 'left';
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

  // Expose ALL controls directly on the real equipment silhouette (no multi-tab maze!)
  visibleControls() {
    return this.def.controls || [];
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
    const mAlpha = g.modalAlpha !== undefined ? clamp(g.modalAlpha, 0, 1) : 1;
    if (mAlpha <= 0.02) return;

    ctx.save();
    ctx.globalAlpha = mAlpha;

    // Softly darkened fuselage interior behind the zoomed real equipment (NO unrelated box panel!)
    ctx.fillStyle = 'rgba(8, 13, 18, 0.84)';
    ctx.fillRect(0, 0, 1280, 720);

    strokeRect(ctx, 10, 10, 1260, 700, 2, 'rgba(94, 114, 88, 0.72)');

    // --- 1. Top Slim Stenciled Nameplate ---
    ctx.fillStyle = 'rgba(18, 25, 22, 0.94)';
    ctx.fillRect(24, 18, 920, 38);
    strokeRect(ctx, 24, 18, 920, 38, 1.5, '#64765a');
    drawBoldText(ctx, `${this.def.code} // ${g.title}`, 40, 29, 15, 255, { r: 248, g: 236, b: 192 });
    const statusTxt = this.phase === 'ACTIVE'
      ? (this.winHold > 0 ? `LOCKING ${this.winHold.toFixed(1)}/2.2S` : 'DIAGNOSING')
      : this.phase;
    drawLamp(ctx, 796, 37, this.phase === 'ACTIVE', statusTxt, this.winHold > 0 ? '#4ade80' : '#fad656');

    // --- 2. HERO STAGE: EXACT SAME DIE-CUT EQUIPMENT AS ON THE MAP (zoomTex -> worldTex fallback) ---
    const heroImg = (g.zoomTex && g.zoomTex.complete && g.zoomTex.naturalWidth > 0) ? g.zoomTex : g.worldTex;
    const stageX = 24, stageY = 66, stageW = 920, stageH = 602;
    ctx.fillStyle = 'rgba(14, 20, 24, 0.72)';
    ctx.fillRect(stageX, stageY, stageW, stageH);
    strokeRect(ctx, stageX, stageY, stageW, stageH, 1.5, 'rgba(78, 96, 74, 0.85)');

    ctx.strokeStyle = 'rgba(56, 68, 62, 0.25)';
    ctx.lineWidth = 1;
    for (let gy = stageY + 32; gy < stageY + stageH; gy += 32) {
      ctx.beginPath(); ctx.moveTo(stageX, gy); ctx.lineTo(stageX + stageW, gy); ctx.stroke();
    }

    let imgRect = { x: stageX + 90, y: stageY + 46, w: stageW - 180, h: stageH - 92 };
    if (heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
      const iw = heroImg.naturalWidth, ih = heroImg.naturalHeight;
      const sc = Math.min((stageW - 64) / iw, (stageH - 68) / ih);
      const dw = Math.round(iw * sc), dh = Math.round(ih * sc);
      imgRect = {
        x: Math.round(stageX + (stageW - dw) * 0.5),
        y: Math.round(stageY + (stageH - dh) * 0.5 - (this.phase === 'READY' ? 14 : 0)),
        w: dw,
        h: dh,
      };
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.68)';
      ctx.shadowBlur = 24;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(heroImg, imgRect.x, imgRect.y, imgRect.w, imgRect.h);
      ctx.restore();
    }

    // --- 2b. Live Physical FX Directly Over Matching Hardware Features ---
    const pxAt = (u) => imgRect.x + imgRect.w * u;
    const pyAt = (v) => imgRect.y + imgRect.h * v;
    if (this.def.code === 'F01') {
      const drawSight = (u, gal) => {
        const sx = pxAt(u) - 8, sy = pyAt(0.55), sw = 16, sh = imgRect.h * 0.16;
        const frac = clamp(gal / 240, 0, 1);
        ctx.fillStyle = 'rgba(10,14,16,0.55)'; ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = gal > 220 ? 'rgba(255,80,60,0.85)' : 'rgba(248,186,58,0.82)';
        ctx.fillRect(sx + 2, sy + sh - (sh - 4) * frac - 2, sw - 4, (sh - 4) * frac);
      };
      drawSight(0.13, this.s.vP);
      drawSight(0.87, this.s.vS);
    } else if (this.def.code === 'F02') {
      const hot = clamp((this.s.n - 17000) / 8000, 0, 1);
      const grd = ctx.createRadialGradient(pxAt(0.31), pyAt(0.63), 4, pxAt(0.31), pyAt(0.63), imgRect.w * 0.14);
      grd.addColorStop(0, hot > 0.65 ? `rgba(255,72,36,${0.48 * hot})` : `rgba(255,180,58,${0.32 * hot})`);
      grd.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(pxAt(0.31), pyAt(0.63), imgRect.w * 0.14, 0, 7); ctx.fill();
    } else if (this.def.code === 'F04' && this.s.heater) {
      const f = 0.4 + 0.18 * Math.sin(this.uiT * 18);
      const grd = ctx.createRadialGradient(pxAt(0.29), pyAt(0.53), 4, pxAt(0.29), pyAt(0.53), imgRect.h * 0.11);
      grd.addColorStop(0, `rgba(255,126,38,${f})`);
      grd.addColorStop(1, 'rgba(255,80,10,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(pxAt(0.29), pyAt(0.53), imgRect.h * 0.11, 0, 7); ctx.fill();
    } else if (this.def.code === 'F06' && this.s.vent > 0) {
      ctx.fillStyle = `rgba(146,220,255,${0.26 * (this.s.vent / 100)})`;
      ctx.fillRect(pxAt(0.63), pyAt(0.28), imgRect.w * 0.21, imgRect.h * 0.44);
    } else if (this.def.code === 'F09' && C87Bus.power(5)) {
      const cx = pxAt(0.28), cy = pyAt(0.52), rr = imgRect.h * 0.26;
      const agl = Math.max(0, 400 + (this.s.hInd - 400) * 0.9036725 - 11362);
      const rng = this.s.range === 'HIGH_50K' ? 50000 : 5000;
      const ang = ((agl % rng) / rng) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = 'rgba(8,28,16,0.35)'; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.fill();
      drawLine(ctx, cx, cy, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 3.5, '#9dffbf');
      ctx.fillStyle = '#c8ffd8'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill();
    }

    // --- 2c. Direct On-Equipment Interactive Hotspots ---
    const spots = DIRECT_SPOTS[this.def.code] || {};
    const cs = this.visibleControls();
    this.tabRects = [];
    this.controlRects = [];

    cs.forEach((c, i) => {
      const sp = spots[c.id] || { u: 0.15 + (i % 4) * 0.22, v: 0.25 + Math.floor(i / 4) * 0.35, lbl: c.label.slice(0, 6), kind: 'chip' };
      const hx = Math.round(pxAt(sp.u));
      const hy = Math.round(pyAt(sp.v));
      const isFoc = i === this.focus && this.phase === 'ACTIVE';
      const en = this.ctrlEnabled(c);
      const v = this.ctrlValue(c);
      const valTxt = fmtCtrlVal(c, v, this.s);
      const radSpot = sp.kind === 'cb' ? 18 : sp.kind === 'crank' ? 30 : sp.kind === 'valve' ? 24 : 22;

      const padHit = sp.kind === 'cb' ? 4 : 14;
      this.controlRects.push({ x: hx - radSpot - padHit, y: hy - radSpot - 6, w: (radSpot + padHit) * 2, h: (radSpot + 12) * 2 });
      if (this.phase === 'READY') return;

      const ringCol = !en ? '#ff6b58' : isFoc ? '#ffe066' : (c.type === 'toggle' || c.type === 'button') && v ? '#5ee88c' : '#8fd0ea';

      if (sp.kind === 'crank') {
        const prog = clamp(Number(v) / (sp.maxV || 1), 0, 1);
        const ang = prog * Math.PI * 6;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(hx, hy, radSpot + 4, 0, 7); ctx.stroke();
        ctx.strokeStyle = prog >= 1 ? '#5ee88c' : '#fad656'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(hx, hy, radSpot + 4, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
        drawLine(ctx, hx, hy, hx + Math.cos(ang) * radSpot, hy + Math.sin(ang) * radSpot, 3, '#fff0b0');
      } else if (sp.min !== undefined && sp.max !== undefined) {
        const f = clamp((Number(v) - sp.min) / (sp.max - sp.min || 1), 0, 1);
        ctx.strokeStyle = 'rgba(12,18,22,0.75)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(hx, hy, radSpot + 2, rad(135), rad(405)); ctx.stroke();
        ctx.strokeStyle = ringCol; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(hx, hy, radSpot + 2, rad(135), rad(135 + 270 * f)); ctx.stroke();
        if (sp.kind === 'dial') {
          const na = rad(135 + 270 * f);
          drawLine(ctx, hx, hy, hx + Math.cos(na) * (radSpot - 4), hy + Math.sin(na) * (radSpot - 4), 2.5, '#ff4838');
        }
      } else {
        ctx.fillStyle = isFoc ? 'rgba(255,224,102,0.20)' : (v ? 'rgba(84,232,138,0.16)' : 'rgba(16,24,30,0.28)');
        ctx.beginPath(); ctx.arc(hx, hy, radSpot, 0, 7); ctx.fill();
        ctx.strokeStyle = ringCol; ctx.lineWidth = isFoc ? 3 : 2;
        ctx.beginPath(); ctx.arc(hx, hy, radSpot, 0, 7); ctx.stroke();
      }

      const tag = sp.kind === 'cb' ? `${sp.lbl}:${v ? 'IN' : 'OUT'}` : `${sp.lbl} ${valTxt}`;
      ctx.font = 'bold 10px "Courier New", Consolas, monospace';
      const tw = Math.max(46, Math.round(ctx.measureText(tag).width) + 12);
      const ty = hy + radSpot + (sp.kind === 'cb' ? 2 : 5);
      ctx.fillStyle = isFoc ? 'rgba(38,48,26,0.96)' : 'rgba(12,17,22,0.88)';
      ctx.fillRect(hx - tw * 0.5, ty, tw, 15);
      strokeRect(ctx, hx - tw * 0.5, ty, tw, 15, isFoc ? 1.5 : 1, ringCol);
      ctx.textAlign = 'center';
      ctx.fillStyle = !en ? '#ff9884' : isFoc ? '#fff09e' : '#e6f0e4';
      ctx.fillText(tag, hx, ty + 11);
      ctx.textAlign = 'left';
    });

    if (this.phase === 'READY') {
      const bsr = { x: Math.round(stageX + stageW * 0.5 - 150), y: stageY + stageH - 52, w: 300, h: 40 };
      this.startRect = bsr;
      ctx.fillStyle = '#9c2d24'; ctx.fillRect(bsr.x, bsr.y, bsr.w, bsr.h);
      strokeRect(ctx, bsr.x, bsr.y, bsr.w, bsr.h, 2, '#fad656');
      ctx.font = 'bold 14px "Courier New", Consolas, monospace';
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText('[ENTER] ENGAGE EQUIPMENT', bsr.x + bsr.w * 0.5, bsr.y + 25);
      ctx.textAlign = 'left';
    }

    // --- 3. Right Compact Telemetry, Objective & Warnings Column ---
    const rx = 958, rw = 298;
    drawPlate(ctx, rx, 18, rw, 286, 'LIVE TELEMETRY', '#222b23');
    let gy = 48;
    const gList = this.def.gauges || [];
    for (const gg of gList) {
      if (gg.kind === 'readouts') {
        for (const it of gg.items) {
          if (gy > 268) break;
          ctx.fillStyle = '#0e1418'; ctx.fillRect(rx + 10, gy, rw - 20, 26);
          strokeRect(ctx, rx + 10, gy, rw - 20, 26, 1, '#445244');
          drawBoldText(ctx, it.label, rx + 16, gy + 7, 10, 255, { r: 158, g: 188, b: 178 });
          ctx.font = 'bold 12px "Courier New", Consolas, monospace';
          ctx.textAlign = 'right';
          ctx.fillStyle = it.color ? it.color(this.s, C87Bus) : '#fad656';
          ctx.fillText(it.text(this.s, C87Bus), rx + rw - 16, gy + 17);
          ctx.textAlign = 'left';
          gy += 30;
        }
      } else if (gg.kind === 'dial' || gg.kind === 'bar') {
        if (gy > 268) break;
        const val = gg.get(this.s);
        const frac = gg.kind === 'dial' ? clamp((val - gg.min) / (gg.max - gg.min || 1), 0, 1) : clamp(val, 0, 1);
        ctx.fillStyle = '#0e1418'; ctx.fillRect(rx + 10, gy, rw - 20, 28);
        strokeRect(ctx, rx + 10, gy, rw - 20, 28, 1, '#445244');
        ctx.fillStyle = 'rgba(94,200,240,0.22)';
        ctx.fillRect(rx + 12, gy + 2, Math.max(0, (rw - 24) * frac), 24);
        drawBoldText(ctx, gg.label, rx + 16, gy + 8, 10, 255, { r: 214, g: 228, b: 216 });
        ctx.font = 'bold 12px "Courier New", Consolas, monospace';
        ctx.textAlign = 'right'; ctx.fillStyle = '#f8ec9c';
        ctx.fillText(gg.text(this.s), rx + rw - 16, gy + 18);
        ctx.textAlign = 'left';
        gy += 32;
      } else if (gg.kind === 'lamps') {
        for (const it of gg.items) {
          if (gy > 274) break;
          drawLamp(ctx, rx + 22, gy + 10, !!it.on(this.s, C87Bus), it.label, it.color || '#4ade80');
          gy += 24;
        }
      }
    }

    drawPlate(ctx, rx, 314, rw, 212, 'SOLVE OBJECTIVE', '#202822');
    let by = 342;
    ctx.font = '11px "Courier New", Consolas, monospace';
    ctx.fillStyle = '#d8e6d4';
    for (const rawLine of this.def.brief) {
      const words = rawLine.split(' ');
      let line = '';
      for (const wd of words) {
        const test = line ? line + ' ' + wd : wd;
        if (test.length > 37) { ctx.fillText(line, rx + 12, by); by += 15; line = wd; }
        else line = test;
      }
      if (line) { ctx.fillText(line, rx + 12, by); by += 18; }
      if (by > 508) break;
    }

    drawPlate(ctx, rx, 536, rw, 132, 'STATUS / WARNINGS', '#262422');
    const ws = this.warnings.slice().sort((a, b) => b.frac - a.frac).slice(0, 3);
    if (!ws.length) {
      const focC = cs[this.focus];
      if (this.phase === 'ACTIVE' && focC) {
        drawBoldText(ctx, `SELECTED: ${focC.label.slice(0, 22)}`, rx + 12, 566, 10, 255, { r: 255, g: 226, b: 112 });
        drawBoldText(ctx, `NOW: ${fmtCtrlVal(focC, this.ctrlValue(focC), this.s)}`, rx + 12, 586, 12, 255, { r: 156, g: 236, b: 186 });
        if (!this.ctrlEnabled(focC) && focC.why) {
          drawBoldText(ctx, `LOCKED: ${focC.why}`, rx + 12, 610, 10, 255, { r: 255, g: 120, b: 100 });
        }
      } else {
        drawLamp(ctx, rx + 24, 586, this.phase === 'ACTIVE', this.phase === 'READY' ? 'READY — PRESS ENTER' : 'NOMINAL', '#4ade80');
      }
    } else {
      ws.forEach((w, i) => {
        const yy = 562 + i * 32;
        const hot = w.frac > 0.72;
        drawBoldText(ctx, String(w.label).slice(0, 20) + (w.left !== undefined ? ` ${Math.ceil(w.left)}s` : ''),
          rx + 12, yy, 9, 255, hot ? { r: 255, g: 156, b: 136 } : { r: 248, g: 218, b: 162 });
        ctx.fillStyle = '#120f10'; ctx.fillRect(rx + 12, yy + 13, rw - 24, 8);
        ctx.fillStyle = hot ? '#ff5442' : '#eba838';
        ctx.fillRect(rx + 13, yy + 14, Math.max(0, (rw - 26) * clamp(w.frac, 0, 1)), 6);
      });
    }

    // --- 4. Bottom Key-Hint Footer Strip ---
    ctx.fillStyle = 'rgba(14, 19, 22, 0.94)';
    ctx.fillRect(24, 678, 1232, 26);
    strokeRect(ctx, 24, 678, 1232, 26, 1, '#586858');
    ctx.font = 'bold 11px "Courier New", Consolas, monospace';
    ctx.textAlign = 'center'; ctx.fillStyle = '#d8e6d4';
    ctx.fillText('[CLICK / W-S] PART   [A/D / WHEEL] ADJUST (SHIFT COARSE)   [SPACE] TOGGLE / HOLD   [ENTER] ENGAGE / VERIFY   [ESC] BACK', 640, 695);
    ctx.textAlign = 'left';

    if (this.flashT > 0 && this.flash) {
      ctx.fillStyle = rgba(12, 30, 52, 240); ctx.fillRect(140, 72, 690, 30);
      strokeRect(ctx, 140, 72, 690, 30, 1.5, '#6ee2ff');
      drawBoldText(ctx, this.flash, 156, 81, 11, 255, { r: 216, g: 246, b: 255 });
    }
    if (this.failT > 0 && this.failMsg) {
      ctx.fillStyle = rgba(96, 18, 18, 242); ctx.fillRect(100, 72, 760, 36);
      strokeRect(ctx, 100, 72, 760, 36, 2, '#ff5c4e');
      drawBoldText(ctx, `FAILED: ${this.failMsg} — RESET`, 118, 83, 12, 255, { r: 255, g: 222, b: 208 });
    }
    ctx.restore();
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
export function drawWorldEquipmentRig(ctx, eq, solved, isNear, uiTime, worldTex = null) {
  const gx = parseFloat(eq.prop('gfx_x', String(eq.rect.x)));
  const gy = parseFloat(eq.prop('gfx_y', String(eq.rect.y)));
  const gw = parseFloat(eq.prop('gfx_w', String(eq.rect.w)));
  const gh = parseFloat(eq.prop('gfx_h', String(eq.rect.h)));
  const pnum = parseInt(eq.prop('problem_num', '0'), 10);
  if (pnum < 1 || pnum > 10) return;

  ctx.save();
  // Grounded ambient occlusion shadow pad at base of unit (depth & bolted weight!)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.ellipse(gx + gw * 0.5 + 2, gy + gh + 1, gw * 0.48, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw die-cut physical hardware DIRECTLY onto fuselage wall with 2-pass 3D depth shadow
  if (worldTex && worldTex.complete && worldTex.naturalWidth > 0) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = 11;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 6;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(worldTex, gx, gy, gw, gh);
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 2;
    ctx.drawImage(worldTex, gx, gy, gw, gh);
    ctx.imageSmoothingEnabled = true;
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  } else {
    ctx.fillStyle = 'rgba(62, 72, 54, 0.92)';
    ctx.fillRect(gx, gy, gw, gh);
  }

  // Subtle corner jewel status indicator (calm green solved, warm pulsing amber unsolved)
  const pulse = 0.5 + 0.5 * Math.sin(uiTime * 4.2 + pnum);
  const lx = gx + gw - 8, ly = gy + 8;
  ctx.fillStyle = '#181e1c';
  ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = solved ? '#4ade80' : rgba(255, Math.floor(150 + 80 * pulse), 60, 255);
  ctx.beginPath(); ctx.arc(lx, ly, 2.8, 0, 7); ctx.fill();

  // Subtle live electrical spark flickers on unsolved machines
  if (!solved && Math.sin(uiTime * 19 + pnum * 3.1) > 0.93) {
    const sx = gx + 16 + ((pnum * 29) % Math.max(20, gw - 32));
    const sy = gy + 16 + ((pnum * 37) % Math.max(20, gh - 32));
    drawLine(ctx, sx, sy, sx + 7, sy - 5, 1.5, '#ffe066');
    drawLine(ctx, sx, sy, sx - 5, sy + 5, 1.5, '#9ce8ff');
  }

  // Only show subtle corner targeting ticks when captain stands right beside machine
  if (isNear) {
    const col = solved ? 'rgba(92,240,148,0.95)' : 'rgba(250,214,86,0.95)';
    const tl = 11;
    drawLine(ctx, gx - 2, gy - 2, gx - 2 + tl, gy - 2, 2, col);
    drawLine(ctx, gx - 2, gy - 2, gx - 2, gy - 2 + tl, 2, col);
    drawLine(ctx, gx + gw + 2, gy - 2, gx + gw + 2 - tl, gy - 2, 2, col);
    drawLine(ctx, gx + gw + 2, gy - 2, gx + gw + 2, gy - 2 + tl, 2, col);
    drawLine(ctx, gx - 2, gy + gh + 2, gx - 2 + tl, gy + gh + 2, 2, col);
    drawLine(ctx, gx - 2, gy + gh + 2, gx - 2, gy + gh + 2 - tl, 2, col);
    drawLine(ctx, gx + gw + 2, gy + gh + 2, gx + gw + 2 - tl, gy + gh + 2, 2, col);
    drawLine(ctx, gx + gw + 2, gy + gh + 2, gx + gw + 2, gy + gh + 2 - tl, 2, col);
  }

  // Tiny unobtrusive stenciled F0X badge above unit
  ctx.fillStyle = 'rgba(14, 20, 18, 0.86)';
  ctx.fillRect(gx + 2, gy - 15, 36, 13);
  strokeRect(ctx, gx + 2, gy - 15, 36, 13, 1, isNear ? '#fad656' : 'rgba(96, 114, 88, 0.82)');
  drawBoldText(ctx, `F${String(pnum).padStart(2, '0')}`, gx + 7, gy - 13, 9, 255,
    solved ? { r: 104, g: 240, b: 148 } : { r: 246, g: 224, b: 122 });
  ctx.restore();
}
