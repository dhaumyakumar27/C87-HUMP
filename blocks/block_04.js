// =====================================================================================
// # BLOCK 04 // F04: HEATER_SMOKE (Stewart-Warner 906-A CO Poisoning, 15" Purge & G-1 O2)
//   Portals: E12 Pedestal (Cutoff, A-12, Dump Vent, MAP) · E09 O2 Bank A · E13 Manual Nose Valve
//   Physics: Venturi dP = 0.48*(32-MAP), dCO = in - (Vdot/680)*CO, COHb O2-protection
//   Optimal Solve: Cut heater + PURE_100 + 100% vent + MAP 15" -> E09 ISO Bank A -> wait CO <= 50 -> AUTO_MIX, vent 0, MAP >= 32
// =====================================================================================
import { C87ConsoleRunner, drawLine, strokeRect, drawBoldText } from './portal_api.js';

const ventFlow = (map, vent) => { const dp = map < 32 ? 0.48 * (32 - map) : 0; return 0.25 * (vent / 100) * Math.sqrt((2 * dp) / 0.001065); };
const liters = (P) => 9 * 34.41 * ((P - 50) / 5.7) * (310.15 / 263.15);
const RATE = { PURE_100: 75, AUTO_MIX: 67.35, OFF: 0 };
const F = { OFF: 1, AUTO_MIX: 0.35, PURE_100: 0 };
const endurance = (s, mode = s.a12) => (RATE[mode] ? liters(s.bankP) / RATE[mode] : Infinity);

