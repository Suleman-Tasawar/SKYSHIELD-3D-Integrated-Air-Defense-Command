export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type TimeOfDayPreset = 'morning' | 'daylight' | 'golden-hour' | 'night';

export type WeatherPreset = 'clear' | 'fog' | 'rain' | 'storm';

export type ThreatType =
  | 'fighter'
  | 'bomber'
  | 'stealth'
  | 'drone'
  | 'cruise_missile';

export type CameraViewId =
  | 'operator'
  | 'observation'
  | 'turret'
  | 'control'
  | 'missile'
  | 'tactical';

export type MissionPhase =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'resupply'
  | 'gameOver';

export type UpgradeId =
  | 'reload_missiles'
  | 'repair_city'
  | 'reload_speed'
  | 'radar_range'
  | 'ciws_power';

export type LockState = 'none' | 'acquiring' | 'locked';

export type IdentifyState = 'none' | 'identifying' | 'identified';

export interface SimThreat {
  id: string;
  trackCode: string;
  type: ThreatType;
  position: Vec3;
  prevPosition: Vec3;
  velocity: Vec3;
  speed: number;
  hp: number;
  maxHp: number;
  detectionRange: number;
  radarSignature: number;
  isDetected: boolean;
  isIdentified: boolean;
  radarFlickerVisible: boolean;
  flareCharges: number;
  flareCooldown: number;
  cruiseLaunchCooldown: number;
  damage: number;
  scoreValue: number;
  creditValue: number;
  waypoints: Vec3[];
  waypointIndex: number;
  bankAngle: number;
  pitchAngle: number;
  yawAngle: number;
  age: number;
  alive: boolean;
}

export type TubeState = 'ready' | 'reloading' | 'empty';

export interface SimBattery {
  id: string;
  name: string;
  position: Vec3;
  radarPosition: Vec3;
  consolePosition: Vec3;
  tubes: TubeState[];
  reloadTimers: number[];
  reloadDuration: number;
  turretYaw: number;
  turretPitch: number;
  radarYaw: number;
  radarPitch: number;
}

export interface SimInterceptor {
  id: string;
  batteryId: string;
  position: Vec3;
  prevPosition: Vec3;
  velocity: Vec3;
  speed: number;
  turnRate: number;
  targetThreatId: string | null;
  targetPoint: Vec3 | null;
  life: number;
  maxLife: number;
  spoofed: boolean;
  active: boolean;
}

export interface SimCiws {
  id: string;
  name: string;
  position: Vec3;
  yaw: number;
  pitch: number;
  range: number;
  fireCooldown: number;
  heat: number;
  overheated: boolean;
  activeTargetId: string | null;
}

export interface SimOperator {
  position: Vec3;
  yaw: number;
  isMoving: boolean;
  isSprinting: boolean;
  walkPhase: number;
  mannedBatteryId: string | null;
  nearestBatteryId: string | null;
  inVehicle: boolean;
  nearVehicle: boolean;
}

export interface SimVehicle {
  position: Vec3;
  yaw: number;
  speed: number;
  steering: number;
  wheelSpin: number;
  driverSeated: boolean;
}

export interface SimNpcOperator {
  id: string;
  position: Vec3;
  yaw: number;
  assignedBatteryId: string | null;
  targetBatteryId: string | null;
  state: 'seated' | 'walking';
  walkPhase: number;
}

export type GroundFaction = 'friendly' | 'hostile';

export interface SimGroundUnit {
  id: string;
  faction: GroundFaction;
  position: Vec3;
  homePosition: Vec3;
  velocity: Vec3;
  yaw: number;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  targetUnitId: string | null;
  walkPhase: number;
  isMoving: boolean;
  alive: boolean;
}

export interface RadarContact {
  id: string;
  trackCode: string;
  type: ThreatType | null; // null until IFF identified
  isIdentified: boolean;
  isSelected: boolean;
  isIdentifying: boolean;
  identifyProgress: number;
  x: number;
  y: number;
  vxNorm: number;
  vyNorm: number;
  distance: number;
  altitude: number;
  speed: number;
  bearingDeg: number;
  isLocked: boolean;
  isAcquiring: boolean;
  stealthFlicker: boolean;
}

