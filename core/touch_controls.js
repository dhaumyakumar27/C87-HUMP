// =====================================================================================
// # TOUCH / MOBILE D-PAD & PS4 DIAMOND CONTROLS (web/core/touch_controls.js)
//   WHAT : Renders weathered WW2 olive-steel virtual controls in both bottom corners
//          of the 1280×720 canvas for smartphones & tablets, with multi-touch support:
//            - Bottom-left : Arrow D-pad (ONLY ▲ ▼ ◄ ► symbols, zero text labels)
//            - Bottom-right: PS4 diamond (ONLY △ ○ ✕ □ symbols, zero text labels)
//              △ -> Enter   |   ○ -> Backspace   |   ✕ -> Space   |   □ -> Tab
//   WHY  : Blends natively with the C-87 aesthetic and highlights contextual buttons
//          with a dull-yellow rim when standing near equipment, doors, ladders, or
//          delivered blueprints.
// =====================================================================================

import { strokeRect, rgba } from './font.js';

// Logical 1280×720 coordinates leaving wide unobstructed center (196..1084) for HUD/prompts.
const DPAD_CX = 100;
const DPAD_CY = 616;
const DPAD_R = 74;

const PS_CX = 1178;
const PS_CY = 616;
const PS_OFF = 48;
const PS_BTN_R = 24;

const PS_BUTTONS = [
  { id: 'tri', code: 'Enter',     cx: PS_CX,          cy: PS_CY - PS_OFF, symbol: 'triangle' },
  { id: 'cir', code: 'Backspace', cx: PS_CX + PS_OFF, cy: PS_CY,          symbol: 'circle'   },
  { id: 'crs', code: 'Space',     cx: PS_CX,          cy: PS_CY + PS_OFF, symbol: 'cross'    },
  { id: 'sqr', code: 'Tab',       cx: PS_CX - PS_OFF, cy: PS_CY,          symbol: 'square'   },
];

// Dull-yellow contextual border highlight palette matching weathered brass aircraft paint.
const HI_BORDER = 'rgba(212, 184, 82, 0.94)';
const HI_GLOW = 'rgba(212, 184, 82, 0.24)';

export class TouchControlsOverlay {
  constructor(canvas, input) {
    this.canvas = canvas;
    this.input = input;
    // Active pointerId -> Set of virtual key codes currently pressed by that finger/mouse
    this.pointers = new Map();
    // Ref count per key code so two fingers overlapping won't prematurely release a key
    this.virtualHeld = new Map();
    this._bindEvents();
  }

