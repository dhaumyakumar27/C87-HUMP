// =====================================================================================
// # BLUEPRINT 09 // F09: ARCTIC ALTIMETRY, SCR-718 J-SCOPE & LORAN-A FIX (F09.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint09 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(9, 'SCR-718-C ALTIMETER / AN-APN-4B LORAN HYPERBOLIC FIX', [
      'STEP 1 [E10]: SET SCR-718 TO HIGH_50K, MATCH LORAN 2503.1 & 1536.8 US -> PLOT FIX (60, 80).',
      'STEP 2 [E12]: CLIMB ALT IND TO 21,000 FT (20,800-22,000) & STEER HDG 053.1 DEG BEFORE 6:00.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
