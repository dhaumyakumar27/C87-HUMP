// =====================================================================================
// # BLOCK 08 // F08: ASYM_FEATHER (Engine #1 Failure at MTOW, Vmc & 23E50 Feathering Pump)
//   Portals: E12 Pedestal (Rudder Trim, Bank, IAS) · E11 Overhead (Eng 1 Mix Cut, Relief, Feather Btn)
//   Physics: Vmc = 118*sqrt(N/77700), CTM(beta) vs Standpipe 4.0 gal Reserve (K = 6.2073)
//   Optimal Solve: Rudder +23.4, IAS 130, Bank +2 -> E11 Mix CUT, Relief 700, FEATHER -> reduce Rudder +14.2
// =====================================================================================
import { C87ConsoleRunner, HMath, drawLine, strokeRect, drawBoldText } from './portal_api.js';

const K = 6.2073;
const drag1 = (beta) => 1400 - ((HMath.clamp(beta, 22, 88) - 22) / 66) * 1310;
const nAsym = (beta) => (2800 + drag1(beta)) * 18.5;
const vmc = (beta) => 118 * Math.sqrt(nAsym(beta) / 77700);
const dReq = (beta, ias) => 23.4 * (nAsym(beta) / 77700) * Math.pow(122 / Math.max(85, ias), 2);
const ctm = (beta) => { const rpm = beta < 58 ? 2400 : (2400 * (88 - beta)) / 30; return 2898 * Math.pow(rpm / 2400, 2) * Math.sin(2 * HMath.rad(beta)) + 720; };

