// =====================================================================================
// # PILOT ARMS & WHOLE-PALM GLOVE RENDERER (web/src/hands.js)
//   WHAT : Draws the captain's zoomed foreground flight-jacket sleeves, brass cuffs,
//          thick leather glove silhouette (wide whole-palm shape), and emerald scanner.
//   WHY  : Used by Door Lock (`door_lock.js`) and Black Box LPP (`blackbox_lpp.js`) to
//          give physical hand presence without thin stick-figure fingers or extra PNGs.
// =====================================================================================

import { rgba } from '../core/font.js';

// Internal vector primitive helpers (round caps keep joints smooth at any arm angle).
function drawCircle(ctx, x, y, r, fill, stroke = null, lw = 2) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawRoundedRect(ctx, x, y, w, h, radius, fill, stroke = null, lw = 2) {
  const r = Math.min(radius, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawThickLine(ctx, x1, y1, x2, y2, width, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

// -------------------------------------------------------------------------------------
// ## drawWholePalmGlassEmblem() — BIOMETRIC PALM SCANNER PAD
//   WHAT : Draws the glowing green scanner glass outline and sweeping horizontal scan bar.
//   USES : drawRoundedRect(), drawCircle(), drawThickLine(), `Math.sin(t * 2.5)`.
//   HOW  : When `scanProg > 0.01`, sweep line tracks linear progress; otherwise idles smoothly.
// -------------------------------------------------------------------------------------
export function drawWholePalmGlassEmblem(ctx, c, scanProg, verified, handActive, t, alpha = 255) {
  const scaleA = (base) => Math.floor((base * alpha) / 255);
  const fillC = verified
    ? rgba(68, 224, 128, scaleA(70))
    : (handActive ? rgba(56, 200, 114, scaleA(52)) : rgba(36, 138, 82, scaleA(34)));
  const lineC = verified
    ? rgba(122, 255, 174, scaleA(240))
    : (handActive ? rgba(92, 244, 152, scaleA(195)) : rgba(54, 186, 112, scaleA(150)));

  drawRoundedRect(ctx, c.x - 21, c.y - 34, 42, 52, 12, fillC, lineC, 2);
  drawRoundedRect(ctx, c.x - 18, c.y + 8, 36, 22, 9, fillC, lineC, 2);
  drawCircle(ctx, c.x - 24, c.y + 8, 10, fillC, lineC, 1.5);
  drawCircle(ctx, c.x, c.y + 2, 13, null, lineC, 1.8);

  const beamY = c.y - 46 + (scanProg > 0.01 ? scanProg * 92 : (0.5 + 0.5 * Math.sin(t * 2.5)) * 92);
  drawThickLine(ctx, c.x - 46, beamY, c.x + 46, beamY, 3.5,
    verified ? rgba(168, 255, 200, alpha) : rgba(96, 252, 156, scaleA(220)));
}

// -------------------------------------------------------------------------------------
// ## drawWideSleeveToWrist() — LAYERED FLIGHT JACKET SLEEVE & CUFF
//   WHAT : Draws shoulder → elbow → wrist segments with dark outline, shadow, midtone,
//          highlight rim, and gold flight-jacket wrist cuff.
//   USES : drawThickLine(), drawCircle(), rgba().
//   WHY  : Stacking progressively thinner strokes fakes cylindrical leather shading fast.
// -------------------------------------------------------------------------------------
export function drawWideSleeveToWrist(ctx, shoulder, elbow, wrist, alpha = 255) {
  const cOut = rgba(24, 19, 15, alpha);
  const cShd = rgba(72, 60, 44, alpha);
  const cMid = rgba(98, 83, 62, alpha);
  const cHi = rgba(122, 104, 78, alpha);
  const cYel = rgba(196, 156, 56, alpha);

  drawThickLine(ctx, shoulder.x, shoulder.y, elbow.x, elbow.y, 72, cOut);
  drawThickLine(ctx, shoulder.x, shoulder.y, elbow.x, elbow.y, 62, cShd);
  drawThickLine(ctx, shoulder.x - 4, shoulder.y - 4, elbow.x - 4, elbow.y - 4, 44, cMid);
  drawThickLine(ctx, shoulder.x - 8, shoulder.y - 8, elbow.x - 8, elbow.y - 8, 18, cHi);

  drawThickLine(ctx, elbow.x, elbow.y, wrist.x, wrist.y, 60, cOut);
  drawThickLine(ctx, elbow.x, elbow.y, wrist.x, wrist.y, 50, cShd);
  drawThickLine(ctx, elbow.x - 3, elbow.y - 3, wrist.x - 3, wrist.y - 3, 36, cMid);

  drawCircle(ctx, wrist.x, wrist.y, 28, cOut);
  drawCircle(ctx, wrist.x, wrist.y, 24, cYel);
  drawCircle(ctx, wrist.x, wrist.y, 20, rgba(42, 34, 28, alpha));
}

// -------------------------------------------------------------------------------------
// ## drawWholePalmHand() — COMPLETE ARM + ROTATED WHOLE-PALM GLOVE
//   WHAT : Connects `shoulder` through an offset `elbow` to `wrist`, then rotates and
//          draws a wide rounded leather palm + thumb aimed directly at `targetCenter`.
//   USES : drawWideSleeveToWrist(), `Math.atan2()`, `Math.hypot()`, `ctx.rotate()`.
//   HOW  : Computes unit axis `dir` and perpendicular `perp` from wrist→target; draws
//          outline pass before fill pass so palm/thumb merge seamlessly without seams.
// -------------------------------------------------------------------------------------
export function drawWholePalmHand(ctx, shoulder, wrist, targetCenter, isLeftSide, wideOpenPalm, pressDip, alpha = 255) {
  const elbowSide = isLeftSide ? -28 : 28;
  const elbow = {
    x: (shoulder.x + wrist.x) * 0.5 + elbowSide,
    y: (shoulder.y + wrist.y) * 0.5 + 10,
  };
  drawWideSleeveToWrist(ctx, shoulder, elbow, wrist, alpha);

  const center = { x: targetCenter.x, y: targetCenter.y + pressDip };
  const rawDx = center.x - wrist.x;
  const rawDy = center.y - wrist.y;
  const len = Math.max(1, Math.hypot(rawDx, rawDy));
  const dir = { x: rawDx / len, y: rawDy / len };
  const perp = { x: -dir.y, y: dir.x };
  const rad = Math.atan2(dir.y, dir.x) + Math.PI * 0.5;

  const gOut = rgba(22, 17, 14, alpha);
  const gDark = rgba(44, 35, 29, alpha);
  const gMain = rgba(62, 50, 42, alpha);
  const gHi = rgba(86, 70, 58, alpha);

  drawThickLine(ctx, wrist.x, wrist.y, center.x, center.y, wideOpenPalm ? 44 : 38, gOut);
  drawThickLine(ctx, wrist.x, wrist.y, center.x, center.y, wideOpenPalm ? 36 : 30, gDark);

  const palmW = wideOpenPalm ? 60 : 48;
  const palmH = wideOpenPalm ? 74 : 60;

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(rad);
  ctx.fillStyle = gOut;
  ctx.fillRect(-(palmW + 8) * 0.5, -(palmH + 8) * 0.55, palmW + 8, palmH + 8);
  ctx.restore();

  const topCap = { x: center.x + dir.x * (palmH * 0.34), y: center.y + dir.y * (palmH * 0.34) };
  const heelCap = { x: center.x - dir.x * (palmH * 0.28), y: center.y - dir.y * (palmH * 0.28) };
  drawCircle(ctx, topCap.x, topCap.y, palmW * 0.52 + 3, gOut);
  drawCircle(ctx, heelCap.x, heelCap.y, palmW * 0.48 + 3, gOut);

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(rad);
  ctx.fillStyle = gDark;
  ctx.fillRect(-palmW * 0.5, -palmH * 0.55, palmW, palmH);
  ctx.restore();

  drawCircle(ctx, topCap.x, topCap.y, palmW * 0.50, gMain);
  drawCircle(ctx, heelCap.x, heelCap.y, palmW * 0.46, gDark);

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(rad);
  ctx.fillStyle = gMain;
  ctx.fillRect(-(palmW - 14) * 0.5, -(palmH - 18) * 0.55, palmW - 14, palmH - 18);
  ctx.restore();

  drawThickLine(
    ctx,
    center.x - perp.x * (palmW * 0.30),
    center.y - perp.y * (palmW * 0.30),
    center.x + perp.x * (palmW * 0.30),
    center.y + perp.y * (palmW * 0.30),
    4,
    gHi
  );

  const thumbSign = isLeftSide ? 1 : -1;
  const thumbBase = {
    x: center.x + perp.x * (thumbSign * palmW * 0.42) - dir.x * 6,
    y: center.y + perp.y * (thumbSign * palmW * 0.42) - dir.y * 6,
  };
  const thumbTip = {
    x: thumbBase.x + perp.x * (thumbSign * 14) + dir.x * 16,
    y: thumbBase.y + perp.y * (thumbSign * 14) + dir.y * 16,
  };
  drawThickLine(ctx, thumbBase.x, thumbBase.y, thumbTip.x, thumbTip.y, 26, gOut);
  drawCircle(ctx, thumbTip.x, thumbTip.y, 13, gOut);
  drawThickLine(ctx, thumbBase.x, thumbBase.y, thumbTip.x, thumbTip.y, 18, gMain);
  drawCircle(ctx, thumbTip.x, thumbTip.y, 9.5, gHi);
}
