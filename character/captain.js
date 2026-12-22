// =====================================================================================
// # CAPTAIN PILOT CONTROLLER (web/src/captain.js)
//   WHAT : Player character physics, 4-direction idle, 360° turnaround spin, walking,
//          rail-ladder climbing, headroom-checked jump, AABB collision, and station detection.
//   USES : `rectsOverlap()` from `./map.js`, Tiled object groups (`Collision_Floors`,
//          `Climbable_Rails`, `Equipment_Inspect`, `Spawn_And_NPCs`), sprite sheet 64×96.
//   WHY  : Keeps the hitbox (26×82) narrower than the sprite frame (64×96) so the captain
//          slides smoothly past ladder rails and bulkheads without snagging shoulders.
// =====================================================================================

import { rectsOverlap } from '../core/map.js';

export const Facing = { FRONT: 0, RIGHT: 1, BACK: 2, LEFT: 3 };

export class CaptainController {
  static FW = 64;
  static FH = 96;
  static HIT_W = 26;
  static HIT_H = 82;

  constructor() {
    this.sheet = null;
    this.x = 2128;
    this.y = 800;
    this.vx = 0;
    this.vy = 0;

    this.facing = Facing.LEFT;
    this.onGround = false;
    this.climbing = false;
    this.dropThroughTimer = 0;

    this.turning = false;
    this.turnDir = 1;
    this.turnTimer = 0;
    this.turnFramesLeft = 0;

    this.animTimer = 0;
    this.curRow = 0;
    this.curCol = 3;

    this.stateLabel = 'IDLE (LEFT)';
    this.activeLadder = null;
    this.nearbyStation = null;
    this.cockpitDoorUnlocked = false;
    this.nearLockedDoor = false;
    this.holdingBlueprint = false;
    this.heldBlueprintNum = 0;
  }

  // -----------------------------------------------------------------------------------
  // ## hitbox() & spawnFromMap() — COLLISION BOX & INITIAL COCKPIT PLACEMENT
  //   WHAT : `hitbox()` returns foot-anchored AABB (x centered, y = feet bottom).
  //          `spawnFromMap()` resets velocity/flags and places captain on `Flight_Deck`
  //          at `Captain_Spawn` inside the locked cockpit facing left toward the door.
  //   USES : `map.findGroup('Collision_Floors')`, `map.findGroup('Spawn_And_NPCs')`.
  // -----------------------------------------------------------------------------------
  hitbox() {
    return {
      x: this.x - CaptainController.HIT_W * 0.5,
      y: this.y - CaptainController.HIT_H,
      w: CaptainController.HIT_W,
      h: CaptainController.HIT_H,
    };
  }

  spawnFromMap(map) {
    this.cockpitDoorUnlocked = false;
    this.climbing = false;
    this.turning = false;
    this.onGround = true;
    this.activeLadder = null;
    this.nearbyStation = null;
    this.nearLockedDoor = false;
    this.holdingBlueprint = false;
    this.heldBlueprintNum = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = Facing.LEFT;
    this.curRow = 0;
    this.curCol = this.facing;
    this.stateLabel = 'IDLE (LEFT)';

    let flightDeckY = 800;
    const cols = map.findGroup('Collision_Floors');
    if (cols) {
      for (const c of cols.objects) {
        if (c.name === 'Flight_Deck') { flightDeckY = c.rect.y; break; }
      }
    }
    const sp = map.findGroup('Spawn_And_NPCs');
    if (sp) {
      for (const obj of sp.objects) {
        if (obj.name === 'Captain_Spawn') {
          this.x = obj.rect.x + obj.rect.w * 0.5;
          this.y = flightDeckY;
          return;
        }
      }
    }
    this.x = 2128;
    this.y = flightDeckY;
  }

