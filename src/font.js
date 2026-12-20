// =====================================================================================
// # FONT & RETRO UI PRIMITIVES (web/src/font.js)
//   WHAT : Zero-asset bitmap fonts (4x5 pixel & 5x7 bold stencil) plus riveted military
//          panel borders, crisp 1-px aligned strokes, and monospace text helpers.
//   WHY  : Keeps every text label, HUD number, and equipment frame razor-sharp at
//          1280x720 logical resolution without external font files or blurry anti-aliasing.
// =====================================================================================

// -------------------------------------------------------------------------------------
// ## COLOR HELPERS — rgba() & hexCol()
//   WHAT : Convert integer (r,g,b,a) channels (0..255) into CSS `rgba(...)` strings.
//   USES : Called by every text, border, and panel renderer in src/, blocks/, blueprints/.
//   WHY  : Lets the game store colors as plain `{r,g,b,a}` structs (matching the C++
//          port) while Canvas 2D expects CSS color strings with 0..1 normalized alpha.
//   HOW  : Bitwise-OR truncates RGB to integers, clamps alpha to [0..255], divides by 255.
// -------------------------------------------------------------------------------------
export function rgba(r, g, b, a = 255) {
  return `rgba(${r | 0},${g | 0},${b | 0},${Math.max(0, Math.min(255, a | 0)) / 255})`;
}

export function hexCol(c, alphaOverride) {
  const a = alphaOverride !== undefined ? alphaOverride : (c.a !== undefined ? c.a : 255);
  return rgba(c.r, c.g, c.b, a);
}

