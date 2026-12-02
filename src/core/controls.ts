import type { PlayerState, Vec2 } from './types';

export const TURN_SPEED_RAD_PER_SEC = 2.45;
export const JUMP_INITIAL_VEL_MPS = 15.8;
export const JUMP_GRAVITY_MPS2 = 36.0;
export const JUMP_GROUND_CLEAR_HEIGHT = 0.55;
export const JUMP_DODGE_HEIGHT = 1.15;

export interface LocomotionInput {
  turn: number;
  forward: number;
  jumpPressed: boolean;
}

export interface LocomotionStepResult {
  justJumped: boolean;
  justLanded: boolean;
  forwardDir: Vec2;
}

export function normalizeYaw(yaw: number): number {
  let a = yaw % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function yawToForward(yaw: number): Vec2 {
  return {
    x: Math.sin(yaw),
    y: -Math.cos(yaw),
  };
}

export function stepPlayerLocomotion(
  player: PlayerState,
  input: LocomotionInput,
  runSpeedMps: number,
  dt: number,
): LocomotionStepResult {
  const clampedTurn = Math.max(-1, Math.min(1, input.turn));
  const clampedForward = Math.max(0, Math.min(1, input.forward));

  const airTurnMult = player.jumpHeight > 0.05 ? 0.68 : 1;
  player.turnRate = clampedTurn;
  player.yaw = normalizeYaw(player.yaw + clampedTurn * TURN_SPEED_RAD_PER_SEC * airTurnMult * dt);

  const forwardDir = yawToForward(player.yaw);
  player.facingX = forwardDir.x;
  player.facingY = forwardDir.y;

  let justJumped = false;
  let justLanded = false;

  if (input.jumpPressed && player.jumpHeight <= 0.02 && player.jumpVel <= 0) {
    player.jumpVel = JUMP_INITIAL_VEL_MPS;
    player.jumpHeight = 0.01;
    player.landingBounce = 0;
    justJumped = true;
  }

  if (player.jumpHeight > 0 || player.jumpVel > 0) {
    player.jumpHeight += player.jumpVel * dt;
    player.jumpVel -= JUMP_GRAVITY_MPS2 * dt;
    if (player.jumpHeight <= 0) {
      player.jumpHeight = 0;
      player.jumpVel = 0;
      player.landingBounce = 1;
      justLanded = true;
    }
  } else if (player.landingBounce > 0) {
    player.landingBounce = Math.max(0, player.landingBounce - dt * 6.5);
  }

  const speed = clampedForward * runSpeedMps;
  if (player.jumpHeight > 0.05) {
    const targetVx = forwardDir.x * speed;
    const targetVy = forwardDir.y * speed;
    const airBlend = clampedForward > 0.05 ? Math.min(1, dt * 6.2) : Math.min(1, dt * 1.4);
    player.vx += (targetVx - player.vx) * airBlend;
    player.vy += (targetVy - player.vy) * airBlend;
  } else {
    player.vx = forwardDir.x * speed;
    player.vy = forwardDir.y * speed;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  return { justJumped, justLanded, forwardDir };
}
