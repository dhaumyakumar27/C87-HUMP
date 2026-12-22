// =====================================================================================
// # C-87 LIBERATOR EXPRESS ("THE HUMP") — RESPONSIVE WEB ENGINE (web/src/main.js)
//   Flow: 21:9 Typewriter Intro -> Cockpit Door Lock -> Black Box LPP -> 10 C-87 Portals
//   Features:
//     - All 10 real C-87 emergencies (F01..F10) solved in any order or simultaneously
//     - Stored independent 5-min timers per level -> Crew fetches F01..F10 SVG blueprints
//     - Autonomous crew repair + 5-min cockpit door breach + clean HUD & 5-min scrub bar
// =====================================================================================

import { drawPixelText, drawRivetedFrame, strokeRect, drawLine, rgba } from './font.js';
import { RetroSoundBank } from './audio.js';
import { IntroCutsceneController } from './intro.js';
import { TmxMap } from './map.js';
import { CaptainController } from '../character/captain.js';
import { SoldierCrowd, DoorBreakStage, DOOR_SAFE_CAPTAIN_X } from '../character/soldiers.js';
import { CockpitDoorLockUI, DoorLockStatus } from '../level/doorlock/door_lock.js';
import { BlackBoxLppUI, BlackBoxLppStatus } from '../level/blackbox/blackbox_lpp.js';
import { ProblemPortalDispatcher, BlueprintPortalDispatcher, PortalStatus, BlueprintStatus, drawWorldEquipmentRig } from '../level/levels_registry.js';
import { TouchControlsOverlay } from './touch_controls.js';

// === MODAL & LOG REGISTRY ===
const ModalMode = {
  NONE: 'NONE',
  DOOR_LOCK_MECHANISM: 'DOOR_LOCK_MECHANISM',
  BLACKBOX_LPP: 'BLACKBOX_LPP',
  BLACKBOX_LOG: 'BLACKBOX_LOG',
  PORTAL_BLOCK: 'PORTAL_BLOCK',
  BLUEPRINT_PORTAL: 'BLUEPRINT_PORTAL',
  MISSION_RESULT: 'MISSION_RESULT',
};

const BLACKBOX_ERRORS = [
  { code: 'F01', system: 'CG TRIM / XFEED MANIFOLD', detail: '2500 LB CARGO SHIFT (35.06% MAC) [E12/E06/E02]' },
  { code: 'F02', system: 'R-1830 & B-22 TURBO', detail: 'WASTEGATE SLAMMED 0 DEG: 24,500 RPM [E05/E12]' },
  { code: 'F03', system: 'HYDRAULIC 1050 PSI TWR', detail: 'ENG #3 LOST - GEAR CRANK & AIR BRAKE [E07/E12/E01]' },
  { code: 'F04', system: 'SW 906 HEATER & G-1 O2', detail: 'CO LEAK 1,600 PPM & BANK A BLEED [E12/E09/E13]' },
  { code: 'F05', system: 'HOMELITE APU & 400HZ BUS', detail: 'GENERATORS OFFLINE: 148A ON BATT [E08/E12]' },
  { code: 'F06', system: 'MARENG BILGE & VENT', detail: 'AVGAS VAPOR 0.875% LEL & VAPOR LOCK [E10/E06/E03/E12]' },
  { code: 'F07', system: 'PITOT & DE-ICE BOOTS', detail: 'PITOT FROZEN 202 MPH / 0.5" WING ICE [E12/E04/E13]' },
  { code: 'F08', system: 'ENG #1 23E50 FEATHER', detail: 'WINDMILLING DRAG AT 150 FT AGL [E11/E12]' },
  { code: 'F09', system: 'SCR-718 & AN/APN-4B NAV', detail: '-48 C ALTIMETER ERROR & RIDGE 6:00 [E10/E12]' },
  { code: 'F10', system: 'TYPE C-1 AFCE & CLUTCH', detail: 'NOSE 12 DEG DOWN RUNAWAY TO VNE 300 [E10/E11/E01]' },
];

const FIVE_MIN_SECS = 300.0;

function bottomRightScrubRect() { return { x: 748, y: 668, w: 342, h: 40 }; }
function bottomRightTrackRect() { return { x: 762, y: 689, w: 314, h: 12 }; }

function computeAreaName(cap) {
  if (cap.x >= 1984 && cap.y <= 820) return 'COCKPIT';
  if (cap.x < 460 && cap.y >= 880) return 'AFT TOOL SET';
  if (cap.x < 608 && cap.y >= 880) return 'TAIL HOLD';
  if (cap.y < 864) {
    if (cap.x >= 1840) return 'BLACKBOX HALL';
    if (cap.x >= 1056) return 'TOP AVIONICS DECK';
    return 'AFT UPPER DECK';
  }
  if (cap.x >= 1840) return 'FWD UTILITY BAY';
  if (cap.x >= 1056) return 'MAIN CARGO HOLD';
  return 'AFT STORAGE HOLD';
}

function formatMMSS(secs) {
  const tot = Math.max(0, Math.ceil(secs));
  return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
}

function countSolvedErrors(repairedIds) {
  let n = 0;
  for (const id of repairedIds) if (id !== 'EQ_BLACKBOX') n++;
  return n;
}

// -------------------------------------------------------------------------------------
// ## InputManager — UNIFIED KEYBOARD, POINTER & WHEEL INPUT STATE
//   WHAT : Translates DOM keyboard, pointer, and wheel events into frame-polled flags.
//   USES : `Set` (`this.down` held, `this.pressed` single-frame edges), `toCanvas()`
//          rect projection (CSS size → logical 1280×720), `this._wheelNext` accumulator.
//   WHY  : Prevents missed key presses between `requestAnimationFrame` ticks and maps
//          mouse/touch coordinates identically regardless of browser window scaling.
//   HOW  : Call `isDown(code)` / `justPressed(code)` anywhere during `frame()`, then
//          `endFrame()` once at the end of `frame()` to clear edge flags & wheel delta.
// -------------------------------------------------------------------------------------
class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { x: 640, y: 360 };
    this.mouseDown = false;
    this.mouseClicked = false;
    this.wheel = 0;
    this._wheelNext = 0;
    this._onUnlock = null;

    window.addEventListener('keydown', (e) => {
      if (this._onUnlock) this._onUnlock();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Enter', 'NumpadEnter', 'Backspace', 'F1', 'F2'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.pressed.add(e.code);
        if (e.code === 'NumpadEnter') this.pressed.add('Enter');
        if (e.code.startsWith('Numpad') && e.code.length === 7 && e.code[6] >= '0' && e.code[6] <= '9') {
          this.pressed.add('Digit' + e.code[6]);
        }
      }
      this.down.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.down.clear();
      this.mouseDown = false;
    });

    const toCanvas = (clientX, clientY) => {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1280, (clientX - r.left) * (1280 / Math.max(1, r.width)))),
        y: Math.max(0, Math.min(720, (clientY - r.top) * (720 / Math.max(1, r.height)))),
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      if (this._onUnlock) this._onUnlock();
      this.mouse = toCanvas(e.clientX, e.clientY);
      this.mouseDown = true;
      this.mouseClicked = true;
    });

    window.addEventListener('pointermove', (e) => {
      this.mouse = toCanvas(e.clientX, e.clientY);
    });

    window.addEventListener('pointerup', () => {
      this.mouseDown = false;
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this._wheelNext += e.deltaY < 0 ? 1 : -1;
    }, { passive: false });
  }

  isDown(code) { return this.down.has(code); }
  justPressed(code) { return this.pressed.has(code); }
  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
    this.wheel = this._wheelNext;
    this._wheelNext = 0;
  }
}

// -------------------------------------------------------------------------------------
// ## loadImage() & streamGameAssets() — INTRO-FIRST SMART STREAMING LOADER
//   WHAT : Boots the intro IMMEDIATELY using only `core/assets/intro/intro.png` (no
//          blocking loading veil!), while loading the tileset, glacier backdrop,
//          spritesheets, lock/blackbox panels, and all 10 world/zoom sprites in parallel
//          in the background while the intro plays.
// -------------------------------------------------------------------------------------
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

function getGameImageManifest() {
  return {
    tileset: 'core/assets/c87_tileset.png',
    glacierBg: 'core/assets/himalayan_glacier_bg.png',
    captainSheet: 'character/captain_spritesheet.png',
    soldierSheet: 'character/soldier_spritesheet.png',
    doorLockPanel: 'level/doorlock/door_lock_panel.png',
    doorLockWheel: 'level/doorlock/door_lock_wheel.png',
    doorLockWall: 'level/doorlock/door_lock_wall.png',
    blackboxLppPanel: 'level/blackbox/blackbox_lpp_panel.png',
    blackboxWall: 'level/blackbox/blackbox_wall.png',
    equipWorld01: 'level/f01/f01_world.png',
    equipWorld02: 'level/f02/f02_world.png',
    equipWorld03: 'level/f03/f03_world.png',
    equipWorld04: 'level/f04/f04_world.png',
    equipWorld05: 'level/f05/f05_world.png',
    equipWorld06: 'level/f06/f06_world.png',
    equipWorld07: 'level/f07/f07_world.png',
    equipWorld08: 'level/f08/f08_world.png',
    equipWorld09: 'level/f09/f09_world.png',
    equipWorld10: 'level/f10/f10_world.png',
  };
}

async function streamGameAssets(onProgress) {
  const imageManifest = getGameImageManifest();
  const keys = Object.keys(imageManifest);
  const total = keys.length + 1;
  let loaded = 0;
  const result = {};

  if (window.EMBEDDED_TMJ) {
    result.tmj = window.EMBEDDED_TMJ;
  } else {
    const mapResp = await fetch('core/assets/c87_interior.tmj');
    if (!mapResp.ok) throw new Error(`HTTP ${mapResp.status} loading c87_interior.tmj`);
    result.tmj = await mapResp.json();
  }
  loaded++;
  onProgress(loaded / total, 'MAP READY');

  await Promise.all(
    keys.map(async (k) => {
      result[k] = await loadImage(imageManifest[k]);
      loaded++;
      onProgress(loaded / total, k.toUpperCase());
    })
  );
  return result;
}

