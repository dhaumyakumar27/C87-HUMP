// C-87 Liberator Express: Complete Responsive HTML5 Web Entry Point
// 1-to-1 port of game/main.cpp: Intro -> Explore -> Door Lock -> BlackBox LPP -> 10 Portals + 10 Blueprints + 6 Crew Problems + 5-Min Scrub Bar

import { drawPixelText, strokeRect, drawLine, rgba } from './font.js';
import { RetroSoundBank } from './audio.js';
import { IntroCutsceneController } from './intro.js';
import { TmxMap } from './map.js';
import { CaptainController } from './captain.js';
import { SoldierCrowd, DoorBreakStage, DOOR_SAFE_CAPTAIN_X } from './soldiers.js';
import { CockpitDoorLockUI, DoorLockStatus } from './door_lock.js';
import { BlackBoxLppUI, BlackBoxLppStatus } from './blackbox_lpp.js';
import { CrewProblemsUI, HeaterThermalState, SolveOutcome } from './crew_problems.js';
import { ProblemPortalDispatcher, BlueprintPortalDispatcher, PortalStatus, BlueprintStatus } from './portals.js';

const ModalMode = {
  NONE: 'NONE',
  DOOR_LOCK_MECHANISM: 'DOOR_LOCK_MECHANISM',
  BLACKBOX_LPP: 'BLACKBOX_LPP',
  BLACKBOX_LOG: 'BLACKBOX_LOG',
  INTERACT_PUZZLE: 'INTERACT_PUZZLE',
  PORTAL_BLOCK: 'PORTAL_BLOCK',
  BLUEPRINT_PORTAL: 'BLUEPRINT_PORTAL',
  MISSION_RESULT: 'MISSION_RESULT',
  THERMAL_FREEZE_PAUSE: 'THERMAL_FREEZE_PAUSE',
};

const BLACKBOX_ERRORS = [
  { code: 'ERR-01', system: 'HOIST CABLE WINCH',      detail: 'JAMMED 3:1 SPUR GEAR PAWL & TENSION DRUM' },
  { code: 'ERR-02', system: 'HYDRAULIC 1050 PSI TWR', detail: 'ACCUMULATOR SPHERES LOW - REOPEN BYPASS' },
  { code: 'ERR-03', system: '800A DC / 400HZ BUS',    detail: 'SWITCHGEAR TRIPPED - CARBON PILE UNBALANCED' },
  { code: 'ERR-04', system: 'MARENG FUEL MANIFOLD',   detail: 'CELL 4 VAPOR LOCK - 4-VALVE CROSSFEED STUCK' },
  { code: 'ERR-05', system: 'R-1830 & B-22 TURBO',    detail: 'EXHAUST WASTEGATE & SCINTILLA MAGS OFF SYNC' },
  { code: 'ERR-06', system: 'SCR-717 WALL RADAR',     detail: 'GREEN PPI DOME UNSYNCED - MAGNETRON T/R OFF' },
  { code: 'ERR-07', system: 'AN/APN-4 & C-1 GYRO',    detail: 'HYPERBOLIC TRACE DRIFT - YAW SERVO OPEN' },
  { code: 'ERR-08', system: 'TYPE G-1 O2 RACK',       detail: 'A-12 REGULATOR FROST LEAK - PRESSURE AT 180' },
  { code: 'ERR-09', system: 'SOUTH WIND HEATER',      detail: 'RAW AVGAS POOLING - 15 INHG SMOKE PURGE REQ' },
  { code: 'ERR-10', system: 'PITOT & SCS-51 ILS',     detail: 'NOSE PROBE ICED - 90/150HZ CROSSHAIR OFF' },
];

const FIVE_MIN_SECS = 300.0;

function bottomRightScrubRect() { return { x: 876, y: 664, w: 390, h: 44 }; }
function bottomRightTrackRect() { return { x: 890, y: 687, w: 360, h: 14 }; }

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

// --- Input Manager (Keyboard + Responsive Pointer Coords mapped to 1280x720) ---
class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { x: 640, y: 360 };
    this.mouseDown = false;
    this.mouseClicked = false;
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
  }

  isDown(code) { return this.down.has(code); }
  justPressed(code) { return this.pressed.has(code); }
  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
  }
}

// --- Asset Loader ---
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

