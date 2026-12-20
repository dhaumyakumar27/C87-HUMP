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

import { drawPixelText, drawBoldText, drawLine, strokeRect, rgba } from './font.js';
import { drawWholePalmGlassEmblem, drawWholePalmHand } from './hands.js';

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

    let rowDelta = 0;
    if (input.justPressed('ArrowUp') || input.justPressed('KeyW')) rowDelta = -1;
    if (input.justPressed('ArrowDown') || input.justPressed('KeyS')) rowDelta = +1;

    const stepSz = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 5 : 1;
    let kwDelta = 0;
    if (input.justPressed('ArrowLeft') || input.justPressed('KeyA')) kwDelta = -stepSz;
    if (input.justPressed('ArrowRight') || input.justPressed('KeyD')) kwDelta = +stepSz;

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
    if (this.wallMiniTex) {
      ctx.drawImage(this.wallMiniTex, dst.x, dst.y, dst.w, dst.h);
    } else {
      ctx.fillStyle = rgba(70, 76, 62, 255);
      ctx.fillRect(dst.x, dst.y, dst.w, dst.h);
    }
    const pulse = 0.5 + 0.5 * Math.sin(uiT * 4.8);
    const frameC = bbSolved ? rgba(84, 224, 134, 185) : rgba(255, 206, 88, Math.floor(140 + 100 * pulse));
    strokeRect(ctx, dst.x, dst.y, dst.w, dst.h, 1.2, frameC);
    ctx.fillStyle = bbSolved ? rgba(88, 244, 142, 255) : rgba(255, 198, 72, 255);
    ctx.fillRect(dst.x + 35, dst.y + 15, 5, 5);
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

    drawPixelText(ctx, 'C-87 BLACK BOX // LPP POWER MATRIX', 412, 32, { r: 244, g: 226, b: 152, a }, 2);
    const ev = this.evaluate();

    drawBoldText(ctx, 'SUBSYSTEM', 74, 118, 12, a, { r: 150, g: 192, b: 220 });
    drawBoldText(ctx, 'W', 224, 118, 12, a, { r: 248, g: 212, b: 92 });
    drawBoldText(ctx, 'd / MAX', 248, 118, 12, a, { r: 180, g: 216, b: 240 });
    drawBoldText(ctx, 'ALLOC x_i (kW) & FLOOD CEILING', 314, 118, 12, a, { r: 180, g: 216, b: 240 });
    drawLine(ctx, 70, 136, 650, 136, 1, rgba(54, 68, 80, a));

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
        ctx.fillStyle = rgba(34, 48, 64, Math.floor(185 * modalAlpha));
        ctx.fillRect(66, bar.y - 5, 588, 36);
        strokeRect(ctx, 66, bar.y - 5, 588, 36, 1, rgba(244, 204, 86, a));
      }

      const idCol = (isSurge || isFuelHaz) ? { r: 255, g: 96, b: 82 } : (isOk ? { r: 106, g: 242, b: 148 } : { r: 216, g: 232, b: 246 });
      drawBoldText(ctx, sub.code, 74, bar.y + 2, 14, a, idCol);
      drawBoldText(ctx, sub.name, 110, bar.y + 3, 13, a, { r: 216, g: 228, b: 238 });
      drawBoldText(ctx, String(sub.weight), 222, bar.y + 2, 14, a, { r: 248, g: 212, b: 92 });
      drawBoldText(ctx, `${String(sub.demand).padStart(2, ' ')}/${String(sub.maxCap).padStart(2, ' ')}`, 248, bar.y + 2, 13, a, { r: 168, g: 198, b: 220 });

      ctx.fillStyle = rgba(32, 40, 48, a);
      ctx.fillRect(bar.x - 28, bar.y, 22, 20);
      strokeRect(ctx, bar.x - 28, bar.y, 22, 20, 1, rgba(88, 108, 122, a));
      drawBoldText(ctx, '-', bar.x - 21, bar.y + 2, 16, a, { r: 230, g: 240, b: 250 });

      ctx.fillStyle = rgba(32, 40, 48, a);
      ctx.fillRect(bar.x + bar.w + 6, bar.y, 22, 20);
      strokeRect(ctx, bar.x + bar.w + 6, bar.y, 22, 20, 1, rgba(88, 108, 122, a));
      drawBoldText(ctx, '+', bar.x + bar.w + 12, bar.y + 2, 16, a, { r: 230, g: 240, b: 250 });

      const maxScale = 34;
      const fillFrac = Math.max(0, Math.min(1, xi / maxScale));
      const demFrac = sub.demand / maxScale;
      const capFrac = sub.maxCap / maxScale;

      ctx.fillStyle = rgba(14, 18, 24, a);
      ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
      const capPx = Math.floor(bar.x + bar.w * capFrac);
      ctx.fillStyle = rgba(88, 24, 24, Math.floor(175 * modalAlpha));
      ctx.fillRect(capPx, bar.y + 1, bar.x + bar.w - capPx, bar.h - 2);

      const barFillCol = (isSurge || isFuelHaz) ? { r: 238, g: 66, b: 54 }
        : (isWaste ? { r: 236, g: 178, b: 56 } : (isOk ? { r: 68, g: 224, b: 128 } : { r: 76, g: 178, b: 238 }));
      ctx.fillStyle = rgba(barFillCol.r, barFillCol.g, barFillCol.b, a);
      ctx.fillRect(bar.x + 1, bar.y + 2, Math.max(0, Math.floor(bar.w * fillFrac) - 2), bar.h - 4);
      const demPx = Math.floor(bar.x + bar.w * demFrac);
      drawLine(ctx, demPx, bar.y - 2, demPx, bar.y + bar.h + 2, 1.5, rgba(245, 250, 255, a));
      drawLine(ctx, capPx, bar.y - 1, capPx, bar.y + bar.h + 1, 1.5, rgba(255, 86, 74, a));
      strokeRect(ctx, bar.x, bar.y, bar.w, bar.h, 1.5, isSel ? rgba(248, 212, 92, a) : rgba(62, 74, 86, a));
      drawBoldText(ctx, `${String(xi).padStart(2, ' ')}kW`, bar.x + bar.w + 34, bar.y + 2, 14, a, barFillCol);
    }

    ctx.fillStyle = rgba(12, 18, 22, Math.floor(230 * modalAlpha));
    ctx.fillRect(14, 686, 1252, 26);
    strokeRect(ctx, 14, 686, 1252, 26, 1, rgba(72, 92, 106, a));
    drawBoldText(ctx, '[UP/DN] ROW  [LT/RT] +-1kW (SHIFT +-5)  [R] RESET  [SPACE] PALM  [ENTER] VALIDATE  [ESC] LEAVE',
      42, 692, 13, a, { r: 210, g: 232, b: 244 });

    const zCol = ev.objectiveZ >= ev.reqTargetZ ? { r: 96, g: 246, b: 148 } : { r: 250, g: 214, b: 92 };
    drawBoldText(ctx, `MAX Z = ${ev.objectiveZ} / ${ev.maxOptimalZ}  (TARGET >= ${ev.reqTargetZ})`, 720, 114, 15, a, zCol);
    const sCol = ev.totalAlloc <= ev.pAvail ? { r: 120, g: 224, b: 255 } : { r: 255, g: 84, b: 72 };
    drawBoldText(ctx, `SUPPLY CAP: SUM(x_i) = ${ev.totalAlloc} / ${ev.pAvail} kW  ${ev.totalAlloc <= ev.pAvail ? '[OK]' : '[OVERLOAD!]'}`,
      720, 138, 14, a, sCol);

    const ch = { x: 722, y: 166, w: 480, h: 198 };
    ctx.fillStyle = rgba(10, 16, 22, a);
    ctx.fillRect(ch.x, ch.y, ch.w, ch.h);
    strokeRect(ctx, ch.x, ch.y, ch.w, ch.h, 1.5, rgba(58, 76, 92, a));

    const maxY = 32;
    const baseLineY = ch.y + ch.h - 20;
    const plotH = ch.h - 34;
    for (const kw of [10, 20, 30]) {
      const gy = baseLineY - (kw / maxY) * plotH;
      drawLine(ctx, ch.x + 28, gy, ch.x + ch.w - 10, gy, 1, rgba(32, 46, 58, a));
      drawBoldText(ctx, String(kw), ch.x + 6, gy - 6, 11, a, { r: 122, g: 148, b: 168 });
    }

    for (let i = 0; i < 10; i++) {
      const bx = ch.x + 36 + i * 38;
      const bw = 24;
      const xi = this.alloc[i], di = LPP_SUBS[i].demand, mc = LPP_SUBS[i].maxCap;
      const xH = (Math.min(32, xi) / maxY) * plotH;
      const dH = (di / maxY) * plotH;
      const mH = (mc / maxY) * plotH;
      const isSurge = xi > mc;
      const isFuelHaz = i === 8 && xi > 0 && !ev.fuelLinkSafe;
      const colFill = (isSurge || isFuelHaz) ? rgba(236, 68, 56, a)
        : (xi >= di ? rgba(74, 226, 134, a) : rgba(72, 178, 240, a));
      ctx.fillStyle = colFill;
      ctx.fillRect(bx, baseLineY - xH, bw, xH);
      if (xi > di && !isSurge) {
        const wH = ((xi - di) / maxY) * plotH;
        ctx.fillStyle = rgba(242, 184, 58, a);
        ctx.fillRect(bx, baseLineY - xH, bw, wH);
      }
      strokeRect(ctx, bx - 1, baseLineY - dH, bw + 2, dH, 1, rgba(235, 245, 255, a));
      drawLine(ctx, bx - 2, baseLineY - mH, bx + bw + 2, baseLineY - mH, 1.5, rgba(255, 86, 74, a));
      if (i === this.selectedRow) {
        strokeRect(ctx, bx - 3, ch.y + 8, bw + 6, plotH + 8, 1.5, rgba(252, 212, 86, a));
      }
      drawBoldText(ctx, LPP_SUBS[i].code, bx + 1, baseLineY + 4, 10, a, { r: 190, g: 212, b: 228 });
    }

    const sx = ch.x + 424;
    const sFillH = (Math.min(145, ev.totalAlloc) / 145) * plotH;
    const pCapH = (ev.pAvail / 145) * plotH;
    ctx.fillStyle = ev.totalAlloc <= ev.pAvail ? rgba(88, 206, 252, a) : rgba(240, 68, 56, a);
    ctx.fillRect(sx, baseLineY - sFillH, 34, sFillH);
    drawLine(ctx, sx - 6, baseLineY - pCapH, sx + 40, baseLineY - pCapH, 2, rgba(110, 252, 152, a));
    drawBoldText(ctx, 'BUS', sx + 4, baseLineY + 4, 10, a, { r: 120, g: 224, b: 255 });
    drawBoldText(ctx, 'WHITE=d_i   RED=x_max   GOLD=WASTE', 724, 372, 12, a, { r: 176, g: 198, b: 214 });

    drawBoldText(ctx, 'CROSS-CONNECTED CONSTRAINTS:', 720, 444, 14, a, { r: 244, g: 214, b: 108 });
    drawBoldText(ctx, ev.busLinkOk ? '[OK] F05 BUS >= 20kW -> +12kW HEADROOM' : '[LOCK] RAISE F05 TO 20kW (+12kW BUS)',
      720, 470, 13, a, ev.busLinkOk ? { r: 102, g: 242, b: 148 } : { r: 252, g: 168, b: 76 });
    drawBoldText(ctx, ev.fuelLinkSafe ? '[OK] F06 FUEL SAFE / F04 CLEAR' : '[HAZARD] F04>0 WITH F06 < 10kW!',
      720, 494, 13, a, ev.fuelLinkSafe ? { r: 102, g: 242, b: 148 } : { r: 255, g: 86, b: 74 });
    drawBoldText(ctx, `OVER-FLOOD SURGES: ${ev.surgeCount}   |   WASTE >d_i: ${ev.wasteKw} kW`,
      720, 522, 13, a, ev.surgeCount === 0 ? { r: 186, g: 218, b: 238 } : { r: 255, g: 92, b: 82 });

    const statusMsg = this.verified ? 'VERIFIED! PANELS UNLOCKED!'
      : (ev.solvedReady ? (this.palmOnScanner ? 'SCANNING PALM... HOLD!' : 'LPP OPTIMAL! PRESS [SPACE] FOR PALM')
      : (ev.surgeCount > 0 ? 'LOWER SURGING LOADS <= x_max!'
      : (!ev.busLinkOk ? 'STABILIZE F05 (>= 20 kW) FOR +12kW BUS!'
      : (!ev.fuelLinkSafe ? 'SET F06 >= 10 kW OR CUT F04 TO 0!'
      : (ev.totalAlloc > ev.pAvail ? 'REDUCE TOTAL LOAD <= P_AVAIL!' : 'RAISE PRIORITY TARGETS (Z >= 1000)!')))));
    ctx.fillStyle = rgba(14, 26, 22, a);
    ctx.fillRect(718, 554, 316, 40);
    strokeRect(ctx, 718, 554, 316, 40, 1.5, ev.solvedReady ? rgba(96, 248, 146, a) : rgba(236, 178, 68, a));
    drawBoldText(ctx, statusMsg, 726, 566, 12, a, ev.solvedReady ? { r: 124, g: 255, b: 172 } : { r: 255, g: 222, b: 118 });
    drawBoldText(ctx, '[SPACE] AUTHORIZE PALM   |   [ESC] EXIT', 720, 610, 12, a, { r: 196, g: 216, b: 230 });

    const palmC = BlackBoxLppUI.palmScannerCenter();
    drawWholePalmGlassEmblem(ctx, palmC, this.scanProg, this.verified, this.palmOnScanner && this.palmBlend >= 0.8, this.uiTime, a);
    drawBoldText(ctx, '[SPACE] PALM', 1084, 426, 13, a, { r: 142, g: 246, b: 178 });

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
