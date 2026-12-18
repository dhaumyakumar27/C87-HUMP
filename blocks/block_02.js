// =====================================================================================
// # BLOCK 02 // F02: TURBO OVERBOOST (GE B-22 Turbo, Honeywell Type B Amp & Intercooler)
//   Portals: E05 Dorsal Wing Root (Isolate + Wastegate) · E12 Pedestal (Mixture + IC)
//   Physics: N = 6500 + 18000*cos(wg), P2 = 13.2 + 6.8*(N/10k)^2, Adiabatic Tout & BHP
//   Optimal Solve: E12 FULL_RICH, IC 71% -> E05 Isolate Bridge, Wastegate 38.5 deg
// =====================================================================================
import { C87ConsoleRunner, HMath, drawLine, strokeRect, drawBoldText } from './portal_api.js';

const T_AMB = 419.67, P1 = 13.2;
const turbN = (wg) => 6500 + 18000 * Math.cos(HMath.rad(wg));
const P2 = (n) => 13.2 + 6.8 * Math.pow(n / 1e4, 2);
const Tout = (p2) => T_AMB * (1 + (Math.pow(p2 / P1, 0.285714) - 1) / 0.65);
const TcarbR = (wg, ic) => { const to = Tout(P2(turbN(wg))); return to - (0.12 + 0.6 * ic / 100) * (to - T_AMB); };
const BHP = (wg, ic) => 1100 * (P2(turbN(wg)) / 42) * Math.sqrt(520 / TcarbR(wg, ic));

const sync = (s) => { s.n = turbN(s.wg); s.map = P2(s.n); s.tcF = TcarbR(s.wg, s.ic) - 459.67; s.bhp = BHP(s.wg, s.ic); return s; };

