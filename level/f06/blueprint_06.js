// =====================================================================================
// # BLUEPRINT 06 // F06: SUB-FLOOR FUEL FUMES, LEL PURGE & NPSH BOOSTER (F06.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint06 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(6, 'MARENG BILGE LEL / BC-375 INHIBIT / BELLY VENT & BOOSTER', [
      'STEP 1 [E10+E06]: ENABLE TX INHIBIT (<0:45) AND SHUT XFEED ISO VALVE.',
      'STEP 2 [E03+E12]: SET BELLY VENT 60% (50-75%) UNTIL LEL <= 0.35%, BOOSTER 10.7 PSI (CARB 16).',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
