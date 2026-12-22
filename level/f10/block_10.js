// =====================================================================================
// # BLOCK 10 // F10: AFCE_RUNAWAY (Honeywell Type C-1 Autopilot Bridge, Vacuum & Tail Clutch)
//   Portals: E10 AFCE Amp (Ratio, Center, Sens) · E11 Overhead (Vacuum, Relief) · E01 Tail (Clutch)
//   Critical Order Trap: MUST set AFCE RATIO = 2.0 FIRST before centering -600 ohm (else > 3.0 G)!
//   Optimal Solve: E10 RATIO 2.0 -> CENTER -600 -> SENS 5.0 -> E11 STBD_OK 4.00" -> E01 CLUTCH RELEASE
// =====================================================================================
import { C87ConsoleRunner, HMath, drawLine, strokeRect, drawBoldText } from '../level_api.js';

const RHO0 = 0.002377, MPH = 1.46667;
const vacuum = (s) => (s.vac === 'STBD_OK' ? s.relief : 1.6);
const gyroRpm = (p) => (12000 * (p - 0.8)) / 3.2;
const dCmd = (s) => (25 * s.theta + 600 + s.center) / (40 * s.ratio);
const tension = (ias, delta) => { const v = ias * MPH, q = 0.5 * RHO0 * v * v; return 240 + q * 67.1 * 2.4 * 0.002 * Math.abs(delta); };

