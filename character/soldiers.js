// 3 Autonomous Skull-Masked Tactical Soldiers + 20 Crew Failure Nodes
// 1-to-1 port of C++ soldier_ai.hpp: 5m Door Bash, 14 solo + 6 assisted, Blueprint fetch/deliver,
// Cargo haul, SOS flare launch, single-climber opposite-direction retreat, passing yield & stuck watchdog

import { CaptainController, Facing } from './captain.js';
import { WorldCargoSystem, SosFlareWorldEffect } from '../core/crew_problems.js';
import { drawPixelText, drawLine, strokeRect, rgba } from '../core/font.js';

export const NpcTask = {
  STANDBY_PATROL: 'STANDBY_PATROL',
  FETCH_TOOL: 'FETCH_TOOL',
  GO_WORK: 'GO_WORK',
  WORK_REPAIR: 'WORK_REPAIR',
  SEEK_CAPTAIN: 'SEEK_CAPTAIN',
  LEAD_CAPTAIN: 'LEAD_CAPTAIN',
  WAIT_SOLVE: 'WAIT_SOLVE',
  FETCH_BLUEPRINT: 'FETCH_BLUEPRINT',
  DELIVER_BLUEPRINT: 'DELIVER_BLUEPRINT',
  RESCUE_GATHER: 'RESCUE_GATHER',
  RESCUE_BASH: 'RESCUE_BASH',
  HAUL_CARGO: 'HAUL_CARGO',
  LAUNCH_FLARE: 'LAUNCH_FLARE',
};

export const DoorBreakStage = { NONE: 'NONE', TELL_STEP_BACK: 'TELL_STEP_BACK', BASHING_DOOR: 'BASHING_DOOR', BREACH_DONE: 'BREACH_DONE' };

const TWO_HANDS_DIST = 76;
export const DOOR_SAFE_CAPTAIN_X = 2095;
const CATCHUP_WALK_SPEED = 315;
const CATCHUP_CLIMB_SPEED = 230;

export class SoldierCrowd {
  constructor(sheetImg) {
    this.sharedSheet = sheetImg;
    this.soldiers = [];
    this.failures = [];
    this.worldCargo = new WorldCargoSystem();
    this.flareEffect = new SosFlareWorldEffect();

    this.toolRackX = 400;
    this.toolRackY = 896;
    this.activeClimberIdx = -1;
    this.rescueTriggerSeconds = 300;
    this.cockpitTrappedTimer = 0;
    this.doorBreakStage = DoorBreakStage.NONE;
    this.bashTimer = 0;
    this.doorBreachJustCompleted = false;
    this.bashHitImpulse = false;

    this.crewGuidedCount = 0;
    this.crewIgnoredCount = 0;
    this.guidanceGlobalMult = 1.0;
    this.captainIdleTimer = 0;
    this.lastCrewDialogue = '';
    this.dialogueTimer = 0;
  }

  static nextRand(s) {
    s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
    return ((s.rng >>> 8) & 0xFFFF) / 65536;
  }

  spawnAll(map) {
    this.soldiers = [];
    this.failures = [];
    this.activeClimberIdx = -1;
    this.cockpitTrappedTimer = 0;
    this.doorBreakStage = DoorBreakStage.NONE;
    this.bashTimer = 0;
    this.doorBreachJustCompleted = false;
    this.bashHitImpulse = false;
    this.crewGuidedCount = 0;
    this.crewIgnoredCount = 0;
    this.guidanceGlobalMult = 1.0;
    this.captainIdleTimer = 0;
    this.lastCrewDialogue = '';
    this.dialogueTimer = 0;
    this.worldCargo.reset();
    this.flareEffect.reset();

    this.toolRackX = 400;
    this.toolRackY = 896;
    const ws = map.findGroup('Crew_Workstations');
    if (ws) {
      for (const obj of ws.objects) {
        if (obj.type === 'tool_rack') {
          this.toolRackX = obj.rect.x + obj.rect.w * 0.5;
          this.toolRackY = obj.rect.y + obj.rect.h;
          break;
        }
      }
    }

    const fg = map.findGroup('Crew_Failures');
    if (fg) {
      fg.objects.forEach((obj, idx) => {
        this.failures.push({
          id: obj.name,
          label: obj.prop('label', obj.name),
          category: obj.prop('category', 'WIRING'),
          compartment: obj.prop('compartment', 'HOLD'),
          helpOwner: parseInt(obj.prop('help_owner', '-1'), 10),
          puzzleType: obj.prop('puzzle_type', 'SOLO'),
          puzzleCode: obj.prop('puzzle_code', 'WIRE'),
          tileGid: parseInt(obj.prop('tile_gid', '122'), 10),
          x: obj.rect.x + obj.rect.w * 0.5,
          tileTopY: obj.rect.y,
          y: obj.rect.y < 832 ? 800 : 928,
          progress: 0,
          rejectedByCaptain: false,
          helpedByCaptain: false,
          sparkPhase: idx * 1.13,
        });
      });
    }

    const presets = [
      { callsign: 'GHOST-1', x:  560, y: 928, facing: Facing.LEFT,  goalX:  400, goalY: 896 },
      { callsign: 'GHOST-2', x: 1488, y: 800, facing: Facing.RIGHT, goalX: 1740, goalY: 800 },
      { callsign: 'GHOST-3', x: 1680, y: 928, facing: Facing.LEFT,  goalX: 1120, goalY: 928 },
    ];

    for (let i = 0; i < 3; i++) {
      const p = presets[i];
      const actor = new CaptainController();
      actor.sheet = this.sharedSheet;
      actor.x = p.x;
      actor.y = p.y;
      actor.facing = p.facing;
      actor.onGround = true;
      actor.curRow = 0;
      actor.curCol = p.facing;

      this.soldiers.push({
        id: i,
        callsign: p.callsign,
        actor,
        targetX: p.goalX,
        targetY: p.goalY,
        pauseTimer: 0,
        frontPivotTimer: 0,
        frontPivotCol: 0,
        activeClimbDir: 0,
        lastMoveDir: p.goalX >= p.x ? 1 : -1,
        task: NpcTask.STANDBY_PATROL,
        hasTool: false,
        heldToolName: 'NONE',
        assignedFailIdx: -1,
        workTimer: 0,
        toolFetchTimer: 0,
        personalSpeedMult: 1.0,
        helpAskCooldown: 4 + i * 6,
        leadBubbleTimer: 0,
        holdingBlueprint: false,
        blueprintEquipNum: 0,
        blueprintEquipId: '',
        blueprintEquipTitle: '',
        yieldingToId: -1,
        yieldHoldTimer: 0,
        yieldCooldown: 0,
        waitAbandonTimer: 0,
        stuckCheckX: p.x,
        stuckTimer: 0,
        retreatingOnLadder: false,
        retreatDir: 0,
        clearLadderStepTimer: 0,
        clearStepSign: 1,
        carryingCargoId: -1,
        cargoActionStage: 0,
        cargoStageTimer: 0,
        flareLaunchTimer: 0,
        yieldingToCaptain: false,
        yieldingToSoldier: false,
        waitingForLadder: false,
        rng: (48271 * (i + 5) + 131) >>> 0,
      });
    }
  }

  repairPercentage() {
    if (this.failures.length === 0) return 100;
    let sum = 0;
    for (const f of this.failures) sum += Math.max(0, Math.min(100, f.progress));
    return sum / this.failures.length;
  }

  seekingSoldierIndex() { return this.soldiers.findIndex((s) => s.task === NpcTask.SEEK_CAPTAIN); }
  leadingSoldierIndex() { return this.soldiers.findIndex((s) => s.task === NpcTask.LEAD_CAPTAIN || s.task === NpcTask.WAIT_SOLVE); }
  deliveringBlueprintSoldierIdx() { return this.soldiers.findIndex((s) => s.task === NpcTask.DELIVER_BLUEPRINT || s.task === NpcTask.FETCH_BLUEPRINT); }

  countHelpedAssisted() {
    return this.failures.filter((f) => f.helpOwner >= 0 && f.helpedByCaptain && f.progress >= 99.9).length;
  }

  completeAllRemainingRepairsImmediately() {
    for (const f of this.failures) f.progress = 100;
    for (const s of this.soldiers) {
      if (s.task === NpcTask.WORK_REPAIR || s.task === NpcTask.GO_WORK) {
        s.task = NpcTask.STANDBY_PATROL;
        s.assignedFailIdx = -1;
      }
    }
  }

  nearbyDeliveredBlueprint(captain) {
    for (const s of this.soldiers) {
      if (s.task === NpcTask.DELIVER_BLUEPRINT && s.holdingBlueprint && s.blueprintEquipNum >= 1 &&
          Math.abs(s.actor.x - captain.x) <= 150 && Math.abs(s.actor.y - captain.y) <= 52) {
        return { found: true, eqNum: s.blueprintEquipNum, eqId: s.blueprintEquipId, eqTitle: s.blueprintEquipTitle };
      }
    }
    return { found: false, eqNum: 0, eqId: '', eqTitle: '' };
  }

