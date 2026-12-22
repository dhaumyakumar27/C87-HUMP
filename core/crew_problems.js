// C-87 Liberator Express: 6 Captain-Assisted Crew Problems + World Cargo, Thermal Freeze & Sky SOS Flare
// 1. JUMPER_PINS      (3x4=12, 2x8=16, etc. -> 6 Multi-Pin Plugs seated onto PCB Header Board)
// 2. PANEL_CRACK_CUT  (Cut 6x6 aluminum sheet <= 3 cuts via Guillotine Shear to patch 8x6 L-crack)
// 3. CG_CARGO_DIST    (Redistribute 7 tail supplies of distinct weight/size/shape for Center of Gravity -> NPC hauls)
// 4. HEATER_POWER     (Stewart-Warner South-Wind Heater power tuning >= 30m OR <30m freeze-to-start failure logic)
// 5. FUEL_CG_TRANSFER (Center-of-Gravity crossfeed transfer between Main/Aux Wing Cells & Forward Reserve Tank)
// 6. SOS_SIGNAL       (Choose Himalayan Storm-piercing Crimson Red SOS (... --- ...) High Chute Flare for NPC)

import { drawPixelText, drawBoldText, drawLine, strokeRect, measureMonoWidth, rgba } from './font.js';
import { drawWholePalmHand } from '../character/hands.js';

export const BAY_ARMS = [-3.0, -1.5, 0.0, +1.5, +3.0];
export const BAY_WORLD_X = [560, 770, 1130, 1580, 2060];

export class WorldCargoSystem {
  constructor() {
    this.items = [];
    this.haulDispatched = false;
    this.reset();
  }

  reset() {
    this.haulDispatched = false;
    this.items = [
      { id: 0, name: 'AMMO CHEST',   weightKg: 180, wPx: 26, hPx: 22, shape: 'AMMO_BOX',     tint: { r: 136, g:  98, b:  52 }, bayIdx: 0, targetBayIdx: 0, worldX: 344, worldY: 896, beingCarried: false },
      { id: 1, name: 'AV-OIL DRUM',  weightKg: 240, wPx: 22, hPx: 34, shape: 'OIL_DRUM',     tint: { r:  78, g: 108, b:  62 }, bayIdx: 0, targetBayIdx: 0, worldX: 372, worldY: 896, beingCarried: false },
      { id: 2, name: 'HYD JACK',     weightKg: 140, wPx: 32, hPx: 18, shape: 'HYD_JACK',     tint: { r: 186, g:  62, b:  48 }, bayIdx: 0, targetBayIdx: 0, worldX: 560, worldY: 928, beingCarried: false },
      { id: 3, name: 'SCR-274 BOX',  weightKg:  90, wPx: 20, hPx: 20, shape: 'RADIO_CASE',   tint: { r:  88, g: 110, b: 128 }, bayIdx: 0, targetBayIdx: 0, worldX: 592, worldY: 928, beingCarried: false },
      { id: 4, name: 'N2 CYLINDER',  weightKg: 160, wPx: 16, hPx: 38, shape: 'N2_CYLINDER',  tint: { r:  72, g: 138, b: 204 }, bayIdx: 0, targetBayIdx: 0, worldX: 620, worldY: 928, beingCarried: false },
      { id: 5, name: 'MAGS CRATE',   weightKg: 110, wPx: 36, hPx: 16, shape: 'MAGS_CRATE',   tint: { r: 174, g: 134, b:  74 }, bayIdx: 0, targetBayIdx: 0, worldX: 656, worldY: 928, beingCarried: false },
      { id: 6, name: 'R-1830 BLOCK', weightKg: 300, wPx: 34, hPx: 30, shape: 'ENGINE_BLOCK', tint: { r:  96, g: 104, b: 114 }, bayIdx: 0, targetBayIdx: 0, worldX: 728, worldY: 928, beingCarried: false },
    ];
  }

