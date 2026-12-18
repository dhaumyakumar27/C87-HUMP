// BLOCK 01 // EQUIPMENT ID: EQ_MECHANICAL_WINCH (3x3 Tiles = 96x96 px, Tail Cargo Hold)
// DOMAIN: Mechanical Gear Train, Ratchet Pawl & Cable Torque
// IMPLEMENT PROBLEM HERE: Replace drawDefaultPortalBridge(...) inside updateAndDraw().
// ISOLATED WEB MODULE: Friend's Claude ONLY edits this file to implement Equipment #1.
import { PortalStatus, UI, drawDoorLockShell, drawDefaultPortalBridge } from './portal_api.js';

export class Block01 {
  constructor() {
    this.reset();
  }

  reset() {
    this.initialized = true;
  }

  updateAndDraw(ctx, g, input) {
    if (!this.initialized) this.reset();
    return drawDefaultPortalBridge(ctx, g, input, 'blocks/block_01.js', 'STATION 4.0 HOIST WINCH: JAMMED RATCHET PAWL & 3:1 BRASS SPUR GEAR MESH');
  }
}
