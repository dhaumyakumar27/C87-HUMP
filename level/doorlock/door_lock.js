// =====================================================================================
// # COCKPIT DOOR EMERGENCY RELEASE LOCK (web/src/door_lock.js)
//   WHAT : Interactive zoomed hydraulic/electric door lock puzzle on the cockpit door.
//   WHY  : Since the cockpit has lost bus power, the player must hand-crank a magneto
//          wheel (rotational torque physics), dial a 9-pin series resistance box to bring
//          the latch voltage into the safe 21.8–26.2 V band, then pass the palm scan.
//   PHYSICS: V_load = EMF * R_load / (R_load + R_pins), where R_load = 40 Ω and
//            PIN_OHMS = [1, 2, 5, 5, 10, 15, 20, 30, 50] Ω toggled via keys [1..9].
// =====================================================================================

import { drawPixelText, drawBoldText, drawLine, strokeRect, rgba } from '../../core/font.js';
import { drawWholePalmGlassEmblem, drawWholePalmHand } from '../../character/hands.js';

export const DoorLockStatus = { ACTIVE: 'ACTIVE', UNLOCKED: 'UNLOCKED', CANCELLED: 'CANCELLED' };

const PIN_OHMS = [1, 2, 5, 5, 10, 15, 20, 30, 50];
const LATCH_LOAD_OHMS = 40.0;

export class CockpitDoorLockUI {
  constructor(assets) {
    this.panelTex = assets.doorLockPanel || null;
    this.wheelTex = assets.doorLockWheel || null;
    this.wallMiniTex = assets.doorLockWall || null;
    this.pinActive = new Array(9).fill(false);
    this.reset();
  }

  reset() {
    this.handTheta = Math.PI;
    this.wheelAngle = 0;
    this.wheelOmega = 0;
    this.smoothFx = 0;
    this.smoothFy = 0;
    this.torqueAlign = 0;
    this.reGripping = false;
    this.reGripT = 0;
    this.reGripStartTheta = Math.PI;
    this.rawEmf = 0;
    this.loadVoltage = 0;
    this.steadyTimer = 0;
    this.voltageStableOk = false;
    this.pinActive.fill(false);
    this.activePinIdx = 0;
    this.fingerPressAnim = 0;
    this.palmOnReader = false;
    this.palmBlend = 0;
    this.palmScanProg = 0;
    this.verified = false;
    this.unlockDoneTimer = 0;
    this.failResetTimer = 0;
    this.uiTime = 0;
  }

  // -----------------------------------------------------------------------------------
  // ## totalResistanceOhms() & Screen Layout Anchors
  //   WHAT : Sums all active resistor pins (Ω) and returns fixed 1280×720 coordinates
  //          for pins, crank wheel center, and biometric palm scanner pad.
  //   WHY  : Shared by both `updateAndDraw()` hit-testing and `draw()` rendering so click
  //          targets always match visual positions exactly.
  // -----------------------------------------------------------------------------------
  totalResistanceOhms() {
    let r = 0;
    for (let i = 0; i < 9; i++) if (this.pinActive[i]) r += PIN_OHMS[i];
    return r;
  }

  static pinScreenPos(idx) {
    const px = [340, 398, 456, 514, 565, 514, 456, 398, 340];
    const py = [394, 394, 394, 394, 425, 456, 456, 456, 456];
    const i = Math.max(0, Math.min(8, idx));
    return { x: px[i] * 1.25, y: py[i] * 1.25 };
  }

  static wheelCenterScreen() { return { x: 808 * 1.25, y: 410 * 1.25 }; }
  static palmReaderCenterScreen() { return { x: 172 * 1.25, y: 188 * 1.25 }; }

