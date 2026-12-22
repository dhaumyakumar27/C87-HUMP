// =====================================================================================
// # BLUEPRINT 04 // F04: SOUTH WIND 906-A HEATER CO PURGE & O2 BANKS (F04.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint04 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(4, 'STEWART-WARNER HEATER / 15" VENTURI PURGE / G-1 O2', [
      'STEP 1 [E12/E13+E09]: CUT HEATER, PURE_100 O2, DUMP VENT 100%, MAP 15" & SHUT O2 BANK A (<291.6).',
      'STEP 2 [E12]: ONCE CO <= 50 PPM, RETURN TO AUTO_MIX, VENT <= 5% AND MAP >= 32 INHG.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
