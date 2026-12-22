// =====================================================================================
// # BLOCK 03 // F03: HYD_FAIL (Engine #3 Hyd Pump Loss, Accumulator, Gear Crank, Air Brake)
//   Portals: E07 Fwd Spar (Iso Valve + 120:1 Crank) · E12 Pedestal (Wobble, Flaps, Air Brake) · E01 Tail Accum
//   Physics: V_usable = 523.6*((P-500)/P)*0.7, Crank <= 110 ft-lb (IAS <= 128.6 mph)
//   Optimal Solve: Shut ISO -> slow IAS <= 128 -> Crank 30 turns -> 40 deg Flaps + 65 strokes -> 287 PSI + ARM -> COMMIT
// =====================================================================================
import { C87ConsoleRunner, HMath, drawLine, strokeRect, drawBoldText } from '../level_api.js';

const RHO0 = 0.002377, MPH = 1.46667;
const vUsable = (P) => (P > 500 ? 523.6 * ((P - 500) / P) * 0.7 : 0);
const stall = (flap) => 105.8 - 20.8 * (flap / 40);
const crankTorque = (ias) => { const v = ias * MPH; return (2880 + 0.5 * RHO0 * v * v * 63) / 50.4; };
const stopDist = (flap, air) => { const v = (115 - 20 * (flap / 40)) * MPH; return air > 0 ? (0.5 * (54000 / 32.174) * v * v) / (16.2 * air) : Infinity; };

