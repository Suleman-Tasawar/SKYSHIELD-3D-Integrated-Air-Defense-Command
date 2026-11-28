import { Vec3 } from './types';

export function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function vecSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function vecScale(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function vecLength(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function vecDistance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function vecNormalize(v: Vec3): Vec3 {
  const len = vecLength(v);
  if (len < 1e-8) {
    return { x: 0, y: 0, z: 1 };
  }
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Predicts where a moving target will be when a projectile of `projectileSpeed`
 * intercepts it (first-order lead calculation, safe for zero velocities).
 */
export function computeLeadPoint(
  shooterPos: Vec3,
  projectileSpeed: number,
  targetPos: Vec3,
  targetVel: Vec3
): Vec3 {
  const dist = vecDistance(shooterPos, targetPos);
  if (projectileSpeed <= 1e-4) return { ...targetPos };
  const leadTime = Math.min(4.0, dist / projectileSpeed);
  return {
    x: targetPos.x + targetVel.x * leadTime,
    y: targetPos.y + targetVel.y * leadTime,
    z: targetPos.z + targetVel.z * leadTime,
  };
}

/**
 * Steers an interceptor velocity vector smoothly toward an intercept point
 * without mutating input vectors and while preserving exact `speed`.
 */
export function steerVelocityToward(
  currentVelocity: Vec3,
  currentPos: Vec3,
  targetPos: Vec3,
  targetVelocity: Vec3,
  speed: number,
  turnRateRadPerSec: number,
  dt: number
): Vec3 {
  const currentDir = vecNormalize(currentVelocity);
  const leadPoint = computeLeadPoint(currentPos, speed, targetPos, targetVelocity);
  const desiredDir = vecNormalize(vecSub(leadPoint, currentPos));

  const dot = Math.max(-1, Math.min(1, vecDot(currentDir, desiredDir)));
  const angle = Math.acos(dot);

  if (angle < 1e-4) {
    return vecScale(desiredDir, speed);
  }

  const maxTurn = Math.max(0, turnRateRadPerSec * dt);
  const t = Math.min(1, maxTurn / angle);

  // Linear blend + renormalize approximates slerp cleanly for small per-frame steps
  const blended = vecNormalize({
    x: currentDir.x + (desiredDir.x - currentDir.x) * t,
    y: currentDir.y + (desiredDir.y - currentDir.y) * t,
    z: currentDir.z + (desiredDir.z - currentDir.z) * t,
  });

  return vecScale(blended, speed);
}

/**
 * Swept closest distance between two moving line segments a0->a1 and b0->b1
 * over a single simulation step (prevents fast missiles from tunneling past planes).
 */
export function sweptSegmentDistance(
  a0: Vec3,
  a1: Vec3,
  b0: Vec3,
  b1: Vec3
): number {
  // Relative motion: treat B as stationary at origin (b0 - a0) and A moving by (da - db)
  const rx0 = a0.x - b0.x;
  const ry0 = a0.y - b0.y;
  const rz0 = a0.z - b0.z;

  const dvx = (a1.x - a0.x) - (b1.x - b0.x);
  const dvy = (a1.y - a0.y) - (b1.y - b0.y);
  const dvz = (a1.z - a0.z) - (b1.z - b0.z);

  const dvLenSq = dvx * dvx + dvy * dvy + dvz * dvz;
  let t = 0;
  if (dvLenSq > 1e-8) {
    t = -(rx0 * dvx + ry0 * dvy + rz0 * dvz) / dvLenSq;
    t = Math.max(0, Math.min(1, t));
  }

  const cx = rx0 + dvx * t;
  const cy = ry0 + dvy * t;
  const cz = rz0 + dvz * t;
  return Math.hypot(cx, cy, cz);
}