async function loadAllAssets(onProgress) {
  const imageManifest = {
    introImg: 'assets/intro/intro.png',
    tileset: 'assets/c87_tileset.png',
    glacierBg: 'assets/himalayan_glacier_bg.png',
    captainSheet: 'assets/captain_spritesheet.png',
    soldierSheet: 'assets/soldier_spritesheet.png',
    doorLockPanel: 'assets/door_lock_panel.png',
    doorLockWheel: 'assets/door_lock_wheel.png',
    doorLockWall: 'assets/door_lock_wall.png',
    blackboxLppPanel: 'assets/blackbox_lpp_panel.png',
    blackboxWall: 'assets/blackbox_wall.png',
    p1JumperPanel: 'assets/p1_jumper_panel.png',
    p1JumperWall: 'assets/p1_jumper_wall.png',
    p2CargoCgPanel: 'assets/p2_cargo_cg_panel.png',
    p2CargoCgWall: 'assets/p2_cargo_cg_wall.png',
    p3HullCrackBg: 'assets/p3_hull_crack_bg.png',
    p3CrackWall: 'assets/p3_crack_wall.png',
    p4FlareTorchBg: 'assets/p4_flare_torch_bg.png',
    p4TorchWall: 'assets/p4_torch_wall.png',
    p5FuelCgPanel: 'assets/p5_fuel_cg_panel.png',
    p5FuelCgWall: 'assets/p5_fuel_cg_wall.png',
    p6HeaterPanel: 'assets/p6_heater_panel.png',
    p6HeaterWall: 'assets/p6_heater_wall.png',
  };

  const keys = Object.keys(imageManifest);
  const total = keys.length + 1;
  let loaded = 0;
  const result = {};

  const mapResp = await fetch('assets/c87_interior.tmj');
  if (!mapResp.ok) throw new Error(`HTTP ${mapResp.status} loading c87_interior.tmj`);
  result.tmj = await mapResp.json();
  loaded++;
  onProgress(loaded / total, 'LOADED FLIGHT DECK MAP...');

  await Promise.all(
    keys.map(async (k) => {
      result[k] = await loadImage(imageManifest[k]);
      loaded++;
      onProgress(loaded / total, `LOADED ${k.toUpperCase()}...`);
    })
  );
  return result;
}

// --- 5-Minute Time Scrub Helpers ---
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
    tag: `EQ${String(activeIdx + 1).padStart(2, '0')} 5M`,
    elapsedSec: Math.max(0, Math.min(300, equipSpentSec[activeIdx])),
  };
}