const DEF = {
  code: 'F03',
  short: 'ENGINE #3 HYD LOST - ISOLATE ACCUMULATOR, CRANK GEAR & ARM AIR BRAKE',
  stations: ['E07 FWD SPAR', 'E12 PEDESTAL', 'E01 TAIL ACCUM'],
  brief: [
    'Approach to icy Kunming (mu 0.11). Eng #3 failed; accumulator bleeds 2.5 psi/s.',
    '1) E07: SHUT Hyd Iso Valve; slow below 128.6 mph at E12 before holding GEAR CRANK (30).',
    '2) E12: Select Flaps 40 deg, hold WOBBLE PUMP until 240 in3 (~65 strokes).',
    '3) E12: Set Air Reg ~287 psi (272..366), toggle ARMED, then press COMMIT APPROACH.',
  ],
  init: () => ({ P: 850, iso: false, pumped: 0, flapSel: 0, flap: 0, iasCmd: 155, ias: 155, air: 0, arm: false, turns: 0 }),
  controls: [
    { id: 'iso', portal: 'E07 FWD SPAR', type: 'toggle', label: 'HYD ISO VALVE #3', on: 'SHUT', off: 'OPEN' },
    { id: 'turns', portal: 'E07 FWD SPAR', type: 'crank', label: '120:1 GEAR CRANK', format: (v) => v.toFixed(1) + ' / 30',
      hold: (s, dt, api) => { if (s.turns >= 30) return; if (s.ias > 128.6) { api.lose('SHEAR PIN SNAPPED (> 128.6 MPH)'); return; } s.turns = Math.min(30, s.turns + 6.0 * dt); } },
    { id: 'wobble', portal: 'E12 PEDESTAL', type: 'button', label: 'WOBBLE PUMP', repeat: 5, color: '#c9a25a',
      get: (s) => s.pumped, press: (s) => { s.pumped += 4.5; }, valueText: (v) => Math.round(v / 1.5) + ' STRK' },
    { id: 'flapSel', portal: 'E12 PEDESTAL', type: 'select', label: 'FLAP SELECTOR', options: [0, 20, 40], short: ['0 DEG', '20 DEG', '40 DEG'] },
    { id: 'iasCmd', portal: 'E12 PEDESTAL', type: 'slider', label: 'IAS COMMAND', min: 85, max: 160, step: 1, big: 5, unit: 'MPH' },
    { id: 'air', portal: 'E12 PEDESTAL', type: 'knob', label: 'EMERG AIR REG', min: 0, max: 500, step: 1, big: 10, unit: 'PSI' },
    { id: 'arm', portal: 'E12 PEDESTAL', type: 'toggle', label: 'EMERG AIR ARM', on: 'ARMED', off: 'SAFE' },
    { id: 'commit', portal: 'E12 PEDESTAL', type: 'button', label: 'COMMIT APPROACH', color: '#2f9e57', get: () => false,
      press: (s, api) => {
        if (s.turns < 30) return api.lose('BELLY LANDING - GEAR NOT LOCKED');
        if (s.flap < 39.5) return api.lose('OVERRUN - FLAPS < 40 DEG');
        if (!s.arm) return api.lose('OVERRUN - AIR BRAKE NOT ARMED');
        if (s.air <= 271.8) return api.lose('RAVINE OVERRUN (AIR <= 271.8 PSI)');
        if (s.air >= 366.7) return api.lose('ICE SKID - WHEELS LOCKED (>= 366.7 PSI)');
        return api.win();
      } },
  ],
  gauges: [
    { kind: 'dial', label: 'ACCUM PSI', min: 0, max: 1000, get: (s) => s.P, text: (s) => s.P.toFixed(0), arcs: [{ from: 0, to: 500, color: '#d33' }] },
    { kind: 'dial', label: 'IAS MPH', min: 80, max: 170, get: (s) => s.ias, text: (s) => s.ias.toFixed(1), arcs: [{ from: 80, to: 105.8, color: '#d33' }, { from: 128.6, to: 170, color: '#e9b12b' }] },
    { kind: 'readouts', label: 'HYDRAULIC STATUS', items: [
      { label: 'FLUID', text: (s) => (vUsable(s.P) + s.pumped).toFixed(0) + ' / 240 IN3' },
      { label: 'FLAPS', text: (s) => s.flap.toFixed(1) + ' DEG' },
      { label: 'STOP DIST', text: (s) => (Number.isFinite(stopDist(s.flap, s.air)) ? Math.round(stopDist(s.flap, s.air)) + ' FT' : '---') },
    ] },
    { kind: 'lamps', label: 'GEAR / BRAKE', items: [
      { label: 'GEAR LOCKED', on: (s) => s.turns >= 30 },
      { label: 'PIN <= 110FTLB', on: (s) => crankTorque(s.ias) <= 110 },
      { label: 'AIR ARMED', on: (s) => s.arm, color: '#fad656' },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    // 10" Spherical Accumulator + Diaphragm + Flap Jack + Expander-Tube Drum
    ctx.strokeStyle = s.iso ? '#60e28e' : '#ff6e58'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x + 48, y + 48, 28, 0, 7); ctx.stroke();
    const fill = Math.max(0.1, Math.min(0.9, s.P / 1000));
    ctx.fillStyle = '#c83a30'; ctx.fillRect(x + 28, y + 48 - fill * 22, 40, fill * 22);
    drawBoldText(ctx, `${s.P.toFixed(0)} PSI`, x + 20, y + 92, 11, 255, { r: 244, g: 230, b: 140 });
    drawLine(ctx, x + 76, y + 48, x + 150, y + 48, 3, s.iso ? '#60e28e' : '#d33');
    // Gear leg extending down by turns/30
    const gExt = s.turns / 30;
    drawLine(ctx, x + 185, y + 20, x + 185 - (1 - gExt) * 32, y + 24 + gExt * 64, 4, gExt >= 1 ? '#60e28e' : '#fad656');
    ctx.fillStyle = '#181e22'; ctx.beginPath(); ctx.arc(x + 185 - (1 - gExt) * 32, y + 28 + gExt * 64, 11, 0, 7); ctx.fill();
    drawBoldText(ctx, `GEAR ${Math.round(gExt * 100)}%`, x + 152, y + 114, 10, 255, { r: 180, g: 232, b: 255 });
    // Expander-Tube brake block indicator
    strokeRect(ctx, x + 236, y + 28, 72, 46, 2, s.air >= 272 && s.air <= 366 ? '#60e28e' : '#e09a40');
    drawBoldText(ctx, `AIR ${s.air}`, x + 244, y + 45, 11, 255, { r: 250, g: 224, b: 130 });
  },
  step(s, dt, api) {
    if (!s.iso) s.P = Math.max(0, s.P - 2.5 * dt);
    const fluid = vUsable(s.P) + s.pumped;
    const target = Math.min(s.flapSel, 40 * Math.min(1, fluid / 240));
    s.flap += HMath.clamp(target - s.flap, -5 * dt, 5 * dt);
    s.ias += HMath.clamp(s.iasCmd - s.ias, -3.5 * dt, 3.5 * dt);
    if (api.dwell('stall', s.ias <= stall(s.flap), 3, 'STALL BUFFET', dt)) api.lose('STALL ON APPROACH');
    if (s.arm && s.air >= 400) api.lose('EXPANDER TUBE BURST (>= 400 PSI)');
    if (!s.iso) api.warn('ACCUMULATOR LEAK', (850 - s.P) / 350);
  },
  won: null, // Won explicitly via COMMIT APPROACH button
};

export class Block03 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
