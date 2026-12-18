// BLOCK 09 // EQUIPMENT ID: EQ_THERMAL_HEATER (2x1 Tiles = 64x32 px, Compact Lower Vent Duct Burner)
// DOMAIN: Gasoline Thermodynamic Combustion Purge & Spark Ignition Protocol (Stewart-Warner South Wind)
// IMPLEMENT PROBLEM HERE: Replace drawDefaultPortalBridge(...) inside updateAndDraw().
// ISOLATED WEB MODULE: Friend's Claude ONLY edits this file to implement Equipment #9.
import { PortalStatus, UI, drawDoorLockShell, drawDefaultPortalBridge } from './portal_api.js';

export class Block09 {
  constructor() {
    this.reset();
  }

  reset() {
    this.initialized = true;
  }

  updateAndDraw(ctx, g, input) {
    if (!this.initialized) this.reset();
    return drawDefaultPortalBridge(ctx, g, input, 'blocks/block_09.js', 'SOUTH WIND HEATER: SHUT FUEL SOLENOID, THROTTLE TO 15 INHG SMOKE PURGE, RELIGHT COIL');
  }
}