function applyTimeScrub(newLevelSec, map, cap, soldiers, thermal, portal, repairedIds, panelsRevealed, stateObj) {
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
    let rem = deltaSec;
    while (rem > 0.01) {
      const st = Math.min(2, rem);
      thermal.stepWorldThermal(st, panelsRevealed);
      rem -= st;
    }
    for (const s of soldiers.soldiers) {
      s.helpAskCooldown = Math.max(0, s.helpAskCooldown - deltaSec);
      if (s.task === 'WORK_REPAIR' && s.assignedFailIdx >= 0 && s.assignedFailIdx < soldiers.failures.length) {
        const f = soldiers.failures[s.assignedFailIdx];
        if (f.helpOwner < 0 && f.progress < 100) {
          f.progress = Math.min(100, f.progress + deltaSec * (0.28 * s.personalSpeedMult));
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

// --- Boot Application ---
async function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const veil = document.getElementById('loading-veil');
  const loadBar = document.getElementById('load-bar');
  const loadStatus = document.getElementById('load-status');

  if (window.location.protocol === 'file:') {
    loadStatus.textContent = 'RUN HTTP SERVER: python3 -m http.server -d web 8080 (file:// blocks modules)';
    return;
  }

  let assets;
  try {
    assets = await loadAllAssets((frac, msg) => {
      loadBar.style.width = `${Math.floor(frac * 100)}%`;
      loadStatus.textContent = msg;
    });
  } catch (err) {
    loadStatus.textContent = `ASSET LOAD ERROR: ${err.message}`;
    return;
  }
  veil.classList.add('hidden');
  canvas.focus();

  const audio = new RetroSoundBank();
  audio.initMedia('assets/war.mp3', 'assets/intro/intro_audio.ogg');

  const input = new InputManager(canvas);
  input._onUnlock = () => audio.unlock();

  const map = new TmxMap();
  map.initFromJson(assets.tmj, assets.tileset);

  const cutscene = new IntroCutsceneController(assets);
  const captain = new CaptainController();
  captain.sheet = assets.captainSheet;
  const soldiers = new SoldierCrowd(assets.soldierSheet);
  const doorLock = new CockpitDoorLockUI(assets);
  const bbLpp = new BlackBoxLppUI(assets);
  const crewProblems = new CrewProblemsUI(assets);
  const thermal = new HeaterThermalState();
  const portal = new ProblemPortalDispatcher();
  const bpPortal = new BlueprintPortalDispatcher();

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
  let thermalPauseExitTimer = 0;
  let zoomTargetX = 0;
  let zoomTargetY = 0;
  let modalFocusTimer = 0;
  let modalOverlayAlpha = 0;
  let scrubDragging = false;

  const enterExplore = () => {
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
    thermal.reset();
    doorLock.reset();
    bbLpp.reset();
    crewProblems.close();
    portal.close();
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
    map.drawLayerRange(ctx, 0, 5, viewRect);
    soldiers.drawFailureFX(ctx, assets.tileset, uiTime, panelsRevealed, thermal);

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
        } else if (done) {
          strokeRect(ctx, gfxRect.x, gfxRect.y, gfxRect.w, gfxRect.h, 2, rgba(84, 224, 134, 175));
        } else {
          const blueBorder = isNear ? rgba(122, 226, 255, 240) : rgba(54, 182, 238, 185);
          strokeRect(ctx, gfxRect.x, gfxRect.y, gfxRect.w, gfxRect.h, isNear ? 2.5 : 2, blueBorder);
        }
      }
    }

    bbLpp.drawWorldWallUnit(ctx, panelsRevealed, uiTime);
    doorLock.drawWorldWallUnit(ctx, captain.cockpitDoorUnlocked, uiTime);
    // Crew 6 small problems removed; only 10 core equipment errors are active.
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

    const hudX = 16, hudY = 674;
    const tW = timeStr.length * 10 + 20;
    const aW = areaStr.length * 10 + 22;
    const rW = repNum.length * 10 + 34;
    const eW = errStr.length * 10 + 18;
    const totalW = tW + aW + rW + eW + 18;

    ctx.fillStyle = rgba(10, 14, 20, 218); ctx.fillRect(hudX, hudY, totalW, 34);
    strokeRect(ctx, hudX, hudY, totalW, 34, 1, rgba(118, 136, 108, 255));

    let cx = hudX + 10;
    const timeCol = gState.missionRemainingSec <= 120 ? { r: 255, g: 92, b: 78 }
      : (gState.missionRemainingSec <= 600 ? { r: 255, g: 198, b: 72 } : { r: 244, g: 232, b: 168 });
    drawPixelText(ctx, timeStr, cx, hudY + 12, timeCol, 2);
    cx += tW;
    drawLine(ctx, cx - 8, hudY + 6, cx - 8, hudY + 28, 1, rgba(72, 86, 70, 255));

    drawPixelText(ctx, areaStr, cx, hudY + 12, { r: 156, g: 216, b: 245 }, 2);
    cx += aW;
    drawLine(ctx, cx - 8, hudY + 6, cx - 8, hudY + 28, 1, rgba(72, 86, 70, 255));

    const repCol = repairPct >= 100 ? { r: 104, g: 238, b: 146 } : { r: 255, g: 196, b: 86 };
    drawPixelText(ctx, repNum, cx, hudY + 12, repCol, 2);
    const pxOff = cx + repNum.length * 10 + 2;
    const pyOff = hudY + 12;
    ctx.fillStyle = rgba(repCol.r, repCol.g, repCol.b, 255);
    ctx.fillRect(pxOff, pyOff, 3, 3);
    drawLine(ctx, pxOff + 8, pyOff, pxOff + 1, pyOff + 10, 2, rgba(repCol.r, repCol.g, repCol.b, 255));
    ctx.fillRect(pxOff + 6, pyOff + 7, 3, 3);
    cx += rW;
    drawLine(ctx, cx - 8, hudY + 6, cx - 8, hudY + 28, 1, rgba(72, 86, 70, 255));

    drawPixelText(ctx, errStr, cx, hudY + 12, errSolved >= 10 ? { r: 104, g: 238, b: 146 } : { r: 234, g: 242, b: 228 }, 2);

    if (thermal.engaged || thermal.fuelDepletedFreeze) {
      let thStr = '';
      if (thermal.fuelDepletedFreeze) thStr = `FREEZING! ${Math.round(thermal.cabinTempC)}C`;
      else {
        const rm = Math.floor(thermal.fuelSecRemaining / 60), rs = Math.floor(thermal.fuelSecRemaining) % 60;
        thStr = `HEAT ${Math.round(thermal.cabinTempC)}C ${String(rm).padStart(2, '0')}:${String(rs).padStart(2, '0')}`;
      }
      const hx = hudX + totalW + 10;
      const hw = thStr.length * 5 + 22;
      const thCol = thermal.fuelDepletedFreeze ? { r: 118, g: 212, b: 255 }
        : (thermal.safeEndurance ? { r: 104, g: 238, b: 146 } : { r: 255, g: 168, b: 72 });
      ctx.fillStyle = rgba(10, 14, 20, 222); ctx.fillRect(hx, hudY, hw, 34);
      strokeRect(ctx, hx, hudY, hw, 34, 1, rgba(thCol.r, thCol.g, thCol.b, 255));
      drawPixelText(ctx, thStr, hx + 10, hudY + 12, thCol, 1);
    }

    if (thermal.frostAlpha() > 0.01) {
      const fa = Math.floor(thermal.frostAlpha() * 145);
      ctx.fillStyle = rgba(140, 214, 255, fa);
      ctx.fillRect(0, 0, 1280, 46); ctx.fillRect(0, 674, 1280, 46);
      ctx.fillRect(0, 0, 46, 720); ctx.fillRect(1234, 0, 46, 720);
      if ((uiTime % 0.8) < 0.55) {
        drawPixelText(ctx, 'CRITICAL THERMAL ALERT: HEATER EXHAUSTED - LOWER HEAT OR FINISH NOW!',
          250, 24, { r: 168, g: 232, b: 255 }, 2);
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

      const hdr = `${liveScrubCtx.tag}  ${formatMMSS(liveScrubCtx.elapsedSec)} / 05:00  [DRAG LINE]`;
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

    // --- CONTEXTUAL INTERACTIVE PROMPTS ---
    if (modalMode === ModalMode.NONE) {
      let prompt = '';
      const seekingIdx = soldiers.seekingSoldierIndex();
      const nearbyAssistIdx = panelsRevealed ? soldiers.nearbyAssistedFailureForCaptain(captain) : -1;
      const bp = panelsRevealed ? soldiers.nearbyDeliveredBlueprint(captain) : { found: false };

      if (soldiers.doorBreakStage === DoorBreakStage.TELL_STEP_BACK && !captain.cockpitDoorUnlocked) {
        prompt = captain.x < DOOR_SAFE_CAPTAIN_X
          ? 'CREW OUTSIDE DOOR: MOVE BEHIND PILOT SEAT TO BREAK DOOR!'
          : 'HOLD CLEAR - ALL 3 CREWMEN BREAKING DOOR NOW!';
      } else if (bp.found) {
        prompt = 'CREW: CAPTAIN, HAVE A LOOK!  [TAB] OPEN BLUEPRINT';
      } else if (seekingIdx >= 0 && soldiers.anySeekingCloseToCaptain(captain)) {
        prompt = '[TAB] ACCEPT    |    [BACKSPACE] REJECT';
      } else if (nearbyAssistIdx >= 0) {
        prompt = `PRESS [ENTER] TO SOLVE WITH CREW: ${soldiers.failures[nearbyAssistIdx].label}`;
      } else if (panelsRevealed && thermal.engaged && !thermal.safeEndurance && !thermal.fuelDepletedFreeze &&
                 Math.abs(captain.x - 2144) <= 56 && Math.abs(captain.y - 928) <= 32) {
        prompt = 'HEATER OVERDRIVE ACTIVE! PRESS [ENTER] TO LOWER TEMP FOR >=30M';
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
        const px = Math.max(16, Math.floor((1280 - pw) * 0.5));
        ctx.fillStyle = rgba(14, 20, 26, 232); ctx.fillRect(px, 616, pw, 38);
        strokeRect(ctx, px, 616, pw, 38, 1.5, bp.found ? rgba(110, 212, 255, 255) : rgba(244, 198, 78, 255));
        drawPixelText(ctx, prompt, px + 14, 628, bp.found ? { r: 210, g: 245, b: 255 } : { r: 255, g: 236, b: 150 }, 2);
      }
    } else if (modalMode === ModalMode.THERMAL_FREEZE_PAUSE) {
      ctx.fillStyle = rgba(12, 24, 38, 215); ctx.fillRect(0, 0, 1280, 720);
      const mx = 190, my = 195, mw = 900, mh = 300;
      ctx.fillStyle = rgba(12, 20, 30, 248); ctx.fillRect(mx, my, mw, mh);
      strokeRect(ctx, mx, my, mw, mh, 3, rgba(124, 218, 255, 255));
      drawPixelText(ctx, 'CABIN FROZEN // GAME PAUSED - THERMAL SHUTDOWN', mx + 34, my + 34, { r: 148, g: 226, b: 255 }, 2);
      drawPixelText(ctx, 'HEATER POWER EXHAUSTED BEFORE REPAIRS FINISHED!', mx + 34, my + 90, { r: 255, g: 168, b: 92 }, 2);
      drawPixelText(ctx, 'TIP: SET A CHILLER DISCOMFORT TEMP (10-16 C) FOR >=30 MIN BATTERY!', mx + 34, my + 136, { r: 216, g: 236, b: 248 }, 1);
      drawPixelText(ctx, `RETURNING TO START IN ${Math.max(0, Math.ceil(thermalPauseExitTimer))}S   [ENTER] RESTART NOW`, mx + 34, my + 228, { r: 255, g: 236, b: 150 }, 2);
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
      ctx.fillStyle = rgba(6, 10, 14, 175); ctx.fillRect(0, 0, 1280, 720);
      const mx = 110, my = 80, mw = 1060, mh = 560;
      ctx.fillStyle = rgba(12, 17, 22, 248); ctx.fillRect(mx, my, mw, mh);
      strokeRect(ctx, mx, my, mw, mh, 3, rgba(110, 236, 148, 255));
      drawPixelText(ctx, 'C-87 FLIGHT RECORDER // FULL SYSTEM ERROR LOG - PANELS UNLOCKED', mx + 24, my + 20, { r: 244, g: 198, b: 78 }, 2);
      drawPixelText(ctx, 'POWER MATRIX AUTHORIZED // HULL PANELS REMOVED - 10 ERRORS ACTIVE', mx + 24, my + 48, { r: 110, g: 236, b: 148 }, 2);
      BLACKBOX_ERRORS.forEach((e, i) => {
        const ry = my + 90 + i * 40;
        ctx.fillStyle = rgba(20, 28, 36, 210); ctx.fillRect(mx + 20, ry - 4, mw - 40, 32);
        drawPixelText(ctx, e.code, mx + 30, ry + 4, { r: 255, g: 120, b: 92 }, 2);
        drawPixelText(ctx, e.system, mx + 124, ry + 4, { r: 156, g: 216, b: 245 }, 2);
        drawPixelText(ctx, e.detail, mx + 440, ry + 4, { r: 234, g: 242, b: 228 }, 1);
      });
      drawPixelText(ctx, 'PRESS [ENTER] OR [ESC] TO CLOSE LOG & ZOOM-REPAIR EQUIPMENT', mx + 24, my + mh - 36, { r: 255, g: 236, b: 150 }, 2);
    }
  }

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
      cutscene.stepPhysics(globalT, audio, true);
      globalT += dt;
      if (input.justPressed('Enter') || input.justPressed('Tab') || input.justPressed('Escape') || globalT >= cutscene.totalDuration) {
        enterExplore();
      } else {
        cutscene.render(ctx, globalT, tick);
      }
    } else {
      audio.updateBgm(0.14);
      if (input.justPressed('F1')) showDebug = !showDebug;
      if (input.justPressed('KeyZ') && ![ModalMode.INTERACT_PUZZLE, ModalMode.DOOR_LOCK_MECHANISM, ModalMode.BLACKBOX_LPP,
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
        if (input.mouseClicked && mp.x >= sp.x && mp.x <= sp.x + sp.w && mp.y >= sp.y && mp.y <= sp.y + sp.h) {
          scrubDragging = true;
        }
        if (scrubDragging && input.mouseDown) {
          const frac = Math.max(0, Math.min(1, (mp.x - tr.x) / tr.w));
          applyTimeScrub(frac * 300, map, captain, soldiers, thermal, portal, repairedIds, panelsRevealed, gState);
        } else if (!input.mouseDown) {
          scrubDragging = false;
        }
      } else {
        scrubDragging = false;
      }

      if (captain.cockpitDoorUnlocked && !panelsRevealed) {
        gState.preBlackboxTimer = Math.min(300, gState.preBlackboxTimer + dt);
      }

      if (modalMode === ModalMode.THERMAL_FREEZE_PAUSE) {
        thermalPauseExitTimer -= dt;
        if (thermalPauseExitTimer <= 0 || input.justPressed('Enter')) {
          state = 'INTRO'; globalT = 0; modalMode = ModalMode.NONE; thermal.reset();
          cutscene.resetTriggers(); audio.restartIntroAudio();
          input.endFrame();
          requestAnimationFrame(frame);
          return;
        }
      } else if (modalMode !== ModalMode.MISSION_RESULT) {
        gState.missionRemainingSec = Math.max(0, gState.missionRemainingSec - dt);
        thermal.stepWorldThermal(dt, panelsRevealed);
        if (thermal.freezePauseTriggered) {
          modalMode = ModalMode.THERMAL_FREEZE_PAUSE; thermalPauseExitTimer = 4.5;
          crewProblems.close(); portal.close(); bpPortal.close(); audio.playTone('explosion', 0.7);
        } else if (errSolved >= 10 && soldiers.repairPercentage() >= 99.9) {
          modalMode = ModalMode.MISSION_RESULT; audio.playTone('radio', 1.35);
        } else if (gState.missionRemainingSec <= 0) {
          modalMode = ModalMode.MISSION_RESULT; audio.playTone('explosion', 0.8);
        }

        if (panelsRevealed) {
          let activeIdx = -1;
          let activeEqId = '';
          if (modalMode === ModalMode.PORTAL_BLOCK) {
            activeIdx = portal.ctx.problemNumber - 1;
            activeEqId = portal.ctx.eqId;
          } else if (modalMode === ModalMode.NONE && captain.nearbyStation && captain.nearbyStation.name !== 'EQ_BLACKBOX') {
            activeIdx = parseInt(captain.nearbyStation.prop('problem_num', '0'), 10) - 1;
            activeEqId = captain.nearbyStation.name;
          }
          if (activeIdx >= 0 && activeIdx < 10 && !repairedIds.has(activeEqId)) {
            gState.equipSpentSec[activeIdx] += dt;
            if (gState.equipSpentSec[activeIdx] >= FIVE_MIN_SECS && !gState.equipBpDispatched[activeIdx]) {
              let bpLabel = activeEqId;
              const eqG = map.findGroup('Equipment_Inspect');
              if (eqG) {
                const eo = eqG.objects.find((o) => o.name === activeEqId);
                if (eo) bpLabel = eo.prop('label', activeEqId);
              }
              if (soldiers.requestBlueprintDelivery(activeIdx + 1, activeEqId, bpLabel)) {
                gState.equipBpDispatched[activeIdx] = true;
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
        } else if (soldiers.seekingSoldierIndex() >= 0 && soldiers.anySeekingCloseToCaptain(captain)) {
          if (input.justPressed('Tab')) { soldiers.acceptSeekingNpc(); audio.playTone('radio', 1.2); }
          else if (input.justPressed('Backspace')) { soldiers.rejectSeekingNpc(); audio.playTone('step', 0.85); }
        } else if (panelsRevealed && captain.nearbyStation && captain.nearbyStation.name !== 'EQ_BLACKBOX' && input.justPressed('Tab')) {
          const pnum = parseInt(captain.nearbyStation.prop('problem_num', '0'), 10);
          if (pnum >= 1 && pnum <= 10 && equipBpUnlocked[pnum - 1]) openBlueprintByNum(pnum, false);
        }

        if (modalMode === ModalMode.NONE && input.justPressed('Enter')) {
          const nearAssistIdx = panelsRevealed ? soldiers.nearbyAssistedFailureForCaptain(captain) : -1;
          if (captain.nearLockedDoor && !captain.cockpitDoorUnlocked) {
            doorLock.reset(); beginZoomModal(ModalMode.DOOR_LOCK_MECHANISM, 2040, 748); audio.playTone('radio', 1.05);
          } else if (nearAssistIdx >= 0) {
            const fn = soldiers.failures[nearAssistIdx];
            crewProblems.open(nearAssistIdx, fn.label, fn.puzzleType, soldiers.worldCargo, thermal);
            const zc = CrewProblemsUI.worldToolZoomCenter(fn.puzzleType, nearAssistIdx);
            beginZoomModal(ModalMode.INTERACT_PUZZLE, zc.x, zc.y); audio.playTone('radio', 1.05);
          } else if (panelsRevealed && thermal.engaged && !thermal.safeEndurance && !thermal.fuelDepletedFreeze &&
                     Math.abs(captain.x - 2144) <= 56 && Math.abs(captain.y - 928) <= 32) {
            crewProblems.open(5, 'Heater Power Management', 'HEATER_POWER', soldiers.worldCargo, thermal);
            const zc = CrewProblemsUI.worldToolZoomCenter('HEATER_POWER', 5);
            beginZoomModal(ModalMode.INTERACT_PUZZLE, zc.x, zc.y); audio.playTone('radio', 1.05);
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
      } else if ([ModalMode.DOOR_LOCK_MECHANISM, ModalMode.BLACKBOX_LPP, ModalMode.BLUEPRINT_PORTAL, ModalMode.INTERACT_PUZZLE].includes(modalMode)) {
        soldiers.update(dt, captain, map, panelsRevealed, errSolved);
      } else if (modalMode !== ModalMode.MISSION_RESULT && modalMode !== ModalMode.THERMAL_FREEZE_PAUSE) {
        soldiers.update(dt, captain, map, panelsRevealed, errSolved);
        if (input.justPressed('Enter') || input.justPressed('Escape')) {
          modalMode = ModalMode.NONE;
          audio.playTone('step', 1.1);
        }
      }

      const isZoomedModal = [ModalMode.INTERACT_PUZZLE, ModalMode.DOOR_LOCK_MECHANISM, ModalMode.BLACKBOX_LPP,
                             ModalMode.PORTAL_BLOCK, ModalMode.BLUEPRINT_PORTAL].includes(modalMode);
      if (isZoomedModal) {
        modalFocusTimer += dt;
        modalOverlayAlpha = Math.max(0, Math.min(1, (modalFocusTimer - 0.45) / 0.42));
      } else {
        modalFocusTimer = 0;
        modalOverlayAlpha = 0;
      }

      const targetZoom = modalMode === ModalMode.DOOR_LOCK_MECHANISM ? 5.2
        : ((modalMode === ModalMode.BLACKBOX_LPP || modalMode === ModalMode.INTERACT_PUZZLE) ? 5.0
        : (modalMode === ModalMode.BLUEPRINT_PORTAL ? 2.15
        : (isZoomedModal ? 2.65 : (zoomedIn ? 1.35 : 1.0))));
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
        if (modalMode !== ModalMode.INTERACT_PUZZLE) {
          ctx.fillStyle = rgba(10, 14, 18, 220); ctx.fillRect(430, 650, 420, 34);
          strokeRect(ctx, 430, 650, 420, 34, 1.5, rgba(244, 198, 78, 235));
          drawPixelText(ctx, 'FOCUSING OPTICS...   [ESC] CANCEL', 454, 661, { r: 255, g: 236, b: 160 }, 1);
        }
        if (input.justPressed('Escape')) {
          if (modalMode === ModalMode.PORTAL_BLOCK) portal.close();
          if (modalMode === ModalMode.BLUEPRINT_PORTAL) bpPortal.close();
          if (modalMode === ModalMode.INTERACT_PUZZLE) crewProblems.close();
          modalMode = ModalMode.NONE;
        }
      } else if (modalMode === ModalMode.INTERACT_PUZZLE) {
        const cout = crewProblems.updateAndDraw(ctx, dt, input, modalOverlayAlpha);
        if (cout === SolveOutcome.SOLVED_CLEAN || cout === SolveOutcome.SOLVED_HEATER_RISKY) {
          crewProblems.commitToWorld(soldiers.worldCargo, thermal, soldiers.flareEffect);
          if (crewProblems.assistFailIdx >= 0) soldiers.completeAssistedFailure(crewProblems.assistFailIdx);
          crewProblems.close(); modalMode = ModalMode.NONE; audio.playTone('radio', 1.3);
        } else if (cout === SolveOutcome.CANCELLED) {
          crewProblems.close(); modalMode = ModalMode.NONE;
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
        const pst = portal.updateAndDraw(ctx, dt, input);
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
    }

    input.endFrame();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
