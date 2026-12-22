// =====================================================================================
// # BLUEPRINT 10 // F10: TYPE C-1 AFCE WHEATSTONE BRIDGE & TAIL CLUTCH (F10.svg + FX.svg)
// =====================================================================================
import { C87SvgBlueprintViewer } from '../blueprint_api.js';

export class Blueprint10 {
  constructor() {
    this.viewer = new C87SvgBlueprintViewer(10, 'HONEYWELL C-1 AUTOPILOT BRIDGE / VACUUM / TAIL CLUTCH', [
      'STEP 1 [E10]: RATIO 2.0 FIRST (ORDER CRITICAL!), THEN CENTER -600 OHM, SENS 5.0.',
      'STEP 2 [E11+E01]: VACUUM STBD_OK AT 4.00 INHG TO ERECT GYRO -> PULL CLUTCH ONCE T <= 300 LB.',
    ]);
  }
  reset() { this.viewer.reset(); }
  updateAndDraw(ctx, g, input) { return this.viewer.updateAndDraw(ctx, g, input); }
}
