// =====================================================================================
// # INTRO CUTSCENE — 21:9 static image centered in 16:9 with top/bottom black bars
//   - Top bar: big 'THE HUMP' title
//   - Bottom bar: typewriter 'THE HUMP BRIEF STORY' + Roger's C-87 radio call
//   - Fades to a brief blank screen before starting gameplay
// =====================================================================================
import { drawRetroBoldText, rgba } from './font.js';

export const INTRO_W = 1280;
export const INTRO_H = 720;

const STORY = 'THE HUMP BRIEF STORY: IN 1943, WW2: JAPAN VS CHINA AND THE ALLIED FORCES - BATTLE AT SHANGHAI.';
const RADIO = 'ROGER: WE ARE OUT OF SUPPLIES, WHERE IS OUR C-87?';
const IMG_W = 1280;
const IMG_H = Math.round((1280 * 9) / 21); // 549 px (21:9 centered)
const IMG_Y = Math.round((720 - IMG_H) / 2); // 86 px top & bottom black bars
const CPS = 34;
const T_STORY = 1.4;
const T1 = T_STORY + STORY.length / CPS;
const T2 = T1 + 1.0;
const T3 = T2 + RADIO.length / CPS;
const T4 = T3 + 2.0;
const FADE = 0.8;
const BLANK = 0.7;

export class IntroCutsceneController {
  constructor(assets) {
    this.img = (assets && assets.introImg) || null;
    this.totalDuration = T4 + FADE + BLANK;
    this.resetTriggers();
  }

  resetTriggers() {
    this.lastTypedChars = 0;
    this.radioPlayed = false;
  }

  stepPhysics(globalT, audio, playing = true) {
    if (!playing) return;
    audio.updateBgm(0.14 * Math.min(1, globalT / 0.8));
    const a = Math.max(0, Math.min(STORY.length, Math.floor((globalT - T_STORY) * CPS)));
    const b = Math.max(0, Math.min(RADIO.length, Math.floor((globalT - T2) * CPS)));
    const typed = a + b;
    if (typed > this.lastTypedChars) {
      if (typed % 2 === 0) audio.playTone('blip', 1.3 + (typed % 5) * 0.05);
      this.lastTypedChars = typed;
    }
    if (!this.radioPlayed && globalT >= T2) {
      this.radioPlayed = true;
      audio.playTone('radio', 1.0);
    }
  }

  draw(ctx, globalT) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, INTRO_W, INTRO_H);
    if (globalT >= T4 + FADE) return; // brief blank screen before gameplay

    const fadeIn = Math.min(1, Math.max(0, globalT / 1.1));
    const fadeOut = 1 - Math.min(1, Math.max(0, (globalT - T4) / FADE));
    const alpha = fadeIn * fadeOut;

    ctx.save();
    ctx.globalAlpha = alpha;

    // -- // Centered 21:9 battlefield artwork
    if (this.img && this.img.complete && this.img.naturalWidth) {
      const z = 1 + Math.min(globalT, T4) * 0.004;
      const w = IMG_W * z;
      const h = IMG_H * z;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, IMG_Y, IMG_W, IMG_H);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.img, (IMG_W - w) / 2, IMG_Y + (IMG_H - h) / 2, w, h);
      ctx.restore();
    }

    // -- // Top black bar: big 'THE HUMP' title
    drawRetroBoldText(ctx, 'THE HUMP', 640, 22, { r: 244, g: 215, b: 122 }, 5, 6, true);

    // -- // Bottom black bar: typewriter story + Roger radio call
    const n1 = Math.max(0, Math.min(STORY.length, Math.floor((globalT - T_STORY) * CPS)));
    const n2 = Math.max(0, Math.min(RADIO.length, Math.floor((globalT - T2) * CPS)));
    const caret = Math.floor(globalT * 3) % 2 ? '_' : ' ';

    ctx.font = 'bold 17px "Courier New", Consolas, monospace';
    ctx.textAlign = 'center';
    if (globalT >= T_STORY) {
      ctx.fillStyle = '#ece4c8';
      ctx.fillText(STORY.slice(0, n1) + (n1 < STORY.length ? caret : ''), 640, IMG_Y + IMG_H + 30);
    }
    if (globalT >= T2) {
      ctx.fillStyle = '#9cd8f5';
      ctx.fillText(RADIO.slice(0, n2) + (n2 < RADIO.length || globalT < T4 ? caret : ''), 640, IMG_Y + IMG_H + 58);
    }

    ctx.restore();
    ctx.font = 'bold 12px "Courier New", Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(200, 200, 200, 140);
    ctx.fillText('[ENTER] SKIP', 1262, 712);
  }
}
