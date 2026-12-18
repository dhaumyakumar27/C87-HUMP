// BLUEPRINT 09 // EQUIPMENT ID: EQ_THERMAL_HEATER (Stewart-Warner South Wind Combustion Blueprint)
// IMPLEMENT CUSTOM BLUEPRINT HERE: Replace drawDefaultBlueprintBridge(...) inside updateAndDraw().
// ISOLATED WEB BLUEPRINT: Friend's Claude ONLY edits this file to implement Blueprint #9.
import { BlueprintStatus, BlueprintUI, drawDefaultBlueprintBridge } from './blueprint_api.js';

export class Blueprint09 {
  constructor() {
    this.reset();
  }

  reset() {
    this.initialized = true;
  }

  updateAndDraw(ctx, g, input) {
    if (!this.initialized) this.reset();
    return drawDefaultBlueprintBridge(ctx, g, input, 'blueprints/blueprint_09.js', 'SOUTH WIND PROTOCOL: 1-FUEL SOLENOID OFF / 2-PURGE 15 INHG TO 0 PCT VAPOR / 3-IGNITE COIL / 4-RUN');
  }
}
