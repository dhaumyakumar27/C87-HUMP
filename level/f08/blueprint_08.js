// =====================================================================================
// # BLUEPRINT 08 // F08: ENGINE #1 FAILURE, VMC & 23E50 FEATHERING PUMP (F08.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint08 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(8, '23E50 HYDROMATIC FEATHER DOME / 4.0 GAL STANDPIPE / VMC', [
      'STEP 1 [E12]: TRIM RUDDER +23.4 DEG, IAS 130 MPH, BANK +2.0 DEG TOWARD LIVE ENGINES.',
      'STEP 2 [E11+E12]: MIX CUTOFF, RELIEF 700 PSI, PRESS FEATHER (<0:45) -> RE-TRIM RUDDER +14.2.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
