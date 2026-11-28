import { Vec3 } from './types';

export const THEATER_RADIUS = 2650;
export const CITY_CORE_RADIUS = 110;
export const CITY_DISTRICT_RADIUS = 225;

export interface SitePlacement {
  id: string;
  name: string;
  x: number;
  z: number;
}

// Distant SAM complexes placed 500–600m out along paved highways
export const SAM_BATTERY_SITES: SitePlacement[] = [
  { id: 'sam-alpha', name: 'ALPHA', x: 0, z: 510 },
  { id: 'sam-bravo', name: 'BRAVO', x: -490, z: -280 },
  { id: 'sam-charlie', name: 'CHARLIE', x: 490, z: -260 },
];

export const CIWS_SITES: SitePlacement[] = [
  { id: 'ciws-north', name: 'CIWS-N', x: -75, z: -115 },
  { id: 'ciws-south', name: 'CIWS-S', x: 80, z: 115 },
];

export interface LandmarkSite {
  id: string;
  kind: 'hospital' | 'school';
  name: string;
  x: number;
  z: number;
}

export const CITY_LANDMARKS: LandmarkSite[] = [
  { id: 'hosp-central', kind: 'hospital', name: 'Central General Hospital', x: -125, z: 75 },
  { id: 'hosp-east', kind: 'hospital', name: 'St. Jude Medical Center', x: 110, z: -95 },
  { id: 'school-west', kind: 'school', name: 'Valley High School', x: -118, z: -92 },
  { id: 'school-south', kind: 'school', name: 'Metro Technical Academy', x: 115, z: 82 },
];

/**
 * Center X coordinate of the winding river for a given Z coordinate.
 */
export function getRiverCenterX(z: number): number {
  return 275 + Math.sin(z * 0.0036) * 70 + Math.cos(z * 0.0016) * 35;
}

export function getRiverHalfWidth(z: number): number {
  return 24 + Math.sin(z * 0.008) * 4;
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
 * threat flight AI, SAM Operator movement, and Friendly/Hostile soldiers.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Riverbed carving
  const riverCenter = getRiverCenterX(z);
  const riverDist = Math.abs(x - riverCenter);
  const riverWidth = getRiverHalfWidth(z);
  let riverCarve = 0;
  if (riverDist < riverWidth + 16) {
    const t = Math.max(0, 1 - riverDist / (riverWidth + 16));
    const smoothT = t * t * (3 - 2 * t);
    riverCarve = -6.0 * smoothT;
  }

  // Expanded flat urban plateau for city, hospitals, schools
  if (distFromCenter < 235) {
    return riverCarve;
  }

  // Level local pads around distant SAM and CIWS sites
  for (const site of [...SAM_BATTERY_SITES, ...CIWS_SITES]) {
    if (Math.hypot(x - site.x, z - site.z) < 34) {
      return 0;
    }
  }

  // Level highway corridors leading from City Core to each SAM site
  let highwayFlatten = 1.0;
  for (const site of SAM_BATTERY_SITES) {
    const dRoad = distToSegment2D(x, z, 0, 0, site.x, site.z);
    if (dRoad < 24) {
      const roadT = Math.max(0, (dRoad - 9) / 15);
      highwayFlatten = Math.min(highwayFlatten, roadT * roadT);
    }
  }

  const hillFactor = Math.min(1, Math.max(0, (distFromCenter - 235) / 420));
  const mountainFactor = Math.min(1, Math.max(0, (distFromCenter - 880) / 680));

  const rollingHills =
    (Math.sin(x * 0.0065) * Math.cos(z * 0.006) * 14 +
      Math.sin(x * 0.014 + z * 0.01) * 6 +
      Math.cos(x * 0.0038 - z * 0.0045) * 9) *
    hillFactor;

  const ridgeNoise =
    Math.abs(Math.sin(x * 0.0036 + Math.cos(z * 0.003) * 1.4)) *
    Math.abs(Math.cos(z * 0.0035 - Math.sin(x * 0.0028) * 1.2));

  const mountains =
    (ridgeNoise * 250 + 30 * Math.sin(distFromCenter * 0.007)) *
    mountainFactor *
    mountainFactor;

  const riverMask =
    riverDist < riverWidth + 34
      ? Math.max(0.15, (riverDist - riverWidth) / 34)
      : 1;

  const rawHeight = (rollingHills + mountains) * riverMask * highwayFlatten;
  return Math.max(-6.0, rawHeight + riverCarve);
}

export function getBatteryPadPosition(site: SitePlacement): Vec3 {
  return { x: site.x, y: Math.max(0, getTerrainHeight(site.x, site.z)), z: site.z };
}
