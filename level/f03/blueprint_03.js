// =====================================================================================
// # BLUEPRINT 03 // F03: 1050 PSI HYDRAULIC & AIR BRAKE SCHEMATIC (F03.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint03 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(3, 'ENG #3 HYDRAULIC ACCUMULATOR, GEAR CRANK & EXPANDER BRAKE', [
      'STEP 1 [E07+E12]: SHUT ISO VALVE, SLOW IAS <= 128 MPH, HOLD GEAR CRANK TO 30 TURNS.',
      'STEP 2 [E12]: SELECT FLAPS 40, WOBBLE PUMP (~65 STROKES), AIR REG 287 PSI + ARM -> COMMIT.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