// -------------------------------------------------------------------------------------
// ## BITMAP GLYPH TABLES — GLYPHS_4X5 & GLYPHS_5X7
//   WHAT : Bitmask dictionaries encoding each ASCII character as 5 rows (4 bits wide)
//          or 7 rows (5 bits wide).
//   USED : Read by drawPixelText() (4x5 compact HUD) and drawRetroBoldText() (5x7 titles).
//   WHY  : Guarantees pixel-perfect retro typography with zero font-loading flicker on
//          any OS/browser (Windows, Linux, macOS, mobile).
// -------------------------------------------------------------------------------------
const GLYPHS_4X5 = {
  ' ': [0, 0, 0, 0, 0],
  A: [0b0110, 0b1001, 0b1111, 0b1001, 0b1001],
  B: [0b1110, 0b1001, 0b1110, 0b1001, 0b1110],
  C: [0b0111, 0b1000, 0b1000, 0b1000, 0b0111],
  D: [0b1110, 0b1001, 0b1001, 0b1001, 0b1110],
  E: [0b1111, 0b1000, 0b1110, 0b1000, 0b1111],
  F: [0b1111, 0b1000, 0b1110, 0b1000, 0b1000],
  G: [0b0111, 0b1000, 0b1011, 0b1001, 0b0111],
  H: [0b1001, 0b1001, 0b1111, 0b1001, 0b1001],
  I: [0b1110, 0b0100, 0b0100, 0b0100, 0b1110],
  J: [0b0011, 0b0001, 0b0001, 0b1001, 0b0110],
  K: [0b1001, 0b1010, 0b1100, 0b1010, 0b1001],
  L: [0b1000, 0b1000, 0b1000, 0b1000, 0b1111],
  M: [0b1001, 0b1111, 0b1111, 0b1001, 0b1001],
  N: [0b1001, 0b1101, 0b1011, 0b1001, 0b1001],
  O: [0b0110, 0b1001, 0b1001, 0b1001, 0b0110],
  P: [0b1110, 0b1001, 0b1110, 0b1000, 0b1000],
  Q: [0b0110, 0b1001, 0b1001, 0b1011, 0b0111],
  R: [0b1110, 0b1001, 0b1110, 0b1010, 0b1001],
  S: [0b0111, 0b1000, 0b0110, 0b0001, 0b1110],
  T: [0b1111, 0b0100, 0b0100, 0b0100, 0b0100],
  U: [0b1001, 0b1001, 0b1001, 0b1001, 0b0110],
  V: [0b1001, 0b1001, 0b1001, 0b0110, 0b0110],
  W: [0b1001, 0b1001, 0b1111, 0b1111, 0b1001],
  X: [0b1001, 0b0110, 0b0110, 0b0110, 0b1001],
  Y: [0b1001, 0b1001, 0b0110, 0b0100, 0b0100],
  Z: [0b1111, 0b0010, 0b0100, 0b1000, 0b1111],
  '0': [0b0110, 0b1011, 0b1101, 0b1001, 0b0110],
  '1': [0b0100, 0b1100, 0b0100, 0b0100, 0b1110],
  '2': [0b1110, 0b0001, 0b0110, 0b1000, 0b1111],
  '3': [0b1110, 0b0001, 0b0110, 0b0001, 0b1110],
  '4': [0b1001, 0b1001, 0b1111, 0b0001, 0b0001],
  '5': [0b1111, 0b1000, 0b1110, 0b0001, 0b1110],
  '6': [0b0111, 0b1000, 0b1110, 0b1001, 0b0110],
  '7': [0b1111, 0b0001, 0b0010, 0b0100, 0b0100],
  '8': [0b0110, 0b1001, 0b0110, 0b1001, 0b0110],
  '9': [0b0110, 0b1001, 0b0111, 0b0001, 0b1110],
  '.': [0, 0, 0, 0, 0b0100],
  ',': [0, 0, 0, 0b0100, 0b1000],
  ':': [0, 0b0100, 0, 0b0100, 0],
  ';': [0, 0b0100, 0, 0b0100, 0b1000],
  '!': [0b0100, 0b0100, 0b0100, 0, 0b0100],
  '?': [0b1110, 0b0001, 0b0110, 0, 0b0100],
  '-': [0, 0, 0b1110, 0, 0],
  '+': [0, 0b0100, 0b1110, 0b0100, 0],
  '=': [0, 0b1110, 0, 0b1110, 0],
  '/': [0b0001, 0b0010, 0b0100, 0b1000, 0],
  "'": [0b0100, 0b0100, 0, 0, 0],
  '[': [0b0110, 0b0100, 0b0100, 0b0100, 0b0110],
  ']': [0b0110, 0b0010, 0b0010, 0b0010, 0b0110],
  '(': [0b0010, 0b0100, 0b0100, 0b0100, 0b0010],
  ')': [0b0100, 0b0010, 0b0010, 0b0010, 0b0100],
  '&': [0b0110, 0b1001, 0b0110, 0b1010, 0b0101],
  '|': [0b0100, 0b0100, 0b0100, 0b0100, 0b0100],
  '<': [0b0010, 0b0100, 0b1000, 0b0100, 0b0010],
  '>': [0b1000, 0b0100, 0b0010, 0b0100, 0b1000],
  '%': [0b1001, 0b0010, 0b0100, 0b1001, 0],
  '*': [0b1001, 0b0110, 0b1111, 0b0110, 0b1001],
  '_': [0, 0, 0, 0, 0b1111],
};

const GLYPHS_5X7 = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b10010, 0b10010, 0b01100],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
  '(': [0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010],
  ')': [0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000],
  "'": [0b00100, 0b00100, 0b01000, 0, 0, 0, 0],
  '/': [0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000],
  '-': [0, 0, 0, 0b11111, 0, 0, 0],
  ':': [0, 0b00100, 0, 0, 0, 0b00100, 0],
};

