// =====================================================================================
// # BLOCK 05 // F05: BUS_DROP (Homelite APU, Carbon-Pile Voltage Regulator & CB01-08 Bus)
//   Portals: E08 Lower Port APU & J-Box · E12 Flight Deck Telemetry
//   Live Cascade: Updates shared C87Bus.cb[0..4] + busPowered for F02, F04, F06, F07, F09, F10
//   Optimal Solve: Pull CB06-08 (keep CB01-05 = 65A) -> APU START -> BUS ON -> Spring 15.0 lb (28.5V)
// =====================================================================================
import { C87ConsoleRunner, C87Bus, drawLine, strokeRect, drawBoldText } from '../level_api.js';

const LOADS = [16, 22, 12, 6, 9, 32, 18, 33];
const NAMES = ['FUEL BOOST', '400HZ INV', 'PITOT HT', 'UV / A-12', 'NAV RADAR', 'HF TX', 'CARGO FAN', 'LIGHTS'];
const busLoad = (s) => s.cb.reduce((a, on, i) => a + (on ? LOADS[i] : 0), 0);
const rPile = (F, V) => 1.4 + 20 / Math.max(0.25, F - 0.0123115 * V * V);
const fieldI = (F, V) => V / (6 + rPile(F, V));
const vTarget = (F, V, Ibus) => 16.2 - 0.04 * Ibus + 5.96 * fieldI(F, V);

const cbControls = LOADS.map((amps, i) => ({
  id: 'cb' + (i + 1), portal: 'E08 APU & J-BOX', type: 'toggle', label: `CB0${i + 1} ${NAMES[i]}`, on: `IN (${amps}A)`, off: 'PULLED',
  get: (s) => s.cb[i], set: (s, v) => { s.cb[i] = v; },
}));