  // -----------------------------------------------------------------------------------
  // ## update() — FIXED-TIMESTEP MOVEMENT, LADDER, COLLISION & PROXIMITY PIPELINE
  //   HOW  : Runs in 4 sequential stages every frame:
  //          1) Ladder overlap detection (`Climbable_Rails`) & optional Q/E 360° spin.
  //          2) Ladder enter/climb loop (clamps Y to `upper_y_tile..lower_y_tile`, centers X).
  //          3) Ground movement, headroom-checked jump/drop-through, gravity (980 px/s²),
  //             separate X then Y collision passes (with <=34px step-up onto tail step).
  //          4) Proximity checks for `nearLockedDoor` and `nearbyStation` (`Equipment_Inspect`).
  // -----------------------------------------------------------------------------------
  update(dt, input, map, climbSpeed = 165, walkSpeed = 230) {
    const colGroup = map.findGroup('Collision_Floors');
    const railGroup = map.findGroup('Climbable_Rails');
    const eqGroup = map.findGroup('Equipment_Inspect');

    if (this.dropThroughTimer > 0) this.dropThroughTimer -= dt;

    // 1. Overlapping rail ladder
    this.activeLadder = null;
    if (railGroup) {
      for (const r of railGroup.objects) {
        const ladCx = r.rect.x + r.rect.w * 0.5;
        if (Math.abs(this.x - ladCx) <= 22 && this.y >= r.rect.y + 8 && this.y <= r.rect.y + r.rect.h + 14) {
          this.activeLadder = r;
          break;
        }
      }
    }

    // 2. Turnaround spin trigger (Q / E)
    if (!this.climbing && (input.turnLeft || input.turnRight)) {
      this.turning = true;
      this.turnDir = input.turnRight ? 1 : -1;
      this.turnTimer = 0;
      this.turnFramesLeft = 8;
    }

    // 3. Enter ladder climbing
    if (!this.climbing && this.activeLadder && (input.up || input.down)) {
      const upperY = parseInt(this.activeLadder.prop('upper_y_tile', '24'), 10) * 32 + 32;
      const lowerY = parseInt(this.activeLadder.prop('lower_y_tile', '28'), 10) * 32 + 32;
      if ((input.up && this.y > upperY + 2) || (input.down && this.y < lowerY - 2)) {
        this.climbing = true;
        this.turning = false;
        this.vx = 0;
        this.vy = 0;
      }
    }

    if (this.climbing) {
      if (!this.activeLadder) {
        this.climbing = false;
      } else {
        const ladCx = this.activeLadder.rect.x + this.activeLadder.rect.w * 0.5;
        this.x += (ladCx - this.x) * Math.min(1, dt * 14);
        const upperY = parseInt(this.activeLadder.prop('upper_y_tile', '24'), 10) * 32 + 32;
        const lowerY = parseInt(this.activeLadder.prop('lower_y_tile', '28'), 10) * 32 + 32;

        let climbVel = 0;
        if (input.up) climbVel = -climbSpeed;
        else if (input.down) climbVel = climbSpeed;
        this.y = Math.max(upperY, Math.min(lowerY, this.y + climbVel * dt));
        this.vy = climbVel;
        this.vx = 0;
        this.facing = Facing.BACK;

        if (this.y <= upperY + 0.5 && !input.down) {
          this.y = upperY; this.climbing = false; this.onGround = true; this.vy = 0;
        } else if (this.y >= lowerY - 0.5 && !input.up) {
          this.y = lowerY; this.climbing = false; this.onGround = true; this.vy = 0;
        } else if (input.jump) {
          this.climbing = false; this.vy = -210;
        }

        this.curRow = 6;
        if (Math.abs(climbVel) > 1) {
          this.animTimer += dt * 9;
          this.curCol = Math.floor(this.animTimer) % 8;
        }
        this.stateLabel = Math.abs(climbVel) > 1 ? 'CLIMBING RAIL LADDER' : 'HOLDING RAIL LADDER';
      }
    }

    if (!this.climbing) {
      let moveX = 0;
      if (input.right && !input.left) moveX = 1;
      else if (input.left && !input.right) moveX = -1;

      this.vx = moveX * walkSpeed;

      if (moveX > 0 && this.facing === Facing.LEFT && !this.turning) {
        this.turning = true; this.turnDir = -1; this.turnTimer = 0; this.turnFramesLeft = 3;
        this.facing = Facing.RIGHT;
      } else if (moveX < 0 && this.facing === Facing.RIGHT && !this.turning) {
        this.turning = true; this.turnDir = 1; this.turnTimer = 0; this.turnFramesLeft = 3;
        this.facing = Facing.LEFT;
      } else if (moveX > 0) this.facing = Facing.RIGHT;
      else if (moveX < 0) this.facing = Facing.LEFT;
      else if (input.down && !this.activeLadder) this.facing = Facing.FRONT;
      else if (input.up && !this.activeLadder) this.facing = Facing.BACK;

      let headroom = 1000;
      if (colGroup) {
        const headTop = this.y - CaptainController.HIT_H;
        for (const obj of colGroup.objects) {
          const horizOverlap =
            this.x + CaptainController.HIT_W * 0.5 > obj.rect.x &&
            this.x - CaptainController.HIT_W * 0.5 < obj.rect.x + obj.rect.w;
          if (!horizOverlap) continue;
          if (obj.type === 'solid_ceiling' || (obj.type === 'oneway_platform' && obj.rect.y + obj.rect.h <= this.y - 40)) {
            const ceilBot = obj.rect.y + obj.rect.h;
            if (ceilBot <= headTop + 4) {
              headroom = Math.min(headroom, headTop - ceilBot);
            }
          }
        }
      }

      if (this.onGround && input.jump) {
        if (input.down) {
          this.dropThroughTimer = 0.22;
          this.y += 4;
          this.onGround = false;
        } else if (headroom >= 22) {
          this.vy = -255;
          this.onGround = false;
        }
      }

      this.vy = Math.min(760, this.vy + 980 * dt);

      const nextX = Math.max(333, Math.min(2207, this.x + this.vx * dt));
      const hbX = {
        x: nextX - CaptainController.HIT_W * 0.5,
        y: this.y - CaptainController.HIT_H,
        w: CaptainController.HIT_W,
        h: CaptainController.HIT_H - 2,
      };
      let blockedX = false;
      if (colGroup) {
        for (const obj of colGroup.objects) {
          if (obj.type === 'locked_door' && !this.cockpitDoorUnlocked) {
            if (rectsOverlap(hbX, obj.rect)) { blockedX = true; break; }
          } else if (obj.type === 'solid_wall') {
            if (rectsOverlap(hbX, obj.rect)) { blockedX = true; break; }
          } else if (obj.type === 'solid_floor') {
            if (rectsOverlap(hbX, obj.rect)) {
              const stepHeight = this.y - obj.rect.y;
              if (this.onGround && stepHeight > 0 && stepHeight <= 34) {
                this.y = obj.rect.y;
                hbX.y = this.y - CaptainController.HIT_H;
              } else {
                blockedX = true;
                break;
              }
            }
          }
        }
      }
      if (!blockedX) this.x = nextX;
      else this.vx = 0;

      const prevY = this.y;
      let nextY = this.y + this.vy * dt;
      this.onGround = false;

      if (colGroup && this.vy < 0) {
        const prevHead = prevY - CaptainController.HIT_H;
        const nextHead = nextY - CaptainController.HIT_H;
        for (const obj of colGroup.objects) {
          const horizOverlap =
            this.x + CaptainController.HIT_W * 0.5 > obj.rect.x &&
            this.x - CaptainController.HIT_W * 0.5 < obj.rect.x + obj.rect.w;
          if (!horizOverlap) continue;
          if (obj.type === 'solid_ceiling' || (obj.type === 'oneway_platform' && obj.rect.y + obj.rect.h <= prevY - 40)) {
            const ceilBot = obj.rect.y + obj.rect.h;
            if (prevHead >= ceilBot - 6 && nextHead <= ceilBot) {
              nextY = ceilBot + CaptainController.HIT_H;
              this.vy = 0;
            }
          }
        }
      } else if (colGroup && this.vy >= 0) {
        for (const obj of colGroup.objects) {
          const horizOverlap =
            this.x + CaptainController.HIT_W * 0.5 > obj.rect.x &&
            this.x - CaptainController.HIT_W * 0.5 < obj.rect.x + obj.rect.w;
          if (!horizOverlap) continue;
          if (obj.type === 'solid_floor') {
            if (prevY <= obj.rect.y + 8 && nextY >= obj.rect.y) {
              nextY = obj.rect.y;
              this.vy = 0;
              this.onGround = true;
            }
          } else if (obj.type === 'oneway_platform' && this.dropThroughTimer <= 0) {
            if (prevY <= obj.rect.y + 8 && nextY >= obj.rect.y) {
              nextY = obj.rect.y;
              this.vy = 0;
              this.onGround = true;
            }
          }
        }
      }
      this.y = nextY;

      if (this.turning) {
        this.turnTimer += dt * 12;
        const step = Math.floor(this.turnTimer);
        if (step >= this.turnFramesLeft) {
          this.turning = false;
        } else {
          this.curRow = 1;
          if (this.turnFramesLeft === 8) {
            const base = this.facing === Facing.RIGHT ? 2 : (this.facing === Facing.LEFT ? 6 : (this.facing === Facing.BACK ? 4 : 0));
            this.curCol = (base + this.turnDir * step + 80) % 8;
          } else {
            this.curCol = ((this.facing === Facing.RIGHT ? 7 - step : 1 + step) + 8) % 8;
          }
          this.stateLabel = 'TURNING AROUND';
        }
      }

      if (!this.turning) {
        if (Math.abs(this.vx) > 5) {
          this.curRow = this.facing === Facing.RIGHT ? 2 : 3;
          this.animTimer += dt * 10;
          this.curCol = Math.floor(this.animTimer) % 8;
          this.stateLabel = this.facing === Facing.RIGHT ? 'WALKING RIGHT' : 'WALKING LEFT';
        } else if (input.down && !this.activeLadder) {
          this.curRow = 4;
          this.animTimer += dt * 8;
          this.curCol = Math.floor(this.animTimer) % 6;
          this.stateLabel = 'FACING FRONT';
        } else if (input.up && !this.activeLadder) {
          this.curRow = 5;
          this.animTimer += dt * 8;
          this.curCol = Math.floor(this.animTimer) % 6;
          this.stateLabel = 'FACING BACK';
        } else {
          this.curRow = 0;
          this.curCol = this.facing;
          const fn = ['FRONT', 'RIGHT', 'BACK', 'LEFT'];
          this.stateLabel = `IDLE (${fn[this.facing]})`;
        }
      }
    }

    // 4. Proximity detection
    this.nearLockedDoor = false;
    if (colGroup && !this.cockpitDoorUnlocked) {
      const hb = this.hitbox();
      for (const obj of colGroup.objects) {
        if (obj.type === 'locked_door') {
          const expanded = { x: obj.rect.x - 36, y: obj.rect.y - 16, w: obj.rect.w + 72, h: obj.rect.h + 32 };
          if (rectsOverlap(hb, expanded)) this.nearLockedDoor = true;
        }
      }
    }

    this.nearbyStation = null;
    if (eqGroup) {
      const hb = this.hitbox();
      for (const obj of eqGroup.objects) {
        if (rectsOverlap(hb, obj.rect)) {
          this.nearbyStation = obj;
          break;
        }
      }
    }
  }

