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
  CIWS_SITES,
  SAM_BATTERY_SITES,
  THEATER_RADIUS,
  getBatteryPadPosition,
  getTerrainHeight,
} from './terrain';
import {
  BatterySummary,
  GroundBattleSummary,
  HudSnapshot,
  IdentifyState,
  LockState,
  MissionPhase,
  RadarContact,
  SimBattery,
  SimCiws,
  SimEvent,
  SimGroundUnit,
  SimInterceptor,
  SimNpcOperator,
  SimOperator,
  SimThreat,
  SimVehicle,
  ThreatType,
  UpgradeId,
  UpgradeLevels,
  Vec3,
} from './types';

export interface SimOptions {
  rng?: () => number;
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
    speedRange: [96, 118],
    altitudeRange: [100, 175],
    detectionRange: 1750,
    radarSignature: 1.0,
    flareCharges: 1,
    damage: 16,
    scoreValue: 300,
    creditValue: 75,
  },
  bomber: {
    hp: 4,
    speedRange: [58, 70],
    altitudeRange: [155, 205],
    detectionRange: 1950,
    radarSignature: 1.0,
    flareCharges: 0,
    damage: 32,
    scoreValue: 650,
    creditValue: 160,
  },
  stealth: {
    hp: 2,
    speedRange: [90, 110],
    altitudeRange: [110, 165],
    detectionRange: 780,
    radarSignature: 0.36,
    flareCharges: 0,
    damage: 20,
    scoreValue: 480,
    creditValue: 120,
  },
  drone: {
    hp: 1,
    speedRange: [60, 76],
    altitudeRange: [52, 90],
    detectionRange: 1450,
    radarSignature: 0.74,
    flareCharges: 0,
    damage: 12,
    scoreValue: 180,
    creditValue: 45,
  },
  cruise_missile: {
    hp: 1,
    speedRange: [128, 150],
    altitudeRange: [24, 38],
    detectionRange: 1220,
    radarSignature: 0.56,
    flareCharges: 0,
    damage: 18,
    scoreValue: 260,
    creditValue: 65,
  },
};

const TUBES_PER_BATTERY = 4;
const CITY_IMPACT_RADIUS = 92;
const INTERCEPTOR_HIT_RADIUS = 17;
const INTERCEPTOR_SPEED = 450;
const INTERCEPTOR_TURN_RATE = 4.8;
const SAM_MAX_ENVELOPE = 2350;
const CITY_CORE: Vec3 = { x: 0, y: 18, z: 0 };

const OPERATOR_WALK_SPEED = 24;
const OPERATOR_SPRINT_SPEED = 40;
const OPERATOR_INTERACT_RADIUS = 38;
const VEHICLE_ENTER_RADIUS = 15;
const VEHICLE_MAX_SPEED = 72;
const VEHICLE_ACCEL = 42;

export class DefenseCommandSim {
  private rng: () => number;
  private nextId = 1;
  private nextTrackNum = 1;

  private phase: MissionPhase = 'idle';
  private score = 0;
  private credits = 260;
  private wave = 1;
  private health = 100;
  private readonly maxHealth = 100;
  private reserveMissiles = 24;
  private enemiesDestroyed = 0;
  private missilesFired = 0;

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

