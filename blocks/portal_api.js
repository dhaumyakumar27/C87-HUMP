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

// Exact pixel-measured inner bay coordinates inside the 1024x576 f01..f10_panel.png plates
// (scaled 1.25x to the 1280x720 game canvas — measured by web/tools/build_equip_assets.py).
export const PANEL_BAYS = {
  title:     { x: 330, y: 22,  w: 620, h: 38 },
  schematic: { x: 135, y: 146, w: 290, h: 175 },
  gauges:    { x: 520, y: 137, w: 633, h: 191 },
  controls:  { x: 125, y: 414, w: 710, h: 196 },
  alarms:    { x: 923, y: 414, w: 230, h: 196 },
  footer:    { x: 152, y: 650, w: 976, h: 22 },
};

// -------------------------------------------------------------------------------------
// ## drawPanelChassisShell() — FULL-ZOOMED PHOTO-MATCHED EQUIPMENT CONSOLE SHELL
//   WHAT : Renders the bespoke riveted olive-steel `f01..f10_panel.png` background at
//          full 1280×720 resolution (identical visual craft to `door_lock_panel.png`),
//          stenciling the fault title in the top plaque and key hints in the footer.
//   FALLBACK: Uses `drawDoorLockShell()` if `panelTex` has not finished decoding yet.
// -------------------------------------------------------------------------------------
export function drawPanelChassisShell(ctx, panelTex, title, faultCode, domain, footerHint, modalAlpha = 1) {
  const a = Math.max(0, Math.min(1, modalAlpha));
  if (!panelTex || !panelTex.complete || panelTex.naturalWidth === 0) {
    ctx.save();
    ctx.globalAlpha = a;
    drawDoorLockShell(ctx, title, '', faultCode, domain, footerHint);
    ctx.restore();
    return PANEL_BAYS;
  }

  ctx.fillStyle = rgba(6, 10, 14, Math.floor(195 * a));
  ctx.fillRect(0, 0, 1280, 720);

  ctx.save();
  ctx.globalAlpha = a;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(panelTex, 0, 0, 1280, 720);
  ctx.imageSmoothingEnabled = true;

  // Title plaque text centered cleanly inside top riveted bezel
  const tb = PANEL_BAYS.title;
  const maxChars = 40;
  const shortTitle = `${faultCode} // ${title}`.slice(0, maxChars);
  ctx.font = 'bold 17px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0c1012';
  ctx.fillText(shortTitle, tb.x + tb.w * 0.5 + 1, tb.y + 25);
  ctx.fillStyle = '#f6ecc4';
  ctx.fillText(shortTitle, tb.x + tb.w * 0.5, tb.y + 24);
  ctx.textAlign = 'left';

  // Footer strip key hints centered cleanly inside bottom recessed bar
  const fb = PANEL_BAYS.footer;
  const hint = footerHint || '[W/S] SELECT   [A/D] ADJUST (SHIFT COARSE)   [Q/E] STATION   [SPACE/ENTER] ACTUATE / VERIFY   [ESC] BACK';
  ctx.font = 'bold 11px "Courier New", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d8e6d4';
  ctx.fillText(hint, fb.x + fb.w * 0.5, fb.y + 15);
  ctx.textAlign = 'left';
  ctx.restore();

  return PANEL_BAYS;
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
    const mAlpha = g.modalAlpha !== undefined ? clamp(g.modalAlpha, 0, 1) : 1;
    if (mAlpha <= 0.02) return;

    const bays = drawPanelChassisShell(ctx, g.panelTex, g.title, g.faultCode, g.domain, null, mAlpha);
    ctx.save();
    ctx.globalAlpha = mAlpha;

    // -- // Station Portal Selector Tabs along recessed olive header gutter (y=84..116)
    this.tabRects = [];
    let tx = bays.schematic.x;
    const tabY = 85;
    this.stations.forEach((st, i) => {
      const r = { x: tx, y: tabY, w: 152, h: 28 };
      this.tabRects.push(r);
      const sel = i === this.stationIdx;
      ctx.fillStyle = sel ? '#4d5b34' : '#1b2326';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      strokeRect(ctx, r.x, r.y, r.w, r.h, sel ? 2 : 1, sel ? '#fad656' : '#586860');
      drawBoldText(ctx, `[${i === 0 ? 'Q/E' : i + 1}] ${st}`, r.x + 8, r.y + 8, 10, 255, sel ? { r: 255, g: 240, b: 170 } : { r: 172, g: 192, b: 198 });
      tx += 158;
    });

    // Live system status lamp right side of header strip
    const stX = bays.alarms.x + bays.alarms.w - 236;
    ctx.fillStyle = 'rgba(12,18,22,0.9)'; ctx.fillRect(stX, tabY, 236, 28);
    strokeRect(ctx, stX, tabY, 236, 28, 1.5, this.winHold > 0 ? '#60e28e' : '#586860');
    drawLamp(ctx, stX + 16, tabY + 14, this.phase === 'ACTIVE',
      this.phase === 'ACTIVE' ? (this.winHold > 0 ? `LOCKING ${this.winHold.toFixed(1)}/2.2S` : 'SYSTEM ACTIVE') : `MODE: ${this.phase}`,
      this.winHold > 0 ? '#4ade80' : '#fad656');

    // -- // Top-Left Recessed CRT Schematic Well (scaled cleanly from 328x168 virtual canvas)
    const sr = bays.schematic;
    ctx.save();
    ctx.beginPath(); ctx.rect(sr.x, sr.y, sr.w, sr.h); ctx.clip();
    ctx.fillStyle = '#0c161c'; ctx.fillRect(sr.x, sr.y, sr.w, sr.h);
    // Subtle blueprint grid lines inside CRT well
    ctx.strokeStyle = 'rgba(84,186,154,0.10)'; ctx.lineWidth = 1;
    for (let gx = sr.x + 20; gx < sr.x + sr.w; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, sr.y); ctx.lineTo(gx, sr.y + sr.h); ctx.stroke();
    }
    for (let gy = sr.y + 20; gy < sr.y + sr.h; gy += 24) {
      ctx.beginPath(); ctx.moveTo(sr.x, gy); ctx.lineTo(sr.x + sr.w, gy); ctx.stroke();
    }
    if (this.def.drawSchematic) {
      ctx.save();
      ctx.translate(sr.x + 6, sr.y + 20);
      ctx.scale((sr.w - 12) / 328, (sr.h - 24) / 160);
      this.def.drawSchematic(ctx, this.s, 0, 0, 328, 160, this.uiT, C87Bus);
      ctx.restore();
    }
    // Thin CRT header ribbon
    ctx.fillStyle = 'rgba(8,14,18,0.88)'; ctx.fillRect(sr.x, sr.y, sr.w, 17);
    drawBoldText(ctx, `LIVE SCHEMATIC // ${this.def.code}`, sr.x + 8, sr.y + 3, 10, 255, { r: 152, g: 228, b: 196 });
    ctx.restore();

    // -- // Top-Right Recessed Analog Gauge Bay (cream dials, sight-tubes, lamps, readouts)
    const gr = bays.gauges;
    const gList = this.def.gauges || [];
    const padG = 6;
    const gSlotW = Math.floor((gr.w - padG * (gList.length + 1)) / Math.max(1, gList.length));
    gList.forEach((gg, i) => {
      const gx = gr.x + padG + i * (gSlotW + padG), gy = gr.y + 5, gw = gSlotW, gh = gr.h - 10;
      drawPlate(ctx, gx, gy, gw, gh, gg.label || '', '#263024');
      if (gg.kind === 'dial') {
        drawDial(ctx, gx + gw / 2, gy + 102, Math.min(48, gw * 0.36), gg.get(this.s), gg.min, gg.max, '', gg.text(this.s), gg.arcs || []);
      } else if (gg.kind === 'bar') {
        drawBar(ctx, gx + gw / 2 - 18, gy + 38, 36, 108, gg.get(this.s), '', gg.text(this.s), gg.color || '#5ec8f0', gg.marks || []);
      } else if (gg.kind === 'readouts') {
        gg.items.forEach((it, k) => {
          const ry = gy + 28 + k * 46;
          ctx.fillStyle = '#0e1418'; ctx.fillRect(gx + 6, ry, gw - 12, 38);
          strokeRect(ctx, gx + 6, ry, gw - 12, 38, 1, '#445244');
          drawBoldText(ctx, it.label, gx + 12, ry + 5, 9, 255, { r: 152, g: 184, b: 174 });
          const col = it.color ? it.color(this.s, C87Bus) : '#fad656';
          ctx.font = 'bold 12px "Courier New", Consolas, monospace';
          ctx.fillStyle = col;
          ctx.fillText(it.text(this.s, C87Bus), gx + 12, ry + 30);
        });
      } else if (gg.kind === 'lamps') {
        gg.items.forEach((it, k) => {
          drawLamp(ctx, gx + 18, gy + 48 + k * 44, !!it.on(this.s, C87Bus), it.label, it.color || '#4ade80');
        });
      } else if (gg.kind === 'custom') {
        ctx.save();
        ctx.beginPath(); ctx.rect(gx + 6, gy + 24, gw - 12, gh - 30); ctx.clip();
        gg.draw(ctx, this.s, gx + 6, gy + 24, gw - 12, gh - 30, C87Bus);
        ctx.restore();
      }
    });

    // -- // Bottom-Right Recessed Dwell Alarms Annunciator Bay
    const ar = bays.alarms;
    drawPlate(ctx, ar.x + 4, ar.y + 4, ar.w - 8, ar.h - 8, 'DWELL ALARMS', '#202624');
    const ws = this.warnings.slice().sort((a, b) => b.frac - a.frac).slice(0, 4);
    if (!ws.length) {
      drawLamp(ctx, ar.x + 24, ar.y + 52, this.phase === 'ACTIVE', this.phase === 'READY' ? 'STANDBY' : 'NOMINAL', '#4ade80');
      if (this.phase === 'READY') {
        drawBoldText(ctx, 'PRESS [ENTER]', ar.x + 20, ar.y + 82, 10, 255, { r: 250, g: 214, b: 86 });
        drawBoldText(ctx, 'TO ENGAGE', ar.x + 20, ar.y + 98, 10, 255, { r: 220, g: 234, b: 220 });
      }
    }
    ws.forEach((w, i) => {
      const yy = ar.y + 34 + i * 36;
      const hot = w.frac > 0.72;
      drawBoldText(ctx, String(w.label).slice(0, 17) + (w.left !== undefined ? ` ${Math.ceil(w.left)}s` : ''),
        ar.x + 14, yy, 9, 255, hot ? { r: 255, g: 162, b: 142 } : { r: 246, g: 216, b: 178 });
      ctx.fillStyle = '#120f10'; ctx.fillRect(ar.x + 14, yy + 14, ar.w - 28, 10);
      strokeRect(ctx, ar.x + 14, yy + 14, ar.w - 28, 10, 1, hot ? '#c84a3c' : '#4a5248');
      ctx.fillStyle = hot ? '#ff5442' : '#eba838';
      ctx.fillRect(ar.x + 15, yy + 15, Math.max(0, (ar.w - 30) * clamp(w.frac, 0, 1)), 8);
    });

    // -- // Bottom-Left Recessed Tactile Hardware Controls Rack
    const cr = bays.controls;
    const cs = this.visibleControls();
    this.controlRects = [];
    const padC = 6;
    const rows = cs.length > 5 ? 2 : 1;
    const cols = Math.max(1, Math.ceil(cs.length / rows));
    const cw = Math.floor((cr.w - padC * (cols + 1)) / cols);
    const ch = Math.floor((cr.h - padC * (rows + 1)) / rows);

    cs.forEach((c, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const r = { x: cr.x + padC + col * (cw + padC), y: cr.y + padC + row * (ch + padC), w: cw, h: ch };
      this.controlRects.push(r);
      const isFoc = i === this.focus && this.phase === 'ACTIVE';
      const en = this.ctrlEnabled(c);
      drawPlate(ctx, r.x, r.y, r.w, r.h, '', isFoc ? '#3c4a32' : '#283128');
      if (isFoc) strokeRect(ctx, r.x, r.y, r.w, r.h, 2, '#fad656');
      ctx.font = 'bold 10px "Courier New", Consolas, monospace';
      ctx.fillStyle = en ? '#edf2e2' : '#8c968c';
      ctx.fillText(String(c.label).slice(0, Math.floor((r.w - 14) / 6.2)), r.x + 8, r.y + 15);

      const v = this.ctrlValue(c);
      const cx = r.x + r.w * 0.5;
      const cy = r.y + (rows === 2 ? r.h * 0.56 : r.h * 0.53);
      if (c.type === 'toggle') {
        drawToggleSwitch(ctx, cx, cy, !!v, v ? (c.on || 'ON') : (c.off || 'OFF'));
      } else if (c.type === 'knob') {
        const f = clamp((v - c.min) / (c.max - c.min || 1), 0, 1);
        const txt = (c.signed && v > 0 ? '+' : '') + Number(v).toFixed(c.decimals !== undefined ? c.decimals : 1) + (c.unit ? ' ' + c.unit : '');
        drawRotaryKnob(ctx, cx, cy - 4, rows === 2 ? 15 : 26, f, txt, 9);
      } else if (c.type === 'wheel') {
        const f = clamp((v - c.min) / (c.max - c.min || 1), 0, 1);
        const txt = (c.signed && v > 0 ? '+' : '') + Number(v).toFixed(c.decimals !== undefined ? c.decimals : 1) + (c.unit ? ' ' + c.unit : '');
        drawTrimWheel(ctx, cx, cy - 2, Math.min(116, r.w - 22), f, txt);
      } else if (c.type === 'slider') {
        const f = clamp((v - c.min) / (c.max - c.min || 1), 0, 1);
        const txt = (c.signed && v > 0 ? '+' : '') + Number(v).toFixed(c.decimals !== undefined ? c.decimals : 1) + (c.unit ? ' ' + c.unit : '');
        drawBrassSlider(ctx, r.x + 12, cy - 4, r.w - 24, f, txt);
      } else if (c.type === 'select') {
        const idx = Math.max(0, c.options.indexOf(v));
        const lbl = (c.short && c.short[idx]) || String(v);
        drawRotaryKnob(ctx, cx, cy - 6, rows === 2 ? 13 : 20, c.options.length > 1 ? idx / (c.options.length - 1) : 0, lbl, Math.max(2, c.options.length));
      } else if (c.type === 'crank') {
        const maxV = c.id === 'turns' ? 30 : 1;
        const txt = c.format ? c.format(v) : String(v);
        drawCrankMini(ctx, cx, cy - 5, rows === 2 ? 14 : 24, clamp(Number(v) / maxV, 0, 1), txt);
      } else if (c.type === 'button') {
        const act = c.get && c.get(this.s);
        const bw = Math.min(118, r.w - 20), bh = rows === 2 ? 32 : 46;
        ctx.fillStyle = '#485048'; ctx.fillRect(cx - bw / 2 - 3, cy - bh / 2 - 3, bw + 6, bh + 6);
        strokeRect(ctx, cx - bw / 2 - 3, cy - bh / 2 - 3, bw + 6, bh + 6, 1.5, '#181e1a');
        ctx.fillStyle = act ? '#2a7644' : (c.color || '#a4362a');
        ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
        strokeRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 1.5, act ? '#7cf0a8' : '#fad656');
        ctx.font = 'bold 11px "Courier New", Consolas, monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
        const txt = c.valueText ? c.valueText(v, this.s) : (act ? (c.onText || 'ON') : (c.idleText || 'PRESS'));
        ctx.fillText(txt, cx, cy + 4);
        ctx.textAlign = 'left';
      }
      if (!en && c.why && this.phase === 'ACTIVE') {
        drawBoldText(ctx, `LOCK: ${c.why}`, r.x + 8, r.y + r.h - 14, 9, 255, { r: 255, g: 132, b: 108 });
      }
    });

    // -- // READY Briefing Card Overlay (covers controls cleanly until engaged)
    if (this.phase === 'READY') {
      ctx.fillStyle = 'rgba(10, 15, 19, 0.94)';
      ctx.fillRect(cr.x + 4, cr.y + 4, cr.w - 8, cr.h - 8);
      strokeRect(ctx, cr.x + 4, cr.y + 4, cr.w - 8, cr.h - 8, 2, '#f4c64e');
      drawBoldText(ctx, `${this.def.code} BRIEFING // ${this.def.short}`, cr.x + 16, cr.y + 14, 11, 255, { r: 250, g: 214, b: 86 });
      let by = cr.y + 38;
      for (const line of this.def.brief) {
        drawBoldText(ctx, line, cr.x + 16, by, 11, 255, { r: 224, g: 236, b: 224 });
        by += 21;
      }
      const bsr = { x: cr.x + Math.floor(cr.w / 2) - 144, y: cr.y + cr.h - 46, w: 288, h: 36 };
      this.startRect = bsr;
      ctx.fillStyle = '#9c2d24'; ctx.fillRect(bsr.x, bsr.y, bsr.w, bsr.h);
      strokeRect(ctx, bsr.x, bsr.y, bsr.w, bsr.h, 2, '#fad656');
      ctx.font = 'bold 14px "Courier New", Consolas, monospace';
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText('[ENTER] ENGAGE & DIAGNOSE', bsr.x + bsr.w / 2, bsr.y + 23);
      ctx.textAlign = 'left';
    }

    if (this.flashT > 0 && this.flash) {
      ctx.fillStyle = rgba(12, 30, 52, 238); ctx.fillRect(260, 74, 760, 30);
      strokeRect(ctx, 260, 74, 760, 30, 1.5, '#6ee2ff');
      drawBoldText(ctx, this.flash, 280, 82, 12, 255, { r: 216, g: 246, b: 255 });
    }
    if (this.failT > 0 && this.failMsg) {
      ctx.fillStyle = rgba(96, 18, 18, 242); ctx.fillRect(200, 68, 880, 38);
      strokeRect(ctx, 200, 68, 880, 38, 2, '#ff5c4e');
      drawBoldText(ctx, `FAILED: ${this.failMsg} — LEVEL RESET`, 220, 80, 13, 255, { r: 255, g: 222, b: 208 });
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
  // Soft recessed mounting shadow behind physical hardware unit
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(gx + 3, gy + 4, gw, gh);

  if (worldTex && worldTex.complete && worldTex.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(worldTex, gx, gy, gw, gh);
    ctx.imageSmoothingEnabled = true;
  } else {
    // Fallback olive steel housing while image loads
    ctx.fillStyle = 'rgba(62, 72, 54, 0.96)';
    ctx.fillRect(gx, gy, gw, gh);
  }

  // Subtle status LED jewel mounted on top-right corner of the physical rack
  const pulse = 0.5 + 0.5 * Math.sin(uiTime * 4.5 + pnum);
  const lx = gx + gw - 11, ly = gy + 11;
  ctx.fillStyle = '#181e1c';
  ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, 7); ctx.fill();
  ctx.fillStyle = solved ? '#4ade80' : rgba(255, Math.floor(148 + 80 * pulse), 64, 255);
  ctx.beginPath(); ctx.arc(lx, ly, 3.6, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath(); ctx.arc(lx - 1, ly - 1, 1.2, 0, 7); ctx.fill();

  // Subtle live electrical spark glint on unsolved machines (never obstructing hardware art)
  if (!solved && Math.sin(uiTime * 19 + pnum * 3.1) > 0.92) {
    const sx = gx + 18 + ((pnum * 29) % Math.max(24, gw - 36));
    const sy = gy + 18 + ((pnum * 37) % Math.max(24, gh - 36));
    drawLine(ctx, sx, sy, sx + 7, sy - 6, 1.5, '#ffe066');
    drawLine(ctx, sx, sy, sx - 6, sy + 5, 1.5, '#9ce8ff');
  }

  // Calm steady green hairline frame (matches door lock / black box aesthetic)
  const borderCol = solved
    ? 'rgba(84, 232, 138, 0.85)'
    : isNear
      ? 'rgba(156, 252, 190, 0.98)'
      : 'rgba(72, 186, 114, 0.65)';
  strokeRect(ctx, gx, gy, gw, gh, isNear ? 2.5 : 1.5, borderCol);

  // Stenciled olive-steel F0X nameplate tab perched cleanly above machine
  ctx.fillStyle = 'rgba(18, 24, 22, 0.94)';
  ctx.fillRect(gx + 2, gy - 16, 42, 15);
  strokeRect(ctx, gx + 2, gy - 16, 42, 15, 1, isNear ? '#fad656' : '#5e6d56');
  drawBoldText(ctx, `F${String(pnum).padStart(2, '0')}`, gx + 9, gy - 13, 10, 255,
    solved ? { r: 104, g: 240, b: 148 } : { r: 246, g: 224, b: 122 });
  ctx.restore();
}
