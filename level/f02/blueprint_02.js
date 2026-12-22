// =====================================================================================
// # BLUEPRINT 02 // F02: B-22 TURBOSUPERCHARGER & WASTEGATE SCHEMATIC (F02.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint02 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(2, 'GE B-22 TURBO / TYPE B AMP / INTERCOOLER', [
      'STEP 1 [E12]: SET MIXTURE FULL_RICH AND INTERCOOLER SHUTTER TO 71% (CARB 75 F).',
      'STEP 2 [E05]: ISOLATE TYPE B BRIDGE (NEEDS CB02), THEN DIAL WASTEGATE TO 38.5 DEG.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
