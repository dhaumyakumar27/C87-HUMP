// =====================================================================================
// # BLUEPRINT 01 // F01: CG SHIFT & OVERHEAD CROSS-FEED SCHEMATIC (F01.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint01 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(1, 'CARGO CG / ELEVATOR TRIM & MARENG CROSS-FEED', [
      'STEP 1 [E12]: SET ELEVATOR TRIM TO -2.5 (SAFE CO-PILOT HOLD -3.1..-1.9).',
      'STEP 2 [E06]: OPEN AFT+PORT+STBD VALVES, PUMP 390 GAL (195/195) -> RE-TRIM +0.2.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