export interface BatterySummary {
  id: string;
  name: string;
  position: Vec3;
  turretYawDeg: number;
  turretPitchDeg: number;
  readyTubes: number;
  totalTubes: number;
  tubes: TubeState[];
  nextReloadProgress: number;
  isMannedByPlayer: boolean;
  isMannedByNpc: boolean;
}

export interface LockedThreatTelemetry {
  id: string;
  trackCode: string;
  type: ThreatType | null;
  isIdentified: boolean;
  hp: number;
  maxHp: number;
  distance: number;
  altitude: number;
  speed: number;
  bearingDeg: number;
  closingSpeed: number;
  inEnvelope: boolean;
  etaSeconds: number;
  position: Vec3;
  leadPoint: Vec3;
}

export interface OperatorSummary {
  position: Vec3;
  mannedBatteryId: string | null;
  mannedBatteryName: string | null;
  nearestBatteryId: string | null;
  nearestBatteryName: string | null;
  isSprinting: boolean;
  inVehicle: boolean;
  nearVehicle: boolean;
}

export interface VehicleSummary {
  position: Vec3;
  yaw: number;
  speedKmh: number;
  driverSeated: boolean;
}

export interface GroundBattleSummary {
  friendlyCount: number;
  hostileCount: number;
  status: 'SECURE' | 'ENGAGED' | 'CONTESTED';
}

export interface UpgradeLevels {
  reloadSpeedLevel: number;
  radarRangeLevel: number;
  ciwsPowerLevel: number;
}

export interface HudSnapshot {
  phase: MissionPhase;
  score: number;
  credits: number;
  wave: number;
  health: number;
  maxHealth: number;
  readyMissiles: number;
  reserveMissiles: number;
  enemiesDestroyed: number;
  missilesFired: number;
  accuracy: number;
  activeThreatsCount: number;
  waveTotalThreats: number;
  radarRange: number;
  selectedThreatId: string | null;
  identifyState: IdentifyState;
  identifyProgress: number;
  lockState: LockState;
  lockProgress: number;
  lockBatteryId: string | null;
  pendingLaunchOnLock: boolean;
  lockedThreat: LockedThreatTelemetry | null;
  selectedContact: RadarContact | null;
  radarContacts: RadarContact[];
  batteries: BatterySummary[];
  operator: OperatorSummary;
  vehicle: VehicleSummary;
  groundBattle: GroundBattleSummary;
  ciwsHeat: number;
  ciwsOverheated: boolean;
  ciwsEngaging: boolean;
  upgrades: UpgradeLevels;
  threatLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export type SimEvent =
  | { type: 'threat_spawned'; threat: SimThreat }
  | {
      type: 'threat_hit';
      threatId: string;
      position: Vec3;
      remainingHp: number;
      source: 'interceptor' | 'ciws';
    }
  | {
      type: 'threat_destroyed';
      threatId: string;
      threatType: ThreatType;
      position: Vec3;
      source: 'interceptor' | 'ciws';
    }
  | {
      type: 'threat_impact_city';
      threatId: string;
      threatType: ThreatType;
      position: Vec3;
      damage: number;
    }
  | {
      type: 'interceptor_launched';
      interceptor: SimInterceptor;
      batteryId: string;
      tubeIndex: number;
    }
  | { type: 'interceptor_spoofed'; interceptorId: string; position: Vec3 }
  | {
      type: 'interceptor_removed';
      interceptorId: string;
      reason: 'hit' | 'expired' | 'terrain';
    }
  | { type: 'flare_deployed'; threatId: string; position: Vec3 }
  | {
      type: 'ciws_fired';
      ciwsId: string;
      from: Vec3;
      to: Vec3;
      hit: boolean;
      threatId: string | null;
    }
  | { type: 'threat_identified'; threatId: string; threatType: ThreatType }
  | { type: 'radar_lock_acquired'; threatId: string; batteryId: string }
  | { type: 'operator_manned_battery'; batteryId: string | null }
  | { type: 'vehicle_toggled'; inVehicle: boolean }
  | { type: 'ground_unit_spawned'; unit: SimGroundUnit }
  | {
      type: 'ground_shot';
      from: Vec3;
      to: Vec3;
      faction: GroundFaction;
      hit: boolean;
    }
  | { type: 'ground_unit_killed'; unitId: string; position: Vec3 }
  | { type: 'wave_cleared'; wave: number; bonusCredits: number }
  | { type: 'game_over' };
