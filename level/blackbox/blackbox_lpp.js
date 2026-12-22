// =====================================================================================
// # BLACK BOX FLIGHT RECORDER — LPP POWER MATRIX (web/src/blackbox_lpp.js)
//   WHAT : Supply/Demand Linear Programming Problem (LPP) console that powers the 10
//          C-87 core subsystems (F01..F10) and unlocks the fuselage cutaway panels.
//   OBJECTIVE: Maximize Z = Σ w_i * min(x_i, d_i)  (target Z >= 1000, optimal Z = 1048)
//   CONSTRAINTS:
//     1) Σ x_i <= P_avail (110 kW base, +12 kW bonus when F05 bus sits in 20..25 kW)
//     2) x_i <= maxCap_i (no over-flood surges)
//     3) Cross-link safety: F04 heater = 0 OR F06 fuel manifold in 10..13 kW
// =====================================================================================

import { drawPixelText, drawBoldText, drawLine, strokeRect, rgba } from '../../core/font.js';
import { drawWholePalmGlassEmblem, drawWholePalmHand } from '../../character/hands.js';

export const BlackBoxLppStatus = { ACTIVE: 'ACTIVE', SOLVED: 'SOLVED', CANCELLED: 'CANCELLED' };

// Subsystem load table aligned 1:1 with F01..F10 problems (demand, max surge cap, priority weight).
export const LPP_SUBS = [
  { code: 'F01', name: 'CG TRIM / XFEED', demand: 12, maxCap: 15, weight:  6, initLoad: 14 },
  { code: 'F03', name: 'HYD / GEAR / BRK', demand: 18, maxCap: 22, weight:  9, initLoad:  8 },
  { code: 'F05', name: 'APU / 28V / 400',  demand: 20, maxCap: 25, weight: 10, initLoad: 10 },
  { code: 'F06', name: 'MARENG / BILGE',   demand: 10, maxCap: 13, weight:  9, initLoad:  4 },
  { code: 'F02', name: 'B-22 TURBO / IC',  demand: 24, maxCap: 30, weight: 10, initLoad: 29 },
  { code: 'F09', name: 'SCR718 / LORAN',   demand: 14, maxCap: 18, weight:  7, initLoad: 20 },
  { code: 'F10', name: 'C-1 AFCE / GYRO',  demand:  8, maxCap: 11, weight:  8, initLoad:  4 },
  { code: 'F08', name: '23E50 FEATHER',    demand:  6, maxCap:  8, weight:  7, initLoad: 10 },
  { code: 'F04', name: 'SW HEATER / O2',   demand: 16, maxCap: 20, weight:  6, initLoad: 18 },
  { code: 'F07', name: 'PITOT / DE-ICE',   demand: 10, maxCap: 14, weight:  8, initLoad:  6 },
];

export class BlackBoxLppUI {
  constructor(assets) {
    this.panelTex = assets.blackboxLppPanel || null;
    this.wallMiniTex = assets.blackboxWall || null;
    this.alloc = new Array(10).fill(0);
    this.reset();
  }

  reset() {
    for (let i = 0; i < 10; i++) this.alloc[i] = LPP_SUBS[i].initLoad;
    this.selectedRow = 2;
    this.palmOnScanner = false;
    this.palmBlend = 0;
    this.scanProg = 0;
    this.verified = false;
    this.doneTimer = 0;
    this.failResetTimer = 0;
    this.uiTime = 0;
    this.handSliderDip = 0;
  }

