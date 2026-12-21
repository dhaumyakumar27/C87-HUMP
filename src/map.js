// =====================================================================================
// # TILED (.tmj) MAP LOADER & LAYERED RENDERER (web/src/map.js)
//   WHAT : Parses Tiled JSON (`assets/c87_interior.tmj`), slices tiles from
//          `assets/c87_tileset.png`, exposes collision/ladder/equipment object groups,
//          and renders the feathered radial hull-panel spotlight reveal.
//   WHY  : Keeps the plane cutaway data-driven so geometry changes in Tiled (or JSON)
//          propagate directly to rendering, pathfinding, and collision detection.
// =====================================================================================

// -------------------------------------------------------------------------------------
// ## makePropReader() — SAFE TILED CUSTOM PROPERTY ACCESSOR
//   WHAT : Turns Tiled's `[{ name, value }]` array into a fast `prop(key, fallback)` fn.
//   USES : JavaScript `Map` for O(1) lookup.
//   WHY  : Avoids repeating linear scans across `obj.properties` every frame.
// -------------------------------------------------------------------------------------
function makePropReader(propsList) {
  const map = new Map();
  if (Array.isArray(propsList)) {
    for (const p of propsList) map.set(p.name, p.value);
  }
  return (key, fallback = '') => (map.has(key) ? String(map.get(key)) : fallback);
}

export class TmxMap {
  constructor() {
    this.width = 90;
    this.height = 38;
    this.tileWidth = 32;
    this.tileHeight = 32;
    this.columns = 16;
    this.tilesetImg = null;
    this.tileLayers = [];
    this.objectGroups = new Map();

    // Offscreen 1280x720 mask buffer for Layer 7 radial vignette reveal
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = 1280;
    this.maskCanvas.height = 720;
    this.mctx = this.maskCanvas.getContext('2d');
  }

  // -----------------------------------------------------------------------------------
  // ## initFromJson() — POPULATE TILE LAYERS & OBJECT GROUPS
  //   WHAT : Loads map dimensions, tile size, tileset columns, tilelayers, and objectgroups.
  //   USES : `makePropReader()` to attach `.prop()` lookup onto every parsed object.
  //   WHY  : Normalizes raw Tiled JSON once at boot so frame updates do zero JSON parsing.
  // -----------------------------------------------------------------------------------
  initFromJson(tmj, tilesetImg) {
    this.width = tmj.width || 90;
    this.height = tmj.height || 38;
    this.tileWidth = tmj.tilewidth || 32;
    this.tileHeight = tmj.tileheight || 32;
    this.tilesetImg = tilesetImg;
    this.columns = (tmj.tilesets && tmj.tilesets[0] && tmj.tilesets[0].columns) || 16;

    this.tileLayers = [];
    this.objectGroups.clear();

    for (const layer of tmj.layers || []) {
      if (layer.type === 'tilelayer') {
        this.tileLayers.push({
          id: layer.id,
          name: layer.name,
          width: layer.width,
          height: layer.height,
          opacity: layer.opacity !== undefined ? layer.opacity : 1.0,
          visible: layer.visible !== false,
          data: layer.data || [],
        });
      } else if (layer.type === 'objectgroup') {
        const objects = (layer.objects || []).map((o) => ({
          id: o.id,
          name: o.name || '',
          type: o.type || '',
          rect: { x: o.x || 0, y: o.y || 0, w: o.width || 0, h: o.height || 0 },
          prop: makePropReader(o.properties),
        }));
        this.objectGroups.set(layer.name, { name: layer.name, objects });
      }
    }
  }

  findGroup(name) {
    return this.objectGroups.get(name) || null;
  }