// -------------------------------------------------------------------------------------
// ## drawPixelText() — COMPACT 4x5 BITMAP TEXT (HUD, PROMPTS, TICKERS)
//   WHAT : Renders uppercase text at (x, y) using GLYPHS_4X5 with an optional 1-px shadow.
//   USES : GLYPHS_4X5, hexCol(), rgba(), ctx.fillRect().
//   WHY  : Compact 5*scale advance width packs telemetry cleanly inside narrow HUD boxes.
//   HOW  : For each character, iterates 5 rows × 4 bits testing mask (8 >> bit); draws
//          a dark ink drop shadow first (if enabled), then the foreground pixel square.
// -------------------------------------------------------------------------------------
export function drawPixelText(ctx, str, x, y, col, scale = 2, shadow = true) {
  let cx = x | 0;
  let cy = y | 0;
  const colStr = typeof col === 'string' ? col : hexCol(col);
  const alpha = typeof col === 'string' ? 255 : (col.a !== undefined ? col.a : 255);
  const inkStr = rgba(9, 11, 14, alpha);
  const s = String(str).toUpperCase();

  for (let idx = 0; idx < s.length; idx++) {
    const ch = s[idx];
    if (ch === '\n') {
      cx = x | 0;
      cy += 7 * scale;
      continue;
    }
    const g = GLYPHS_4X5[ch] || GLYPHS_4X5[' '];
    for (let row = 0; row < 5; row++) {
      const bits = g[row];
      if (!bits) continue;
      for (let bit = 0; bit < 4; bit++) {
        if (bits & (8 >> bit)) {
          const px = cx + bit * scale;
          const py = cy + row * scale;
          if (shadow) {
            ctx.fillStyle = inkStr;
            ctx.fillRect(px + scale, py + scale, scale, scale);
          }
          ctx.fillStyle = colStr;
          ctx.fillRect(px, py, scale, scale);
        }
      }
    }
    cx += 5 * scale;
  }
}

// -------------------------------------------------------------------------------------
// ## retroBoldWidth() & drawRetroBoldText() — 5x7 STENCIL TITLE TEXT
//   WHAT : Measures pixel width and renders bold 5x7 military stencil titles (e.g.,
//          "THE HUMP" intro banner and console headers).
//   USES : GLYPHS_5X7, hexCol(), rgba(), ctx.fillRect().
//   WHY  : Thicker 5x7 glyphs with 1-px ink offset remain legible over busy backgrounds.
//   HOW  : Width = (len * 6 - 1) * pxScale (5 glyph cols + 1 spacer col, minus trailing).
//          Centering uses `x = centerX - retroBoldWidth(str, scale) / 2`.
// -------------------------------------------------------------------------------------
export function retroBoldWidth(str, pxScale = 2) {
  if (!str) return 0;
  return (str.length * 6 - 1) * pxScale;
}

export function drawRetroBoldText(ctx, str, x, y, col, pxScale = 2, outline = true) {
  let cx = x | 0;
  let cy = y | 0;
  const colStr = typeof col === 'string' ? col : hexCol(col);
  const alpha = typeof col === 'string' ? 255 : (col.a !== undefined ? col.a : 255);
  const inkStr = rgba(9, 12, 15, alpha);
  const s = String(str).toUpperCase();

  for (let idx = 0; idx < s.length; idx++) {
    const ch = s[idx];
    if (ch === '\n') {
      cx = x | 0;
      cy += 9 * pxScale;
      continue;
    }
    const g = GLYPHS_5X7[ch] || GLYPHS_5X7[' '];
    for (let row = 0; row < 7; row++) {
      const bits = g[row];
      if (!bits) continue;
      for (let bit = 0; bit < 5; bit++) {
        if (bits & (16 >> bit)) {
          const px = cx + bit * pxScale;
          const py = cy + row * pxScale;
          if (outline) {
            ctx.fillStyle = inkStr;
            ctx.fillRect(px + pxScale, py + pxScale, pxScale, pxScale);
          }
          ctx.fillStyle = colStr;
          ctx.fillRect(px, py, pxScale, pxScale);
        }
      }
    }
    cx += 6 * pxScale;
  }
}