  // -----------------------------------------------------------------------------------
  // ## evaluate() — LPP OBJECTIVE, SURGE & CROSS-CONSTRAINT SOLVER
  //   WHAT : Computes total allocated kW, effective priority Z, over-flood surges, wasted
  //          kW above demand, F05 +12kW bus bonus, and F04↔F06 fuel/heater safety flag.
  //   USES : `LPP_SUBS` table and `this.alloc[0..9]`.
  //   WHY  : Pure read-only evaluator called by both `stepSimulation()` validation and
  //          live bar-chart/constraint rendering so UI never drifts from actual math.
  // -----------------------------------------------------------------------------------
  evaluate() {
    let totalAlloc = 0;
    let objectiveZ = 0;
    let surgeCount = 0;
    let wasteKw = 0;
    for (let i = 0; i < 10; i++) {
      const xi = this.alloc[i];
      const di = LPP_SUBS[i].demand;
      const wi = LPP_SUBS[i].weight;
      totalAlloc += xi;
      objectiveZ += wi * Math.min(xi, di);
      if (xi > LPP_SUBS[i].maxCap) surgeCount++;
      if (xi > di) wasteKw += xi - di;
    }
    const baseCap = 110;
    const busLinkOk = this.alloc[2] >= LPP_SUBS[2].demand && this.alloc[2] <= LPP_SUBS[2].maxCap;
    const busBonus = busLinkOk ? 12 : 0;
    const pAvail = baseCap + busBonus;
    const fuelLinkSafe = this.alloc[8] === 0 || (this.alloc[3] >= LPP_SUBS[3].demand && this.alloc[3] <= LPP_SUBS[3].maxCap);
    const maxOptimalZ = 1048;
    const reqTargetZ = 1000;
    const allConstraintsOk = totalAlloc <= pAvail && surgeCount === 0 && busLinkOk && fuelLinkSafe;
    const solvedReady = allConstraintsOk && objectiveZ >= reqTargetZ;
    return {
      totalAlloc, baseCap, busBonus, pAvail, objectiveZ, maxOptimalZ, reqTargetZ,
      surgeCount, wasteKw, busLinkOk, fuelLinkSafe, allConstraintsOk, solvedReady,
    };
  }

  static rowSliderRect(i) {
    return { x: 342, y: 148 + i * 44 + 6, w: 214, h: 20 };
  }

  static palmScannerCenter() { return { x: 1134, y: 525 }; }

  // -----------------------------------------------------------------------------------
  // ## stepSimulation() — ROW SELECTION, ALLOCATION & PALM VERIFICATION
  //   WHAT : Moves selected row, adjusts kW clamped to `[0, maxCap + 4]`, runs palm scan
  //          animation when `ev.solvedReady` holds, and hard-validates/resets on [ENTER].
  //   USES : `this.evaluate()`, `this.reset()`.
  // -----------------------------------------------------------------------------------
  stepSimulation(dt, rowDelta, kwDelta, resetPressed, spacePressed, enterPressed = false) {
    this.uiTime += dt;
    if (this.handSliderDip > 0) this.handSliderDip = Math.max(0, this.handSliderDip - dt * 4.5);
    if (this.failResetTimer > 0) this.failResetTimer = Math.max(0, this.failResetTimer - dt);

    if (this.verified) {
      this.doneTimer += dt;
      if (this.doneTimer >= 0.65 || enterPressed || spacePressed) return BlackBoxLppStatus.SOLVED;
      return BlackBoxLppStatus.ACTIVE;
    }

    if (resetPressed) this.reset();
    if (spacePressed) this.palmOnScanner = !this.palmOnScanner;

    if (rowDelta !== 0) {
      this.selectedRow = (this.selectedRow + rowDelta + 10) % 10;
      this.palmOnScanner = false;
    }
    if (kwDelta !== 0) {
      const maxSlider = LPP_SUBS[this.selectedRow].maxCap + 4;
      this.alloc[this.selectedRow] = Math.max(0, Math.min(maxSlider, this.alloc[this.selectedRow] + kwDelta));
      this.palmOnScanner = false;
      this.handSliderDip = 1.0;
    }

    const tgt = this.palmOnScanner ? 1 : 0;
    this.palmBlend += (tgt - this.palmBlend) * Math.min(1, dt * 10.5);

    const ev = this.evaluate();
    if (enterPressed) {
      if (ev.solvedReady) {
        this.palmOnScanner = true;
        this.scanProg = 1;
        this.verified = true;
        this.doneTimer = 0;
        return BlackBoxLppStatus.SOLVED;
      } else {
        this.reset();
        this.failResetTimer = 1.7;
        return BlackBoxLppStatus.ACTIVE;
      }
    }

    if (this.palmOnScanner && this.palmBlend >= 0.85 && ev.solvedReady) {
      this.scanProg += dt;
      if (this.scanProg >= 1) {
        this.scanProg = 1;
        this.verified = true;
        this.doneTimer = 0;
      }
    } else {
      this.scanProg = Math.max(0, this.scanProg - dt * 1.8);
    }
    return BlackBoxLppStatus.ACTIVE;
  }

