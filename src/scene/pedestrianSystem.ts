export interface WalkWaypoint {
  x: number;
  z: number;
}

export interface PedestrianRouteSpec {
  id: string;
  role: 'student' | 'teacher' | 'staff';
  shirtHex: number;
  pantsHex: number;
  hairHex: number;
  hasBackpack: boolean;
  speed: number;
  initialProgress: number;
  waypoints: WalkWaypoint[];
}

export interface SampledPose {
  x: number;
  z: number;
  yaw: number;
  totalLength: number;
}

export interface WalkingLimbAngles {
  leftLegRotX: number;
  rightLegRotX: number;
  leftArmRotX: number;
  rightArmRotX: number;
  bobY: number;
  headYaw: number;
}

/**
 * Closed-loop indoor paths mapped safely inside the building floor & central corridor
 * (clear of center benches at x=0, z=±3.2, room walls at x=±3.4, and outer columns).
 */
export const INDOOR_WALK_ROUTES: PedestrianRouteSpec[] = [
  {
    id: 'corridor-left-rooms',
    role: 'student',
    shirtHex: 0x38bdf8,
    pantsHex: 0x1e293b,
    hairHex: 0x292524,
    hasBackpack: true,
    speed: 1.35,
    initialProgress: 0.08,
    // Walks directly past rooms 101 -> 102 -> 103 and returns via center-right gap
    waypoints: [
      { x: -1.85, z: -7.8 },
      { x: -1.85, z: 8.4 },
      { x: -1.1, z: 8.6 },
      { x: -1.1, z: -7.8 },
    ],
  },
  {
    id: 'corridor-right-rooms',
    role: 'student',
    shirtHex: 0xf472b6,
    pantsHex: 0x334155,
    hairHex: 0x451a03,
    hasBackpack: true,
    speed: 1.25,
    initialProgress: 0.45,
    // Walks directly past rooms 106 -> 105 -> 104
    waypoints: [
      { x: 1.85, z: 8.4 },
      { x: 1.85, z: -7.8 },
      { x: 1.1, z: -7.8 },
      { x: 1.1, z: 8.4 },
    ],
  },
  {
    id: 'corridor-teacher-patrol',
    role: 'teacher',
    shirtHex: 0x1d4ed8,
    pantsHex: 0x0f172a,
    hairHex: 0x1e293b,
    hasBackpack: false,
    speed: 1.05,
    initialProgress: 0.22,
    // Figure-loop passing front of left & right classrooms through the middle gap (z=0) and entrance lobby
    waypoints: [
      { x: -2.05, z: -6.2 },
      { x: -2.05, z: 0 },
      { x: 2.05, z: 0 },
      { x: 2.05, z: 6.4 },
      { x: 1.35, z: 10.6 },
      { x: -1.35, z: 10.6 },
      { x: -2.05, z: 6.4 },
      { x: -2.05, z: 0 },
    ],
  },
  {
    id: 'lobby-to-room-103-106',
    role: 'student',
    shirtHex: 0xfbbf24,
    pantsHex: 0x1e293b,
    hairHex: 0x292524,
    hasBackpack: true,
    speed: 1.42,
    initialProgress: 0.62,
    // Walks from main lobby through building portal to front of rooms 103 & 106
    waypoints: [
      { x: -4.2, z: 10.8 },
      { x: -1.45, z: 10.6 },
      { x: -1.45, z: 5.2 },
      { x: 1.45, z: 5.2 },
      { x: 1.45, z: 10.6 },
      { x: 4.2, z: 10.8 },
      { x: 0, z: 11.4 },
    ],
  },
  {
    id: 'building-outer-gallery-west',
    role: 'staff',
    shirtHex: 0x10b981,
    pantsHex: 0x334155,
    hairHex: 0x78350f,
    hasBackpack: false,
    speed: 1.18,
    initialProgress: 0.35,
    // Walks along the west interior concourse & front lobby inside the building
    waypoints: [
      { x: -11.0, z: -9.8 },
      { x: -11.0, z: 10.6 },
      { x: -4.5, z: 10.6 },
      { x: -4.5, z: 11.5 },
      { x: -11.4, z: 11.5 },
      { x: -11.4, z: -9.8 },
    ],
  },
  {
    id: 'building-outer-gallery-east-back',
    role: 'student',
    shirtHex: 0xa78bfa,
    pantsHex: 0x1e293b,
    hairHex: 0x292524,
    hasBackpack: true,
    speed: 1.3,
    initialProgress: 0.72,
    // Walks along the east & rear interior gallery inside the building
    waypoints: [
      { x: 11.1, z: 10.6 },
      { x: 11.1, z: -10.5 },
      { x: -10.2, z: -10.5 },
      { x: -10.2, z: -11.2 },
      { x: 11.7, z: -11.2 },
      { x: 11.7, z: 10.6 },
    ],
  },
  {
    id: 'corridor-north-loop',
    role: 'student',
    shirtHex: 0xfb7185,
    pantsHex: 0x334155,
    hairHex: 0x292524,
    hasBackpack: true,
    speed: 1.28,
    initialProgress: 0.14,
    // Walks past rooms 101 & 104 across north corridor link
    waypoints: [
      { x: -2.0, z: -7.8 },
      { x: 2.0, z: -7.8 },
      { x: 2.0, z: -4.6 },
      { x: -2.0, z: -4.6 },
    ],
  },
];

export function computeClosedPathLength(waypoints: readonly WalkWaypoint[]): number {
  if (waypoints.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < waypoints.length; i++) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % waypoints.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

export function sampleClosedLoopPose(
  waypoints: readonly WalkWaypoint[],
  distanceTraveled: number,
): SampledPose {
  if (waypoints.length === 0) {
    return { x: 0, z: 0, yaw: 0, totalLength: 0 };
  }
  if (waypoints.length === 1) {
    return { x: waypoints[0].x, z: waypoints[0].z, yaw: 0, totalLength: 0 };
  }

  const totalLength = computeClosedPathLength(waypoints);
  if (totalLength <= 1e-6) {
    return { x: waypoints[0].x, z: waypoints[0].z, yaw: 0, totalLength: 0 };
  }

  let remaining = ((distanceTraveled % totalLength) + totalLength) % totalLength;

  for (let i = 0; i < waypoints.length; i++) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % waypoints.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen <= 1e-6) continue;

    if (remaining <= segLen || i === waypoints.length - 1) {
      const t = Math.min(Math.max(remaining / segLen, 0), 1);
      return {
        x: a.x + dx * t,
        z: a.z + dz * t,
        yaw: Math.atan2(dx, dz),
        totalLength,
      };
    }
    remaining -= segLen;
  }

  return { x: waypoints[0].x, z: waypoints[0].z, yaw: 0, totalLength };
}

export function shortestAngleLerp(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(Math.max(alpha, 0), 1);
}

export function computeWalkingLimbAngles(distanceTraveled: number, phaseOffset = 0): WalkingLimbAngles {
  const cycle = distanceTraveled * 3.4 + phaseOffset;
  const swing = Math.sin(cycle);
  return {
    leftLegRotX: swing * 0.58,
    rightLegRotX: -swing * 0.58,
    leftArmRotX: -swing * 0.44,
    rightArmRotX: swing * 0.44,
    bobY: Math.abs(Math.cos(cycle)) * 0.035,
    headYaw: Math.sin(cycle * 0.35) * 0.14,
  };
}
