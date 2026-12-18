// =====================================================================================
// # BLOCK 01 // F01: CG_SHIFT (Cargo Slide, Overhead Cross-Feed & Elevator Trim)
//   Portals: E12 Pedestal · E06 Overhead Manifold · E02 Aft Mareng Bladder (View)
//   Physics: X_CG = [W*4.1425 + 2500*1.80 - 6.0*(Vp+Vs)*1.75] / W, W = 54,000 lb
//   Optimal Solve: Trim -2.5 -> open AFT + PORT + STBD + RUN pump (390 gal) -> Trim +0.2
// =====================================================================================
import { PortalStatus, UI, C87ConsoleRunner, drawLine, strokeRect, drawBoldText } from './portal_api.js';

// === PHYSICS & STATIC MOMENT EQUATIONS ===
const W = 54000;
const xcg = (s) => (W * 4.1425 + 2500 * 1.8 - 6.0 * (s.vP + s.vS) * 1.75) / W;
const mac = (s) => ((xcg(s) - 3.7) / 1.5) * 100;
const trimReq = (s) => 0.2 + (mac(s) - 30) * -0.5336;
const SAFE_LO = -3.1, SAFE_HI = -1.9;

const DEF = {
  code: 'F01',
  short: '2,500 LB CARGO SLID AFT (35.06% MAC) - NOSE PITCHING UP',
  stations: ['E12 PEDESTAL', 'E06 MANIFOLD', 'E02 BLADDER'],
  brief: [
    '2,500 lb cargo shifted aft (STA 4.10 -> 5.90): CG at 35.06% MAC.',
    '1) At E12 PEDESTAL: Trim nose down into [-3.1..-1.9] (answer: -2.5).',
    '2) At E06 MANIFOLD: Open AFT + PORT + STBD valves & run pump for ~390 gal.',
    '3) Return to E12: Stop pump & re-trim to +0.2 (20-32% MAC, imb <= 25 gal).',
  ],
  init: () => ({ trim: 0.5, vP: 0, vS: 0, aft: 520, valveP: false, valveS: false, valveAft: false, pump: false, ias: 145 }),
  controls: [
    { id: 'trim', portal: 'E12 PEDESTAL', type: 'wheel', label: 'ELEVATOR TRIM', min: -10, max: 10, step: 0.1, big: 1.0, decimals: 1, signed: true, unit: 'U' },
    { id: 'valveAft', portal: 'E06 MANIFOLD', type: 'toggle', label: 'VALVE AFT AUX', on: 'OPEN', off: 'SHUT' },
    { id: 'valveP', portal: 'E06 MANIFOLD', type: 'toggle', label: 'VALVE PORT MAIN', on: 'OPEN', off: 'SHUT' },
    { id: 'valveS', portal: 'E06 MANIFOLD', type: 'toggle', label: 'VALVE STBD MAIN', on: 'OPEN', off: 'SHUT' },
    { id: 'pump', portal: 'E06 MANIFOLD', type: 'toggle', label: 'XFEED PUMP 3G/S', on: 'RUN', off: 'OFF', enabled: (s) => s.valveAft, why: 'OPEN AFT AUX' },
  ],
  gauges: [
    { kind: 'dial', label: 'IAS MPH', min: 80, max: 320, get: (s) => s.ias, text: (s) => s.ias.toFixed(1),
      arcs: [{ from: 80, to: 105.8, color: '#d33' }, { from: 106, to: 285, color: '#3c6' }] },
    { kind: 'dial', label: 'CG % MAC', min: 15, max: 40, get: (s) => mac(s), text: (s) => mac(s).toFixed(2) + '%',
      arcs: [{ from: 20, to: 32, color: '#3c6' }, { from: 32, to: 40, color: '#d33' }] },
    { kind: 'bar', label: 'PORT WING', get: (s) => s.vP / 240, text: (s) => s.vP.toFixed(0) + 'G', marks: [{ at: 220 / 240, color: '#d33' }] },
    { kind: 'bar', label: 'STBD WING', get: (s) => s.vS / 240, text: (s) => s.vS.toFixed(0) + 'G', marks: [{ at: 220 / 240, color: '#d33' }] },
    { kind: 'readouts', label: 'BALANCE / TRIM', items: [
      { label: 'REQ TRIM', text: (s) => (trimReq(s) > 0 ? '+' : '') + trimReq(s).toFixed(1) },
      { label: 'TRIM NOW', text: (s) => (s.trim > 0 ? '+' : '') + s.trim.toFixed(1), color: (s) => (Math.abs(s.trim - trimReq(s)) <= 0.6 ? '#60e28e' : '#ff7a58') },
      { label: 'YOKE', text: (s) => (s.pump && s.trim >= SAFE_LO && s.trim <= SAFE_HI ? 'CO-PILOT HOLD' : 'PILOT FREE') },
    ] },
  ],
  // === C-87 STRUCTURAL SCHEMATIC: MARENG BLADDER -> WING XFEED + TRIM TAB ===
  drawSchematic(ctx, s, x, y, w, h) {
    drawLine(ctx, x + 10, y + h * 0.52, x + w - 10, y + h * 0.52, 2, '#4e7ea6');
    const cgNorm = Math.max(0, Math.min(1, (mac(s) - 18) / 22));
    const cgX = x + 36 + (w - 72) * (1 - cgNorm);
    // Wing tank box + Aft bladder
    strokeRect(ctx, x + 16, y + 26, 68, 42, 2, '#5ec8f0');
    drawBoldText(ctx, `AFT ${s.aft.toFixed(0)}G`, x + 22, y + 40, 11, 255, { r: 248, g: 214, b: 100 });
    strokeRect(ctx, x + w - 104, y + 22, 86, 48, 2, s.vP > 220 || s.vS > 220 ? '#ff5c4e' : '#60e28e');
    drawBoldText(ctx, `WING ${(s.vP + s.vS).toFixed(0)}G`, x + w - 98, y + 38, 11, 255, { r: 156, g: 240, b: 196 });
    // Fuel line pipe (glows amber while pumping)
    drawLine(ctx, x + 86, y + 47, x + w - 106, y + 47, 3, s.pump ? '#fad656' : '#586c7c');
    // CG datum marker vs Neutral Point line (34.5% MAC)
    const npX = x + 36 + (w - 72) * (1 - (34.5 - 18) / 22);
    drawLine(ctx, npX, y + h * 0.65, npX, y + h - 18, 2, '#ff5c4e');
    drawBoldText(ctx, 'NP 34.5', npX - 18, y + h - 14, 10, 255, { r: 255, g: 120, b: 100 });
    ctx.fillStyle = mac(s) > 32 ? '#ff6e58' : '#60e28e';
    ctx.beginPath(); ctx.arc(cgX, y + h * 0.78, 7, 0, 7); ctx.fill();
    drawBoldText(ctx, `CG ${mac(s).toFixed(1)}%`, cgX - 24, y + h * 0.64, 10, 255, { r: 244, g: 238, b: 200 });
  },
  step(s, dt, api) {
    if (s.pump && !s.valveAft) s.pump = false;
    const open = (s.valveP ? 1 : 0) + (s.valveS ? 1 : 0);
    if (s.pump && open) {
      const flow = Math.min(3.0 * dt, s.aft);
      if (s.valveP) s.vP += flow / open;
      if (s.valveS) s.vS += flow / open;
      s.aft -= flow;
      if (s.aft <= 0) { s.pump = false; api.flash('AFT BLADDER EMPTY - PUMP STOPPED'); }
    }
    const diff = s.trim - trimReq(s);
    const yokeHeld = s.pump && s.trim >= SAFE_LO && s.trim <= SAFE_HI;
    if (!yokeHeld) {
      if (diff > 0.6) s.ias -= 1.62 * dt;
      else if (diff < -0.6) s.ias += 2.5 * Math.abs(diff) * dt;
      else s.ias += Math.max(-0.8, Math.min(0.8, 145 - s.ias)) * dt;
    }
    if (s.ias <= 105.8) api.lose('CLEAN STALL - IAS FELL TO 105.8 MPH');
    api.warn('STALL MARGIN', (125 - s.ias) / (125 - 105.8));
    if (api.dwell('ovs', s.ias >= 285, 3, 'OVERSPEED >= 285 MPH', dt)) api.lose('OVERSPEED BREAKUP');
    if (api.dwell('dive', s.trim < -4.5, 3, 'TRIM < -4.5 REDLINE', dt)) api.lose('DIVE REDLINE EXCEEDED');
    s._t = (s._t || 0) + dt;
    if (mac(s) > 32) {
      if (s._t >= 180) api.lose('ROTOR DIVERGENCE - CG AFT AFTER 3:00');
      else api.warn('CG AFT DEADLINE 3:00', s._t / 180, Math.max(0, 180 - s._t));
    }
    if (s.vP > 220 || s.vS > 220) api.lose('WING ULLAGE OVERFLOW (> 220 GAL)');
  },
  won: (s) => !s.pump && mac(s) >= 20 && mac(s) <= 32 && s.vP <= 220 && s.vS <= 220 && Math.abs(s.vP - s.vS) <= 25 && s.trim >= 0 && s.trim <= 0.5 && s.ias >= 106 && s.ias <= 285,
};

export class Block01 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
