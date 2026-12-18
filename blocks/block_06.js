// =====================================================================================
// # BLOCK 06 // F06: FUEL_FUME (Sub-Floor Avgas LEL, Vapor Lock NPSH & Belly Vent Purge)
//   Portals: E10 Radio (TX Inhibit) · E06 Overhead (X-Feed Iso) · E03 Bilge (Belly Vent) · E12 Booster
//   Physics: Clausius-Clapeyron vapor pressure (5.51 psia at 89 F), LEL 1.40% Vol
//   Optimal Solve: Inhibit TX (before 0:45) -> Shut XFEED -> Belly Vent 60% -> Booster 10.7 PSI (Carb 16.0 psig)
// =====================================================================================
import { C87ConsoleRunner, drawLine, strokeRect, drawBoldText } from './portal_api.js';

const SRC = 0.01167, TX_AT = 45;

const DEF = {
  code: 'F06',
  short: 'AVGAS VAPOR 0.875% UNDER CARGO FLOOR (LEL 1.4%) - RADIO TX AT 0:45',
  stations: ['E10 RADIO DESK', 'E06 XFEED', 'E03 BILGE', 'E12 PEDESTAL'],
  brief: [
    'Leaking AN-818 fitting fills cargo bilge with explosive vapor; HF TX keys at 0:45.',
    '1) E10: Enable RADIO TX INHIBIT before 0:45.',
    '2) E06: SHUT XFEED ISO VALVE to cut vapor source in half.',
    '3) E03: Dial BELLY VENT to 50-75% (60% opt; >85% sparks!) until C <= 0.35%.',
    '4) E12: Raise BOOSTER RHEOSTAT to 9.7-11.7 psi (needs CB01) -> Carb 15-17 psig.',
  ],
  init: () => ({ C: 0.875, tx: false, xfeed: false, vent: 0, boost: 0, txDone: false, npsh: -3.46, pcarb: 5, _t: 0 }),
  controls: [
    { id: 'tx', portal: 'E10 RADIO DESK', type: 'toggle', label: 'BC-375 TX INHIBIT', on: 'INHIBITED', off: 'LIVE' },
    { id: 'xfeed', portal: 'E06 XFEED', type: 'toggle', label: 'XFEED ISO VALVE', on: 'SHUT', off: 'OPEN' },
    { id: 'vent', portal: 'E03 BILGE', type: 'knob', label: 'BELLY VENT DIAL', min: 0, max: 100, step: 5, big: 25, unit: '%' },
    { id: 'boost', portal: 'E12 PEDESTAL', type: 'knob', label: 'BOOSTER RHEOSTAT', min: 0, max: 18, step: 0.1, big: 1, decimals: 1, unit: 'PSI',
      enabled: (_, b) => b.power(1), why: 'CB01 OUT' },
  ],
  gauges: [
    { kind: 'dial', label: 'VAPOR % VOL', min: 0, max: 1.6, get: (s) => s.C, text: (s) => s.C.toFixed(3) + '%',
      arcs: [{ from: 0, to: 0.35, color: '#3c6' }, { from: 1.4, to: 1.6, color: '#d33' }] },
    { kind: 'dial', label: 'CARB PSIG', min: 0, max: 24, get: (s) => s.pcarb, text: (s) => s.pcarb.toFixed(1),
      arcs: [{ from: 15, to: 17, color: '#3c6' }, { from: 18.5, to: 24, color: '#d33' }] },
    { kind: 'readouts', label: 'NPSH & TX', items: [
      { label: 'NPSH', text: (s) => (s.npsh > 0 ? '+' : '') + s.npsh.toFixed(2) + ' PSI', color: (s) => (s.npsh > 0 ? '#60e28e' : '#ff5c4e') },
      { label: 'HF TX IN', text: (s) => (s.tx ? 'INHIBITED' : s.txDone ? 'SENT' : `${Math.max(0, Math.ceil(TX_AT - s._t))} S`), color: (s) => (s.tx ? '#60e28e' : '#fad656') },
      { label: 'CB01 BOOST', text: (_, b) => (b.power(1) ? 'POWER OK' : 'NO POWER'), color: (_, b) => (b.power(1) ? '#60e28e' : '#ff5c4e') },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    strokeRect(ctx, x + 12, y + 18, 96, 52, 2, s.xfeed ? '#60e28e' : '#ff6e58');
    drawBoldText(ctx, 'AN-818 XFEED', x + 18, y + 36, 10, 255, { r: 244, g: 224, b: 140 });
    drawLine(ctx, x + 108, y + 44, x + 168, y + 44, 3, s.npsh > 0 ? '#60e28e' : '#f2a648');
    strokeRect(ctx, x + 168, y + 18, 128, 52, 2, s.pcarb >= 15 && s.pcarb <= 17 ? '#60e28e' : '#5ec8f0');
    drawBoldText(ctx, `NPSH ${s.npsh > 0 ? '+' : ''}${s.npsh.toFixed(1)}`, x + 178, y + 36, 11, 255, { r: 170, g: 236, b: 255 });
    strokeRect(ctx, x + 12, y + 84, 284, 48, 2, s.C <= 0.35 ? '#60e28e' : '#fad656');
    drawBoldText(ctx, `BILGE LEL ${s.C.toFixed(3)}% | VENT ${s.vent}%`, x + 22, y + 102, 11, 255, { r: 250, g: 214, b: 118 });
  },
  step(s, dt, api) {
    s._t += dt;
    const pb = api.power(1) ? s.boost : 0;
    let src = SRC * (s.xfeed ? 0.5 : 1);
    if (pb > 0 && !s.xfeed) src *= Math.sqrt(1 + pb / 3.5);
    s.C = Math.max(0, s.C + (src - ((0.8 * (s.vent / 100)) / 12) * s.C) * dt);
    s.npsh = 6.75 + pb - 4.7 - 5.51;
    s.pcarb = s.npsh > 0 ? pb + 5.3 : 5 + 1.5 * Math.sin(s._t * 2.3);
    if (!s.txDone && s._t >= TX_AT) { s.txDone = true; if (s.C > 0.35 && !s.tx) api.lose('BC-375 SPARK IGNITED BILGE VAPOR'); }
    else if (!s.tx && !s.txDone) api.warn('HF TX AT 0:45', s._t / TX_AT, TX_AT - s._t);
    if (s.C >= 1.4) api.lose('FUEL VAPOR EXPLOSION (1.4% LEL)');
    api.warn('LEL VAPOR', (s.C - 0.875) / (1.4 - 0.875));
    if (api.dwell('vent', s.vent > 85, 4, 'VENT > 85% STATIC ARC', dt)) api.lose('BELLY VENT FLUTTER SPARK');
    if (api.dwell('flood', s.pcarb >= 18.5, 6, 'CARB >= 18.5 PSIG FLOOD', dt)) api.lose('CARBURETORS FLOODED');
    if (api.dwell('npsh', s.npsh <= 0, 95, 'VAPOR LOCK (NPSH <= 0)', dt)) api.lose('VAPOR LOCK FLAMEOUT');
  },
  won: (s) => s.xfeed && s.C <= 0.35 && s.vent >= 50 && s.vent <= 75 && s.pcarb >= 15 && s.pcarb <= 17 && s.tx,
};

export class Block06 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
