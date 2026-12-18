// Shared Portal API Contract between Core Web Game (src/main.js) and 10 Isolated Level Blocks (blocks/block_01..10.js).
// Matching C-87 Door-Lock retro olive-steel panel theme, crisp 5x7 & 4x5 fonts, Hard [ENTER] check, and [ESC] leave-level rule.

import { drawPixelText, drawRetroBoldText, drawBoldText, drawRivetedFrame, strokeRect, drawLine, rgba } from '../src/font.js';
import { drawWholePalmHand, drawWholePalmGlassEmblem } from '../src/hands.js';

export const PortalStatus = {
  ACTIVE: 'ACTIVE',
  SOLVED: 'SOLVED',
  CANCELLED: 'CANCELLED',
};

// Re-export UI helpers so each block_XX.js only needs a single import from './portal_api.js'!
export const UI = {
  drawPixelText,
  drawRetroBoldText,
  drawBoldText,
  drawRivetedFrame,
  strokeRect,
  drawLine,
  rgba,
  drawWholePalmHand,
  drawWholePalmGlassEmblem,
};

// Standardized Olive-Steel Riveted Frame for Custom Equipment Levels (matching Door Lock Console)
export function drawDoorLockShell(ctx, title, subtitle, faultCode, domain, footerHint) {
  ctx.fillStyle = rgba(6, 10, 14, 155);
  ctx.fillRect(0, 0, 1280, 720);

  const rx = 180, ry = 95, rw = 920, rh = 530;
  drawRivetedFrame(ctx, rx, ry, rw, rh, 252);

  // Header bay
  ctx.fillStyle = rgba(16, 22, 27, 255);
  ctx.fillRect(rx + 14, ry + 14, rw - 28, 62);
  strokeRect(ctx, rx + 14, ry + 14, rw - 28, 62, 1.5, rgba(88, 100, 88, 255));

  drawRetroBoldText(ctx, `${faultCode} // ${title}`, rx + 28, ry + 22, { r: 244, g: 238, b: 218, a: 255 }, 2, true);
  drawBoldText(ctx, `SYSTEM DOMAIN: ${domain}`, rx + 28, ry + 50, 14, 255, { r: 156, g: 216, b: 245 });

  // Footer strip
  ctx.fillStyle = rgba(12, 16, 22, 240);
  ctx.fillRect(rx + 14, ry + rh - 44, rw - 28, 30);
  strokeRect(ctx, rx + 14, ry + rh - 44, rw - 28, 30, 1, rgba(96, 118, 108, 255));
  drawPixelText(ctx, footerHint || '[ENTER] VALIDATE & SOLVE   |   [ESC] LEAVE LEVEL',
    rx + 28, ry + rh - 34, { r: 234, g: 242, b: 226, a: 255 }, 1);

  return { x: rx + 24, y: ry + 90, w: rw - 48, h: rh - 146 };
}

// Default Bridge used until each block_XX.js implements its custom interactive mechanic
export function drawDefaultPortalBridge(ctx, g, input, fileHint, specSummary) {
  if (input.justPressed('Escape')) return PortalStatus.CANCELLED;
  if (input.justPressed('Enter') || input.justPressed('Space')) return PortalStatus.SOLVED;

  const inner = drawDoorLockShell(
    ctx, g.title, '', g.faultCode, g.domain,
    '[ENTER / SPACE] VALIDATE & CLOSE   |   [ESC] LEAVE LEVEL'
  );

  drawBoldText(ctx, `BLOCK MODULE: ${fileHint}   (ID: ${g.eqId})`, inner.x + 10, inner.y + 16, 17, 255, { r: 146, g: 224, b: 178 });
  ctx.fillStyle = rgba(14, 22, 28, 235);
  ctx.fillRect(inner.x + 8, inner.y + 56, inner.w - 16, 150);
  strokeRect(ctx, inner.x + 8, inner.y + 56, inner.w - 16, 150, 1.5, rgba(88, 100, 88, 255));

  drawPixelText(ctx, `PORTAL HOOK #${g.problemNumber} // READY FOR CUSTOM INTERACTION`, inner.x + 24, inner.y + 78, { r: 250, g: 214, b: 86, a: 255 }, 2);
  drawBoldText(ctx, specSummary, inner.x + 24, inner.y + 122, 16, 255, { r: 236, g: 242, b: 228 });
  drawBoldText(ctx, 'AWAITING CUSTOM INSTRUMENT MECHANIC IN THIS ISOLATED CODE BLOCK.', inner.x + 24, inner.y + 160, 15, 255, { r: 255, g: 186, b: 88 });

  return PortalStatus.ACTIVE;
}
