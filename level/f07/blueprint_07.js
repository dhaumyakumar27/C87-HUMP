// =====================================================================================
// # BLUEPRINT 07 // F07: PITOT ICING, 10-PORT DE-ICER BOOT & PROP ALCOHOL (F07.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint07 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(7, 'AUX PITOT HEAT / 10-PORT BOOT DISTRIBUTOR / PROP ALCOHOL', [
      'STEP 1 [E12]: SELECT COPILOT_AUX + PITOT HEAT ON, IAS >= 140 MPH, RPM <= 1900, ALCOHOL 4 GPH.',
      'STEP 2 [E04]: OPEN OIL SEP DRAIN, SET BOOT 8.5 PSI (7-10) & CYCLE 40 S (33.3-53.3 S BY 2:00).',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