  requestBlueprintDelivery(eqNum, eqId, eqTitle) {
    if (eqNum < 1 || eqNum > 10 || this.deliveringBlueprintSoldierIdx() >= 0) return false;
    let chosen = -1;
    for (let i = 0; i < this.soldiers.length; i++) {
      const t = this.soldiers[i].task;
      if (![NpcTask.RESCUE_GATHER, NpcTask.RESCUE_BASH, NpcTask.HAUL_CARGO, NpcTask.LAUNCH_FLARE,
            NpcTask.LEAD_CAPTAIN, NpcTask.WAIT_SOLVE, NpcTask.SEEK_CAPTAIN].includes(t)) {
        chosen = i; break;
      }
    }
    if (chosen < 0) {
      for (let i = 0; i < this.soldiers.length; i++) {
        const t = this.soldiers[i].task;
        if (![NpcTask.RESCUE_GATHER, NpcTask.RESCUE_BASH, NpcTask.HAUL_CARGO, NpcTask.LAUNCH_FLARE].includes(t)) {
          chosen = i; break;
        }
      }
    }
    if (chosen < 0) return false;
    const s = this.soldiers[chosen];
    s.task = NpcTask.FETCH_BLUEPRINT;
    s.holdingBlueprint = false;
    s.blueprintEquipNum = eqNum;
    s.blueprintEquipId = eqId;
    s.blueprintEquipTitle = eqTitle;
    s.toolFetchTimer = 0;
    s.targetX = this.toolRackX + (s.id - 1) * 26;
    s.targetY = this.toolRackY;
    this.lastCrewDialogue = `${s.callsign}: FETCHING ${eqTitle} BLUEPRINT FROM TOOL BOX!`;
    this.dialogueTimer = 4.5;
    return true;
  }

  completeBlueprintDelivery(eqNum) {
    for (const s of this.soldiers) {
      if ((s.task === NpcTask.DELIVER_BLUEPRINT || s.task === NpcTask.FETCH_BLUEPRINT) && s.blueprintEquipNum === eqNum) {
        s.holdingBlueprint = false;
        s.blueprintEquipNum = 0;
        s.blueprintEquipId = '';
        s.blueprintEquipTitle = '';
        this.startWorkCycle(s);
      }
    }
  }

  anySeekingCloseToCaptain(captain) {
    return this.soldiers.some((s) =>
      s.task === NpcTask.SEEK_CAPTAIN && Math.abs(s.actor.x - captain.x) <= 135 && Math.abs(s.actor.y - captain.y) <= 46
    );
  }

  nearbyAssistedFailureForCaptain(captain) {
    for (const s of this.soldiers) {
      if ((s.task === NpcTask.LEAD_CAPTAIN || s.task === NpcTask.WAIT_SOLVE) &&
          s.assignedFailIdx >= 0 && s.assignedFailIdx < this.failures.length) {
        const f = this.failures[s.assignedFailIdx];
        if (f.progress < 99.9 && Math.abs(captain.x - f.x) <= 68 && Math.abs(captain.y - f.y) <= 44) {
          return s.assignedFailIdx;
        }
      }
    }
    return -1;
  }

  acceptSeekingNpc() {
    const idx = this.seekingSoldierIndex();
    if (idx < 0) return false;
    const s = this.soldiers[idx];
    if (s.assignedFailIdx < 0 || s.assignedFailIdx >= this.failures.length) {
      s.assignedFailIdx = this.pickNextOwnedAssistedFailure(s.id, true);
    }
    if (s.assignedFailIdx < 0) { this.startWorkCycle(s); return false; }
    this.failures[s.assignedFailIdx].rejectedByCaptain = false;
    s.task = NpcTask.LEAD_CAPTAIN;
    s.targetX = this.failures[s.assignedFailIdx].x;
    s.targetY = this.failures[s.assignedFailIdx].y;
    s.leadBubbleTimer = 8.0;
    this.lastCrewDialogue = `${s.callsign}: FOLLOW ME CAPTAIN!`;
    this.dialogueTimer = 4.5;
    return true;
  }

  rejectSeekingNpc() {
    const idx = this.seekingSoldierIndex();
    if (idx < 0) return false;
    const s = this.soldiers[idx];
    this.crewIgnoredCount++;
    if (s.assignedFailIdx >= 0 && s.assignedFailIdx < this.failures.length) {
      this.failures[s.assignedFailIdx].rejectedByCaptain = true;
    }
    s.personalSpeedMult = Math.max(0.75, s.personalSpeedMult * 0.90);
    this.lastCrewDialogue = `${s.callsign}: .......`;
    this.dialogueTimer = 3.5;
    s.helpAskCooldown = 14.0;
    s.hasTool = true;
    s.task = NpcTask.GO_WORK;
    if (s.assignedFailIdx >= 0) {
      s.targetX = this.failures[s.assignedFailIdx].x;
      s.targetY = this.failures[s.assignedFailIdx].y;
    } else {
      this.startWorkCycle(s);
    }
    return true;
  }

  completeAssistedFailure(failIdx) {
    if (failIdx < 0 || failIdx >= this.failures.length) return;
    const fn = this.failures[failIdx];
    fn.progress = 100;
    fn.helpedByCaptain = true;
    fn.rejectedByCaptain = false;
    this.crewGuidedCount++;
    const helpedCnt = this.countHelpedAssisted();
    this.guidanceGlobalMult = 1 + helpedCnt * 2.1;

    if (helpedCnt >= 6) {
      this.completeAllRemainingRepairsImmediately();
      this.lastCrewDialogue = 'CREW: ALL 6 ASSISTS DONE - 100 PCT SHIP REPAIRS COMPLETE!';
    } else {
      this.lastCrewDialogue = `CREW: THANK YOU CAPTAIN! ${fn.label} FIXED (+CREW SPEED)!`;
    }
    this.dialogueTimer = 4.5;

    for (const s of this.soldiers) {
      if (s.assignedFailIdx === failIdx &&
          (s.task === NpcTask.LEAD_CAPTAIN || s.task === NpcTask.WAIT_SOLVE || s.task === NpcTask.SEEK_CAPTAIN)) {
        s.personalSpeedMult = Math.min(6, s.personalSpeedMult + 1);
        s.helpAskCooldown = 8.0;
        s.hasTool = false;
        this.startWorkCycle(s);
      }
    }
  }

  pickNextOwnedAssistedFailure(npcId, includeIgnored = false) {
    for (let i = 0; i < this.failures.length; i++) {
      const f = this.failures[i];
      if (f.helpOwner === npcId && !f.helpedByCaptain && f.progress < 99.9 && (includeIgnored || !f.rejectedByCaptain)) return i;
    }
    if (includeIgnored) {
      for (let i = 0; i < this.failures.length; i++) {
        if (this.failures[i].helpOwner >= 0 && !this.failures[i].helpedByCaptain) return i;
      }
    }
    return -1;
  }

  pickNextSoloOrIncompleteFailure(npcId, curX, curY) {
    let best = -1;
    let bestScore = 1e9;
    for (let i = 0; i < this.failures.length; i++) {
      const f = this.failures[i];
      if (f.progress >= 99.9) continue;
      if (f.rejectedByCaptain && !f.helpedByCaptain && f.progress >= 69.9) continue;
      if (f.helpOwner >= 0 && f.helpOwner !== npcId && !f.rejectedByCaptain) continue;
      const taken = this.soldiers.some((other) => other.id !== npcId && other.assignedFailIdx === i && other.task !== NpcTask.STANDBY_PATROL);
      const dist = Math.abs(f.x - curX) + Math.abs(f.y - curY) * 2.2 + (taken ? 900 : 0);
      if (dist < bestScore) { bestScore = dist; best = i; }
    }
    return best;
  }

  startWorkCycle(s) {
    const nextFail = this.pickNextSoloOrIncompleteFailure(s.id, s.actor.x, s.actor.y);
    if (nextFail < 0) {
      s.task = NpcTask.FETCH_TOOL;
      s.targetX = this.toolRackX + (s.id - 1) * 26;
      s.targetY = this.toolRackY;
      return;
    }
    s.assignedFailIdx = nextFail;
    if (!s.hasTool) {
      s.task = NpcTask.FETCH_TOOL;
      s.targetX = this.toolRackX + (s.id - 1) * 26;
      s.targetY = this.toolRackY;
    } else {
      s.task = NpcTask.GO_WORK;
      s.targetX = this.failures[nextFail].x;
      s.targetY = this.failures[nextFail].y;
    }
  }