  // -----------------------------------------------------------------------------------
  // ## drawLayerRange() — VIEWPORT-CULLED TILE LAYER RENDERER
  //   WHAT : Draws tile layers `startIdx..endIdx` that overlap `viewRect` onto `ctx`.
  //   USES : Tiled flip-flag bitmasks (`0x80000000` H-flip, `0x40000000` V-flip,
  //          `0x1FFFFFFF` GID mask) and `ctx.drawImage()` sub-rect slicing.
  //   WHY  : Culling to `minC..maxC` and `minR..maxR` skips offscreen tiles for 60 FPS.
  // -----------------------------------------------------------------------------------
  drawLayerRange(ctx, startIdx, endIdx, viewRect, alphaMul = 1.0) {
    if (!this.tilesetImg || alphaMul <= 0.005) return;
    const minC = Math.max(0, Math.floor(viewRect.x / this.tileWidth));
    const maxC = Math.min(this.width - 1, Math.floor((viewRect.x + viewRect.w) / this.tileWidth) + 1);
    const minR = Math.max(0, Math.floor(viewRect.y / this.tileHeight));
    const maxR = Math.min(this.height - 1, Math.floor((viewRect.y + viewRect.h) / this.tileHeight) + 1);

    const prevAlpha = ctx.globalAlpha;
    for (let li = startIdx; li <= endIdx && li < this.tileLayers.length; li++) {
      const layer = this.tileLayers[li];
      if (!layer || !layer.visible || layer.opacity * alphaMul <= 0.005) continue;
      ctx.globalAlpha = prevAlpha * layer.opacity * alphaMul;
      const data = layer.data;
      const cols = this.columns;
      const tw = this.tileWidth;
      const th = this.tileHeight;
      for (let r = minR; r <= maxR; r++) {
        const rowOff = r * layer.width;
        const dy = r * th;
        for (let c = minC; c <= maxC; c++) {
          const rawGid = data[rowOff + c] || 0;
          if (rawGid === 0) continue;
          const gid = rawGid & 0x1FFFFFFF;
          const flipH = (rawGid & 0x80000000) !== 0;
          const flipV = (rawGid & 0x40000000) !== 0;
          const idx = gid - 1;
          const sx = (idx % cols) * tw;
          const sy = Math.floor(idx / cols) * th;
          const dx = c * tw;
          if (!flipH && !flipV) {
            ctx.drawImage(this.tilesetImg, sx, sy, tw, th, dx, dy, tw, th);
          } else {
            ctx.save();
            ctx.translate(dx + (flipH ? tw : 0), dy + (flipV ? th : 0));
            ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
            ctx.drawImage(this.tilesetImg, sx, sy, tw, th, 0, 0, tw, th);
            ctx.restore();
          }
        }
      }
    }
    ctx.globalAlpha = prevAlpha;
  }

  // Draw a single tile layer keeping only tiles accepted by `allowGid(gid)`.
  // Used to layer ladders behind crew while drawing catwalk guardrails (70..72) in front.
  drawLayerFiltered(ctx, layerIdx, viewRect, allowGid, alphaMul = 1.0) {
    const layer = this.tileLayers[layerIdx];
    if (!layer || !layer.visible || layer.opacity * alphaMul <= 0.005) return;
    const minC = Math.max(0, Math.floor(viewRect.x / this.tileWidth) - 1);
    const maxC = Math.min(this.width - 1, Math.floor((viewRect.x + viewRect.w) / this.tileWidth) + 1);
    const minR = Math.max(0, Math.floor(viewRect.y / this.tileHeight) - 1);
    const maxR = Math.min(this.height - 1, Math.floor((viewRect.y + viewRect.h) / this.tileHeight) + 1);

    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * layer.opacity * alphaMul;
    const data = layer.data;
    const cols = this.columns;
    const tw = this.tileWidth;
    const th = this.tileHeight;
    for (let r = minR; r <= maxR; r++) {
      const rowOff = r * layer.width;
      const dy = r * th;
      for (let c = minC; c <= maxC; c++) {
        const rawGid = data[rowOff + c] || 0;
        if (rawGid === 0) continue;
        const gid = rawGid & 0x1FFFFFFF;
        if (!allowGid(gid)) continue;
        const flipH = (rawGid & 0x80000000) !== 0;
        const flipV = (rawGid & 0x40000000) !== 0;
        const idx = gid - 1;
        const sx = (idx % cols) * tw;
        const sy = Math.floor(idx / cols) * th;
        const dx = c * tw;
        if (!flipH && !flipV) {
          ctx.drawImage(this.tilesetImg, sx, sy, tw, th, dx, dy, tw, th);
        } else {
          ctx.save();
          ctx.translate(dx + (flipH ? tw : 0), dy + (flipV ? th : 0));
          ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
          ctx.drawImage(this.tilesetImg, sx, sy, tw, th, 0, 0, tw, th);
          ctx.restore();
        }
      }
    }
    ctx.globalAlpha = prevAlpha;
  }

