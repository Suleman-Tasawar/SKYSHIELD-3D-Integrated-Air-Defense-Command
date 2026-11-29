import {
  computeLeadPoint,
  steerVelocityToward,
  sweptSegmentDistance,
  vecDistance,
  vecDot,
  vecLength,
  vecNormalize,
  vecScale,
  vecSub,
} from './guidance';
import {
  BATTLEFRONT_CLASH_RADIUS,
  BATTLEFRONT_FRIENDLY_RADIUS,
  CIWS_SITES,
  SAM_BATTERY_SITES,
  SAM_RELOCATION_PADS,
  SNIPER_NEST_SITES,
  THEATER_RADIUS,
  getBatteryPadPosition,
  getTerrainHeight,
  isInRiver,
} from './terrain';
import {
  BatterySummary,
  DIFFICULTY_CONFIGS,
  DifficultyLevel,
  FriendlyRadarContact,
  GroundBattleSummary,
  HudSnapshot,
  IdentifyState,
  LockState,
  MissionPhase,
  RadarContact,
  RelocationPadSummary,
  SimBattery,
  SimCiws,
  SimEvent,
  SimFriendlyJet,
  SimGroundUnit,
  SimInterceptor,
  SimNpcOperator,
  SimOperator,
  SimSniper,
  SimThreat,
  SimVehicle,
  ThreatKillSource,
  ThreatType,
  UpgradeId,
  UpgradeLevels,
  Vec3,
} from './types';

export interface SimOptions {
  rng?: () => number;
  difficulty?: DifficultyLevel;
}

interface ThreatSpec {
  hp: number;
  speedRange: [number, number];
  altitudeRange: [number, number];
  detectionRange: number;
  radarSignature: number;
  flareCharges: number;
  damage: number;
  scoreValue: number;
  creditValue: number;
}

const THREAT_SPECS: Record<ThreatType, ThreatSpec> = {
  fighter: {
    hp: 1,
    speedRange: [108, 134],
    altitudeRange: [115, 195],
    detectionRange: 2700,
    radarSignature: 1.0,
    flareCharges: 1,
    damage: 15,
    scoreValue: 300,
    creditValue: 75,
  },
  bomber: {
    hp: 4,
    speedRange: [66, 82],
    altitudeRange: [175, 235],
    detectionRange: 3000,
    radarSignature: 1.0,
    flareCharges: 0,
    damage: 30,
    scoreValue: 650,
    creditValue: 160,
  },
  stealth: {
    hp: 2,
    speedRange: [102, 124],
    altitudeRange: [120, 180],
    detectionRange: 1350,
    radarSignature: 0.38,
    flareCharges: 0,
    damage: 18,
    scoreValue: 480,
    creditValue: 120,
  },
  drone: {
    hp: 1,
    speedRange: [68, 86],
    altitudeRange: [58, 105],
    detectionRange: 2250,
    radarSignature: 0.74,
    flareCharges: 0,
    damage: 11,
    scoreValue: 180,
    creditValue: 45,
  },
  cruise_missile: {
    hp: 1,
    speedRange: [142, 168],
    altitudeRange: [26, 44],
    detectionRange: 1900,
    radarSignature: 0.56,
    flareCharges: 0,
    damage: 18,
    scoreValue: 260,
    creditValue: 65,
  },
};

const TUBES_PER_BATTERY = 4;
const CITY_IMPACT_RADIUS = 235;
const INTERCEPTOR_HIT_RADIUS = 19;
const INTERCEPTOR_SPEED = 520;
const INTERCEPTOR_TURN_RATE = 5.2;
const SAM_MAX_ENVELOPE = 3600;
const CITY_CORE: Vec3 = { x: 0, y: 22, z: 0 };

const OPERATOR_WALK_SPEED = 28;
const OPERATOR_SPRINT_SPEED = 46;
const OPERATOR_INTERACT_RADIUS = 44;
const VEHICLE_ENTER_RADIUS = 16;
const VEHICLE_MAX_SPEED = 112;
const VEHICLE_ACCEL = 76;
const TEL_RELOCATE_SPEED = 78;

const JET_CALLSIGNS = ['VIPER-1', 'EAGLE-2', 'FALCON-3'];

export class DefenseCommandSim {
  private rng: () => number;
  private nextId = 1;
  private nextTrackNum = 1;

  private difficulty: DifficultyLevel;
  private phase: MissionPhase = 'idle';
  private score = 0;
  private credits = 260;
  private wave = 1;
  private maxWaves = 6;
  private health = 100;
  private readonly maxHealth = 100;
  private reserveMissiles = 28;
  private enemiesDestroyed = 0;
  private missilesFired = 0;
  private sniperKills = 0;
  private jetKills = 0;

  private upgrades: UpgradeLevels = {
    reloadSpeedLevel: 0,
    radarRangeLevel: 0,
    ciwsPowerLevel: 0,
  };

  private threats: SimThreat[] = [];
  private interceptors: SimInterceptor[] = [];
  private batteries: SimBattery[] = [];
  private ciwsList: SimCiws[] = [];
  private groundUnits: SimGroundUnit[] = [];
  private npcOperators: SimNpcOperator[] = [];
  private friendlyJets: SimFriendlyJet[] = [];
  private snipers: SimSniper[] = [];

  private operator: SimOperator = {
    position: { x: 0, y: 0, z: 68 },
    yaw: 0,
    isMoving: false,
    isSprinting: false,
    walkPhase: 0,
    mannedBatteryId: null,
    nearestBatteryId: null,
    inVehicle: false,
    nearVehicle: true,
  };

  private vehicle: SimVehicle = {
    position: { x: 11, y: 0, z: 72 },
    yaw: 0,
    speed: 0,
    steering: 0,
    wheelSpin: 0,
    driverSeated: false,
  };

  private operatorInput = {
    forward: 0,
    right: 0,
    sprint: false,
    cameraYaw: 0,
  };

  private selectedThreatId: string | null = null;
  private identifyState: IdentifyState = 'none';
  private identifyProgress = 0;

  private lockedThreatId: string | null = null;
  private lockState: LockState = 'none';
  private lockProgress = 0;
  private lockBatteryId: string | null = null;
  private pendingLaunchOnLock = false;
  private lockAfterIdentify = false;

  private waveTotalThreats = 0;
  private threatsSpawned = 0;
  private spawnTimer = 0;
  private spawnInterval = 6.2;
  private groundReinforceTimer = 0;
  private simTime = 0;

  constructor(options: SimOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.difficulty = options.difficulty ?? 'medium';
    this.initInstallations();
  }

  private getDiffConfig() {
    return DIFFICULTY_CONFIGS[this.difficulty];
  }

  setDifficulty(difficulty: DifficultyLevel) {
    this.difficulty = difficulty;
    if (this.phase === 'idle') {
      const cfg = this.getDiffConfig();
      this.maxWaves = cfg.maxWaves;
      this.credits = cfg.startingCredits;
      this.reserveMissiles = cfg.startingReserveMissiles;
      this.initInstallations();
    }
  }

  getDifficulty(): DifficultyLevel {
    return this.difficulty;
  }

  private computeRelativeSitePositions(
    center: Vec3,
    headingYaw: number
  ): { radarPosition: Vec3; consolePosition: Vec3 } {
    const sinH = Math.sin(headingYaw);
    const cosH = Math.cos(headingYaw);
    // Local offsets: radar trailer at (+12, +6), console booth at (+10, +11)
    const rx = 12;
    const rz = 6;
    const cx = 10;
    const cz = 11;
    return {
      radarPosition: {
        x: center.x + rx * cosH + rz * sinH,
        y: center.y + 0.7,
        z: center.z - rx * sinH + rz * cosH,
      },
      consolePosition: {
        x: center.x + cx * cosH + cz * sinH,
        y: Math.max(0, center.y - 4.5),
        z: center.z - cx * sinH + cz * cosH,
      },
    };
  }

  private initInstallations() {
    const reloadDuration = this.getReloadDuration();
    this.batteries = SAM_BATTERY_SITES.map((site, idx) => {
      const pos = getBatteryPadPosition(site);
      const outYaw = Math.atan2(pos.x, pos.z);
      const pad = SAM_RELOCATION_PADS[idx] ?? SAM_RELOCATION_PADS[0];
      const rel = this.computeRelativeSitePositions(
        { x: pos.x, y: pos.y + 4.5, z: pos.z },
        0
      );
      return {
        id: site.id,
        name: site.name,
        padId: pad.id,
        position: { x: pos.x, y: pos.y + 4.5, z: pos.z },
        radarPosition: rel.radarPosition,
        consolePosition: rel.consolePosition,
        headingYaw: 0,
        tubes: Array.from({ length: TUBES_PER_BATTERY }, () => 'ready'),
        reloadTimers: Array.from({ length: TUBES_PER_BATTERY }, () => 0),
        reloadDuration,
        turretYaw: outYaw,
        turretPitch: 0.48,
        radarYaw: outYaw,
        radarPitch: 0.25,
        relocating: false,
        relocateTargetPadId: null,
        relocateTargetPos: null,
        relocateWheelSpin: 0,
      };
    });

    const ciwsRange = this.getCiwsRange();
    this.ciwsList = CIWS_SITES.map((site) => {
      const pos = getBatteryPadPosition(site);
      return {
        id: site.id,
        name: site.name,
        position: { x: pos.x, y: pos.y + 5.2, z: pos.z },
        yaw: 0,
        pitch: 0.2,
        range: ciwsRange,
        fireCooldown: 0,
        heat: 0,
        overheated: false,
        activeTargetId: null,
      };
    });

    this.npcOperators = this.batteries.map((b, idx) => ({
      id: `npc-op-${idx + 1}`,
      position: { ...b.consolePosition },
      yaw: b.turretYaw,
      assignedBatteryId: b.id,
      targetBatteryId: null,
      state: 'seated',
      walkPhase: 0,
      lockThreatId: null,
      lockProgress: 0,
      fireCooldown: 1.2 + idx * 0.6,
    }));
  }

  private spawnGroundPlatoons(
    faction: 'friendly' | 'hostile',
    count: number,
    events?: SimEvent[]
  ) {
    const sectors = [
      0,
      Math.PI * 0.33,
      Math.PI * 0.66,
      Math.PI,
      Math.PI * 1.33,
      Math.PI * 1.66,
    ];

    for (let i = 0; i < count; i++) {
      const sectorAngle =
        sectors[i % sectors.length] + (this.rng() - 0.5) * 0.34;
      const dist =
        faction === 'friendly'
          ? BATTLEFRONT_FRIENDLY_RADIUS + (this.rng() - 0.5) * 45
          : BATTLEFRONT_CLASH_RADIUS + 145 + this.rng() * 110;

      let x = Math.cos(sectorAngle) * dist;
      const z = Math.sin(sectorAngle) * dist;

      // Keep clear of river channel
      if (isInRiver(x, z)) {
        x += 65;
      }

      const y = getTerrainHeight(x, z);
      const clashTargetAngle = Math.atan2(z, x);
      const homePos: Vec3 =
        faction === 'friendly'
          ? { x, y, z }
          : {
              x: Math.cos(clashTargetAngle) * BATTLEFRONT_CLASH_RADIUS,
              y: getTerrainHeight(
                Math.cos(clashTargetAngle) * BATTLEFRONT_CLASH_RADIUS,
                Math.sin(clashTargetAngle) * BATTLEFRONT_CLASH_RADIUS
              ),
              z: Math.sin(clashTargetAngle) * BATTLEFRONT_CLASH_RADIUS,
            };

      const unit: SimGroundUnit = {
        id: `grd-${faction === 'friendly' ? 'f' : 'h'}-${this.nextId++}`,
        faction,
        position: { x, y, z },
        homePosition: homePos,
        velocity: { x: 0, y: 0, z: 0 },
        yaw: faction === 'friendly' ? sectorAngle : Math.atan2(-x, -z),
        hp: 4,
        maxHp: 4,
        fireCooldown: this.rng() * 0.7,
        recoilTimer: 0,
        deathTimer: 0,
        stance: 'standing',
        targetUnitId: null,
        walkPhase: this.rng() * Math.PI * 2,
        isMoving: faction === 'hostile',
        alive: true,
      };
      this.groundUnits.push(unit);
      if (events) {
        events.push({ type: 'ground_unit_spawned', unit: { ...unit } });
      }
    }
  }

