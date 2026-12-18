// BLOCK 06 // EQUIPMENT ID: EQ_RADAR_DOME (2x2 Tiles = 64x64 px, Round Green Wall-Mounted Radar Unit)
// DOMAIN: RF Microwave Pulse Radar & Selsyn Azimuth Synchronization (SCR-717 S-Band 3000-3300 MHz)
// IMPLEMENT PROBLEM HERE: Replace drawDefaultPortalBridge(...) inside updateAndDraw().
// ISOLATED WEB MODULE: Friend's Claude ONLY edits this file to implement Equipment #6.
import { PortalStatus, UI, drawDoorLockShell, drawDefaultPortalBridge } from './portal_api.js';

export class Block06 {
  constructor() {
    this.reset();
  }

  reset() {
    this.initialized = true;
  }

  updateAndDraw(ctx, g, input) {
    if (!this.initialized) this.reset();
    return drawDefaultPortalBridge(ctx, g, input, 'blocks/block_06.js', 'SCR-717 S-BAND WALL RADAR: ENGAGE MAGNETRON T/R & PHASE-LOCK AZIMUTH BEAM AT 270 DEG');
  }
}