  // -----------------------------------------------------------------------------------
  // ## drawMaskedPanelLayer() — HULL CUTAWAY PANEL WITH RADIAL CAPTAIN SPOTLIGHT
  //   WHAT : Draws Layer 7 (exterior right-side fuselage skin). When `useSpotlight` is
  //          true (door open, Black Box not yet solved), punches a feathered circular
  //          reveal hole around the captain so nearby interior is visible while distant
  //          sections stay veiled behind hull plating.
  //   USES : Offscreen `this.maskCanvas` / `this.mctx`, `createRadialGradient()`,
  //          and `globalCompositeOperation = 'destination-out'`.
  //   WHY  : Using an offscreen canvas prevents `destination-out` from erasing the
  //          already-drawn interior decks/background on `mainCtx`.
  //   HOW  : Matches the exact camera transform on `mctx`, draws Layer 7, carves a
  //          95px→185px gradient hole centered at `(capX, capY - 42)`, then composites
  //          the masked result back onto `mainCtx` in screen space.
  // -----------------------------------------------------------------------------------
  drawMaskedPanelLayer(mainCtx, cam, viewRect, panelAlpha, capX, capY, useSpotlight) {
    if (panelAlpha <= 0.01) return;
    if (!useSpotlight) {
      this.drawLayerRange(mainCtx, 7, 7, viewRect, panelAlpha);
      return;
    }

    const mctx = this.mctx;
    mctx.save();
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.imageSmoothingEnabled = false;
    mctx.clearRect(0, 0, 1280, 720);

    // Apply identical camera transform onto offscreen mask canvas
    mctx.translate(640, 360);
    mctx.scale(cam.zoom, cam.zoom);
    mctx.translate(-cam.target.x, -cam.target.y);
    this.drawLayerRange(mctx, 7, 7, viewRect, panelAlpha);

    // Punch feathered 75% opacity hole around Captain (leaving 0.25 local reveal)
    const cx = capX;
    const cy = capY - 42;
    const rIn = 95;
    const rOut = 185;
    const grad = mctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
    grad.addColorStop(0, 'rgba(0,0,0,0.75)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.globalCompositeOperation = 'destination-out';
    mctx.fillStyle = grad;
    mctx.beginPath();
    mctx.arc(cx, cy, rOut + 2, 0, Math.PI * 2);
    mctx.fill();
    mctx.restore();

    mainCtx.save();
    mainCtx.setTransform(1, 0, 0, 1, 0, 0);
    mainCtx.imageSmoothingEnabled = false;
    mainCtx.drawImage(this.maskCanvas, 0, 0);
    mainCtx.restore();
  }
}

// -------------------------------------------------------------------------------------
// ## rectsOverlap() — AXIS-ALIGNED BOUNDING BOX (AABB) TEST
//   WHAT : Returns true if two `{ x, y, w, h }` rectangles overlap strictly.
//   USED : Called by CaptainController and SoldierCrowd for walls, doors, and portals.
// -------------------------------------------------------------------------------------
export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