  private spawnFriendlyAirPatrol(events?: SimEvent[]) {
    const cfg = this.getDiffConfig();
    this.friendlyJets = [];
    for (let i = 0; i < cfg.friendlyJetCount; i++) {
      const angle = (i / cfg.friendlyJetCount) * Math.PI * 2;
      const radius = 560;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = 215 + i * 18;
      const dirX = -Math.sin(angle);
      const dirZ = Math.cos(angle);
      const speed = 152;
      const jet: SimFriendlyJet = {
        id: `jet-${this.nextId++}`,
        callsign: JET_CALLSIGNS[i % JET_CALLSIGNS.length],
        position: { x, y, z },
        prevPosition: { x, y, z },
        velocity: { x: dirX * speed, y: 0, z: dirZ * speed },
        speed,
        yawAngle: Math.atan2(dirX, dirZ),
        pitchAngle: 0,
        bankAngle: 0.25,
        targetThreatId: null,
        missileCooldown: 2.5 + i * 1.5,
        cannonCooldown: 0,
        patrolAngle: angle,
      };
      this.friendlyJets.push(jet);
      if (events) {
        events.push({ type: 'friendly_jet_spawned', jet: { ...jet } });
      }
    }
  }

  private spawnSnipers(events?: SimEvent[]) {
    this.snipers = SNIPER_NEST_SITES.map((site) => {
      const baseTerrain = Math.max(0, getTerrainHeight(site.x, site.z));
      const sniper: SimSniper = {
        id: site.id,
        name: site.name,
        position: { x: site.x, y: baseTerrain + site.towerHeight, z: site.z },
        yaw: Math.atan2(site.x, site.z),
        pitch: -0.05,
        targetId: null,
        fireCooldown: this.rng() * 1.2,
        recoilTimer: 0,
        aimPoint: null,
      };
      if (events) {
        events.push({ type: 'sniper_spawned', sniper: { ...sniper } });
      }
      return sniper;
    });
  }

  startMission(difficulty?: DifficultyLevel): SimEvent[] {
    if (difficulty) {
      this.difficulty = difficulty;
    }
    this.reset();
    this.phase = 'playing';
    const events: SimEvent[] = [];
    // Evenly matched infantry armies outside the city perimeter
    this.spawnGroundPlatoons('friendly', 14, events);
    this.spawnGroundPlatoons('hostile', 14, events);
    this.spawnFriendlyAirPatrol(events);
    this.spawnSnipers(events);
    this.configureWave(1);
    return events;
  }

