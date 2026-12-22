// =====================================================================================
// # BLUEPRINT API & USAAF CYANOTYPE VECTOR VIEWER (web/blueprints/blueprint_api.js)
//   Loads the crisp cyanotype vector schematics (assets/blueprints/F01..F10.svg & FX.svg)
//   with interactive Pan, Zoom, Master Toggle [Q/E], and step-by-step operating solution!
// =====================================================================================

import { drawPixelText, drawRetroBoldText, drawBoldText, drawRivetedFrame, strokeRect, drawLine, rgba } from '../core/font.js';

export const BlueprintStatus = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
};

export const BlueprintUI = {
  drawPixelText,
  drawRetroBoldText,
  drawBoldText,
  drawRivetedFrame,
  strokeRect,
  drawLine,
  rgba,
};

// -------------------------------------------------------------------------------------
// ## getSvgImage() — LAZY IN-MEMORY SVG IMAGE CACHE
//   WHAT : Creates one `Image` element per SVG path (`F01..F10.svg` / `FX.svg`) and caches
//          it in a `Map` so reopening or switching sheets never re-downloads from GitHub.
//   USES : `new Image()` with `decoding = 'async'`.
//   WHY  : Vector SVGs are only ~20 KB each and stay infinitely crisp when zoomed 4.5x.
// -------------------------------------------------------------------------------------
const svgCache = new Map();
function getSvgImage(relPath) {
  if (!svgCache.has(relPath)) {
    const img = new Image();
    img.decoding = 'async';
    img.src = relPath;
    svgCache.set(relPath, img);
  }
  return svgCache.get(relPath);
}

// Legacy bridge alias kept for safe fallback compatibility
export function drawDefaultBlueprintBridge(ctx, g, input, fileHint, summary) {
  const num = g.problemNumber || 1;
  const viewer = new C87SvgBlueprintViewer(num, summary, []);
  return viewer.updateAndDraw(ctx, g, input);
}

// -------------------------------------------------------------------------------------
// ## C87SvgBlueprintViewer — INTERACTIVE PAN / ZOOM CYANOTYPE VIEWER
//   WHAT : Displays both the emergency's detailed vector schematic (`assets/blueprints/FXX.svg`)
//          and the Master C-87 Cutaway (`assets/blueprints/FX.svg`), toggled with `[Q/E]`,
//          alongside a two-line verified field procedure cheat-sheet from `F01..F10.txt`.
//   USES : `getSvgImage()`, `drawBoldText()`, `strokeRect()`, `ctx.clip()` viewport crop.
//   HOW  : Clamps `(px, py)` pan offsets to `(dw - vw) / (2 * scale)` so users can never
//          drag the blueprint sheet off-screen while zooming between `1.0x` and `4.5x`.
// -------------------------------------------------------------------------------------
export class C87SvgBlueprintViewer {
  constructor(num, specTitle, steps = []) {
    this.num = num;
    this.code = `F${String(num).padStart(2, '0')}`;
    this.specTitle = specTitle;
    this.steps = steps;
    this.sheets = [
      { key: this.code, path: `level/f${String(this.num).padStart(2, '0')}/${this.code}.svg`, label: `${this.code} SCHEMATIC` },
      { key: 'FX', path: 'level/FX.svg', label: 'MASTER C-87 CUTAWAY (FX)' },
    ];
    this.reset();
  }

  reset() {
    this.sheetIdx = 0;
    this.zoom = 1.0;
    this.px = 0;
    this.py = 0;
    this.dragging = false;
    this.lastMouse = null;
    this.tabRects = [];
    // Pre-warm image load
    getSvgImage(this.sheets[0].path);
    getSvgImage(this.sheets[1].path);
  }

  fit() {
    this.zoom = 1.0;
    this.px = 0;
    this.py = 0;
  }

  updateAndDraw(ctx, g, input) {
    const dt = Math.min(0.05, g.dt || 1 / 60);
    if (input.justPressed('Escape') || (g.elapsed >= 0.12 && (input.justPressed('Tab') || input.justPressed('Backspace')))) {
      return BlueprintStatus.CLOSED;
    }

    // Sheet switching [Q/E] or click sheet tab
    if (input.justPressed('KeyQ') || input.justPressed('KeyE')) {
      this.sheetIdx = (this.sheetIdx + 1) % this.sheets.length;
      this.fit();
    }
    if (input.mouseClicked && this.tabRects.length) {
      const ti = this.tabRects.findIndex((r) => input.mouse.x >= r.x && input.mouse.x <= r.x + r.w && input.mouse.y >= r.y && input.mouse.y <= r.y + r.h);
      if (ti >= 0) { this.sheetIdx = ti; this.fit(); }
    }

    // Zoom (+/- / wheel) and Reset (Digit0)
    let dz = input.wheel ? input.wheel * 0.25 : 0;
    if (input.justPressed('Equal') || input.justPressed('NumpadAdd')) dz += 0.45;
    if (input.justPressed('Minus') || input.justPressed('NumpadSubtract')) dz -= 0.45;
    if (input.justPressed('Digit0')) this.fit();
    if (dz !== 0) this.zoom = Math.max(1.0, Math.min(4.5, this.zoom + dz));

    // Pan (Arrow keys or drag)
    const panSpd = 520 / this.zoom;
    if (input.isDown('ArrowLeft') || input.isDown('KeyA')) this.px -= panSpd * dt;
    if (input.isDown('ArrowRight') || input.isDown('KeyD')) this.px += panSpd * dt;
    if (input.isDown('ArrowUp') || input.isDown('KeyW')) this.py -= panSpd * dt;
    if (input.isDown('ArrowDown') || input.isDown('KeyS')) this.py += panSpd * dt;

    if (input.mouseDown) {
      if (this.dragging && this.lastMouse) {
        this.px -= (input.mouse.x - this.lastMouse.x) / this.zoom;
        this.py -= (input.mouse.y - this.lastMouse.y) / this.zoom;
      }
      this.dragging = true;
      this.lastMouse = { x: input.mouse.x, y: input.mouse.y };
    } else {
      this.dragging = false;
      this.lastMouse = null;
    }

    this.draw(ctx, g);
    return BlueprintStatus.OPEN;
  }