  static pickStandbyPatrolGoal(s, doorUnlocked) {
    const zones = [
      { minX: 390, maxX: doorUnlocked ? 2150 : 1940, y: 928 },
      { minX: 720, maxX: 1170, y: 800 },
      { minX: 1400, maxX: 1810, y: 800 },
      { minX: 1875, maxX: doorUnlocked ? 2150 : 1955, y: 800 },
    ];
    const zi = Math.floor(SoldierCrowd.nextRand(s) * 4) % 4;
    s.targetX = zones[zi].minX + SoldierCrowd.nextRand(s) * (zones[zi].maxX - zones[zi].minX);
    s.targetY = zones[zi].y;
    if (s.targetX < 448 && s.targetY > 900) s.targetY = 896;
    s.pauseTimer = 0.8 + SoldierCrowd.nextRand(s) * 1.4;
  }

  static sanitizeTargetX(tx, ty, refCapX, doorUnlocked = true) {
    if (ty >= 864) return Math.max(345, Math.min(2195, tx));
    if (refCapX < 1296) return Math.max(720, Math.min(1170, tx));
    return Math.max(1394, Math.min(doorUnlocked ? 2195 : 1965, tx));
  }

  static segmentOf(x, y) {
    if (y < 864) return x < 1296 ? 1 : 2;
    return 4;
  }

  static findLadder(map, name) {
    const rails = map.findGroup('Climbable_Rails');
    if (!rails) return null;
    return rails.objects.find((r) => r.name === name) || null;
  }

  static computeNav(s, map) {
    let outTargetX = s.targetX;
    let outLadder = null;
    let outClimbDir = 0;

    const curSeg = SoldierCrowd.segmentOf(s.actor.x, s.actor.y);
    const dstSeg = SoldierCrowd.segmentOf(s.targetX, s.targetY);
    if (curSeg === dstSeg) return { outTargetX, outLadder, outClimbDir };

    const bestUpperSeg2Ladder = () => {
      const l2 = SoldierCrowd.findLadder(map, 'Rail_Ladder_2');
      const l3 = SoldierCrowd.findLadder(map, 'Rail_Ladder_3');
      if (!l2) return 'Rail_Ladder_3';
      if (!l3) return 'Rail_Ladder_2';
      const l2x = l2.rect.x + l2.rect.w * 0.5;
      const l3x = l3.rect.x + l3.rect.w * 0.5;
      const c2 = Math.abs(s.actor.x - l2x) + Math.abs(s.targetX - l2x);
      const c3 = Math.abs(s.actor.x - l3x) + Math.abs(s.targetX - l3x);
      return c3 < c2 ? 'Rail_Ladder_3' : 'Rail_Ladder_2';
    };

    let ladName = null;
    let cdir = 0;
    if (curSeg === 1) { ladName = 'Rail_Ladder_1'; cdir = +1; }
    else if (curSeg === 2) { ladName = bestUpperSeg2Ladder(); cdir = +1; }
    else { cdir = -1; ladName = dstSeg === 1 ? 'Rail_Ladder_1' : bestUpperSeg2Ladder(); }

    outLadder = SoldierCrowd.findLadder(map, ladName);
    if (outLadder) {
      outTargetX = outLadder.rect.x + outLadder.rect.w * 0.5;
      outClimbDir = cdir;
    }
    return { outTargetX, outLadder, outClimbDir };
  }

  static applyFrontYieldPose(s, dt) {
    if (s.actor.facing !== Facing.FRONT && s.frontPivotTimer <= 0) {
      s.frontPivotCol = s.actor.facing === Facing.RIGHT ? 1 : 7;
      s.frontPivotTimer = 0.08;
    }
    s.actor.facing = Facing.FRONT;
    s.actor.turning = false;
    if (s.frontPivotTimer > 0) {
      s.frontPivotTimer = Math.max(0, s.frontPivotTimer - dt);
      s.actor.curRow = 1;
      s.actor.curCol = s.frontPivotCol;
    } else {
      s.actor.curRow = 0;
      s.actor.curCol = 0;
    }
  }

  static applyBackWorkPose(s, t) {
    s.actor.facing = Facing.BACK;
    s.actor.turning = false;
    s.actor.curRow = 5;
    s.actor.curCol = Math.floor(t * 7) % 6;
  }