const DEF = {
  code: 'F05',
  short: 'ALL 4 GENERATORS OFFLINE - 148 A ON 22.2 AH BATTERY (APU MAX 70 A)',
  stations: ['E08 APU & J-BOX', 'E12 TELEMETRY'],
  brief: [
    'Cold 22.2 Ah battery drains rapidly at 148 A total bus load.',
    '1) Pull non-essential breakers CB06-08 (keep CB01-05 IN -> 65 A load).',
    '2) Press APU START, flip APU BUS SWITCH ON, dial PILE SPRING to 15.0 lb (27.5-29.5 V).',
    'NOTE: CB01-CB05 directly power F06, F02/F10, F07, F04 and F09 equipment!',
  ],
  init: () => ({ cb: [true, true, true, true, true, true, true, true], apu: false, busSw: false, spring: 10, V: 0, batt: 22.2, Ia: 0, Ibus: 148 }),
  controls: cbControls.concat([
    { id: 'apuStart', portal: 'E08 APU & J-BOX', type: 'button', label: 'HOMELITE APU', get: (s) => s.apu, press: (s) => { s.apu = true; }, onText: 'RUNNING', idleText: 'START APU' },
    { id: 'busSw', portal: 'E08 APU & J-BOX', type: 'toggle', label: 'APU BUS SWITCH', on: 'ON BUS', off: 'OFF', enabled: (s) => s.apu, why: 'START APU' },
    { id: 'spring', portal: 'E08 APU & J-BOX', type: 'knob', label: 'CARBON PILE SPRING', min: 8, max: 25, step: 0.1, big: 1, decimals: 1, unit: 'LB' },
  ]),
  gauges: [
    { kind: 'dial', label: 'BUS VOLTS', min: 0, max: 36, get: (s) => s.V, text: (s) => s.V.toFixed(2) + 'V', arcs: [{ from: 27.5, to: 29.5, color: '#3c6' }, { from: 30.5, to: 36, color: '#d33' }] },
    { kind: 'dial', label: 'APU AMPS', min: 0, max: 160, get: (s) => s.Ia, text: (s) => s.Ia.toFixed(1) + 'A', arcs: [{ from: 70, to: 160, color: '#d33' }] },
    { kind: 'bar', label: 'BATT AH', get: (s) => s.batt / 22.2, text: (s) => s.batt.toFixed(1), color: '#5ec8f0' },
    { kind: 'lamps', label: 'BUS & 400HZ', items: [
      { label: 'APU RUNNING', on: (s) => s.apu },
      { label: 'APU ON BUS', on: (s) => s.apu && s.busSw },
      { label: 'AUTOSYN 400HZ', on: (s) => s.apu && s.busSw && s.V >= 26.24 },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    strokeRect(ctx, x + 12, y + 26, 76, 48, 2, s.apu ? '#60e28e' : '#fad656');
    drawBoldText(ctx, 'HRU-28', x + 22, y + 40, 11, 255, { r: 244, g: 230, b: 140 });
    drawLine(ctx, x + 88, y + 50, x + 136, y + 50, 3, s.apu && s.busSw ? '#60e28e' : '#687478');
    // Carbon pile wafer stack
    strokeRect(ctx, x + 136, y + 22, 64, 56, 2, '#c9a25a');
    for (let k = 0; k < 6; k++) drawLine(ctx, x + 144 + k * 8, y + 30, x + 144 + k * 8, y + 70, 3, '#687882');
    drawBoldText(ctx, `${s.spring.toFixed(1)} LB`, x + 142, y + 84, 10, 255, { r: 255, g: 224, b: 130 });
    drawLine(ctx, x + 200, y + 50, x + 240, y + 50, 3, s.V >= 26.24 ? '#5ec8f0' : '#4a565c');
    strokeRect(ctx, x + 240, y + 24, 78, 52, 2, s.V >= 26.24 ? '#5ec8f0' : '#8a928a');
    drawBoldText(ctx, 'MG-149F', x + 248, y + 38, 10, 255, { r: 168, g: 236, b: 255 });
    drawBoldText(ctx, `${s.Ibus}A / 70A`, x + 18, y + 106, 11, 255, s.Ibus <= 70 ? { r: 104, g: 240, b: 148 } : { r: 255, g: 120, b: 100 });
  },
  step(s, dt, api) {
    s.Ibus = busLoad(s);
    const If = s.apu ? fieldI(s.spring, s.V) : 0;
    if (s.apu) {
      const Vt = vTarget(s.spring, s.V, s.busSw ? s.Ibus : 0);
      s.V += ((Vt - s.V) / 0.25) * Math.min(dt, 0.05);
    }
    s.Ia = s.apu ? (s.busSw ? s.Ibus : 0) + If : 0;
    if (!(s.apu && s.busSw)) s.batt = Math.max(0, s.batt - (s.Ibus / 3600) * dt);
    // Sync cross-system breaker states
    C87Bus.cb = [...s.cb];
    C87Bus.busPowered = s.batt > 0 || (s.apu && s.busSw);

    if (s.batt <= 0 && !(s.apu && s.busSw)) api.lose('BATTERY FLAT - TOTAL BLACKOUT');
    api.warn('BATTERY DRAIN', s.apu && s.busSw ? 0 : 1 - s.batt / 22.2);
    if (api.dwell('ia', s.Ia > 70, 15, 'APU OVERLOAD > 70 A', dt)) api.lose('APU GENERATOR BURNED OUT');
    if (api.dwell('ov', s.V >= 30.5, 45, 'OVERVOLTAGE >= 30.5 V', dt)) api.lose('OVERVOLTAGE FRIED AVIONICS');
    if (api.dwell('cb', s.cb.slice(0, 5).some((on) => !on), 12, 'CRITICAL BREAKER OUT', dt)) api.lose('CB01-05 OUT TOO LONG');
  },
  won: (s) => s.apu && s.busSw && s.cb.slice(0, 5).every(Boolean) && s.cb.slice(5).every((on) => !on) && s.V >= 27.5 && s.V <= 29.5,
};

export class Block05 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() {
    this.runner.reset(true);
    C87Bus.cb = [true, true, true, true, true, true, true, true];
    C87Bus.busPowered = true;
  }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