  draw(ctx, g) {
    ctx.fillStyle = rgba(4, 12, 24, 210);
    ctx.fillRect(0, 0, 1280, 720);

    const rx = 32, ry = 20, rw = 1216, rh = 680;
    ctx.fillStyle = rgba(9, 32, 66, 250);
    ctx.fillRect(rx, ry, rw, rh);
    strokeRect(ctx, rx, ry, rw, rh, 3, rgba(146, 218, 255, 255));

    // Header + Sheet Tabs
    drawBoldText(ctx, `C-87 TECHNICAL ARCHIVE // ${this.code} — ${this.specTitle}`, rx + 16, ry + 12, 14, 255, { r: 236, g: 248, b: 255 });
    drawBoldText(ctx, `ZOOM ${this.zoom.toFixed(1)}x`, rx + rw - 110, ry + 12, 13, 255, { r: 124, g: 214, b: 255 });

    this.tabRects = [];
    this.sheets.forEach((sh, i) => {
      const tr = { x: rx + 16 + i * 238, y: ry + 34, w: 228, h: 24 };
      this.tabRects.push(tr);
      const sel = i === this.sheetIdx;
      ctx.fillStyle = sel ? '#245d96' : '#122c4d';
      ctx.fillRect(tr.x, tr.y, tr.w, tr.h);
      strokeRect(ctx, tr.x, tr.y, tr.w, tr.h, 1.5, sel ? '#fad656' : '#4a88bd');
      drawBoldText(ctx, `[Q/E] ${sh.label}`, tr.x + 10, tr.y + 5, 11, 255, sel ? { r: 255, g: 238, b: 160 } : { r: 186, g: 222, b: 248 });
    });

    // Vector SVG Viewport
    const vx = rx + 16, vy = ry + 64, vw = rw - 32, vh = rh - 168;
    ctx.fillStyle = '#071933';
    ctx.fillRect(vx, vy, vw, vh);
    const img = getSvgImage(this.sheets[this.sheetIdx].path);
    if (img.complete && img.naturalWidth > 0) {
      const fit = Math.min(vw / img.naturalWidth, vh / img.naturalHeight);
      const sc = fit * this.zoom;
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      const maxX = Math.max(0, (dw - vw) / (2 * sc));
      const maxY = Math.max(0, (dh - vh) / (2 * sc));
      this.px = Math.max(-maxX, Math.min(maxX, this.px));
      this.py = Math.max(-maxY, Math.min(maxY, this.py));

      ctx.save();
      ctx.beginPath(); ctx.rect(vx, vy, vw, vh); ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, vx + vw / 2 - dw / 2 - this.px * sc, vy + vh / 2 - dh / 2 - this.py * sc, dw, dh);
      ctx.restore();
    } else {
      drawBoldText(ctx, `LOADING ${this.sheets[this.sheetIdx].path}...`, vx + vw / 2 - 120, vy + vh / 2, 16, 255, { r: 124, g: 214, b: 255 });
    }
    strokeRect(ctx, vx, vy, vw, vh, 1.5, rgba(120, 200, 248, 220));

    // Verified Solution Procedure Box at Bottom
    const bx = rx + 16, by = vy + vh + 8, bw = rw - 32, bh = 66;
    ctx.fillStyle = 'rgba(6, 22, 46, 245)';
    ctx.fillRect(bx, by, bw, bh);
    strokeRect(ctx, bx, by, bw, bh, 1.5, '#6ec4f2');
    drawBoldText(ctx, `VERIFIED FIELD PROCEDURE (${this.code}):`, bx + 12, by + 6, 12, 255, { r: 250, g: 214, b: 86 });
    this.steps.slice(0, 2).forEach((ln, idx) => {
      drawBoldText(ctx, ln, bx + 12, by + 25 + idx * 18, 12, 255, { r: 216, g: 242, b: 255 });
    });

    drawBoldText(ctx, '[Q/E] SHEET   [ARROWS / DRAG] PAN   [WHEEL / + -] ZOOM   [0] FIT   [TAB / ESC] CLOSE',
      rx + 16, ry + rh - 22, 12, 255, { r: 255, g: 238, b: 160 });
  }
}