  updateAndDraw(ctx, dt, input, modalAlpha = 1) {
    if (input.justPressed('Escape')) return BlackBoxLppStatus.CANCELLED;

    // Swapped intuitive shortcuts per user request:
    //   LEFT / RIGHT switches selected subsystem bar (F01..F10)
    //   UP / DOWN increases / decreases kW allocation
    let rowDelta = 0;
    if (input.justPressed('ArrowLeft') || input.justPressed('KeyA')) rowDelta = -1;
    if (input.justPressed('ArrowRight') || input.justPressed('KeyD')) rowDelta = +1;

    const stepSz = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 5 : 1;
    let kwDelta = 0;
    if (input.justPressed('ArrowUp') || input.justPressed('KeyW')) kwDelta = +stepSz;
    if (input.justPressed('ArrowDown') || input.justPressed('KeyS')) kwDelta = -stepSz;

    const resetTap = input.justPressed('KeyR');
    let spaceTap = input.justPressed('Space');
    const enterTap = input.justPressed('Enter');

    if (input.mouseClicked) {
      const mp = input.mouse;
      const pc = BlackBoxLppUI.palmScannerCenter();
      if (Math.hypot(mp.x - pc.x, mp.y - pc.y) <= 66) {
        spaceTap = true;
      } else {
        for (let i = 0; i < 10; i++) {
          const bar = BlackBoxLppUI.rowSliderRect(i);
          if (mp.x >= 68 && mp.x <= 644 && mp.y >= bar.y - 6 && mp.y <= bar.y + 30) {
            this.selectedRow = i;
            this.palmOnScanner = false;
            if (mp.x >= bar.x - 32 && mp.x < bar.x - 4) {
              kwDelta = -stepSz;
            } else if (mp.x > bar.x + bar.w + 4 && mp.x <= bar.x + bar.w + 36) {
              kwDelta = +stepSz;
            } else if (mp.x >= bar.x && mp.x <= bar.x + bar.w) {
              const maxSlider = LPP_SUBS[i].maxCap + 4;
              const frac = (mp.x - bar.x) / bar.w;
              this.alloc[i] = Math.max(0, Math.min(maxSlider, Math.round(frac * maxSlider)));
              this.handSliderDip = 1.0;
            }
            break;
          }
        }
      }
    }

    const st = this.stepSimulation(dt, rowDelta, kwDelta, resetTap, spaceTap, enterTap);
    if (modalAlpha > 0.02) this.drawFullZoomed(ctx, modalAlpha);
    return st;
  }