  // -----------------------------------------------------------------------------------
  // ## stepSimulation() — CRANK TORQUE, RE-GRIP, EMF & PALM VERIFICATION
  //   WHAT : Advances rotational crank velocity, resistor pin toggles, voltage divider
  //          filtering, steady-band timer, automatic palm scan, and hard [ENTER] check.
  //   HOW  : Projects smoothed arrow-key input vector `(smoothFx, smoothFy)` onto the
  //          wheel's tangent `(-sin θ, cos θ)` to compute torque alignment; drives omega
  //          against viscous drag (`1.95*ω + 0.25`); triggers smooth 0.24s hand re-grip
  //          near `θ = 2π` unless player transitions smoothly into Down/Left arrows.
  //   USES : `Math.hypot()`, `Math.sin()`, `Math.cos()`, `this.totalResistanceOhms()`.
  // -----------------------------------------------------------------------------------
  stepSimulation(dt, upHeld, rightHeld, downHeld, leftHeld, pinPressedOneBased, spacePressed, enterPressed = false) {
    this.uiTime += dt;
    if (this.fingerPressAnim > 0) this.fingerPressAnim = Math.max(0, this.fingerPressAnim - dt * 5);
    if (this.failResetTimer > 0) this.failResetTimer = Math.max(0, this.failResetTimer - dt);

    if (this.verified) {
      this.unlockDoneTimer += dt;
      if (this.unlockDoneTimer >= 0.65 || enterPressed || spacePressed) return DoorLockStatus.UNLOCKED;
      return DoorLockStatus.ACTIVE;
    }

    if (spacePressed) this.palmOnReader = !this.palmOnReader;
    if (pinPressedOneBased >= 1 && pinPressedOneBased <= 9) {
      const pi = pinPressedOneBased - 1;
      this.palmOnReader = false;
      this.activePinIdx = pi;
      this.pinActive[pi] = !this.pinActive[pi];
      this.fingerPressAnim = 1.0;
    }

    const targetBlend = this.palmOnReader ? 1 : 0;
    this.palmBlend += (targetBlend - this.palmBlend) * Math.min(1, dt * 11);

    const rawFx = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
    const rawFy = (downHeld ? 1 : 0) - (upHeld ? 1 : 0);
    const blendK = Math.min(1, dt * 10.5);
    this.smoothFx += (rawFx - this.smoothFx) * blendK;
    this.smoothFy += (rawFy - this.smoothFy) * blendK;

    if (this.reGripping) {
      this.reGripT += dt / 0.24;
      if (this.reGripT >= 1) {
        this.reGripping = false;
        this.reGripT = 0;
        this.handTheta = Math.PI;
      } else {
        this.handTheta = this.reGripStartTheta + (Math.PI - this.reGripStartTheta) * this.reGripT;
      }
      this.wheelOmega = Math.max(0, this.wheelOmega - dt * 0.45);
      this.torqueAlign = 0;
    } else {
      const fMag = Math.hypot(this.smoothFx, this.smoothFy);
      const tx = -Math.sin(this.handTheta);
      const ty = Math.cos(this.handTheta);
      const align = fMag > 0.08 ? (this.smoothFx * tx + this.smoothFy * ty) / fMag : 0;
      this.torqueAlign = Math.max(0, Math.min(1, align));

      const driveTorque = align > 0.12 ? align * fMag * 7.8 : 0;
      const drag = this.wheelOmega * 1.95 + 0.25;
      this.wheelOmega = Math.max(0, Math.min(3.85, this.wheelOmega + (driveTorque - drag) * dt));
      this.handTheta += this.wheelOmega * dt;

      if (this.handTheta >= Math.PI * 2 - 0.05) {
        if (downHeld || leftHeld) {
          this.handTheta -= Math.PI * 2;
        } else {
          this.reGripping = true;
          this.reGripT = 0;
          this.reGripStartTheta = this.handTheta;
        }
      } else if (this.handTheta < 0) {
        this.handTheta += Math.PI * 2;
      }
    }
    this.wheelAngle += this.wheelOmega * dt;

    const speedNorm = Math.max(0, Math.min(1.06, this.wheelOmega / 3.45));
    const ripple = (0.35 + 0.65 * (1 - this.torqueAlign)) * Math.sin(this.uiTime * 11) * 1.4;
    const targetEmf = speedNorm * 48 + (this.wheelOmega > 0.6 ? ripple : 0);
    this.rawEmf += (Math.max(0, targetEmf) - this.rawEmf) * Math.min(1, dt * 6);

    const rBox = this.totalResistanceOhms();
    const targetV = this.rawEmf * (LATCH_LOAD_OHMS / (LATCH_LOAD_OHMS + rBox));
    const capRate = targetV > this.loadVoltage ? 4.8 : (rBox >= 30 && rBox <= 50 ? 1.15 : 2.6);
    this.loadVoltage += (targetV - this.loadVoltage) * Math.min(1, dt * capRate);

    const inGreenBand = this.loadVoltage >= 21.8 && this.loadVoltage <= 26.2;
    if (inGreenBand && this.wheelOmega >= 2.2) {
      this.steadyTimer = Math.min(2, this.steadyTimer + dt);
    } else if (inGreenBand && this.palmOnReader && this.loadVoltage >= 21.8) {
      this.steadyTimer = Math.max(0, this.steadyTimer - dt * 0.25);
    } else {
      this.steadyTimer = Math.max(0, this.steadyTimer - dt * 1.5);
    }
    this.voltageStableOk = this.steadyTimer >= 0.35 && inGreenBand;

    if (enterPressed) {
      if (inGreenBand && (this.voltageStableOk || this.wheelOmega >= 1.5)) {
        this.palmOnReader = true;
        this.palmScanProg = 1;
        this.verified = true;
        this.unlockDoneTimer = 0;
        return DoorLockStatus.UNLOCKED;
      } else {
        this.pinActive.fill(false);
        this.palmOnReader = false;
        this.palmScanProg = 0;
        this.steadyTimer = 0;
        this.failResetTimer = 1.7;
        return DoorLockStatus.ACTIVE;
      }
    }

    if (this.palmOnReader && this.palmBlend >= 0.85 && inGreenBand && this.steadyTimer >= 0.20) {
      this.palmScanProg += dt / 1.05;
      if (this.palmScanProg >= 1) {
        this.palmScanProg = 1;
        this.verified = true;
        this.unlockDoneTimer = 0;
      }
    } else {
      this.palmScanProg = Math.max(0, this.palmScanProg - dt * 1.8);
    }
    return DoorLockStatus.ACTIVE;
  }

