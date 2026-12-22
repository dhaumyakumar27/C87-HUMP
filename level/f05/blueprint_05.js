// =====================================================================================
// # BLUEPRINT 05 // F05: 28.5V DC BUS, HOMELITE APU & 400HZ AUTOSYN (F05.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint05 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(5, 'HOMELITE HRU-28 APU / CARBON-PILE / CB01-08 LOAD SHED', [
      'STEP 1 [E08]: PULL CB06, CB07, CB08 (KEEP CB01-05 IN -> 65 A); START APU & CLOSE BUS SW.',
      'STEP 2 [E08]: DIAL CARBON-PILE SPRING TO 15.0 LB TO HOLD 28.50 V DC (27.5-29.5 V) & 400HZ.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