  drawWorldWallUnit(ctx, bbSolved, uiT) {
    const dst = { x: 1874, y: 732, w: 44, h: 25 };
    ctx.save();
    // 3D mounting depth shadow + riveted olive steel casing bezel
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.fillRect(dst.x + 3, dst.y + 4, dst.w + 1, dst.h + 1);
    ctx.fillStyle = 'rgba(20, 26, 22, 0.96)';
    ctx.fillRect(dst.x - 2, dst.y - 2, dst.w + 4, dst.h + 4);
    if (this.wallMiniTex) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.wallMiniTex, dst.x, dst.y, dst.w, dst.h);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.fillStyle = rgba(64, 72, 56, 255);
      ctx.fillRect(dst.x, dst.y, dst.w, dst.h);
    }
    // Subtle top metallic bevel rim highlight
    drawLine(ctx, dst.x - 1, dst.y - 1, dst.x + dst.w + 1, dst.y - 1, 1, 'rgba(156,168,142,0.55)');
    const pulse = 0.5 + 0.5 * Math.sin(uiT * 4.8);
    const frameC = bbSolved ? rgba(92, 198, 126, 210) : rgba(212, 168, 72, Math.floor(150 + 95 * pulse));
    strokeRect(ctx, dst.x - 1, dst.y - 1, dst.w + 2, dst.h + 2, 1.2, frameC);
    ctx.fillStyle = bbSolved ? rgba(88, 220, 128, 255) : rgba(226, 174, 68, 255);
    ctx.fillRect(dst.x + 35, dst.y + 15, 5, 5);
    ctx.restore();
  }

  drawFullZoomed(ctx, modalAlpha = 1) {
    const a = Math.max(0, Math.min(255, Math.floor(modalAlpha * 255)));
    ctx.fillStyle = rgba(10, 14, 18, a);
    ctx.fillRect(0, 0, 1280, 720);

    if (this.panelTex) {
      ctx.save();
      ctx.globalAlpha = a / 255;
      ctx.drawImage(this.panelTex, 0, 0, 1280, 720);
      ctx.restore();
    } else {
      ctx.fillStyle = rgba(58, 64, 58, a);
      ctx.fillRect(0, 0, 1280, 720);
    }

    drawPixelText(ctx, 'C-87 BLACK BOX // LPP POWER MATRIX', 412, 32, { r: 238, g: 222, b: 162, a }, 2);
    const ev = this.evaluate();

    // Clean spaced column headers (zero overlap between SUBSYSTEM, W, and d/MAX)
    drawBoldText(ctx, 'SUBSYSTEM', 74, 118, 11, a, { r: 196, g: 204, b: 174 });
    drawBoldText(ctx, 'W', 238, 118, 11, a, { r: 226, g: 194, b: 108 });
    drawBoldText(ctx, 'd/MAX', 266, 118, 11, a, { r: 196, g: 204, b: 174 });
    drawBoldText(ctx, 'ALLOC x_i (kW) & FLOOD LIMIT', 342, 118, 11, a, { r: 196, g: 204, b: 174 });
    drawLine(ctx, 70, 136, 650, 136, 1, rgba(92, 104, 82, a));

    for (let i = 0; i < 10; i++) {
      const sub = LPP_SUBS[i];
      const xi = this.alloc[i];
      const bar = BlackBoxLppUI.rowSliderRect(i);
      const isSel = i === this.selectedRow;
      const isSurge = xi > sub.maxCap;
      const isFuelHaz = i === 8 && xi > 0 && !ev.fuelLinkSafe;
      const isOk = xi >= sub.demand && xi <= sub.maxCap && !isFuelHaz;
      const isWaste = xi > sub.demand && xi <= sub.maxCap;

      if (isSel) {
        ctx.fillStyle = rgba(52, 62, 42, Math.floor(215 * modalAlpha));
        ctx.fillRect(66, bar.y - 5, 588, 34);
        strokeRect(ctx, 66, bar.y - 5, 588, 34, 1.5, rgba(226, 188, 86, a));
      }

      // Vintage WW2 muted olive/amber/sage/rust palette (no flashy neon cyan!)
      const idCol = (isSurge || isFuelHaz) ? { r: 218, g: 82, b: 64 } : (isOk ? { r: 118, g: 198, b: 122 } : { r: 216, g: 214, b: 190 });
      drawBoldText(ctx, sub.code, 72, bar.y + 4, 11, a, idCol);
      drawBoldText(ctx, sub.name.slice(0, 15), 104, bar.y + 4, 11, a, { r: 216, g: 216, b: 198 });
      drawBoldText(ctx, String(sub.weight).padStart(2, ' '), 232, bar.y + 4, 11, a, { r: 228, g: 192, b: 102 });
      drawBoldText(ctx, `${String(sub.demand).padStart(2, ' ')}/${String(sub.maxCap).padStart(2, ' ')}`, 262, bar.y + 4, 11, a, { r: 178, g: 188, b: 168 });

      ctx.fillStyle = rgba(38, 44, 34, a);
      ctx.fillRect(bar.x - 28, bar.y, 22, 20);
      strokeRect(ctx, bar.x - 28, bar.y, 22, 20, 1, rgba(108, 118, 92, a));
      drawBoldText(ctx, '-', bar.x - 21, bar.y + 2, 15, a, { r: 232, g: 224, b: 188 });

      ctx.fillStyle = rgba(38, 44, 34, a);
      ctx.fillRect(bar.x + bar.w + 6, bar.y, 22, 20);
      strokeRect(ctx, bar.x + bar.w + 6, bar.y, 22, 20, 1, rgba(108, 118, 92, a));
      drawBoldText(ctx, '+', bar.x + bar.w + 12, bar.y + 2, 15, a, { r: 232, g: 224, b: 188 });

      const maxScale = 34;
      const fillFrac = Math.max(0, Math.min(1, xi / maxScale));
      const demFrac = sub.demand / maxScale;
      const capFrac = sub.maxCap / maxScale;

      ctx.fillStyle = rgba(16, 20, 16, a);
      ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
      const capPx = Math.floor(bar.x + bar.w * capFrac);
      ctx.fillStyle = rgba(86, 30, 26, Math.floor(170 * modalAlpha));
      ctx.fillRect(capPx, bar.y + 1, bar.x + bar.w - capPx, bar.h - 2);

      // Aged brass/amber/sage/rust sight-glass bars
      const barFillCol = (isSurge || isFuelHaz) ? { r: 198, g: 72, b: 56 }
        : (isWaste ? { r: 204, g: 158, b: 62 } : (isOk ? { r: 92, g: 178, b: 102 } : { r: 112, g: 146, b: 154 }));
      ctx.fillStyle = rgba(barFillCol.r, barFillCol.g, barFillCol.b, a);
      ctx.fillRect(bar.x + 1, bar.y + 2, Math.max(0, Math.floor(bar.w * fillFrac) - 2), bar.h - 4);
      // subtle vintage glass glare
      ctx.fillStyle = rgba(255, 248, 224, Math.floor(38 * modalAlpha));
      ctx.fillRect(bar.x + 2, bar.y + 3, Math.max(0, Math.floor(bar.w * fillFrac) - 4), 4);
      const demPx = Math.floor(bar.x + bar.w * demFrac);
      drawLine(ctx, demPx, bar.y - 2, demPx, bar.y + bar.h + 2, 1.5, rgba(238, 232, 208, a));
      drawLine(ctx, capPx, bar.y - 1, capPx, bar.y + bar.h + 1, 1.5, rgba(208, 78, 60, a));
      strokeRect(ctx, bar.x, bar.y, bar.w, bar.h, 1.5, isSel ? rgba(228, 190, 88, a) : rgba(82, 94, 74, a));
      drawBoldText(ctx, `${String(xi).padStart(2, ' ')}kW`, bar.x + bar.w + 33, bar.y + 4, 11, a, barFillCol);
    }

    // Bottom hint strip cleanly reflecting new LEFT/RIGHT & UP/DOWN shortcuts!
    ctx.fillStyle = rgba(16, 20, 16, Math.floor(240 * modalAlpha));
    ctx.fillRect(14, 686, 1252, 26);
    strokeRect(ctx, 14, 686, 1252, 26, 1.5, rgba(96, 108, 84, a));
    ctx.font = 'bold 12px "Courier New", Consolas, monospace';
    ctx.textAlign = 'center'; ctx.fillStyle = rgba(228, 222, 196, a);
    ctx.fillText('[LT/RT] SELECT BAR   [UP/DN] +-1kW (SHIFT +-5)   [R] RESET   [SPACE] PALM   [ENTER] VALIDATE   [ESC] LEAVE', 640, 703);
    ctx.textAlign = 'left';

    const zCol = ev.objectiveZ >= ev.reqTargetZ ? { r: 122, g: 212, b: 128 } : { r: 228, g: 192, b: 96 };
    drawBoldText(ctx, `MAX Z = ${ev.objectiveZ} / ${ev.maxOptimalZ}  (TARGET >= ${ev.reqTargetZ})`, 720, 114, 13, a, zCol);
    const sCol = ev.totalAlloc <= ev.pAvail ? { r: 172, g: 198, b: 176 } : { r: 218, g: 82, b: 64 };
    drawBoldText(ctx, `BUS SUPPLY: ${ev.totalAlloc} / ${ev.pAvail} kW  ${ev.totalAlloc <= ev.pAvail ? '[OK]' : '[OVERLOAD!]'}`,
      720, 136, 12, a, sCol);

    const ch = { x: 722, y: 164, w: 480, h: 198 };
    ctx.fillStyle = rgba(15, 21, 16, a);
    ctx.fillRect(ch.x, ch.y, ch.w, ch.h);
    // Faint vintage CRT reticle grid inside chart
    for (const kw of [10, 20, 30]) {
      const gy = (ch.y + ch.h - 20) - (kw / 32) * (ch.h - 34);
      drawLine(ctx, ch.x + 28, gy, ch.x + ch.w - 10, gy, 1, rgba(48, 62, 46, a));
      drawBoldText(ctx, String(kw), ch.x + 6, gy - 6, 10, a, { r: 146, g: 162, b: 132 });
    }
    strokeRect(ctx, ch.x, ch.y, ch.w, ch.h, 1.5, rgba(84, 98, 76, a));

    const maxY = 32;
    const baseLineY = ch.y + ch.h - 20;
    const plotH = ch.h - 34;

    for (let i = 0; i < 10; i++) {
      const bx = ch.x + 36 + i * 38;
      const bw = 24;
      const xi = this.alloc[i], di = LPP_SUBS[i].demand, mc = LPP_SUBS[i].maxCap;
      const xH = (Math.min(32, xi) / maxY) * plotH;
      const dH = (di / maxY) * plotH;
      const mH = (mc / maxY) * plotH;
      const isSurge = xi > mc;
      const isFuelHaz = i === 8 && xi > 0 && !ev.fuelLinkSafe;
      const colFill = (isSurge || isFuelHaz) ? rgba(196, 70, 56, a)
        : (xi >= di ? rgba(92, 178, 102, a) : rgba(112, 146, 154, a));
      ctx.fillStyle = colFill;
      ctx.fillRect(bx, baseLineY - xH, bw, xH);
      if (xi > di && !isSurge) {
        const wH = ((xi - di) / maxY) * plotH;
        ctx.fillStyle = rgba(204, 158, 62, a);
        ctx.fillRect(bx, baseLineY - xH, bw, wH);
      }
      strokeRect(ctx, bx - 1, baseLineY - dH, bw + 2, dH, 1, rgba(232, 226, 200, a));
      drawLine(ctx, bx - 2, baseLineY - mH, bx + bw + 2, baseLineY - mH, 1.5, rgba(208, 78, 60, a));
      if (i === this.selectedRow) {
        strokeRect(ctx, bx - 3, ch.y + 8, bw + 6, plotH + 8, 1.5, rgba(232, 192, 86, a));
      }
      drawBoldText(ctx, LPP_SUBS[i].code, bx + 1, baseLineY + 4, 9, a, { r: 196, g: 204, b: 178 });
    }

    const sx = ch.x + 424;
    const sFillH = (Math.min(145, ev.totalAlloc) / 145) * plotH;
    const pCapH = (ev.pAvail / 145) * plotH;
    ctx.fillStyle = ev.totalAlloc <= ev.pAvail ? rgba(112, 146, 154, a) : rgba(196, 70, 56, a);
    ctx.fillRect(sx, baseLineY - sFillH, 34, sFillH);
    drawLine(ctx, sx - 6, baseLineY - pCapH, sx + 40, baseLineY - pCapH, 2, rgba(122, 212, 128, a));
    drawBoldText(ctx, 'BUS', sx + 4, baseLineY + 4, 9, a, { r: 212, g: 218, b: 190 });
    drawBoldText(ctx, 'CREAM=d_i   RED=x_max   BRASS=WASTE', 724, 370, 10, a, { r: 184, g: 192, b: 164 });

    // Clean constrained box width (x=720..1026) so ZERO text overflows onto the palm scanner!
    drawBoldText(ctx, 'CONSTRAINTS:', 720, 444, 12, a, { r: 228, g: 194, b: 102 });
    drawBoldText(ctx, ev.busLinkOk ? '[OK] F05 >= 20kW (+12kW BUS)' : '[LOCK] RAISE F05 TO 20kW',
      720, 468, 11, a, ev.busLinkOk ? { r: 118, g: 204, b: 124 } : { r: 226, g: 164, b: 78 });
    drawBoldText(ctx, ev.fuelLinkSafe ? '[OK] F06 FUEL SAFE / F04 OFF' : '[HAZ] F04>0 WITH F06 < 10kW',
      720, 490, 11, a, ev.fuelLinkSafe ? { r: 118, g: 204, b: 124 } : { r: 218, g: 82, b: 64 });
    drawBoldText(ctx, `SURGES: ${ev.surgeCount}  |  WASTE: ${ev.wasteKw} kW`,
      720, 514, 11, a, ev.surgeCount === 0 ? { r: 196, g: 204, b: 180 } : { r: 218, g: 82, b: 64 });

    const statusMsg = this.verified ? 'VERIFIED! PANELS UNLOCKED'
      : (ev.solvedReady ? (this.palmOnScanner ? 'SCANNING PALM... HOLD' : 'OPTIMAL! [SPACE] FOR PALM')
      : (ev.surgeCount > 0 ? 'LOWER SURGING LOADS <= x_max'
      : (!ev.busLinkOk ? 'RAISE F05 >= 20kW (+12kW BUS)'
      : (!ev.fuelLinkSafe ? 'SET F06 >= 10kW OR F04 = 0'
      : (ev.totalAlloc > ev.pAvail ? 'REDUCE TOTAL LOAD <= SUPPLY' : 'RAISE Z TARGET (>= 1000)')))));
    ctx.fillStyle = rgba(20, 26, 20, a);
    ctx.fillRect(718, 546, 314, 38);
    strokeRect(ctx, 718, 546, 314, 38, 1.5, ev.solvedReady ? rgba(110, 206, 126, a) : rgba(212, 168, 72, a));
    drawBoldText(ctx, statusMsg, 726, 558, 11, a, ev.solvedReady ? { r: 138, g: 228, b: 148 } : { r: 238, g: 210, b: 124 });
    drawBoldText(ctx, '[SPACE] PALM  [ESC] EXIT', 720, 598, 10, a, { r: 184, g: 196, b: 170 });

    const palmC = BlackBoxLppUI.palmScannerCenter();
    drawWholePalmGlassEmblem(ctx, palmC, this.scanProg, this.verified, this.palmOnScanner && this.palmBlend >= 0.8, this.uiTime, a);
    drawBoldText(ctx, '[SPACE] PALM', 1082, 426, 11, a, { r: 142, g: 216, b: 152 });

    // Wide Captain Whole-Palm Hands
    const sBar = BlackBoxLppUI.rowSliderRect(this.selectedRow);
    const knobX = sBar.x + sBar.w * Math.max(0, Math.min(1, this.alloc[this.selectedRow] / 34));
    const lTarget = { x: knobX, y: sBar.y + 10 };
    drawWholePalmHand(ctx, { x: 140, y: 765 }, { x: lTarget.x - 44, y: lTarget.y + 72 }, lTarget, true, false, this.handSliderDip * 5, a);

    const restPos = { x: 975, y: 610 };
    const rTarget = {
      x: restPos.x + (palmC.x - restPos.x) * this.palmBlend,
      y: restPos.y + (palmC.y - restPos.y) * this.palmBlend,
    };
    const rWrist = { x: rTarget.x + 38 + this.palmBlend * 10, y: rTarget.y + 76 + this.palmBlend * 10 };
    drawWholePalmHand(ctx, { x: 1185, y: 765 }, rWrist, rTarget, false, this.palmBlend >= 0.35, 0, a);

    if (this.failResetTimer > 0) {
      ctx.fillStyle = rgba(88, 22, 22, a);
      ctx.fillRect(280, 312, 720, 62);
      strokeRect(ctx, 280, 312, 720, 62, 3, rgba(255, 92, 82, a));
      drawPixelText(ctx, 'LPP CONSTRAINTS FAILED (SURGE / LINK / Z<1000) - RESET!', 298, 335, { r: 255, g: 228, b: 220, a }, 2);
    }
  }
}