  updateAndDraw(ctx, dt, input, modalAlpha = 1) {
    if (input.justPressed('Escape')) return DoorLockStatus.CANCELLED;

    const upHeld = input.isDown('ArrowUp');
    const rightHeld = input.isDown('ArrowRight');
    const downHeld = input.isDown('ArrowDown');
    const leftHeld = input.isDown('ArrowLeft');
    const spaceTap = input.justPressed('Space');
    const enterTap = input.justPressed('Enter');

    let pinTap = 0;
    for (let k = 1; k <= 9; k++) {
      if (input.justPressed(`Digit${k}`) || input.justPressed(`Numpad${k}`)) { pinTap = k; break; }
    }
    let spaceOverride = spaceTap;
    if (pinTap === 0 && input.mouseClicked) {
      const mp = input.mouse;
      for (let i = 0; i < 9; i++) {
        const pc = CockpitDoorLockUI.pinScreenPos(i);
        if (Math.hypot(mp.x - pc.x, mp.y - pc.y) <= 18) { pinTap = i + 1; break; }
      }
      const pm = CockpitDoorLockUI.palmReaderCenterScreen();
      if (pinTap === 0 && Math.hypot(mp.x - pm.x, mp.y - pm.y) <= 68) {
        spaceOverride = true;
      }
    }

    const st = this.stepSimulation(dt, upHeld, rightHeld, downHeld, leftHeld, pinTap, spaceOverride, enterTap);
    if (modalAlpha > 0.02) this.drawFullZoomed(ctx, modalAlpha);
    return st;
  }