  // -----------------------------------------------------------------------------------
  // ## draw() — GROUND SHADOW & SPRITE SHEET FRAME BLIT
  //   WHAT : Draws an elliptical shadow while grounded, then slices cell `(curCol, curRow)`
  //          from the 64×96 captain spritesheet anchored at feet `(x, y)`.
  //   USES : `ctx.ellipse()`, `ctx.drawImage()` 9-argument sub-rect blit.
  // -----------------------------------------------------------------------------------
  draw(ctx) {
    if (!this.sheet) return;
    const fw = CaptainController.FW;
    const fh = CaptainController.FH;
    if (this.onGround) {
      ctx.fillStyle = 'rgba(0,0,0,0.43)';
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y) - 1, 16, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(
      this.sheet,
      this.curCol * fw, this.curRow * fh, fw, fh,
      Math.round(this.x - fw * 0.5), Math.round(this.y - 92), fw, fh
    );

    // Carried cyanotype blueprint scroll once collected from crew with [TAB]
    if (this.holdingBlueprint) {
      const bob = (!this.climbing && Math.abs(this.vx) > 5) ? Math.sin(this.animTimer * 1.6) * 2.5 : 0;
      const cx = Math.round(this.x);
      const cy = Math.round(this.y - 44 + bob);
      let sx = cx + 10, sy = cy;
      let rot = 0.25;
      if (this.climbing) {
        sx = cx + 11; sy = Math.round(this.y - 34); rot = 0.05;
      } else if (this.facing === Facing.LEFT) {
        sx = cx - 12; rot = -0.35;
      } else if (this.facing === Facing.RIGHT) {
        sx = cx + 12; rot = 0.35;
      } else if (this.facing === Facing.FRONT) {
        sx = cx + 10; sy = cy + 2; rot = 0.18;
      } else {
        sx = cx - 10; sy = cy + 2; rot = -0.18;
      }
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      // Rolled cyanotype blueprint cylinder
      ctx.fillStyle = 'rgba(10, 30, 56, 0.9)';
      ctx.fillRect(-5, -10, 12, 22); // subtle shadow
      ctx.fillStyle = '#1868c8';
      ctx.fillRect(-5, -11, 10, 22);
      ctx.fillStyle = '#4aa8ff';
      ctx.fillRect(-5, -11, 3, 22);
      // Crisp white schematic rings & center rubber band tie
      ctx.fillStyle = '#eef8ff';
      ctx.fillRect(-4, -6, 8, 2);
      ctx.fillRect(-4, 4, 8, 2);
      ctx.fillStyle = '#e8c458';
      ctx.fillRect(-5, -1, 10, 3);
      ctx.strokeStyle = '#bce6ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(-5, -11, 10, 22);
      ctx.restore();
    }
  }
}