  nextItemNeedingHaul() {
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].beingCarried && this.items[i].bayIdx !== this.items[i].targetBayIdx) return i;
    }
    return -1;
  }

  computeSlotWorldX(itemId, bayIdx) {
    const bi = Math.max(0, Math.min(4, bayIdx));
    const base = BAY_WORLD_X[bi];
    let slot = 0;
    for (let i = 0; i < itemId; i++) if (this.items[i].targetBayIdx === bi) slot++;
    return Math.max(345, Math.min(2175, base + (slot - 1) * 32));
  }

  static computeCG(bays, specs) {
    let totalW = 0;
    let moment = 0;
    const bayKg = [0, 0, 0, 0, 0];
    for (let i = 0; i < specs.length; i++) {
      const b = Math.max(0, Math.min(4, bays[i]));
      const w = specs[i].weightKg;
      totalW += w;
      moment += w * BAY_ARMS[b];
      bayKg[b] += w;
    }
    return {
      cg: totalW > 0 ? moment / totalW : 0,
      tailKg: bayKg[0],
      bayKg,
    };
  }

  static drawShapeIcon(ctx, cx, bottomY, item, scale = 1, alpha = 255) {
    const w = item.wPx * scale;
    const h = item.hPx * scale;
    const x = cx - w * 0.5;
    const y = bottomY - h;
    const c = rgba(item.tint.r, item.tint.g, item.tint.b, alpha);
    const out = rgba(22, 20, 18, alpha);
    if (item.shape === 'AMMO_BOX') {
      ctx.fillStyle = c; ctx.fillRect(x, y, w, h);
      strokeRect(ctx, x, y, w, h, 1.5, out);
      drawLine(ctx, x + 2, y + h * 0.45, x + w - 2, y + h * 0.45, 2, rgba(208, 178, 84, alpha));
    } else if (item.shape === 'OIL_DRUM') {
      ctx.fillStyle = c; ctx.fillRect(x, y, w, h);
      strokeRect(ctx, x, y, w, h, 1.5, out);
      ctx.fillStyle = rgba(228, 192, 56, alpha);
      ctx.fillRect(x + 1, y + h * 0.35, w - 2, Math.max(3, h * 0.16));
      drawLine(ctx, x, y + h * 0.72, x + w, y + h * 0.72, 2, out);
    } else if (item.shape === 'HYD_JACK') {
      ctx.fillStyle = c; ctx.fillRect(x, y + h * 0.45, w, h * 0.55);
      strokeRect(ctx, x, y + h * 0.45, w, h * 0.55, 1.5, out);
      ctx.fillStyle = rgba(216, 224, 232, alpha);
      ctx.fillRect(cx - 3 * scale, y, 6 * scale, h * 0.5);
      drawLine(ctx, cx, y + h * 0.35, x + w, y - 2 * scale, 2, rgba(230, 184, 70, alpha));
    } else if (item.shape === 'RADIO_CASE') {
      ctx.fillStyle = c; ctx.fillRect(x, y, w, h);
      strokeRect(ctx, x, y, w, h, 1.5, rgba(150, 212, 238, alpha));
      ctx.fillStyle = rgba(240, 210, 90, alpha);
      ctx.beginPath(); ctx.arc(cx - 3 * scale, y + h * 0.45, 2.5 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(96, 232, 138, alpha);
      ctx.beginPath(); ctx.arc(cx + 4 * scale, y + h * 0.45, 2.5 * scale, 0, Math.PI * 2); ctx.fill();
    } else if (item.shape === 'N2_CYLINDER') {
      ctx.beginPath(); ctx.roundRect(x, y + 3 * scale, w, h - 3 * scale, 4);
      ctx.fillStyle = c; ctx.fill();
      ctx.strokeStyle = out; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = rgba(218, 174, 62, alpha);
      ctx.fillRect(cx - 3 * scale, y, 6 * scale, 5 * scale);
    } else if (item.shape === 'MAGS_CRATE') {
      ctx.fillStyle = c; ctx.fillRect(x, y, w, h);
      strokeRect(ctx, x, y, w, h, 1.5, out);
      drawLine(ctx, x + 3, y + 2, x + w - 3, y + h - 2, 1.5, rgba(110, 78, 36, alpha));
      drawLine(ctx, x + 3, y + h - 2, x + w - 3, y + 2, 1.5, rgba(110, 78, 36, alpha));
    } else {
      ctx.fillStyle = c; ctx.fillRect(x, y, w, h);
      strokeRect(ctx, x, y, w, h, 2, out);
      ctx.fillStyle = rgba(62, 68, 76, alpha);
      ctx.beginPath(); ctx.arc(cx, y + h * 0.5, Math.min(w, h) * 0.36, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(226, 138, 62, alpha);
      ctx.beginPath(); ctx.arc(cx, y + h * 0.5, Math.min(w, h) * 0.14, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawWorldAll(ctx) {
    for (const item of this.items) {
      if (item.beingCarried) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.47)';
      ctx.beginPath();
      ctx.ellipse(Math.round(item.worldX), Math.round(item.worldY), Math.round(item.wPx * 0.52), 3, 0, 0, Math.PI * 2);
      ctx.fill();
      WorldCargoSystem.drawShapeIcon(ctx, item.worldX, item.worldY, item, 1, 255);
    }
  }
}

export class HeaterThermalState {
  static kAmbientStormC = -20;
  static kWattsPerDeg = 75;
  static kPoolWh = 1350;
  static kMinSafeTempC = 10;
  static kMaxEcoTempC = 16;

  constructor() {
    this.reset();
  }

  reset() {
    this.tempSetC = 24;
    this.engaged = false;
    this.safeEndurance = false;
    this.fuelSecRemaining = 1800;
    this.totalFuelSec = 1800;
    this.cabinTempC = 8;
    this.fuelDepletedFreeze = false;
    this.freezeEscalationTimer = 0;
    this.freezePauseTriggered = false;
  }

  static wattsForTemp(tc) {
    return Math.max(100, HeaterThermalState.kWattsPerDeg * (tc - HeaterThermalState.kAmbientStormC));
  }

  static runtimeSecForTemp(tc) {
    return (HeaterThermalState.kPoolWh / HeaterThermalState.wattsForTemp(tc)) * 3600;
  }

  frostAlpha() {
    if (!this.fuelDepletedFreeze) return 0;
    return Math.max(0, Math.min(1, this.freezeEscalationTimer / 12));
  }

  commitSetpoint(tc) {
    this.tempSetC = Math.max(HeaterThermalState.kMinSafeTempC, Math.min(32, tc));
    this.engaged = true;
    this.fuelDepletedFreeze = false;
    this.freezeEscalationTimer = 0;
    this.freezePauseTriggered = false;
    this.totalFuelSec = HeaterThermalState.runtimeSecForTemp(this.tempSetC);
    this.fuelSecRemaining = this.totalFuelSec;
    this.safeEndurance = this.tempSetC >= HeaterThermalState.kMinSafeTempC && this.tempSetC <= HeaterThermalState.kMaxEcoTempC + 0.01;
    this.cabinTempC = this.tempSetC;
  }

  stepWorldThermal(dt, activeMission) {
    if (!activeMission || !this.engaged || this.freezePauseTriggered) return;
    if (!this.fuelDepletedFreeze) {
      this.fuelSecRemaining = Math.max(0, this.fuelSecRemaining - dt);
      this.cabinTempC += (this.tempSetC - this.cabinTempC) * Math.min(1, dt * 1.5);
      if (this.fuelSecRemaining <= 0) {
        this.fuelDepletedFreeze = true;
        this.freezeEscalationTimer = 0;
      }
    } else {
      this.freezeEscalationTimer += dt;
      this.cabinTempC = Math.max(HeaterThermalState.kAmbientStormC, this.cabinTempC - 2.6 * dt);
      if (this.freezeEscalationTimer >= 12) {
        this.freezePauseTriggered = true;
      }
    }
  }
}

export class SosFlareWorldEffect {
  constructor() {
    this.reset();
  }

  reset() {
    this.pendingNpcLaunch = false;
    this.launched = false;
    this.x = 1712;
    this.y = 730;
    this.vx = -14;
    this.vy = -96;
    this.age = 0;
  }

  static isSosLitAt(t) {
    let c = Math.max(0, t) % 9.9;
    if (c < 1.8) return (c % 0.6) < 0.3;
    c -= 2.4;
    if (c < 0) return false;
    if (c < 3.6) return (c % 1.2) < 0.9;
    c -= 4.2;
    if (c < 0) return false;
    if (c < 1.8) return (c % 0.6) < 0.3;
    return false;
  }

  update(dt) {
    if (!this.launched) return;
    this.age += dt;
    if (this.age < 2.2) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vy *= Math.max(0.2, 1 - dt * 0.75);
    } else {
      this.x += (-18 + Math.sin(this.age * 1.4) * 8) * dt;
      this.y = Math.min(620, this.y + 6.5 * dt);
    }
  }

  drawInWorld(ctx) {
    if (!this.launched) return;
    const lit = SosFlareWorldEffect.isSosLitAt(this.age);
    if (this.age >= 1.6) {
      ctx.fillStyle = rgba(220, 224, 230, 220);
      ctx.beginPath();
      ctx.arc(this.x, this.y - 22, 16, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      drawLine(ctx, this.x - 14, this.y - 22, this.x, this.y, 1.2, rgba(180, 190, 200, 170));
      drawLine(ctx, this.x + 14, this.y - 22, this.x, this.y, 1.2, rgba(180, 190, 200, 170));
    }
    if (lit) {
      const g = ctx.createRadialGradient(this.x, this.y, 2, this.x, this.y, 34);
      g.addColorStop(0, 'rgba(255,68,52,0.85)');
      g.addColorStop(1, 'rgba(255,40,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(this.x, this.y, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(this.x, this.y, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = rgba(120, 42, 38, 220);
      ctx.beginPath(); ctx.arc(this.x, this.y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export const SolveOutcome = {
  ACTIVE: 'ACTIVE',
  SOLVED_CLEAN: 'SOLVED_CLEAN',
  SOLVED_HEATER_RISKY: 'SOLVED_HEATER_RISKY',
  CANCELLED: 'CANCELLED',
};

const JUMPERS = [
  { strands: 3, powerEach: 4, tag: '3 x 4', color: { r: 242, g: 204, b: 68 } },
  { strands: 2, powerEach: 8, tag: '2 x 8', color: { r: 234, g:  74, b: 62 } },
  { strands: 4, powerEach: 5, tag: '4 x 5', color: { r:  74, g: 208, b: 244 } },
  { strands: 3, powerEach: 6, tag: '3 x 6', color: { r:  88, g: 228, b: 128 } },
  { strands: 5, powerEach: 3, tag: '5 x 3', color: { r: 246, g: 148, b: 54 } },
  { strands: 2, powerEach: 7, tag: '2 x 7', color: { r: 208, g: 162, b: 246 } },
];
const SOCKET_PINS = [16, 12, 20, 14, 18, 15];

const FUEL_SPECS = [
  { label: 'T1:AFT AUX',  arm: -2, maxGal: 400, initGal: 360 },
  { label: 'T2:L/W MAIN', arm: -1, maxGal: 500, initGal: 260 },
  { label: 'T3:CTR COLL', arm:  0, maxGal: 400, initGal: 180 },
  { label: 'T4:R/W AUX',  arm: +1, maxGal: 400, initGal: 100 },
  { label: 'RESV 5:FWD',  arm: +2, maxGal: 500, initGal: 100 },
];

export class CrewProblemsUI {
  constructor(assets) {
    this.texPanels = {
      JUMPER_PINS: assets.p1JumperPanel,
      CG_CARGO_DIST: assets.p2CargoCgPanel,
      PANEL_CRACK_CUT: assets.p3HullCrackBg,
      SOS_SIGNAL: assets.p4FlareTorchBg,
      FUEL_CG_TRANSFER: assets.p5FuelCgPanel,
      HEATER_POWER: assets.p6HeaterPanel,
    };
    this.texWalls = [
      assets.p1JumperWall,
      assets.p3CrackWall,
      assets.p2CargoCgWall,
      assets.p5FuelCgWall,
      assets.p4TorchWall,
      assets.p6HeaterWall,
    ];

    this.kind = 'NONE';
    this.assistFailIdx = -1;
    this.title = '';
    this.uiTime = 0;
    this.solvedFlash = false;
    this.riskySolve = false;
    this.failResetTimer = 0;
    this.failResetMsg = '';

    this.jumperLeftSel = 0;
    this.jumperRightCursor = 0;
    this.jumperPlugged = new Array(6).fill(-1);
    this.jumperPlugAnim = 0;

    this.pieces = [];
    this.selPiece = 0;
    this.cutHoriz = false;
    this.cutLine = 4;
    this.cutsUsed = 0;
    this.placeCursorX = 0;
    this.placeCursorY = 0;
    this.cutFocusLeft = true;
    this.shearBladeAnim = 0;

    this.cargoSel = 0;
    this.plannedBays = new Array(7).fill(0);
    this.cargoSpecs = [];

    this.heaterDraftC = 24;
    this.smoothDialTempC = 24;

    this.fuelGal = [360, 260, 180, 100, 100];
    this.fuelKnobDeg = [-48, 0, 0, 0, 48];
    this.fuelSrc = 0;
    this.fuelDst = 4;
    this.fuelKnobFocus = 0;
    this.fuelFlowAnim = 0;

    this.sosCursor = 0;
    this.sosColor = 0;
    this.sosPattern = 1;
    this.sosTiming = 0;
    this.sosAltLen = 0;
    this.sosRingDeg = [0, 32, 0, 0];
  }

  static worldToolWallRect(failIdx) {
    switch (failIdx) {
      case 0: return { x:  716, y: 868, w: 48, h: 27 };
      case 1: return { x:  968, y: 738, w: 48, h: 27 };
      case 2: return { x: 1416, y: 738, w: 48, h: 27 };
      case 3: return { x: 1448, y: 868, w: 48, h: 27 };
      case 4: return { x: 1672, y: 738, w: 48, h: 27 };
      case 5: return { x: 2120, y: 868, w: 48, h: 27 };
      default: return { x: 0, y: 0, w: 0, h: 0 };
    }
  }

  static worldToolZoomCenter(puzzleType, failIdx) {
    let idx = failIdx;
    if (puzzleType === 'JUMPER_PINS') idx = 0;
    else if (puzzleType === 'PANEL_CRACK_CUT') idx = 1;
    else if (puzzleType === 'CG_CARGO_DIST') idx = 2;
    else if (puzzleType === 'FUEL_CG_TRANSFER') idx = 3;
    else if (puzzleType === 'SOS_SIGNAL') idx = 4;
    else if (puzzleType === 'HEATER_POWER') idx = 5;
    const r = CrewProblemsUI.worldToolWallRect(idx);
    return { x: r.x + r.w * 0.5, y: r.y + r.h * 0.5 };
  }

  drawWorldCrewWallTools(ctx) {
    for (let i = 0; i < 6; i++) {
      const dst = CrewProblemsUI.worldToolWallRect(i);
      const img = this.texWalls[i];
      if (img) ctx.drawImage(img, dst.x, dst.y, dst.w, dst.h);
      else {
        ctx.fillStyle = rgba(48, 54, 48, 255);
        ctx.fillRect(dst.x, dst.y, dst.w, dst.h);
        strokeRect(ctx, dst.x, dst.y, dst.w, dst.h, 1, rgba(96, 104, 92, 255));
      }
    }
  }

  open(failIdx, label, puzzleType, worldCargo, thermal) {
    this.assistFailIdx = failIdx;
    this.title = label;
    this.uiTime = 0;
    this.solvedFlash = false;
    this.riskySolve = false;
    this.failResetTimer = 0;
    this.failResetMsg = '';

    if (puzzleType === 'JUMPER_PINS' || failIdx === 0) {
      this.kind = 'JUMPER_PINS';
      this.jumperLeftSel = 0;
      this.jumperRightCursor = 0;
      this.jumperPlugged.fill(-1);
      this.jumperPlugAnim = 0;
      return true;
    }
    if (puzzleType === 'PANEL_CRACK_CUT' || failIdx === 1) {
      this.kind = 'PANEL_CRACK_CUT';
      this.resetSheet();
      return true;
    }
    if (puzzleType === 'CG_CARGO_DIST' || failIdx === 2) {
      this.kind = 'CG_CARGO_DIST';
      this.cargoSel = 0;
      this.cargoSpecs = worldCargo.items;
      for (let i = 0; i < 7; i++) this.plannedBays[i] = worldCargo.items[i].bayIdx;
      return true;
    }
    if (puzzleType === 'FUEL_CG_TRANSFER' || failIdx === 3) {
      this.kind = 'FUEL_CG_TRANSFER';
      for (let i = 0; i < 5; i++) {
        this.fuelGal[i] = FUEL_SPECS[i].initGal;
        this.fuelKnobDeg[i] = i === 0 ? -48 : (i === 4 ? 48 : 0);
      }
      this.fuelSrc = 0; this.fuelDst = 4; this.fuelKnobFocus = 0; this.fuelFlowAnim = 0;
      return true;
    }
    if (puzzleType === 'SOS_SIGNAL' || failIdx === 4) {
      this.kind = 'SOS_SIGNAL';
      this.sosCursor = 0; this.sosColor = 0; this.sosPattern = 1; this.sosTiming = 0; this.sosAltLen = 0;
      this.sosRingDeg = [0, 32, 0, 0];
      return true;
    }
    if (puzzleType === 'HEATER_POWER' || failIdx === 5) {
      this.kind = 'HEATER_POWER';
      this.heaterDraftC = thermal.engaged ? thermal.tempSetC : 24;
      this.smoothDialTempC = this.heaterDraftC;
      return true;
    }
    return false;
  }

  close() { this.kind = 'NONE'; }

  connectJumper(bundleIdx, socketIdx) {
    if (bundleIdx < 0 || bundleIdx >= 6 || socketIdx < 0 || socketIdx >= 6) return;
    for (let i = 0; i < 6; i++) if (this.jumperPlugged[i] === socketIdx) this.jumperPlugged[i] = -1;
    this.jumperPlugged[bundleIdx] = socketIdx;
    this.jumperPlugAnim = 1;
  }

  allJumpersMatched() {
    for (let i = 0; i < 6; i++) {
      const s = this.jumperPlugged[i];
      if (s < 0 || s >= 6) return false;
      if (JUMPERS[i].strands * JUMPERS[i].powerEach !== SOCKET_PINS[s]) return false;
    }
    return true;
  }

  resetSheet() {
    this.pieces = [{ x: 0, y: 0, w: 6, h: 6, placed: false, rot: false, placeX: 0, placeY: 0 }];
    this.selPiece = 0;
    this.cutHoriz = false;
    this.cutLine = 4;
    this.cutsUsed = 0;
    this.placeCursorX = 0;
    this.placeCursorY = 0;
    this.cutFocusLeft = true;
    this.shearBladeAnim = 0;
  }

  static isLGapCell(gx, gy) {
    if (gx < 0 || gx >= 8 || gy < 0 || gy >= 6) return false;
    return gx < 4 || gy >= 3;
  }

  occupantAtLCell(gx, gy) {
    for (let p = 0; p < this.pieces.length; p++) {
      const pc = this.pieces[p];
      if (!pc.placed) continue;
      const pw = pc.rot ? pc.h : pc.w;
      const ph = pc.rot ? pc.w : pc.h;
      if (gx >= pc.placeX && gx < pc.placeX + pw && gy >= pc.placeY && gy < pc.placeY + ph) return p;
    }
    return -1;
  }

  countFilledLCells() {
    let c = 0;
    for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) if (CrewProblemsUI.isLGapCell(x, y) && this.occupantAtLCell(x, y) >= 0) c++;
    return c;
  }

  canPlacePieceAt(pIdx, gx, gy) {
    if (pIdx < 0 || pIdx >= this.pieces.length) return false;
    const p = this.pieces[pIdx];
    const pw = p.rot ? p.h : p.w;
    const ph = p.rot ? p.w : p.h;
    for (let dy = 0; dy < ph; dy++) {
      for (let dx = 0; dx < pw; dx++) {
        const cx = gx + dx;
        const cy = gy + dy;
        if (!CrewProblemsUI.isLGapCell(cx, cy)) return false;
        const occ = this.occupantAtLCell(cx, cy);
        if (occ >= 0 && occ !== pIdx) return false;
      }
    }
    return true;
  }

  performCut() {
    if (this.cutsUsed >= 3 || this.selPiece < 0 || this.selPiece >= this.pieces.length) return false;
    const p = this.pieces[this.selPiece];
    if (p.placed) return false;
    const dim = this.cutHoriz ? p.h : p.w;
    if (dim <= 1) return false;
    const c = Math.max(1, Math.min(dim - 1, this.cutLine));
    const a = { ...p };
    const b = { ...p };
    if (this.cutHoriz) {
      a.h = c; b.y = p.y + c; b.h = p.h - c;
    } else {
      a.w = c; b.x = p.x + c; b.w = p.w - c;
    }
    this.pieces[this.selPiece] = a;
    this.pieces.push(b);
    this.cutsUsed++;
    this.shearBladeAnim = 1.0;
    this.cutLine = Math.max(1, this.cutLine);
    return true;
  }

  placeSelectedAt(gx, gy) {
    if (!this.canPlacePieceAt(this.selPiece, gx, gy)) return false;
    this.pieces[this.selPiece].placed = true;
    this.pieces[this.selPiece].placeX = gx;
    this.pieces[this.selPiece].placeY = gy;
    for (let i = 0; i < this.pieces.length; i++) if (!this.pieces[i].placed) { this.selPiece = i; break; }
    this.shearBladeAnim = 0.6;
    return true;
  }

  allCrackPatched() { return this.cutsUsed <= 3 && this.countFilledLCells() === 36; }

  cargoCgBalanced() {
    const res = WorldCargoSystem.computeCG(this.plannedBays, this.cargoSpecs);
    return { ...res, ok: Math.abs(res.cg) <= 0.005 && res.tailKg <= 350 };
  }

  cycleFuelKnob(tankIdx, dir) {
    if (tankIdx < 0 || tankIdx >= 5) return;
    const cur = this.fuelSrc === tankIdx ? -1 : (this.fuelDst === tankIdx ? +1 : 0);
    const next = dir > 0 ? (cur === -1 ? 0 : (cur === 0 ? +1 : -1)) : (cur === +1 ? 0 : (cur === 0 ? -1 : +1));
    if (next === -1) {
      this.fuelSrc = tankIdx;
      if (this.fuelDst === tankIdx) this.fuelDst = -1;
    } else if (next === 0) {
      if (this.fuelSrc === tankIdx) this.fuelSrc = -1;
      if (this.fuelDst === tankIdx) this.fuelDst = -1;
    } else {
      this.fuelDst = tankIdx;
      if (this.fuelSrc === tankIdx) this.fuelSrc = -1;
    }
    this.syncKnobAnglesImmediate();
  }

  syncKnobAnglesImmediate() {
    for (let i = 0; i < 5; i++) this.fuelKnobDeg[i] = this.fuelSrc === i ? -48 : (this.fuelDst === i ? 48 : 0);
  }

  computeFuelCg() {
    let tot = 0;
    let mom = 0;
    for (let i = 0; i < 5; i++) { tot += this.fuelGal[i]; mom += this.fuelGal[i] * FUEL_SPECS[i].arm; }
    return { tot, cg: tot > 0 ? mom / tot : 0 };
  }

  pumpFuel(amount) {
    if (this.fuelSrc === this.fuelDst || this.fuelSrc < 0 || this.fuelDst < 0) return 0;
    const space = FUEL_SPECS[this.fuelDst].maxGal - this.fuelGal[this.fuelDst];
    const delta = Math.min(amount, Math.min(this.fuelGal[this.fuelSrc], space));
    if (delta <= 0) return 0;
    this.fuelGal[this.fuelSrc] -= delta;
    this.fuelGal[this.fuelDst] += delta;
    this.fuelFlowAnim = 1;
    return delta;
  }

  fuelCgBalanced() {
    const { cg } = this.computeFuelCg();
    return Math.abs(cg) <= 0.005 && this.fuelGal[4] >= 220 && this.fuelGal[2] >= 150;
  }

  sosOptimal() { return this.sosColor === 2 && this.sosPattern === 2 && this.sosTiming === 1 && this.sosAltLen === 2; }

  commitToWorld(worldCargo, thermal, flare) {
    if (this.kind === 'CG_CARGO_DIST') {
      for (let i = 0; i < 7; i++) worldCargo.items[i].targetBayIdx = this.plannedBays[i];
      worldCargo.haulDispatched = true;
    } else if (this.kind === 'HEATER_POWER') {
      thermal.commitSetpoint(this.heaterDraftC);
    } else if (this.kind === 'SOS_SIGNAL') {
      flare.reset();
      flare.pendingNpcLaunch = true;
    }
  }

  submitCheck() {
    if (this.kind === 'JUMPER_PINS') {
      if (this.allJumpersMatched()) return SolveOutcome.SOLVED_CLEAN;
      this.jumperPlugged.fill(-1); this.jumperLeftSel = 0; this.jumperRightCursor = 0;
      this.failResetTimer = 1.8; this.failResetMsg = 'WRONG WIRING OR INCOMPLETE - BOARD RESET!';
      return SolveOutcome.ACTIVE;
    }
    if (this.kind === 'PANEL_CRACK_CUT') {
      if (this.allCrackPatched()) return SolveOutcome.SOLVED_CLEAN;
      this.resetSheet();
      this.failResetTimer = 1.8; this.failResetMsg = 'HULL GAP NOT 36/36 OR INVALID CUTS - RESET!';
      return SolveOutcome.ACTIVE;
    }
    if (this.kind === 'CG_CARGO_DIST') {
      if (this.cargoCgBalanced().ok) return SolveOutcome.SOLVED_CLEAN;
      for (let i = 0; i < 7; i++) this.plannedBays[i] = this.cargoSpecs[i].bayIdx;
      this.cargoSel = 0;
      this.failResetTimer = 1.8; this.failResetMsg = 'CG NOT LOCKED AT 0.000 OR TAIL >350KG - RESET!';
      return SolveOutcome.ACTIVE;
    }
    if (this.kind === 'HEATER_POWER') {
      if (this.heaterDraftC >= HeaterThermalState.kMinSafeTempC) {
        this.riskySolve = this.heaterDraftC > HeaterThermalState.kMaxEcoTempC + 0.01;
        return this.riskySolve ? SolveOutcome.SOLVED_HEATER_RISKY : SolveOutcome.SOLVED_CLEAN;
      }
      this.heaterDraftC = 24; this.smoothDialTempC = 24;
      this.failResetTimer = 1.8; this.failResetMsg = 'CABIN TOO COLD (<10 C FREEZE RISK) - RESET!';
      return SolveOutcome.ACTIVE;
    }
    if (this.kind === 'FUEL_CG_TRANSFER') {
      if (this.fuelCgBalanced()) return SolveOutcome.SOLVED_CLEAN;
      for (let i = 0; i < 5; i++) {
        this.fuelGal[i] = FUEL_SPECS[i].initGal;
        this.fuelKnobDeg[i] = i === 0 ? -48 : (i === 4 ? 48 : 0);
      }
      this.fuelSrc = 0; this.fuelDst = 4; this.fuelKnobFocus = 0; this.fuelFlowAnim = 0;
      this.failResetTimer = 1.8; this.failResetMsg = 'NEED CG=0.000, RESV5>=220 & CTR3>=150 - RESET!';
      return SolveOutcome.ACTIVE;
    }
    if (this.kind === 'SOS_SIGNAL') {
      if (this.sosOptimal()) return SolveOutcome.SOLVED_CLEAN;
      this.sosCursor = 0; this.sosColor = 0; this.sosPattern = 1; this.sosTiming = 0; this.sosAltLen = 0;
      this.sosRingDeg = [0, 32, 0, 0];
      this.failResetTimer = 1.8; this.failResetMsg = 'INVALID TORCH SIGNAL CONFIG - RINGS RESET!';
      return SolveOutcome.ACTIVE;
    }
    return SolveOutcome.ACTIVE;
  }

  updateAndDraw(ctx, dt, input, modalAlpha = 1) {
    this.uiTime += dt;
    if (this.jumperPlugAnim > 0) this.jumperPlugAnim = Math.max(0, this.jumperPlugAnim - dt * 3.5);
    if (this.shearBladeAnim > 0) this.shearBladeAnim = Math.max(0, this.shearBladeAnim - dt * 3.5);
    if (this.fuelFlowAnim > 0) this.fuelFlowAnim = Math.max(0, this.fuelFlowAnim - dt * 2.5);
    if (this.failResetTimer > 0) this.failResetTimer = Math.max(0, this.failResetTimer - dt);
    this.smoothDialTempC += (this.heaterDraftC - this.smoothDialTempC) * Math.min(1, dt * 8);
    for (let i = 0; i < 5; i++) {
      const targetDeg = this.fuelSrc === i ? -48 : (this.fuelDst === i ? 48 : 0);
      this.fuelKnobDeg[i] += (targetDeg - this.fuelKnobDeg[i]) * Math.min(1, dt * 12);
    }

    if (input.justPressed('Escape')) return SolveOutcome.CANCELLED;

    const upTap = input.justPressed('KeyW') || input.justPressed('ArrowUp');
    const dnTap = input.justPressed('KeyS') || input.justPressed('ArrowDown');
    let ltTap = input.justPressed('KeyA') || input.justPressed('ArrowLeft');
    let rtTap = input.justPressed('KeyD') || input.justPressed('ArrowRight');
    const spaceTap = input.justPressed('Space');
    const enterTap = input.justPressed('Enter');
    const actTap = spaceTap || enterTap;
    const mp = input.mouse;
    const inBox = (x, y, w, h) => input.mouseClicked && mp.x >= x && mp.x <= x + w && mp.y >= y && mp.y <= y + h;

    if (this.kind === 'JUMPER_PINS') {
      if (upTap) this.jumperLeftSel = (this.jumperLeftSel + 5) % 6;
      if (dnTap) this.jumperLeftSel = (this.jumperLeftSel + 1) % 6;
      if (ltTap) this.jumperRightCursor = (this.jumperRightCursor + 5) % 6;
      if (rtTap) this.jumperRightCursor = (this.jumperRightCursor + 1) % 6;
      if (spaceTap) this.connectJumper(this.jumperLeftSel, this.jumperRightCursor);
      if (input.justPressed('Backspace')) this.jumperPlugged[this.jumperLeftSel] = -1;
      for (let k = 0; k < 6; k++) {
        if (input.justPressed(`Digit${k + 1}`)) { this.jumperRightCursor = k; this.connectJumper(this.jumperLeftSel, k); }
        const yc = 200 + k * 70;
        if (inBox(90, yc - 24, 245, 48)) this.jumperLeftSel = k;
        if (inBox(700, yc - 26, 485, 52)) { this.jumperRightCursor = k; this.connectJumper(this.jumperLeftSel, k); }
      }
      if (enterTap) { const so = this.submitCheck(); if (so !== SolveOutcome.ACTIVE) return so; }
    } else if (this.kind === 'PANEL_CRACK_CUT') {
      if (input.justPressed('KeyZ') || inBox(1082, 554, 98, 28)) this.resetSheet();
      if (input.justPressed('KeyH') || inBox(628, 590, 92, 32)) { this.cutHoriz = true; this.cutFocusLeft = true; }
      if (input.justPressed('KeyV') || inBox(726, 590, 92, 32)) { this.cutHoriz = false; this.cutFocusLeft = true; }
      if (input.justPressed('Tab')) this.cutFocusLeft = !this.cutFocusLeft;
      if (input.justPressed('KeyR') || inBox(936, 590, 92, 32)) {
        if (this.pieces[this.selPiece] && !this.pieces[this.selPiece].placed) this.pieces[this.selPiece].rot = !this.pieces[this.selPiece].rot;
      }
      for (let i = 0; i < this.pieces.length; i++) {
        if (inBox(92 + i * 116, 562, 108, 62)) {
          if (this.pieces[i].placed) this.pieces[i].placed = false;
          this.selPiece = i;
        }
        if (input.justPressed(`Digit${i + 1}`)) this.selPiece = i;
      }
      if (inBox(1034, 590, 146, 32)) this.cutFocusLeft = false;
      if (this.cutFocusLeft) {
        const sp = this.pieces[this.selPiece];
        const maxC = Math.max(1, (this.cutHoriz ? sp.h : sp.w) - 1);
        if (ltTap || upTap) this.cutLine = Math.max(1, this.cutLine - 1);
        if (rtTap || dnTap) this.cutLine = Math.min(maxC, this.cutLine + 1);
        this.cutLine = Math.max(1, Math.min(maxC, this.cutLine));
        if (input.justPressed('KeyC') || inBox(824, 590, 106, 32)) {
          if (this.performCut()) this.cutFocusLeft = false;
        }
      } else {
        if (ltTap) this.placeCursorX = Math.max(0, this.placeCursorX - 1);
        if (rtTap) this.placeCursorX = Math.min(7, this.placeCursorX + 1);
        if (upTap) this.placeCursorY = Math.max(0, this.placeCursorY - 1);
        if (dnTap) this.placeCursorY = Math.min(5, this.placeCursorY + 1);
        if (spaceTap || inBox(1034, 590, 146, 32)) this.placeSelectedAt(this.placeCursorX, this.placeCursorY);
      }
      if (inBox(674, 182, 8 * 58, 6 * 58)) {
        const gx = Math.floor((mp.x - 674) / 58);
        const gy = Math.floor((mp.y - 182) / 58);
        this.cutFocusLeft = false;
        this.placeCursorX = gx; this.placeCursorY = gy;
        const occ = this.occupantAtLCell(gx, gy);
        if (occ >= 0) { this.pieces[occ].placed = false; this.selPiece = occ; }
        else this.placeSelectedAt(gx, gy);
      }
      if (enterTap) { const so = this.submitCheck(); if (so !== SolveOutcome.ACTIVE) return so; }
    } else if (this.kind === 'CG_CARGO_DIST') {
      if (upTap) this.cargoSel = (this.cargoSel + 6) % 7;
      if (dnTap) this.cargoSel = (this.cargoSel + 1) % 7;
      if (ltTap) this.plannedBays[this.cargoSel] = Math.max(0, this.plannedBays[this.cargoSel] - 1);
      if (rtTap) this.plannedBays[this.cargoSel] = Math.min(4, this.plannedBays[this.cargoSel] + 1);
      for (let i = 0; i < 7; i++) if (inBox(88, 342 + i * 41, 456, 38)) this.cargoSel = i;
      for (let b = 0; b < 5; b++) {
        if (input.justPressed(`Digit${b + 1}`) || inBox(595 + Math.round(b * 122.5), 340, 115, 290)) {
          this.plannedBays[this.cargoSel] = b;
        }
      }
      if (actTap || inBox(85, 118, 1110, 142)) { const so = this.submitCheck(); if (so !== SolveOutcome.ACTIVE) return so; }
    } else if (this.kind === 'HEATER_POWER') {
      const step = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 5 : 1;
      if (ltTap || dnTap) this.heaterDraftC = Math.max(0, this.heaterDraftC - step);
      if (rtTap || upTap) this.heaterDraftC = Math.min(32, this.heaterDraftC + step);
      if (input.mouseClicked && Math.hypot(mp.x - 460, mp.y - 490) <= 60) {
        this.heaterDraftC = mp.x < 460 ? Math.max(0, this.heaterDraftC - 2) : Math.min(32, this.heaterDraftC + 2);
      }
      if (actTap || inBox(655, 555, 540, 70)) { const so = this.submitCheck(); if (so !== SolveOutcome.ACTIVE) return so; }
    } else if (this.kind === 'FUEL_CG_TRANSFER') {
      if (ltTap) this.fuelKnobFocus = (this.fuelKnobFocus + 4) % 5;
      if (rtTap) this.fuelKnobFocus = (this.fuelKnobFocus + 1) % 5;
      if (upTap) this.cycleFuelKnob(this.fuelKnobFocus, +1);
      if (dnTap) this.cycleFuelKnob(this.fuelKnobFocus, -1);
      if (input.justPressed('KeyQ')) { this.fuelSrc = (this.fuelSrc + 4) % 5; if (this.fuelSrc === this.fuelDst) this.fuelDst = -1; this.syncKnobAnglesImmediate(); }
      if (input.justPressed('KeyE')) { this.fuelSrc = (this.fuelSrc + 1) % 5; if (this.fuelSrc === this.fuelDst) this.fuelDst = -1; this.syncKnobAnglesImmediate(); }
      for (let t = 0; t < 5; t++) {
        if (input.justPressed(`Digit${t + 1}`)) this.fuelKnobFocus = t;
        if (inBox(90 + t * 225, 315, 200, 215)) this.fuelKnobFocus = t;
        const kx = 90 + t * 225 + 100;
        if (input.mouseClicked && Math.hypot(mp.x - kx, mp.y - 560) <= 30) { this.fuelKnobFocus = t; this.cycleFuelKnob(t, +1); }
      }
      const pumpAmt = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 40 : 20;
      if (inBox(490, 590, 300, 56) || spaceTap) this.pumpFuel(pumpAmt);
      if (enterTap || inBox(840, 594, 340, 46) || inBox(935, 120, 265, 150)) { const so = this.submitCheck(); if (so !== SolveOutcome.ACTIVE) return so; }
    } else if (this.kind === 'SOS_SIGNAL') {
      if (upTap) this.sosCursor = (this.sosCursor + 3) % 4;
      if (dnTap) this.sosCursor = (this.sosCursor + 1) % 4;
      for (let r = 0; r < 4; r++) {
        if (inBox(85, 170 + r * 115, 495, 100)) {
          this.sosCursor = r;
          if (mp.x > 332) rtTap = true; else ltTap = true;
        }
      }
      if (ltTap || rtTap) {
        const d = rtTap ? 1 : -1;
        this.sosRingDeg[this.sosCursor] += d * 36;
        if (this.sosCursor === 0) this.sosColor = (this.sosColor + 4 + d) % 4;
        if (this.sosCursor === 1) this.sosPattern = (this.sosPattern + 4 + d) % 4;
        if (this.sosCursor === 2) this.sosTiming = (this.sosTiming + 3 + d) % 3;
        if (this.sosCursor === 3) this.sosAltLen = (this.sosAltLen + 3 + d) % 3;
      }
      if (actTap || inBox(640, 585, 560, 50)) { const so = this.submitCheck(); if (so !== SolveOutcome.ACTIVE) return so; }
    }

    this.drawOverlay(ctx, modalAlpha);
    return SolveOutcome.ACTIVE;
  }

  drawChassisBg(ctx, tex, a) {
    if (tex) {
      ctx.save();
      ctx.globalAlpha = a / 255;
      ctx.drawImage(tex, 0, 0, 1280, 720);
      ctx.restore();
    } else {
      ctx.fillStyle = rgba(34, 47, 55, a);
      ctx.fillRect(0, 0, 1280, 720);
    }
  }

  drawOverlay(ctx, modalAlpha = 1) {
    if (this.kind === 'NONE') return;
    const a = Math.max(0, Math.min(255, Math.floor(modalAlpha * 255)));
    ctx.fillStyle = rgba(10, 14, 18, Math.floor(242 * modalAlpha));
    ctx.fillRect(0, 0, 1280, 720);

    if (this.kind === 'JUMPER_PINS') this.drawJumperBoard(ctx, a);
    else if (this.kind === 'PANEL_CRACK_CUT') this.drawPanelCrackBoard(ctx, a);
    else if (this.kind === 'CG_CARGO_DIST') this.drawCargoCgBoard(ctx, a);
    else if (this.kind === 'HEATER_POWER') this.drawHeaterBoard(ctx, a);
    else if (this.kind === 'FUEL_CG_TRANSFER') this.drawFuelCgBoard(ctx, a);
    else if (this.kind === 'SOS_SIGNAL') this.drawSosFlareBoard(ctx, a);

    if (this.failResetTimer > 0 && this.failResetMsg) {
      ctx.fillStyle = rgba(92, 22, 22, a);
      ctx.fillRect(250, 308, 780, 68);
      strokeRect(ctx, 250, 308, 780, 68, 3, rgba(255, 92, 82, a));
      drawBoldText(ctx, this.failResetMsg, 284, 332, 18, a, { r: 255, g: 226, b: 218 });
    }
  }

  drawBezierWire(ctx, x1, y1, x2, y2, width, col) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const cx = (x1 + x2) * 0.5;
    ctx.bezierCurveTo(cx, y1 + 14, cx, y2 + 14, x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  drawJumperBoard(ctx, a) {
    this.drawChassisBg(ctx, this.texPanels.JUMPER_PINS, a);
    const yRows = [200, 270, 340, 410, 480, 550];
    for (let i = 0; i < 6; i++) {
      const sy = yRows[i];
      const sel = this.jumperLeftSel === i;
      const wc = rgba(JUMPERS[i].color.r, JUMPERS[i].color.g, JUMPERS[i].color.b, a);
      if (sel) strokeRect(ctx, 92, sy - 24, 232, 48, 3, rgba(250, 214, 86, a));
      if (this.jumperPlugged[i] >= 0) {
        const dy = yRows[this.jumperPlugged[i]];
        const st = JUMPERS[i].strands;
        for (let w = 0; w < st; w++) {
          const off = (w - (st - 1) * 0.5) * 4.2;
          this.drawBezierWire(ctx, 318, sy + off, 718, dy + off, 3.4, wc);
        }
        ctx.fillStyle = rgba(24, 30, 36, a);
        ctx.fillRect(704, dy - 18, 44, 36);
        strokeRect(ctx, 704, dy - 18, 44, 36, 1.5, wc);
        drawBoldText(ctx, JUMPERS[i].tag, 709, dy - 6, 12, a);
      } else if (sel) {
        const dy = yRows[this.jumperRightCursor];
        const pushOffset = this.jumperPlugAnim * 34;
        const plugX = 768 - pushOffset;
        const st = JUMPERS[i].strands;
        for (let w = 0; w < st; w++) {
          const off = (w - (st - 1) * 0.5) * 4.2;
          this.drawBezierWire(ctx, 318, sy + off, plugX + 18, dy + off, 3.6, wc);
        }
      }
    }
    for (let j = 0; j < 6; j++) {
      const hy = yRows[j];
      if (this.jumperRightCursor === j) strokeRect(ctx, 700, hy - 26, 480, 52, 3, rgba(250, 214, 86, a));
      const pluggedBy = this.jumperPlugged.indexOf(j);
      const matchOk = pluggedBy >= 0 && JUMPERS[pluggedBy].strands * JUMPERS[pluggedBy].powerEach === SOCKET_PINS[j];
      if (pluggedBy >= 0) {
        const total = JUMPERS[pluggedBy].strands * JUMPERS[pluggedBy].powerEach;
        drawBoldText(ctx, `${JUMPERS[pluggedBy].tag}=${total} ${matchOk ? 'OK' : 'ERR'}`, 996, hy - 9, 17, a,
          matchOk ? { r: 122, g: 248, b: 168 } : { r: 255, g: 118, b: 102 });
      } else {
        drawBoldText(ctx, 'OPEN', 1044, hy - 8, 16, a, { r: 208, g: 216, b: 210 });
      }
    }
    const lGrip = { x: 294, y: yRows[this.jumperLeftSel] + 6 };
    drawWholePalmHand(ctx, { x: -55, y: 765 }, { x: lGrip.x - 46, y: lGrip.y + 68 }, lGrip, true, true, 0, a);

    const actHdrY = yRows[this.jumperRightCursor];
    const plugPos = { x: 768 - this.jumperPlugAnim * 34, y: actHdrY };
    const actCol = rgba(JUMPERS[this.jumperLeftSel].color.r, JUMPERS[this.jumperLeftSel].color.g, JUMPERS[this.jumperLeftSel].color.b, a);
    for (let p = 0; p < 5; p++) {
      drawLine(ctx, plugPos.x - 16, plugPos.y - 10 + p * 5, plugPos.x, plugPos.y - 10 + p * 5, 2.5, rgba(236, 204, 104, a));
    }
    ctx.fillStyle = rgba(24, 30, 36, a);
    ctx.fillRect(plugPos.x, plugPos.y - 18, 46, 36);
    strokeRect(ctx, plugPos.x, plugPos.y - 18, 46, 36, 2, actCol);
    drawBoldText(ctx, JUMPERS[this.jumperLeftSel].tag, plugPos.x + 6, plugPos.y - 6, 12, a);
    drawWholePalmHand(ctx, { x: 1245, y: 795 }, { x: plugPos.x + 96, y: plugPos.y + 98 },
      { x: plugPos.x + 22, y: plugPos.y + 24 }, false, true, this.jumperPlugAnim * 8, a);

    ctx.fillStyle = rgba(16, 22, 26, 240); ctx.fillRect(0, 688, 1280, 32);
    drawBoldText(ctx, '[W/S] CABLE  [A/D] SOCKET  [SPACE/1-6] PLUG  [ENTER] VALIDATE  [ESC] LEAVE', 155, 697, 14, a,
      this.allJumpersMatched() ? { r: 128, g: 252, b: 168 } : { r: 255, g: 255, b: 255 });
  }

  drawPanelCrackBoard(ctx, a) {
    this.drawChassisBg(ctx, this.texPanels.PANEL_CRACK_CUT, a);
    const sx0 = 132, sy0 = 178, sc = 58;
    for (let gx = 0; gx < 6; gx++) for (let gy = 0; gy < 6; gy++) strokeRect(ctx, sx0 + gx * sc, sy0 + gy * sc, sc, sc, 1, rgba(48, 62, 72, a));
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      if (p.placed) continue;
      const rx = sx0 + p.x * sc + 3, ry = sy0 + p.y * sc + 3, rw = p.w * sc - 6, rh = p.h * sc - 6;
      const isSel = i === this.selPiece;
      ctx.fillStyle = isSel ? rgba(154, 174, 186, a) : rgba(102, 118, 130, a);
      ctx.fillRect(rx, ry, rw, rh);
      strokeRect(ctx, rx, ry, rw, rh, isSel ? 3 : 1.5, isSel ? rgba(250, 214, 86, a) : rgba(42, 52, 60, a));
      drawBoldText(ctx, `${p.w}x${p.h}`, rx + 10, ry + 10, 18, a);
    }
    if (this.pieces[this.selPiece] && !this.pieces[this.selPiece].placed) {
      const p = this.pieces[this.selPiece];
      if (this.cutHoriz && p.h > 1) {
        const ly = sy0 + (p.y + Math.max(1, Math.min(p.h - 1, this.cutLine))) * sc;
        drawLine(ctx, sx0 + p.x * sc - 8, ly, sx0 + (p.x + p.w) * sc + 8, ly, 4, rgba(246, 76, 64, a));
      } else if (!this.cutHoriz && p.w > 1) {
        const lx = sx0 + (p.x + Math.max(1, Math.min(p.w - 1, this.cutLine))) * sc;
        drawLine(ctx, lx, sy0 + p.y * sc - 8, lx, sy0 + (p.y + p.h) * sc + 8, 4, rgba(246, 76, 64, a));
      }
    }

    for (let i = 0; i < this.pieces.length && i < 4; i++) {
      const p = this.pieces[i];
      const tx = 92 + i * 116;
      const pw = p.rot ? p.h : p.w, ph = p.rot ? p.w : p.h;
      ctx.fillStyle = p.placed ? rgba(24, 58, 36, a) : rgba(28, 38, 46, a);
      ctx.fillRect(tx, 562, 108, 62);
      strokeRect(ctx, tx, 562, 108, 62, i === this.selPiece ? 3 : 1.5,
        i === this.selPiece ? rgba(250, 214, 86, a) : (p.placed ? rgba(80, 228, 128, a) : rgba(98, 118, 136, a)));
      drawBoldText(ctx, `[${i + 1}] ${pw}x${ph}`, tx + 8, 570, 16, a);
      drawBoldText(ctx, p.placed ? 'FITTED' : (p.rot ? 'ROT 90' : 'READY'), tx + 8, 598, 13, a,
        p.placed ? { r: 80, g: 228, b: 128 } : { r: 216, g: 234, b: 246 });
    }

    const rx0 = 674, ry0 = 182, rc = 58;
    for (let gy = 0; gy < 6; gy++) {
      for (let gx = 0; gx < 8; gx++) {
        const crx = rx0 + gx * rc, cry = ry0 + gy * rc;
        if (!CrewProblemsUI.isLGapCell(gx, gy)) {
          ctx.fillStyle = rgba(64, 76, 56, a); ctx.fillRect(crx, cry, rc, rc);
          strokeRect(ctx, crx, cry, rc, rc, 1, rgba(38, 46, 34, a));
        } else {
          const occ = this.occupantAtLCell(gx, gy);
          if (occ >= 0) {
            ctx.fillStyle = rgba(166, 184, 198, a); ctx.fillRect(crx, cry, rc, rc);
            strokeRect(ctx, crx, cry, rc, rc, 2, rgba(92, 236, 146, a));
          } else {
            ctx.fillStyle = rgba(18, 30, 44, a); ctx.fillRect(crx, cry, rc, rc);
            drawLine(ctx, crx + 8, cry + 12, crx + 48, cry + 44, 2, rgba(124, 194, 236, a));
            strokeRect(ctx, crx, cry, rc, rc, 1, rgba(84, 124, 158, a));
          }
        }
      }
    }
    drawBoldText(ctx, 'INTACT', rx0 + 286, ry0 + 68, 18, a, { r: 226, g: 234, b: 206 });
    drawBoldText(ctx, 'SKIN', rx0 + 296, ry0 + 92, 18, a, { r: 226, g: 234, b: 206 });

    if (this.pieces[this.selPiece] && !this.pieces[this.selPiece].placed && !this.cutFocusLeft) {
      const p = this.pieces[this.selPiece];
      const pw = p.rot ? p.h : p.w, ph = p.rot ? p.w : p.h;
      const fit = this.canPlacePieceAt(this.selPiece, this.placeCursorX, this.placeCursorY);
      ctx.fillStyle = fit ? rgba(96, 244, 148, 115) : rgba(248, 74, 64, 115);
      ctx.fillRect(rx0 + this.placeCursorX * rc, ry0 + this.placeCursorY * rc, pw * rc, ph * rc);
      strokeRect(ctx, rx0 + this.placeCursorX * rc, ry0 + this.placeCursorY * rc, pw * rc, ph * rc, 3,
        fit ? rgba(80, 228, 128, a) : rgba(236, 72, 62, a));
    }

    const filled = this.countFilledLCells();
    drawBoldText(ctx, `GAP SEALED: ${filled}/36 SQ   |   CUTS: ${this.cutsUsed}/3`, 632, 561, 16, a,
      filled === 36 ? { r: 90, g: 238, b: 140 } : { r: 255, g: 255, b: 255 });

    const drawBtn = (x, y, w, h, txt, active, rim) => {
      ctx.fillStyle = active ? rgba(48, 86, 56, a) : rgba(30, 40, 48, a);
      ctx.fillRect(x, y, w, h);
      strokeRect(ctx, x, y, w, h, 1.5, rim);
      drawBoldText(ctx, txt, x + 8, y + 8, 13, a);
    };
    drawBtn(1082, 554, 98, 28, '[Z] RESET', false, rgba(140, 148, 156, a));
    drawBtn(628, 590, 92, 32, '[H] HORIZ', this.cutHoriz, this.cutHoriz ? rgba(80, 228, 128, a) : rgba(140, 148, 156, a));
    drawBtn(726, 590, 92, 32, '[V] VERT', !this.cutHoriz, !this.cutHoriz ? rgba(80, 228, 128, a) : rgba(140, 148, 156, a));
    drawBtn(824, 590, 106, 32, '[C] CUT', false, rgba(242, 162, 58, a));
    drawBtn(936, 590, 92, 32, '[R] ROT', false, rgba(112, 206, 255, a));
    drawBtn(1034, 590, 146, 32, '[SPC] WELD', false, rgba(80, 228, 128, a));

    const rTgt = this.cutFocusLeft
      ? { x: 450, y: 520 + this.shearBladeAnim * 16 }
      : { x: rx0 + this.placeCursorX * rc + 28, y: ry0 + this.placeCursorY * rc + 28 };
    drawWholePalmHand(ctx, { x: 1295, y: 755 }, { x: rTgt.x + 76, y: rTgt.y + 72 }, rTgt, false, true, 0, a);

    ctx.fillStyle = rgba(16, 22, 26, 240); ctx.fillRect(0, 688, 1280, 32);
    drawBoldText(ctx, '[TAB] SWITCH SHEAR/HULL  [C] CUT  [R] ROT  [SPACE] WELD  [ENTER] VALIDATE  [ESC] LEAVE', 130, 697, 14, a,
      this.allCrackPatched() ? { r: 128, g: 252, b: 168 } : { r: 255, g: 255, b: 255 });
  }

  drawCargoCgBoard(ctx, a) {
    this.drawChassisBg(ctx, this.texPanels.CG_CARGO_DIST, a);
    const { cg, tailKg, bayKg, ok: balanced } = this.cargoCgBalanced();
    const cgSign = cg >= 0 ? `+${cg.toFixed(3)}` : cg.toFixed(3);
    drawBoldText(ctx, `CG STATION: ${cgSign}  (LOCK EXACT 0.000 CENTER LINE)  |  TAIL BAY 1: ${tailKg} / 350 KG MAX`,
      108, 134, 16, a, balanced ? { r: 122, g: 248, b: 168 } : { r: 255, g: 255, b: 255 });
    drawBoldText(ctx, '-3.0 AFT', 118, 206, 15, a, { r: 42, g: 48, b: 52 });
    drawBoldText(ctx, '0.00', 626, 244, 13, a, { r: 156, g: 46, b: 32 });
    drawBoldText(ctx, '+3.0 FWD', 1080, 206, 15, a, { r: 42, g: 48, b: 52 });

    const needleX = 640 + Math.max(-1, Math.min(1, cg / 3)) * 420;
    const nCol = balanced ? rgba(24, 168, 62, a) : rgba(216, 44, 34, a);
    ctx.fillStyle = nCol;
    ctx.beginPath(); ctx.moveTo(needleX - 8, 176); ctx.lineTo(needleX, 194); ctx.lineTo(needleX + 8, 176); ctx.closePath(); ctx.fill();
    drawLine(ctx, needleX, 194, needleX, 248, 4, nCol);

    for (let i = 0; i < 7; i++) {
      const ry = 342 + i * 41;
      const sel = i === this.cargoSel;
      ctx.fillStyle = sel ? rgba(42, 58, 72, a) : rgba(22, 30, 36, a);
      ctx.fillRect(88, ry, 456, 36);
      strokeRect(ctx, 88, ry, 456, 36, sel ? 2.5 : 1, sel ? rgba(250, 214, 86, a) : rgba(62, 78, 92, a));
      WorldCargoSystem.drawShapeIcon(ctx, 114, ry + 31, this.cargoSpecs[i], 0.68, a);
      const line = `${i + 1}. ${this.cargoSpecs[i].name.padEnd(12, ' ')} ${String(this.cargoSpecs[i].weightKg).padStart(3, ' ')}KG -> B${this.plannedBays[i] + 1}`;
      drawBoldText(ctx, line, 140, ry + 10, 15, a, sel ? { r: 255, g: 255, b: 255 } : { r: 220, g: 230, b: 236 });
    }

    for (let b = 0; b < 5; b++) {
      const bx = 595 + Math.round(b * 122.5);
      const selBay = this.plannedBays[this.cargoSel] === b;
      const tailWarn = b === 0 && bayKg[0] > 350;
      if (selBay) strokeRect(ctx, bx, 340, 115, 295, 3, tailWarn ? rgba(240, 62, 52, a) : rgba(250, 214, 86, a));
      drawBoldText(ctx, `${bayKg[b]} KG`, bx + 20, 362, 16, a, tailWarn ? { r: 255, g: 108, b: 92 } : { r: 255, g: 255, b: 255 });
      let stackY = 574;
      for (let i = 0; i < 7; i++) {
        if (this.plannedBays[i] === b) {
          WorldCargoSystem.drawShapeIcon(ctx, bx + 57, stackY, this.cargoSpecs[i], 0.85, a);
          stackY -= this.cargoSpecs[i].hPx * 0.85 + 5;
        }
      }
      drawBoldText(ctx, `BAY ${b + 1}`, bx + 32, 594, 14, a);
    }

    const rHand = { x: 595 + this.plannedBays[this.cargoSel] * 122.5 + 57, y: 480 };
    drawWholePalmHand(ctx, { x: 1340, y: 560 }, { x: rHand.x + 115, y: rHand.y + 40 }, rHand, false, false, 0, a);

    ctx.fillStyle = rgba(16, 22, 26, 240); ctx.fillRect(0, 688, 1280, 32);
    drawBoldText(ctx, '[W/S] SUPPLY  [A/D / 1-5 / CLICK BAY] HOLD  [ENTER/SPACE] VERIFY & DISPATCH  [ESC] LEAVE',
      145, 697, 14, a, balanced ? { r: 128, g: 252, b: 168 } : { r: 255, g: 255, b: 255 });
  }

  drawHeaterBoard(ctx, a) {
    this.drawChassisBg(ctx, this.texPanels.HEATER_POWER, a);
    const watts = HeaterThermalState.wattsForTemp(this.heaterDraftC);
    const runSec = HeaterThermalState.runtimeSecForTemp(this.heaterDraftC);
    const runMin = Math.floor(runSec / 60), runRem = Math.floor(runSec) % 60;
    const tooCold = this.heaterDraftC < HeaterThermalState.kMinSafeTempC;
    const safeEco = !tooCold && runSec >= 1800;
    const statusCol = tooCold ? { r: 112, g: 206, b: 255 } : (safeEco ? { r: 116, g: 248, b: 162 } : { r: 255, g: 146, b: 76 });

    const fanC = { x: 165, y: 257.5 };
    for (let b = 0; b < 6; b++) {
      const ba = this.uiTime * (2.2 + this.heaterDraftC * 0.22) + b * (Math.PI / 3);
      drawLine(ctx, fanC.x, fanC.y, fanC.x + Math.cos(ba) * 40, fanC.y + Math.sin(ba) * 40, 5, rgba(148, 162, 174, a));
    }
    ctx.fillStyle = rgba(216, 180, 82, a);
    ctx.beginPath(); ctx.arc(fanC.x, fanC.y, 11, 0, Math.PI * 2); ctx.fill();

    const pyrC = { x: 310, y: 257.5 };
    const pFrac = Math.max(0.06, Math.min(1, this.heaterDraftC / 32));
    const flicker = 1 + 0.08 * Math.sin(this.uiTime * 19);
    ctx.fillStyle = tooCold ? rgba(72, 152, 242, a) : (safeEco ? rgba(78, 202, 255, a) : rgba(255, 112, 34, a));
    ctx.beginPath(); ctx.arc(pyrC.x, pyrC.y, 12 + 24 * pFrac * flicker, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = tooCold ? rgba(168, 224, 255, a) : (safeEco ? rgba(255, 222, 126, a) : rgba(255, 248, 206, a));
    ctx.beginPath(); ctx.arc(pyrC.x, pyrC.y, 5 + 13 * pFrac * flicker, 0, Math.PI * 2); ctx.fill();
    drawBoldText(ctx, tooCold ? 'FROST' : (safeEco ? 'ECO' : 'MAX'), pyrC.x - 16, pyrC.y + 34, 12, a);

    const redInt = Math.max(0, Math.min(1, (this.heaterDraftC - 8) / 20));
    const coilHot = tooCold ? rgba(48, 72, 98, a) : (safeEco ? rgba(226, Math.min(255, 112 + Math.floor(redInt * 40)), 44, Math.floor(70 + redInt * 185)) : rgba(255, 58, 22, 255));
    for (let v = 0; v < 8; v++) {
      const vy = 200 + v * 15;
      ctx.fillStyle = coilHot; ctx.fillRect(402, vy, 150, 9);
      if (this.heaterDraftC >= 18) { ctx.fillStyle = rgba(255, 202, 118, 210); ctx.fillRect(410, vy + 2, 134, 4); }
      ctx.fillStyle = rgba(34, 40, 38, a); ctx.fillRect(400, vy - 5, 154, 5);
    }

    const dialC = { x: 210, y: 490 };
    for (let tDeg = -20; tDeg <= 60; tDeg += 10) {
      const ang = ((-135 + ((tDeg + 20) / 80) * 270) * Math.PI) / 180 - Math.PI * 0.5;
      drawLine(ctx, dialC.x + Math.cos(ang) * 44, dialC.y + Math.sin(ang) * 44,
        dialC.x + Math.cos(ang) * 56, dialC.y + Math.sin(ang) * 56, 2.5, tDeg >= 20 ? rgba(196, 48, 34, a) : rgba(34, 40, 44, a));
    }
    const nAng = ((-135 + Math.max(0, Math.min(1, (this.smoothDialTempC + 20) / 80)) * 270) * Math.PI) / 180 - Math.PI * 0.5;
    drawLine(ctx, dialC.x, dialC.y, dialC.x + Math.cos(nAng) * 50, dialC.y + Math.sin(nAng) * 50, 4, rgba(212, 36, 26, a));
    ctx.fillStyle = rgba(34, 40, 44, a); ctx.beginPath(); ctx.arc(dialC.x, dialC.y, 7, 0, Math.PI * 2); ctx.fill();
    drawBoldText(ctx, `${Math.round(this.heaterDraftC)} C`, dialC.x - 20, dialC.y + 20, 17, a, { r: 22, g: 28, b: 32 });

    const knobC = { x: 460, y: 490 };
    const kAng = ((-135 + (this.heaterDraftC / 32) * 270) * Math.PI) / 180 - Math.PI * 0.5;
    drawLine(ctx, knobC.x, knobC.y, knobC.x + Math.cos(kAng) * 40, knobC.y + Math.sin(kAng) * 40, 6, rgba(240, 212, 108, a));
    ctx.fillStyle = rgba(102, 109, 91, a); ctx.beginPath(); ctx.arc(knobC.x, knobC.y, 12, 0, Math.PI * 2); ctx.fill();

    drawBoldText(ctx, `SET CABIN TEMP:  ${Math.round(this.heaterDraftC)} C  (STORM -20 C)`, 672, 178, 17, a);
    drawBoldText(ctx, `POWER DRAW: ${Math.round(watts)} W  (1,350 WH CELL)`, 672, 210, 16, a, { r: 186, g: 224, b: 244 });
    drawBoldText(ctx, `ENDURANCE: ${String(runMin).padStart(2, '0')}:${String(runRem).padStart(2, '0')} MIN  (NEED >= 30:00)`, 672, 242, 18, a, statusCol);

    const gr = { x: 662, y: 296, w: 526, h: 238 };
    const y30 = gr.y + gr.h - (1800 / 2800) * (gr.h - 32) - 24;
    drawLine(ctx, gr.x + 12, y30, gr.x + gr.w - 12, y30, 2, rgba(106, 248, 156, a));
    drawBoldText(ctx, '30:00 SAFE MIN', gr.x + 392, y30 - 16, 13, a, { r: 118, g: 248, b: 162 });
    for (let tc = 4; tc <= 32; tc += 2) {
      const rs = HeaterThermalState.runtimeSecForTemp(tc);
      const frac = Math.min(1, rs / 2800);
      const bx = gr.x + 16 + ((tc - 4) / 2) * 34;
      const bh = frac * (gr.h - 34);
      const bc = tc < 10 ? rgba(72, 148, 226, a) : (tc <= 16 ? rgba(76, 224, 138, a) : rgba(242, 122, 58, a));
      if (Math.round(this.heaterDraftC / 2) * 2 === tc) strokeRect(ctx, bx - 2, gr.y + 8, 28, gr.h - 30, 1.5, rgba(255, 255, 255, a));
      ctx.fillStyle = bc; ctx.fillRect(bx, gr.y + gr.h - 22 - bh, 24, bh);
      drawBoldText(ctx, String(tc), bx + 3, gr.y + gr.h - 17, 12, a);
    }

    ctx.fillStyle = tooCold ? rgba(48, 36, 36, a) : (safeEco ? rgba(22, 86, 48, a) : rgba(118, 48, 22, a));
    ctx.fillRect(664, 562, 522, 54);
    strokeRect(ctx, 664, 562, 522, 54, 1.5, rgba(statusCol.r, statusCol.g, statusCol.b, a));
    drawBoldText(ctx, tooCold ? 'RAISE TEMP TO >= 10 C TO ENGAGE'
      : (safeEco ? '[ENTER/SPACE] ENGAGE SAFE >=30M HEATER' : '[ENTER/SPACE] ENGAGE OVERDRIVE (<30M!)'),
      690, 580, 16, a);

    drawWholePalmHand(ctx, { x: 610, y: 745 }, { x: knobC.x + 68, y: knobC.y + 42 }, { x: knobC.x + 26, y: knobC.y + 8 }, false, false, 0, a);

    ctx.fillStyle = rgba(16, 22, 26, 240); ctx.fillRect(0, 688, 1280, 32);
    drawBoldText(ctx, '[A/D / LT/RT] SET TEMP (C)   [SHIFT +-5]   [SPACE/ENTER] LOCK SETTING   [ESC] BACK', 210, 697, 14, a);
  }

  drawFuelCgBoard(ctx, a) {
    this.drawChassisBg(ctx, this.texPanels.FUEL_CG_TRANSFER, a);
    const { tot, cg } = this.computeFuelCg();
    const ok = this.fuelCgBalanced();
    const cgStr = cg >= 0 ? `+${cg.toFixed(3)}` : cg.toFixed(3);
    drawBoldText(ctx, `CG: ${cgStr}`, 104, 172, 20, a, ok ? { r: 122, g: 248, b: 168 } : { r: 255, g: 255, b: 255 });
    drawBoldText(ctx, `CAP: ${tot} G`, 104, 210, 17, a, { r: 208, g: 224, b: 234 });
    drawBoldText(ctx, ok ? '0.00 LOCKED' : 'CENTER 0.000', 104, 238, 14, a, ok ? { r: 122, g: 248, b: 168 } : { r: 250, g: 214, b: 112 });

    const ballC = { x: 640, y: 212.5 };
    const normCg = Math.max(-1, Math.min(1, cg / 2));
    const ballX = ballC.x + normCg * 32;
    const ballY = ballC.y + (normCg * normCg) * 8;
    ctx.fillStyle = rgba(12, 16, 20, a); ctx.beginPath(); ctx.arc(ballX + 2, ballY + 2, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ok ? rgba(148, 246, 184, a) : rgba(186, 198, 206, a); ctx.beginPath(); ctx.arc(ballX, ballY, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba(246, 250, 252, a); ctx.beginPath(); ctx.arc(ballX - 3, ballY - 3, 5, 0, Math.PI * 2); ctx.fill();

    drawBoldText(ctx, `RESV 5: ${this.fuelGal[4]}/220`, 954, 170, 16, a, this.fuelGal[4] >= 220 ? { r: 122, g: 248, b: 168 } : { r: 255, g: 255, b: 255 });
    drawBoldText(ctx, `CTR 3 : ${this.fuelGal[2]}/150`, 954, 200, 16, a, this.fuelGal[2] >= 150 ? { r: 122, g: 248, b: 168 } : { r: 255, g: 255, b: 255 });
    const fRole = this.fuelSrc === this.fuelKnobFocus ? 'SRC' : (this.fuelDst === this.fuelKnobFocus ? 'DST' : 'OFF');
    drawBoldText(ctx, `VALVE T${this.fuelKnobFocus + 1}: ${fRole}`, 954, 232, 16, a, { r: 250, g: 214, b: 86 });

    for (let t = 0; t < 5; t++) {
      const tx = 90 + t * 225;
      const isSrc = this.fuelSrc === t, isDst = this.fuelDst === t, focused = this.fuelKnobFocus === t;
      if (focused) strokeRect(ctx, tx, 310, 200, 270, 3, rgba(250, 214, 86, a));
      const gx = tx + 55, gy = 360, gw = 90, gh = 155;
      const frac = Math.max(0, Math.min(1, this.fuelGal[t] / FUEL_SPECS[t].maxGal));
      const fh = Math.floor(frac * (gh - 6));
      ctx.fillStyle = rgba(226, 158, 48, a); ctx.fillRect(gx + 4, gy + (gh - 3 - fh), gw - 8, fh);
      ctx.fillStyle = rgba(252, 208, 102, 190); ctx.fillRect(gx + 8, gy + (gh - 3 - fh), 12, fh);
      strokeRect(ctx, gx, gy, gw, gh, 1.5, isSrc ? rgba(244, 158, 52, a) : (isDst ? rgba(80, 228, 128, a) : rgba(118, 134, 144, a)));
      if (this.fuelFlowAnim > 0.05 && (isSrc || isDst)) {
        const bubY = gy + gh - 8 - ((this.uiTime * 110) % Math.max(16, fh));
        ctx.fillStyle = rgba(255, 255, 255, a); ctx.beginPath(); ctx.arc(gx + gw * 0.5, bubY, 4, 0, Math.PI * 2); ctx.fill();
      }
      const gl = `${this.fuelGal[t]}/${FUEL_SPECS[t].maxGal}`;
      const glW = measureMonoWidth(ctx, gl, 15);
      ctx.fillStyle = rgba(14, 20, 26, 225); ctx.fillRect(gx + 6, gy + 10, gw - 12, 24);
      strokeRect(ctx, gx + 6, gy + 10, gw - 12, 24, 1, rgba(58, 72, 82, a));
      drawBoldText(ctx, gl, gx + (gw - glW) * 0.5, gy + 14, 15, a);

      const kc = { x: tx + 100, y: 560 };
      ctx.strokeStyle = focused ? rgba(252, 220, 74, a) : (isSrc ? rgba(244, 158, 52, a) : (isDst ? rgba(80, 228, 128, a) : rgba(140, 148, 156, a)));
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(kc.x, kc.y, 24, 0, Math.PI * 2); ctx.stroke();
      const rad = (this.fuelKnobDeg[t] * Math.PI) / 180 - Math.PI * 0.5;
      drawLine(ctx, kc.x, kc.y, kc.x + Math.cos(rad) * 19, kc.y + Math.sin(rad) * 19, 5,
        isSrc ? rgba(244, 158, 52, a) : (isDst ? rgba(80, 228, 128, a) : rgba(236, 232, 218, a)));
      ctx.fillStyle = rgba(196, 174, 96, a); ctx.beginPath(); ctx.arc(kc.x, kc.y, 6, 0, Math.PI * 2); ctx.fill();
      drawBoldText(ctx, 'SRC', kc.x - 56, kc.y - 8, 12, a, isSrc ? { r: 244, g: 158, b: 52 } : { r: 190, g: 200, b: 206 });
      drawBoldText(ctx, 'DST', kc.x + 28, kc.y - 8, 12, a, isDst ? { r: 80, g: 228, b: 128 } : { r: 190, g: 200, b: 206 });
    }

    ctx.fillStyle = rgba(38, 48, 56, a); ctx.fillRect(490, 594, 300, 46);
    strokeRect(ctx, 490, 594, 300, 46, 1.5, rgba(166, 184, 196, a));
    drawBoldText(ctx, '[SPACE] PUMP 20G', 542, 609, 16, a);
    if (ok) {
      ctx.fillStyle = rgba(24, 86, 48, a); ctx.fillRect(840, 594, 340, 46);
      strokeRect(ctx, 840, 594, 340, 46, 1.5, rgba(80, 228, 128, a));
      drawBoldText(ctx, '[ENTER] LOCK FUEL CG', 894, 608, 16, a);
    }

    const knobAim = this.fuelFlowAnim > 0.35 ? { x: 764, y: 622 } : { x: 90 + this.fuelKnobFocus * 225 + 100, y: 560 };
    drawWholePalmHand(ctx, { x: 1295, y: 765 }, { x: knobAim.x + 86, y: knobAim.y + 72 }, knobAim, false, true, 0, a);

    ctx.fillStyle = rgba(16, 22, 26, 240); ctx.fillRect(0, 688, 1280, 32);
    drawBoldText(ctx, '[A/D / 1-5] PICK TANK KNOB   [W/S] DIAL KNOB (SRC/OFF/DST)   [SPACE] PUMP 20G   [ENTER] LOCK', 150, 697, 14, a);
  }

  drawSosFlareBoard(ctx, a) {
    this.drawChassisBg(ctx, this.texPanels.SOS_SIGNAL, a);
    const titles = ['1. FLARE COLOR', '2. MORSE PATTERN', '3. PULSE TIMING', '4. CHUTE ALTITUDE'];
    const opts = [
      ['WHITE (FLARE)', 'GREEN (SAFE)', 'CRIMSON RED (SOS)', 'BLUE (FOG)'],
      ['STEADY BURN', '1-HZ BLINK', 'SOS (... --- ...)', 'FAST STROBE'],
      ['0.1s BLURRY', '0.3s/0.9s (3:1 STD)', '2.5s TOO SLOW'],
      ['80M LOW / 10S', '200M MID / 30S', '450M HIGH CHUTE'],
    ];
    const curVal = [this.sosColor, this.sosPattern, this.sosTiming, this.sosAltLen];
    const okVal = [2, 2, 1, 2];

    for (let r = 0; r < 4; r++) {
      const ry = 170 + r * 115;
      const sel = this.sosCursor === r;
      const good = curVal[r] === okVal[r];
      strokeRect(ctx, 85, ry, 495, 100, sel ? 3 : 1.5, sel ? rgba(250, 214, 86, a) : (good ? rgba(80, 228, 128, a) : rgba(72, 92, 108, a)));
      drawBoldText(ctx, titles[r], 106, ry + 14, 15, a, { r: 186, g: 224, b: 246 });
      drawBoldText(ctx, '<', 106, ry + 50, 22, a, { r: 250, g: 220, b: 78 });
      drawBoldText(ctx, opts[r][curVal[r]], 142, ry + 52, 19, a, good ? { r: 122, g: 248, b: 168 } : { r: 255, g: 255, b: 255 });
      drawBoldText(ctx, '>', 548, ry + 50, 22, a, { r: 250, g: 220, b: 78 });
    }

    const fRgb = this.sosColor === 0 ? { r: 240, g: 244, b: 248 }
      : (this.sosColor === 1 ? { r: 78, g: 242, b: 134 } : (this.sosColor === 2 ? { r: 255, g: 58, b: 48 } : { r: 74, g: 156, b: 255 }));
    let lit = true;
    if (this.sosPattern === 1) lit = (this.uiTime % 1) < 0.5;
    else if (this.sosPattern === 2) {
      const spd = this.sosTiming === 0 ? 3.5 : (this.sosTiming === 2 ? 0.35 : 1.0);
      lit = SosFlareWorldEffect.isSosLitAt(this.uiTime * spd);
    } else if (this.sosPattern === 3) {
      lit = ((this.uiTime * 8) % 1) < 0.5;
    }

    if (lit) {
      ctx.fillStyle = rgba(fRgb.r, fRgb.g, fRgb.b, Math.floor(105 * (a / 255)));
      ctx.beginPath(); ctx.moveTo(892, 336); ctx.lineTo(926, 368); ctx.lineTo(1188, 300); ctx.lineTo(1060, 172); ctx.closePath(); ctx.fill();
    }
    const skyY = this.sosAltLen === 0 ? 495 : (this.sosAltLen === 1 ? 375 : 238);
    const skyX = 1040 + Math.sin(this.uiTime * 1.4) * 14;
    if (this.sosAltLen === 2) {
      ctx.fillStyle = rgba(255, 255, 255, a);
      ctx.beginPath(); ctx.arc(skyX, skyY - 16, 13, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
    }
    if (lit) {
      const g = ctx.createRadialGradient(skyX, skyY, 2, skyX, skyY, 28);
      g.addColorStop(0, rgba(fRgb.r, fRgb.g, fRgb.b, 175)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(skyX, skyY, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(fRgb.r, fRgb.g, fRgb.b, a); ctx.beginPath(); ctx.arc(skyX, skyY, 7, 0, Math.PI * 2); ctx.fill();
    }

    const ringC = [{ x: 890, y: 375 }, { x: 855, y: 410 }, { x: 820, y: 445 }, { x: 785, y: 480 }];
    for (let r = 0; r < 4; r++) {
      const sel = this.sosCursor === r;
      const rotShift = Math.sin((this.sosRingDeg[r] * Math.PI) / 180) * 18;
      drawLine(ctx, ringC[r].x - 18 + rotShift * 0.4, ringC[r].y - 18 - rotShift * 0.4,
        ringC[r].x + 18 + rotShift * 0.4, ringC[r].y + 18 - rotShift * 0.4, sel ? 4 : 2.5,
        sel ? rgba(250, 214, 86, a) : rgba(216, 224, 212, 200));
    }

    ctx.fillStyle = this.sosOptimal() ? rgba(24, 86, 48, a) : rgba(28, 38, 46, a);
    ctx.fillRect(644, 588, 552, 42);
    strokeRect(ctx, 644, 588, 552, 42, 1.5, this.sosOptimal() ? rgba(80, 228, 128, a) : rgba(140, 148, 156, a));
    drawBoldText(ctx, this.sosOptimal() ? '[ENTER / SPACE] LAUNCH CRIMSON SOS FLARE!' : 'TUNE RINGS TO CLEAR STORM CEILING',
      682, 601, 15, a, this.sosOptimal() ? { r: 148, g: 255, b: 190 } : { r: 255, g: 255, b: 255 });

    drawWholePalmHand(ctx, { x: -95, y: 765 }, { x: 16, y: 170 + this.sosCursor * 115 + 88 },
      { x: 66, y: 170 + this.sosCursor * 115 + 56 }, true, false, 0, a);

    ctx.fillStyle = rgba(16, 22, 26, 240); ctx.fillRect(0, 688, 1280, 32);
    drawBoldText(ctx, '[UP/DN] CHANGE TORCH RING   [LT/RT] ROTATE RING   [ENTER/SPACE] LAUNCH   [ESC] BACK', 190, 697, 14, a);
  }
}
