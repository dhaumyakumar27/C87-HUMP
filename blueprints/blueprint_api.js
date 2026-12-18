// Shared Blueprint API Contract between Core Web Game (src/main.js) and 10 Isolated Technical Blueprints (blueprints/blueprint_01..10.js).
// Unlocked after Captain spends >= 5 minutes (300s) on an equipment and an NPC brings it from the Aft Tool Box ([TAB]).

import { drawPixelText, drawRetroBoldText, drawBoldText, drawRivetedFrame, strokeRect, drawLine, rgba } from '../src/font.js';

export const BlueprintStatus = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
};

export const BlueprintUI = {
  drawPixelText,
  drawRetroBoldText,
  drawBoldText,
  drawRivetedFrame,
  strokeRect,
  drawLine,
  rgba,
};

// Default Classic USAAF Cyanotype Schematic Frame (matching Door-Lock sharp pixel aesthetic)
export function drawDefaultBlueprintBridge(ctx, g, input, fileHint, schematicSummary) {
  if (input.justPressed('Escape') || (g.elapsed >= 0.12 && input.justPressed('Tab'))) {
    return BlueprintStatus.CLOSED;
  }

  ctx.fillStyle = rgba(4, 12, 24, 145);
  ctx.fillRect(0, 0, 1280, 720);

  const rx = 140, ry = 80, rw = 1000, rh = 560;
  ctx.fillStyle = rgba(12, 44, 84, 248);
  ctx.fillRect(rx, ry, rw, rh);

  // Subtle blueprint grid
  ctx.strokeStyle = rgba(42, 106, 174, 72);
  ctx.lineWidth = 1;
  for (let gx = rx + 24; gx < rx + rw; gx += 24) {
    drawLine(ctx, gx, ry + 8, gx, ry + rh - 8, 1, rgba(42, 106, 174, 72));
  }
  for (let gy = ry + 24; gy < ry + rh; gy += 24) {
    drawLine(ctx, rx + 8, gy, rx + rw - 8, gy, 1, rgba(42, 106, 174, 72));
  }
  strokeRect(ctx, rx, ry, rw, rh, 3, rgba(176, 228, 255, 255));
  strokeRect(ctx, rx + 8, ry + 8, rw - 16, rh - 16, 1.5, rgba(128, 198, 244, 190));

  const x = rx + 28, y = ry + 26;
  drawPixelText(ctx, `C-87 TECHNICAL BLUEPRINT NO.${g.problemNumber} // ${g.faultCode}`, x, y, { r: 226, g: 246, b: 255, a: 255 }, 2);
  drawPixelText(ctx, `${g.title} [${g.domain}]`, x, y + 34, { r: 255, g: 224, b: 118, a: 255 }, 2);
  drawBoldText(ctx, `FILE HOOK: ${fileHint}   (ID: ${g.eqId})`, x, y + 76, 17, 255, { r: 144, g: 242, b: 206 });
  drawPixelText(ctx, schematicSummary, x, y + 116, { r: 216, g: 238, b: 255, a: 255 }, 1);
  drawPixelText(ctx, 'AWAITING CUSTOM INTERACTIVE BLUEPRINT DRAWING IN THIS BLOCK.', x, y + 210, { r: 172, g: 226, b: 255, a: 255 }, 2);

  // Engineering Title Block at bottom-right corner
  const tbx = rx + rw - 438, tby = ry + rh - 92, tbw = 416, tbh = 70;
  ctx.fillStyle = rgba(8, 30, 60, 235);
  ctx.fillRect(tbx, tby, tbw, tbh);
  strokeRect(ctx, tbx, tby, tbw, tbh, 1.5, rgba(176, 228, 255, 220));
  drawBoldText(ctx, `CONSOLIDATED C-87 LIBERATOR // DWG C87-BP-${String(g.problemNumber).padStart(2, '0')}`, tbx + 12, tby + 12, 13, 255, { r: 196, g: 234, b: 255 });
  drawBoldText(ctx, 'SOURCE: AFT TOOL BOX ARCHIVE', tbx + 12, tby + 38, 13, 255, { r: 138, g: 220, b: 186 });

  drawPixelText(ctx, '[TAB] OR [ESC] CLOSE BLUEPRINT WINDOW', x, ry + rh - 42, { r: 255, g: 238, b: 166, a: 255 }, 2);
  return BlueprintStatus.OPEN;
}
