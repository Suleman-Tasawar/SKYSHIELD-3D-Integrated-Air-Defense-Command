import * as THREE from 'three';
import { AudioSystem } from './AudioSystem';
import { CameraSystem } from './CameraSystem';
import { EffectsSystem } from './EffectsSystem';
import { InputHandler } from './InputHandler';
import { AircraftMeshFactory } from './render/AircraftMeshFactory';
import { EnvironmentBuilder } from './render/EnvironmentBuilder';
import { GroundForcesFactory, SoldierRig } from './render/GroundForcesFactory';
import { MissileMeshFactory, SamBatteryVisual } from './render/MissileMeshFactory';
import { VehicleMeshFactory, VehicleRig } from './render/VehicleMeshFactory';
import { DefenseCommandSim } from './sim/DefenseCommandSim';
import {
  CameraViewId,
  DifficultyLevel,
  HudSnapshot,
  SimEvent,
  TimeOfDayPreset,
  UpgradeId,
  WeatherPreset,
} from './sim/types';

export interface UiOverlayState {
  snapshot: HudSnapshot;
  currentView: CameraViewId;
  timeOfDay: TimeOfDayPreset;
  weather: WeatherPreset;
  autoCycleTime: boolean;
  muted: boolean;
  bannerText: string | null;
}

export interface GameCallbacks {
  onUiUpdate: (state: UiOverlayState) => void;
}

interface InterceptorVisual {
  mesh: THREE.Group;
  trail: THREE.Points;
  trailPositions: Float32Array;
}

interface SniperVisual {
  rig: SoldierRig;
  laserLine: THREE.Line;
}

const TRAIL_POINTS = 52;
const TIME_CYCLE_ORDER: TimeOfDayPreset[] = [
  'morning',
  'daylight',
  'golden-hour',
  'night',
];
const FIREWORK_COLORS = [0x38bdf8, 0xfbbf24, 0x34d399, 0xf472b6, 0xa78bfa];

export class GameManager {
  private canvas: HTMLCanvasElement;
  private callbacks: GameCallbacks;
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private animationId: number | null = null;
  private isDisposed = false;

  private sim: DefenseCommandSim;
  private environment: EnvironmentBuilder;
  private aircraftFactory: AircraftMeshFactory;
  private missileFactory: MissileMeshFactory;
  private groundFactory: GroundForcesFactory;
  private vehicleFactory: VehicleMeshFactory;
  private effectsSystem: EffectsSystem;
  private audioSystem: AudioSystem;
  private cameraSystem: CameraSystem;
  private inputHandler: InputHandler;

  private operatorRig: SoldierRig;
  private vehicleRig: VehicleRig;
  private npcOperatorRigs = new Map<string, SoldierRig>();
  private groundRigs = new Map<string, SoldierRig>();
  private groundFlashTimers = new Map<string, number>();
  private sniperVisuals = new Map<string, SniperVisual>();
  private friendlyJetMeshes = new Map<string, THREE.Group>();
  private threatMeshes = new Map<string, THREE.Group>();
  private interceptorVisuals = new Map<string, InterceptorVisual>();
  private batteryVisuals = new Map<string, SamBatteryVisual>();
  private ciwsVisuals = new Map<
    string,
    ReturnType<MissileMeshFactory['createCiwsMesh']>
  >();
  private ciwsFlashTimers = new Map<string, number>();

  private timeOfDay: TimeOfDayPreset;
  private weather: WeatherPreset;
  private autoCycleTime = false;
  private cycleTimer = 0;
  private victoryFireworkTimer = 0;

  private bannerText: string | null = null;
  private bannerTimer = 0;
  private uiEmitAccum = 0;
  private readonly onResizeBound: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: GameCallbacks,
    timeOfDay: TimeOfDayPreset = 'golden-hour',
    weather: WeatherPreset = 'clear'
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.timeOfDay = timeOfDay;
    this.weather = weather;

    this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.sim = new DefenseCommandSim();
    this.environment = new EnvironmentBuilder(
      this.scene,
      this.timeOfDay,
      this.weather
    );
    this.aircraftFactory = new AircraftMeshFactory();
    this.missileFactory = new MissileMeshFactory();
    this.groundFactory = new GroundForcesFactory();
    this.vehicleFactory = new VehicleMeshFactory();
    this.effectsSystem = new EffectsSystem(this.scene);
    this.audioSystem = new AudioSystem();
    this.cameraSystem = new CameraSystem(this.canvas);

    this.operatorRig = this.groundFactory.createSoldier('operator');
    this.scene.add(this.operatorRig.root);

    this.vehicleRig = this.vehicleFactory.createTacticalJeep();
    this.scene.add(this.vehicleRig.root);