  pause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    }
  }

  resume() {
    if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  reset() {
    const cfg = this.getDiffConfig();
    this.nextId = 1;
    this.nextTrackNum = 1;
    this.phase = 'idle';
    this.score = 0;
    this.credits = cfg.startingCredits;
    this.wave = 1;
    this.maxWaves = cfg.maxWaves;
    this.health = this.maxHealth;
    this.reserveMissiles = cfg.startingReserveMissiles;
    this.enemiesDestroyed = 0;
    this.missilesFired = 0;
    this.sniperKills = 0;
    this.jetKills = 0;
    this.upgrades = {
      reloadSpeedLevel: 0,
      radarRangeLevel: 0,
      ciwsPowerLevel: 0,
    };
    this.threats = [];
    this.interceptors = [];
    this.groundUnits = [];
    this.friendlyJets = [];
    this.snipers = [];
    this.selectedThreatId = null;
    this.identifyState = 'none';
    this.identifyProgress = 0;
    this.lockedThreatId = null;
    this.lockState = 'none';
    this.lockProgress = 0;
    this.lockBatteryId = null;
    this.pendingLaunchOnLock = false;
    this.lockAfterIdentify = false;
    this.waveTotalThreats = 0;
    this.threatsSpawned = 0;
    this.spawnTimer = 0;
    this.groundReinforceTimer = 2.0;
    this.simTime = 0;
    this.initInstallations();

    this.operator = {
      position: { x: 0, y: getTerrainHeight(0, 68), z: 68 },
      yaw: 0,
      isMoving: false,
      isSprinting: false,
      walkPhase: 0,
      mannedBatteryId: null,
      nearestBatteryId: null,
      inVehicle: false,
      nearVehicle: true,
    };
    this.vehicle = {
      position: { x: 11, y: getTerrainHeight(11, 72), z: 72 },
      yaw: 0,
      speed: 0,
      steering: 0,
      wheelSpin: 0,
      driverSeated: false,
    };
    this.operatorInput = { forward: 0, right: 0, sprint: false, cameraYaw: 0 };
  }

  startNextWave(): SimEvent[] {
    if (this.phase !== 'resupply') return [];
    this.wave += 1;
    this.phase = 'playing';
    const events: SimEvent[] = [];

    // Rebalance both ground armies evenly for the next wave
    const friendlyAlive = this.groundUnits.filter(
      (u) => u.alive && u.faction === 'friendly'
    ).length;
    const hostileAlive = this.groundUnits.filter(
      (u) => u.alive && u.faction === 'hostile'
    ).length;
    if (friendlyAlive < 14) {
      this.spawnGroundPlatoons('friendly', 14 - friendlyAlive, events);
    }
    if (hostileAlive < 14) {
      this.spawnGroundPlatoons('hostile', 14 - hostileAlive, events);
    }

    this.configureWave(this.wave);
    return events;
  }

  private configureWave(waveNum: number) {
    const cfg = this.getDiffConfig();
    const diffExtra = this.difficulty === 'hard' ? 1 : 0;
    this.waveTotalThreats = 2 + waveNum + diffExtra;
    this.threatsSpawned = 0;
    this.spawnInterval = Math.max(
      4.0,
      (6.8 - waveNum * 0.3) / Math.max(0.85, cfg.threatSpeedMult)
    );
    this.spawnTimer = this.spawnInterval * 0.72;
  }

  setOperatorInput(
    forward: number,
    right: number,
    sprint: boolean,
    cameraYaw: number
  ) {
    this.operatorInput.forward = forward;
    this.operatorInput.right = right;
    this.operatorInput.sprint = sprint;
    this.operatorInput.cameraYaw = cameraYaw;
  }

  toggleVehicle(): SimEvent | null {
    if (this.phase !== 'playing') return null;
    if (this.operator.mannedBatteryId) return null;

    if (this.operator.inVehicle) {
      this.operator.inVehicle = false;
      this.vehicle.driverSeated = false;
      this.vehicle.speed = 0;
      const exitX = this.vehicle.position.x - Math.cos(this.vehicle.yaw) * 4.5;
      const exitZ = this.vehicle.position.z + Math.sin(this.vehicle.yaw) * 4.5;
      this.operator.position = {
        x: exitX,
        y: Math.max(0, getTerrainHeight(exitX, exitZ)),
        z: exitZ,
      };
      return { type: 'vehicle_toggled', inVehicle: false };
    }

    const dist = vecDistance(this.operator.position, this.vehicle.position);
    if (dist <= VEHICLE_ENTER_RADIUS) {
      this.operator.inVehicle = true;
      this.vehicle.driverSeated = true;
      this.operator.isMoving = false;
      return { type: 'vehicle_toggled', inVehicle: true };
    }
    return null;
  }

  /**
   * Player swaps seats with the NPC Site Operator at the nearest SAM complex.
   * The displaced NPC steps beside the console and WAITS patiently until the player finishes.
   */
  toggleManNearestBattery(): SimEvent | null {
    if (this.phase !== 'playing') return null;

    if (this.operator.mannedBatteryId) {
      const leftBatId = this.operator.mannedBatteryId;
      this.operator.mannedBatteryId = null;
      this.selectRadarContact(null);
      this.lockThreat(null);

      // Waiting NPC retakes the operator seat immediately
      const waitingNpc = this.npcOperators.find(
        (n) => n.assignedBatteryId === leftBatId && n.state === 'waiting'
      );
      const bat = this.batteries.find((b) => b.id === leftBatId);
      if (waitingNpc && bat) {
        waitingNpc.state = 'seated';
        waitingNpc.position = { ...bat.consolePosition };
        waitingNpc.yaw = bat.turretYaw;
        waitingNpc.lockThreatId = null;
        waitingNpc.lockProgress = 0;
        waitingNpc.fireCooldown = 1.0;
      }
      return { type: 'operator_manned_battery', batteryId: null };
    }

    if (this.operator.nearestBatteryId) {
      const bat = this.batteries.find(
        (b) => b.id === this.operator.nearestBatteryId
      );
      if (!bat || bat.relocating) return null;

      if (this.operator.inVehicle) {
        this.operator.inVehicle = false;
        this.vehicle.driverSeated = false;
        this.vehicle.speed = 0;
      }

      this.operator.mannedBatteryId = bat.id;
      this.operator.position = { ...bat.consolePosition };
      this.operator.isMoving = false;
      this.lockBatteryId = bat.id;

      // NPC seated at this battery steps aside and WAITS until player finishes
      const seatedNpc = this.npcOperators.find(
        (n) => n.assignedBatteryId === bat.id && n.state === 'seated'
      );
      if (seatedNpc) {
        seatedNpc.state = 'waiting';
        seatedNpc.lockThreatId = null;
        seatedNpc.lockProgress = 0;
        seatedNpc.position = {
          x: bat.consolePosition.x + 3.4,
          y: bat.consolePosition.y,
          z: bat.consolePosition.z + 1.8,
        };
        seatedNpc.yaw = Math.atan2(-3.4, -1.8);
      }

      return { type: 'operator_manned_battery', batteryId: bat.id };
    }
    return null;
  }

  /**
   * Command a SAM complex (8x8 TEL + radar trailer) to shoot-and-scoot relocate to another tactical pad.
   */
  relocateBattery(batteryId: string, targetPadId?: string): SimEvent | null {
    if (this.phase !== 'playing') return null;
    const battery = this.batteries.find((b) => b.id === batteryId);
    if (!battery || battery.relocating) return null;

    const isPadOccupied = (padId: string) =>
      this.batteries.some(
        (b) =>
          b.id !== batteryId &&
          (b.padId === padId || b.relocateTargetPadId === padId)
      );

    let targetPad = targetPadId
      ? SAM_RELOCATION_PADS.find((p) => p.id === targetPadId) ?? null
      : null;

    if (!targetPad || targetPad.id === battery.padId || isPadOccupied(targetPad.id)) {
      const currentIdx = SAM_RELOCATION_PADS.findIndex(
        (p) => p.id === battery.padId
      );
      for (let offset = 1; offset <= SAM_RELOCATION_PADS.length; offset++) {
        const candidate =
          SAM_RELOCATION_PADS[
            (Math.max(0, currentIdx) + offset) % SAM_RELOCATION_PADS.length
          ];
        if (candidate.id !== battery.padId && !isPadOccupied(candidate.id)) {
          targetPad = candidate;
          break;
        }
      }
    }

    if (!targetPad) return null;

    // Clear active lock on this battery while packing up
    if (this.lockBatteryId === battery.id) {
      this.lockThreat(null);
    }

    const npc = this.npcOperators.find((n) => n.assignedBatteryId === battery.id);
    if (npc) {
      npc.lockThreatId = null;
      npc.lockProgress = 0;
    }

    const destPos = getBatteryPadPosition(targetPad);
    battery.relocating = true;
    battery.relocateTargetPadId = targetPad.id;
    battery.relocateTargetPos = { x: destPos.x, y: destPos.y + 4.5, z: destPos.z };

    return {
      type: 'battery_relocate_started',
      batteryId: battery.id,
      padName: targetPad.name,
    };
  }

  getUpgradeCost(upgradeId: UpgradeId): number {
    switch (upgradeId) {
      case 'reload_missiles':
        return 120;
      case 'repair_city':
        return 150;
      case 'reload_speed':
        return 220 * (this.upgrades.reloadSpeedLevel + 1);
      case 'radar_range':
        return 200 * (this.upgrades.radarRangeLevel + 1);
      case 'ciws_power':
        return 240 * (this.upgrades.ciwsPowerLevel + 1);
    }
  }

  canBuyUpgrade(upgradeId: UpgradeId): boolean {
    if (this.phase !== 'resupply') return false;
    if (this.credits < this.getUpgradeCost(upgradeId)) return false;

    switch (upgradeId) {
      case 'repair_city':
        return this.health < this.maxHealth;
      case 'reload_speed':
        return this.upgrades.reloadSpeedLevel < 3;
      case 'radar_range':
        return this.upgrades.radarRangeLevel < 3;
      case 'ciws_power':
        return this.upgrades.ciwsPowerLevel < 3;
      case 'reload_missiles':
        return true;
    }
  }

  buyUpgrade(upgradeId: UpgradeId): boolean {
    if (!this.canBuyUpgrade(upgradeId)) return false;
    const cost = this.getUpgradeCost(upgradeId);
    this.credits -= cost;

    switch (upgradeId) {
      case 'reload_missiles': {
        this.reserveMissiles += 12;
        this.fillEmptyTubesFromReserve();
        break;
      }
      case 'repair_city': {
        this.health = Math.min(this.maxHealth, this.health + 30);
        break;
      }
      case 'reload_speed': {
        this.upgrades.reloadSpeedLevel += 1;
        const dur = this.getReloadDuration();
        this.batteries.forEach((b) => {
          b.reloadDuration = dur;
        });
        break;
      }
      case 'radar_range': {
        this.upgrades.radarRangeLevel += 1;
        break;
      }
      case 'ciws_power': {
        this.upgrades.ciwsPowerLevel += 1;
        const range = this.getCiwsRange();
        this.ciwsList.forEach((c) => {
          c.range = range;
        });
        break;
      }
    }
    return true;
  }

  private fillEmptyTubesFromReserve() {
    for (const battery of this.batteries) {
      for (let i = 0; i < battery.tubes.length; i++) {
        if (battery.tubes[i] === 'empty' && this.reserveMissiles > 0) {
          battery.tubes[i] = 'ready';
          battery.reloadTimers[i] = 0;
          this.reserveMissiles -= 1;
        }
      }
    }
  }

  private getReloadDuration(): number {
    const base = [3.6, 2.8, 2.1, 1.5][this.upgrades.reloadSpeedLevel] ?? 1.5;
    return Number((base / this.getDiffConfig().reloadSpeedMult).toFixed(2));
  }

  getRadarRange(): number {
    return [2850, 3250, 3650, 4150][this.upgrades.radarRangeLevel] ?? 4150;
  }

  private getCiwsRange(): number {
    return [290, 345, 405, 470][this.upgrades.ciwsPowerLevel] ?? 470;
  }

  private getCiwsFireInterval(): number {
    return [0.13, 0.105, 0.085, 0.07][this.upgrades.ciwsPowerLevel] ?? 0.07;
  }

  private getCiwsHitChance(): number {
    return [0.25, 0.31, 0.38, 0.46][this.upgrades.ciwsPowerLevel] ?? 0.46;
  }

  selectRadarContact(threatId: string | null) {
    if (threatId === null) {
      this.selectedThreatId = null;
      this.identifyState = 'none';
      this.identifyProgress = 0;
      this.lockAfterIdentify = false;
      return;
    }

    if (!this.operator.mannedBatteryId) return;
    const threat = this.threats.find((t) => t.id === threatId && t.alive);
    if (!threat) return;

    if (this.selectedThreatId !== threatId) {
      this.selectedThreatId = threatId;
      this.identifyState = threat.isIdentified ? 'identified' : 'none';
      this.identifyProgress = threat.isIdentified ? 1 : 0;
      this.lockAfterIdentify = false;
    }
  }

  identifySelectedContact() {
    if (!this.operator.mannedBatteryId || !this.selectedThreatId) return;
    const threat = this.threats.find(
      (t) => t.id === this.selectedThreatId && t.alive
    );
    if (!threat) return;

    if (threat.isIdentified) {
      this.identifyState = 'identified';
      this.identifyProgress = 1;
      return;
    }

    if (this.identifyState !== 'identifying') {
      this.identifyState = 'identifying';
      this.identifyProgress = 0;
    }
  }

  lockThreat(threatId: string | null) {
    if (threatId === null) {
      this.lockedThreatId = null;
      this.lockState = 'none';
      this.lockProgress = 0;
      this.lockBatteryId = null;
      this.pendingLaunchOnLock = false;
      this.lockAfterIdentify = false;
      return;
    }

    if (!this.operator.mannedBatteryId) return;
    const mannedBat = this.batteries.find(
      (b) => b.id === this.operator.mannedBatteryId
    );
    if (!mannedBat || mannedBat.relocating) return;

    const threat = this.threats.find((t) => t.id === threatId && t.alive);
    if (!threat) return;

    this.selectRadarContact(threatId);

    if (!threat.isIdentified) {
      this.identifySelectedContact();
      this.lockAfterIdentify = true;
      return;
    }

    if (this.lockedThreatId === threatId && this.lockState !== 'none') {
      return;
    }

    this.lockedThreatId = threatId;
    this.lockState = 'acquiring';
    this.lockProgress = 0;
    this.pendingLaunchOnLock = false;
    this.lockBatteryId = this.operator.mannedBatteryId;
  }

  lockSelectedContact() {
    if (this.selectedThreatId) {
      this.lockThreat(this.selectedThreatId);
    }
  }

  launchInterceptor(
    _aimPoint?: Vec3,
    preferredBatteryId?: string
  ): SimEvent | null {
    if (this.phase !== 'playing') return null;
    if (!this.operator.mannedBatteryId && !preferredBatteryId) return null;

    const locked = this.lockedThreatId
      ? this.threats.find((t) => t.id === this.lockedThreatId && t.alive) ?? null
      : null;

    if (!locked) return null;

    if (this.lockState === 'acquiring') {
      this.pendingLaunchOnLock = true;
      return null;
    }

    if (this.lockState !== 'locked') return null;

    const activeBatteryId = preferredBatteryId ?? this.operator.mannedBatteryId;
    const chosenBattery = activeBatteryId
      ? this.batteries.find((b) => b.id === activeBatteryId) ?? null
      : null;

    if (!chosenBattery || chosenBattery.relocating) return null;

    return this.fireInterceptorFromBattery(chosenBattery, locked, true);
  }

  private fireInterceptorFromBattery(
    chosenBattery: SimBattery,
    targetThreat: SimThreat,
    countAsPlayerShot: boolean
  ): SimEvent | null {
    const chosenTubeIndex = chosenBattery.tubes.findIndex(
      (state) => state === 'ready'
    );
    if (chosenTubeIndex === -1) {
      return null;
    }

    if (this.reserveMissiles > 0) {
      chosenBattery.tubes[chosenTubeIndex] = 'reloading';
      chosenBattery.reloadTimers[chosenTubeIndex] = chosenBattery.reloadDuration;
      this.reserveMissiles -= 1;
    } else {
      chosenBattery.tubes[chosenTubeIndex] = 'empty';
    }

    if (countAsPlayerShot) {
      this.missilesFired += 1;
    }

    const leadTarget = computeLeadPoint(
      chosenBattery.position,
      INTERCEPTOR_SPEED,
      targetThreat.position,
      targetThreat.velocity
    );

    const toTarget = vecSub(leadTarget, chosenBattery.position);
    const horizDist = Math.hypot(toTarget.x, toTarget.z);
    chosenBattery.turretYaw = Math.atan2(toTarget.x, toTarget.z);
    chosenBattery.turretPitch = Math.max(
      0.35,
      Math.min(1.18, Math.atan2(toTarget.y + 40, Math.max(1, horizDist)))
    );

    const launchDir = vecNormalize({
      x: toTarget.x,
      y: Math.max(toTarget.y + 24, horizDist * 0.34),
      z: toTarget.z,
    });

    const spawnPos: Vec3 = {
      x: chosenBattery.position.x + launchDir.x * 6,
      y: chosenBattery.position.y + 4 + launchDir.y * 6,
      z: chosenBattery.position.z + launchDir.z * 6,
    };

    const interceptor: SimInterceptor = {
      id: `msl-${this.nextId++}`,
      batteryId: chosenBattery.id,
      source: 'sam',
      position: spawnPos,
      prevPosition: { ...spawnPos },
      velocity: vecScale(launchDir, INTERCEPTOR_SPEED),
      speed: INTERCEPTOR_SPEED,
      turnRate: INTERCEPTOR_TURN_RATE,
      targetThreatId: targetThreat.id,
      targetPoint: null,
      life: 18.0,
      maxLife: 18.0,
      spoofed: false,
      active: true,
    };

    this.interceptors.push(interceptor);

    return {
      type: 'interceptor_launched',
      interceptor: { ...interceptor },
      batteryId: chosenBattery.id,
      tubeIndex: chosenTubeIndex,
    };
  }

  fireManualCiws(aimPoint: Vec3): SimEvent[] {
    if (this.phase !== 'playing') return [];
    const ciws = this.ciwsList[0];
    if (!ciws || ciws.overheated || ciws.fireCooldown > 0) return [];
    return this.executeCiwsShot(ciws, aimPoint, null);
  }

  step(rawDt: number): SimEvent[] {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt === 0) return [];

    if (this.phase === 'victory') {
      this.simTime += dt;
      this.updateFriendlyJetsVictoryFlyover(dt);
      return [];
    }

    if (this.phase !== 'playing') {
      return [];
    }

    this.simTime += dt;
    const events: SimEvent[] = [];

    this.updateVehicleAndOperator(dt);
    this.updateBatteries(dt, events);
    this.updateNpcOperators(dt, events);
    this.updateIdentifyAndLock(dt, events);
    this.spawnWaveThreats(dt, events);
    this.maintainBalancedGroundFront(dt, events);
    this.updateThreats(dt, events);
    this.updateFriendlyJets(dt, events);
    this.updateSnipers(dt, events);
    this.updateInterceptors(dt, events);
    this.resolveCollisions(events);
    this.updateCiws(dt, events);
    this.updateGroundCombat(dt, events);
    this.cleanupEntities();

    if (this.health <= 0) {
      this.phase = 'gameOver';
      events.push({ type: 'game_over' });
    } else if (
      this.threatsSpawned >= this.waveTotalThreats &&
      this.threats.length === 0
    ) {
      this.operator.mannedBatteryId = null;
      this.selectRadarContact(null);
      this.lockThreat(null);

      if (this.wave >= this.maxWaves) {
        const integrityBonus = Math.round(this.health * 15);
        this.score += integrityBonus;
        this.phase = 'victory';
        events.push({
          type: 'victory',
          wave: this.wave,
          score: this.score,
          health: this.health,
        });
      } else {
        const bonusCredits = 130 + this.wave * 55;
        this.credits += bonusCredits;
        this.phase = 'resupply';
        events.push({
          type: 'wave_cleared',
          wave: this.wave,
          bonusCredits,
        });
      }
    }

    return events;
  }

  private updateVehicleAndOperator(dt: number) {
    if (this.operator.mannedBatteryId) {
      const bat = this.batteries.find(
        (b) => b.id === this.operator.mannedBatteryId
      );
      if (bat) {
        this.operator.position = { ...bat.consolePosition };
      }
      this.operator.isMoving = false;
      this.operator.isSprinting = false;
      this.vehicle.speed *= Math.max(0, 1 - dt * 3);
      return;
    }

    if (this.operator.inVehicle) {
      const throttle = this.operatorInput.forward;
      const steerInput = -this.operatorInput.right;
      const boost = this.operatorInput.sprint ? 1.25 : 1.0;

      if (Math.abs(throttle) > 0.05) {
        this.vehicle.speed += throttle * VEHICLE_ACCEL * boost * dt;
      } else {
        this.vehicle.speed *= Math.max(0, 1 - dt * 2.4);
      }

      const maxSpd = VEHICLE_MAX_SPEED * boost;
      this.vehicle.speed = Math.max(-32, Math.min(maxSpd, this.vehicle.speed));

      if (Math.abs(this.vehicle.speed) > 0.8) {
        const speedFactor = Math.min(1, Math.abs(this.vehicle.speed) / 14);
        const dirSign = this.vehicle.speed >= 0 ? 1 : -1;
        this.vehicle.yaw += steerInput * 2.1 * speedFactor * dirSign * dt;
      }
      this.vehicle.steering = steerInput * 0.45;
      this.vehicle.wheelSpin += this.vehicle.speed * dt * 0.9;

      let nx =
        this.vehicle.position.x + Math.sin(this.vehicle.yaw) * this.vehicle.speed * dt;
      let nz =
        this.vehicle.position.z + Math.cos(this.vehicle.yaw) * this.vehicle.speed * dt;
      const r = Math.hypot(nx, nz);
      if (r > 1550) {
        nx = (nx / r) * 1550;
        nz = (nz / r) * 1550;
      }
      const ny = Math.max(0, getTerrainHeight(nx, nz));
      this.vehicle.position = { x: nx, y: ny, z: nz };

      this.operator.position = { ...this.vehicle.position };
      this.operator.yaw = this.vehicle.yaw;
      this.operator.isMoving = false;
      this.operator.isSprinting = false;
      this.operator.nearVehicle = true;
    } else {
      const fwd = this.operatorInput.forward;
      const rgt = this.operatorInput.right;
      const mag = Math.hypot(fwd, rgt);

      if (mag > 0.05) {
        const nf = fwd / mag;
        const nr = rgt / mag;
        const camYaw = this.operatorInput.cameraYaw;

        const moveX = -Math.sin(camYaw) * nf + Math.cos(camYaw) * nr;
        const moveZ = -Math.cos(camYaw) * nf - Math.sin(camYaw) * nr;

        const speed = this.operatorInput.sprint
          ? OPERATOR_SPRINT_SPEED
          : OPERATOR_WALK_SPEED;

        let nx = this.operator.position.x + moveX * speed * dt;
        let nz = this.operator.position.z + moveZ * speed * dt;

        const r = Math.hypot(nx, nz);
        if (r > 1550) {
          nx = (nx / r) * 1550;
          nz = (nz / r) * 1550;
        }

        const ny = Math.max(0, getTerrainHeight(nx, nz));
        this.operator.position = { x: nx, y: ny, z: nz };
        this.operator.yaw = Math.atan2(moveX, moveZ);
        this.operator.isMoving = true;
        this.operator.isSprinting = this.operatorInput.sprint;
        this.operator.walkPhase += dt * (this.operatorInput.sprint ? 14 : 9);
      } else {
        this.operator.isMoving = false;
        this.operator.isSprinting = false;
      }

      this.operator.nearVehicle =
        vecDistance(this.operator.position, this.vehicle.position) <=
        VEHICLE_ENTER_RADIUS;
    }

    let nearestId: string | null = null;
    let nearestDist = OPERATOR_INTERACT_RADIUS;
    for (const bat of this.batteries) {
      if (bat.relocating) continue;
      const d = Math.hypot(
        this.operator.position.x - bat.position.x,
        this.operator.position.z - bat.position.z
      );
      if (d < nearestDist) {
        nearestDist = d;
        nearestId = bat.id;
      }
    }
    this.operator.nearestBatteryId = nearestId;
  }

  private updateBatteries(dt: number, events: SimEvent[]) {
    for (const battery of this.batteries) {
      // Handle shoot-and-scoot TEL relocation
      if (battery.relocating && battery.relocateTargetPos) {
        const dest = battery.relocateTargetPos;
        const dx = dest.x - battery.position.x;
        const dz = dest.z - battery.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= 3.5) {
          battery.position = { ...dest };
          battery.relocating = false;
          if (battery.relocateTargetPadId) {
            battery.padId = battery.relocateTargetPadId;
          }
          const pad = SAM_RELOCATION_PADS.find((p) => p.id === battery.padId);
          battery.relocateTargetPadId = null;
          battery.relocateTargetPos = null;
          const rel = this.computeRelativeSitePositions(
            battery.position,
            battery.headingYaw
          );
          battery.radarPosition = rel.radarPosition;
          battery.consolePosition = rel.consolePosition;
          events.push({
            type: 'battery_relocate_arrived',
            batteryId: battery.id,
            padName: pad?.name ?? battery.padId,
          });
        } else {
          const targetYaw = Math.atan2(dx, dz);
          let dy = targetYaw - battery.headingYaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          battery.headingYaw += dy * Math.min(1, dt * 3.5);

          const stepDist = Math.min(dist, TEL_RELOCATE_SPEED * dt);
          const nx = battery.position.x + (dx / dist) * stepDist;
          const nz = battery.position.z + (dz / dist) * stepDist;
          const ny = Math.max(0, getTerrainHeight(nx, nz)) + 4.5;
          battery.position = { x: nx, y: ny, z: nz };
          battery.relocateWheelSpin += stepDist * 0.9;
          battery.turretYaw = battery.headingYaw;
          battery.turretPitch = 0.08; // Stowed travel elevation
          battery.radarYaw = battery.headingYaw;
          battery.radarPitch = 0.05;

          const rel = this.computeRelativeSitePositions(
            battery.position,
            battery.headingYaw
          );
          battery.radarPosition = rel.radarPosition;
          battery.consolePosition = rel.consolePosition;
        }
      }

      const playerManned = this.operator.mannedBatteryId === battery.id;
      const npcManned = this.npcOperators.some(
        (n) => n.assignedBatteryId === battery.id && n.state === 'seated'
      );
      const manBonus = playerManned ? 1.5 : npcManned ? 1.25 : 1.0;

      for (let i = 0; i < battery.tubes.length; i++) {
        if (battery.tubes[i] === 'reloading') {
          battery.reloadTimers[i] -= dt * manBonus;
          if (battery.reloadTimers[i] <= 0) {
            battery.reloadTimers[i] = 0;
            battery.tubes[i] = 'ready';
          }
        }
      }
    }
  }

  /**
   * NPC SAM operators lock and engage aerial threats autonomously when seated,
   * and wait beside the console when the player swaps seats with them.
   */
  private updateNpcOperators(dt: number, events: SimEvent[]) {
    const cfg = this.getDiffConfig();
    const radarRange = this.getRadarRange();

    for (const npc of this.npcOperators) {
      const bat = npc.assignedBatteryId
        ? this.batteries.find((b) => b.id === npc.assignedBatteryId) ?? null
        : null;

      if (npc.state === 'waiting') {
        // Stand beside console and wait patiently until player finishes
        if (bat) {
          npc.position = {
            x: bat.consolePosition.x + 3.4,
            y: bat.consolePosition.y,
            z: bat.consolePosition.z + 1.8,
          };
          npc.yaw = Math.atan2(-3.4, -1.8);
        }
        npc.lockThreatId = null;
        npc.lockProgress = 0;
        continue;
      }

      if (npc.state === 'seated' && bat) {
        npc.position = { ...bat.consolePosition };
        npc.yaw = bat.turretYaw;
        npc.fireCooldown = Math.max(0, npc.fireCooldown - dt);

        if (bat.relocating) {
          npc.lockThreatId = null;
          npc.lockProgress = 0;
          continue;
        }

        // Autonomous target acquisition & engagement by NPC SAM operator
        let target = npc.lockThreatId
          ? this.threats.find((t) => t.id === npc.lockThreatId && t.alive) ?? null
          : null;

        if (target) {
          const distFromSite = vecDistance(bat.position, target.position);
          if (distFromSite > SAM_MAX_ENVELOPE || !target.isDetected) {
            target = null;
            npc.lockThreatId = null;
            npc.lockProgress = 0;
          }
        }

        if (!target) {
          let bestScore = Infinity;
          for (const t of this.threats) {
            if (!t.alive || !t.isDetected) continue;
            const dSite = vecDistance(bat.position, t.position);
            if (dSite > Math.min(SAM_MAX_ENVELOPE, radarRange * 1.05)) continue;
            const alreadyTargeted = this.interceptors.some(
              (m) => m.active && !m.spoofed && m.targetThreatId === t.id
            );
            const otherNpcTargeting = this.npcOperators.some(
              (other) => other.id !== npc.id && other.lockThreatId === t.id
            );
            const penalty = (alreadyTargeted ? 900 : 0) + (otherNpcTargeting ? 450 : 0);
            const distCity = Math.hypot(t.position.x, t.position.z);
            const score = distCity + penalty;
            if (score < bestScore) {
              bestScore = score;
              target = t;
            }
          }
          if (target) {
            npc.lockThreatId = target.id;
            npc.lockProgress = 0;
          }
        }

        if (target) {
          const toTarget = vecSub(target.position, bat.radarPosition);
          const horiz = Math.hypot(toTarget.x, toTarget.z);
          const targetYaw = Math.atan2(toTarget.x, toTarget.z);
          const targetPitch = Math.max(
            0.05,
            Math.atan2(toTarget.y, Math.max(1, horiz))
          );

          let dy = targetYaw - bat.radarYaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          bat.radarYaw += dy * Math.min(1, dt * 5.0);
          bat.radarPitch += (targetPitch - bat.radarPitch) * Math.min(1, dt * 5.0);

          let tdy = targetYaw - bat.turretYaw;
          while (tdy > Math.PI) tdy -= Math.PI * 2;
          while (tdy < -Math.PI) tdy += Math.PI * 2;
          bat.turretYaw += tdy * Math.min(1, dt * 4.0);
          bat.turretPitch +=
            (Math.max(0.32, Math.min(1.15, targetPitch + 0.15)) - bat.turretPitch) *
            Math.min(1, dt * 4.0);

          const stealthMult = target.type === 'stealth' ? 0.65 : 1.0;
          npc.lockProgress = Math.min(
            1,
            npc.lockProgress + dt * 0.58 * cfg.lockSpeedMult * stealthMult
          );

          const hasReadyTube = bat.tubes.some((s) => s === 'ready');
          const alreadyInbound = this.interceptors.some(
            (m) => m.active && !m.spoofed && m.targetThreatId === target!.id
          );
          const distToCity = Math.hypot(target.position.x, target.position.z);
          const reserveAllow = this.reserveMissiles > 4 || distToCity < 720;

          if (
            npc.lockProgress >= 1 &&
            npc.fireCooldown <= 0 &&
            hasReadyTube &&
            !alreadyInbound &&
            reserveAllow
          ) {
            const ev = this.fireInterceptorFromBattery(bat, target, false);
            if (ev) {
              events.push(ev);
              npc.fireCooldown = cfg.npcEngagementInterval;
              npc.lockProgress = 0;
            }
          }
        }
      }
    }
  }

  private updateIdentifyAndLock(dt: number, events: SimEvent[]) {
    const cfg = this.getDiffConfig();

    if (this.selectedThreatId) {
      const selThreat = this.threats.find(
        (t) => t.id === this.selectedThreatId && t.alive
      );
      if (!selThreat) {
        this.selectRadarContact(null);
      } else if (this.identifyState === 'identifying') {
        const idRate =
          (selThreat.type === 'stealth' ? 0.95 : 1.65) * cfg.lockSpeedMult;
        this.identifyProgress = Math.min(1, this.identifyProgress + idRate * dt);
        if (this.identifyProgress >= 1) {
          selThreat.isIdentified = true;
          this.identifyState = 'identified';
          events.push({
            type: 'threat_identified',
            threatId: selThreat.id,
            threatType: selThreat.type,
          });
          if (this.lockAfterIdentify) {
            this.lockAfterIdentify = false;
            this.lockThreat(selThreat.id);
          }
        }
      }
    }

    if (!this.lockedThreatId) {
      this.lockState = 'none';
      this.lockProgress = 0;
      return;
    }

    const threat = this.threats.find(
      (t) => t.id === this.lockedThreatId && t.alive
    );
    if (!threat) {
      this.lockThreat(null);
      return;
    }

    const battery =
      this.batteries.find((b) => b.id === this.lockBatteryId) ?? this.batteries[0];

    if (battery && !battery.relocating) {
      const toTarget = vecSub(threat.position, battery.radarPosition);
      const horiz = Math.hypot(toTarget.x, toTarget.z);
      const targetYaw = Math.atan2(toTarget.x, toTarget.z);
      const targetPitch = Math.max(0.05, Math.atan2(toTarget.y, Math.max(1, horiz)));

      let dy = targetYaw - battery.radarYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      battery.radarYaw += dy * Math.min(1, dt * 6);
      battery.radarPitch += (targetPitch - battery.radarPitch) * Math.min(1, dt * 6);
    }

    if (this.lockState === 'acquiring') {
      const isManned = battery && this.operator.mannedBatteryId === battery.id;
      const manMult = isManned ? 1.65 : 1.0;
      const stealthMult = threat.type === 'stealth' ? 0.62 : 1.0;
      const acqSpeed = 1.5 * manMult * stealthMult * cfg.lockSpeedMult;

      this.lockProgress = Math.min(1, this.lockProgress + acqSpeed * dt);
      if (this.lockProgress >= 1) {
        this.lockState = 'locked';
        events.push({
          type: 'radar_lock_acquired',
          threatId: threat.id,
          batteryId: battery?.id ?? 'sam-alpha',
        });

        if (this.pendingLaunchOnLock) {
          this.pendingLaunchOnLock = false;
          const launchEv = this.launchInterceptor(undefined, battery?.id);
          if (launchEv) events.push(launchEv);
        }
      }
    }
  }

  private spawnWaveThreats(dt: number, events: SimEvent[]) {
    if (this.threatsSpawned >= this.waveTotalThreats) return;

    this.spawnTimer += dt;
    if (this.spawnTimer < this.spawnInterval) return;

    this.spawnTimer = 0;
    const type = this.pickThreatTypeForWave(this.wave);
    const threat = this.createThreat(type);
    this.threats.push(threat);
    this.threatsSpawned += 1;
    events.push({ type: 'threat_spawned', threat: { ...threat } });
  }

  /**
   * Keeps the ground battle outside the city evenly matched (14 vs 14).
   */
  private maintainBalancedGroundFront(dt: number, events: SimEvent[]) {
    this.groundReinforceTimer -= dt;
    if (this.groundReinforceTimer > 0) return;
    this.groundReinforceTimer = 2.0;

    const friendlyAlive = this.groundUnits.filter(
      (u) => u.alive && u.faction === 'friendly'
    ).length;
    const hostileAlive = this.groundUnits.filter(
      (u) => u.alive && u.faction === 'hostile'
    ).length;

    if (friendlyAlive < 12) {
      this.spawnGroundPlatoons('friendly', Math.min(4, 14 - friendlyAlive), events);
    }
    if (hostileAlive < 12) {
      this.spawnGroundPlatoons('hostile', Math.min(4, 14 - hostileAlive), events);
    }
  }

  private pickThreatTypeForWave(wave: number): ThreatType {
    const r = this.rng();
    const hardShift = this.difficulty === 'hard' ? 1 : 0;
    const effectiveWave = wave + hardShift;

    if (effectiveWave === 1) {
      return r < 0.6 ? 'fighter' : 'drone';
    }
    if (effectiveWave === 2) {
      if (r < 0.35) return 'fighter';
      if (r < 0.62) return 'drone';
      if (r < 0.84) return 'bomber';
      return 'stealth';
    }
    if (r < 0.28) return 'fighter';
    if (r < 0.48) return 'drone';
    if (r < 0.66) return 'bomber';
    if (r < 0.84) return 'stealth';
    return 'cruise_missile';
  }

  private createThreat(type: ThreatType, overridePos?: Vec3): SimThreat {
    const spec = THREAT_SPECS[type];
    const cfg = this.getDiffConfig();
    const angle = this.rng() * Math.PI * 2;
    const spawnDist =
      type === 'cruise_missile'
        ? 2150 + this.rng() * 520
        : 2450 + this.rng() * 680;

    const x = overridePos ? overridePos.x : Math.cos(angle) * spawnDist;
    const z = overridePos ? overridePos.z : Math.sin(angle) * spawnDist;
    const baseAlt =
      spec.altitudeRange[0] +
      this.rng() * (spec.altitudeRange[1] - spec.altitudeRange[0]);
    const terrainY = getTerrainHeight(x, z);
    const y = overridePos
      ? overridePos.y
      : Math.max(terrainY + 30, baseAlt);

    const speed =
      (spec.speedRange[0] +
        this.rng() * (spec.speedRange[1] - spec.speedRange[0])) *
      cfg.threatSpeedMult *
      (1 + Math.min(0.32, (this.wave - 1) * 0.04));

    const startPos: Vec3 = { x, y, z };
    const waypoints = this.buildApproachWaypoints(startPos, type, baseAlt);
    const initialDir = vecNormalize(vecSub(waypoints[0], startPos));
    const trackCode = `TRK-${String(this.nextTrackNum++).padStart(2, '0')}`;
    const hp = spec.hp + (type !== 'cruise_missile' ? cfg.threatHpBonus : 0);

    return {
      id: `thr-${this.nextId++}`,
      trackCode,
      type,
      position: startPos,
      prevPosition: { ...startPos },
      velocity: vecScale(initialDir, speed),
      speed,
      hp,
      maxHp: hp,
      detectionRange: spec.detectionRange,
      radarSignature: spec.radarSignature,
      isDetected: false,
      isIdentified: false,
      radarFlickerVisible: true,
      flareCharges: spec.flareCharges,
      flareCooldown: 0,
      cruiseLaunchCooldown: type === 'bomber' ? 1 : 0,
      damage: Math.max(5, Math.round(spec.damage * cfg.threatDamageMult)),
      scoreValue: spec.scoreValue,
      creditValue: spec.creditValue,
      waypoints,
      waypointIndex: 0,
      bankAngle: 0,
      pitchAngle: 0,
      yawAngle: Math.atan2(initialDir.x, initialDir.z),
      age: 0,
      alive: true,
    };
  }

  private buildApproachWaypoints(
    start: Vec3,
    type: ThreatType,
    cruiseAlt: number
  ): Vec3[] {
    const waypoints: Vec3[] = [];
    const segments = 4;

    const toCenter = vecNormalize(vecSub(CITY_CORE, start));
    const perp = { x: -toCenter.z, y: 0, z: toCenter.x };
    const curveSide = this.rng() < 0.5 ? 1 : -1;
    const curveAmp =
      type === 'bomber'
        ? 180
        : type === 'fighter'
          ? 380
          : type === 'drone'
            ? 280
            : 210;

    for (let i = 1; i < segments; i++) {
      const progress = i / segments;
      const lat = Math.sin(progress * Math.PI) * curveAmp * curveSide;
      const wx = start.x + (CITY_CORE.x - start.x) * progress + perp.x * lat;
      const wz = start.z + (CITY_CORE.z - start.z) * progress + perp.z * lat;
      const terrain = getTerrainHeight(wx, wz);
      const wy =
        type === 'cruise_missile'
          ? Math.max(22, terrain + 20)
          : Math.max(terrain + 28, cruiseAlt * (1 - progress * 0.35));

      waypoints.push({ x: wx, y: wy, z: wz });
    }

    waypoints.push({ ...CITY_CORE });
    return waypoints;
  }

  private updateThreats(dt: number, events: SimEvent[]) {
    const radarRange = this.getRadarRange();

    for (const threat of this.threats) {
      if (!threat.alive) continue;
      threat.age += dt;
      threat.prevPosition = { ...threat.position };
      threat.flareCooldown = Math.max(0, threat.flareCooldown - dt);

      const targetWp = threat.waypoints[threat.waypointIndex] ?? CITY_CORE;
      const distToWp = vecDistance(threat.position, targetWp);

      if (distToWp < 70 && threat.waypointIndex < threat.waypoints.length - 1) {
        threat.waypointIndex += 1;
      }

      const activeWp = threat.waypoints[threat.waypointIndex] ?? CITY_CORE;
      const lookAheadPos = { ...activeWp };
      if (threat.type === 'cruise_missile') {
        const groundY = getTerrainHeight(
          threat.position.x + threat.velocity.x * 0.4,
          threat.position.z + threat.velocity.z * 0.4
        );
        lookAheadPos.y = Math.max(18, groundY + 20);
      }

      const prevDir = vecNormalize(threat.velocity);
      const desiredDir = vecNormalize(vecSub(lookAheadPos, threat.position));

      const turnRate =
        threat.type === 'fighter'
          ? 2.2
          : threat.type === 'drone'
            ? 1.8
            : 1.1;
      const blend = Math.min(1, turnRate * dt);
      const nextDir = vecNormalize({
        x: prevDir.x + (desiredDir.x - prevDir.x) * blend,
        y: prevDir.y + (desiredDir.y - prevDir.y) * blend,
        z: prevDir.z + (desiredDir.z - prevDir.z) * blend,
      });

      threat.velocity = vecScale(nextDir, threat.speed);
      threat.position = {
        x: threat.position.x + threat.velocity.x * dt,
        y: threat.position.y + threat.velocity.y * dt,
        z: threat.position.z + threat.velocity.z * dt,
      };

      const minClearance =
        getTerrainHeight(threat.position.x, threat.position.z) + 14;
      if (threat.position.y < minClearance) {
        threat.position.y = minClearance;
      }

      const nextYaw = Math.atan2(nextDir.x, nextDir.z);
      let yawDelta = nextYaw - threat.yawAngle;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const targetBank = Math.max(-0.75, Math.min(0.75, -yawDelta * 12));
      threat.bankAngle += (targetBank - threat.bankAngle) * Math.min(1, dt * 6);
      threat.yawAngle = nextYaw;
      threat.pitchAngle = Math.asin(Math.max(-0.95, Math.min(0.95, nextDir.y)));

      const distToCity = Math.hypot(threat.position.x, threat.position.z);
      if (
        threat.type === 'bomber' &&
        threat.cruiseLaunchCooldown > 0 &&
        distToCity < 1500 &&
        distToCity > 750
      ) {
        threat.cruiseLaunchCooldown = 0;
        const launched = this.createThreat('cruise_missile', {
          x: threat.position.x,
          y: Math.max(36, threat.position.y - 12),
          z: threat.position.z,
        });
        this.threats.push(launched);
        events.push({ type: 'threat_spawned', threat: { ...launched } });
      }

      const effectiveRange = radarRange * (0.48 + 0.52 * threat.radarSignature);
      threat.isDetected = distToCity <= effectiveRange;
      threat.radarFlickerVisible =
        threat.type !== 'stealth' ||
        distToCity < 850 ||
        Math.sin(this.simTime * 5 + threat.age) > -0.15;

      if (distToCity < CITY_IMPACT_RADIUS && threat.position.y < 240) {
        threat.alive = false;
        this.health = Math.max(0, this.health - threat.damage);
        events.push({
          type: 'threat_impact_city',
          threatId: threat.id,
          threatType: threat.type,
          position: { ...threat.position },
          damage: threat.damage,
        });
      }
    }
  }

  /**
   * Friendly CAP Fighter Jets patrol and actively intercept enemy air threats.
   */
  private updateFriendlyJets(dt: number, events: SimEvent[]) {
    for (let idx = 0; idx < this.friendlyJets.length; idx++) {
      const jet = this.friendlyJets[idx];
      jet.prevPosition = { ...jet.position };
      jet.missileCooldown = Math.max(0, jet.missileCooldown - dt);
      jet.cannonCooldown = Math.max(0, jet.cannonCooldown - dt);

      let target = jet.targetThreatId
        ? this.threats.find((t) => t.id === jet.targetThreatId && t.alive) ?? null
        : null;

      if (!target) {
        let bestDist = Infinity;
        for (const t of this.threats) {
          if (!t.alive) continue;
          const d = vecDistance(jet.position, t.position);
          if (d < bestDist) {
            bestDist = d;
            target = t;
          }
        }
        jet.targetThreatId = target ? target.id : null;
      }

      let desiredPos: Vec3;
      if (target) {
        desiredPos = computeLeadPoint(
          jet.position,
          jet.speed,
          target.position,
          target.velocity
        );
        jet.speed = 188;
      } else {
        jet.patrolAngle += dt * 0.24;
        const r = 580 + idx * 90;
        desiredPos = {
          x: Math.cos(jet.patrolAngle) * r,
          y: 220 + idx * 20,
          z: Math.sin(jet.patrolAngle) * r,
        };
        jet.speed = 148;
      }

      const prevDir = vecNormalize(jet.velocity);
      const desiredDir = vecNormalize(vecSub(desiredPos, jet.position));
      const nextDir = vecNormalize({
        x: prevDir.x + (desiredDir.x - prevDir.x) * Math.min(1, 2.6 * dt),
        y: prevDir.y + (desiredDir.y - prevDir.y) * Math.min(1, 2.6 * dt),
        z: prevDir.z + (desiredDir.z - prevDir.z) * Math.min(1, 2.6 * dt),
      });

      jet.velocity = vecScale(nextDir, jet.speed);
      jet.position = {
        x: jet.position.x + jet.velocity.x * dt,
        y: Math.max(
          getTerrainHeight(jet.position.x, jet.position.z) + 55,
          jet.position.y + jet.velocity.y * dt
        ),
        z: jet.position.z + jet.velocity.z * dt,
      };

      const nextYaw = Math.atan2(nextDir.x, nextDir.z);
      let yawDelta = nextYaw - jet.yawAngle;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const targetBank = Math.max(-0.85, Math.min(0.85, -yawDelta * 14));
      jet.bankAngle += (targetBank - jet.bankAngle) * Math.min(1, dt * 6);
      jet.yawAngle = nextYaw;
      jet.pitchAngle = Math.asin(Math.max(-0.9, Math.min(0.9, nextDir.y)));

      // Engage enemy threat with AAM or 20mm Vulcan cannon
      if (target && target.alive) {
        const distToTarget = vecDistance(jet.position, target.position);
        const toTargetNorm = vecNormalize(vecSub(target.position, jet.position));
        const forwardDot = vecDot(nextDir, toTargetNorm);

        if (distToTarget < 270 && forwardDot > 0.72 && jet.cannonCooldown <= 0) {
          jet.cannonCooldown = 0.28;
          const hit = this.rng() < 0.34;
          events.push({
            type: 'jet_cannon_fired',
            from: { ...jet.position },
            to: {
              x: target.position.x + (hit ? 0 : (this.rng() - 0.5) * 10),
              y: target.position.y + (hit ? 0 : (this.rng() - 0.5) * 6),
              z: target.position.z + (hit ? 0 : (this.rng() - 0.5) * 10),
            },
            hit,
          });
          if (hit) {
            this.damageThreat(target, 1, 'friendly_jet', events);
          }
        } else if (
          distToTarget < 1100 &&
          distToTarget > 240 &&
          forwardDot > 0.78 &&
          jet.missileCooldown <= 0
        ) {
          jet.missileCooldown = 7.5;
          const aam: SimInterceptor = {
            id: `aam-${this.nextId++}`,
            batteryId: jet.id,
            source: 'friendly_jet',
            position: { ...jet.position },
            prevPosition: { ...jet.position },
            velocity: vecScale(toTargetNorm, 480),
            speed: 480,
            turnRate: 5.0,
            targetThreatId: target.id,
            targetPoint: null,
            life: 7.5,
            maxLife: 7.5,
            spoofed: false,
            active: true,
          };
          this.interceptors.push(aam);
          events.push({
            type: 'interceptor_launched',
            interceptor: { ...aam },
            batteryId: jet.id,
            tubeIndex: 0,
          });
        }
      }
    }
  }

  private updateFriendlyJetsVictoryFlyover(dt: number) {
    const t = this.simTime;
    const leadAngle = t * 0.38;
    const radius = 340;
    const blend = Math.min(1, dt * 3.5);
    for (let i = 0; i < this.friendlyJets.length; i++) {
      const jet = this.friendlyJets[i];
      jet.prevPosition = { ...jet.position };
      const offsetAngle = leadAngle - i * 0.16;
      const radialOffset = i === 0 ? 0 : i % 2 === 1 ? -28 : 28;
      const r = radius + radialOffset;
      const tx = Math.cos(offsetAngle) * r;
      const tz = Math.sin(offsetAngle) * r;
      const ty = 155 + i * 8;

      const nx = jet.position.x + (tx - jet.position.x) * blend;
      const ny = jet.position.y + (ty - jet.position.y) * blend;
      const nz = jet.position.z + (tz - jet.position.z) * blend;

      const dx = -Math.sin(offsetAngle);
      const dz = Math.cos(offsetAngle);
      jet.position = { x: nx, y: ny, z: nz };
      jet.velocity = { x: dx * 165, y: 0, z: dz * 165 };
      jet.yawAngle = Math.atan2(dx, dz);
      jet.pitchAngle = 0;
      jet.bankAngle = -0.35;
    }
  }

  /**
   * Rooftop Snipers in perimeter towers target advancing hostile soldiers and low drones.
   */
  private updateSnipers(dt: number, events: SimEvent[]) {
    const cfg = this.getDiffConfig();

    for (const sniper of this.snipers) {
      sniper.fireCooldown = Math.max(0, sniper.fireCooldown - dt);
      sniper.recoilTimer = Math.max(0, sniper.recoilTimer - dt);

      // Prefer nearest hostile ground soldier within 680m, fallback to low drone within 460m
      let bestGround: SimGroundUnit | null = null;
      let bestGroundDist = 680;
      for (const u of this.groundUnits) {
        if (!u.alive || u.faction !== 'hostile') continue;
        const d = vecDistance(sniper.position, u.position);
        if (d < bestGroundDist) {
          bestGroundDist = d;
          bestGround = u;
        }
      }

      if (bestGround) {
        sniper.targetId = bestGround.id;
        const aimPos: Vec3 = {
          x: bestGround.position.x,
          y: bestGround.position.y + 1.5,
          z: bestGround.position.z,
        };
        sniper.aimPoint = aimPos;
        const toTarget = vecSub(aimPos, sniper.position);
        sniper.yaw = Math.atan2(toTarget.x, toTarget.z);
        sniper.pitch = Math.atan2(toTarget.y, Math.hypot(toTarget.x, toTarget.z));

        if (sniper.fireCooldown <= 0) {
          sniper.fireCooldown = 2.6;
          sniper.recoilTimer = 0.3;
          const hit = this.rng() < 0.84;
          events.push({
            type: 'sniper_fired',
            sniperId: sniper.id,
            from: {
              x: sniper.position.x + Math.sin(sniper.yaw) * 1.4,
              y: sniper.position.y + 1.4,
              z: sniper.position.z + Math.cos(sniper.yaw) * 1.4,
            },
            to: hit
              ? aimPos
              : {
                  x: aimPos.x + (this.rng() - 0.5) * 4,
                  y: aimPos.y,
                  z: aimPos.z + (this.rng() - 0.5) * 4,
                },
            hit,
          });

          if (hit) {
            bestGround.hp -= cfg.sniperDamage;
            if (bestGround.hp <= 0) {
              bestGround.alive = false;
              bestGround.stance = 'dead';
              bestGround.deathTimer = 4.0;
              this.sniperKills += 1;
              this.score += 35;
              events.push({
                type: 'ground_unit_killed',
                unitId: bestGround.id,
                position: { ...bestGround.position },
              });
            }
          }
        }
        continue;
      }

      // Secondary target: low-flying drones near city perimeter
      let bestDrone: SimThreat | null = null;
      let bestDroneDist = 460;
      for (const t of this.threats) {
        if (!t.alive || t.type !== 'drone') continue;
        const d = vecDistance(sniper.position, t.position);
        if (d < bestDroneDist) {
          bestDroneDist = d;
          bestDrone = t;
        }
      }

      if (bestDrone) {
        sniper.targetId = bestDrone.id;
        sniper.aimPoint = { ...bestDrone.position };
        const toTarget = vecSub(bestDrone.position, sniper.position);
        sniper.yaw = Math.atan2(toTarget.x, toTarget.z);
        sniper.pitch = Math.atan2(toTarget.y, Math.hypot(toTarget.x, toTarget.z));

        if (sniper.fireCooldown <= 0) {
          sniper.fireCooldown = 2.3;
          sniper.recoilTimer = 0.3;
          const hit = this.rng() < 0.65;
          events.push({
            type: 'sniper_fired',
            sniperId: sniper.id,
            from: {
              x: sniper.position.x + Math.sin(sniper.yaw) * 1.4,
              y: sniper.position.y + 1.4,
              z: sniper.position.z + Math.cos(sniper.yaw) * 1.4,
            },
            to: { ...bestDrone.position },
            hit,
          });
          if (hit) {
            this.damageThreat(bestDrone, 1, 'sniper', events);
          }
        }
      } else {
        sniper.targetId = null;
        sniper.aimPoint = null;
      }
    }
  }

  private updateInterceptors(dt: number, events: SimEvent[]) {
    const cfg = this.getDiffConfig();

    for (const msl of this.interceptors) {
      if (!msl.active) continue;
      msl.prevPosition = { ...msl.position };
      msl.life -= dt;

      if (msl.life <= 0) {
        msl.active = false;
        events.push({
          type: 'interceptor_removed',
          interceptorId: msl.id,
          reason: 'expired',
        });
        continue;
      }

      if (!msl.spoofed && msl.targetThreatId) {
        const target = this.threats.find(
          (t) => t.id === msl.targetThreatId && t.alive
        );
        if (target) {
          const dist = vecDistance(msl.position, target.position);

          if (
            target.flareCharges > 0 &&
            target.flareCooldown <= 0 &&
            dist < 165
          ) {
            target.flareCharges -= 1;
            target.flareCooldown = 2.5;
            events.push({
              type: 'flare_deployed',
              threatId: target.id,
              position: { ...target.position },
            });
            if (this.rng() < cfg.spoofChance) {
              msl.spoofed = true;
              msl.targetThreatId = null;
              msl.velocity = vecScale(
                vecNormalize({
                  x: msl.velocity.x + (this.rng() - 0.5) * 140,
                  y: msl.velocity.y - 45,
                  z: msl.velocity.z + (this.rng() - 0.5) * 140,
                }),
                msl.speed
              );
              events.push({
                type: 'interceptor_spoofed',
                interceptorId: msl.id,
                position: { ...msl.position },
              });
            }
          }

          if (!msl.spoofed) {
            msl.velocity = steerVelocityToward(
              msl.velocity,
              msl.position,
              target.position,
              target.velocity,
              msl.speed,
              msl.turnRate,
              dt
            );
          }
        } else {
          msl.targetThreatId = null;
        }
      }

      msl.position = {
        x: msl.position.x + msl.velocity.x * dt,
        y: msl.position.y + msl.velocity.y * dt,
        z: msl.position.z + msl.velocity.z * dt,
      };

      const groundY = getTerrainHeight(msl.position.x, msl.position.z);
      if (
        msl.position.y < groundY ||
        vecLength(msl.position) > THEATER_RADIUS * 1.15
      ) {
        msl.active = false;
        events.push({
          type: 'interceptor_removed',
          interceptorId: msl.id,
          reason: 'terrain',
        });
      }
    }
  }

  private resolveCollisions(events: SimEvent[]) {
    for (const msl of this.interceptors) {
      if (!msl.active) continue;

      for (const threat of this.threats) {
        if (!threat.alive) continue;

        const hitDist = sweptSegmentDistance(
          msl.prevPosition,
          msl.position,
          threat.prevPosition,
          threat.position
        );

        const proximityRadius =
          threat.type === 'bomber'
            ? INTERCEPTOR_HIT_RADIUS + 7
            : INTERCEPTOR_HIT_RADIUS;

        if (hitDist <= proximityRadius) {
          msl.active = false;
          events.push({
            type: 'interceptor_removed',
            interceptorId: msl.id,
            reason: 'hit',
          });
          const src: ThreatKillSource =
            msl.source === 'friendly_jet' ? 'friendly_jet' : 'interceptor';
          this.damageThreat(threat, 1, src, events);
          break;
        }
      }
    }
  }

  private updateCiws(dt: number, events: SimEvent[]) {
    const fireInterval = this.getCiwsFireInterval();

    for (const ciws of this.ciwsList) {
      ciws.fireCooldown = Math.max(0, ciws.fireCooldown - dt);

      const coolRate = ciws.overheated
        ? 0.34
        : 0.25 + this.upgrades.ciwsPowerLevel * 0.05;
      ciws.heat = Math.max(0, ciws.heat - coolRate * dt);
      if (ciws.overheated && ciws.heat <= 0.2) {
        ciws.overheated = false;
      }

      let bestTarget: SimThreat | null = null;
      let bestScore = Infinity;

      for (const threat of this.threats) {
        if (!threat.alive) continue;
        const dist = vecDistance(ciws.position, threat.position);
        if (dist > ciws.range) continue;

        const priorityBias = threat.type === 'cruise_missile' ? 0.65 : 1.0;
        const score = dist * priorityBias;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = threat;
        }
      }

      if (!bestTarget) {
        ciws.activeTargetId = null;
        continue;
      }

      ciws.activeTargetId = bestTarget.id;

      const lead = computeLeadPoint(
        ciws.position,
        460,
        bestTarget.position,
        bestTarget.velocity
      );
      const toLead = vecSub(lead, ciws.position);
      ciws.yaw = Math.atan2(toLead.x, toLead.z);
      ciws.pitch = Math.atan2(toLead.y, Math.hypot(toLead.x, toLead.z));

      if (!ciws.overheated && ciws.fireCooldown <= 0) {
        ciws.fireCooldown = fireInterval;
        const shotEvents = this.executeCiwsShot(ciws, lead, bestTarget);
        events.push(...shotEvents);
      }
    }
  }

  private executeCiwsShot(
    ciws: SimCiws,
    aimPoint: Vec3,
    autoTarget: SimThreat | null
  ): SimEvent[] {
    const events: SimEvent[] = [];
    ciws.fireCooldown = this.getCiwsFireInterval();
    ciws.heat = Math.min(1.0, ciws.heat + 0.045);
    if (ciws.heat >= 1.0) {
      ciws.overheated = true;
    }

    const dir = vecNormalize(vecSub(aimPoint, ciws.position));
    ciws.yaw = Math.atan2(dir.x, dir.z);
    ciws.pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));

    const muzzle: Vec3 = {
      x: ciws.position.x + dir.x * 3.5,
      y: ciws.position.y + 1.2 + dir.y * 3.5,
      z: ciws.position.z + dir.z * 3.5,
    };

    let hitThreat: SimThreat | null = null;
    if (autoTarget && autoTarget.alive) {
      if (this.rng() < this.getCiwsHitChance()) {
        hitThreat = autoTarget;
      }
    } else {
      let closestDist = Infinity;
      for (const threat of this.threats) {
        if (!threat.alive) continue;
        const toThreat = vecSub(threat.position, muzzle);
        const proj = toThreat.x * dir.x + toThreat.y * dir.y + toThreat.z * dir.z;
        if (proj < 0 || proj > ciws.range * 1.25) continue;
        const perp = vecDistance(threat.position, {
          x: muzzle.x + dir.x * proj,
          y: muzzle.y + dir.y * proj,
          z: muzzle.z + dir.z * proj,
        });
        if (perp < 12 && proj < closestDist) {
          closestDist = proj;
          hitThreat = threat;
        }
      }
    }

    const endPoint = hitThreat
      ? { ...hitThreat.position }
      : {
          x: muzzle.x + dir.x * Math.min(ciws.range, vecDistance(muzzle, aimPoint)),
          y: muzzle.y + dir.y * Math.min(ciws.range, vecDistance(muzzle, aimPoint)),
          z: muzzle.z + dir.z * Math.min(ciws.range, vecDistance(muzzle, aimPoint)),
        };

    events.push({
      type: 'ciws_fired',
      ciwsId: ciws.id,
      from: muzzle,
      to: endPoint,
      hit: hitThreat !== null,
      threatId: hitThreat ? hitThreat.id : null,
    });

    if (hitThreat) {
      this.damageThreat(hitThreat, 1, 'ciws', events);
    }

    return events;
  }

  /**
   * Evenly matched, animated ground combat well outside the city perimeter.
   * Never affects city core health.
   */
  private updateGroundCombat(dt: number, events: SimEvent[]) {
    const engageRange = 135;
    const moveSpeed = 16;

    for (const unit of this.groundUnits) {
      if (!unit.alive) {
        unit.deathTimer = Math.max(0, unit.deathTimer - dt);
        unit.isMoving = false;
        if (unit.deathTimer === 0) {
          events.push({ type: 'ground_unit_removed', unitId: unit.id });
        }
        continue;
      }

      unit.fireCooldown = Math.max(0, unit.fireCooldown - dt);
      unit.recoilTimer = Math.max(0, unit.recoilTimer - dt);

      const enemies = this.groundUnits.filter(
        (other) => other.alive && other.faction !== unit.faction
      );

      let nearestEnemy: SimGroundUnit | null = null;
      let nearestDist = Infinity;
      for (const e of enemies) {
        const d = vecDistance(unit.position, e.position);
        if (d < nearestDist) {
          nearestDist = d;
          nearestEnemy = e;
        }
      }

      if (nearestEnemy && nearestDist <= engageRange) {
        const dx = nearestEnemy.position.x - unit.position.x;
        const dz = nearestEnemy.position.z - unit.position.z;
        unit.yaw = Math.atan2(dx, dz);
        unit.isMoving = false;
        unit.targetUnitId = nearestEnemy.id;
        unit.stance = 'crouching';

        if (unit.fireCooldown <= 0) {
          // Evenly matched fire rate & accuracy
          unit.fireCooldown = 0.78 + this.rng() * 0.28;
          unit.recoilTimer = 0.22;
          const hit = this.rng() < 0.38;

          events.push({
            type: 'ground_shot',
            unitId: unit.id,
            from: {
              x: unit.position.x + Math.sin(unit.yaw) * 0.9,
              y: unit.position.y + 1.55,
              z: unit.position.z + Math.cos(unit.yaw) * 0.9,
            },
            to: {
              x: nearestEnemy.position.x + (hit ? 0 : (this.rng() - 0.5) * 3.5),
              y: nearestEnemy.position.y + 1.4,
              z: nearestEnemy.position.z + (hit ? 0 : (this.rng() - 0.5) * 3.5),
            },
            faction: unit.faction,
            hit,
          });

          if (hit) {
            nearestEnemy.hp -= 1;
            if (nearestEnemy.hp <= 0) {
              nearestEnemy.alive = false;
              nearestEnemy.stance = 'dead';
              nearestEnemy.deathTimer = 4.0;
              events.push({
                type: 'ground_unit_killed',
                unitId: nearestEnemy.id,
                position: { ...nearestEnemy.position },
              });
            }
          }
        }
      } else {
        unit.targetUnitId = null;
        unit.stance = 'standing';

        // Advance toward nearest enemy on the outer battlefront (staying >= 820m from city core)
        const moveTarget =
          nearestEnemy && nearestDist < 420 ? nearestEnemy.position : unit.homePosition;

        const distToMove = Math.hypot(
          moveTarget.x - unit.position.x,
          moveTarget.z - unit.position.z
        );

        if (distToMove > 6) {
          const dirX = (moveTarget.x - unit.position.x) / distToMove;
          const dirZ = (moveTarget.z - unit.position.z) / distToMove;
          let nx = unit.position.x + dirX * moveSpeed * dt;
          let nz = unit.position.z + dirZ * moveSpeed * dt;

          // Keep all ground combat away from the expanded city perimeter
          const distFromCenter = Math.hypot(nx, nz);
          if (distFromCenter < BATTLEFRONT_FRIENDLY_RADIUS - 40) {
            const scale = (BATTLEFRONT_FRIENDLY_RADIUS - 40) / Math.max(1, distFromCenter);
            nx *= scale;
            nz *= scale;
          }

          const ny = getTerrainHeight(nx, nz);
          unit.position = { x: nx, y: ny, z: nz };
          unit.yaw = Math.atan2(dirX, dirZ);
          unit.isMoving = true;
          unit.walkPhase += dt * 9.5;
        } else {
          unit.isMoving = false;
        }
      }
    }
  }

  private damageThreat(
    threat: SimThreat,
    damage: number,
    source: ThreatKillSource,
    events: SimEvent[]
  ) {
    if (!threat.alive) return;
    threat.hp = Math.max(0, threat.hp - damage);

    if (threat.hp <= 0) {
      threat.alive = false;
      this.enemiesDestroyed += 1;
      if (source === 'friendly_jet') this.jetKills += 1;
      if (source === 'sniper') this.sniperKills += 1;
      this.score += threat.scoreValue;
      this.credits += threat.creditValue;
      events.push({
        type: 'threat_destroyed',
        threatId: threat.id,
        threatType: threat.type,
        position: { ...threat.position },
        velocity: { ...threat.velocity },
        yawAngle: threat.yawAngle,
        source,
      });
    } else {
      events.push({
        type: 'threat_hit',
        threatId: threat.id,
        position: { ...threat.position },
        remainingHp: threat.hp,
        source,
      });
    }
  }

  private cleanupEntities() {
    this.threats = this.threats.filter((t) => t.alive);
    this.interceptors = this.interceptors.filter((m) => m.active);
    this.groundUnits = this.groundUnits.filter(
      (u) => u.alive || u.deathTimer > 0
    );
  }

  getThreats(): readonly SimThreat[] {
    return this.threats;
  }

  getInterceptors(): readonly SimInterceptor[] {
    return this.interceptors;
  }

  getBatteries(): readonly SimBattery[] {
    return this.batteries;
  }

  getCiwsList(): readonly SimCiws[] {
    return this.ciwsList;
  }

  getOperatorState(): SimOperator {
    return this.operator;
  }

  getVehicleState(): SimVehicle {
    return this.vehicle;
  }

  getNpcOperators(): readonly SimNpcOperator[] {
    return this.npcOperators;
  }

  getGroundUnits(): readonly SimGroundUnit[] {
    return this.groundUnits;
  }

  getFriendlyJets(): readonly SimFriendlyJet[] {
    return this.friendlyJets;
  }

  getSnipers(): readonly SimSniper[] {
    return this.snipers;
  }

  getLockedThreatId(): string | null {
    return this.lockedThreatId;
  }

  getLockState(): LockState {
    return this.lockState;
  }

  getSnapshot(): HudSnapshot {
    const radarRange = this.getRadarRange();

    const readyMissiles = this.batteries.reduce(
      (sum, b) => sum + b.tubes.filter((t) => t === 'ready').length,
      0
    );

    const batterySummaries: BatterySummary[] = this.batteries.map((b) => {
      const readyTubes = b.tubes.filter((t) => t === 'ready').length;
      const activeReloads = b.reloadTimers.filter((t) => t > 0);
      const minTimer =
        activeReloads.length > 0 ? Math.min(...activeReloads) : 0;
      const nextReloadProgress =
        activeReloads.length > 0
          ? 1 - Math.min(1, minTimer / Math.max(0.1, b.reloadDuration))
          : 1;

      const npc = this.npcOperators.find((n) => n.assignedBatteryId === b.id);

      return {
        id: b.id,
        name: b.name,
        padId: b.padId,
        position: { ...b.position },
        turretYawDeg: Math.round(((b.turretYaw * 180) / Math.PI + 360) % 360),
        turretPitchDeg: Math.round((b.turretPitch * 180) / Math.PI),
        readyTubes,
        totalTubes: b.tubes.length,
        tubes: [...b.tubes],
        nextReloadProgress,
        isMannedByPlayer: this.operator.mannedBatteryId === b.id,
        isMannedByNpc: npc?.state === 'seated',
        npcState: npc ? npc.state : null,
        npcEngaging: Boolean(npc && npc.state === 'seated' && npc.lockThreatId),
        relocating: b.relocating,
        relocateTargetPadId: b.relocateTargetPadId,
      };
    });

    const relocationPads: RelocationPadSummary[] = SAM_RELOCATION_PADS.map((p) => {
      const occ = this.batteries.find(
        (b) => b.padId === p.id || b.relocateTargetPadId === p.id
      );
      return {
        id: p.id,
        name: p.name,
        x: p.x,
        z: p.z,
        occupiedByBatteryId: occ ? occ.id : null,
      };
    });

    const radarContacts: RadarContact[] = this.threats
      .filter((t) => t.alive && t.isDetected && t.radarFlickerVisible)
      .map((t) => {
        const dist = Math.hypot(t.position.x, t.position.z);
        const bearingRad = Math.atan2(t.position.x, -t.position.z);
        const bearingDeg = Math.round(((bearingRad * 180) / Math.PI + 360) % 360);
        return {
          id: t.id,
          trackCode: t.trackCode,
          type: t.isIdentified ? t.type : null,
          isIdentified: t.isIdentified,
          isSelected: t.id === this.selectedThreatId,
          isIdentifying:
            t.id === this.selectedThreatId &&
            this.identifyState === 'identifying',
          identifyProgress:
            t.id === this.selectedThreatId ? this.identifyProgress : t.isIdentified ? 1 : 0,
          x: Math.max(-1, Math.min(1, t.position.x / radarRange)),
          y: Math.max(-1, Math.min(1, -t.position.z / radarRange)),
          vxNorm: t.velocity.x / Math.max(1, t.speed),
          vyNorm: -t.velocity.z / Math.max(1, t.speed),
          distance: Math.round(dist),
          altitude: Math.round(t.position.y),
          speed: Math.round(t.speed),
          bearingDeg,
          isLocked: t.id === this.lockedThreatId && this.lockState === 'locked',
          isAcquiring:
            t.id === this.lockedThreatId && this.lockState === 'acquiring',
          stealthFlicker: t.type === 'stealth',
        };
      });

    const friendlyAirContacts: FriendlyRadarContact[] = this.friendlyJets.map(
      (j) => ({
        id: j.id,
        callsign: j.callsign,
        x: Math.max(-1, Math.min(1, j.position.x / radarRange)),
        y: Math.max(-1, Math.min(1, -j.position.z / radarRange)),
        vxNorm: j.velocity.x / Math.max(1, j.speed),
        vyNorm: -j.velocity.z / Math.max(1, j.speed),
        altitude: Math.round(j.position.y),
        speed: Math.round(j.speed),
      })
    );

    const selectedContact =
      radarContacts.find((c) => c.id === this.selectedThreatId) ?? null;

    const lockedObj = this.lockedThreatId
      ? this.threats.find((t) => t.id === this.lockedThreatId && t.alive) ?? null
      : null;

    let lockedThreat: HudSnapshot['lockedThreat'] = null;
    if (lockedObj) {
      const dist = Math.hypot(lockedObj.position.x, lockedObj.position.z);
      const toCenterNorm = vecNormalize({
        x: -lockedObj.position.x,
        y: -lockedObj.position.y,
        z: -lockedObj.position.z,
      });
      const closingSpeed = Math.round(vecDot(lockedObj.velocity, toCenterNorm));
      const bearingRad = Math.atan2(lockedObj.position.x, -lockedObj.position.z);
      const bearingDeg = Math.round(((bearingRad * 180) / Math.PI + 360) % 360);

      lockedThreat = {
        id: lockedObj.id,
        trackCode: lockedObj.trackCode,
        type: lockedObj.isIdentified ? lockedObj.type : null,
        isIdentified: lockedObj.isIdentified,
        hp: lockedObj.hp,
        maxHp: lockedObj.maxHp,
        distance: Math.round(dist),
        altitude: Math.round(lockedObj.position.y),
        speed: Math.round(lockedObj.speed),
        bearingDeg,
        closingSpeed,
        inEnvelope: dist <= SAM_MAX_ENVELOPE,
        etaSeconds: Number((dist / Math.max(1, lockedObj.speed)).toFixed(1)),
        position: { ...lockedObj.position },
        leadPoint: computeLeadPoint(
          this.batteries[0]?.position ?? CITY_CORE,
          INTERCEPTOR_SPEED,
          lockedObj.position,
          lockedObj.velocity
        ),
      };
    }

    const mannedBat = this.operator.mannedBatteryId
      ? this.batteries.find((b) => b.id === this.operator.mannedBatteryId) ?? null
      : null;
    const nearestBat = this.operator.nearestBatteryId
      ? this.batteries.find((b) => b.id === this.operator.nearestBatteryId) ?? null
      : null;

    const friendlyCount = this.groundUnits.filter(
      (u) => u.alive && u.faction === 'friendly'
    ).length;
    const hostileCount = this.groundUnits.filter(
      (u) => u.alive && u.faction === 'hostile'
    ).length;
    const groundStatus: GroundBattleSummary['status'] =
      hostileCount === 0
        ? 'SECURE'
        : Math.abs(friendlyCount - hostileCount) <= 4
          ? 'CONTESTED'
          : 'ENGAGED';

    const accuracy =
      this.missilesFired > 0
        ? Math.min(100, Math.round((this.enemiesDestroyed / this.missilesFired) * 100))
        : 0;

    const ciwsMaxHeat = Math.max(...this.ciwsList.map((c) => c.heat), 0);
    const ciwsOverheated = this.ciwsList.some((c) => c.overheated);
    const ciwsEngaging = this.ciwsList.some((c) => c.activeTargetId !== null);

    let threatLevel: HudSnapshot['threatLevel'] = 'LOW';
    if (this.health < 35 || this.threats.length >= 6) {
      threatLevel = 'CRITICAL';
    } else if (this.wave >= 4 || this.threats.length >= 4) {
      threatLevel = 'HIGH';
    } else if (this.wave >= 2 || this.threats.length >= 2) {
      threatLevel = 'MEDIUM';
    }

    return {
      phase: this.phase,
      difficulty: this.difficulty,
      score: this.score,
      credits: this.credits,
      wave: this.wave,
      maxWaves: this.maxWaves,
      health: this.health,
      maxHealth: this.maxHealth,
      readyMissiles,
      reserveMissiles: this.reserveMissiles,
      enemiesDestroyed: this.enemiesDestroyed,
      missilesFired: this.missilesFired,
      accuracy,
      activeThreatsCount: this.threats.length,
      waveTotalThreats: this.waveTotalThreats,
      radarRange,
      selectedThreatId: this.selectedThreatId,
      identifyState: this.identifyState,
      identifyProgress: this.identifyProgress,
      lockState: this.lockState,
      lockProgress: this.lockProgress,
      lockBatteryId: this.lockBatteryId,
      pendingLaunchOnLock: this.pendingLaunchOnLock,
      lockedThreat,
      selectedContact,
      radarContacts,
      friendlyAirContacts,
      batteries: batterySummaries,
      relocationPads,
      operator: {
        position: { ...this.operator.position },
        mannedBatteryId: this.operator.mannedBatteryId,
        mannedBatteryName: mannedBat ? mannedBat.name : null,
        nearestBatteryId: this.operator.nearestBatteryId,
        nearestBatteryName: nearestBat ? nearestBat.name : null,
        isSprinting: this.operator.isSprinting,
        inVehicle: this.operator.inVehicle,
        nearVehicle: this.operator.nearVehicle,
      },
      vehicle: {
        position: { ...this.vehicle.position },
        yaw: this.vehicle.yaw,
        speedKmh: Math.round(Math.abs(this.vehicle.speed) * 2.2),
        driverSeated: this.vehicle.driverSeated,
      },
      groundBattle: {
        friendlyCount,
        hostileCount,
        status: groundStatus,
      },
      friendlyJetsCount: this.friendlyJets.length,
      snipersCount: this.snipers.length,
      sniperKills: this.sniperKills,
      jetKills: this.jetKills,
      ciwsHeat: ciwsMaxHeat,
      ciwsOverheated,
      ciwsEngaging,
      upgrades: { ...this.upgrades },
      threatLevel,
    };
  }
}
