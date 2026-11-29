import { Vec3 } from './types';

export const THEATER_RADIUS = 4800;
export const CITY_CORE_RADIUS = 320;
export const CITY_DISTRICT_RADIUS = 715; // ~10.1x area compared to original 225m city
export const BATTLEFRONT_FRIENDLY_RADIUS = 885;
export const BATTLEFRONT_CLASH_RADIUS = 960;

export interface SitePlacement {
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface RelocationPad {
  id: string;
  name: string;
  x: number;
  z: number;
}

// Initial SAM complexes placed ~1,020–1,080m out along paved highways outside the 10x expanded city
export const SAM_BATTERY_SITES: SitePlacement[] = [
  { id: 'sam-alpha', name: 'ALPHA', x: 0, z: 1020 },
  { id: 'sam-bravo', name: 'BRAVO', x: -940, z: -560 },
  { id: 'sam-charlie', name: 'CHARLIE', x: 960, z: -540 },
];

// Prepared tactical pads for shoot-and-scoot SAM site relocation
export const SAM_RELOCATION_PADS: RelocationPad[] = [
  { id: 'pad-alpha', name: 'PAD-SOUTH (ALPHA)', x: 0, z: 1020 },
  { id: 'pad-bravo', name: 'PAD-NW (BRAVO)', x: -940, z: -560 },
  { id: 'pad-charlie', name: 'PAD-NE (CHARLIE)', x: 960, z: -540 },
  { id: 'pad-delta', name: 'PAD-NORTH (DELTA)', x: 0, z: -1020 },
  { id: 'pad-echo', name: 'PAD-WEST (ECHO)', x: -1040, z: 320 },
  { id: 'pad-foxtrot', name: 'PAD-EAST (FOXTROT)', x: 1060, z: 340 },
];

export const CIWS_SITES: SitePlacement[] = [
  { id: 'ciws-north', name: 'CIWS-N', x: -180, z: -340 },
  { id: 'ciws-south', name: 'CIWS-S', x: 185, z: 340 },
  { id: 'ciws-east', name: 'CIWS-E', x: 350, z: -165 },
  { id: 'ciws-west', name: 'CIWS-W', x: -350, z: 165 },
];

export interface LandmarkSite {
  id: string;
  kind: 'hospital' | 'school';
  name: string;
  x: number;
  z: number;
}

export const CITY_LANDMARKS: LandmarkSite[] = [
  { id: 'hosp-central', kind: 'hospital', name: 'Central General Hospital', x: -245, z: 165 },
  { id: 'hosp-east', kind: 'hospital', name: 'St. Jude Medical Center', x: 265, z: -210 },
  { id: 'hosp-north', kind: 'hospital', name: 'Metro Trauma Center', x: -110, z: -480 },
  { id: 'school-west', kind: 'school', name: 'Valley High School', x: -285, z: -215 },
  { id: 'school-south', kind: 'school', name: 'Metro Technical Academy', x: 245, z: 195 },
  { id: 'school-east', kind: 'school', name: 'Eastgate University', x: 465, z: 250 },
];

export interface SniperNestSite {
  id: string;
  name: string;
  x: number;
  z: number;
  towerHeight: number;
}

export const SNIPER_NEST_SITES: SniperNestSite[] = [
  { id: 'sniper-1', name: 'OVERWATCH-N', x: 0, z: -610, towerHeight: 44 },
  { id: 'sniper-2', name: 'OVERWATCH-NE', x: 470, z: -420, towerHeight: 42 },
  { id: 'sniper-3', name: 'OVERWATCH-SE', x: 510, z: 380, towerHeight: 40 },
  { id: 'sniper-4', name: 'OVERWATCH-S', x: -120, z: 615, towerHeight: 44 },
  { id: 'sniper-5', name: 'OVERWATCH-SW', x: -515, z: 360, towerHeight: 42 },
  { id: 'sniper-6', name: 'OVERWATCH-NW', x: -485, z: -410, towerHeight: 46 },
];

/**
 * Center X coordinate of the winding river for a given Z coordinate.
 * Flows along the eastern flank of the expanded city.
 */
export function getRiverCenterX(z: number): number {
  return 790 + Math.sin(z * 0.0022) * 85 + Math.cos(z * 0.0011) * 40;
}

export function getRiverHalfWidth(z: number): number {
  return 28 + Math.sin(z * 0.006) * 5;
}

export function isInRiver(x: number, z: number): boolean {
  const rx = getRiverCenterX(z);
  return Math.abs(x - rx) < getRiverHalfWidth(z);
}

/**
 * Distance from point (x, z) to line segment (ax, az) -> (bx, bz).
 */
function distToSegment2D(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(x - ax, z - az);
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

/**
 * Deterministic terrain elevation shared by EnvironmentBuilder, vehicle driving,
 * threat flight AI, SAM Operator movement, SAM TEL relocation, and ground forces.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Riverbed carving
  const riverCenter = getRiverCenterX(z);
  const riverDist = Math.abs(x - riverCenter);
  const riverWidth = getRiverHalfWidth(z);
  let riverCarve = 0;
  if (riverDist < riverWidth + 18) {
    const t = Math.max(0, 1 - riverDist / (riverWidth + 18));
    const smoothT = t * t * (3 - 2 * t);
    riverCarve = -6.5 * smoothT;
  }

  // Expanded flat urban plateau for the 10x larger city
  if (distFromCenter < CITY_DISTRICT_RADIUS + 20) {
    return riverCarve;
  }

  // Level local pads around all SAM relocation pads and CIWS sites
  for (const site of [...SAM_RELOCATION_PADS, ...CIWS_SITES]) {
    if (Math.hypot(x - site.x, z - site.z) < 40) {
      return 0;
    }
  }

  // Level highway corridors leading from City Core to each SAM pad
  let highwayFlatten = 1.0;
  for (const pad of SAM_RELOCATION_PADS) {
    const dRoad = distToSegment2D(x, z, 0, 0, pad.x, pad.z);
    if (dRoad < 28) {
      const roadT = Math.max(0, (dRoad - 10) / 18);
      highwayFlatten = Math.min(highwayFlatten, roadT * roadT);
    }
  }

  const hillFactor = Math.min(1, Math.max(0, (distFromCenter - (CITY_DISTRICT_RADIUS + 20)) / 560));
  const mountainFactor = Math.min(1, Math.max(0, (distFromCenter - 1650) / 1000));

  const rollingHills =
    (Math.sin(x * 0.0042) * Math.cos(z * 0.004) * 18 +
      Math.sin(x * 0.009 + z * 0.007) * 7 +
      Math.cos(x * 0.0026 - z * 0.0031) * 11) *
    hillFactor;

  const ridgeNoise =
    Math.abs(Math.sin(x * 0.0021 + Math.cos(z * 0.0018) * 1.4)) *
    Math.abs(Math.cos(z * 0.0022 - Math.sin(x * 0.0017) * 1.2));

  const mountains =
    (ridgeNoise * 320 + 40 * Math.sin(distFromCenter * 0.0045)) *
    mountainFactor *
    mountainFactor;

  const riverMask =
    riverDist < riverWidth + 36
      ? Math.max(0.15, (riverDist - riverWidth) / 36)
      : 1;

  const rawHeight = (rollingHills + mountains) * riverMask * highwayFlatten;
  return Math.max(-6.5, rawHeight + riverCarve);
}

export function getBatteryPadPosition(site: SitePlacement): Vec3 {
  return { x: site.x, y: Math.max(0, getTerrainHeight(site.x, site.z)), z: site.z };
}