    this.inputHandler = new InputHandler(this.canvas, this.cameraSystem, {
      onIdentifySelected: () => this.identifySelectedContact(),
      onLockSelected: () => this.lockSelectedContact(),
      onDropLock: () => this.lockThreat(null),
      onLaunchSam: () => this.launchSam(),
      onManBattery: () => this.manNearestBattery(),
      onToggleVehicle: () => this.toggleVehicle(),
      onRelocateBattery: () => this.relocateActiveBattery(),
      onOperatorInput: (fwd, rgt, sprint, yaw) =>
        this.sim.setOperatorInput(fwd, rgt, sprint, yaw),
      onCycleView: () => this.cycleView(),
      onSelectView: (v) => this.switchView(v),
    });

    this.onResizeBound = this.handleResize.bind(this);
  }

  async init(): Promise<void> {
    if (this.isDisposed) return;
    this.environment.build();
    this.buildInstallations();
    await this.audioSystem.init();
    if (this.isDisposed) return;

    window.addEventListener('resize', this.onResizeBound);

    const op = this.sim.getOperatorState();
    this.cameraSystem.setOperatorPosition(op.position);
    this.syncNpcOperators();

    this.emitUiState();
    this.startLoop();
  }

  private buildInstallations() {
    for (const battery of this.sim.getBatteries()) {
      const vis = this.missileFactory.createSamBatteryMesh();
      vis.root.position.set(
        battery.position.x,
        battery.position.y - 4.5,
        battery.position.z
      );
      vis.updateTubes(battery.tubes);
      this.scene.add(vis.root);
      this.batteryVisuals.set(battery.id, vis);
    }

    for (const ciws of this.sim.getCiwsList()) {
      const vis = this.missileFactory.createCiwsMesh();
      vis.root.position.set(ciws.position.x, ciws.position.y - 5.2, ciws.position.z);
      this.scene.add(vis.root);
      this.ciwsVisuals.set(ciws.id, vis);
    }

    for (const npc of this.sim.getNpcOperators()) {
      const rig = this.groundFactory.createSoldier('npc_operator');
      rig.root.position.set(npc.position.x, npc.position.y, npc.position.z);
      this.scene.add(rig.root);
      this.npcOperatorRigs.set(npc.id, rig);
    }
  }

  setDifficulty(difficulty: DifficultyLevel) {
    this.sim.setDifficulty(difficulty);
    this.emitUiState();
  }

  setTimeOfDay(preset: TimeOfDayPreset) {
    this.timeOfDay = preset;
    this.environment.setAtmosphere(this.timeOfDay, this.weather);
    this.emitUiState();
  }

  setWeather(preset: WeatherPreset) {
    this.weather = preset;
    this.environment.setAtmosphere(this.timeOfDay, this.weather);
    this.emitUiState();
  }

  toggleAutoCycleTime() {
    this.autoCycleTime = !this.autoCycleTime;
    this.cycleTimer = 0;
    this.emitUiState();
  }

  startMission(difficulty?: DifficultyLevel) {
    this.clearDynamicVisuals();
    this.cameraSystem.setVictoryMode(false);
    const events = this.sim.startMission(difficulty);
    this.handleSimEvents(events);
    this.inputHandler.enable();
    const op = this.sim.getOperatorState();
    this.cameraSystem.setMannedSitePosition(null);
    this.cameraSystem.setVehicleState(false, this.sim.getVehicleState().position, 0);
    this.cameraSystem.setOperatorPosition(op.position);
    this.cameraSystem.switchView('operator');
    this.showBanner('ENTER JEEP [F] & DRIVE DOWN HIGHWAY TO A SAM SITE [E]', 4.5);
    this.emitUiState();
  }

  pauseGame() {
    this.sim.pause();
    this.inputHandler.disable();
    this.emitUiState();
  }

  resumeGame() {
    this.sim.resume();
    this.inputHandler.enable();
    this.emitUiState();
  }

  resetGame() {
    this.startMission();
  }

  returnToMainMenu() {
    this.clearDynamicVisuals();
    this.cameraSystem.setVictoryMode(false);
    this.sim.reset();
    this.inputHandler.disable();
    this.cameraSystem.setMannedSitePosition(null);
    this.cameraSystem.setVehicleState(false, this.sim.getVehicleState().position, 0);
    this.bannerText = null;
    this.emitUiState();
  }

  startNextWave() {
    const events = this.sim.startNextWave();
    this.handleSimEvents(events);
    this.inputHandler.enable();
    this.cameraSystem.setMannedSitePosition(null);
    const snap = this.sim.getSnapshot();
    this.showBanner(`WAVE ${snap.wave} / ${snap.maxWaves} INBOUND`, 3.0);
    this.emitUiState();
  }

  buyUpgrade(upgradeId: UpgradeId): boolean {
    const ok = this.sim.buyUpgrade(upgradeId);
    if (ok) {
      this.audioSystem.playSolidLock();
      this.emitUiState();
    }
    return ok;
  }

  canBuyUpgrade(upgradeId: UpgradeId): boolean {
    return this.sim.canBuyUpgrade(upgradeId);
  }

  getUpgradeCost(upgradeId: UpgradeId): number {
    return this.sim.getUpgradeCost(upgradeId);
  }

  toggleVehicle() {
    const ev = this.sim.toggleVehicle();
    if (ev) {
      this.handleSimEvents([ev]);
      this.emitUiState();
    }
  }

  manNearestBattery() {
    const ev = this.sim.toggleManNearestBattery();
    if (ev) {
      this.handleSimEvents([ev]);
      this.emitUiState();
    }
  }

  relocateBattery(batteryId: string, targetPadId?: string) {
    const ev = this.sim.relocateBattery(batteryId, targetPadId);
    if (ev) {
      this.handleSimEvents([ev]);
      this.emitUiState();
    }
  }

  relocateActiveBattery() {
    const op = this.sim.getOperatorState();
    const targetId = op.mannedBatteryId ?? op.nearestBatteryId;
    if (targetId) {
      this.relocateBattery(targetId);
    }
  }

  selectRadarContact(threatId: string | null) {
    this.sim.selectRadarContact(threatId);
    this.emitUiState();
  }

  identifySelectedContact() {
    this.sim.identifySelectedContact();
    this.audioSystem.playRadarLock();
    this.emitUiState();
  }

  lockSelectedContact() {
    this.sim.lockSelectedContact();
    this.audioSystem.playRadarLock();
    this.emitUiState();
  }

  lockThreat(threatId: string | null) {
    this.sim.lockThreat(threatId);
    if (threatId) {
      this.audioSystem.playRadarLock();
    }
    this.emitUiState();
  }

  launchSam() {
    const ev = this.sim.launchInterceptor();
    if (ev) {
      this.handleSimEvents([ev]);
    }
    this.emitUiState();
  }

  switchView(view: CameraViewId) {
    this.cameraSystem.switchView(view);
    this.emitUiState();
  }

  cycleView() {
    this.cameraSystem.cycleView();
    this.emitUiState();
  }

  toggleMute() {
    this.audioSystem.setMuted(!this.audioSystem.isMuted());
    this.emitUiState();
  }

  private showBanner(text: string, duration = 2.6) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private startLoop() {
    const tick = () => {
      if (this.isDisposed) return;
      this.animationId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsed += dt;

      if (this.autoCycleTime) {
        this.cycleTimer += dt;
        if (this.cycleTimer >= 35) {
          this.cycleTimer = 0;
          const nextIdx =
            (TIME_CYCLE_ORDER.indexOf(this.timeOfDay) + 1) %
            TIME_CYCLE_ORDER.length;
          this.timeOfDay = TIME_CYCLE_ORDER[nextIdx];
          this.environment.setAtmosphere(this.timeOfDay, this.weather);
        }
      }

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
        if (this.bannerTimer === 0) {
          this.bannerText = null;
        }
      }

      const activeCam = this.cameraSystem.getCurrentCamera();
      this.environment.update(dt, this.elapsed, activeCam.position);

      const phase = this.sim.getSnapshot().phase;
      if (phase === 'playing') {
        this.inputHandler.updateContinuousInput();
        const events = this.sim.step(dt);
        this.handleSimEvents(events);
      } else if (phase === 'victory') {
        this.sim.step(dt);
        this.victoryFireworkTimer -= dt;
        if (this.victoryFireworkTimer <= 0) {
          this.victoryFireworkTimer = 0.55;
          const fx = (Math.random() - 0.5) * 440;
          const fz = (Math.random() - 0.5) * 440;
          const fy = 155 + Math.random() * 145;
          const color =
            FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
          this.effectsSystem.createFireworkBurst(
            new THREE.Vector3(fx, fy, fz),
            color
          );
          this.audioSystem.playFlarePop();
        }
      }

      this.syncVisuals(dt);
      this.effectsSystem.update(dt);
      this.cameraSystem.update(dt, this.elapsed);

      this.renderer.render(this.scene, this.cameraSystem.getCurrentCamera());

      this.uiEmitAccum += dt;
      if (this.uiEmitAccum >= 0.05) {
        this.uiEmitAccum = 0;
        this.emitUiState();
      }
    };
    tick();
  }

  private handleSimEvents(events: SimEvent[]) {
    for (const ev of events) {
      switch (ev.type) {
        case 'threat_spawned': {
          const mesh = this.aircraftFactory.createInstance(ev.threat.type);
          mesh.userData.threatId = ev.threat.id;
          mesh.rotation.order = 'YXZ';
          mesh.position.set(
            ev.threat.position.x,
            ev.threat.position.y,
            ev.threat.position.z
          );
          this.scene.add(mesh);
          this.threatMeshes.set(ev.threat.id, mesh);
          break;
        }
        case 'friendly_jet_spawned': {
          const mesh = this.aircraftFactory.createFriendlyJetInstance();
          mesh.rotation.order = 'YXZ';
          mesh.position.set(
            ev.jet.position.x,
            ev.jet.position.y,
            ev.jet.position.z
          );
          this.scene.add(mesh);
          this.friendlyJetMeshes.set(ev.jet.id, mesh);
          break;
        }
        case 'jet_cannon_fired': {
          this.effectsSystem.createJetCannonTracer(
            new THREE.Vector3(ev.from.x, ev.from.y, ev.from.z),
            new THREE.Vector3(ev.to.x, ev.to.y, ev.to.z)
          );
          this.audioSystem.playCiwsBurst();
          break;
        }
        case 'sniper_spawned': {
          const rig = this.groundFactory.createSoldier('sniper');
          rig.root.position.set(
            ev.sniper.position.x,
            ev.sniper.position.y,
            ev.sniper.position.z
          );
          this.scene.add(rig.root);

          const laserGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(),
            new THREE.Vector3(),
          ]);
          const laserMat = new THREE.LineBasicMaterial({
            color: 0x10b981,
            transparent: true,
            opacity: 0.35,
          });
          const laserLine = new THREE.Line(laserGeo, laserMat);
          laserLine.visible = false;
          this.scene.add(laserLine);
          this.sniperVisuals.set(ev.sniper.id, { rig, laserLine });
          break;
        }
        case 'sniper_fired': {
          this.effectsSystem.createSniperTracer(
            new THREE.Vector3(ev.from.x, ev.from.y, ev.from.z),
            new THREE.Vector3(ev.to.x, ev.to.y, ev.to.z)
          );
          this.audioSystem.playSniperShot();
          const sv = this.sniperVisuals.get(ev.sniperId);
          if (sv) {
            this.groundFlashTimers.set(ev.sniperId, 0.12);
          }
          break;
        }
        case 'threat_identified': {
          this.audioSystem.playRadarLock();
          break;
        }
        case 'threat_hit': {
          const pos = new THREE.Vector3(
            ev.position.x,
            ev.position.y,
            ev.position.z
          );
          this.effectsSystem.createHitSpark(pos);
          if (ev.source === 'interceptor' || ev.source === 'friendly_jet') {
            this.audioSystem.playExplosion(0.6);
          }
          break;
        }
        case 'threat_destroyed': {
          const pos = new THREE.Vector3(
            ev.position.x,
            ev.position.y,
            ev.position.z
          );
          const scale = ev.threatType === 'bomber' ? 1.65 : 1.05;
          this.effectsSystem.createExplosion(pos, scale);
          this.audioSystem.playExplosion(scale);
          this.cameraSystem.triggerShake(ev.threatType === 'bomber' ? 1.4 : 0.7);

          // Spawn burning falling aircraft wreckage that crashes onto the ground
          const liveMesh = this.threatMeshes.get(ev.threatId);
          if (liveMesh) {
            const wreckMesh = this.aircraftFactory.createScorchedWreckage(liveMesh);
            wreckMesh.position.copy(liveMesh.position);
            wreckMesh.rotation.copy(liveMesh.rotation);
            this.effectsSystem.addFallingWreckage(
              wreckMesh,
              new THREE.Vector3(ev.velocity.x, ev.velocity.y, ev.velocity.z)
            );
          }
          this.removeThreatMesh(ev.threatId);
          break;
        }
        case 'threat_impact_city': {
          const pos = new THREE.Vector3(
            ev.position.x,
            ev.position.y,
            ev.position.z
          );
          this.effectsSystem.createExplosion(pos, 1.5);
          this.audioSystem.playExplosion(1.3);
          this.audioSystem.playCityAlert();
          this.cameraSystem.triggerShake(2.2, 0.45);
          this.showBanner(`CITY IMPACT! -${ev.damage}% INTEGRITY`, 2.4);
          this.removeThreatMesh(ev.threatId);
          break;
        }
        case 'interceptor_launched': {
          const mesh = this.missileFactory.createInterceptorInstance();
          mesh.position.set(
            ev.interceptor.position.x,
            ev.interceptor.position.y,
            ev.interceptor.position.z
          );
          this.scene.add(mesh);

          const trailPositions = new Float32Array(TRAIL_POINTS * 3);
          for (let i = 0; i < TRAIL_POINTS; i++) {
            trailPositions[i * 3] = ev.interceptor.position.x;
            trailPositions[i * 3 + 1] = ev.interceptor.position.y;
            trailPositions[i * 3 + 2] = ev.interceptor.position.z;
          }
          const trailGeo = new THREE.BufferGeometry();
          trailGeo.setAttribute(
            'position',
            new THREE.BufferAttribute(trailPositions, 3)
          );
          const trailMat = new THREE.PointsMaterial({
            color: ev.interceptor.source === 'friendly_jet' ? 0x7dd3fc : 0xfdba74,
            size: 3.6,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          });
          const trail = new THREE.Points(trailGeo, trailMat);
          this.scene.add(trail);

          this.interceptorVisuals.set(ev.interceptor.id, {
            mesh,
            trail,
            trailPositions,
          });
          this.effectsSystem.createMissileLaunch(mesh.position.clone());
          this.audioSystem.playMissileLaunch();
          break;
        }
        case 'radar_lock_acquired': {
          this.audioSystem.playSolidLock();
          break;
        }
        case 'vehicle_toggled': {
          this.audioSystem.playRadarLock();
          if (ev.inVehicle) {
            this.showBanner('DRIVING TACTICAL JEEP — WASD + SHIFT · [F] EXIT', 2.4);
          } else {
            this.showBanner('EXITED VEHICLE — ON FOOT', 1.6);
          }
          break;
        }
        case 'operator_manned_battery': {
          this.audioSystem.playRadarLock();
          if (ev.batteryId) {
            const bat = this.sim
              .getBatteries()
              .find((b) => b.id === ev.batteryId);
            this.cameraSystem.setMannedSitePosition(bat ? bat.position : null);
            this.cameraSystem.switchView('operator');
            this.showBanner(
              `SAM-${bat?.name ?? ev.batteryId} COMPUTER ONLINE — OPERATOR STANDING BY`,
              2.6
            );
          } else {
            this.cameraSystem.setMannedSitePosition(null);
            this.showBanner('EXITED SAM COMPUTER — OPERATOR RESUMED DUTY', 1.8);
          }
          break;
        }
        case 'battery_relocate_started': {
          this.audioSystem.playRadarLock();
          this.showBanner(`SAM RELOCATING TO ${ev.padName}`, 2.8);
          break;
        }
        case 'battery_relocate_arrived': {
          this.audioSystem.playSolidLock();
          this.showBanner(`SAM DEPLOYED AT ${ev.padName} — RADAR ONLINE`, 2.6);
          break;
        }
        case 'flare_deployed': {
          const pos = new THREE.Vector3(
            ev.position.x,
            ev.position.y,
            ev.position.z
          );
          this.effectsSystem.createFlareBurst(pos);
          this.audioSystem.playFlarePop();
          break;
        }
        case 'interceptor_spoofed': {
          this.showBanner('COUNTERMEASURE SPOOFED INTERCEPTOR!', 1.8);
          break;
        }
        case 'interceptor_removed': {
          this.removeInterceptorVisual(ev.interceptorId);
          break;
        }
        case 'ciws_fired': {
          const from = new THREE.Vector3(ev.from.x, ev.from.y, ev.from.z);
          const to = new THREE.Vector3(ev.to.x, ev.to.y, ev.to.z);
          this.effectsSystem.createCiwsTracer(from, to);
          this.audioSystem.playCiwsBurst();
          this.ciwsFlashTimers.set(ev.ciwsId, 0.06);
          if (ev.hit) {
            this.effectsSystem.createHitSpark(to);
          }
          break;
        }
        case 'ground_unit_spawned': {
          const rig = this.groundFactory.createSoldier(ev.unit.faction);
          rig.root.position.set(
            ev.unit.position.x,
            ev.unit.position.y,
            ev.unit.position.z
          );
          rig.root.rotation.y = ev.unit.yaw;
          this.scene.add(rig.root);
          this.groundRigs.set(ev.unit.id, rig);
          break;
        }
        case 'ground_shot': {
          this.effectsSystem.createGroundTracer(
            new THREE.Vector3(ev.from.x, ev.from.y, ev.from.z),
            new THREE.Vector3(ev.to.x, ev.to.y, ev.to.z),
            ev.faction
          );
          this.groundFlashTimers.set(ev.unitId, 0.1);
          break;
        }
        case 'ground_unit_killed': {
          this.effectsSystem.createHitSpark(
            new THREE.Vector3(ev.position.x, ev.position.y + 1.2, ev.position.z)
          );
          break;
        }
        case 'ground_unit_removed': {
          const rig = this.groundRigs.get(ev.unitId);
          if (rig) {
            this.scene.remove(rig.root);
            this.groundRigs.delete(ev.unitId);
          }
          break;
        }
        case 'wave_cleared': {
          this.audioSystem.playWaveCleared();
          this.inputHandler.disable();
          this.cameraSystem.setMannedSitePosition(null);
          this.emitUiState();
          break;
        }
        case 'victory': {
          this.audioSystem.playVictoryFanfare();
          this.inputHandler.disable();
          this.cameraSystem.setMannedSitePosition(null);
          this.cameraSystem.setVictoryMode(true);
          this.victoryFireworkTimer = 0.1;
          this.showBanner('AIRSPACE SECURED — VICTORY FLYOVER!', 5.0);
          this.emitUiState();
          break;
        }
        case 'game_over': {
          this.audioSystem.playCityAlert();
          this.inputHandler.disable();
          this.cameraSystem.setMannedSitePosition(null);
          this.emitUiState();
          break;
        }
      }
    }
  }

  private syncNpcOperators() {
    for (const npc of this.sim.getNpcOperators()) {
      const rig = this.npcOperatorRigs.get(npc.id);
      if (!rig) continue;
      rig.root.position.set(npc.position.x, npc.position.y, npc.position.z);
      rig.root.rotation.y = npc.yaw;
      this.groundFactory.animateSoldier(
        rig,
        npc.state === 'walking',
        npc.walkPhase,
        npc.state === 'seated'
      );
    }
  }

  private syncVisuals(dt: number) {
    // Playable SAM Operator
    const op = this.sim.getOperatorState();
    this.operatorRig.root.visible = !op.inVehicle;
    this.operatorRig.root.position.set(op.position.x, op.position.y, op.position.z);
    this.operatorRig.root.rotation.y = op.yaw;
    this.groundFactory.animateSoldier(
      this.operatorRig,
      op.isMoving,
      op.walkPhase,
      op.mannedBatteryId !== null
    );
    this.cameraSystem.setOperatorPosition(op.position);

    // Tactical Military Jeep
    const veh = this.sim.getVehicleState();
    this.vehicleRig.root.position.set(veh.position.x, veh.position.y, veh.position.z);
    this.vehicleRig.root.rotation.y = veh.yaw;
    for (const w of this.vehicleRig.wheels) {
      w.rotation.x = veh.wheelSpin;
    }
    this.vehicleRig.headlightsGroup.visible =
      veh.driverSeated &&
      (this.timeOfDay === 'night' ||
        this.weather === 'fog' ||
        this.weather === 'rain' ||
        this.weather === 'storm');
    this.cameraSystem.setVehicleState(op.inVehicle, veh.position, veh.yaw);

    // NPC SAM Site Operators
    this.syncNpcOperators();

    // Friendly & Hostile ground soldiers with animated muzzle flash, recoil, crouch & death collapse
    for (const unit of this.sim.getGroundUnits()) {
      const rig = this.groundRigs.get(unit.id);
      if (!rig) continue;
      const flash = Math.max(0, (this.groundFlashTimers.get(unit.id) ?? 0) - dt);
      if (flash > 0) this.groundFlashTimers.set(unit.id, flash);
      else this.groundFlashTimers.delete(unit.id);

      rig.root.position.set(unit.position.x, unit.position.y, unit.position.z);
      rig.root.rotation.y = unit.yaw;
      this.groundFactory.animateSoldier(
        rig,
        unit.isMoving,
        unit.walkPhase,
        unit.targetUnitId !== null,
        {
          stance: unit.stance,
          recoilTimer: unit.recoilTimer,
          muzzleFlashTimer: flash,
          deathTimer: unit.deathTimer,
        }
      );
    }

    // Rooftop Snipers + Laser Designator Sight
    for (const sniper of this.sim.getSnipers()) {
      const sv = this.sniperVisuals.get(sniper.id);
      if (!sv) continue;
      const flash = Math.max(0, (this.groundFlashTimers.get(sniper.id) ?? 0) - dt);
      if (flash > 0) this.groundFlashTimers.set(sniper.id, flash);
      else this.groundFlashTimers.delete(sniper.id);

      sv.rig.root.position.set(sniper.position.x, sniper.position.y, sniper.position.z);
      sv.rig.root.rotation.y = sniper.yaw;
      this.groundFactory.animateSoldier(sv.rig, false, 0, sniper.targetId !== null, {
        stance: 'crouching',
        recoilTimer: sniper.recoilTimer,
        muzzleFlashTimer: flash,
      });

      if (sniper.aimPoint) {
        sv.laserLine.visible = true;
        const pts = sv.laserLine.geometry.attributes.position.array as Float32Array;
        pts[0] = sniper.position.x + Math.sin(sniper.yaw) * 1.4;
        pts[1] = sniper.position.y + 1.4;
        pts[2] = sniper.position.z + Math.cos(sniper.yaw) * 1.4;
        pts[3] = sniper.aimPoint.x;
        pts[4] = sniper.aimPoint.y;
        pts[5] = sniper.aimPoint.z;
        sv.laserLine.geometry.attributes.position.needsUpdate = true;
      } else {
        sv.laserLine.visible = false;
      }
    }

    // Friendly CAP Fighter Jets
    const isVictory = this.sim.getSnapshot().phase === 'victory';
    for (let idx = 0; idx < this.sim.getFriendlyJets().length; idx++) {
      const jet = this.sim.getFriendlyJets()[idx];
      const mesh = this.friendlyJetMeshes.get(jet.id);
      if (!mesh) continue;
      mesh.position.set(jet.position.x, jet.position.y, jet.position.z);
      mesh.rotation.y = jet.yawAngle;
      mesh.rotation.x = -jet.pitchAngle;
      mesh.rotation.z = jet.bankAngle;

      mesh.traverse((child) => {
        if (child.userData.isAfterburner) {
          child.scale.z = 0.85 + Math.sin(this.elapsed * 38) * 0.25;
        }
      });

      if (isVictory || Math.random() < 0.32) {
        const tailOffset = new THREE.Vector3(0, 0, -6.5).applyEuler(mesh.rotation);
        const smokeColor = isVictory
          ? [0x38bdf8, 0xf8fafc, 0x34d399][idx % 3]
          : 0xe2e8f0;
        this.effectsSystem.createExhaustPuff(
          mesh.position.clone().add(tailOffset),
          smokeColor,
          isVictory ? 3.8 : 1.8
        );
      }
    }

    // Airborne Threats
    for (const threat of this.sim.getThreats()) {
      const mesh = this.threatMeshes.get(threat.id);
      if (!mesh) continue;

      mesh.position.set(threat.position.x, threat.position.y, threat.position.z);
      mesh.rotation.y = threat.yawAngle;
      mesh.rotation.x = -threat.pitchAngle;
      mesh.rotation.z = threat.bankAngle;

      mesh.traverse((child) => {
        if (child.userData.isPropeller) {
          child.rotation.z += dt * 32;
        } else if (child.userData.isAfterburner) {
          child.scale.z = 0.8 + Math.sin(this.elapsed * 35) * 0.25;
        }
      });

      if (Math.random() < (threat.hp < threat.maxHp ? 0.55 : 0.2)) {
        const tailOffset = new THREE.Vector3(0, 0, -5).applyEuler(mesh.rotation);
        this.effectsSystem.createExhaustPuff(
          mesh.position.clone().add(tailOffset),
          threat.hp < threat.maxHp ? 0x374151 : 0xe5e7eb,
          threat.hp < threat.maxHp ? 3.5 : 2.1
        );
      }
    }

    // Interceptors
    let latestMissileMesh: THREE.Object3D | null = null;
    for (const msl of this.sim.getInterceptors()) {
      const vis = this.interceptorVisuals.get(msl.id);
      if (!vis) continue;

      vis.mesh.position.set(msl.position.x, msl.position.y, msl.position.z);
      const lookTarget = new THREE.Vector3(
        msl.position.x + msl.velocity.x,
        msl.position.y + msl.velocity.y,
        msl.position.z + msl.velocity.z
      );
      vis.mesh.lookAt(lookTarget);

      const posArr = vis.trailPositions;
      for (let i = posArr.length - 3; i >= 3; i -= 3) {
        posArr[i] = posArr[i - 3];
        posArr[i + 1] = posArr[i - 2];
        posArr[i + 2] = posArr[i - 1];
      }
      const tailOffset = new THREE.Vector3(0, 0, -5.2).applyQuaternion(
        vis.mesh.quaternion
      );
      posArr[0] = msl.position.x + tailOffset.x;
      posArr[1] = msl.position.y + tailOffset.y;
      posArr[2] = msl.position.z + tailOffset.z;
      vis.trail.geometry.attributes.position.needsUpdate = true;

      vis.mesh.traverse((c) => {
        if (c.userData.isFlame) {
          c.scale.z = 0.85 + Math.sin(this.elapsed * 45) * 0.28;
        }
      });

      latestMissileMesh = vis.mesh;
    }
    this.cameraSystem.setActiveMissile(latestMissileMesh);

    // Realistic SAM Complexes, Relocation Movement & Fire-Control Radar Tracking Beams
    const snap = this.sim.getSnapshot();
    const targetWorldPos = snap.lockedThreat
      ? new THREE.Vector3(
          snap.lockedThreat.position.x,
          snap.lockedThreat.position.y,
          snap.lockedThreat.position.z
        )
      : null;

    for (const battery of this.sim.getBatteries()) {
      const vis = this.batteryVisuals.get(battery.id);
      if (!vis) continue;
      vis.root.position.set(
        battery.position.x,
        battery.position.y - 4.5,
        battery.position.z
      );
      vis.updateRelocationState(
        battery.relocating,
        battery.relocateWheelSpin,
        battery.headingYaw
      );
      vis.yawGroup.rotation.y = battery.turretYaw - battery.headingYaw;
      vis.pitchGroup.rotation.x = -battery.turretPitch;
      vis.radarYawGroup.rotation.y = battery.radarYaw - battery.headingYaw;
      vis.radarPitchGroup.rotation.x = -battery.radarPitch;
      vis.updateTubes(battery.tubes);

      const isTracking =
        !battery.relocating &&
        snap.lockBatteryId === battery.id &&
        snap.lockState !== 'none';
      vis.updateLockBeam(
        isTracking ? snap.lockState : 'none',
        isTracking ? targetWorldPos : null,
        op.mannedBatteryId === battery.id,
        op.nearestBatteryId === battery.id
      );

      if (battery.relocating && Math.random() < 0.35) {
        this.effectsSystem.createExhaustPuff(
          new THREE.Vector3(battery.position.x, battery.position.y - 3.5, battery.position.z),
          0x9ca3af,
          2.6
        );
      }
    }

    // CIWS turrets
    for (const ciws of this.sim.getCiwsList()) {
      const vis = this.ciwsVisuals.get(ciws.id);
      if (!vis) continue;
      vis.yawGroup.rotation.y = ciws.yaw;
      vis.pitchGroup.rotation.x = -ciws.pitch;

      const flashTimer = Math.max(0, (this.ciwsFlashTimers.get(ciws.id) ?? 0) - dt);
      this.ciwsFlashTimers.set(ciws.id, flashTimer);
      vis.muzzleFlash.visible = flashTimer > 0;
      if (ciws.activeTargetId || flashTimer > 0) {
        vis.barrelsGroup.rotation.z += dt * 36;
      }
    }
  }

  private removeThreatMesh(threatId: string) {
    const mesh = this.threatMeshes.get(threatId);
    if (mesh) {
      this.scene.remove(mesh);
      this.threatMeshes.delete(threatId);
    }
  }

  private removeInterceptorVisual(interceptorId: string) {
    const vis = this.interceptorVisuals.get(interceptorId);
    if (vis) {
      this.scene.remove(vis.mesh);
      this.scene.remove(vis.trail);
      vis.trail.geometry.dispose();
      (vis.trail.material as THREE.Material).dispose();
      this.interceptorVisuals.delete(interceptorId);
    }
  }

  private clearDynamicVisuals() {
    for (const id of Array.from(this.threatMeshes.keys())) {
      this.removeThreatMesh(id);
    }
    for (const id of Array.from(this.interceptorVisuals.keys())) {
      this.removeInterceptorVisual(id);
    }
    for (const mesh of this.friendlyJetMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.friendlyJetMeshes.clear();
    for (const sv of this.sniperVisuals.values()) {
      this.scene.remove(sv.rig.root);
      this.scene.remove(sv.laserLine);
      sv.laserLine.geometry.dispose();
      (sv.laserLine.material as THREE.Material).dispose();
    }
    this.sniperVisuals.clear();
    for (const rig of this.groundRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.groundRigs.clear();
    this.groundFlashTimers.clear();
    this.effectsSystem.reset();
  }

  private emitUiState() {
    this.callbacks.onUiUpdate({
      snapshot: this.sim.getSnapshot(),
      currentView: this.cameraSystem.getCurrentView(),
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      autoCycleTime: this.autoCycleTime,
      muted: this.audioSystem.isMuted(),
      bannerText: this.bannerText,
    });
  }

  private handleResize() {
    this.cameraSystem.handleResize();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  dispose() {
    this.isDisposed = true;
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
    }
    window.removeEventListener('resize', this.onResizeBound);
    this.clearDynamicVisuals();
    for (const rig of this.npcOperatorRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.npcOperatorRigs.clear();
    this.scene.remove(this.operatorRig.root);
    this.scene.remove(this.vehicleRig.root);
    this.environment.dispose();
    this.aircraftFactory.dispose();
    this.missileFactory.dispose();
    this.groundFactory.dispose();
    this.effectsSystem.dispose();
    this.audioSystem.dispose();
    this.inputHandler.dispose();
    this.cameraSystem.dispose();
    this.renderer.dispose();
  }
}
