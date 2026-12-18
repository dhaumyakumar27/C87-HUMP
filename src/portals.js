// =====================================================================================
// # PROBLEM & BLUEPRINT DISPATCHER (web/src/portals.js)
//   Routes the 10 core C-87 emergencies (F01..F10) and their 10 cyanotype SVG blueprints
//   without resetting active level state when the player leaves with [ESC] — enabling
//   solving all 10 emergencies in any sequence and even simultaneously.
// =====================================================================================

import { PortalStatus, drawWorldEquipmentRig } from '../blocks/portal_api.js';
import { Block01 } from '../blocks/block_01.js';
import { Block02 } from '../blocks/block_02.js';
import { Block03 } from '../blocks/block_03.js';
import { Block04 } from '../blocks/block_04.js';
import { Block05 } from '../blocks/block_05.js';
import { Block06 } from '../blocks/block_06.js';
import { Block07 } from '../blocks/block_07.js';
import { Block08 } from '../blocks/block_08.js';
import { Block09 } from '../blocks/block_09.js';
import { Block10 } from '../blocks/block_10.js';

import { BlueprintStatus } from '../blueprints/blueprint_api.js';
import { Blueprint01 } from '../blueprints/blueprint_01.js';
import { Blueprint02 } from '../blueprints/blueprint_02.js';
import { Blueprint03 } from '../blueprints/blueprint_03.js';
import { Blueprint04 } from '../blueprints/blueprint_04.js';
import { Blueprint05 } from '../blueprints/blueprint_05.js';
import { Blueprint06 } from '../blueprints/blueprint_06.js';
import { Blueprint07 } from '../blueprints/blueprint_07.js';
import { Blueprint08 } from '../blueprints/blueprint_08.js';
import { Blueprint09 } from '../blueprints/blueprint_09.js';
import { Blueprint10 } from '../blueprints/blueprint_10.js';

export { PortalStatus, BlueprintStatus, drawWorldEquipmentRig };

export class ProblemPortalDispatcher {
  constructor() {
    this.isOpen = false;
    this.ctx = { eqId: '', problemNumber: 1, title: '', domain: '', faultCode: '', dt: 1 / 60, elapsed: 0 };
    this.instances = [
      null,
      new Block01(), new Block02(), new Block03(), new Block04(), new Block05(),
      new Block06(), new Block07(), new Block08(), new Block09(), new Block10(),
    ];
  }

  // Full mission reset only when restarting the entire mission
  resetAll() {
    this.isOpen = false;
    for (let i = 1; i <= 10; i++) {
      if (this.instances[i] && typeof this.instances[i].reset === 'function') this.instances[i].reset();
    }
  }

  // Open station modal WITHOUT wiping in-progress READY/ACTIVE state
  open(eqId, problemNumber, label, domain, faultCode) {
    if (eqId === 'EQ_BLACKBOX' || problemNumber < 1 || problemNumber > 10) return false;
    this.ctx = { eqId, problemNumber, title: label, domain, faultCode, dt: 1 / 60, elapsed: 0 };
    this.isOpen = true;
    return true;
  }

  close() { this.isOpen = false; }

  phaseOf(problemNumber) {
    const inst = this.instances[problemNumber];
    return inst && inst.runner ? inst.runner.phase : 'READY';
  }

  stepBackground(dt, eqObjects, repairedIds, onSolved, onFailed) {
    for (let i = 1; i <= 10; i++) {
      const inst = this.instances[i];
      if (!inst || typeof inst.stepBackground !== 'function') continue;
      const prevPhase = inst.runner ? inst.runner.phase : 'READY';
      const prevFailT = inst.runner ? inst.runner.failT : 0;
      inst.stepBackground(dt);
      const nextPhase = inst.runner ? inst.runner.phase : 'READY';
      if (nextPhase === 'SOLVED' && prevPhase !== 'SOLVED') {
        const eo = eqObjects && eqObjects.find((o) => parseInt(o.prop('problem_num', '0'), 10) === i);
        if (eo && !repairedIds.has(eo.name)) onSolved(eo.name, i);
      } else if (inst.runner && inst.runner.failT > prevFailT + 1.0 && inst.runner.failMsg) {
        onFailed(i, inst.runner.failMsg);
      }
    }
  }

  updateAndDraw(canvasCtx, dt, input) {
    if (!this.isOpen) return PortalStatus.CANCELLED;
    this.ctx.dt = dt;
    this.ctx.elapsed += dt;
    const inst = this.instances[this.ctx.problemNumber];
    if (!inst) return PortalStatus.CANCELLED;
    return inst.updateAndDraw(canvasCtx, this.ctx, input);
  }
}

export class BlueprintPortalDispatcher {
  constructor() {
    this.isOpen = false;
    this.ctx = { eqId: '', problemNumber: 1, title: '', domain: '', faultCode: '', dt: 1 / 60, elapsed: 0 };
    this.instances = [
      null,
      new Blueprint01(), new Blueprint02(), new Blueprint03(), new Blueprint04(), new Blueprint05(),
      new Blueprint06(), new Blueprint07(), new Blueprint08(), new Blueprint09(), new Blueprint10(),
    ];
  }

  open(eqId, problemNumber, label, domain, faultCode) {
    if (eqId === 'EQ_BLACKBOX' || problemNumber < 1 || problemNumber > 10) return false;
    this.ctx = { eqId, problemNumber, title: label, domain, faultCode, dt: 1 / 60, elapsed: 0 };
    this.isOpen = true;
    const inst = this.instances[problemNumber];
    if (inst && typeof inst.reset === 'function') inst.reset();
    return true;
  }

  close() { this.isOpen = false; }

  updateAndDraw(canvasCtx, dt, input) {
    if (!this.isOpen) return BlueprintStatus.CLOSED;
    this.ctx.dt = dt;
    this.ctx.elapsed += dt;
    const inst = this.instances[this.ctx.problemNumber];
    if (!inst) return BlueprintStatus.CLOSED;
    return inst.updateAndDraw(canvasCtx, this.ctx, input);
  }
}