  private operator: SimOperator = {
    position: { x: 0, y: 0, z: 54 },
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
    position: { x: 11, y: 0, z: 58 },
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
  private hostileGroundToSpawn = 0;
  private groundSpawnTimer = 0;
  private simTime = 0;

  constructor(options: SimOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.initInstallations();
  }

  private initInstallations() {
    const reloadDuration = this.getReloadDuration();
    this.batteries = SAM_BATTERY_SITES.map((site) => {
      const pos = getBatteryPadPosition(site);
      const outYaw = Math.atan2(pos.x, pos.z);
      return {
        id: site.id,
        name: site.name,
        position: { x: pos.x, y: pos.y + 4.5, z: pos.z },
        radarPosition: { x: pos.x + 12, y: pos.y + 5.2, z: pos.z + 6 },
        consolePosition: { x: pos.x + 10, y: pos.y, z: pos.z + 11 },
        tubes: Array.from({ length: TUBES_PER_BATTERY }, () => 'ready'),
        reloadTimers: Array.from({ length: TUBES_PER_BATTERY }, () => 0),
        reloadDuration,
        turretYaw: outYaw,
        turretPitch: 0.48,
        radarYaw: outYaw,
        radarPitch: 0.25,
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
    }));
  }

  private spawnFriendlyGarrisons(count: number, events?: SimEvent[]) {
    const sectors = [
      0,
      Math.PI * 0.35,
      Math.PI * 0.7,
      Math.PI,
      Math.PI * 1.35,
      Math.PI * 1.7,
    ];
    for (let i = 0; i < count; i++) {
      const sectorAngle =
        sectors[i % sectors.length] + (this.rng() - 0.5) * 0.35;
      const dist = 255 + this.rng() * 48;
      const x = Math.cos(sectorAngle) * dist;
      const z = Math.sin(sectorAngle) * dist;
      const y = getTerrainHeight(x, z);
      const unit: SimGroundUnit = {
        id: `grd-f-${this.nextId++}`,
        faction: 'friendly',
        position: { x, y, z },
        homePosition: { x, y, z },
        velocity: { x: 0, y: 0, z: 0 },
        yaw: sectorAngle,
        hp: 4,
        maxHp: 4,
        fireCooldown: this.rng() * 0.6,
        targetUnitId: null,
        walkPhase: this.rng() * Math.PI * 2,
        isMoving: false,
        alive: true,
      };
      this.groundUnits.push(unit);
      if (events) {
        events.push({ type: 'ground_unit_spawned', unit: { ...unit } });
      }
    }
  }

  startMission(): SimEvent[] {
    this.reset();
    this.phase = 'playing';
    const events: SimEvent[] = [];
    this.spawnFriendlyGarrisons(14, events);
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
    this.nextId = 1;
    this.nextTrackNum = 1;
    this.phase = 'idle';
    this.score = 0;
    this.credits = 260;
    this.wave = 1;
    this.health = this.maxHealth;
    this.reserveMissiles = 24;
    this.enemiesDestroyed = 0;
    this.missilesFired = 0;
    this.upgrades = {
      reloadSpeedLevel: 0,
      radarRangeLevel: 0,
      ciwsPowerLevel: 0,
    };
    this.threats = [];
    this.interceptors = [];
    this.groundUnits = [];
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
    this.hostileGroundToSpawn = 0;
    this.spawnTimer = 0;
    this.groundSpawnTimer = 0;
    this.simTime = 0;
    this.initInstallations();

    this.operator = {
      position: { x: 0, y: getTerrainHeight(0, 54), z: 54 },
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
      position: { x: 11, y: getTerrainHeight(11, 58), z: 58 },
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

    const currentFriendly = this.groundUnits.filter(
      (u) => u.alive && u.faction === 'friendly'
    ).length;
    if (currentFriendly < 14) {
      this.spawnFriendlyGarrisons(Math.min(5, 14 - currentFriendly), events);
    }

    this.configureWave(this.wave);
    return events;
  }

  private configureWave(waveNum: number) {
    // Methodical air wave pacing
    this.waveTotalThreats = 2 + waveNum;
    this.threatsSpawned = 0;
    this.spawnInterval = Math.max(4.5, 6.8 - waveNum * 0.3);
    this.spawnTimer = this.spawnInterval * 0.72;

    // Larger hostile infantry assaults pushing toward the expanded city
    this.hostileGroundToSpawn = 6 + waveNum * 3;
    this.groundSpawnTimer = 2.0;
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
      // Exit vehicle beside driver side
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
   * The displaced NPC stands up and walks to another SAM site.
   */
  toggleManNearestBattery(): SimEvent | null {
    if (this.phase !== 'playing') return null;

    if (this.operator.mannedBatteryId) {
      const leftBatId = this.operator.mannedBatteryId;
      this.operator.mannedBatteryId = null;
      this.selectRadarContact(null);
      this.lockThreat(null);

      // Invite any nearby walking NPC back if site is vacant
      const vacantNpc = this.npcOperators.find(
        (n) => n.state === 'walking' && !n.targetBatteryId
      );
      if (vacantNpc) {
        vacantNpc.targetBatteryId = leftBatId;
      }
      return { type: 'operator_manned_battery', batteryId: null };
    }

    if (this.operator.nearestBatteryId) {
      // Auto-exit vehicle when entering SAM console
      if (this.operator.inVehicle) {
        this.operator.inVehicle = false;
        this.vehicle.driverSeated = false;
        this.vehicle.speed = 0;
      }

      const bat = this.batteries.find(
        (b) => b.id === this.operator.nearestBatteryId
      );
      if (bat) {
        this.operator.mannedBatteryId = bat.id;
        this.operator.position = { ...bat.consolePosition };
        this.operator.isMoving = false;
        this.lockBatteryId = bat.id;

        // Displace NPC operator seated at this battery and send him walking to another site
        const seatedNpc = this.npcOperators.find(
          (n) => n.assignedBatteryId === bat.id && n.state === 'seated'
        );
        if (seatedNpc) {
          seatedNpc.assignedBatteryId = null;
          seatedNpc.state = 'walking';
          const otherBattery = this.findVacantBatteryForNpc(bat.id);
          seatedNpc.targetBatteryId = otherBattery.id;
        }

        return { type: 'operator_manned_battery', batteryId: bat.id };
      }
    }
    return null;
  }

  private findVacantBatteryForNpc(excludeBatteryId: string): SimBattery {
    for (const b of this.batteries) {
      if (b.id === excludeBatteryId) continue;
      const occupied = this.npcOperators.some(
        (n) => n.assignedBatteryId === b.id || n.targetBatteryId === b.id
      );
      if (!occupied) return b;
    }
    const idx = this.batteries.findIndex((b) => b.id === excludeBatteryId);
    return this.batteries[(idx + 1) % this.batteries.length];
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
    return [3.6, 2.8, 2.1, 1.5][this.upgrades.reloadSpeedLevel] ?? 1.5;
  }

  getRadarRange(): number {
    return [1650, 1920, 2180, 2480][this.upgrades.radarRangeLevel] ?? 2480;
  }

  private getCiwsRange(): number {
    return [190, 225, 260, 300][this.upgrades.ciwsPowerLevel] ?? 300;
  }

  private getCiwsFireInterval(): number {
    return [0.14, 0.11, 0.09, 0.075][this.upgrades.ciwsPowerLevel] ?? 0.075;
  }

  private getCiwsHitChance(): number {
    return [0.24, 0.3, 0.37, 0.46][this.upgrades.ciwsPowerLevel] ?? 0.46;
  }

  /**
   * Step 1 on PPI Radar Computer: Select an echo blip for inspection/IFF.
   */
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

  /**
   * Step 2 on PPI Radar Computer: Run IFF / Doppler signature identification.
   */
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

  /**
   * Step 3 on PPI Radar Computer: Engage Fire-Control Radar Lock.
   * If the selected contact is not identified yet, runs IFF first then locks automatically.
   */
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

  /**
   * Step 4 on PPI Radar Computer: Fire an Interceptor from the manned SAM complex.
   * Only launches against a locked target (or queues auto-fire during acquisition).
   */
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

    if (!chosenBattery) return null;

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

    this.missilesFired += 1;

    const leadTarget = computeLeadPoint(
      chosenBattery.position,
      INTERCEPTOR_SPEED,
      locked.position,
      locked.velocity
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
      y: Math.max(toTarget.y + 24, horizDist * 0.36),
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
      position: spawnPos,
      prevPosition: { ...spawnPos },
      velocity: vecScale(launchDir, INTERCEPTOR_SPEED),
      speed: INTERCEPTOR_SPEED,
      turnRate: INTERCEPTOR_TURN_RATE,
      targetThreatId: locked.id,
      targetPoint: null,
      life: 16.0,
      maxLife: 16.0,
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
    if (this.phase !== 'playing' || dt === 0) {
      return [];
    }

    this.simTime += dt;
    const events: SimEvent[] = [];

    this.updateVehicleAndOperator(dt);
    this.updateNpcOperators(dt);
    this.updateBatteries(dt);
    this.updateIdentifyAndLock(dt, events);
    this.spawnWaveThreats(dt, events);
    this.spawnHostileGroundSquads(dt, events);
    this.updateThreats(dt, events);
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
      const bonusCredits = 120 + this.wave * 50;
      this.credits += bonusCredits;
      this.phase = 'resupply';
      this.operator.mannedBatteryId = null;
      this.selectRadarContact(null);
      this.lockThreat(null);
      events.push({
        type: 'wave_cleared',
        wave: this.wave,
        bonusCredits,
      });
    }

    return events;
  }

  private updateVehicleAndOperator(dt: number) {
    if (this.operator.mannedBatteryId) {
      this.operator.isMoving = false;
      this.operator.isSprinting = false;
      this.vehicle.speed *= Math.max(0, 1 - dt * 3);
      return;
    }

    if (this.operator.inVehicle) {
      // Tactical Vehicle Driving Physics
      const throttle = this.operatorInput.forward;
      const steerInput = -this.operatorInput.right;
      const boost = this.operatorInput.sprint ? 1.25 : 1.0;

      if (Math.abs(throttle) > 0.05) {
        this.vehicle.speed += throttle * VEHICLE_ACCEL * boost * dt;
      } else {
        // Rolling friction
        this.vehicle.speed *= Math.max(0, 1 - dt * 2.4);
      }

      const maxSpd = VEHICLE_MAX_SPEED * boost;
      this.vehicle.speed = Math.max(-22, Math.min(maxSpd, this.vehicle.speed));

      if (Math.abs(this.vehicle.speed) > 0.8) {
        const speedFactor = Math.min(1, Math.abs(this.vehicle.speed) / 14);
        const dirSign = this.vehicle.speed >= 0 ? 1 : -1;
        this.vehicle.yaw += steerInput * 2.1 * speedFactor * dirSign * dt;
      }
      this.vehicle.steering = steerInput * 0.45;
      this.vehicle.wheelSpin += this.vehicle.speed * dt * 0.9;

      // Forward direction in Three.js +Z convention: (sin(yaw), cos(yaw))
      let nx = this.vehicle.position.x + Math.sin(this.vehicle.yaw) * this.vehicle.speed * dt;
      let nz = this.vehicle.position.z + Math.cos(this.vehicle.yaw) * this.vehicle.speed * dt;
      const r = Math.hypot(nx, nz);
      if (r > 950) {
        nx = (nx / r) * 950;
        nz = (nz / r) * 950;
      }
      const ny = Math.max(0, getTerrainHeight(nx, nz));
      this.vehicle.position = { x: nx, y: ny, z: nz };

      this.operator.position = { ...this.vehicle.position };
      this.operator.yaw = this.vehicle.yaw;
      this.operator.isMoving = false;
      this.operator.isSprinting = false;
      this.operator.nearVehicle = true;
    } else {
      // On-Foot Walking / Sprinting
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
        if (r > 950) {
          nx = (nx / r) * 950;
          nz = (nz / r) * 950;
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

    // Detect nearest SAM complex
    let nearestId: string | null = null;
    let nearestDist = OPERATOR_INTERACT_RADIUS;
    for (const bat of this.batteries) {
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

  private updateNpcOperators(dt: number) {
    for (const npc of this.npcOperators) {
      if (npc.state === 'seated') {
        if (npc.assignedBatteryId) {
          const bat = this.batteries.find((b) => b.id === npc.assignedBatteryId);
          if (bat) {
            npc.position = { ...bat.consolePosition };
            npc.yaw = bat.turretYaw;
          }
        }
        continue;
      }

      // Walking to target battery
      if (!npc.targetBatteryId) {
        const vacant = this.findVacantBatteryForNpc(
          this.operator.mannedBatteryId ?? ''
        );
        npc.targetBatteryId = vacant.id;
      }

      const targetBat = this.batteries.find(
        (b) => b.id === npc.targetBatteryId
      );
      if (!targetBat) continue;

      const dest = targetBat.consolePosition;
      const dist = Math.hypot(dest.x - npc.position.x, dest.z - npc.position.z);

      if (dist <= 3.5) {
        // Arrived! If player is already sitting here, rotate to the next vacant site
        if (this.operator.mannedBatteryId === targetBat.id) {
          const nextBat = this.findVacantBatteryForNpc(targetBat.id);
          npc.targetBatteryId = nextBat.id;
        } else {
          npc.position = { ...dest };
          npc.assignedBatteryId = targetBat.id;
          npc.targetBatteryId = null;
          npc.state = 'seated';
        }
      } else {
        const dirX = (dest.x - npc.position.x) / dist;
        const dirZ = (dest.z - npc.position.z) / dist;
        const walkSpeed = 16;
        const nx = npc.position.x + dirX * walkSpeed * dt;
        const nz = npc.position.z + dirZ * walkSpeed * dt;
        npc.position = {
          x: nx,
          y: Math.max(0, getTerrainHeight(nx, nz)),
          z: nz,
        };
        npc.yaw = Math.atan2(dirX, dirZ);
        npc.walkPhase += dt * 8.5;
      }
    }
  }

  private updateBatteries(dt: number) {
    for (const battery of this.batteries) {
      const playerManned = this.operator.mannedBatteryId === battery.id;
      const npcManned = this.npcOperators.some(
        (n) => n.assignedBatteryId === battery.id && n.state === 'seated'
      );
      const manBonus = playerManned ? 1.5 : npcManned ? 1.2 : 1.0;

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

  private updateIdentifyAndLock(dt: number, events: SimEvent[]) {
    // Validate selected contact
    if (this.selectedThreatId) {
      const selThreat = this.threats.find(
        (t) => t.id === this.selectedThreatId && t.alive
      );
      if (!selThreat) {
        this.selectRadarContact(null);
      } else if (this.identifyState === 'identifying') {
        const idRate = selThreat.type === 'stealth' ? 0.9 : 1.6;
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

    // Validate locked contact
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

    if (battery) {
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
      const stealthMult = threat.type === 'stealth' ? 0.6 : 1.0;
      const acqSpeed = 1.5 * manMult * stealthMult;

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

  private spawnHostileGroundSquads(dt: number, events: SimEvent[]) {
    if (this.hostileGroundToSpawn <= 0) return;

    this.groundSpawnTimer -= dt;
    if (this.groundSpawnTimer > 0) return;
    this.groundSpawnTimer = 3.8;

    const squadSize = Math.min(4, this.hostileGroundToSpawn);
    const baseAngle = this.rng() * Math.PI * 2;
    const baseDist = 470 + this.rng() * 170;

    for (let i = 0; i < squadSize; i++) {
      const a = baseAngle + (this.rng() - 0.5) * 0.16;
      const d = baseDist + (this.rng() - 0.5) * 32;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const y = getTerrainHeight(x, z);

      const unit: SimGroundUnit = {
        id: `grd-h-${this.nextId++}`,
        faction: 'hostile',
        position: { x, y, z },
        homePosition: { x, y, z },
        velocity: { x: 0, y: 0, z: 0 },
        yaw: Math.atan2(-x, -z),
        hp: 3,
        maxHp: 3,
        fireCooldown: this.rng() * 0.8,
        targetUnitId: null,
        walkPhase: this.rng() * Math.PI * 2,
        isMoving: true,
        alive: true,
      };
      this.groundUnits.push(unit);
      this.hostileGroundToSpawn -= 1;
      events.push({ type: 'ground_unit_spawned', unit: { ...unit } });
    }
  }

  private pickThreatTypeForWave(wave: number): ThreatType {
    const r = this.rng();
    if (wave === 1) {
      return r < 0.6 ? 'fighter' : 'drone';
    }
    if (wave === 2) {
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
    const angle = this.rng() * Math.PI * 2;
    const spawnDist =
      type === 'cruise_missile'
        ? 1450 + this.rng() * 340
        : 1620 + this.rng() * 480;

    const x = overridePos ? overridePos.x : Math.cos(angle) * spawnDist;
    const z = overridePos ? overridePos.z : Math.sin(angle) * spawnDist;
    const baseAlt =
      spec.altitudeRange[0] +
      this.rng() * (spec.altitudeRange[1] - spec.altitudeRange[0]);
    const terrainY = getTerrainHeight(x, z);
    const y = overridePos
      ? overridePos.y
      : Math.max(terrainY + 26, baseAlt);

    const speed =
      (spec.speedRange[0] +
        this.rng() * (spec.speedRange[1] - spec.speedRange[0])) *
      (1 + Math.min(0.35, (this.wave - 1) * 0.04));

    const startPos: Vec3 = { x, y, z };
    const waypoints = this.buildApproachWaypoints(startPos, type, baseAlt);
    const initialDir = vecNormalize(vecSub(waypoints[0], startPos));
    const trackCode = `TRK-${String(this.nextTrackNum++).padStart(2, '0')}`;

    return {
      id: `thr-${this.nextId++}`,
      trackCode,
      type,
      position: startPos,
      prevPosition: { ...startPos },
      velocity: vecScale(initialDir, speed),
      speed,
      hp: spec.hp,
      maxHp: spec.hp,
      detectionRange: spec.detectionRange,
      radarSignature: spec.radarSignature,
      isDetected: false,
      isIdentified: false,
      radarFlickerVisible: true,
      flareCharges: spec.flareCharges,
      flareCooldown: 0,
      cruiseLaunchCooldown: type === 'bomber' ? 1 : 0,
      damage: spec.damage,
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
        ? 120
        : type === 'fighter'
          ? 260
          : type === 'drone'
            ? 200
            : 140;

    for (let i = 1; i < segments; i++) {
      const progress = i / segments;
      const lat = Math.sin(progress * Math.PI) * curveAmp * curveSide;
      const wx = start.x + (CITY_CORE.x - start.x) * progress + perp.x * lat;
      const wz = start.z + (CITY_CORE.z - start.z) * progress + perp.z * lat;
      const terrain = getTerrainHeight(wx, wz);
      const wy =
        type === 'cruise_missile'
          ? Math.max(20, terrain + 18)
          : Math.max(terrain + 24, cruiseAlt * (1 - progress * 0.35));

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

      if (distToWp < 55 && threat.waypointIndex < threat.waypoints.length - 1) {
        threat.waypointIndex += 1;
      }

      const activeWp = threat.waypoints[threat.waypointIndex] ?? CITY_CORE;
      const lookAheadPos = { ...activeWp };
      if (threat.type === 'cruise_missile') {
        const groundY = getTerrainHeight(
          threat.position.x + threat.velocity.x * 0.4,
          threat.position.z + threat.velocity.z * 0.4
        );
        lookAheadPos.y = Math.max(16, groundY + 18);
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
        getTerrainHeight(threat.position.x, threat.position.z) + 12;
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
        distToCity < 950 &&
        distToCity > 450
      ) {
        threat.cruiseLaunchCooldown = 0;
        const launched = this.createThreat('cruise_missile', {
          x: threat.position.x,
          y: Math.max(32, threat.position.y - 12),
          z: threat.position.z,
        });
        this.threats.push(launched);
        events.push({ type: 'threat_spawned', threat: { ...launched } });
      }

      const effectiveRange = radarRange * (0.48 + 0.52 * threat.radarSignature);
      threat.isDetected = distToCity <= effectiveRange;
      threat.radarFlickerVisible =
        threat.type !== 'stealth' ||
        distToCity < 520 ||
        Math.sin(this.simTime * 5 + threat.age) > -0.15;

      // Air strikes damage the expanded city reliably whenever entering city core airspace
      if (distToCity < CITY_IMPACT_RADIUS && threat.position.y < 220) {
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

  private updateInterceptors(dt: number, events: SimEvent[]) {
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
            dist < 145
          ) {
            target.flareCharges -= 1;
            target.flareCooldown = 2.5;
            events.push({
              type: 'flare_deployed',
              threatId: target.id,
              position: { ...target.position },
            });
            if (this.rng() < 0.38) {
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
            ? INTERCEPTOR_HIT_RADIUS + 6
            : INTERCEPTOR_HIT_RADIUS;

        if (hitDist <= proximityRadius) {
          msl.active = false;
          events.push({
            type: 'interceptor_removed',
            interceptorId: msl.id,
            reason: 'hit',
          });
          this.damageThreat(threat, 1, 'interceptor', events);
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

  private updateGroundCombat(dt: number, events: SimEvent[]) {
    const engageRange = 110;
    const friendlySpeed = 14;
    const hostileSpeed = 13.5;

    for (const unit of this.groundUnits) {
      if (!unit.alive) continue;
      unit.fireCooldown = Math.max(0, unit.fireCooldown - dt);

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

        if (unit.fireCooldown <= 0) {
          unit.fireCooldown = unit.faction === 'friendly' ? 0.72 : 0.9;
          const hitChance = unit.faction === 'friendly' ? 0.45 : 0.34;
          const hit = this.rng() < hitChance;

          events.push({
            type: 'ground_shot',
            from: {
              x: unit.position.x,
              y: unit.position.y + 1.4,
              z: unit.position.z,
            },
            to: {
              x: nearestEnemy.position.x + (hit ? 0 : (this.rng() - 0.5) * 4),
              y: nearestEnemy.position.y + 1.3,
              z: nearestEnemy.position.z + (hit ? 0 : (this.rng() - 0.5) * 4),
            },
            faction: unit.faction,
            hit,
          });

          if (hit) {
            nearestEnemy.hp -= 1;
            if (nearestEnemy.hp <= 0) {
              nearestEnemy.alive = false;
              events.push({
                type: 'ground_unit_killed',
                unitId: nearestEnemy.id,
                position: { ...nearestEnemy.position },
              });
            }
          }
        }
      } else {
        const moveTarget =
          unit.faction === 'hostile'
            ? CITY_CORE
            : nearestEnemy && nearestDist < 320
              ? nearestEnemy.position
              : unit.homePosition;

        const distToMove = Math.hypot(
          moveTarget.x - unit.position.x,
          moveTarget.z - unit.position.z
        );

        if (distToMove > 4) {
          const dirX = (moveTarget.x - unit.position.x) / distToMove;
          const dirZ = (moveTarget.z - unit.position.z) / distToMove;
          const spd =
            unit.faction === 'friendly' ? friendlySpeed : hostileSpeed;
          const nx = unit.position.x + dirX * spd * dt;
          const nz = unit.position.z + dirZ * spd * dt;
          const ny = getTerrainHeight(nx, nz);

          unit.position = { x: nx, y: ny, z: nz };
          unit.yaw = Math.atan2(dirX, dirZ);
          unit.isMoving = true;
          unit.walkPhase += dt * 9.0;
        } else {
          unit.isMoving = false;
        }

        // Hostile infantry breaching city outskirts damage city hospitals/schools/core
        if (unit.faction === 'hostile') {
          const distCore = Math.hypot(unit.position.x, unit.position.z);
          if (distCore < 115) {
            unit.alive = false;
            this.health = Math.max(0, this.health - 7);
            events.push({
              type: 'ground_unit_killed',
              unitId: unit.id,
              position: { ...unit.position },
            });
          }
        }
      }
    }
  }

  private damageThreat(
    threat: SimThreat,
    damage: number,
    source: 'interceptor' | 'ciws',
    events: SimEvent[]
  ) {
    if (!threat.alive) return;
    threat.hp = Math.max(0, threat.hp - damage);

    if (threat.hp <= 0) {
      threat.alive = false;
      this.enemiesDestroyed += 1;
      this.score += threat.scoreValue;
      this.credits += threat.creditValue;
      events.push({
        type: 'threat_destroyed',
        threatId: threat.id,
        threatType: threat.type,
        position: { ...threat.position },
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
    this.groundUnits = this.groundUnits.filter((u) => u.alive);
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

      const npcSeated = this.npcOperators.some(
        (n) => n.assignedBatteryId === b.id && n.state === 'seated'
      );

      return {
        id: b.id,
        name: b.name,
        position: { ...b.position },
        turretYawDeg: Math.round(((b.turretYaw * 180) / Math.PI + 360) % 360),
        turretPitchDeg: Math.round((b.turretPitch * 180) / Math.PI),
        readyTubes,
        totalTubes: b.tubes.length,
        tubes: [...b.tubes],
        nextReloadProgress,
        isMannedByPlayer: this.operator.mannedBatteryId === b.id,
        isMannedByNpc: npcSeated,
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
        : hostileCount > friendlyCount * 0.75
          ? 'CONTESTED'
          : 'ENGAGED';

    const accuracy =
      this.missilesFired > 0
        ? Math.round((this.enemiesDestroyed / this.missilesFired) * 100)
        : 0;

    const ciwsMaxHeat = Math.max(...this.ciwsList.map((c) => c.heat), 0);
    const ciwsOverheated = this.ciwsList.some((c) => c.overheated);
    const ciwsEngaging = this.ciwsList.some((c) => c.activeTargetId !== null);

    let threatLevel: HudSnapshot['threatLevel'] = 'LOW';
    if (this.health < 35 || this.threats.length >= 6) {
      threatLevel = 'CRITICAL';
    } else if (this.wave >= 5 || this.threats.length >= 4) {
      threatLevel = 'HIGH';
    } else if (this.wave >= 3 || this.threats.length >= 2) {
      threatLevel = 'MEDIUM';
    }

    return {
      phase: this.phase,
      score: this.score,
      credits: this.credits,
      wave: this.wave,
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
      batteries: batterySummaries,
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
      ciwsHeat: ciwsMaxHeat,
      ciwsOverheated,
      ciwsEngaging,
      upgrades: { ...this.upgrades },
      threatLevel,
    };
  }
}
