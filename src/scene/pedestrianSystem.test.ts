import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INDOOR_WALK_ROUTES,
  computeClosedPathLength,
  computeWalkingLimbAngles,
  sampleClosedLoopPose,
  shortestAngleLerp,
} from './pedestrianSystem';

test('sampleClosedLoopPose wraps seamlessly around closed corridor loops and computes heading yaw', () => {
  const square = [
    { x: 0, z: 0 },
    { x: 0, z: 4 },
    { x: 4, z: 4 },
    { x: 4, z: 0 },
  ];
  const len = computeClosedPathLength(square);
  assert.equal(len, 16);

  const midFirst = sampleClosedLoopPose(square, 2);
  assert.ok(Math.abs(midFirst.x - 0) < 1e-6);
  assert.ok(Math.abs(midFirst.z - 2) < 1e-6);
  assert.ok(Math.abs(midFirst.yaw - 0) < 1e-6); // Facing +Z

  const midSecond = sampleClosedLoopPose(square, 6);
  assert.ok(Math.abs(midSecond.x - 2) < 1e-6);
  assert.ok(Math.abs(midSecond.z - 4) < 1e-6);
  assert.ok(Math.abs(midSecond.yaw - Math.PI / 2) < 1e-6); // Facing +X

  const wrapped = sampleClosedLoopPose(square, 18);
  assert.ok(Math.abs(wrapped.x - midFirst.x) < 1e-6);
  assert.ok(Math.abs(wrapped.z - midFirst.z) < 1e-6);
});

test('all INDOOR_WALK_ROUTES stay inside building bounds and avoid classroom boxes and center benches', () => {
  for (const route of INDOOR_WALK_ROUTES) {
    const len = computeClosedPathLength(route.waypoints);
    assert.ok(len > 8, `Route ${route.id} should have non-trivial perimeter`);

    const steps = 60;
    for (let i = 0; i < steps; i++) {
      const p = sampleClosedLoopPose(route.waypoints, (len * i) / steps);
      // Must stay strictly inside the interior hall bounds (-12.5..12.5 x, -12..12.5 z)
      assert.ok(Math.abs(p.x) <= 12.2, `${route.id} out of X bounds at ${p.x}`);
      assert.ok(p.z >= -11.6 && p.z <= 12.2, `${route.id} out of Z bounds at ${p.z}`);

      // Must stay outside classroom interior footprints (x in [-9.6,-3.4] or [3.4,9.6], z in [-8.3, 8.3])
      const inLeftRoomsX = p.x > -9.6 && p.x < -3.35;
      const inRightRoomsX = p.x > 3.35 && p.x < 9.6;
      const inRoomsZ = p.z > -8.3 && p.z < 8.3;
      assert.equal((inLeftRoomsX || inRightRoomsX) && inRoomsZ, false, `${route.id} clipped room at (${p.x}, ${p.z})`);

      // Must clear central corridor benches (|x| < 0.55 around z=±3.2)
      const hitsBenchX = Math.abs(p.x) < 0.55;
      const hitsBenchZ = Math.abs(p.z - 3.2) < 1.05 || Math.abs(p.z + 3.2) < 1.05;
      assert.equal(hitsBenchX && hitsBenchZ, false, `${route.id} clipped bench at (${p.x}, ${p.z})`);
    }
  }
});

test('computeWalkingLimbAngles alternates left/right arms and legs in counter-phase', () => {
  const a = computeWalkingLimbAngles(0.5);
  assert.equal(Math.sign(a.leftLegRotX), -Math.sign(a.rightLegRotX));
  assert.equal(Math.sign(a.leftArmRotX), -Math.sign(a.leftLegRotX));
  assert.ok(a.bobY >= 0);

  const yawTurn = shortestAngleLerp(Math.PI * 0.9, -Math.PI * 0.9, 0.5);
  assert.ok(Math.abs(Math.abs(yawTurn) - Math.PI) < 0.05);
});