const DEF = {
  code: 'F04',
  short: 'NOSE HEATER CO LEAK: 1,600 PPM & O2 BANK A BLEEDING - PURGE CABIN',
  stations: ['E12 PEDESTAL', 'E09 O2 BANKS', 'E13 NOSE CAP'],
  brief: [
    'Stewart-Warner heater dumps CO (+125 ppm/s); crew COHb at 14% (30% blackout).',
    '1) E12: Cut heater fuel (needs CB04 or E13 manual crank), set A-12 PURE_100, vent 100%, MAP 15".',
    '2) E09: SHUT Bank A Iso Valve BEFORE pressure drops under 291.6 psi.',
    '3) After CO <= 50 ppm: switch back to AUTO_MIX, close vent (<= 5%) & MAP >= 32".',
  ],
  init: () => ({ co: 1600, heater: true, manual: 0, a12: 'AUTO_MIX', vent: 0, map: 36, cohb: 14, bankP: 315, bankIso: false, _t: 0 }),
  controls: [
    { id: 'cutoff', portal: 'E12 PEDESTAL', type: 'button', label: 'HEATER CUTOFF', get: (s) => !s.heater,
      enabled: (_, b) => b.power(4), why: 'CB04 OUT', press: (s) => { s.heater = false; }, onText: 'CUT', idleText: 'CUT FUEL' },
    { id: 'a12', portal: 'E12 PEDESTAL', type: 'select', label: 'A-12 REGULATOR', options: ['OFF', 'PURE_100', 'AUTO_MIX'], short: ['OFF', '100% O2', 'AUTO MIX'] },
    { id: 'vent', portal: 'E12 PEDESTAL', type: 'knob', label: 'CABIN DUMP VENT', min: 0, max: 100, step: 5, big: 25, unit: '%' },
    { id: 'map', portal: 'E12 PEDESTAL', type: 'slider', label: 'INBOARD MAP 2+3', min: 10, max: 42, step: 0.5, big: 5, decimals: 1, unit: 'IN' },
    { id: 'bankIso', portal: 'E09 O2 BANKS', type: 'toggle', label: 'O2 BANK A ISO', on: 'SHUT', off: 'OPEN' },
    { id: 'manual', portal: 'E13 NOSE CAP', type: 'crank', label: 'MANUAL VALVE', format: (v) => (v >= 1 ? 'SHUT' : Math.round(v * 100) + '%'),
      hold: (s, dt) => { if (!s.heater) return; s.manual = Math.min(1, s.manual + dt / 4); if (s.manual >= 1) s.heater = false; } },
  ],
  gauges: [
    { kind: 'dial', label: 'CO PPM', min: 0, max: 3000, get: (s) => s.co, text: (s) => Math.round(s.co) + '', arcs: [{ from: 0, to: 50, color: '#3c6' }, { from: 1000, to: 3000, color: '#d33' }] },
    { kind: 'dial', label: 'COHB %', min: 0, max: 40, get: (s) => s.cohb, text: (s) => s.cohb.toFixed(1) + '%', arcs: [{ from: 20, to: 30, color: '#e9b12b' }, { from: 30, to: 40, color: '#d33' }] },
    { kind: 'dial', label: 'BANK A PSI', min: 250, max: 330, get: (s) => s.bankP, text: (s) => s.bankP.toFixed(1), arcs: [{ from: 250, to: 291.6, color: '#d33' }] },
    { kind: 'readouts', label: 'PURGE / ENDUR', items: [
      { label: 'VENT FLOW', text: (s) => ventFlow(s.map, s.vent).toFixed(1) + ' FT3/S' },
      { label: 'AUTO ENDUR', text: (s) => endurance(s, 'AUTO_MIX').toFixed(0) + ' / 228M', color: (s) => (endurance(s, 'AUTO_MIX') >= 228 ? '#60e28e' : '#ff6e58') },
      { label: 'HEATER', text: (s) => (s.heater ? 'BURNING!' : 'SHUT'), color: (s) => (s.heater ? '#ff5c4e' : '#60e28e') },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    // Nose SW 906-A -> Cockpit Smoke Box -> Venturi Cheek Dump + G-1 Banks
    strokeRect(ctx, x + 10, y + 26, 62, 46, 2, s.heater ? '#ff5c4e' : '#60e28e');
    drawBoldText(ctx, 'SW 906', x + 16, y + 44, 10, 255, { r: 250, g: 208, b: 140 });
    drawLine(ctx, x + 72, y + 49, x + 122, y + 49, 2, s.heater ? '#ff6e58' : '#4e6068');
    strokeRect(ctx, x + 122, y + 18, 92, 66, 2, s.co <= 50 ? '#60e28e' : '#fad656');
    drawBoldText(ctx, `CO ${Math.round(s.co)}`, x + 132, y + 36, 11, 255, { r: 255, g: 224, b: 130 });
    const vf = ventFlow(s.map, s.vent);
    drawLine(ctx, x + 168, y + 84, x + 168, y + 114, 3, vf > 1 ? '#5ec8f0' : '#485258');
    drawBoldText(ctx, `OUT ${vf.toFixed(1)} cfs`, x + 124, y + 118, 10, 255, { r: 146, g: 224, b: 255 });
    strokeRect(ctx, x + 234, y + 18, 82, 66, 2, s.bankIso ? '#60e28e' : '#fad656');
    drawBoldText(ctx, `G-1 O2`, x + 248, y + 34, 10, 255, { r: 248, g: 224, b: 120 });
    drawBoldText(ctx, `${s.bankP.toFixed(0)} PSI`, x + 244, y + 54, 11, 255, { r: 180, g: 244, b: 210 });
  },
  step(s, dt, api) {
    s._t += dt;
    const inflow = s.heater ? 125 : 0;
    const vdot = ventFlow(s.map, s.vent);
    s.co = Math.max(0, s.co + (inflow - (vdot / 680) * s.co) * dt);
    s.cohb = Math.max(0, s.cohb + (5e-4 * F[s.a12] * s.co - 0.003 * s.cohb) * dt);
    if (!s.bankIso) s.bankP = Math.max(50, s.bankP - 0.75 * dt);
    if (s.cohb >= 30) api.lose('CO POISONING - CREW COHB >= 30%');
    api.warn('COHB TOWARD 30%', (s.cohb - 14) / 16);
    if (api.dwell('off', s.a12 === 'OFF', 15, 'A-12 OFF (HYPOXIA)', dt)) api.lose('HYPOXIA - O2 OFF');
    if (!s.bankIso) {
      if (s.bankP < 291.6) api.lose('O2 BANK A < 291.6 PSI');
      else api.warn('BANK A LEAK', (315 - s.bankP) / (315 - 291.6));
    }
    if (api.dwell('cool', s.map < 14, 10, 'MAP < 14" SHOCK COOL', dt)) api.lose('ENGINE SHOCK COOLING');
    if (s.heater) {
      if (s._t >= 90) api.lose('NOSE FIRE - HEATER STILL ON');
      else api.warn('HEATER FIRE IN', s._t / 90, 90 - s._t);
    }
  },
  won: (s) => !s.heater && s.bankIso && s.co <= 50 && s.a12 === 'AUTO_MIX' && s.vent <= 5 && s.map >= 32 && endurance(s, 'AUTO_MIX') >= 228,
};

export class Block04 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