  update(dt, captain, map, blackboxRevealed = true, errSolved = 0) {
    if (this.soldiers.length === 0) return;
    this.doorBreachJustCompleted = false;
    this.bashHitImpulse = false;

    if (this.dialogueTimer > 0) this.dialogueTimer = Math.max(0, this.dialogueTimer - dt);
    if (blackboxRevealed) {
      for (const f of this.failures) f.sparkPhase += dt * (4.5 + 0.02 * f.x);
    }

    if (blackboxRevealed && this.countHelpedAssisted() >= 6 && this.repairPercentage() < 99.95) {
      this.completeAllRemainingRepairsImmediately();
    }

    if (!captain.cockpitDoorUnlocked) {
      this.cockpitTrappedTimer += dt;
      if (this.cockpitTrappedTimer >= this.rescueTriggerSeconds && this.doorBreakStage === DoorBreakStage.NONE) {
        this.doorBreakStage = DoorBreakStage.TELL_STEP_BACK;
        for (let i = 0; i < 3; i++) {
          const s = this.soldiers[i];
          if (s.carryingCargoId >= 0 && s.carryingCargoId < 7) {
            const ci = this.worldCargo.items[s.carryingCargoId];
            ci.beingCarried = false;
            ci.worldX = Math.max(345, Math.min(2175, s.actor.x));
            ci.worldY = ci.worldX < 448 ? 896 : 928;
            s.carryingCargoId = -1;
          }
          s.task = NpcTask.RESCUE_GATHER;
          s.yieldingToId = -1;
          s.targetX = 1898 + i * 28;
          s.targetY = 800;
          s.pauseTimer = 0;
        }
        this.lastCrewDialogue = 'CREW: CAPTAIN HOLD ON! COMING TO BREAK THE COCKPIT DOOR!';
        this.dialogueTimer = 6.0;
      }
    }

    if (captain.cockpitDoorUnlocked &&
        (this.doorBreakStage === DoorBreakStage.TELL_STEP_BACK || this.doorBreakStage === DoorBreakStage.BASHING_DOOR)) {
      this.doorBreakStage = DoorBreakStage.BREACH_DONE;
      const spreadX = [420, 1520, 1740];
      const spreadY = [896, 800, 928];
      for (let i = 0; i < 3; i++) {
        this.soldiers[i].task = blackboxRevealed ? NpcTask.FETCH_TOOL : NpcTask.STANDBY_PATROL;
        this.soldiers[i].targetX = spreadX[i];
        this.soldiers[i].targetY = spreadY[i];
        this.soldiers[i].pauseTimer = 0.2;
      }
    }

    if (this.doorBreakStage === DoorBreakStage.TELL_STEP_BACK) {
      let allAtDoorHall = true;
      for (let i = 0; i < 3; i++) {
        const s = this.soldiers[i];
        s.task = NpcTask.RESCUE_GATHER;
        s.targetX = 1898 + i * 28;
        s.targetY = 800;
        if (Math.abs(s.actor.y - 800) > 12 || s.actor.x < 1865 || s.actor.x > 1982 || s.actor.climbing) {
          allAtDoorHall = false;
        }
      }
      if (allAtDoorHall && captain.x >= DOOR_SAFE_CAPTAIN_X) {
        this.doorBreakStage = DoorBreakStage.BASHING_DOOR;
        this.bashTimer = 1.65;
        for (const s of this.soldiers) s.task = NpcTask.RESCUE_BASH;
        this.lastCrewDialogue = 'CREW: STEPPED BACK - ALL THREE BREAKING THE DOOR NOW!';
        this.dialogueTimer = 3.5;
      }
    } else if (this.doorBreakStage === DoorBreakStage.BASHING_DOOR) {
      const prevB = this.bashTimer;
      this.bashTimer -= dt;
      if ((prevB > 1.35 && this.bashTimer <= 1.35) || (prevB > 0.85 && this.bashTimer <= 0.85) || (prevB > 0.35 && this.bashTimer <= 0.35)) {
        this.bashHitImpulse = true;
      }
      if (this.bashTimer <= 0) {
        captain.cockpitDoorUnlocked = true;
        this.doorBreakStage = DoorBreakStage.BREACH_DONE;
        this.doorBreachJustCompleted = true;
        this.bashHitImpulse = true;
        this.lastCrewDialogue = 'CREW: DOOR DOWN! BLACK BOX IS RIGHT OUTSIDE!';
        this.dialogueTimer = 6.0;
        const spreadX = [420, 1520, 1740];
        const spreadY = [896, 800, 928];
        for (let i = 0; i < 3; i++) {
          this.soldiers[i].task = blackboxRevealed ? NpcTask.FETCH_TOOL : NpcTask.STANDBY_PATROL;
          this.soldiers[i].targetX = spreadX[i];
          this.soldiers[i].targetY = spreadY[i];
          this.soldiers[i].pauseTimer = 0.2;
        }
      }
    }

    if (blackboxRevealed && this.doorBreakStage !== DoorBreakStage.TELL_STEP_BACK && this.doorBreakStage !== DoorBreakStage.BASHING_DOOR) {
      // Autonomous crew actively repairs all 14 SOLO wire/pipe/instrument failures
      // so sparks & smoke visibly clear across the fuselage as repair % rises!
      for (const s of this.soldiers) {
        if (s.task === NpcTask.STANDBY_PATROL) {
          s.hasTool = s.id === 1;
          this.startWorkCycle(s);
        }
      }
    }

    const captainClimbing = captain.climbing;
    const captainWalking = !captain.climbing && Math.abs(captain.vx) > 5;
    if (captainWalking || captainClimbing) this.captainIdleTimer = 0;
    else this.captainIdleTimer += dt;

    if (this.activeClimberIdx >= 0 && this.activeClimberIdx < this.soldiers.length) {
      const ac = this.soldiers[this.activeClimberIdx];
      if (!ac.actor.climbing) {
        if (ac.retreatingOnLadder) {
          ac.retreatingOnLadder = false;
          ac.clearLadderStepTimer = 0.35;
          let dir = ac.actor.x >= captain.x ? 1 : -1;
          if (ac.actor.y < 864) {
            if (ac.actor.x >= 1370 && ac.actor.x <= 1435) dir = +1;
            if (!captain.cockpitDoorUnlocked && ac.actor.x >= 1890 && ac.actor.x <= 1980) dir = -1;
          }
          ac.clearStepSign = dir;
        }
        this.activeClimberIdx = -1;
      }
    }
    if (this.activeClimberIdx < 0) {
      const idx = this.soldiers.findIndex((s) => s.actor.climbing);
      if (idx >= 0) this.activeClimberIdx = idx;
    }

    if (this.worldCargo.haulDispatched) {
      if (!this.soldiers.some((s) => s.task === NpcTask.HAUL_CARGO)) {
        const nextCid = this.worldCargo.nextItemNeedingHaul();
        if (nextCid >= 0) {
          let hauler = -1;
          for (const idxPref of [1, 0, 2]) {
            const t = this.soldiers[idxPref].task;
            if (![NpcTask.RESCUE_GATHER, NpcTask.RESCUE_BASH, NpcTask.SEEK_CAPTAIN,
                  NpcTask.LEAD_CAPTAIN, NpcTask.DELIVER_BLUEPRINT, NpcTask.LAUNCH_FLARE].includes(t)) {
              hauler = idxPref; break;
            }
          }
          if (hauler >= 0) {
            const hs = this.soldiers[hauler];
            hs.task = NpcTask.HAUL_CARGO;
            hs.carryingCargoId = nextCid;
            hs.cargoActionStage = 0;
            hs.cargoStageTimer = 0;
            hs.targetX = this.worldCargo.items[nextCid].worldX;
            hs.targetY = this.worldCargo.items[nextCid].worldY;
          }
        } else {
          this.worldCargo.haulDispatched = false;
        }
      }
    }

    if (this.flareEffect.pendingNpcLaunch) {
      if (!this.soldiers.some((s) => s.task === NpcTask.LAUNCH_FLARE)) {
        let launcher = -1;
        for (const idxPref of [2, 0, 1]) {
          const t = this.soldiers[idxPref].task;
          if (![NpcTask.RESCUE_GATHER, NpcTask.RESCUE_BASH, NpcTask.HAUL_CARGO, NpcTask.SEEK_CAPTAIN, NpcTask.LEAD_CAPTAIN].includes(t)) {
            launcher = idxPref; break;
          }
        }
        if (launcher >= 0) {
          const ls = this.soldiers[launcher];
          ls.task = NpcTask.LAUNCH_FLARE;
          ls.flareLaunchTimer = 0;
          ls.targetX = 1712;
          ls.targetY = 800;
        }
      }
    }
    this.flareEffect.update(dt);

    const allTenLevelsDone = errSolved >= 10;
    if (blackboxRevealed && captain.cockpitDoorUnlocked &&
        this.doorBreakStage !== DoorBreakStage.TELL_STEP_BACK &&
        this.doorBreakStage !== DoorBreakStage.BASHING_DOOR &&
        this.deliveringBlueprintSoldierIdx() < 0 &&
        this.seekingSoldierIndex() < 0 && this.leadingSoldierIndex() < 0) {
      // 6 small crew problems disabled; NPCs patrol, break door at 5:00, and deliver blueprints at 5:00.
      if (false) for (const s of this.soldiers) {
        if (!s.actor.climbing && s.task !== NpcTask.HAUL_CARGO && s.task !== NpcTask.LAUNCH_FLARE) {
          const helpIdx = this.pickNextOwnedAssistedFailure(s.id, allTenLevelsDone);
          if (helpIdx >= 0) {
            if (allTenLevelsDone && this.failures[helpIdx].rejectedByCaptain) s.helpAskCooldown = Math.min(s.helpAskCooldown, 0.8);
            s.helpAskCooldown -= dt;
            if (s.helpAskCooldown <= 0) {
              s.assignedFailIdx = helpIdx;
              s.task = NpcTask.SEEK_CAPTAIN;
              if (allTenLevelsDone && this.failures[helpIdx].rejectedByCaptain) {
                this.lastCrewDialogue = `${s.callsign}: CAPTAIN! ALL 10 SYSTEMS DONE - STILL NEED HELP HERE!`;
                this.dialogueTimer = 4.5;
              }
              break;
            }
          }
        }
      }
    }

    const navX = [0, 0, 0];
    const navLad = [null, null, null];
    const navClimbDir = [0, 0, 0];
    const moveIntent = [0, 0, 0];

    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      s.actor.cockpitDoorUnlocked = captain.cockpitDoorUnlocked;
      s.yieldingToCaptain = false;
      s.yieldingToSoldier = false;
      s.waitingForLadder = false;

      if (s.clearLadderStepTimer > 0) s.clearLadderStepTimer = Math.max(0, s.clearLadderStepTimer - dt);
      if (s.yieldCooldown > 0) s.yieldCooldown = Math.max(0, s.yieldCooldown - dt);
      if (s.pauseTimer > 0 && !s.actor.climbing) s.pauseTimer -= dt;
      if (s.leadBubbleTimer > 0) s.leadBubbleTimer = Math.max(0, s.leadBubbleTimer - dt);

      if (s.task === NpcTask.SEEK_CAPTAIN || s.task === NpcTask.DELIVER_BLUEPRINT) {
        const side = Math.abs(captain.vx) > 5 ? (captain.vx > 0 ? -56 : 56) : (s.actor.x <= captain.x ? -52 : 52);
        const stableCapY = captain.y < 832 ? 800 : 928;
        s.targetX = SoldierCrowd.sanitizeTargetX(captain.x + side, stableCapY, captain.x, captain.cockpitDoorUnlocked);
        s.targetY = stableCapY;
      } else if (s.task === NpcTask.FETCH_TOOL || s.task === NpcTask.FETCH_BLUEPRINT) {
        s.targetX = this.toolRackX + (s.id - 1) * 26;
        s.targetY = this.toolRackY;
      } else if (s.task === NpcTask.LEAD_CAPTAIN || s.task === NpcTask.WAIT_SOLVE) {
        if (s.assignedFailIdx < 0 || s.assignedFailIdx >= this.failures.length ||
            this.failures[s.assignedFailIdx].progress >= 99.9 || this.failures[s.assignedFailIdx].helpedByCaptain) {
          s.waitAbandonTimer = 0;
          this.startWorkCycle(s);
        } else {
          s.targetX = this.failures[s.assignedFailIdx].x;
          s.targetY = this.failures[s.assignedFailIdx].y;
          if (s.task === NpcTask.WAIT_SOLVE) {
            const capGap = Math.abs(s.actor.x - captain.x) + Math.abs(s.actor.y - captain.y);
            if (capGap > 420) {
              s.waitAbandonTimer += dt;
              if (s.waitAbandonTimer >= 22) {
                s.waitAbandonTimer = 0; s.helpAskCooldown = 6; this.startWorkCycle(s);
              }
            } else s.waitAbandonTimer = 0;
          }
        }
      } else if (s.task === NpcTask.LAUNCH_FLARE) {
        s.targetX = 1712; s.targetY = 800;
      } else if (s.task === NpcTask.HAUL_CARGO && s.carryingCargoId >= 0) {
        const ci = this.worldCargo.items[s.carryingCargoId];
        if (s.cargoActionStage <= 1) { s.targetX = ci.worldX; s.targetY = ci.worldY; }
        else { s.targetX = this.worldCargo.computeSlotWorldX(ci.id, ci.targetBayIdx); s.targetY = s.targetX < 448 ? 896 : 928; }
      } else if (s.task === NpcTask.GO_WORK || s.task === NpcTask.WORK_REPAIR) {
        if (s.assignedFailIdx < 0 || s.assignedFailIdx >= this.failures.length || this.failures[s.assignedFailIdx].progress >= 99.9) {
          s.hasTool = false; this.startWorkCycle(s);
        } else {
          s.targetX = this.failures[s.assignedFailIdx].x;
          s.targetY = this.failures[s.assignedFailIdx].y;
        }
      }

      if (!captain.cockpitDoorUnlocked && s.targetY < 864 && s.targetX > 1965) s.targetX = 1955;
      const nav = SoldierCrowd.computeNav(s, map);
      navX[i] = nav.outTargetX; navLad[i] = nav.outLadder; navClimbDir[i] = nav.outClimbDir;

      if (!s.actor.climbing) {
        const dx = navX[i] - s.actor.x;
        if (s.task === NpcTask.LEAD_CAPTAIN) {
          const gapToCap = Math.abs(s.actor.x - captain.x) + Math.abs(s.actor.y - captain.y);
          if (navLad[i] === null && Math.abs(dx) <= 16 && Math.abs(s.actor.y - s.targetY) <= 18) {
            s.task = NpcTask.WAIT_SOLVE; moveIntent[i] = 0;
          } else if (gapToCap > 250 && navLad[i] === null) {
            moveIntent[i] = 0;
          } else if (Math.abs(dx) > 6) {
            moveIntent[i] = dx > 0 ? 1 : -1; s.lastMoveDir = moveIntent[i];
          }
        } else if (s.task === NpcTask.LAUNCH_FLARE && navLad[i] === null && Math.abs(dx) <= 18 && Math.abs(s.actor.y - 800) <= 18) {
          s.flareLaunchTimer += dt; moveIntent[i] = 0;
          if (s.flareLaunchTimer >= 0.7) {
            this.flareEffect.pendingNpcLaunch = false; this.flareEffect.launched = true;
            this.flareEffect.x = s.actor.x; this.flareEffect.y = 716; this.flareEffect.age = 0;
            this.lastCrewDialogue = `${s.callsign}: CRIMSON SOS CHUTE FLARE FIRED INTO STORM SKY!`;
            this.dialogueTimer = 5; s.flareLaunchTimer = 0; this.startWorkCycle(s);
          }
        } else if (s.task === NpcTask.HAUL_CARGO && s.carryingCargoId >= 0) {
          const ci = this.worldCargo.items[s.carryingCargoId];
          if (s.cargoActionStage === 0) {
            if (navLad[i] === null && Math.abs(dx) <= 16 && Math.abs(s.actor.y - ci.worldY) <= 38) {
              s.cargoActionStage = 1; s.cargoStageTimer = 0.55; moveIntent[i] = 0;
            } else if (Math.abs(dx) > 6) { moveIntent[i] = dx > 0 ? 1 : -1; s.lastMoveDir = moveIntent[i]; }
          } else if (s.cargoActionStage === 1) {
            s.cargoStageTimer -= dt; moveIntent[i] = 0;
            if (s.cargoStageTimer <= 0) {
              ci.beingCarried = true; s.cargoActionStage = 2;
              this.lastCrewDialogue = `${s.callsign}: LIFTED ${ci.name} (${ci.weightKg} KG)`;
              this.dialogueTimer = 2.8;
            }
          } else if (s.cargoActionStage === 2) {
            if (navLad[i] === null && Math.abs(dx) <= 14 && Math.abs(s.actor.y - s.targetY) <= 38) {
              s.cargoActionStage = 3; s.cargoStageTimer = 0.45; moveIntent[i] = 0;
            } else if (Math.abs(dx) > 6) { moveIntent[i] = dx > 0 ? 1 : -1; s.lastMoveDir = moveIntent[i]; }
          } else if (s.cargoActionStage === 3) {
            s.cargoStageTimer -= dt; moveIntent[i] = 0;
            if (s.cargoStageTimer <= 0) {
              ci.beingCarried = false; ci.bayIdx = ci.targetBayIdx; ci.worldX = s.targetX; ci.worldY = s.targetY;
              s.carryingCargoId = -1;
              const nextCid = this.worldCargo.nextItemNeedingHaul();
              if (nextCid >= 0) { s.carryingCargoId = nextCid; s.cargoActionStage = 0; s.cargoStageTimer = 0; }
              else {
                this.worldCargo.haulDispatched = false;
                this.lastCrewDialogue = `${s.callsign}: ALL CARGO WEIGHTS BALANCED - C-87 CG OK!`;
                this.dialogueTimer = 4.2; this.startWorkCycle(s);
              }
            }
          }
        } else if (s.task === NpcTask.WAIT_SOLVE) {
          moveIntent[i] = 0;
        } else if (s.task === NpcTask.FETCH_BLUEPRINT && navLad[i] === null && Math.abs(dx) <= 16 && Math.abs(s.actor.y - this.toolRackY) <= 18) {
          s.toolFetchTimer += dt;
          if (s.toolFetchTimer >= 1.1) {
            s.toolFetchTimer = 0; s.holdingBlueprint = true; s.task = NpcTask.DELIVER_BLUEPRINT;
            s.targetX = SoldierCrowd.sanitizeTargetX(captain.x - 52, captain.y, captain.x); s.targetY = captain.y;
          }
          moveIntent[i] = 0;
        } else if (s.task === NpcTask.FETCH_TOOL && navLad[i] === null && Math.abs(dx) <= 6 && Math.abs(s.actor.y - this.toolRackY) <= 18) {
          s.toolFetchTimer += dt;
          if (s.toolFetchTimer >= 2) {
            s.toolFetchTimer = 0; s.hasTool = true;
            const tools = ['WIRE CRIMPER', 'PIPE WRENCH', 'SOLDER IRON'];
            s.heldToolName = tools[(s.id + Math.floor(SoldierCrowd.nextRand(s) * 3)) % 3];
            if (blackboxRevealed) this.startWorkCycle(s);
            else { s.task = NpcTask.STANDBY_PATROL; SoldierCrowd.pickStandbyPatrolGoal(s, captain.cockpitDoorUnlocked); }
          }
          moveIntent[i] = 0;
        } else if (s.task === NpcTask.GO_WORK && navLad[i] === null && Math.abs(dx) <= 16 && Math.abs(s.actor.y - s.targetY) <= 18) {
          s.task = NpcTask.WORK_REPAIR; s.workTimer = 0; moveIntent[i] = 0;
        } else if (s.task === NpcTask.WORK_REPAIR && navLad[i] === null && Math.abs(dx) <= 18) {
          moveIntent[i] = 0;
        } else if ((s.task === NpcTask.SEEK_CAPTAIN || s.task === NpcTask.DELIVER_BLUEPRINT) && navLad[i] === null && Math.abs(dx) <= 18 && Math.abs(s.actor.y - captain.y) <= 44) {
          moveIntent[i] = 0;
        } else if (s.task === NpcTask.RESCUE_GATHER && navLad[i] === null && Math.abs(dx) <= 8 && Math.abs(s.actor.y - 800) <= 12) {
          moveIntent[i] = 0;
        } else if (s.task === NpcTask.STANDBY_PATROL && navLad[i] === null && Math.abs(dx) <= 14) {
          if (s.pauseTimer <= 0) SoldierCrowd.pickStandbyPatrolGoal(s, captain.cockpitDoorUnlocked);
          moveIntent[i] = 0;
        } else if ((s.task !== NpcTask.STANDBY_PATROL || s.pauseTimer <= 0 || navLad[i] !== null) && Math.abs(dx) > 6) {
          moveIntent[i] = dx > 0 ? 1 : -1; s.lastMoveDir = moveIntent[i];
        }
      }
    }

