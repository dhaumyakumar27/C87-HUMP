// =====================================================================================
// # BLOCK 09 // F09: RADAR_NAV_DRIFT (Arctic Altimetry, SCR-718 J-Scope & AN/APN-4B LORAN)
//   Portals: E10 Nav/Radio Desk (SCR-718 Range, LORAN Match 1/2, Plot Fix) · E12 Pedestal (ALT, HDG)
//   Physics: hTrue = 400 + (hInd - 400)*0.9036725 (-48 C), Hyperbolic LOP Intersection -> Course 053.1 deg
//   Optimal Solve: HIGH_50K, LORAN 2503.1 & 1536.8 us -> Plot (60, 80) -> ALT 21,000 IND, HDG 053.1
// =====================================================================================
import { C87ConsoleRunner, HMath, drawLine, strokeRect, drawBoldText } from '../level_api.js';

const K_ALT = 0.9036725, GROUND = 11362, RIDGE = 18800, RIDGE_T = 360;
const M = [0, 0], S1 = [210, 0], S2 = [0, 125], PASS = [76, 92], FIX = [60, 80];
const MATCH = [2503.1, 1536.8], BASE = [210, 125];
const hTrue = (ind) => 400 + (ind - 400) * K_ALT;
const dd = (raw, k) => 0.1862824 * (raw - 1000) - BASE[k];
const matched = (raw, k) => Math.abs(raw - MATCH[k]) <= 2.5;
const COURSE = HMath.deg(Math.atan2(PASS[0] - FIX[0], PASS[1] - FIX[1]));
const angDiff = (a, b) => (((a - b) % 360) + 540) % 360 - 180;
const miss = (hdg) => 20 * Math.sin(HMath.rad(Math.abs(angDiff(hdg, COURSE))));
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

