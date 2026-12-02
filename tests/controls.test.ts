import { describe, expect, it } from 'vitest';
import {
  JUMP_DODGE_HEIGHT,
  stepPlayerLocomotion,
  TURN_SPEED_RAD_PER_SEC,
  yawToForward,
} from '../src/core/controls';
import type { PlayerState } from '../src/core/types';

function makePlayer(): PlayerState {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    yaw: 0,
    turnRate: 0,
    jumpHeight: 0,
    jumpVel: 0,
    landingBounce: 0,
    facingX: 0,
    facingY: -1,
    radius: 1.2,
    hp: 5,
    maxHp: 5,
    invulnTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirY: -1,
    graceTimer: 0,
    slowedTimer: 0,
    faithGauge: 0,
    afterimages: [],
  };
}

describe('stepPlayerLocomotion', () => {
  it('上で初期前方向（北: -Z）へ進み、左右なしなら向きが変わらない', () => {
    const p = makePlayer();
    stepPlayerLocomotion(p, { turn: 0, forward: 1, jumpPressed: false }, 14, 0.5);
    expect(p.yaw).toBeCloseTo(0, 5);
    expect(p.x).toBeCloseTo(0, 5);
    expect(p.y).toBeCloseTo(-7, 5);
  });

  it('右入力で時計回り（+yaw）に旋回し、上入力で右方向（+X）へ進む', () => {
    const p = makePlayer();
    const quarterTurnSec = (Math.PI / 2) / TURN_SPEED_RAD_PER_SEC;
    stepPlayerLocomotion(p, { turn: 1, forward: 0, jumpPressed: false }, 14, quarterTurnSec);

    expect(p.yaw).toBeCloseTo(Math.PI / 2, 3);
    const fwd = yawToForward(p.yaw);
    expect(fwd.x).toBeCloseTo(1, 3);
    expect(fwd.y).toBeCloseTo(0, 3);

    stepPlayerLocomotion(p, { turn: 0, forward: 1, jumpPressed: false }, 10, 1);
    expect(p.x).toBeCloseTo(10, 2);
    expect(p.y).toBeCloseTo(0, 2);
  });

  it('左入力で反時計回り（-yaw）に旋回し、上入力で左方向（-X）へ進む', () => {
    const p = makePlayer();
    const quarterTurnSec = (Math.PI / 2) / TURN_SPEED_RAD_PER_SEC;
    stepPlayerLocomotion(p, { turn: -1, forward: 0, jumpPressed: false }, 14, quarterTurnSec);

    expect(p.yaw).toBeCloseTo(-Math.PI / 2, 3);
    stepPlayerLocomotion(p, { turn: 0, forward: 1, jumpPressed: false }, 10, 1);
    expect(p.x).toBeCloseTo(-10, 2);
    expect(p.y).toBeCloseTo(0, 2);
  });

  it('下入力でジャンプし、空中回避高度を超えて最終的に地面へ着地する', () => {
    const p = makePlayer();
    const startRes = stepPlayerLocomotion(p, { turn: 0, forward: 1, jumpPressed: true }, 12, 0.016);
    expect(startRes.justJumped).toBe(true);
    expect(p.jumpHeight).toBeGreaterThan(0);

    let maxHeight = p.jumpHeight;
    let landed = false;
    for (let i = 0; i < 80; i++) {
      const r = stepPlayerLocomotion(p, { turn: 0, forward: 1, jumpPressed: false }, 12, 0.016);
      maxHeight = Math.max(maxHeight, p.jumpHeight);
      if (r.justLanded) {
        landed = true;
        break;
      }
    }

    expect(maxHeight).toBeGreaterThan(JUMP_DODGE_HEIGHT * 2);
    expect(landed).toBe(true);
    expect(p.jumpHeight).toBe(0);
    expect(p.landingBounce).toBe(1);
    expect(p.y).toBeLessThan(-5);
  });

  it('空中での二重ジャンプは発生しない', () => {
    const p = makePlayer();
    stepPlayerLocomotion(p, { turn: 0, forward: 0, jumpPressed: true }, 12, 0.1);
    const velAfterStart = p.jumpVel;
    const midRes = stepPlayerLocomotion(p, { turn: 0, forward: 0, jumpPressed: true }, 12, 0.05);
    expect(midRes.justJumped).toBe(false);
    expect(p.jumpVel).toBeLessThan(velAfterStart);
  });
});