// -------------------------------------------------------------------------------------
// ## drawSmoothHullExtensions() — CURVED C-87 TAIL EMPENNAGE & STREAMLINED NOSE
//   WHAT : Replaces the old boxy stair-stepped tail/nose tiles with smooth weathered
//          olive-drab C-87 curvature (matched to tileset #58603e / #80885e / #363c28):
//            - Broad swept vertical dorsal tail fin + rounded horizontal stabilizer
//            - Curved aft tail cone merging smoothly into interior walls at x=320..448
//            - Streamlined forward nose radome, windshield brow & curved chin belly
// -------------------------------------------------------------------------------------
function drawSmoothHullExtensions(ctx) {
  const OLIVE = '#58603e';
  const OLIVE_DARK = '#464d32';
  const OLIVE_SHAD = '#363c28';
  const OLIVE_HI = '#7d865c';
  const OUTLINE = '#1b211d';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // === 1. BROAD SWEPT VERTICAL TAIL FIN (C-87 LIBERATOR TWIN-FIN SILHOUETTE) ===
  ctx.beginPath();
  ctx.moveTo(602, 676); // smooth dorsal fillet root along roofline
  ctx.bezierCurveTo(568, 650, 526, 562, 474, 420); // sweeping leading edge
  ctx.quadraticCurveTo(454, 360, 412, 354);        // rounded broad fin tip front
  ctx.lineTo(232, 354);                            // wide flat-arched upper fin crown
  ctx.bezierCurveTo(186, 356, 162, 392, 156, 466); // broad rounded trailing curve
  ctx.bezierCurveTo(150, 566, 156, 650, 174, 760); // smoothly tucked into aft tail cone
  ctx.lineTo(602, 760);
  ctx.closePath();
  ctx.fillStyle = OLIVE;
  ctx.fill();

  // Stroke ONLY the exposed outer fin contour (no harsh seam across tail cone!)
  ctx.beginPath();
  ctx.moveTo(602, 676);
  ctx.bezierCurveTo(568, 650, 526, 562, 474, 420);
  ctx.quadraticCurveTo(454, 360, 412, 354);
  ctx.lineTo(232, 354);
  ctx.bezierCurveTo(186, 356, 162, 392, 156, 466);
  ctx.bezierCurveTo(150, 566, 156, 650, 174, 760);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Fin sunlit dorsal leading-edge highlight band
  ctx.beginPath();
  ctx.moveTo(596, 674);
  ctx.bezierCurveTo(562, 646, 522, 560, 471, 422);
  ctx.quadraticCurveTo(452, 366, 414, 360);
  ctx.lineTo(238, 360);
  ctx.strokeStyle = OLIVE_HI;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Rudder hinge panel seam & horizontal trim tabs
  ctx.strokeStyle = OLIVE_SHAD;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(278, 360); ctx.lineTo(278, 704); ctx.stroke();
  ctx.strokeStyle = 'rgba(28, 34, 28, 0.48)';
  ctx.lineWidth = 1.5;
  for (const sy of [424, 492, 560, 628]) {
    ctx.beginPath(); ctx.moveTo(160, sy); ctx.lineTo(480, sy); ctx.stroke();
  }
  ctx.fillStyle = OLIVE_HI;
  for (let ry = 376; ry < 690; ry += 28) {
    ctx.fillRect(284, ry, 2, 2);
    ctx.fillRect(270, ry, 2, 2);
  }

  // === 2. SMOOTH CURVED AFT FUSELAGE CONE (MERGES INTO x=320..488, y=704..991) ===
  ctx.beginPath();
  ctx.moveTo(506, 676);
  ctx.lineTo(506, 704);
  ctx.bezierCurveTo(372, 704, 238, 718, 176, 756); // smooth upper tail curve
  ctx.bezierCurveTo(132, 784, 122, 838, 148, 886); // broad rounded tail turret cone
  ctx.bezierCurveTo(186, 954, 302, 988, 464, 991); // smooth lower belly transition
  ctx.lineTo(506, 991);
  ctx.lineTo(506, 676);
  ctx.closePath();
  ctx.fillStyle = OLIVE;
  ctx.fill();

  // Lower belly underside shading curve (matches TMJ row 30 underside)
  ctx.beginPath();
  ctx.moveTo(148, 886);
  ctx.bezierCurveTo(186, 954, 302, 988, 464, 991);
  ctx.lineTo(464, 962);
  ctx.bezierCurveTo(318, 958, 210, 926, 170, 868);
  ctx.closePath();
  ctx.fillStyle = OLIVE_SHAD;
  ctx.fill();

  // Subtle dorsal tail-base fairing highlight
  ctx.beginPath();
  ctx.moveTo(504, 706);
  ctx.bezierCurveTo(372, 706, 238, 720, 178, 758);
  ctx.strokeStyle = OLIVE_HI;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Outer curved tail cone outline
  ctx.beginPath();
  ctx.moveTo(506, 704);
  ctx.bezierCurveTo(372, 704, 238, 718, 176, 756);
  ctx.bezierCurveTo(132, 784, 122, 838, 148, 886);
  ctx.bezierCurveTo(186, 954, 302, 988, 464, 991);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Horizontal stabilizer oval fairing cap (blended seamlessly across tail cone)
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(104, 790, 212, 54, 26) : ctx.rect(104, 790, 212, 54);
  ctx.fillStyle = OLIVE_DARK;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = OLIVE_HI;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(128, 796); ctx.lineTo(294, 796); ctx.stroke();

  // === 3. SMOOTH STREAMLINED NOSE RADOME & BELLY FAIRING (x=2218..2528) ===
  ctx.beginPath();
  ctx.moveTo(2216, 673); // flush with upper roofline rim (no 2px lip!)
  ctx.bezierCurveTo(2288, 688, 2376, 726, 2450, 774);
  ctx.bezierCurveTo(2514, 814, 2536, 868, 2504, 916);
  ctx.bezierCurveTo(2464, 976, 2348, 991, 2216, 991);
  ctx.lineTo(2216, 673);
  ctx.closePath();
  ctx.fillStyle = OLIVE;
  ctx.fill();

  // Underside nose chin shadow sweep
  ctx.beginPath();
  ctx.moveTo(2504, 916);
  ctx.bezierCurveTo(2464, 976, 2348, 991, 2216, 991);
  ctx.lineTo(2216, 958);
  ctx.bezierCurveTo(2344, 958, 2442, 944, 2478, 898);
  ctx.closePath();
  ctx.fillStyle = OLIVE_SHAD;
  ctx.fill();

  // Upper nose glare-shield highlight edge
  ctx.beginPath();
  ctx.moveTo(2218, 679);
  ctx.bezierCurveTo(2290, 694, 2374, 730, 2446, 776);
  ctx.strokeStyle = OLIVE_HI;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Dark weathered nose radome tip cap
  ctx.beginPath();
  ctx.moveTo(2454, 778);
  ctx.bezierCurveTo(2514, 816, 2532, 868, 2502, 914);
  ctx.quadraticCurveTo(2468, 882, 2454, 778);
  ctx.closePath();
  ctx.fillStyle = '#333834';
  ctx.fill();

  // Nose panel seams & clean outline
  ctx.strokeStyle = 'rgba(28, 34, 28, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(2316, 712); ctx.lineTo(2316, 984); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(2408, 756); ctx.lineTo(2408, 966); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(2216, 868); ctx.lineTo(2514, 868); ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(2216, 673);
  ctx.bezierCurveTo(2288, 688, 2376, 726, 2450, 774);
  ctx.bezierCurveTo(2514, 814, 2536, 868, 2504, 916);
  ctx.bezierCurveTo(2464, 976, 2348, 991, 2216, 991);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Subtle rounded chin pitot tube probe on nose tip
  ctx.strokeStyle = '#9aa298';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(2514, 862); ctx.lineTo(2548, 862); ctx.stroke();

  ctx.restore();
}

// Smooth interior olive fairing covering the old stepped top-left aft bulkhead corner (row 23 cols 12..14)
function drawAftInteriorCornerTrim(ctx) {
  ctx.save();
  ctx.fillStyle = '#58603e';
  ctx.beginPath();
  ctx.moveTo(318, 704);
  ctx.lineTo(506, 704);
  ctx.quadraticCurveTo(408, 742, 318, 792);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1b211d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(506, 704);
  ctx.quadraticCurveTo(408, 742, 318, 792);
  ctx.stroke();
  ctx.restore();
}