const DEF = {
  code: 'F09',
  short: '-48 C ALTIMETER ERROR + LORAN DRIFT: 18,800 FT RIDGE IN 6:00',
  stations: ['E10 NAV DESK', 'E12 PEDESTAL'],
  brief: [
    'OAT -48 C shrinks pressure column: Indicated 20,000 ft is only ~18,112 ft True MSL!',
    '1) E10: Switch SCR-718 to HIGH_50K (needs CB05), match LORAN 1 (~2503.1) & 2 (~1536.8).',
    '2) E10: Move FIX X/Y to intersection (60, 80) and press PLOT FIX.',
    '3) E12: Climb ALT IND to 20,800-22,000 ft (21,000 opt) & steer HDG 049-057 deg (053.1 opt).',
  ],
  init: () => ({ range: 'LOW_5K', raw1: 2440, raw2: 1490, fx: 40, fy: 40, plotted: false, altCmd: 20000, hInd: 20000, hdgCmd: 35, hdg: 35, _t: 0 }),
  controls: [
    { id: 'range', portal: 'E10 NAV DESK', type: 'select', label: 'SCR-718 RANGE', options: ['LOW_5K', 'HIGH_50K'], short: ['5K (WRAP)', '50K TRUE'], enabled: (_, b) => b.power(5), why: 'CB05 OUT' },
    { id: 'raw1', portal: 'E10 NAV DESK', type: 'knob', label: 'LORAN MATCH 1', min: 1000, max: 3000, step: 0.5, big: 10, decimals: 1, unit: 'US', enabled: (_, b) => b.power(5), why: 'CB05 OUT' },
    { id: 'raw2', portal: 'E10 NAV DESK', type: 'knob', label: 'LORAN MATCH 2', min: 1000, max: 3000, step: 0.5, big: 10, decimals: 1, unit: 'US', enabled: (_, b) => b.power(5), why: 'CB05 OUT' },
    { id: 'fx', portal: 'E10 NAV DESK', type: 'knob', label: 'FIX X (EAST MI)', min: 0, max: 210, step: 1, big: 5, decimals: 0, unit: 'MI' },
    { id: 'fy', portal: 'E10 NAV DESK', type: 'knob', label: 'FIX Y (NORTH MI)', min: 0, max: 125, step: 1, big: 5, decimals: 0, unit: 'MI' },
    { id: 'plot', portal: 'E10 NAV DESK', type: 'button', label: 'PLOT LORAN FIX', color: '#3b78a8', get: (s) => s.plotted,
      press: (s, api) => {
        if (dist([s.fx, s.fy], FIX) <= 1.5 && matched(s.raw1, 0) && matched(s.raw2, 1)) { s.plotted = true; api.flash('FIX PLOTTED AT (60,80) -> HDG UNLOCKED'); }
        else api.flash('MATCH LORAN PAIRS TO ~2503.1 / ~1536.8 AT (60,80)');
      }, onText: 'PLOTTED', idleText: 'PLOT FIX' },
    { id: 'altCmd', portal: 'E12 PEDESTAL', type: 'slider', label: 'ALT CMD (IND)', min: 19000, max: 23000, step: 100, big: 500, decimals: 0, unit: 'FT' },
    { id: 'hdgCmd', portal: 'E12 PEDESTAL', type: 'knob', label: 'DG HEADING', min: 0, max: 359.9, step: 0.2, big: 5, decimals: 1, unit: 'DEG', enabled: (s) => s.plotted, why: 'PLOT FIX' },
  ],
  gauges: [
    { kind: 'custom', label: 'SCR-718 J-SCOPE', draw(ctx, s, x, y, w, h, b) {
      const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) * 0.42;
      ctx.fillStyle = '#06140c'; ctx.fillRect(x, y, w, h);
      if (!b.power(5)) { drawBoldText(ctx, 'NO CB05', cx - 26, cy, 12, 255, { r: 255, g: 92, b: 82 }); return; }
      const agl = hTrue(s.hInd) - GROUND, rng = s.range === 'HIGH_50K' ? 50000 : 5000;
      const shown = Math.max(0, agl) % rng, ang = (shown / rng) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = '#60e28e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      drawLine(ctx, cx, cy, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 3, '#9dffbf');
      drawBoldText(ctx, `${Math.round(shown)} AGL`, x + 10, y + h - 16, 11, 255, { r: 140, g: 245, b: 170 });
    } },
    { kind: 'custom', label: 'LORAN CHART', draw(ctx, s, x, y, w, h) {
      ctx.fillStyle = '#0d2740'; ctx.fillRect(x, y, w, h);
      const P = ([px, py]) => [x + 12 + (px / 210) * (w - 24), y + h - 16 - (py / 125) * (h - 28)];
      [[M, 'M'], [S1, 'S1'], [S2, 'S2']].forEach(([pt, nm]) => { const q = P(pt); ctx.fillStyle = '#e4eadb'; ctx.fillRect(q[0] - 2, q[1] - 2, 4, 4); drawBoldText(ctx, nm, q[0] + 4, q[1] - 8, 9, 255, { r: 224, g: 234, b: 220 }); });
      const pq = P(PASS); strokeRect(ctx, pq[0] - 4, pq[1] - 4, 8, 8, 1.5, '#ff6e58');
      const fc = P([s.fx, s.fy]); strokeRect(ctx, fc[0] - 4, fc[1] - 4, 8, 8, 1.5, '#fad656');
      drawBoldText(ctx, `(${s.fx},${s.fy})`, x + 8, y + 6, 10, 255, { r: 250, g: 214, b: 86 });
    } },
    { kind: 'dial', label: 'IND ALT FT', min: 18000, max: 24000, get: (s) => s.hInd, text: (s) => Math.round(s.hInd) + '', arcs: [{ from: 22000, to: 24000, color: '#d33' }] },
    { kind: 'readouts', label: 'TRUE MSL / PASS', items: [
      { label: 'TRUE MSL', text: (s) => Math.round(hTrue(s.hInd)) + ' FT', color: (s) => (hTrue(s.hInd) >= RIDGE ? '#60e28e' : '#ff5c4e') },
      { label: 'HDG / TGT', text: (s) => `${s.hdg.toFixed(1)} / 053.1` },
      { label: 'MISS DIST', text: (s) => miss(s.hdg).toFixed(1) + ' MI', color: (s) => (miss(s.hdg) <= 1.5 ? '#60e28e' : '#fad656') },
    ] },
  ],
  drawSchematic(ctx, s, x, y, w, h) {
    // Terrain profile & Cold-Air true vs indicated clearance
    drawLine(ctx, x + 10, y + h - 20, x + w - 10, y + h - 20, 2, '#5ec8f0');
    ctx.fillStyle = '#384654'; ctx.beginPath(); ctx.moveTo(x + w - 90, y + h - 20); ctx.lineTo(x + w - 50, y + 36); ctx.lineTo(x + w - 14, y + h - 20); ctx.closePath(); ctx.fill();
    drawBoldText(ctx, 'RIDGE 18,800', x + w - 108, y + 20, 10, 255, { r: 255, g: 126, b: 108 });
    const py = hTrue(s.hInd) >= RIDGE ? y + 28 : y + 66;
    drawLine(ctx, x + 14, py, x + w - 50, py, 2, hTrue(s.hInd) >= RIDGE ? '#60e28e' : '#ff5c4e');
    drawBoldText(ctx, `TRUE: ${Math.round(hTrue(s.hInd))} FT`, x + 14, py - 14, 10, 255, { r: 244, g: 234, b: 160 });
    drawBoldText(ctx, `PAIR1 Δ ${(s.raw1 - MATCH[0]).toFixed(1)} | PAIR2 Δ ${(s.raw2 - MATCH[1]).toFixed(1)}`, x + 14, y + h - 16, 10, 255, { r: 156, g: 224, b: 255 });
  },
  step(s, dt, api) {
    s._t += dt;
    const rate = 40 / K_ALT;
    s.hInd += HMath.clamp(s.altCmd - s.hInd, -rate * dt, rate * dt);
    if (s.plotted) s.hdg = (s.hdg + HMath.clamp(angDiff(s.hdgCmd, s.hdg), -10 * dt, 10 * dt) + 360) % 360;
    const left = Math.max(0, RIDGE_T - s._t);
    api.warn('RIDGE AT 6:00', s._t / RIDGE_T, left);
    if (api.dwell('over', s.hInd > 22000, 8, 'IND > 22,000 ICING', dt)) api.lose('ICING LAYER OVER-CLIMB');
    if (s._t >= RIDGE_T) {
      if (hTrue(s.hInd) < RIDGE) api.lose('CFIT - TRUE ALT < 18,800 FT');
      else if (miss(s.hdg) > 1.5) api.lose('MISSED PASS (> 1.5 MI)');
      else api.win();
    }
  },
  won: (s) => s.plotted && hTrue(s.hInd) >= RIDGE && s.hInd <= 22000 && miss(s.hdg) <= 1.5 && s.range === 'HIGH_50K',
};

export class Block09 {
  constructor() { this.runner = new C87ConsoleRunner(DEF); }
  reset() { this.runner.reset(true); }
  stepBackground(dt) { this.runner.stepBackground(dt); }
  updateAndDraw(ctx, g, input) { return this.runner.updateAndDraw(ctx, g, input); }
}