  _toCanvas(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left) * (1280 / Math.max(1, r.width)),
      y: (clientY - r.top) * (720 / Math.max(1, r.height)),
    };
  }

  hitTest(x, y) {
    const codes = new Set();

    // Left D-pad (supports cardinal directions + crisp diagonal corners)
    const dx = x - DPAD_CX;
    const dy = y - DPAD_CY;
    const dist = Math.hypot(dx, dy);
    if (dist <= DPAD_R + 14 && dist >= 10) {
      const dead = 18;
      if (dy < -dead && Math.abs(dy) >= Math.abs(dx) * 0.42) codes.add('ArrowUp');
      if (dy > dead && Math.abs(dy) >= Math.abs(dx) * 0.42) codes.add('ArrowDown');
      if (dx < -dead && Math.abs(dx) >= Math.abs(dy) * 0.42) codes.add('ArrowLeft');
      if (dx > dead && Math.abs(dx) >= Math.abs(dy) * 0.42) codes.add('ArrowRight');
    }

    // Right PS4 diamond buttons
    for (const b of PS_BUTTONS) {
      if (Math.hypot(x - b.cx, y - b.cy) <= PS_BTN_R + 10) {
        codes.add(b.code);
      }
    }
    return codes;
  }

  // Returns true if pointer hit a virtual control pad (caller can skip world click/drag).
  isOverPad(x, y) {
    if (Math.hypot(x - DPAD_CX, y - DPAD_CY) <= DPAD_R + 14) return true;
    return PS_BUTTONS.some((b) => Math.hypot(x - b.cx, y - b.cy) <= PS_BTN_R + 10);
  }

  _applyPointerCodes(pid, nextCodes) {
    const prev = this.pointers.get(pid) || new Set();
    // Release codes no longer under this pointer
    for (const code of prev) {
      if (!nextCodes.has(code)) {
        const cnt = (this.virtualHeld.get(code) || 1) - 1;
        if (cnt <= 0) {
          this.virtualHeld.delete(code);
          this.input.down.delete(code);
        } else {
          this.virtualHeld.set(code, cnt);
        }
      }
    }
    // Press newly entered codes under this pointer
    for (const code of nextCodes) {
      if (!prev.has(code)) {
        const cnt = this.virtualHeld.get(code) || 0;
        this.virtualHeld.set(code, cnt + 1);
        this.input.down.add(code);
        if (cnt === 0) this.input.pressed.add(code);
      }
    }
    if (nextCodes.size > 0) this.pointers.set(pid, nextCodes);
    else this.pointers.delete(pid);
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      const p = this._toCanvas(e.clientX, e.clientY);
      const codes = this.hitTest(p.x, p.y);
      if (codes.size > 0) {
        if (this.input._onUnlock) this.input._onUnlock();
        this._applyPointerCodes(e.pointerId, codes);
        // Prevent synthetic canvas drag/scrub while pressing D-pad/PS4 buttons
        this.input.mouseDown = false;
        this.input.mouseClicked = false;
        e.stopPropagation();
        e.preventDefault();
      }
    }, { capture: true });

    window.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this._toCanvas(e.clientX, e.clientY);
      const codes = this.hitTest(p.x, p.y);
      this._applyPointerCodes(e.pointerId, codes);
    });

    const onUp = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this._applyPointerCodes(e.pointerId, new Set());
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', () => {
      for (const pid of Array.from(this.pointers.keys())) {
        this._applyPointerCodes(pid, new Set());
      }
    });
  }

  isHeld(code) {
    return (this.virtualHeld.get(code) || 0) > 0;
  }

  _drawArrowGlyph(ctx, cx, cy, dir, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (dir === 'up') {
      ctx.moveTo(cx, cy - 8); ctx.lineTo(cx - 8, cy + 6); ctx.lineTo(cx + 8, cy + 6);
    } else if (dir === 'down') {
      ctx.moveTo(cx, cy + 8); ctx.lineTo(cx - 8, cy - 6); ctx.lineTo(cx + 8, cy - 6);
    } else if (dir === 'left') {
      ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 6, cy - 8); ctx.lineTo(cx + 6, cy + 8);
    } else {
      ctx.moveTo(cx + 8, cy); ctx.lineTo(cx - 6, cy - 8); ctx.lineTo(cx - 6, cy + 8);
    }
    ctx.closePath();
    ctx.fill();
  }

  _drawPsSymbol(ctx, cx, cy, symbol, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (symbol === 'triangle') {
      ctx.moveTo(cx, cy - 8.5); ctx.lineTo(cx + 8.5, cy + 6.5); ctx.lineTo(cx - 8.5, cy + 6.5); ctx.closePath();
    } else if (symbol === 'circle') {
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    } else if (symbol === 'cross') {
      ctx.moveTo(cx - 7, cy - 7); ctx.lineTo(cx + 7, cy + 7);
      ctx.moveTo(cx + 7, cy - 7); ctx.lineTo(cx - 7, cy + 7);
    } else if (symbol === 'square') {
      ctx.rect(cx - 7, cy - 7, 14, 14);
    }
    ctx.stroke();
  }

  // `hints` = { enter: bool, up: bool, down: bool, tab: bool, space: bool, back: bool }
  draw(ctx, hints = {}) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;

    // -------------------------------------------------------------------------------
    // 1. LEFT BOTTOM: WEATHERSHIELD OLIVE-STEEL ARROW D-PAD (NO TEXT)
    // -------------------------------------------------------------------------------
    ctx.fillStyle = 'rgba(18, 23, 19, 0.72)';
    ctx.beginPath(); ctx.arc(DPAD_CX, DPAD_CY, DPAD_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(104, 114, 88, 0.78)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner recessed directional ring
    ctx.fillStyle = 'rgba(28, 34, 28, 0.85)';
    ctx.beginPath(); ctx.arc(DPAD_CX, DPAD_CY, DPAD_R - 8, 0, Math.PI * 2); ctx.fill();

    // Cross-arm plates
    const armDefs = [
      { dir: 'up',    code: 'ArrowUp',    x: DPAD_CX - 21, y: DPAD_CY - 62, w: 42, h: 42, gx: DPAD_CX,      gy: DPAD_CY - 42, hi: !!hints.up },
      { dir: 'down',  code: 'ArrowDown',  x: DPAD_CX - 21, y: DPAD_CY + 20, w: 42, h: 42, gx: DPAD_CX,      gy: DPAD_CY + 42, hi: !!hints.down },
      { dir: 'left',  code: 'ArrowLeft',  x: DPAD_CX - 62, y: DPAD_CY - 21, w: 42, h: 42, gx: DPAD_CX - 42, gy: DPAD_CY,      hi: false },
      { dir: 'right', code: 'ArrowRight', x: DPAD_CX + 20, y: DPAD_CY - 21, w: 42, h: 42, gx: DPAD_CX + 42, gy: DPAD_CY,      hi: false },
    ];
    for (const a of armDefs) {
      const held = this.isHeld(a.code) || this.input.isDown(a.code);
      if (a.hi) {
        ctx.fillStyle = HI_GLOW;
        ctx.fillRect(a.x - 2, a.y - 2, a.w + 4, a.h + 4);
      }
      ctx.fillStyle = held ? 'rgba(66, 74, 54, 0.94)' : 'rgba(40, 47, 38, 0.92)';
      ctx.fillRect(a.x, a.y, a.w, a.h);
      strokeRect(ctx, a.x, a.y, a.w, a.h, a.hi ? 2.5 : 1.5, a.hi ? HI_BORDER : rgba(108, 118, 92, 210));
      const glyphCol = held ? '#f6e7a8' : (a.hi ? '#e6cf74' : '#c6ceb8');
      this._drawArrowGlyph(ctx, a.gx, a.gy, a.dir, glyphCol);
    }
    // Center pivot cap
    ctx.fillStyle = 'rgba(26, 31, 25, 0.95)';
    ctx.beginPath(); ctx.arc(DPAD_CX, DPAD_CY, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(92, 102, 78, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // -------------------------------------------------------------------------------
    // 2. RIGHT BOTTOM: WEATHERSHIELD PS4 DIAMOND PAD (NO TEXT)
    //    △ = Enter   |   ○ = Backspace   |   ✕ = Space   |   □ = Tab
    // -------------------------------------------------------------------------------
    ctx.fillStyle = 'rgba(18, 23, 19, 0.68)';
    ctx.beginPath(); ctx.arc(PS_CX, PS_CY, DPAD_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(104, 114, 88, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (const b of PS_BUTTONS) {
      const held = this.isHeld(b.code) || this.input.isDown(b.code);
      const hi = (b.id === 'tri' && !!hints.enter)
        || (b.id === 'sqr' && !!hints.tab)
        || (b.id === 'crs' && !!hints.space)
        || (b.id === 'cir' && !!hints.back);

      if (hi) {
        ctx.fillStyle = HI_GLOW;
        ctx.beginPath(); ctx.arc(b.cx, b.cy, PS_BTN_R + 4, 0, Math.PI * 2); ctx.fill();
      }

      ctx.fillStyle = held ? 'rgba(66, 74, 54, 0.95)' : 'rgba(38, 45, 36, 0.92)';
      ctx.beginPath(); ctx.arc(b.cx, b.cy, PS_BTN_R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = hi ? HI_BORDER : (held ? '#dfd08e' : 'rgba(116, 126, 98, 0.88)');
      ctx.lineWidth = hi ? 2.6 : 1.7;
      ctx.stroke();

      // Subtle muted PS-inspired hue blended into weathered olive paint
      const symCol = held ? '#fff2b6'
        : hi ? '#e9d376'
        : b.id === 'tri' ? '#9bc2a0'
        : b.id === 'cir' ? '#c88c7e'
        : b.id === 'crs' ? '#9db6c8'
        : '#c2b0a0';
      this._drawPsSymbol(ctx, b.cx, b.cy, b.symbol, symCol);
    }

    ctx.restore();
  }
}