  drawWorldWallUnit(ctx, doorUnlocked, uiT) {
    const dst = { x: 2018, y: 734, w: 44, h: 25 };
    ctx.save();
    // 3D mounting depth shadow + riveted dark steel housing bezel
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.fillRect(dst.x + 3, dst.y + 4, dst.w + 1, dst.h + 1);
    ctx.fillStyle = 'rgba(20, 26, 22, 0.96)';
    ctx.fillRect(dst.x - 2, dst.y - 2, dst.w + 4, dst.h + 4);
    if (this.wallMiniTex) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.wallMiniTex, dst.x, dst.y, dst.w, dst.h);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.fillStyle = rgba(68, 76, 58, 255);
      ctx.fillRect(dst.x, dst.y, dst.w, dst.h);
    }
    drawLine(ctx, dst.x - 1, dst.y - 1, dst.x + dst.w + 1, dst.y - 1, 1, 'rgba(156,168,142,0.55)');
    const pulse = 0.5 + 0.5 * Math.sin(uiT * 5);
    const led = doorUnlocked ? rgba(88, 224, 128, 255) : rgba(212, 168, 72, Math.floor(150 + 95 * pulse));
    strokeRect(ctx, dst.x - 1, dst.y - 1, dst.w + 2, dst.h + 2, 1.2, doorUnlocked ? rgba(92, 198, 126, 200) : rgba(216, 174, 78, 205));
    ctx.fillStyle = led;
    ctx.fillRect(dst.x + 6, dst.y + 6, 6, 5);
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
      ctx.fillStyle = rgba(64, 70, 58, a);
      ctx.fillRect(0, 0, 1280, 720);
    }

    ctx.fillStyle = rgba(14, 18, 22, Math.floor((235 * a) / 255));
    ctx.fillRect(468, 92, 686, 36);
    strokeRect(ctx, 468, 92, 686, 36, 1, rgba(96, 114, 96, a));
    drawPixelText(ctx, '1. CRANK [UP/RIGHT] -> 2. COUNT & TOGGLE PINS [1-9] -> 3. [SPACE] PALM',
      484, 105, { r: 235, g: 242, b: 226, a }, 1);

    const palmC = CockpitDoorLockUI.palmReaderCenterScreen();
    drawWholePalmGlassEmblem(ctx, palmC, this.palmScanProg, this.verified, this.palmOnReader && this.palmBlend >= 0.85, this.uiTime, a);

    ctx.fillStyle = rgba(16, 28, 24, a);
    ctx.fillRect(314, 160, 100, 74);
    strokeRect(ctx, 314, 160, 100, 74, 1, rgba(58, 120, 82, a));
    if (this.verified) {
      drawPixelText(ctx, 'VERIFIED', 324, 178, { r: 108, g: 255, b: 158, a }, 1);
      drawPixelText(ctx, 'UNLOCKED', 324, 198, { r: 160, g: 255, b: 200, a }, 1);
    } else if (this.palmOnReader) {
      if (this.loadVoltage >= 21.8 && this.voltageStableOk) {
        drawPixelText(ctx, 'SCANNING', 324, 178, { r: 120, g: 255, b: 168, a }, 1);
        drawPixelText(ctx, `${Math.floor(this.palmScanProg * 100)} PCT`, 340, 198, { r: 248, g: 236, b: 130, a }, 1);
      } else {
        drawPixelText(ctx, 'NEED 24V', 330, 178, { r: 255, g: 118, b: 86, a }, 1);
        drawPixelText(ctx, 'STEADY!', 334, 198, { r: 255, g: 196, b: 88, a }, 1);
      }
    } else {
      drawPixelText(ctx, 'PLACE', 342, 172, { r: 138, g: 242, b: 174, a }, 1);
      drawPixelText(ctx, 'PALM', 346, 190, { r: 138, g: 242, b: 174, a }, 1);
      drawPixelText(ctx, '[SPACE]', 336, 210, { r: 250, g: 216, b: 112, a }, 1);
    }

    const pwrOk = this.loadVoltage >= 21.5;
    ctx.fillStyle = pwrOk ? rgba(78, 246, 132, a) : rgba(216, 62, 52, a);
    ctx.fillRect(314, 258, 8, 8);
    drawPixelText(ctx, pwrOk ? 'POWER: OK' : 'POWER: LOW', 328, 259,
      pwrOk ? { r: 150, g: 246, b: 178, a } : { r: 255, g: 146, b: 120, a }, 1);
    ctx.fillStyle = this.verified ? rgba(78, 246, 132, a) : rgba(216, 62, 52, a);
    ctx.fillRect(314, 278, 8, 8);
    drawPixelText(ctx, this.verified ? 'LOCK: OPEN' : 'LOCK: ACTIVE', 328, 279,
      this.verified ? { r: 150, g: 246, b: 178, a } : { r: 240, g: 210, b: 148, a }, 1);

    const isLow = this.loadVoltage < 21.8;
    const isSurge = this.loadVoltage > 26.2;
    const isOk = !isLow && !isSurge;

    const normV = Math.max(0, Math.min(1, this.loadVoltage / 40));
    const barX = 526, barY = 307, barW = 180, barH = 30;
    const barCol = isOk ? rgba(78, 236, 128, a) : (isSurge ? rgba(236, 76, 58, a) : rgba(238, 186, 58, a));
    ctx.fillStyle = rgba(18, 22, 26, a);
    ctx.fillRect(barX, barY, barW, barH);
    strokeRect(ctx, barX, barY, barW, barH, 1, rgba(54, 62, 70, a));
    ctx.fillStyle = barCol;
    ctx.fillRect(barX + 2, barY + 2, Math.floor((barW - 4) * normV), barH - 4);
    const okLeft = barX + Math.floor((barW - 4) * (21.8 / 40));
    const okRight = barX + Math.floor((barW - 4) * (26.2 / 40));
    strokeRect(ctx, okLeft, barY - 1, okRight - okLeft, barH + 2, 1.5, rgba(160, 255, 186, a));
    drawPixelText(ctx, `${String(Math.round(this.loadVoltage)).padStart(2, '0')}V`, barX + barW / 2 - 12, barY + 11, { r: 255, g: 255, b: 255, a }, 1);

    ctx.fillStyle = isLow ? rgba(250, 176, 56, a) : rgba(52, 34, 28, a);
    ctx.fillRect(553, 350, 14, 7);
    ctx.fillStyle = isOk ? rgba(82, 248, 134, a) : rgba(24, 48, 30, a);
    ctx.fillRect(612, 350, 14, 7);
    ctx.fillStyle = isSurge ? rgba(246, 68, 56, a) : rgba(54, 24, 24, a);
    ctx.fillRect(676, 350, 14, 7);

    drawPixelText(ctx, 'RESISTANCE BOX   -   NUM [1-9] TOGGLE PINS', 386, 434, { r: 226, g: 234, b: 242, a }, 1);
    for (let i = 0; i < 9; i++) {
      const p = CockpitDoorLockUI.pinScreenPos(i);
      const on = this.pinActive[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fillStyle = on ? rgba(196, 204, 212, a) : rgba(6, 7, 10, a);
      ctx.fill();
      ctx.strokeStyle = on ? rgba(240, 246, 252, a) : rgba(28, 30, 34, a);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const ohmStr = String(PIN_OHMS[i]);
      const keyBadge = `[${i + 1}]`;
      if (i < 4) {
        drawBoldText(ctx, ohmStr, p.x - (PIN_OHMS[i] >= 10 ? 8 : 4), p.y - 34, 15, a, { r: 246, g: 236, b: 196 });
        drawBoldText(ctx, keyBadge, p.x - 10, p.y + 15, 11, a, { r: 150, g: 178, b: 204 });
      } else if (i === 4) {
        drawBoldText(ctx, ohmStr, p.x + 17, p.y - 12, 15, a, { r: 246, g: 236, b: 196 });
        drawBoldText(ctx, keyBadge, p.x + 17, p.y + 5, 11, a, { r: 150, g: 178, b: 204 });
      } else {
        drawBoldText(ctx, ohmStr, p.x - 9, p.y + 17, 14, a, { r: 246, g: 236, b: 196 });
        drawBoldText(ctx, keyBadge, p.x - 10, p.y - 26, 11, a, { r: 150, g: 178, b: 204 });
      }
    }
    drawBoldText(ctx, 'COUNT PINS (1,2,5,5,10,15,20,30,50) FOR 24V', 392, 606, 12, a, { r: 176, g: 194, b: 210 });

    const genStatus = this.voltageStableOk ? 'STABLE' : (isSurge ? 'SURGE!' : (this.wheelOmega > 0.8 ? 'CHARGING' : 'UNSTABLE'));
    const genCol = this.voltageStableOk ? { r: 96, g: 248, b: 144, a } : (isSurge ? { r: 252, g: 84, b: 68, a } : { r: 255, g: 192, b: 78, a });
    drawPixelText(ctx, genStatus, 1022, 229, genCol, 1);

    const needlePivot = { x: 1004, y: 324 };
    const needleDeg = 208 + Math.max(0, Math.min(1, this.loadVoltage / 48)) * 124;
    const nRad = (needleDeg * Math.PI) / 180;
    const needleTip = { x: needlePivot.x + Math.cos(nRad) * 68, y: needlePivot.y + Math.sin(nRad) * 68 };
    drawLine(ctx, needlePivot.x, needlePivot.y, needleTip.x, needleTip.y, 4, rgba(208, 42, 34, a));
    ctx.fillStyle = rgba(42, 46, 52, a);
    ctx.beginPath(); ctx.arc(needlePivot.x, needlePivot.y, 7, 0, Math.PI * 2); ctx.fill();

    drawBoldText(ctx, `${this.loadVoltage.toFixed(1)}V   FLOW:${Math.floor(this.torqueAlign * 100)} PCT`, 916, 336, 15, a, genCol);

    const wCenter = CockpitDoorLockUI.wheelCenterScreen();
    if (this.wheelTex) {
      const destSz = this.wheelTex.width * 1.25;
      ctx.save();
      ctx.globalAlpha = a / 255;
      ctx.translate(wCenter.x, wCenter.y);
      ctx.rotate(this.wheelAngle);
      ctx.drawImage(this.wheelTex, -destSz * 0.5, -destSz * 0.5, destSz, destSz);
      ctx.restore();
    }

    const gripR = 96;
    const gripPos = { x: wCenter.x + Math.cos(this.handTheta) * gripR, y: wCenter.y + Math.sin(this.handTheta) * gripR };
    if (!this.verified) {
      const tang = { x: -Math.sin(this.handTheta), y: Math.cos(this.handTheta) };
      const cueTip = { x: gripPos.x + tang.x * 42, y: gripPos.y + tang.y * 42 };
      drawLine(ctx, gripPos.x, gripPos.y, cueTip.x, cueTip.y, 3, rgba(110, 226, 255, Math.floor((220 * a) / 255)));
      const arrowCue = this.handTheta < 3.65 ? '[UP]'
        : (this.handTheta < 4.35 ? '[UP+RIGHT]'
        : (this.handTheta < 5.20 ? '[RIGHT]'
        : (this.handTheta < 5.95 ? '[RIGHT/DN]' : '[NEXT STROKE]')));
      drawBoldText(ctx, arrowCue, cueTip.x - 24, cueTip.y - 20, 14, a, { r: 255, g: 232, b: 118 });
    }

    // Captain Wide Whole-Palm Hands
    const dip = this.reGripping ? Math.sin(this.reGripT * Math.PI) * 28 : 0;
    const rGrip = { x: gripPos.x, y: gripPos.y - dip };
    drawWholePalmHand(ctx, { x: 1185, y: 760 }, { x: rGrip.x + 56, y: rGrip.y + 68 }, rGrip, false, this.reGripping, 0, a);

    const pinTarget = CockpitDoorLockUI.pinScreenPos(this.activePinIdx);
    const lTarget = {
      x: pinTarget.x + (palmC.x - pinTarget.x) * this.palmBlend,
      y: pinTarget.y + (palmC.y - pinTarget.y) * this.palmBlend,
    };
    const lWrist = {
      x: lTarget.x - 42 - this.palmBlend * 14,
      y: lTarget.y + 74 + this.palmBlend * 16,
    };
    const showOpenPalm = this.palmBlend >= 0.35;
    const pressDip = showOpenPalm ? 0 : this.fingerPressAnim * 7;
    drawWholePalmHand(ctx, { x: 115, y: 760 }, lWrist, lTarget, true, true, pressDip, a);

    if (this.failResetTimer > 0) {
      ctx.fillStyle = rgba(88, 22, 22, a);
      ctx.fillRect(280, 312, 720, 62);
      strokeRect(ctx, 280, 312, 720, 62, 3, rgba(255, 92, 82, a));
      drawPixelText(ctx, 'VOLTAGE NOT 24V STEADY - RESISTANCE PINS RESET!', 320, 335, { r: 255, g: 228, b: 220, a }, 2);
    }

    ctx.fillStyle = rgba(12, 16, 22, Math.floor((225 * a) / 255));
    ctx.fillRect(20, 684, 1240, 28);
    strokeRect(ctx, 20, 684, 1240, 28, 1, rgba(96, 118, 108, a));
    drawPixelText(ctx, '[UP/RT] CRANK TORQUE  |  [1-9] PINS  |  [SPACE] PALM  |  [ENTER] VALIDATE  |  [ESC] LEAVE LEVEL',
      42, 692, { r: 234, g: 242, b: 226, a }, 1);
  }
}
