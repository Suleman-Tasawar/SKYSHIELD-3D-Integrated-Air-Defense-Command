export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type TimeOfDayPreset = 'morning' | 'daylight' | 'golden-hour' | 'night';

export type WeatherPreset = 'clear' | 'fog' | 'rain' | 'storm';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  description: string;
  maxWaves: number;
  startingCredits: number;
  startingReserveMissiles: number;
  threatSpeedMult: number;
  threatDamageMult: number;
  threatHpBonus: number;
  reloadSpeedMult: number;
  lockSpeedMult: number;
  spoofChance: number;
  friendlyJetCount: number;
  sniperDamage: number;
  npcEngagementInterval: number;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'EASY',
    description: '5 waves · Slower air threats · +$380 credits · 3 CAP jets · Fast SAM lock',
    maxWaves: 5,
    startingCredits: 380,
    startingReserveMissiles: 36,
    threatSpeedMult: 0.82,
    threatDamageMult: 0.7,
    threatHpBonus: 0,
    reloadSpeedMult: 1.25,
    lockSpeedMult: 1.25,
    spoofChance: 0.2,
    friendlyJetCount: 3,
    sniperDamage: 3,
    npcEngagementInterval: 2.2,
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    description: '6 waves · Standard threat speed · $260 credits · 2 CAP jets · Balanced lock',
    maxWaves: 6,
    startingCredits: 260,
    startingReserveMissiles: 28,
    threatSpeedMult: 1.0,
    threatDamageMult: 1.0,
    threatHpBonus: 0,
    reloadSpeedMult: 1.0,
    lockSpeedMult: 1.0,
    spoofChance: 0.34,
    friendlyJetCount: 2,
    sniperDamage: 2,
    npcEngagementInterval: 2.8,
  },
  hard: {
    id: 'hard',
    label: 'HARD',
    description: '7 waves · High-speed stealth & cruise raids · $200 credits · Heavy ECM flares',
    maxWaves: 7,
    startingCredits: 200,
    startingReserveMissiles: 22,
    threatSpeedMult: 1.22,
    threatDamageMult: 1.3,
    threatHpBonus: 1,
    reloadSpeedMult: 0.88,
    lockSpeedMult: 0.85,
    spoofChance: 0.46,
    friendlyJetCount: 2,
    sniperDamage: 2,
    npcEngagementInterval: 3.4,
  },
};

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
  | 'victory'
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
  padId: string;
  position: Vec3;
  radarPosition: Vec3;
  consolePosition: Vec3;
  headingYaw: number;
  tubes: TubeState[];
  reloadTimers: number[];
  reloadDuration: number;
  turretYaw: number;
  turretPitch: number;
  radarYaw: number;
  radarPitch: number;
  relocating: boolean;
  relocateTargetPadId: string | null;
  relocateTargetPos: Vec3 | null;
  relocateWheelSpin: number;
}

export interface SimInterceptor {
  id: string;
  batteryId: string;
  source: 'sam' | 'friendly_jet';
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
  state: 'seated' | 'waiting' | 'walking';
  walkPhase: number;
  lockThreatId: string | null;
  lockProgress: number;
  fireCooldown: number;
}

export type GroundFaction = 'friendly' | 'hostile';

export type SoldierStance = 'standing' | 'crouching' | 'dead';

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
  recoilTimer: number;
  deathTimer: number;
  stance: SoldierStance;
  targetUnitId: string | null;
  walkPhase: number;
  isMoving: boolean;
  alive: boolean;
}

export interface SimFriendlyJet {
  id: string;
  callsign: string;
  position: Vec3;
  prevPosition: Vec3;
  velocity: Vec3;
  speed: number;
  yawAngle: number;
  pitchAngle: number;
  bankAngle: number;
  targetThreatId: string | null;
  missileCooldown: number;
  cannonCooldown: number;
  patrolAngle: number;
}

export interface SimSniper {
  id: string;
  name: string;
  position: Vec3;
  yaw: number;
  pitch: number;
  targetId: string | null;
  fireCooldown: number;
  recoilTimer: number;
  aimPoint: Vec3 | null;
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

export interface FriendlyRadarContact {
  id: string;
  callsign: string;
  x: number;
  y: number;
  vxNorm: number;
  vyNorm: number;
  altitude: number;
  speed: number;
}

export interface BatterySummary {
  id: string;
  name: string;
  padId: string;
  position: Vec3;
  turretYawDeg: number;
  turretPitchDeg: number;
  readyTubes: number;
  totalTubes: number;
  tubes: TubeState[];
  nextReloadProgress: number;
  isMannedByPlayer: boolean;
  isMannedByNpc: boolean;
  npcState: 'seated' | 'waiting' | 'walking' | null;
  npcEngaging: boolean;
  relocating: boolean;
  relocateTargetPadId: string | null;
}

export interface RelocationPadSummary {
  id: string;
  name: string;
  x: number;
  z: number;
  occupiedByBatteryId: string | null;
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
  difficulty: DifficultyLevel;
  score: number;
  credits: number;
  wave: number;
  maxWaves: number;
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
  friendlyAirContacts: FriendlyRadarContact[];
  batteries: BatterySummary[];
  relocationPads: RelocationPadSummary[];
  operator: OperatorSummary;
  vehicle: VehicleSummary;
  groundBattle: GroundBattleSummary;
  friendlyJetsCount: number;
  snipersCount: number;
  sniperKills: number;
  jetKills: number;
  ciwsHeat: number;
  ciwsOverheated: boolean;
  ciwsEngaging: boolean;
  upgrades: UpgradeLevels;
  threatLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export type ThreatKillSource = 'interceptor' | 'ciws' | 'friendly_jet' | 'sniper';

export type SimEvent =
  | { type: 'threat_spawned'; threat: SimThreat }
  | {
      type: 'threat_hit';
      threatId: string;
      position: Vec3;
      remainingHp: number;
      source: ThreatKillSource;
    }
  | {
      type: 'threat_destroyed';
      threatId: string;
      threatType: ThreatType;
      position: Vec3;
      velocity: Vec3;
      yawAngle: number;
      source: ThreatKillSource;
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
      unitId: string;
      from: Vec3;
      to: Vec3;
      faction: GroundFaction;
      hit: boolean;
    }
  | { type: 'ground_unit_killed'; unitId: string; position: Vec3 }
  | { type: 'ground_unit_removed'; unitId: string }
  | { type: 'friendly_jet_spawned'; jet: SimFriendlyJet }
  | {
      type: 'jet_cannon_fired';
      from: Vec3;
      to: Vec3;
      hit: boolean;
    }
  | { type: 'sniper_spawned'; sniper: SimSniper }
  | {
      type: 'sniper_fired';
      sniperId: string;
      from: Vec3;
      to: Vec3;
      hit: boolean;
    }
  | { type: 'battery_relocate_started'; batteryId: string; padName: string }
  | { type: 'battery_relocate_arrived'; batteryId: string; padName: string }
  | { type: 'wave_cleared'; wave: number; bonusCredits: number }
  | { type: 'victory'; wave: number; score: number; health: number }
  | { type: 'game_over' };
