// =====================================================================================
// # BLOCK 07 // F07: ICING (Frozen Pitot Trap, 10-Port Boot Distributor & Prop Alcohol)
//   Portals: E12 Pedestal (Pitot, Heat, IAS, RPM, Alcohol) · E04 Dorsal Wingbox (Drain, Boot PSI, Cycle) · E13 Nose Probe
//   Physics: Iced Stall sqrt(2W/(rho0*S*1.8*(1-0.7*ice))), Centrifugal Imbalance F ~ RPM^2
//   Optimal Solve: AUX Pitot + HEAT + IAS >= 140, RPM <= 1900 + Alc 4.0 gph -> E04 Drain OPEN, 8.5 psi, 40s cycle (<= 2:00)
// =====================================================================================
import { C87ConsoleRunner, HMath, drawLine, strokeRect, drawBoldText } from '../level_api.js';

const W = 54000, RHO0 = 0.002377, S = 1048, MPH = 1.46667;
const stallOf = (ice) => Math.sqrt((2 * W) / (RHO0 * S * 1.8 * (1 - 0.7 * ice))) / MPH;
const imbalance = (rpm) => (1.2 / 32.174) * Math.pow(((2 * Math.PI * rpm) / 60) * (9 / 16), 2) * 3.5;

const DEF = {
  code: 'F07',
  short: 'PILOT PITOT FROZEN (STUCK 202 MPH), 0.5" WING ICE & PROP #1 VIBRATING',
  stations: ['E12 PEDESTAL', 'E04 DORSAL', 'E13 NOSE PROBE'],
  brief: [
    'Pilot Pitot iced over (ASI stuck false high 202 mph while stalling at 131 mph).',
    '1) E12: Select AUX Pitot + HEAT ON (needs CB03), raise IAS >= 140, cut RPM <= 1950, Alcohol ~4 gph.',
    '2) E04: Open OIL SEP DRAIN, Boot Pressure 7-10 psi (8.5 opt), Cycle 34-53s (40s opt).',
    'First clean boot inflation cycle must finish within 2:00.',
  ],
  init: () => ({ pitot: 'PILOT', heat: false, iasCmd: 134, ias: 134, rpm: 2400, alc: 0, drain: false, boot: 0, cycle: 20, bootT: 0, cycles: 0, wingIce: 0.5, propIce: true, shed: 0, mount: 42, asi: 202.5, stall: stallOf(0.5), F: imbalance(2400), _t: 0 }),
  controls: [
    { id: 'pitot', portal: 'E12 PEDESTAL', type: 'select', label: 'PITOT SELECT', options: ['PILOT', 'COPILOT_AUX'], short: ['PILOT', 'AUX PROBE'] },
    { id: 'heat', portal: 'E12 PEDESTAL', type: 'toggle', label: 'PITOT HEAT AUX', on: 'HEAT ON', off: 'OFF', enabled: (_, b) => b.power(3), why: 'CB03 OUT' },
    { id: 'iasCmd', portal: 'E12 PEDESTAL', type: 'slider', label: 'IAS COMMAND', min: 100, max: 180, step: 1, big: 5, unit: 'MPH' },
    { id: 'rpm', portal: 'E12 PEDESTAL', type: 'knob', label: 'ENG #1 RPM', min: 1500, max: 2400, step: 25, big: 100, decimals: 0 },
    { id: 'alc', portal: 'E12 PEDESTAL', type: 'knob', label: 'PROP 1 ALCOHOL', min: 0, max: 5, step: 0.2, big: 1, decimals: 1, unit: 'GPH' },
    { id: 'drain', portal: 'E04 DORSAL', type: 'toggle', label: 'OIL SEP DRAIN', on: 'OPEN', off: 'SHUT' },
    { id: 'boot', portal: 'E04 DORSAL', type: 'knob', label: 'BOOT PRESSURE', min: 0, max: 15, step: 0.5, big: 2, decimals: 1, unit: 'PSI', enabled: (s) => s.drain, why: 'OPEN DRAIN' },
    { id: 'cycle', portal: 'E04 DORSAL', type: 'knob', label: 'BOOT CYCLE', min: 10, max: 70, step: 1, big: 5, decimals: 0, unit: 'S' },
  ],
  gauges: [
    { kind: 'dial', label: 'ASI MPH', min: 80, max: 260, get: (s) => s.asi, text: (s) => s.asi.toFixed(1), arcs: [{ from: 80, to: 131.2, color: '#d33' }] },
    { kind: 'dial', label: 'BOOT PSI', min: 0, max: 15, get: (s) => s.boot, text: (s) => s.boot.toFixed(1), arcs: [{ from: 7, to: 10, color: '#3c6' }, { from: 12, to: 15, color: '#d33' }] },
    { kind: 'bar', label: 'MOUNT LIFE', get: (s) => s.mount / 42, text: (s) => s.mount.toFixed(0) + 'S', color: '#fad656' },
    { kind: 'readouts', label: 'ICE & VIBRATION', items: [
      { label: 'PROP VIB', text: (s) => Math.round(s.F) + ' LBF', color: (s) => (s.F <= 1800 ? '#60e28e' : '#ff6e58') },
      { label: 'PROP ICE', text: (s) => (s.propIce ? `ON ${Math.round(s.shed * 100)}%` : 'SHED'), color: (s) => (s.propIce ? '#ff7a58' : '#60e28e') },
      { label: 'BOOT CYCLES', text: (s) => `${s.cycles} (ICE ${s.wingIce.toFixed(2)}")` },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    // Wing leading edge boot + pitot mast + prop spinner slinger
    strokeRect(ctx, x + 14, y + 18, 178, 52, 2, s.wingIce <= 0.1 ? '#60e28e' : '#5ec8f0');
    drawBoldText(ctx, `DAVIS WING ICE: ${s.wingIce.toFixed(2)}"`, x + 24, y + 36, 10, 255, { r: 170, g: 236, b: 255 });
    drawBoldText(ctx, `CYCLE ${s.bootT.toFixed(0)} / ${s.cycle}s`, x + 24, y + 52, 10, 255, { r: 244, g: 224, b: 140 });
    strokeRect(ctx, x + 14, y + 84, 140, 48, 2, s.pitot === 'COPILOT_AUX' && s.heat ? '#60e28e' : '#ff6e58');
    drawBoldText(ctx, s.pitot === 'COPILOT_AUX' ? 'AUX PITOT' : 'PILOT FROZE', x + 22, y + 102, 10, 255, { r: 250, g: 214, b: 118 });
    strokeRect(ctx, x + 174, y + 84, 134, 48, 2, !s.propIce ? '#60e28e' : '#e09a40');
    drawBoldText(ctx, `ALC ${s.alc.toFixed(1)} GPH`, x + 182, y + 102, 10, 255, { r: 180, g: 244, b: 210 });
  },
  step(s, dt, api) {
    s._t += dt;
    const aux = s.pitot === 'COPILOT_AUX' && s.heat && api.power(3);
    if (aux) s.ias += HMath.clamp(s.iasCmd - s.ias, -2.5 * dt, 2.5 * dt); else s.ias -= 0.08 * dt;
    s.asi = aux ? s.ias : 202.5;
    const boots = s.drain && s.boot >= 5;
    if (boots) { s.bootT += dt; if (s.bootT >= s.cycle) { s.bootT = 0; s.cycles++; } }
    if (s.cycles >= 1) s.wingIce = 0.075 + Math.max(0, s.cycle - 53.3) * 0.0075;
    s.stall = stallOf(s.wingIce);
    if (s.propIce && s.alc > 0) { s.shed += dt / Math.max(20, 90 / s.alc); if (s.shed >= 1) { s.propIce = false; api.flash('PROP #1 ICE SHED'); } }
    s.F = s.propIce ? imbalance(s.rpm) : 0;
    if (s.F > 1800) s.mount = Math.max(0, s.mount - dt * Math.pow(s.F / 1800, 2));

    if (api.dwell('stall', s.ias <= s.stall, 3, 'ICED WING STALL', dt)) api.lose('ICED DAVIS WING STALL');
    api.warn('STALL MARGIN', 1 - (s.ias - s.stall) / 8);
    if (s.mount <= 0) api.lose('ENGINE #1 MOUNT TORE FREE');
    else if (s.F > 1800) api.warn('ENG MOUNT LIFE', 1 - s.mount / 42, s.mount);
    if (api.dwell('rupture', s.boot >= 12, 3, 'BOOT >= 12 PSI', dt)) api.lose('DE-ICER BOOT RUPTURED');
    if (api.dwell('bridge', boots && s.cycle < 33.3, 18, 'ICE BRIDGING < 33.3S', dt)) api.lose('ICE BRIDGING FORMED');
    if (s.cycles === 0) { if (s._t >= 120) api.lose('NO BOOT CYCLE IN 2:00'); else api.warn('FIRST BOOT DUE', s._t / 120, 120 - s._t); }
  },
  won: (s, b) => s.pitot === 'COPILOT_AUX' && s.heat && b.power(3) && !s.propIce && s.cycles >= 1 && s.boot >= 7 && s.boot <= 10 && s.cycle >= 33.3 && s.cycle <= 53.3 && s.ias >= 140 && s.F <= 1800,
};

export class Block07 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