// -------------------------------------------------------------------------------------
// ## drawBigTopEngineFan() — OVERSIZED ANIMATED R-1830 WING ENGINE & PROPELLER
//   WHAT : Draws a large, detailed Pratt & Whitney R-1830 radial engine nacelle, cooling
//          gills, metallic spinner dome, and spinning 3-blade propeller fan on top of
//          the upper wing (strictly y <= 692 so nothing intersects the cabin/F07).
// -------------------------------------------------------------------------------------
function drawBigTopEngineFan(ctx, uiTime) {
  const OLIVE = '#58603e';
  const OLIVE_DARK = '#3f452d';
  const OLIVE_HI = '#838c62';
  const STEEL = '#5f6764';
  const OUTLINE = '#1a201d';

  const nacX = 1290;
  const nacY = 560; // top edge well above roofline; bottom stops at ~684 (< 704!)
  const hubX = nacX + 206;
  const hubY = nacY + 56;

  ctx.save();
  ctx.lineJoin = 'round';

  // Streamlined engine nacelle pod mounted onto top wing (curved rear tail fairing)
  ctx.beginPath();
  ctx.moveTo(nacX - 46, hubY + 12);
  ctx.bezierCurveTo(nacX - 6, nacY + 4, nacX + 86, nacY - 8, nacX + 188, nacY + 2);
  ctx.lineTo(nacX + 188, nacY + 110);
  ctx.bezierCurveTo(nacX + 94, nacY + 122, nacX + 10, nacY + 104, nacX - 46, hubY + 12);
  ctx.closePath();
  ctx.fillStyle = OLIVE;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top highlight & lower nacelle shadow
  ctx.strokeStyle = OLIVE_HI;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(nacX + 22, nacY + 10);
  ctx.quadraticCurveTo(nacX + 106, nacY - 2, nacX + 182, nacY + 8);
  ctx.stroke();

  ctx.fillStyle = OLIVE_DARK;
  ctx.beginPath();
  ctx.moveTo(nacX + 24, nacY + 88);
  ctx.quadraticCurveTo(nacX + 104, nacY + 106, nacX + 184, nacY + 104);
  ctx.lineTo(nacX + 184, nacY + 78);
  ctx.lineTo(nacX + 24, nacY + 78);
  ctx.closePath();
  ctx.fill();

  // Cowl flap exhaust cooling gills along aft cowling ring
  ctx.fillStyle = '#252a26';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(nacX + 132, nacY + 18 + i * 14, 16, 8);
  }

  // Forward rounded steel radial engine cowling ring
  ctx.fillStyle = STEEL;
  ctx.beginPath();
  ctx.ellipse(nacX + 188, hubY, 22, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Dark radial cylinder face & intake vanes
  ctx.fillStyle = '#1b2022';
  ctx.beginPath();
  ctx.ellipse(nacX + 194, hubY, 15, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Radial engine cylinder star fins peeking inside cowling mouth
  ctx.strokeStyle = '#6c7470';
  ctx.lineWidth = 2.5;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(nacX + 194, hubY);
    ctx.lineTo(nacX + 194 + Math.cos(a) * 12, hubY + Math.sin(a) * 36);
    ctx.stroke();
  }

  // Subtle spinning motion blur disc (big Hamilton Standard fan envelope, clamped above y=690!)
  const propR = 114;
  ctx.save();
  ctx.beginPath();
  ctx.rect(hubX - 30, hubY - propR - 10, 60, (hubY + Math.min(propR, 128)) - (hubY - propR - 10));
  ctx.clip();
  ctx.fillStyle = 'rgba(205, 220, 224, 0.14)';
  ctx.beginPath();
  ctx.ellipse(hubX, hubY, 16, propR, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spinning 3-blade propeller fan with yellow safety tips
  const phase = uiTime * 24;
  for (let b = 0; b < 3; b++) {
    const ang = phase + (b * Math.PI * 2) / 3;
    const tipY = Math.sin(ang) * propR;
    const depthX = Math.cos(ang) * 9;
    const bladeW = 10 + Math.abs(Math.cos(ang)) * 5;
    ctx.fillStyle = '#202628';
    ctx.beginPath();
    ctx.moveTo(hubX - 4, hubY);
    ctx.quadraticCurveTo(hubX + depthX - bladeW * 0.6, hubY + tipY * 0.55, hubX + depthX, hubY + tipY);
    ctx.quadraticCurveTo(hubX + depthX + bladeW * 0.6, hubY + tipY * 0.55, hubX + 4, hubY);
    ctx.closePath();
    ctx.fill();
    // Yellow tip stripe
    ctx.fillStyle = '#dfc04a';
    ctx.fillRect(hubX + depthX - 5, hubY + tipY * 0.9 - 3, 10, 6);
  }
  ctx.restore();

  // Polished steel/olive propeller spinner dome
  ctx.fillStyle = '#8b9384';
  ctx.beginPath();
  ctx.moveTo(hubX - 10, hubY - 22);
  ctx.quadraticCurveTo(hubX + 34, hubY, hubX - 10, hubY + 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Spinner specular glint
  ctx.fillStyle = 'rgba(244, 248, 228, 0.55)';
  ctx.beginPath();
  ctx.ellipse(hubX + 8, hubY - 8, 9, 4, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// -------------------------------------------------------------------------------------
// ## resolveTimeScrubTarget() & applyTimeScrub() — BOTTOM-RIGHT 5-MIN DEBUG/SKIP BAR
//   WHAT : Picks which 5-minute clock the draggable bar controls (`DOOR 5M`, `BBOX 5M`,
//          or the active/nearest `F01..F10 5M` timer) and charges skipped time to the
//          60-minute mission countdown while triggering blueprint dispatch at 300s.
//   USES : `map.findGroup('Equipment_Inspect')`, `portal.phaseOf()`,
//          `soldiers.requestBlueprintDelivery()`, `stateObj.equipSpentSec[0..9]`.
//   WHY  : Lets players and testers fast-forward any 5:00 wait (door breach or blueprint
//          delivery) cleanly while keeping simulation clocks mathematically consistent.
// -------------------------------------------------------------------------------------
function resolveTimeScrubTarget(map, cap, soldiers, portal, repairedIds, panelsRevealed, preBlackboxTimer, equipSpentSec) {
  if (!cap.cockpitDoorUnlocked) {
    return { levelMode: -1, tag: 'DOOR 5M', elapsedSec: Math.max(0, Math.min(300, soldiers.cockpitTrappedTimer)) };
  }
  if (!panelsRevealed) {
    return { levelMode: -2, tag: 'BBOX 5M', elapsedSec: Math.max(0, Math.min(300, preBlackboxTimer)) };
  }
  let activeIdx = -1;
  if (portal.isOpen && portal.ctx.problemNumber >= 1 && portal.ctx.problemNumber <= 10) {
    activeIdx = portal.ctx.problemNumber - 1;
  } else if (cap.nearbyStation && cap.nearbyStation.name !== 'EQ_BLACKBOX') {
    const pn = parseInt(cap.nearbyStation.prop('problem_num', '0'), 10);
    if (pn >= 1 && pn <= 10 && !repairedIds.has(cap.nearbyStation.name)) activeIdx = pn - 1;
  }
  if (activeIdx < 0 && portal && typeof portal.phaseOf === 'function') {
    for (let pn = 1; pn <= 10; pn++) {
      if (portal.phaseOf(pn) === 'ACTIVE') { activeIdx = pn - 1; break; }
    }
  }
  if (activeIdx < 0) {
    let bestPn = 999;
    const eqG = map.findGroup('Equipment_Inspect');
    if (eqG) {
      for (const eo of eqG.objects) {
        if (eo.name === 'EQ_BLACKBOX') continue;
        const pn = parseInt(eo.prop('problem_num', '0'), 10);
        if (pn >= 1 && pn <= 10 && !repairedIds.has(eo.name) && pn < bestPn) {
          bestPn = pn;
          activeIdx = pn - 1;
        }
      }
    }
  }
  if (activeIdx < 0) activeIdx = 0;
  return {
    levelMode: activeIdx,
    tag: `F${String(activeIdx + 1).padStart(2, '0')} 5M`,
    elapsedSec: Math.max(0, Math.min(300, equipSpentSec[activeIdx])),
  };
}

function applyTimeScrub(newLevelSec, map, cap, soldiers, portal, repairedIds, panelsRevealed, stateObj) {
  newLevelSec = Math.max(0, Math.min(300, newLevelSec));
  const ctx = resolveTimeScrubTarget(map, cap, soldiers, portal, repairedIds, panelsRevealed, stateObj.preBlackboxTimer, stateObj.equipSpentSec);
  const deltaSec = newLevelSec - ctx.elapsedSec;
  if (Math.abs(deltaSec) < 0.01) return;

  stateObj.missionRemainingSec = Math.max(0, Math.min(3600, stateObj.missionRemainingSec - deltaSec));

  if (ctx.levelMode === -1) {
    soldiers.cockpitTrappedTimer = newLevelSec;
    if (newLevelSec < 299 && soldiers.doorBreakStage === DoorBreakStage.TELL_STEP_BACK) {
      soldiers.doorBreakStage = DoorBreakStage.NONE;
      for (const s of soldiers.soldiers) if (s.task === 'RESCUE_GATHER') s.task = 'STANDBY_PATROL';
    }
  } else if (ctx.levelMode === -2) {
    stateObj.preBlackboxTimer = newLevelSec;
  } else if (ctx.levelMode >= 0 && ctx.levelMode < 10) {
    stateObj.equipSpentSec[ctx.levelMode] = newLevelSec;
    if (newLevelSec >= 300 && !stateObj.equipBpDispatched[ctx.levelMode] && panelsRevealed) {
      const eqG = map.findGroup('Equipment_Inspect');
      if (eqG) {
        for (const eo of eqG.objects) {
          if (parseInt(eo.prop('problem_num', '0'), 10) === ctx.levelMode + 1) {
            if (soldiers.requestBlueprintDelivery(ctx.levelMode + 1, eo.name, eo.prop('label', eo.name))) {
              stateObj.equipBpDispatched[ctx.levelMode] = true;
            }
            break;
          }
        }
      }
    } else if (newLevelSec < 295) {
      stateObj.equipBpDispatched[ctx.levelMode] = false;
    }
  }

  if (deltaSec > 0) {
    for (const s of soldiers.soldiers) {
      if (s.task === 'WORK_REPAIR' && s.assignedFailIdx >= 0 && s.assignedFailIdx < soldiers.failures.length) {
        const f = soldiers.failures[s.assignedFailIdx];
        if (f.helpOwner < 0 && f.progress < 100) {
          f.progress = Math.min(100, f.progress + deltaSec * (0.45 * s.personalSpeedMult));
        }
      }
    }
  }
}

function drawIceStormWind(ctx, viewRect, uiTime) {
  for (let g = 0; g < 36; g++) {
    const speed = 420 + (g % 5) * 65;
    const spanW = 3200;
    const gx = spanW - ((g * 237 + uiTime * speed) % spanW) - 160;
    const gy = 180 + ((g * 53) % 790) + Math.sin(uiTime * 2.1 + g) * 14;
    if (gx < viewRect.x - 180 || gx > viewRect.x + viewRect.w + 180) continue;
    const len = 62 + (g % 4) * 28;
    const thickness = g % 3 === 0 ? 2 : 1;
    const a = 78 + (g % 4) * 28;
    drawLine(ctx, gx, gy, gx - len, gy + 7, thickness, rgba(212, 232, 246, a));
  }
}

// --- Boot Application (Smart Intro-First Streaming Loader — ZERO Blocking Veil) ---
async function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.focus();

  const audio = new RetroSoundBank();
  audio.initMedia('core/assets/war.mp3', null);

  const input = new InputManager(canvas);
  input._onUnlock = () => audio.unlock();
  const touchControls = new TouchControlsOverlay(canvas, input);

  // Immediately render INTRO on frame 0 while core/assets/intro/intro.png streams first
  const cutscene = new IntroCutsceneController({ introImg: null });
  loadImage('core/assets/intro/intro.png').then((img) => {
    cutscene.img = img;
  }).catch(() => {});

  // Core game subsystem handles populated once background stream completes
  let assets = null;
  let map = null;
  let captain = null;
  let soldiers = null;
  let doorLock = null;
  let bbLpp = null;
  let portal = null;
  let bpPortal = null;
  let gameReady = false;
  let bgLoadFrac = 0;
  let bgLoadErr = '';
  let waitingForReady = false;

  streamGameAssets((frac) => {
    bgLoadFrac = frac;
  }).then((loaded) => {
    assets = loaded;
    map = new TmxMap();
    map.initFromJson(assets.tmj, assets.tileset);
    captain = new CaptainController();
    captain.sheet = assets.captainSheet;
    soldiers = new SoldierCrowd(assets.soldierSheet);
    doorLock = new CockpitDoorLockUI(assets);
    bbLpp = new BlackBoxLppUI(assets);
    portal = new ProblemPortalDispatcher(assets);
    portal.preloadPanels();
    bpPortal = new BlueprintPortalDispatcher();
    gameReady = true;
    if (waitingForReady) {
      waitingForReady = false;
      enterExplore();
    }
  }).catch((err) => {
    bgLoadErr = err && err.message ? err.message : String(err);
    if (typeof window.__showBootError === 'function') window.__showBootError(bgLoadErr);
  });

  let state = 'INTRO';
  let modalMode = ModalMode.NONE;
  let globalT = 0;
  let uiTime = 0;
  let tick = 0;

  let cam = { target: { x: 2128, y: 746 }, zoom: 1.0 };
  let zoomedIn = false;
  let showDebug = false;
  let panelsRevealed = false;
  let panelAlpha = 1.0;
  let repairedIds = new Set();

  const gState = {
    missionRemainingSec: 3600,
    preBlackboxTimer: 0,
    equipSpentSec: new Array(10).fill(0),
    equipBpDispatched: new Array(10).fill(false),
  };
  let equipBpUnlocked = new Array(10).fill(false);
  let returnToProblemPortal = false;
  let shakeTimer = 0;
  let zoomTargetX = 0;
  let zoomTargetY = 0;
  let modalFocusTimer = 0;
  let modalOverlayAlpha = 0;
  let scrubDragging = false;

  const enterExplore = () => {
    if (!gameReady) {
      waitingForReady = true;
      return;
    }
    state = 'EXPLORE';
    modalMode = ModalMode.NONE;
    captain.spawnFromMap(map);
    soldiers.spawnAll(map);
    repairedIds.clear();
    panelsRevealed = false;
    panelAlpha = 1.0;
    gState.missionRemainingSec = 3600;
    gState.preBlackboxTimer = 0;
    gState.equipSpentSec.fill(0);
    gState.equipBpDispatched.fill(false);
    equipBpUnlocked.fill(false);
    returnToProblemPortal = false;
    doorLock.reset();
    bbLpp.reset();
    portal.resetAll();
    bpPortal.close();
    scrubDragging = false;
    zoomedIn = false;
    cam.zoom = 1.0;
    cam.target.x = captain.x;
    cam.target.y = captain.y - 54;
    audio.pauseIntroAudio();
    audio.updateBgm(0.14);
  };

  const beginZoomModal = (targetMode, tx, ty) => {
    zoomTargetX = tx;
    zoomTargetY = ty;
    modalFocusTimer = 0;
    modalOverlayAlpha = 0;
    modalMode = targetMode;
  };

  const openBlueprintByNum = (eqNum, fromProblemPortal) => {
    if (eqNum < 1 || eqNum > 10) return false;
    const eqG = map.findGroup('Equipment_Inspect');
    if (!eqG) return false;
    for (const eo of eqG.objects) {
      if (parseInt(eo.prop('problem_num', '0'), 10) === eqNum) {
        const gx = parseFloat(eo.prop('gfx_x', String(eo.rect.x)));
        const gy = parseFloat(eo.prop('gfx_y', String(eo.rect.y)));
        const gw = parseFloat(eo.prop('gfx_w', String(eo.rect.w)));
        const gh = parseFloat(eo.prop('gfx_h', String(eo.rect.h)));
        if (bpPortal.open(eo.name, eqNum, eo.prop('label', eo.name), eo.prop('domain', 'SYSTEM'), eo.prop('fault_code', 'ERR'))) {
          // Captain visibly keeps the collected cyanotype blueprint scroll in hand!
          captain.holdingBlueprint = true;
          captain.heldBlueprintNum = eqNum;
          equipBpUnlocked[eqNum - 1] = true;
          returnToProblemPortal = fromProblemPortal;
          soldiers.completeBlueprintDelivery(eqNum);
          beginZoomModal(ModalMode.BLUEPRINT_PORTAL, gx + gw * 0.5, gy + gh * 0.5);
          audio.playTone('radio', 1.2);
          return true;
        }
      }
    }
    return false;
  };

  // -----------------------------------------------------------------------------------
  // ## drawExploreScene() — MAIN WORLD, EQUIPMENT, SPOTLIGHT & HUD RENDER PASS
  //   HOW  : Renders strictly back-to-front:
  //          1) Parallax Himalayan glacier backdrop + blowing ice-storm wind streaks
  //          2) Tiled layers 0..5 (hull, structure, ladders, cargo) + ambient sparks
  //          3) 10 C-87 equipment hardware rigs (`drawWorldEquipmentRig`) + wall units
  //          4) Soldiers & Captain + foreground Layer 6 props
  //          5) Layer 7 hull panel mask with captain spotlight (`map.drawMaskedPanelLayer`)
  //          6) Layer 8 wing/engine overlay, optional F1 debug hitboxes, zoom reticle
  //          7) Screen-space HUD: bottom-left status, top-right active levels, 5m scrub bar
  // -----------------------------------------------------------------------------------
  function drawExploreScene(liveScrubCtx) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = rgba(11, 18, 32, 255);
    ctx.fillRect(0, 0, 1280, 720);

    const halfW = 640 / cam.zoom;
    const halfH = 360 / cam.zoom;
    const viewRect = { x: cam.target.x - halfW - 64, y: cam.target.y - halfH - 64, w: halfW * 2 + 128, h: halfH * 2 + 128 };

    ctx.save();
    ctx.translate(640, 360);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.target.x, -cam.target.y);

    if (assets.glacierBg) {
      const px = cam.target.x * 0.25;
      const bgScaleW = 3200, bgScaleH = 1000;
      const drawX = -(px % bgScaleW);
      ctx.drawImage(assets.glacierBg, drawX, 0, bgScaleW, bgScaleH);
      ctx.drawImage(assets.glacierBg, drawX + bgScaleW, 0, bgScaleW, bgScaleH);
    }

    drawIceStormWind(ctx, viewRect, uiTime);
    // Smooth curved C-87 tail empennage & streamlined nose radome (replaces boxy tile stair-steps)
    drawSmoothHullExtensions(ctx);
    // Draw structural layers 0..3, ONLY ladders (73/74) on Layer 4 behind crew, and Layer 5 cargo
    map.drawLayerRange(ctx, 0, 3, viewRect);
    drawAftInteriorCornerTrim(ctx);
    map.drawLayerFiltered(ctx, 4, viewRect, (gid) => gid === 73 || gid === 74);
    map.drawLayerRange(ctx, 5, 5, viewRect);
    soldiers.drawFailureFX(ctx, assets.tileset, uiTime, panelsRevealed, null);

    // === RENDER 10 C-87 HARDWARE STATIONS ON MAP (F01..F10 + BLACK BOX) ===
    const eqGroup = map.findGroup('Equipment_Inspect');
    if (eqGroup) {
      for (const eq of eqGroup.objects) {
        const isBlackbox = eq.name === 'EQ_BLACKBOX';
        const visible = panelsRevealed ? true : (isBlackbox && captain.cockpitDoorUnlocked);
        if (!visible) continue;
        const done = repairedIds.has(eq.name);
        const isNear = captain.nearbyStation === eq;
        const pulse = 0.5 + 0.5 * Math.sin(uiTime * 4.5);
        const gfxRect = {
          x: parseFloat(eq.prop('gfx_x', String(eq.rect.x))),
          y: parseFloat(eq.prop('gfx_y', String(eq.rect.y))),
          w: parseFloat(eq.prop('gfx_w', String(eq.rect.w))),
          h: parseFloat(eq.prop('gfx_h', String(eq.rect.h))),
        };
        if (isBlackbox) {
          const bc = done ? rgba(88, 214, 141, 180) : rgba(255, 204, 84, Math.floor(140 + 110 * pulse));
          strokeRect(ctx, gfxRect.x, gfxRect.y, gfxRect.w, gfxRect.h, isNear ? 3.5 : 2.5, bc);
        } else {
          const pn = parseInt(eq.prop('problem_num', '0'), 10);
          drawWorldEquipmentRig(ctx, eq, done, isNear, uiTime, portal.worldTexFor(pn));
          if (!done && portal.phaseOf(pn) === 'ACTIVE') {
            ctx.fillStyle = rgba(250, 214, 86, 235);
            ctx.fillRect(gfxRect.x + 42, gfxRect.y - 12, 8, 8);
          }
        }
      }
    }

    bbLpp.drawWorldWallUnit(ctx, panelsRevealed, uiTime);
    doorLock.drawWorldWallUnit(ctx, captain.cockpitDoorUnlocked, uiTime);
    soldiers.draw(ctx, captain);

    if (!captain.cockpitDoorUnlocked) {
      const cols = map.findGroup('Collision_Floors');
      if (cols) {
        for (const obj of cols.objects) {
          if (obj.type === 'locked_door') {
            ctx.fillStyle = rgba(180, 44, 38, 155);
            ctx.fillRect(obj.rect.x, obj.rect.y, obj.rect.w, obj.rect.h);
            strokeRect(ctx, obj.rect.x, obj.rect.y, obj.rect.w, obj.rect.h, 2, rgba(255, 188, 72, 220));
            if (soldiers.doorBreakStage === DoorBreakStage.BASHING_DOOR && (soldiers.bashTimer % 0.5) > 0.35) {
              drawLine(ctx, obj.rect.x, obj.rect.y + 42, obj.rect.x - 16, obj.rect.y + 30, 2, rgba(252, 220, 74, 255));
              drawLine(ctx, obj.rect.x, obj.rect.y + 58, obj.rect.x - 18, obj.rect.y + 72, 2, rgba(250, 152, 48, 255));
            }
          }
        }
      }
    }

    captain.draw(ctx);
    // Render horizontal catwalk guardrails (70, 71, 72) IN FRONT OF captain & NPCs!
    map.drawLayerFiltered(ctx, 4, viewRect, (gid) => gid === 70 || gid === 71 || gid === 72);
    map.drawLayerRange(ctx, 6, 6, viewRect);

    if (panelAlpha > 0.01) {
      const useSpot = captain.cockpitDoorUnlocked && !panelsRevealed;
      map.drawMaskedPanelLayer(ctx, cam, viewRect, panelAlpha, captain.x, captain.y, useSpot);
      if (useSpot && Math.abs(captain.x - 1904) <= 210) {
        const pulse = 0.5 + 0.5 * Math.sin(uiTime * 6);
        strokeRect(ctx, 1888, 768, 32, 32, 2, rgba(255, 206, 90, Math.floor(140 + 115 * pulse)));
      }
    }

    map.drawLayerRange(ctx, 8, 8, viewRect, 1.0);
    // Enlarged Pratt & Whitney R-1830 radial engine cowling + spinning 3-blade propeller fan
    drawBigTopEngineFan(ctx, uiTime);

    if (showDebug) {
      const cols = map.findGroup('Collision_Floors');
      if (cols) for (const o of cols.objects) strokeRect(ctx, o.rect.x, o.rect.y, o.rect.w, o.rect.h, 2, rgba(90, 245, 130, 140));
      const rails = map.findGroup('Climbable_Rails');
      if (rails) for (const r of rails.objects) strokeRect(ctx, r.rect.x, r.rect.y, r.rect.w, r.rect.h, 2, rgba(255, 215, 70, 180));
      const hb = captain.hitbox();
      strokeRect(ctx, hb.x, hb.y, hb.w, hb.h, 2, rgba(255, 255, 0, 255));
      for (const s of soldiers.soldiers) {
        const shb = s.actor.hitbox();
        strokeRect(ctx, shb.x, shb.y, shb.w, shb.h, 2, rgba(120, 245, 160, 255));
        drawPixelText(ctx, `${s.callsign}: ${s.task}`, s.actor.x - 58, s.actor.y - 108, { r: 120, g: 245, b: 160 }, 1);
      }
    }

    if ([ModalMode.DOOR_LOCK_MECHANISM, ModalMode.BLACKBOX_LPP, ModalMode.PORTAL_BLOCK, ModalMode.BLUEPRINT_PORTAL].includes(modalMode) &&
      modalOverlayAlpha < 0.92) {
      const rad = Math.max(14, 36 - modalFocusTimer * 32);
      const a = Math.floor((1 - modalOverlayAlpha) * 230);
      const rc = (modalMode === ModalMode.BLACKBOX_LPP || modalMode === ModalMode.BLUEPRINT_PORTAL)
        ? rgba(124, 240, 178, a) : rgba(248, 210, 96, a);
      strokeRect(ctx, zoomTargetX - rad, zoomTargetY - rad * 0.65, rad * 2, rad * 1.3, 1.8, rc);
    }

    ctx.restore();

    // --- BOTTOM-LEFT MINIMAL HUD ---
    const timeStr = formatMMSS(gState.missionRemainingSec);
    const areaStr = computeAreaName(captain);
    const repairPct = Math.max(0, Math.min(100, Math.round(soldiers.repairPercentage())));
    const errSolved = countSolvedErrors(repairedIds);
    const repNum = `REPAIR: ${repairPct}`;
    const errStr = `ERR: ${errSolved}/10`;

    const hudX = 186, hudY = 674;
    const tW = timeStr.length * 10 + 12;
    const aW = areaStr.length * 10 + 14;
    const rW = repNum.length * 10 + 24;
    const eW = errStr.length * 10 + 12;
    const totalW = tW + aW + rW + eW + 10;

    ctx.fillStyle = rgba(10, 14, 20, 218); ctx.fillRect(hudX, hudY, totalW, 34);
    strokeRect(ctx, hudX, hudY, totalW, 34, 1, rgba(118, 136, 108, 255));

    let cx = hudX + 6;
    const timeCol = gState.missionRemainingSec <= 120 ? { r: 255, g: 92, b: 78 }
      : (gState.missionRemainingSec <= 600 ? { r: 255, g: 198, b: 72 } : { r: 244, g: 232, b: 168 });
    drawPixelText(ctx, timeStr, cx, hudY + 12, timeCol, 2);
    cx += tW;
    drawLine(ctx, cx - 5, hudY + 6, cx - 5, hudY + 28, 1, rgba(72, 86, 70, 255));

    drawPixelText(ctx, areaStr, cx, hudY + 12, { r: 156, g: 216, b: 245 }, 2);
    cx += aW;
    drawLine(ctx, cx - 5, hudY + 6, cx - 5, hudY + 28, 1, rgba(72, 86, 70, 255));

    const repCol = repairPct >= 100 ? { r: 104, g: 238, b: 146 } : { r: 255, g: 196, b: 86 };
    drawPixelText(ctx, repNum, cx, hudY + 12, repCol, 2);
    const pxOff = cx + repNum.length * 10 + 1;
    const pyOff = hudY + 12;
    ctx.fillStyle = rgba(repCol.r, repCol.g, repCol.b, 255);
    ctx.fillRect(pxOff, pyOff, 3, 3);
    drawLine(ctx, pxOff + 8, pyOff, pxOff + 1, pyOff + 10, 2, rgba(repCol.r, repCol.g, repCol.b, 255));
    ctx.fillRect(pxOff + 6, pyOff + 7, 3, 3);
    cx += rW;
    drawLine(ctx, cx - 5, hudY + 6, cx - 5, hudY + 28, 1, rgba(72, 86, 70, 255));

    drawPixelText(ctx, errStr, cx, hudY + 12, errSolved >= 10 ? { r: 104, g: 238, b: 146 } : { r: 234, g: 242, b: 228 }, 2);

    // === TOP-RIGHT RUNNING EMERGENCIES MONITOR (SIMULTANEOUS F01..F10 TRACKER) ===
    if (panelsRevealed && modalMode === ModalMode.NONE) {
      const running = [];
      for (let i = 1; i <= 10; i++) {
        const ph = portal.phaseOf(i);
        if (ph === 'ACTIVE') running.push({ num: i, code: `F${String(i).padStart(2, '0')}`, sec: gState.equipSpentSec[i - 1] });
      }
      if (running.length) {
        const mw = 236, mh = 26 + running.length * 20, mx = 1280 - mw - 14, my = 12;
        ctx.fillStyle = rgba(10, 14, 20, 220); ctx.fillRect(mx, my, mw, mh);
        strokeRect(ctx, mx, my, mw, mh, 1.5, rgba(250, 214, 86, 210));
        drawPixelText(ctx, `ACTIVE LEVELS (${running.length})`, mx + 10, my + 6, { r: 250, g: 214, b: 86 }, 1);
        running.forEach((r, idx) => {
          const yy = my + 24 + idx * 20;
          drawPixelText(ctx, `${r.code} RUNNING`, mx + 10, yy, { r: 230, g: 242, b: 228 }, 1);
          drawPixelText(ctx, formatMMSS(r.sec), mx + mw - 52, yy, r.sec >= FIVE_MIN_SECS ? { r: 104, g: 238, b: 146 } : { r: 255, g: 214, b: 120 }, 1);
        });
      }
    }

    if (soldiers.dialogueTimer > 0 && soldiers.lastCrewDialogue) {
      const dw = soldiers.lastCrewDialogue.length * 5 + 24;
      ctx.fillStyle = rgba(12, 18, 24, 222); ctx.fillRect(hudX, hudY - 26, dw, 22);
      strokeRect(ctx, hudX, hudY - 26, dw, 22, 1, rgba(128, 196, 230, 255));
      drawPixelText(ctx, soldiers.lastCrewDialogue, hudX + 10, hudY - 19, { r: 226, g: 242, b: 255 }, 1);
    }

    // --- BOTTOM-RIGHT 5-MINUTE DRAGGABLE TIMELINE SCRUB BAR ---
    if (modalMode === ModalMode.NONE || modalMode === ModalMode.PORTAL_BLOCK) {
      const sp = bottomRightScrubRect();
      const tr = bottomRightTrackRect();
      const frac = Math.max(0, Math.min(1, liveScrubCtx.elapsedSec / 300));
      const knobX = tr.x + tr.w * frac;

      ctx.fillStyle = rgba(10, 14, 20, 224); ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
      strokeRect(ctx, sp.x, sp.y, sp.w, sp.h, 1.5, scrubDragging ? rgba(250, 214, 86, 255) : rgba(118, 136, 108, 255));

      const hdr = `${liveScrubCtx.tag} ${formatMMSS(liveScrubCtx.elapsedSec)}/05:00 [DRAG]`;
      drawPixelText(ctx, hdr, sp.x + 12, sp.y + 6,
        scrubDragging ? { r: 255, g: 226, b: 108 } : { r: 216, g: 232, b: 214 }, 1);

      ctx.fillStyle = rgba(20, 26, 32, 255); ctx.fillRect(tr.x, tr.y, tr.w, tr.h);
      strokeRect(ctx, tr.x, tr.y, tr.w, tr.h, 1, rgba(72, 86, 70, 255));
      const fillW = Math.floor(tr.w * frac);
      if (fillW > 2) {
        ctx.fillStyle = frac >= 0.99 ? rgba(96, 226, 142, 220) : rgba(226, 168, 56, 220);
        ctx.fillRect(tr.x + 1, tr.y + 1, fillW - 1, tr.h - 2);
      }
      for (let m = 0; m <= 5; m++) {
        const tx = tr.x + (m / 5) * tr.w;
        drawLine(ctx, tx, tr.y - 2, tx, tr.y + tr.h + 2, 1.5, rgba(154, 174, 162, 210));
      }
      ctx.fillStyle = scrubDragging ? rgba(255, 226, 80, 255) : rgba(246, 240, 214, 255);
      ctx.fillRect(knobX - 4, tr.y - 5, 8, tr.h + 10);
      strokeRect(ctx, knobX - 4, tr.y - 5, 8, tr.h + 10, 1, rgba(16, 22, 26, 255));
    }

    // === CONTEXTUAL INTERACTIVE PROMPTS ===
    if (modalMode === ModalMode.NONE) {
      let prompt = '';
      const bp = panelsRevealed ? soldiers.nearbyDeliveredBlueprint(captain) : { found: false };

      if (soldiers.doorBreakStage === DoorBreakStage.TELL_STEP_BACK && !captain.cockpitDoorUnlocked) {
        prompt = captain.x < DOOR_SAFE_CAPTAIN_X
          ? 'CREW OUTSIDE DOOR: MOVE BEHIND PILOT SEAT TO BREAK DOOR!'
          : 'HOLD CLEAR - ALL 3 CREWMEN BREAKING DOOR NOW!';
      } else if (bp.found) {
        prompt = 'CREW: CAPTAIN, HAVE A LOOK!  [TAB] OPEN BLUEPRINT';
      } else if (captain.nearLockedDoor && !captain.cockpitDoorUnlocked) {
        prompt = 'HYDRAULIC DOOR LOCK // PRESS [ENTER] TO CRANK & UNLOCK';
      } else if (captain.nearbyStation && captain.nearbyStation.name === 'EQ_BLACKBOX') {
        prompt = panelsRevealed
          ? 'PRESS [ENTER] TO VIEW BLACK BOX ERROR LOGS'
          : 'BLACK BOX // PRESS [ENTER] FOR POWER MATRIX (LPP)';
      } else if (captain.nearbyStation && panelsRevealed) {
        const pnum = parseInt(captain.nearbyStation.prop('problem_num', '0'), 10);
        const lbl = captain.nearbyStation.prop('label', captain.nearbyStation.name);
        prompt = (pnum >= 1 && pnum <= 10 && equipBpUnlocked[pnum - 1])
          ? `[ENTER] REPAIR: ${lbl}   |   [TAB] BLUEPRINT`
          : `PRESS [ENTER] TO REPAIR: ${lbl}`;
      } else if (captain.activeLadder && !captain.climbing) {
        prompt = 'RAIL LADDER // PRESS [W] OR [S] TO CLIMB';
      }

      if (prompt) {
        const pw = prompt.length * 10 + 28;
        const px = Math.max(196, Math.min(1084 - pw, Math.floor((1280 - pw) * 0.5)));
        ctx.fillStyle = rgba(14, 20, 26, 232); ctx.fillRect(px, 608, pw, 38);
        strokeRect(ctx, px, 608, pw, 38, 1.5, bp.found ? rgba(110, 212, 255, 255) : rgba(244, 198, 78, 255));
        drawPixelText(ctx, prompt, px + 14, 620, bp.found ? { r: 210, g: 245, b: 255 } : { r: 255, g: 236, b: 150 }, 2);
      }
    } else if (modalMode === ModalMode.MISSION_RESULT) {
      const won = errSolved >= 10;
      ctx.fillStyle = rgba(6, 10, 14, 185); ctx.fillRect(0, 0, 1280, 720);
      const mx = 210, my = 180, mw = 860, mh = 330;
      ctx.fillStyle = rgba(14, 19, 25, 248); ctx.fillRect(mx, my, mw, mh);
      strokeRect(ctx, mx, my, mw, mh, 3, won ? rgba(110, 236, 148, 255) : rgba(255, 96, 82, 255));
      drawPixelText(ctx, won ? 'C-87 LIBERATOR SYSTEMS RESTORED - READY FOR TAKEOFF!' : '60-MINUTE DEADLINE EXPIRED - AIRCRAFT NOT REPAIRED',
        mx + 26, my + 32, won ? { r: 110, g: 236, b: 148 } : { r: 255, g: 96, b: 82 }, 2);
      drawPixelText(ctx, `BLACK BOX ERRORS SOLVED: ${errSolved}/10`, mx + 26, my + 90, { r: 244, g: 198, b: 78 }, 2);
      drawPixelText(ctx, `CREW PLANE REPAIR PROGRESS: ${repairPct} PCT   |   CREW HELPED: ${soldiers.crewGuidedCount}  IGNORED: ${soldiers.crewIgnoredCount}`,
        mx + 26, my + 126, { r: 156, g: 216, b: 245 }, 2);
      if (!won && errSolved >= 10 && repairPct < 100) {
        drawPixelText(ctx, 'CREW WORKED WITHOUT YOUR GUIDANCE AND COULD NOT FINISH NORMAL REPAIRS IN TIME!', mx + 26, my + 178, { r: 255, g: 168, b: 92 }, 1);
      }
      drawPixelText(ctx, 'PRESS [F2] TO RESTART MISSION', mx + 26, my + 276, { r: 234, g: 242, b: 228 }, 2);
    } else if (modalMode === ModalMode.BLACKBOX_LOG) {
      // Riveted weathered olive-steel Flight Recorder Error Ledger matching door_lock / equipment theme
      ctx.fillStyle = rgba(8, 12, 14, 196); ctx.fillRect(0, 0, 1280, 720);
      const mx = 104, my = 68, mw = 1072, mh = 584;
      // 3D drop shadow under steel ledger board
      ctx.fillStyle = rgba(0, 0, 0, 165); ctx.fillRect(mx + 6, my + 8, mw, mh);
      drawRivetedFrame(ctx, mx, my, mw, mh, 252);
      // Recessed dark header plaque
      ctx.fillStyle = rgba(16, 22, 18, 255); ctx.fillRect(mx + 18, my + 16, mw - 36, 56);
      strokeRect(ctx, mx + 18, my + 16, mw - 36, 56, 1.5, rgba(112, 124, 92, 255));
      drawPixelText(ctx, 'C-87 FLIGHT RECORDER // SYSTEM FAULT LEDGER', mx + 34, my + 24, { r: 238, g: 222, b: 162 }, 2);
      ctx.font = 'bold 12px "Courier New", Consolas, monospace';
      ctx.fillStyle = '#9ec494';
      ctx.fillText('POWER MATRIX AUTHORIZED  —  HULL PANELS REMOVED  —  10 CRITICAL FAULTS ACTIVE', mx + 34, my + 60);

      // Recessed dark ledger well
      ctx.fillStyle = rgba(14, 19, 16, 250); ctx.fillRect(mx + 18, my + 84, mw - 36, 444);
      strokeRect(ctx, mx + 18, my + 84, mw - 36, 444, 1.5, rgba(84, 96, 74, 255));

      BLACKBOX_ERRORS.forEach((e, i) => {
        const ry = my + 96 + i * 42;
        const solved = repairedIds.has(`EQ_${e.code}_${['CG_SHIFT','TURBO','HYDRAULIC','HEATER_O2','BUS_APU','FUEL_FUME','ICING','FEATHER','RADAR_NAV','AFCE'][i]}`);
        ctx.fillStyle = i % 2 === 0 ? rgba(24, 30, 24, 235) : rgba(18, 24, 20, 235);
        ctx.fillRect(mx + 26, ry, mw - 52, 36);
        strokeRect(ctx, mx + 26, ry, mw - 52, 36, 1, rgba(64, 76, 58, 220));
        // tiny brass/status lamp jewel
        ctx.fillStyle = solved ? '#5ea86a' : '#c8523e';
        ctx.beginPath(); ctx.arc(mx + 42, ry + 18, 5, 0, Math.PI * 2); ctx.fill();
        ctx.font = 'bold 14px "Courier New", Consolas, monospace';
        ctx.fillStyle = solved ? '#86c88a' : '#e07a5a';
        ctx.fillText(e.code, mx + 56, ry + 23);
        ctx.fillStyle = '#e6dec0';
        ctx.fillText(e.system, mx + 108, ry + 23);
        ctx.font = '12px "Courier New", Consolas, monospace';
        ctx.fillStyle = '#b4c0a4';
        ctx.fillText(e.detail, mx + 368, ry + 23);
      });

      ctx.fillStyle = rgba(16, 22, 18, 255); ctx.fillRect(mx + 18, my + mh - 46, mw - 36, 30);
      strokeRect(ctx, mx + 18, my + mh - 46, mw - 36, 30, 1, rgba(102, 114, 86, 255));
      ctx.font = 'bold 12px "Courier New", Consolas, monospace';
      ctx.textAlign = 'center'; ctx.fillStyle = '#eedca0';
      ctx.fillText('PRESS [ENTER] OR [ESC] TO CLOSE LEDGER & ZOOM-REPAIR EQUIPMENT', mx + mw * 0.5, my + mh - 27);
      ctx.textAlign = 'left';
    }
  }

  // -----------------------------------------------------------------------------------
  // ## frame(now) — FIXED-CLAMPED `requestAnimationFrame` GAME LOOP
  //   WHAT : Drives either the INTRO cutscene or EXPLORE/MODAL gameplay at up to 60 FPS.
  //   HOW  : Clamps `dt <= 0.05s` so tab-switching never causes huge physics jumps;
  //          updates mission clock, runs `portal.stepBackground()` for simultaneous F01..F10
  //          emergencies, ticks stored `equipSpentSec[0..9]` for 5m blueprint delivery,
  //          smoothly interpolates camera zoom (`DOOR 5.2x`, `BLACKBOX 5.0x`, `PORTAL 2.65x`),
  //          draws the world + active modal overlay, then clears edges via `input.endFrame()`.
  // -----------------------------------------------------------------------------------
  let lastTs = performance.now();
  function frame(now) {
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;
    uiTime += dt;
    tick++;

    if (input.justPressed('KeyM')) {
      audio.bgmOn = !audio.bgmOn;
      audio.sfxOn = audio.bgmOn;
      if (!audio.sfxOn) audio.stopLoops();
    }

    if (state === 'INTRO') {
      cutscene.stepPhysics(globalT, audio, !waitingForReady);
      if (!waitingForReady) globalT += dt;
      if (waitingForReady) {
        cutscene.draw(ctx, Math.min(globalT, cutscene.totalDuration - 0.1));
        ctx.fillStyle = rgba(10, 14, 20, 224); ctx.fillRect(460, 650, 360, 30);
        strokeRect(ctx, 460, 650, 360, 30, 1.5, rgba(212, 184, 82, 220));
        drawPixelText(ctx, `READYING FLIGHT DECK: ${Math.floor(bgLoadFrac * 100)}%`, 498, 661, { r: 244, g: 224, b: 148 }, 1);
      } else if (input.justPressed('Enter') || input.justPressed('Tab') || input.justPressed('Escape') || globalT >= cutscene.totalDuration) {
        enterExplore();
      } else {
        cutscene.draw(ctx, globalT);
      }
    } else {
      audio.updateBgm(0.14);
      if (input.justPressed('F1')) showDebug = !showDebug;
      if (input.justPressed('KeyZ') && ![ModalMode.DOOR_LOCK_MECHANISM, ModalMode.BLACKBOX_LPP,
      ModalMode.PORTAL_BLOCK, ModalMode.BLUEPRINT_PORTAL].includes(modalMode)) {
        zoomedIn = !zoomedIn;
      }
      if (input.justPressed('F2')) {
        state = 'INTRO'; globalT = 0; modalMode = ModalMode.NONE;
        cutscene.resetTriggers(); audio.restartIntroAudio();
        input.endFrame();
        requestAnimationFrame(frame);
        return;
      }

      const errSolved = countSolvedErrors(repairedIds);

      if (modalMode === ModalMode.NONE || modalMode === ModalMode.PORTAL_BLOCK) {
        const sp = bottomRightScrubRect();
        const tr = bottomRightTrackRect();
        const mp = input.mouse;
        if (input.mouseClicked && !touchControls.isOverPad(mp.x, mp.y) && mp.x >= sp.x && mp.x <= sp.x + sp.w && mp.y >= sp.y && mp.y <= sp.y + sp.h) {
          scrubDragging = true;
        }
        if (scrubDragging && input.mouseDown) {
          const frac = Math.max(0, Math.min(1, (mp.x - tr.x) / tr.w));
          applyTimeScrub(frac * 300, map, captain, soldiers, portal, repairedIds, panelsRevealed, gState);
        } else if (!input.mouseDown) {
          scrubDragging = false;
        }
      } else {
        scrubDragging = false;
      }

      if (captain.cockpitDoorUnlocked && !panelsRevealed) {
        gState.preBlackboxTimer = Math.min(300, gState.preBlackboxTimer + dt);
      }

      if (modalMode !== ModalMode.MISSION_RESULT) {
        gState.missionRemainingSec = Math.max(0, gState.missionRemainingSec - dt);
        if (errSolved >= 10) {
          modalMode = ModalMode.MISSION_RESULT; audio.playTone('radio', 1.35);
        } else if (gState.missionRemainingSec <= 0) {
          modalMode = ModalMode.MISSION_RESULT; audio.playTone('explosion', 0.8);
        }

        // === SIMULTANEOUS F01..F10 PHYSICS + STORED PER-LEVEL 5-MINUTE TIMERS ===
        if (panelsRevealed) {
          const eqG = map.findGroup('Equipment_Inspect');
          if (eqG) {
            portal.stepBackground(
              dt,
              eqG.objects,
              repairedIds,
              (eqId) => { repairedIds.add(eqId); audio.playTone('radio', 1.25); },
              () => { audio.playTone('explosion', 0.6); }
            );
          }

          let focusedIdx = -1;
          if (modalMode === ModalMode.PORTAL_BLOCK) focusedIdx = portal.ctx.problemNumber - 1;
          else if (modalMode === ModalMode.NONE && captain.nearbyStation && captain.nearbyStation.name !== 'EQ_BLACKBOX') {
            focusedIdx = parseInt(captain.nearbyStation.prop('problem_num', '0'), 10) - 1;
          }

          for (let idx = 0; idx < 10; idx++) {
            const pnum = idx + 1;
            const runningOrFocused = idx === focusedIdx || portal.phaseOf(pnum) === 'ACTIVE';
            const eo = eqG && eqG.objects.find((o) => parseInt(o.prop('problem_num', '0'), 10) === pnum);
            if (!runningOrFocused || !eo || repairedIds.has(eo.name)) continue;
            gState.equipSpentSec[idx] += dt;
            if (gState.equipSpentSec[idx] >= FIVE_MIN_SECS && !gState.equipBpDispatched[idx]) {
              if (soldiers.requestBlueprintDelivery(pnum, eo.name, eo.prop('label', eo.name))) {
                gState.equipBpDispatched[idx] = true;
                audio.playTone('radio', 1.1);
              }
            }
          }
        }
      }

      const bpDeliv = panelsRevealed ? soldiers.nearbyDeliveredBlueprint(captain) : { found: false, eqNum: 0 };
      if (bpDeliv.found && bpDeliv.eqNum >= 1 && bpDeliv.eqNum <= 10) {
        equipBpUnlocked[bpDeliv.eqNum - 1] = true;
      }

      if (modalMode === ModalMode.NONE) {
        const capIn = {
          left: input.isDown('KeyA') || input.isDown('ArrowLeft'),
          right: input.isDown('KeyD') || input.isDown('ArrowRight'),
          up: input.isDown('KeyW') || input.isDown('ArrowUp'),
          down: input.isDown('KeyS') || input.isDown('ArrowDown'),
          jump: input.justPressed('Space'),
          turnLeft: input.justPressed('KeyQ'),
          turnRight: input.justPressed('KeyE'),
        };
        captain.update(dt, capIn, map);
        soldiers.update(dt, captain, map, panelsRevealed, errSolved);
        if (soldiers.bashHitImpulse) { shakeTimer = 0.22; audio.playTone('explosion', 0.85); }
        if (soldiers.doorBreachJustCompleted) { shakeTimer = 0.35; audio.playTone('radio', 1.25); }

        if (bpDeliv.found && input.justPressed('Tab')) {
          openBlueprintByNum(bpDeliv.eqNum, false);
        } else if (panelsRevealed && input.justPressed('Tab')) {
          if (captain.nearbyStation && captain.nearbyStation.name !== 'EQ_BLACKBOX') {
            const pnum = parseInt(captain.nearbyStation.prop('problem_num', '0'), 10);
            if (pnum >= 1 && pnum <= 10 && equipBpUnlocked[pnum - 1]) openBlueprintByNum(pnum, false);
            else if (captain.holdingBlueprint && captain.heldBlueprintNum >= 1) openBlueprintByNum(captain.heldBlueprintNum, false);
          } else if (captain.holdingBlueprint && captain.heldBlueprintNum >= 1) {
            openBlueprintByNum(captain.heldBlueprintNum, false);
          }
        }

        if (modalMode === ModalMode.NONE && input.justPressed('Enter')) {
          if (captain.nearLockedDoor && !captain.cockpitDoorUnlocked) {
            doorLock.reset(); beginZoomModal(ModalMode.DOOR_LOCK_MECHANISM, 2040, 748); audio.playTone('radio', 1.05);
          } else if (captain.nearbyStation) {
            if (captain.nearbyStation.name === 'EQ_BLACKBOX') {
              if (panelsRevealed) modalMode = ModalMode.BLACKBOX_LOG;
              else { bbLpp.reset(); beginZoomModal(ModalMode.BLACKBOX_LPP, 1896, 746); }
              audio.playTone('radio', 1.0);
            } else if (panelsRevealed) {
              const eq = captain.nearbyStation;
              const pnum = parseInt(eq.prop('problem_num', '0'), 10);
              if (portal.open(eq.name, pnum, eq.prop('label', eq.name), eq.prop('domain', 'SYSTEM'), eq.prop('fault_code', 'ERR'))) {
                const gx = parseFloat(eq.prop('gfx_x', String(eq.rect.x)));
                const gy = parseFloat(eq.prop('gfx_y', String(eq.rect.y)));
                const gw = parseFloat(eq.prop('gfx_w', String(eq.rect.w)));
                const gh = parseFloat(eq.prop('gfx_h', String(eq.rect.h)));
                beginZoomModal(ModalMode.PORTAL_BLOCK, gx + gw * 0.5, gy + gh * 0.5);
                audio.playTone('radio', 1.1);
              }
            } else {
              audio.playTone('step', 0.7);
            }
          }
        }
      } else if (modalMode === ModalMode.PORTAL_BLOCK) {
        soldiers.update(dt, captain, map, panelsRevealed, errSolved);
        const curEqNum = portal.ctx.problemNumber;
        const bpReady = (bpDeliv.found && bpDeliv.eqNum >= 1) || (curEqNum >= 1 && curEqNum <= 10 && equipBpUnlocked[curEqNum - 1]);
        if (bpReady && input.justPressed('Tab')) {
          openBlueprintByNum(bpDeliv.found && bpDeliv.eqNum >= 1 ? bpDeliv.eqNum : curEqNum, true);
        }
      } else if ([ModalMode.DOOR_LOCK_MECHANISM, ModalMode.BLACKBOX_LPP, ModalMode.BLUEPRINT_PORTAL].includes(modalMode)) {
        soldiers.update(dt, captain, map, panelsRevealed, errSolved);
      } else if (modalMode !== ModalMode.MISSION_RESULT) {
        soldiers.update(dt, captain, map, panelsRevealed, errSolved);
        if (input.justPressed('Enter') || input.justPressed('Escape')) {
          modalMode = ModalMode.NONE;
          audio.playTone('step', 1.1);
        }
      }

      const isZoomedModal = [ModalMode.DOOR_LOCK_MECHANISM, ModalMode.BLACKBOX_LPP,
      ModalMode.PORTAL_BLOCK, ModalMode.BLUEPRINT_PORTAL].includes(modalMode);
      if (isZoomedModal) {
        modalFocusTimer += dt;
        modalOverlayAlpha = Math.max(0, Math.min(1, (modalFocusTimer - 0.45) / 0.42));
      } else {
        modalFocusTimer = 0;
        modalOverlayAlpha = 0;
      }

      const targetZoom = modalMode === ModalMode.DOOR_LOCK_MECHANISM ? 5.2
        : (modalMode === ModalMode.BLACKBOX_LPP ? 5.0
          : (modalMode === ModalMode.BLUEPRINT_PORTAL ? 2.15
            : (modalMode === ModalMode.PORTAL_BLOCK ? 4.5
              : (zoomedIn ? 1.35 : 1.0))));
      cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * (isZoomedModal ? 2.75 : 3.8));

      const mapW = map.width * map.tileWidth;
      const mapH = map.height * map.tileHeight;
      const halfW = 640 / cam.zoom, halfH = 360 / cam.zoom;
      const aimX = isZoomedModal ? zoomTargetX : captain.x;
      const aimY = isZoomedModal ? zoomTargetY : (captain.y - 54);
      const desiredX = Math.max(halfW, Math.min(Math.max(halfW, mapW - halfW), aimX));
      const desiredY = Math.max(halfH, Math.min(Math.max(halfH, mapH - halfH), aimY));
      cam.target.x += (desiredX - cam.target.x) * Math.min(1, dt * (isZoomedModal ? 4.6 : 5.8));
      cam.target.y += (desiredY - cam.target.y) * Math.min(1, dt * (isZoomedModal ? 4.6 : 5.8));
      if (shakeTimer > 0) {
        shakeTimer = Math.max(0, shakeTimer - dt);
        cam.target.x += Math.sin(uiTime * 68) * 6;
        cam.target.y += Math.cos(uiTime * 54) * 4;
      }

      const targetPanelA = panelsRevealed ? 0.0 : 1.0;
      panelAlpha += (targetPanelA - panelAlpha) * Math.min(1, dt * 4.5);

      const liveScrubCtx = resolveTimeScrubTarget(map, captain, soldiers, portal, repairedIds, panelsRevealed, gState.preBlackboxTimer, gState.equipSpentSec);
      drawExploreScene(liveScrubCtx);

      if (isZoomedModal && modalFocusTimer < 0.45) {
        ctx.fillStyle = rgba(10, 14, 18, 220); ctx.fillRect(430, 650, 420, 34);
        strokeRect(ctx, 430, 650, 420, 34, 1.5, rgba(244, 198, 78, 235));
        drawPixelText(ctx, 'FOCUSING OPTICS...   [ESC] CANCEL', 454, 661, { r: 255, g: 236, b: 160 }, 1);
        if (input.justPressed('Escape')) {
          if (modalMode === ModalMode.PORTAL_BLOCK) portal.close();
          if (modalMode === ModalMode.BLUEPRINT_PORTAL) bpPortal.close();
          modalMode = ModalMode.NONE;
        }
      } else if (modalMode === ModalMode.DOOR_LOCK_MECHANISM) {
        const dlst = doorLock.updateAndDraw(ctx, dt, input, modalOverlayAlpha);
        if (dlst === DoorLockStatus.UNLOCKED) {
          captain.cockpitDoorUnlocked = true; modalMode = ModalMode.NONE; audio.playTone('radio', 1.35);
        } else if (dlst === DoorLockStatus.CANCELLED) {
          modalMode = ModalMode.NONE;
        }
      } else if (modalMode === ModalMode.BLACKBOX_LPP) {
        const bbst = bbLpp.updateAndDraw(ctx, dt, input, modalOverlayAlpha);
        if (bbst === BlackBoxLppStatus.SOLVED) {
          panelsRevealed = true; repairedIds.add('EQ_BLACKBOX');
          modalMode = ModalMode.BLACKBOX_LOG; audio.playTone('radio', 1.35);
        } else if (bbst === BlackBoxLppStatus.CANCELLED) {
          modalMode = ModalMode.NONE;
        }
      } else if (modalMode === ModalMode.PORTAL_BLOCK) {
        const pst = portal.updateAndDraw(ctx, dt, input, modalOverlayAlpha);
        const curEqNum = portal.ctx.problemNumber;
        const bpReady = (bpDeliv.found && bpDeliv.eqNum >= 1) || (curEqNum >= 1 && curEqNum <= 10 && equipBpUnlocked[curEqNum - 1]);
        if (bpReady) {
          const banner = (bpDeliv.found && bpDeliv.eqNum >= 1)
            ? 'CREW: CAPTAIN, HAVE A LOOK!   [TAB] OPEN C-87 BLUEPRINT'
            : 'BLUEPRINT UNLOCKED   //   PRESS [TAB] TO VIEW SCHEMATIC';
          ctx.fillStyle = rgba(10, 34, 68, 240); ctx.fillRect(220, 74, 840, 34);
          strokeRect(ctx, 220, 74, 840, 34, 1.5, rgba(124, 214, 255, 255));
          drawPixelText(ctx, banner, 248, 84, { r: 216, g: 246, b: 255 }, 2);
        }
        if (pst === PortalStatus.SOLVED) {
          repairedIds.add(portal.ctx.eqId); portal.close(); modalMode = ModalMode.NONE; audio.playTone('radio', 1.2);
        } else if (pst === PortalStatus.CANCELLED) {
          portal.close(); modalMode = ModalMode.NONE; audio.playTone('step', 0.9);
        }
      } else if (modalMode === ModalMode.BLUEPRINT_PORTAL) {
        const bpst = bpPortal.updateAndDraw(ctx, dt, input);
        if (bpst === BlueprintStatus.CLOSED) {
          bpPortal.close();
          if (returnToProblemPortal && portal.isOpen) {
            returnToProblemPortal = false;
            modalMode = ModalMode.PORTAL_BLOCK;
          } else {
            modalMode = ModalMode.NONE;
          }
          audio.playTone('step', 0.95);
        }
      }

      // Draw theme-blended D-pad & PS4 diamond controls with dull-yellow contextual highlights
      if (modalMode !== ModalMode.MISSION_RESULT) {
        const lad = captain.activeLadder;
        const ladUpperY = lad ? parseInt(lad.prop('upper_y_tile', '24'), 10) * 32 + 32 : 0;
        const ladLowerY = lad ? parseInt(lad.prop('lower_y_tile', '28'), 10) * 32 + 32 : 0;
        const curEqNum = (modalMode === ModalMode.PORTAL_BLOCK)
          ? portal.ctx.problemNumber
          : (captain.nearbyStation && captain.nearbyStation.name !== 'EQ_BLACKBOX'
            ? parseInt(captain.nearbyStation.prop('problem_num', '0'), 10) : 0);
        const nearbyStationVisible = !!(captain.nearbyStation && (panelsRevealed || (captain.nearbyStation.name === 'EQ_BLACKBOX' && captain.cockpitDoorUnlocked)));
        const touchHints = {
          enter: (modalMode === ModalMode.NONE && ((captain.nearLockedDoor && !captain.cockpitDoorUnlocked) || nearbyStationVisible))
            || modalMode === ModalMode.BLACKBOX_LOG,
          up: modalMode === ModalMode.NONE && !!lad && captain.y > ladUpperY + 2,
          down: modalMode === ModalMode.NONE && !!lad && captain.y < ladLowerY - 2,
          tab: (bpDeliv.found && bpDeliv.eqNum >= 1)
            || (curEqNum >= 1 && curEqNum <= 10 && equipBpUnlocked[curEqNum - 1])
            || (modalMode === ModalMode.NONE && captain.holdingBlueprint && captain.heldBlueprintNum >= 1),
        };
        touchControls.draw(ctx, touchHints);
      }
    }

    input.endFrame();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot().catch((err) => {
  const msg = err && err.message ? err.message : String(err || 'Unknown boot error');
  if (typeof window.__showBootError === 'function') {
    window.__showBootError(msg);
  }
});