const DEF = {
  code: 'F10',
  short: 'TYPE C-1 AUTOPILOT RUNAWAY - 12 DEG NOSE DOWN ACCELERATING TO VNE 300',
  stations: ['E10 AFCE AMP', 'E11 OVERHEAD', 'E01 TAIL CLUTCH'],
  brief: [
    'Bridge fault drives elevator down (265 mph -> Vne 300). Max load +3.0 G!',
    '1) E10 ORDER TRAP: Raise RATIO to 1.5-2.5 (2.0 opt) FIRST, then CENTER -600 ohm, SENS 5.0.',
    '   (Centering while Ratio=1.0 commands over +3.0 G structural failure!)',
    '2) E11: Switch Vacuum STBD_OK (4.00") to erect gyro. E01: Pull CLUTCH once T <= 300 lb.',
  ],
  init: () => ({ vac: 'PORT_FAIL', relief: 3.0, ratio: 1.0, center: 0, sens: 2.0, theta: -12, delta: 7.5, ias: 265, drift: 18.2, clutch: false, n: -2 }),
  controls: [
    { id: 'ratio', portal: 'E10 AFCE AMP', type: 'knob', label: '1. AFCE RATIO FIRST', min: 0.5, max: 2.5, step: 0.1, big: 0.5, decimals: 1, enabled: (_, b) => b.power(2), why: 'CB02 OUT' },
    { id: 'center', portal: 'E10 AFCE AMP', type: 'knob', label: '2. CENTER OHM', min: -800, max: 800, step: 20, big: 100, signed: true, unit: 'OHM', enabled: (_, b) => b.power(2), why: 'CB02 OUT' },
    { id: 'sens', portal: 'E10 AFCE AMP', type: 'knob', label: '3. SENSITIVITY', min: 1, max: 10, step: 0.5, big: 1, decimals: 1, enabled: (_, b) => b.power(2), why: 'CB02 OUT' },
    { id: 'vac', portal: 'E11 OVERHEAD', type: 'select', label: 'VACUUM PUMP', options: ['PORT_FAIL', 'STBD_OK'], short: ['PORT FAIL', 'STBD OK'] },
    { id: 'relief', portal: 'E11 OVERHEAD', type: 'knob', label: 'VACUUM RELIEF', min: 2, max: 5.5, step: 0.05, big: 0.5, decimals: 2, unit: 'IN' },
    { id: 'clutchBtn', portal: 'E01 TAIL CLUTCH', type: 'button', label: 'TAIL CLUTCH REL', color: '#c9a25a', get: (s) => s.clutch,
      press: (s, api) => {
        if (s.clutch) return;
        const T = tension(s.ias, s.delta);
        if (T <= 300) { s.clutch = true; api.flash('G1002A CLUTCH DISCONNECTED!'); }
        else api.flash(`TENSION ${Math.round(T)} LB > 300 LB - LEVEL NOSE FIRST!`);
      }, onText: 'RELEASED', idleText: 'PULL CLUTCH' },
  ],
  gauges: [
    { kind: 'dial', label: 'IAS MPH', min: 200, max: 320, get: (s) => s.ias, text: (s) => s.ias.toFixed(1), arcs: [{ from: 300, to: 320, color: '#d33' }] },
    { kind: 'dial', label: 'G LOAD', min: -3, max: 4, get: (s) => s.n, text: (s) => s.n.toFixed(2) + 'G', arcs: [{ from: 3, to: 4, color: '#d33' }] },
    { kind: 'dial', label: 'VACUUM IN', min: 0, max: 6, get: (s) => vacuum(s), text: (s) => vacuum(s).toFixed(2), arcs: [{ from: 3.75, to: 4.25, color: '#3c6' }, { from: 5, to: 6, color: '#d33' }] },
    { kind: 'readouts', label: 'BRIDGE & SERVO', items: [
      { label: 'PITCH / ELEV', text: (s) => `${s.theta.toFixed(1)} / ${s.delta.toFixed(1)}°` },
      { label: 'CABLE TENS', text: (s) => Math.round(tension(s.ias, s.delta)) + ' / 300 LB', color: (s) => (tension(s.ias, s.delta) <= 300 ? '#60e28e' : '#ff6e58') },
      { label: 'GYRO DRIFT', text: (s) => `${s.drift.toFixed(1)}° (${Math.round(gyroRpm(vacuum(s)))})` },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    // Wheatstone 24V 400Hz Bridge -> 6-Tube Amp -> Tail G1002A Drum
    strokeRect(ctx, x + 12, y + 20, 92, 62, 2, '#5ec8f0');
    drawBoldText(ctx, 'C-1 BRIDGE', x + 18, y + 36, 10, 255, { r: 168, g: 236, b: 255 });
    drawBoldText(ctx, `R:${s.ratio.toFixed(1)} C:${s.center}`, x + 16, y + 54, 10, 255, { r: 250, g: 214, b: 118 });
    drawLine(ctx, x + 104, y + 51, x + 164, y + 51, 3, s.clutch ? '#4ade80' : '#fad656');
    strokeRect(ctx, x + 164, y + 24, 132, 54, 2, s.clutch ? '#60e28e' : '#d88248');
    drawBoldText(ctx, s.clutch ? 'CLUTCH FREE' : `G1002A ${Math.round(tension(s.ias, s.delta))}lb`, x + 172, y + 44, 10, 255, { r: 244, g: 230, b: 160 });
    drawBoldText(ctx, `PITCH ${s.theta.toFixed(1)}°  G ${s.n.toFixed(2)}`, x + 16, y + 104, 11, 255, s.n > 3 ? { r: 255, g: 92, b: 82 } : { r: 156, g: 236, b: 186 });
  },
  step(s, dt, api) {
    const p = vacuum(s);
    if (gyroRpm(p) >= 11000) s.drift = Math.max(0, s.drift - dt);
    const target = s.clutch ? 0 : api.power(2) ? dCmd(s) : s.delta;
    s.delta += HMath.clamp(target - s.delta, -12 * dt, 12 * dt);
    s.theta += -0.15 * (s.theta + 1.6 * s.delta) * dt;
    s.n = 1 - 0.4 * s.delta;
    s.ias = Math.max(150, s.ias - 0.1167 * s.theta * dt);

    if (s.ias >= 300) api.lose('VNE EXCEEDED - TAIL FLUTTER');
    api.warn('IAS TOWARD 300 VNE', (s.ias - 265) / 35);
    if (api.dwell('g', s.n > 3, 0.8, 'OVER 3.0 G SPAR LIMIT', dt)) api.lose('STRUCTURAL OVER-G (> 3.0 G)');
    if (api.dwell('sens', s.sens > 7, 4, 'SENS > 7.0 HUNTING', dt)) api.lose('SERVO HUNTING RELAY BURN');
    if (api.budget('spiral', 75, s.drift > 0.5 ? 1 : 0, 'GYRO SPIRAL BUDGET', dt)) api.lose('GRAVEYARD SPIRAL');
    if (api.dwell('vac', p >= 5, 4, 'VACUUM >= 5.0"', dt)) api.lose('GYRO BEARING SEIZED');
  },
  won: (s) => s.clutch && Math.abs(s.theta) <= 2 && s.drift <= 0.5 && vacuum(s) >= 3.75 && vacuum(s) <= 4.25,
};

export class Block10 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