    for (const si of this.soldiers) {
      if (si.yieldingToId >= 0) {
        si.yieldHoldTimer += dt;
        const k = si.yieldingToId;
        const clearNow = k >= this.soldiers.length || this.soldiers[k].actor.climbing || moveIntent[k] === 0 ||
          [NpcTask.RESCUE_GATHER, NpcTask.RESCUE_BASH, NpcTask.HAUL_CARGO, NpcTask.LAUNCH_FLARE].includes(si.task) ||
          Math.abs(si.actor.y - this.soldiers[k].actor.y) > 42 || Math.abs(si.actor.x - this.soldiers[k].actor.x) > 84 ||
          si.yieldHoldTimer >= 1.15;
        if (clearNow) { si.yieldingToId = -1; si.yieldHoldTimer = 0; si.yieldCooldown = 0.85; }
      }
    }

    for (let i = 0; i < this.soldiers.length; i++) {
      const si = this.soldiers[i];
      if (si.actor.climbing || si.yieldCooldown > 0 || [NpcTask.RESCUE_GATHER, NpcTask.RESCUE_BASH, NpcTask.FETCH_TOOL, NpcTask.HAUL_CARGO, NpcTask.LAUNCH_FLARE].includes(si.task)) continue;
      for (let j = i + 1; j < this.soldiers.length; j++) {
        const sj = this.soldiers[j];
        if (sj.actor.climbing || sj.yieldCooldown > 0 || [NpcTask.RESCUE_GATHER, NpcTask.RESCUE_BASH, NpcTask.FETCH_TOOL, NpcTask.HAUL_CARGO, NpcTask.LAUNCH_FLARE].includes(sj.task)) continue;
        if (Math.abs(si.actor.y - sj.actor.y) > 42) continue;
        if (Math.abs(sj.actor.x - si.actor.x) <= 70) {
          if (si.yieldingToId === j || sj.yieldingToId === i) continue;
          const opposing = moveIntent[i] * moveIntent[j] < 0;
          const iIdle = moveIntent[i] === 0 && moveIntent[j] !== 0 && si.task !== NpcTask.WORK_REPAIR;
          const jIdle = moveIntent[j] === 0 && moveIntent[i] !== 0 && sj.task !== NpcTask.WORK_REPAIR;
          if (!opposing && !iIdle && !jIdle) continue;
          const yIdx = jIdle ? j : (iIdle ? i : j);
          this.soldiers[yIdx].yieldingToId = yIdx === i ? j : i;
          this.soldiers[yIdx].yieldHoldTimer = 0;
        }
      }
    }

    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      const inp = { left: false, right: false, up: false, down: false, jump: false, turnLeft: false, turnRight: false };
      const isCatchup = [NpcTask.SEEK_CAPTAIN, NpcTask.FETCH_BLUEPRINT, NpcTask.DELIVER_BLUEPRINT, NpcTask.RESCUE_GATHER, NpcTask.LAUNCH_FLARE].includes(s.task);
      let npcWalkSpd = isCatchup ? CATCHUP_WALK_SPEED : 240;
      if (s.task === NpcTask.HAUL_CARGO && s.cargoActionStage === 2 && s.carryingCargoId >= 0) {
        npcWalkSpd = Math.max(115, Math.min(205, 235 - this.worldCargo.items[s.carryingCargoId].weightKg * 0.36));
      }
      const npcClimbSpd = isCatchup ? CATCHUP_CLIMB_SPEED : 175;