const DEF = {
  code: 'F08',
  short: 'ENGINE #1 DEAD 150 FT AGL (WINDMILLING) - VMC YAW & FEATHER BEFORE 0:45',
  stations: ['E12 PEDESTAL', 'E11 OVERHEAD'],
  brief: [
    'Engine #1 quit at 58,000 lb (150 ft AGL). Windmilling drag creates 77,700 ft-lb yaw.',
    '1) E12: Trim Rudder right (+23.4), keep IAS >= 125 mph, Bank +2.0 deg into live engines.',
    '2) E11: Cut Eng #1 Mixture, set Relief 600-800 psi (700 opt), press FEATHER (~15s oil).',
    '3) IMPORTANT: Back rudder off to ~+14.2 deg (12.5..16) as blades feather or you over-yaw!',
  ],
  init: () => ({ mixCut: false, relief: 500, pumpOn: false, beta: 22, oil: 4.0, rudder: 18, bank: 0, bankAct: 0, iasCmd: 122, ias: 122, yaw: 0, _t: 0 }),
  controls: [
    { id: 'rudder', portal: 'E12 PEDESTAL', type: 'wheel', label: 'RUDDER TRIM DEG', min: -25, max: 25, step: 0.2, big: 2, decimals: 1, signed: true, unit: 'DEG' },
    { id: 'bank', portal: 'E12 PEDESTAL', type: 'knob', label: 'BANK ANGLE CMD', min: -10, max: 10, step: 0.5, big: 2, decimals: 1, signed: true, unit: 'DEG' },
    { id: 'iasCmd', portal: 'E12 PEDESTAL', type: 'slider', label: 'IAS COMMAND', min: 95, max: 150, step: 1, big: 5, unit: 'MPH' },
    { id: 'mixCut', portal: 'E11 OVERHEAD', type: 'toggle', label: 'ENG #1 MIXTURE', on: 'CUTOFF', off: 'RICH' },
    { id: 'relief', portal: 'E11 OVERHEAD', type: 'knob', label: 'FEATHER RELIEF', min: 400, max: 900, step: 10, big: 50, decimals: 0, unit: 'PSI' },
    { id: 'feather', portal: 'E11 OVERHEAD', type: 'button', label: 'PROP #1 FEATHER', color: '#c8352a', get: (s) => s.pumpOn || s.beta >= 88,
      enabled: (s) => s.mixCut, why: 'CUT MIXTURE', press: (s) => { if (s.beta < 88) s.pumpOn = !s.pumpOn; },
      valueText: (_, s) => (s.beta >= 88 ? 'FEATHERED' : s.pumpOn ? 'PUMPING' : 'PRESS FEATHER') },
  ],
  gauges: [
    { kind: 'dial', label: 'IAS MPH', min: 90, max: 160, get: (s) => s.ias, text: (s) => s.ias.toFixed(1), arcs: [{ from: 90, to: 97.1, color: '#d33' }] },
    { kind: 'bar', label: 'OIL STANDPIPE', get: (s) => s.oil / 4, text: (s) => s.oil.toFixed(2) + 'G', color: '#c9a25a' },
    { kind: 'readouts', label: 'VMC & YAW', items: [
      { label: 'VMC LIMIT', text: (s) => vmc(s.beta).toFixed(1) + ' MPH', color: (s) => (s.ias > vmc(s.beta) ? '#60e28e' : '#ff5c4e') },
      { label: 'REQ RUDDER', text: (s) => '+' + dReq(s.beta, s.ias).toFixed(1) + ' DEG' },
      { label: 'NET YAW', text: (s) => Math.round(s.yaw) + ' FT-LB', color: (s) => (Math.abs(s.yaw) > 18000 ? '#ff5c4e' : '#60e28e') },
    ] },
    { kind: 'readouts', label: '23E50 DOME', items: [
      { label: 'BLADE BETA', text: (s) => s.beta.toFixed(1) + ' / 88 DEG' },
      { label: 'PUMP TORQ', text: (s) => Math.round(K * s.relief) + ' FT-LB' },
      { label: 'CTM LOAD', text: (s) => Math.round(ctm(s.beta)) + ' FT-LB' },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    // 4-Engine asymmetry bar + Prop 1 blade pitch diagram
    drawLine(ctx, x + 20, y + 64, x + w - 20, y + 64, 5, '#68767e');
    drawLine(ctx, x + w * 0.5, y + 20, x + w * 0.5, y + 114, 5, '#8fa0aa');
    for (const [ex, dead] of [[x + 44, true], [x + 98, false], [x + w - 98, false], [x + w - 44, false]]) {
      ctx.fillStyle = dead ? (s.beta >= 88 ? '#60e28e' : '#ff5c4e') : '#5ec8f0';
      ctx.fillRect(ex - 8, y + 48, 16, 26);
    }
    drawBoldText(ctx, `BETA ${s.beta.toFixed(0)}°`, x + 22, y + 104, 11, 255, s.beta >= 88 ? { r: 96, g: 226, b: 142 } : { r: 255, g: 186, b: 88 });
    drawBoldText(ctx, `DRAG1 ${Math.round(drag1(s.beta))} LB`, x + w - 132, y + 104, 11, 255, { r: 170, g: 236, b: 255 });
  },
  step(s, dt, api) {
    s._t += dt;
    s.bankAct += HMath.clamp(s.bank - s.bankAct, -2 * dt, 2 * dt);
    if (s.pumpOn && s.beta < 88) {
      s.beta = Math.min(88, s.beta + Math.max(0, K * s.relief - ctm(s.beta)) * 0.009 * dt);
      s.oil = Math.max(0, s.oil - 0.2614 * dt);
      if (s.beta >= 88) { s.pumpOn = false; api.flash('PROP #1 FEATHERED - TRIM RUDDER BACK!'); }
    }
    const fea = s.beta >= 88;
    s.ias += (HMath.clamp(s.iasCmd - s.ias, -1.5, 1.5) - (fea ? 0 : 0.35)) * dt;
    s.yaw = nAsym(s.beta) * (1 - s.rudder / dReq(s.beta, s.ias));

    if (api.dwell('vmc', s.ias <= vmc(s.beta), 4, 'IAS <= VMC LIMIT', dt)) api.lose('VMC ROLL-YAW INVERSION');
    if (api.dwell('yaw', Math.abs(s.yaw) > 18000, 4, '|YAW| > 18K FT-LB', dt)) api.lose('UNCONTROLLED YAW');
    if (api.dwell('stall', s.ias <= 97.1, 3, 'MTOW STALL 97.1', dt)) api.lose('STALL AT MAX WEIGHT');
    if (!fea) { if (s._t >= 45) api.lose('TERRAIN IMPACT AT 0:45'); else api.warn('FEATHER BY 0:45', s._t / 45, 45 - s._t); }
    if (api.dwell('bank', s.bankAct <= -2 || s.bankAct >= 8, 4, 'BANK OUT OF -2..+8', dt)) api.lose('WINGTIP STRIKE');
    if (s.oil <= 0 && !fea) api.lose('STANDPIPE OIL DRY');
    if (api.dwell('relief', s.pumpOn && s.relief >= 850, 3, 'RELIEF >= 850 PSI', dt)) api.lose('FEATHER DOME SEAL BLOWN');
  },
  won: (s) => s.beta >= 88 && s.rudder >= 12.5 && s.rudder <= 16 && s.bankAct >= 1.5 && s.bankAct <= 5 && s.ias >= 125,
};

export class Block08 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