// -------------------------------------------------------------------------------------
// ## drawRivetedFrame() — OLIVE-STEEL MILITARY CONSOLE BEZEL
//   WHAT : Draws the signature C-87 door-lock outer frame (bevelled olive steel with
//          dark ink outline, top highlight, bottom shadow, slate interior, 4 corner rivets).
//   USES : rgba(), ctx.fillRect().
//   WHY  : Shared across Door Lock, Black Box, and all 10 F01-F10 portal consoles so
//          every zoomed instrument looks physically part of the same aircraft fuselage.
//   HOW  : Layers nested rectangles from outer ink border inward, then stamps 2x2 rivets.
// -------------------------------------------------------------------------------------
export function drawRivetedFrame(ctx, x, y, w, h, a = 255) {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const ink = rgba(14, 18, 21, a);
  const oliveMid = rgba(88, 100, 88, a);
  const oliveHi = rgba(124, 132, 110, a);
  const oliveDark = rgba(52, 60, 49, a);
  const slate = rgba(24, 34, 41, a);

  ctx.fillStyle = ink;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = oliveMid;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = oliveHi;
  ctx.fillRect(x + 2, y + 2, w - 4, 2);
  ctx.fillStyle = oliveDark;
  ctx.fillRect(x + 2, y + h - 4, w - 4, 2);
  ctx.fillStyle = ink;
  ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
  ctx.fillStyle = slate;
  ctx.fillRect(x + 6, y + 6, w - 12, h - 12);

  const rx = [x + 3, x + w - 5, x + 3, x + w - 5];
  const ry = [y + 3, y + 3, y + h - 5, y + h - 5];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = rgba(34, 40, 36, a);
    ctx.fillRect(rx[i], ry[i], 2, 2);
    ctx.fillStyle = rgba(154, 162, 144, a);
    ctx.fillRect(rx[i], ry[i], 1, 1);
  }
}

// -------------------------------------------------------------------------------------
// ## drawBoldText() & measureMonoWidth() — MONOSPACE INSTRUMENT LABELS
//   WHAT : Draws crisp bold Courier/Consolas text with a +2,+2 dark drop shadow and
//          measures rendered width for alignment/clipping.
//   USES : rgba(), ctx.font, ctx.fillText(), ctx.measureText().
//   WHY  : Better readability than 4x5 bitmaps for dense numeric engineering readouts.
//   HOW  : Saves/restores canvas state so font/align changes never leak to caller code.
// -------------------------------------------------------------------------------------
export function drawBoldText(ctx, text, x, y, fontSize, a = 255, tint = { r: 246, g: 244, b: 232 }) {
  ctx.save();
  ctx.font = `bold ${Math.round(fontSize)}px "Courier New", Consolas, monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = rgba(14, 18, 22, a);
  ctx.fillText(text, Math.round(x) + 2, Math.round(y) + 2);
  ctx.fillStyle = typeof tint === 'string' ? tint : rgba(tint.r, tint.g, tint.b, a);
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}

export function measureMonoWidth(ctx, text, fontSize) {
  ctx.save();
  ctx.font = `bold ${Math.round(fontSize)}px "Courier New", Consolas, monospace`;
  const w = ctx.measureText(text).width;
  ctx.restore();
  return w;
}

// -------------------------------------------------------------------------------------
// ## strokeRect() & drawLine() — HALF-PIXEL ALIGNED STROKES
//   WHAT : Safe stroked rectangle and segment helpers accepting CSS strings or `{r,g,b}`.
//   USES : hexCol(), ctx.strokeRect(), ctx.beginPath()/moveTo()/lineTo()/stroke().
//   WHY  : Adding +0.5 px places 1-px strokes on exact pixel centers instead of blurring
//          across two adjacent rows/columns on Canvas 2D.
// -------------------------------------------------------------------------------------
export function strokeRect(ctx, x, y, w, h, lineWidth, color) {
  ctx.save();
  ctx.strokeStyle = typeof color === 'string' ? color : hexCol(color);
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
  ctx.restore();
}

export function drawLine(ctx, x1, y1, x2, y2, lineWidth, color) {
  ctx.save();
  ctx.strokeStyle = typeof color === 'string' ? color : hexCol(color);
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}