      if (s.actor.climbing) {
        if (captainClimbing) {
          if (!s.retreatingOnLadder) {
            s.retreatingOnLadder = true;
            if (s.actor.activeLadder && captain.activeLadder === s.actor.activeLadder) {
              s.retreatDir = captain.y >= s.actor.y ? -1 : +1;
            } else {
              s.retreatDir = s.activeClimbDir !== 0 ? -s.activeClimbDir : +1;
            }
          }
          if (s.retreatDir < 0) inp.up = true; else inp.down = true;
          s.actor.update(dt, inp, map, 240, npcWalkSpd);
          s.actor.stateLabel = s.retreatDir < 0 ? 'RETREATING UP LADDER' : 'RETREATING DOWN LADDER';
        } else {
          const dir = s.retreatingOnLadder ? s.retreatDir : s.activeClimbDir;
          if (dir < 0) inp.up = true; else inp.down = true;
          s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        }
        continue;
      }

      if (s.clearLadderStepTimer > 0) {
        if (s.clearStepSign > 0) inp.right = true; else inp.left = true;
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        s.actor.stateLabel = 'CLEARING LADDER FOR CAPTAIN';
        continue;
      }

      if (s.task === NpcTask.RESCUE_BASH) {
        const laneBase = 1900 + i * 28;
        const cycle = Math.max(0, this.bashTimer) % 0.5;
        const goalBash = cycle > 0.25 ? laneBase + 16 : laneBase;
        if (s.actor.x < goalBash - 3) inp.right = true;
        else if (s.actor.x > goalBash + 3) inp.left = true;
        s.actor.cockpitDoorUnlocked = false;
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        s.actor.facing = Facing.RIGHT;
        continue;
      }

      if (s.task === NpcTask.RESCUE_GATHER && navLad[i] === null && moveIntent[i] === 0) {
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        s.actor.facing = Facing.RIGHT; s.actor.curRow = 0; s.actor.curCol = Facing.RIGHT;
        continue;
      }

      if (s.task === NpcTask.HAUL_CARGO && (s.cargoActionStage === 1 || s.cargoActionStage === 3)) {
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        s.actor.facing = Facing.FRONT; s.actor.curRow = 5; s.actor.curCol = s.cargoActionStage === 1 ? 0 : 1;
        continue;
      }
      if (s.task === NpcTask.LAUNCH_FLARE && navLad[i] === null && moveIntent[i] === 0) {
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        s.actor.facing = Facing.FRONT; s.actor.curRow = 0; s.actor.curCol = 0;
        continue;
      }

      const sameDeckAsCap = Math.abs(s.actor.y - captain.y) <= 44;
      const distCapX = Math.abs(s.actor.x - captain.x);
      const headingIntoCap = (moveIntent[i] > 0 && captain.x > s.actor.x) || (moveIntent[i] < 0 && captain.x < s.actor.x);

      if (![NpcTask.SEEK_CAPTAIN, NpcTask.LEAD_CAPTAIN, NpcTask.DELIVER_BLUEPRINT, NpcTask.FETCH_BLUEPRINT, NpcTask.RESCUE_GATHER].includes(s.task) &&
          sameDeckAsCap && distCapX <= TWO_HANDS_DIST) {
        const capActiveHere = captainWalking || this.captainIdleTimer < 0.65;
        if (capActiveHere && (captainWalking || headingIntoCap || distCapX <= 52)) {
          s.yieldingToCaptain = true; s.stuckTimer = 0;
          s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
          SoldierCrowd.applyFrontYieldPose(s, dt);
          continue;
        }
      }

      if (s.yieldingToId >= 0) {
        s.yieldingToSoldier = true;
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        SoldierCrowd.applyFrontYieldPose(s, dt);
        continue;
      }

      const ladderOccupied = captainClimbing || (this.activeClimberIdx >= 0 && this.activeClimberIdx !== i);
      if (navLad[i] !== null && navClimbDir[i] !== 0) {
        const ladCx = navLad[i].rect.x + navLad[i].rect.w * 0.5;
        const distLad = Math.abs(s.actor.x - ladCx);
        if (ladderOccupied) {
          if (distLad <= 54) {
            s.waitingForLadder = true;
            s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
            SoldierCrowd.applyFrontYieldPose(s, dt);
            continue;
          }
        } else if (s.actor.activeLadder === navLad[i] && distLad <= 18) {
          if (captain.activeLadder === navLad[i] && distCapX <= TWO_HANDS_DIST && sameDeckAsCap) {
            s.waitingForLadder = true;
            s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
            SoldierCrowd.applyFrontYieldPose(s, dt);
            continue;
          }
          this.activeClimberIdx = i;
          s.activeClimbDir = navClimbDir[i];
          s.retreatingOnLadder = false;
          if (s.activeClimbDir < 0) inp.up = true; else inp.down = true;
          s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
          continue;
        }
      }

      if ((s.task === NpcTask.FETCH_TOOL || s.task === NpcTask.FETCH_BLUEPRINT) && navLad[i] === null && moveIntent[i] === 0) {
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        SoldierCrowd.applyBackWorkPose(s, s.toolFetchTimer);
        continue;
      }

      if (s.task === NpcTask.WORK_REPAIR && s.assignedFailIdx >= 0 && s.assignedFailIdx < this.failures.length) {
        const fn = this.failures[s.assignedFailIdx];
        s.workTimer += dt;
        const helpedCnt = this.countHelpedAssisted();
        const baseRate = 0.55;
        const rate = baseRate * s.personalSpeedMult * this.guidanceGlobalMult;
        const capPct = (fn.helpOwner >= 0 && fn.rejectedByCaptain && !fn.helpedByCaptain) ? 70 : 100;
        fn.progress = Math.min(capPct, fn.progress + rate * dt);

        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        SoldierCrowd.applyBackWorkPose(s, s.workTimer);
        if (fn.progress >= 99.9 || s.workTimer >= 22 || (fn.rejectedByCaptain && fn.progress >= 69.9)) {
          s.hasTool = false;
          this.startWorkCycle(s);
        }
        continue;
      }