const DEF = {
  code: 'F02',
  short: 'TYPE B AMP SHORT SLAMMED WASTEGATE SHUT: 24,500 RPM, 54" MAP',
  stations: ['E05 WINGROOT', 'E12 PEDESTAL'],
  brief: [
    'Engine #2 at 21,000 ft (-40 F): amplifier short closed wastegate to 0 deg.',
    '1) At E12 PEDESTAL: Set Mixture FULL_RICH and Intercooler Shutter ~71%.',
    '2) At E05 WINGROOT: Isolate Type B Bridge (needs CB02 400Hz) & dial Wastegate 38.5 deg.',
    'Target: <= 21,300 RPM, CARB AIR 50-100 F (75 F opt), >= 1,020 BHP.',
  ],
  init: () => sync({ mix: 'AUTO_RICH', ic: 10, bridgeIso: false, wgCmd: 0, wg: 0 }),
  controls: [
    { id: 'bridgeIso', portal: 'E05 WINGROOT', type: 'toggle', label: 'BRIDGE ISOLATE 2', on: 'ISOLATED', off: 'LIVE' },
    { id: 'wgCmd', portal: 'E05 WINGROOT', type: 'knob', label: 'WASTEGATE ANGLE', min: 0, max: 60, step: 0.5, big: 5, decimals: 1, unit: 'DEG',
      enabled: (s, bus) => s.bridgeIso && bus.power(2), why: 'ISO + CB02' },
    { id: 'mix', portal: 'E12 PEDESTAL', type: 'select', label: 'ENG #2 MIXTURE', options: ['AUTO_RICH', 'FULL_RICH', 'AUTO_LEAN', 'IDLE_CUTOFF'], short: ['A-RICH', 'F-RICH', 'A-LEAN', 'CUTOFF'] },
    { id: 'ic', portal: 'E12 PEDESTAL', type: 'slider', label: 'INTERCOOLER %', min: 0, max: 100, step: 1, big: 10, unit: '%' },
  ],
  gauges: [
    { kind: 'dial', label: 'TURBO RPM', min: 0, max: 26000, get: (s) => s.n, text: (s) => Math.round(s.n).toLocaleString('en-US'),
      arcs: [{ from: 0, to: 21300, color: '#3c6' }, { from: 21300, to: 24000, color: '#e9b12b' }, { from: 24000, to: 26000, color: '#d33' }] },
    { kind: 'dial', label: 'MAP IN HG', min: 20, max: 60, get: (s) => s.map, text: (s) => s.map.toFixed(1) + '"', arcs: [{ from: 50, to: 60, color: '#d33' }] },
    { kind: 'dial', label: 'CARB AIR F', min: 0, max: 250, get: (s) => s.tcF, text: (s) => s.tcF.toFixed(0) + ' F',
      arcs: [{ from: 0, to: 50, color: '#5ec8f0' }, { from: 50, to: 100, color: '#3c6' }, { from: 100, to: 250, color: '#d33' }] },
    { kind: 'readouts', label: 'POWER & VALVE', items: [
      { label: 'BHP ENG 2', text: (s) => s.bhp.toFixed(0) + ' HP', color: (s) => (s.bhp >= 1020 ? '#60e28e' : '#ff6e58') },
      { label: 'WASTEGATE', text: (s) => s.wg.toFixed(1) + ' DEG' },
      { label: 'CB02 400HZ', text: (_, b) => (b.power(2) ? 'ONLINE' : 'OUT!'), color: (_, b) => (b.power(2) ? '#60e28e' : '#ff5c4e') },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    // R-1830 Exhaust -> B-22 Turbine Wheel -> Wastegate Bypass -> Intercooler Core
    strokeRect(ctx, x + 10, y + 20, 74, 48, 2, '#d88248');
    drawBoldText(ctx, 'R-1830', x + 22, y + 36, 11, 255, { r: 250, g: 204, b: 120 });
    drawLine(ctx, x + 84, y + 44, x + 130, y + 44, 3, '#ff6e48');
    ctx.strokeStyle = s.n >= 24000 ? '#ff4a3a' : '#fad656';
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + 152, y + 44, 20, 0, 7); ctx.stroke();
    drawBoldText(ctx, 'B-22', x + 138, y + 40, 10, 255, { r: 255, g: 238, b: 180 });
    // Wastegate dump angle line
    const wa = HMath.rad(s.wg);
    drawLine(ctx, x + 110, y + 44, x + 110 - Math.sin(wa) * 32, y + 84 + Math.cos(wa) * 20, 3, s.bridgeIso ? '#60e28e' : '#ff5c4e');
    drawBoldText(ctx, `WG ${s.wg.toFixed(0)}°`, x + 76, y + 104, 10, 255, { r: 168, g: 224, b: 255 });
    // Intercooler core
    strokeRect(ctx, x + 205, y + 18, 96, 56, 2, s.tcF > 100 ? '#ff6e58' : '#5ec8f0');
    drawBoldText(ctx, `IC ${s.ic}%`, x + 225, y + 34, 11, 255, { r: 168, g: 236, b: 255 });
    drawBoldText(ctx, `${s.tcF.toFixed(0)}°F`, x + 225, y + 52, 12, 255, { r: 250, g: 224, b: 120 });
  },
  step(s, dt, api) {
    if (s.mix === 'IDLE_CUTOFF') { api.lose('IDLE CUTOFF - ENGINE #2 STOPPED'); return; }
    if (s.bridgeIso && api.power(2)) s.wg += HMath.clamp(s.wgCmd - s.wg, -8 * dt, 8 * dt);
    sync(s);
    const burst = s.n >= 24000 ? 1 : s.n > 21300 ? 0.25 : 0;
    if (api.budget('burst', 35, burst, 'TURBINE BURST BUDGET', dt)) api.lose('TURBINE WHEEL BURST');
    const det = s.tcF > 100 ? (s.mix === 'FULL_RICH' ? 0.667 : s.mix === 'AUTO_LEAN' ? 1.5 : 1) : 0;
    if (api.budget('det', 60, det, 'DETONATION BUDGET', dt)) api.lose('CYLINDER DETONATION');
    if (api.dwell('ice', s.tcF < 50, 8, 'CARB ICING < 50 F', dt)) api.lose('CARBURETOR VENTURI ICING');
    if (api.dwell('pwr', s.bridgeIso && s.bhp < 1020, 10, 'UNDERPOWER < 1,020 BHP', dt)) api.lose('UNDERPOWER OVER RIDGE');
  },
  won: (s) => s.n <= 21300 && s.bhp >= 1020 && s.tcF >= 50 && s.tcF <= 100 && (s.mix === 'FULL_RICH' || s.mix === 'AUTO_RICH'),
};

export class Block02 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