      if (s.task === NpcTask.WAIT_SOLVE || (s.task === NpcTask.LEAD_CAPTAIN && navLad[i] === null && moveIntent[i] === 0) ||
          (s.task === NpcTask.DELIVER_BLUEPRINT && navLad[i] === null && moveIntent[i] === 0) ||
          (s.task === NpcTask.SEEK_CAPTAIN && navLad[i] === null && moveIntent[i] === 0)) {
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        s.actor.facing = captain.x >= s.actor.x ? Facing.RIGHT : Facing.LEFT;
        s.actor.curRow = 0; s.actor.curCol = s.actor.facing;
        continue;
      }

      if (moveIntent[i] > 0) inp.right = true;
      else if (moveIntent[i] < 0) inp.left = true;
      else if (s.task === NpcTask.STANDBY_PATROL && s.pauseTimer > 0) {
        s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);
        SoldierCrowd.applyFrontYieldPose(s, dt);
        continue;
      }

      s.actor.update(dt, inp, map, npcClimbSpd, npcWalkSpd);

      if (moveIntent[i] !== 0 && !s.actor.climbing && !s.waitingForLadder && !s.yieldingToCaptain && !s.yieldingToSoldier) {
        if (Math.abs(s.actor.x - s.stuckCheckX) >= 6) {
          s.stuckCheckX = s.actor.x; s.stuckTimer = 0;
        } else {
          s.stuckTimer += dt;
          if (s.stuckTimer >= 2.2) {
            s.stuckTimer = 0; s.stuckCheckX = s.actor.x;
            if (s.task === NpcTask.STANDBY_PATROL) SoldierCrowd.pickStandbyPatrolGoal(s, captain.cockpitDoorUnlocked);
            else if (s.task === NpcTask.GO_WORK) this.startWorkCycle(s);
            else if (s.task === NpcTask.FETCH_TOOL) { s.hasTool = true; this.startWorkCycle(s); }
          }
        }
      } else {
        s.stuckTimer = 0; s.stuckCheckX = s.actor.x;
      }
    }
  }

  drawFailureFX(ctx, tilesetImg, uiTime, blackboxRevealed, thermal) {
    this.worldCargo.drawWorldAll(ctx);
    this.flareEffect.drawInWorld(ctx);

    const hx = 2132, hy = 892;
    ctx.fillStyle = rgba(54, 62, 52, 245); ctx.fillRect(hx, hy, 24, 34);
    strokeRect(ctx, hx, hy, 24, 34, 1, rgba(118, 128, 108, 255));
    const ember = thermal && thermal.fuelDepletedFreeze ? rgba(112, 206, 255, 255)
      : (thermal && thermal.engaged ? (thermal.safeEndurance ? rgba(96, 212, 255, 255) : rgba(255, 138, 48, 255)) : rgba(84, 52, 42, 200));
    ctx.fillStyle = ember; ctx.beginPath(); ctx.arc(hx + 12, hy + 16, 6, 0, Math.PI * 2); ctx.fill();

    if (!blackboxRevealed) return;
    // Assign each solo failure a rich distinct FX mode:
    //  - 'smoke'     : billowing layered grey/charcoal smoke plumes on leaking/overheated units
    //  - 'long_wire' : long straight crackling electric arc along cable runs
    //  - 'circular'  : circular radial spark burst ring on junctions/relays/instruments
    const SMOKE_IDS = new Set(['FAIL_SOLO_01', 'FAIL_SOLO_08', 'FAIL_SOLO_09', 'FAIL_SOLO_12', 'FAIL_SOLO_14']);
    for (const f of this.failures) {
      if (f.helpOwner >= 0) continue;
      if (f.progress >= 99.9) {
        ctx.fillStyle = rgba(78, 224, 128, 190);
        ctx.fillRect(f.x - 10, f.tileTopY - 4, 20, 3);
        continue;
      }
      const rem = Math.max(0, Math.min(1, 1 - f.progress / 100)); // shrinks smoothly to 0 as NPC repairs
      if (tilesetImg && f.tileGid > 0) {
        const idx = f.tileGid - 1;
        ctx.drawImage(tilesetImg, (idx % 16) * 32, Math.floor(idx / 16) * 32, 32, 32, f.x - 16, f.tileTopY, 32, 32);
        if (f.category === 'WIRING' && f.y < 864) {
          ctx.drawImage(tilesetImg, (121 % 16) * 32, Math.floor(121 / 16) * 32, 32, 32, f.x - 16, f.tileTopY - 64, 32, 32);
        }
      }
      const p = f.sparkPhase + uiTime * 3.2;

      if (SMOKE_IDS.has(f.id)) {
        // Billowing layered rising smoke plume fading as NPC patches the leak
        for (let k = 0; k < 5; k++) {
          const life = ((p * 0.28 + k * 0.2) % 1);
          const sy = f.tileTopY + 18 - life * (44 + 16 * rem);
          const sx = f.x + Math.sin(p * 0.9 + k * 1.7) * (6 + life * 12) + life * 10;
          const rad = (5 + life * 14) * (0.45 + 0.55 * rem);
          const alpha = Math.floor((1 - life) * (135 * rem + 20));
          const shade = 48 + Math.floor(life * 52);
          ctx.fillStyle = rgba(shade, shade + 2, shade + 4, alpha);
          ctx.beginPath();
          ctx.arc(sx, sy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle hot ember core only while heavily damaged
        if (rem > 0.35 && Math.sin(p * 3.7) > 0.1) {
          ctx.fillStyle = rgba(232, 134, 54, Math.floor(140 * rem));
          ctx.beginPath(); ctx.arc(f.x, f.tileTopY + 16, 3.2 * rem, 0, Math.PI * 2); ctx.fill();
        }
      } else if (f.category === 'WIRING') {
        // Long straight crackling spark arc spanning along the wire run (52–74px)
        const span = (26 + 12 * rem);
        const isVert = f.y < 864;
        const x0 = isVert ? f.x : f.x - span;
        const y0 = isVert ? f.tileTopY - span * 0.7 : f.tileTopY + 15;
        const x1 = isVert ? f.x : f.x + span;
        const y1 = isVert ? f.tileTopY + span * 0.75 : f.tileTopY + 15;
        // Exposed torn copper wire base
        drawLine(ctx, x0, y0, x1, y1, 2, rgba(164, 122, 68, 220));
        if (Math.sin(p * 4.9) > -0.25 && rem > 0.05) {
          const segs = 7;
          ctx.save();
          ctx.strokeStyle = rgba(165, 240, 255, Math.floor(235 * rem));
          ctx.lineWidth = 1.8 * rem + 0.6;
          ctx.beginPath();
          for (let s = 0; s <= segs; s++) {
            const t = s / segs;
            const jitter = (s === 0 || s === segs) ? 0 : Math.sin(p * 17 + s * 4.3) * 4.8 * rem;
            const ax = x0 + (x1 - x0) * t + (isVert ? jitter : 0);
            const ay = y0 + (y1 - y0) * t + (isVert ? 0 : jitter);
            if (s === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
          }
          ctx.stroke();
          // Traveling bright straight spark bead
          const bt = (p * 0.9) % 1;
          ctx.fillStyle = rgba(255, 244, 170, Math.floor(250 * rem));
          ctx.beginPath();
          ctx.arc(x0 + (x1 - x0) * bt, y0 + (y1 - y0) * bt, 3.0 * rem + 0.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        // Circular radial spark burst for junction boxes, instruments & valves
        const cx = f.x, cy = f.tileTopY + 14;
        const burst = (p * 0.75) % 1;
        const ringR = (4 + burst * 18) * (0.4 + 0.6 * rem);
        if (rem > 0.05) {
          ctx.save();
          ctx.strokeStyle = rgba(255, 212, 110, Math.floor((1 - burst) * 210 * rem));
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();
          const rays = 8;
          for (let k = 0; k < rays; k++) {
            const ang = (k / rays) * Math.PI * 2 + Math.floor(p * 3) * 0.35;
            const r0 = ringR * 0.52;
            const r1 = ringR * 1.12;
            drawLine(ctx, cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0,
              cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1, 1.5,
              rgba(255, 232, 148, Math.floor((1 - burst * 0.8) * 235 * rem)));
          }
          ctx.fillStyle = rgba(255, 250, 210, Math.floor(240 * rem));
          ctx.beginPath(); ctx.arc(cx, cy, 2.5 * rem + 0.6, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      const bx = f.x - 12, by = f.tileTopY - 5;
      ctx.fillStyle = rgba(18, 22, 26, 210); ctx.fillRect(bx, by, 24, 4);
      ctx.fillStyle = (f.helpOwner >= 0 && !f.rejectedByCaptain) ? rgba(110, 215, 255, 245) : rgba(255, 186, 68, 240);
      ctx.fillRect(bx + 1, by + 1, Math.floor(22 * (f.progress / 100)), 2);
    }
  }

  draw(ctx, captain) {
    for (const s of this.soldiers) {
      const working = s.task === NpcTask.WORK_REPAIR && s.assignedFailIdx >= 0 && s.assignedFailIdx < this.failures.length;
      const fn = working ? this.failures[s.assignedFailIdx] : null;
      const isCrouch = working && fn && (fn.category === 'PLUMBING' || fn.y >= 864);
      const isOverhead = working && fn && !isCrouch;

      if (isCrouch) {
        // Dedicated bending-down / kneeling repair silhouette (low torso + bent legs + wrench arm)
        const bx = Math.round(s.actor.x);
        const by = Math.round(s.actor.y);
        const bob = Math.sin(s.workTimer * 6.5) * 1.8;
        const reach = Math.sin(s.workTimer * 9.0) * 3.0;
        ctx.fillStyle = 'rgba(0,0,0,0.44)';
        ctx.beginPath(); ctx.ellipse(bx, by - 1, 18, 4, 0, 0, Math.PI * 2); ctx.fill();
        // Bent kneeling boots & dark tactical trousers
        ctx.fillStyle = '#25292d';
        ctx.fillRect(bx - 12, by - 12, 11, 11); // kneeling rear knee/leg
        ctx.fillRect(bx + 1, by - 22, 8, 21);   // front bent calf/boot
        // Hunched forward torso
        ctx.fillStyle = '#363b40';
        ctx.beginPath();
        ctx.roundRect(bx - 13, by - 46 + bob, 24, 28, 5);
        ctx.fill();
        ctx.strokeStyle = '#1b1f22'; ctx.lineWidth = 1.5; ctx.stroke();
        // Vest webbing strap & pouch
        ctx.fillStyle = '#4e5446';
        ctx.fillRect(bx - 8, by - 36 + bob, 14, 10);
        // Helmet & visor angled downward toward pipe/wire
        ctx.fillStyle = '#2c3135';
        ctx.beginPath(); ctx.arc(bx + 3, by - 51 + bob, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b4b8b0';
        ctx.fillRect(bx + 6, by - 52 + bob, 5, 6); // skull mask facing down-forward
        // Arms reaching down toward floor failure with wrench/torch
        drawLine(ctx, bx + 4, by - 38 + bob, bx + 16 + reach, by - 22 + bob * 0.5, 6, '#3b4044');
        drawLine(ctx, bx + 16 + reach, by - 22, bx + 22 + reach, by - 16, 3, '#a8b098'); // tool
        if (Math.sin(s.workTimer * 18) > 0.3) {
          ctx.fillStyle = 'rgba(255, 224, 120, 0.92)';
          ctx.beginPath(); ctx.arc(bx + 23 + reach, by - 16, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (isOverhead) {
        // Dedicated arms-lifted-overhead wiring/instrument repair posture
        const bx = Math.round(s.actor.x);
        const by = Math.round(s.actor.y);
        const stretch = Math.sin(s.workTimer * 7.5) * 2.5;
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath(); ctx.ellipse(bx, by - 1, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
        // Straight standing legs
        ctx.fillStyle = '#25292d';
        ctx.fillRect(bx - 9, by - 34, 8, 33);
        ctx.fillRect(bx + 2, by - 34, 8, 33);
        // Back torso & harness
        ctx.fillStyle = '#363b40';
        ctx.fillRect(bx - 12, by - 66, 24, 34);
        ctx.strokeStyle = '#1b1f22'; ctx.lineWidth = 1.5; ctx.strokeRect(bx - 12, by - 66, 24, 34);
        ctx.fillStyle = '#4e5446';
        ctx.fillRect(bx - 9, by - 62, 18, 12);
        // Head tilted up looking at overhead conduit
        ctx.fillStyle = '#2c3135';
        ctx.beginPath(); ctx.arc(bx, by - 76, 9, 0, Math.PI * 2); ctx.fill();
        // Both arms lifted high overhead with tool
        drawLine(ctx, bx - 10, by - 62, bx - 13, by - 94 + stretch, 6, '#3b4044');
        drawLine(ctx, bx + 10, by - 62, bx + 12, by - 98 - stretch, 6, '#3b4044');
        drawLine(ctx, bx + 12, by - 98 - stretch, bx + 14, by - 106 - stretch, 3, '#b8c0a8');
        if (Math.sin(s.workTimer * 20) > 0.25) {
          ctx.fillStyle = 'rgba(170, 240, 255, 0.92)';
          ctx.beginPath(); ctx.arc(bx + 14, by - 106 - stretch, 3.0, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        s.actor.draw(ctx);
      }
      if (s.task === NpcTask.HAUL_CARGO && s.carryingCargoId >= 0) {
        const ci = this.worldCargo.items[s.carryingCargoId];
        let hOff = -1;
        if (s.cargoActionStage === 1) hOff = (1 - Math.max(0, Math.min(1, s.cargoStageTimer / 0.55))) * 74;
        else if (s.cargoActionStage === 2) hOff = 74 + Math.abs(Math.sin(s.actor.animTimer * 1.4)) * 3;
        else if (s.cargoActionStage === 3) hOff = Math.max(0, Math.min(1, s.cargoStageTimer / 0.45)) * 74;
        if (hOff >= 0) {
          const boxBotY = s.actor.y - hOff;
          drawLine(ctx, s.actor.x - 9, s.actor.y - 54, s.actor.x - 12, boxBotY + 2, 5, rgba(58, 62, 66, 255));
          drawLine(ctx, s.actor.x + 9, s.actor.y - 54, s.actor.x + 12, boxBotY + 2, 5, rgba(58, 62, 66, 255));
          WorldCargoSystem.drawShapeIcon(ctx, s.actor.x, boxBotY, ci, 1, 255);
        }
      } else if (s.task === NpcTask.LAUNCH_FLARE) {
        drawLine(ctx, s.actor.x, s.actor.y - 52, s.actor.x + 12, s.actor.y - 84, 5, rgba(226, 74, 58, 255));
      }

      if (s.holdingBlueprint) {
        const dir = s.actor.facing === Facing.LEFT ? -1 : 1;
        const sx = s.actor.x + dir * 12, sy = s.actor.y - 48;
        ctx.fillStyle = rgba(24, 132, 232, 245); ctx.fillRect(sx - 4, sy - 6, 8, 16);
        strokeRect(ctx, sx - 4, sy - 6, 8, 16, 1, rgba(186, 236, 255, 255));
        drawLine(ctx, sx - 3, sy - 1, sx + 3, sy - 1, 1, rgba(255, 255, 255, 255));
      }

      const bx = Math.round(s.actor.x);
      const by = Math.round(s.actor.y - 116);
      if (s.task === NpcTask.DELIVER_BLUEPRINT && s.holdingBlueprint) {
        ctx.fillStyle = rgba(10, 32, 62, 238); ctx.fillRect(bx - 76, by, 152, 18);
        strokeRect(ctx, bx - 76, by, 152, 18, 1, rgba(124, 214, 255, 255));
        drawPixelText(ctx, 'CAPTAIN, HAVE A LOOK!', bx - 68, by + 4, { r: 216, g: 246, b: 255 }, 1);
      } else if (s.task === NpcTask.SEEK_CAPTAIN) {
        ctx.fillStyle = rgba(14, 20, 28, 230); ctx.fillRect(bx - 80, by, 160, 18);
        strokeRect(ctx, bx - 80, by, 160, 18, 1, rgba(248, 204, 82, 255));
        drawPixelText(ctx, 'CAN YOU HELP ME CAPTAIN?', bx - 72, by + 4, { r: 255, g: 236, b: 150 }, 1);
      } else if (s.task === NpcTask.LEAD_CAPTAIN || s.task === NpcTask.WAIT_SOLVE) {
        const msg = s.task === NpcTask.WAIT_SOLVE ? 'HERE CAPTAIN! [ENTER]' : 'FOLLOW ME CAPTAIN!';
        ctx.fillStyle = rgba(12, 26, 20, 232); ctx.fillRect(bx - 74, by, 148, 18);
        strokeRect(ctx, bx - 74, by, 148, 18, 1, rgba(110, 236, 148, 255));
        drawPixelText(ctx, msg, bx - 66, by + 4, { r: 170, g: 255, b: 200 }, 1);
      } else if (s.task === NpcTask.RESCUE_GATHER && !captain.cockpitDoorUnlocked && captain.x < DOOR_SAFE_CAPTAIN_X) {
        ctx.fillStyle = rgba(42, 16, 16, 230); ctx.fillRect(bx - 50, by, 100, 16);
        strokeRect(ctx, bx - 50, by, 100, 16, 1, rgba(255, 110, 88, 255));
        drawPixelText(ctx, 'MOVE BEHIND CAP!', bx - 44, by + 3, { r: 255, g: 210, b: 180 }, 1);
      }
    }
  }
}
