import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CIWS_SITES, getTerrainHeight } from './sim/terrain';
import { CameraViewId, Vec3 } from './sim/types';

export class CameraSystem {
  private cameras = new Map<CameraViewId, THREE.PerspectiveCamera>();
  private currentView: CameraViewId = 'operator';
  private canvas: HTMLCanvasElement;
  private controls: OrbitControls;
  private activeMissile: THREE.Object3D | null = null;

  private operatorTarget = new THREE.Vector3(0, 4.5, 54);
  private lastOperatorPos = new THREE.Vector3(0, 0, 54);
  private mannedSitePos: THREE.Vector3 | null = null;
  private inVehicle = false;
  private victoryMode = false;
  private vehiclePos = new THREE.Vector3(11, 0, 72);
  private vehicleYaw = 0;

  private shakeTimer = 0;
  private shakeStrength = 0;
  private lastShakeOffset = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.setupCameras();

    const initialCam = this.cameras.get('operator')!;
    this.controls = new OrbitControls(initialCam, this.canvas);
    this.configureControlsForView('operator');
  }

  private setupCameras() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);

    const operator = new THREE.PerspectiveCamera(64, aspect, 0.5, 11000);
    operator.position.set(0, 10, 86);
    operator.lookAt(0, 4.5, 68);
    this.cameras.set('operator', operator);

    const observation = new THREE.PerspectiveCamera(62, aspect, 0.5, 11000);
    observation.position.set(0, 290, 820);
    observation.lookAt(0, 35, 0);
    this.cameras.set('observation', observation);

    const ciwsPos = CIWS_SITES[0];
    const turret = new THREE.PerspectiveCamera(58, aspect, 0.5, 9500);
    turret.position.set(ciwsPos.x, 14, ciwsPos.z);
    turret.lookAt(0, 65, -420);
    this.cameras.set('turret', turret);

    const control = new THREE.PerspectiveCamera(56, aspect, 1, 12000);
    control.position.set(0, 1650, 480);
    control.lookAt(0, 0, 0);
    this.cameras.set('control', control);

    const missile = new THREE.PerspectiveCamera(76, aspect, 0.5, 11000);
    missile.position.set(0, 85, 220);
    missile.lookAt(0, 45, 0);
    this.cameras.set('missile', missile);

    const tactical = new THREE.PerspectiveCamera(50, aspect, 1, 12000);
    tactical.position.set(-920, 560, 960);
    tactical.lookAt(0, 35, 0);
    this.cameras.set('tactical', tactical);
  }

  private configureControlsForView(view: CameraViewId) {
    const cam = this.cameras.get(view)!;
    this.controls.object = cam;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    if (view === 'operator') {
      this.controls.enabled = true;
      this.controls.enablePan = false;
      this.controls.enableZoom = true;

      if (this.mannedSitePos) {
        // SAM complex optical feed camera overlooking TEL & Fire-Control Radar
        cam.position.set(
          this.mannedSitePos.x + 12,
          this.mannedSitePos.y + 12,
          this.mannedSitePos.z + 18
        );
        const outDir = new THREE.Vector3(
          this.mannedSitePos.x,
          36,
          this.mannedSitePos.z
        ).normalize();
        this.controls.target.copy(cam.position).addScaledVector(outDir, 38);
        this.controls.minDistance = 12;
        this.controls.maxDistance = 65;
        this.controls.minPolarAngle = 0.12;
        this.controls.maxPolarAngle = Math.PI * 0.58;
      } else if (this.inVehicle) {
        this.controls.enabled = false;
      } else {
        this.controls.target.copy(this.operatorTarget);
        cam.position.set(
          this.operatorTarget.x,
          this.operatorTarget.y + 6,
          this.operatorTarget.z + 18
        );
        this.controls.minDistance = 8;
        this.controls.maxDistance = 44;
        this.controls.minPolarAngle = 0.2;
        this.controls.maxPolarAngle = Math.PI * 0.62;
      }
    } else if (view === 'observation') {
      this.controls.enabled = true;
      this.controls.enablePan = false;
      this.controls.enableZoom = true;
      this.controls.target.set(0, 32, 0);
      this.controls.minDistance = 120;
      this.controls.maxDistance = 1850;
      this.controls.minPolarAngle = 0.12;
      this.controls.maxPolarAngle = Math.PI * 0.47;
    } else if (view === 'turret') {
      this.controls.enabled = true;
      this.controls.enablePan = false;
      this.controls.enableZoom = false;
      const ciws = CIWS_SITES[0];
      cam.position.set(ciws.x, 14, ciws.z);
      const forward = new THREE.Vector3(0, 0.25, -1).normalize();
      this.controls.target.copy(cam.position).add(forward);
      this.controls.minDistance = 1;
      this.controls.maxDistance = 2;
      this.controls.minPolarAngle = 0.1;
      this.controls.maxPolarAngle = Math.PI * 0.62;
    } else if (view === 'control') {
      this.controls.enabled = true;
      this.controls.enablePan = true;
      this.controls.enableZoom = true;
      this.controls.target.set(0, 0, 0);
      this.controls.minDistance = 280;
      this.controls.maxDistance = 3200;
      this.controls.minPolarAngle = 0.05;
      this.controls.maxPolarAngle = Math.PI * 0.35;
    } else if (view === 'tactical') {
      this.controls.enabled = true;
      this.controls.enablePan = false;
      this.controls.enableZoom = true;
      this.controls.target.set(0, 35, 0);
      this.controls.minDistance = 280;
      this.controls.maxDistance = 2600;
      this.controls.minPolarAngle = 0.15;
      this.controls.maxPolarAngle = Math.PI * 0.46;
    } else {
      this.controls.enabled = false;
    }

    this.controls.update();
  }

  switchView(view: CameraViewId) {
    if (!this.cameras.has(view) || view === this.currentView) return;
    const prevCam = this.getCurrentCamera();
    prevCam.position.sub(this.lastShakeOffset);
    this.lastShakeOffset.set(0, 0, 0);

    this.currentView = view;
    this.configureControlsForView(view);
  }

  cycleView(): CameraViewId {
    const order: CameraViewId[] = [
      'operator',
      'observation',
      'turret',
      'control',
      'missile',
      'tactical',
    ];
    const idx = order.indexOf(this.currentView);
    const next = order[(idx + 1) % order.length];
    this.switchView(next);
    return next;
  }

  getCurrentView(): CameraViewId {
    return this.currentView;
  }

  getCurrentCamera(): THREE.PerspectiveCamera {
    return this.cameras.get(this.currentView) ?? this.cameras.get('operator')!;
  }

  setMannedSitePosition(sitePos: Vec3 | null) {
    const wasManned = this.mannedSitePos !== null;
    const nowManned = sitePos !== null;
    this.mannedSitePos = sitePos
      ? new THREE.Vector3(sitePos.x, sitePos.y, sitePos.z)
      : null;

    if (wasManned !== nowManned && this.currentView === 'operator') {
      this.configureControlsForView('operator');
    }
  }

  setVehicleState(inVehicle: boolean, pos: Vec3, yaw: number) {
    const changed = this.inVehicle !== inVehicle;
    this.inVehicle = inVehicle;
    this.vehiclePos.set(pos.x, pos.y, pos.z);
    this.vehicleYaw = yaw;
    if (changed && this.currentView === 'operator') {
      this.configureControlsForView('operator');
    }
  }

  setOperatorPosition(pos: Vec3) {
    const nextPos = new THREE.Vector3(pos.x, pos.y, pos.z);
    const delta = nextPos.clone().sub(this.lastOperatorPos);
    this.lastOperatorPos.copy(nextPos);
    this.operatorTarget.set(pos.x, pos.y + 4.4, pos.z);

    if (this.currentView === 'operator' && !this.mannedSitePos && !this.inVehicle) {
      const cam = this.cameras.get('operator');
      if (!cam) return;
      cam.position.add(delta);
      this.controls.target.copy(this.operatorTarget);
    }
  }

  getOperatorCameraYaw(): number {
    const cam = this.getCurrentCamera();
    const target =
      this.currentView === 'operator'
        ? this.operatorTarget
        : this.controls.target;
    return Math.atan2(cam.position.x - target.x, cam.position.z - target.z);
  }

  setVictoryMode(active: boolean) {
    this.victoryMode = active;
    if (active) {
      this.switchView('observation');
    }
  }

  setActiveMissile(missile: THREE.Object3D | null) {
    this.activeMissile = missile;
  }

  triggerShake(strength: number, duration = 0.32) {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  update(dt: number, elapsed: number) {
    const cam = this.getCurrentCamera();

    cam.position.sub(this.lastShakeOffset);
    this.lastShakeOffset.set(0, 0, 0);

    if (this.victoryMode) {
      const orbitAngle = elapsed * 0.22;
      const desired = new THREE.Vector3(
        Math.sin(orbitAngle) * 520,
        240 + Math.sin(elapsed * 0.4) * 35,
        Math.cos(orbitAngle) * 520
      );
      cam.position.lerp(desired, Math.min(1, dt * 2.5));
      cam.lookAt(0, 75, 0);
    } else if (this.currentView === 'missile') {
      const missileCam = this.cameras.get('missile')!;
      if (this.activeMissile) {
        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(
          this.activeMissile.quaternion
        );
        const desiredPos = this.activeMissile.position
          .clone()
          .addScaledVector(forward, -20)
          .add(new THREE.Vector3(0, 6, 0));
        missileCam.position.lerp(desiredPos, Math.min(1, dt * 14));
        const lookAhead = this.activeMissile.position
          .clone()
          .addScaledVector(forward, 45);
        missileCam.lookAt(lookAhead);
      } else {
        missileCam.position.set(
          Math.sin(elapsed * 0.25) * 140,
          85,
          Math.cos(elapsed * 0.25) * 140 + 60
        );
        missileCam.lookAt(0, 32, 0);
      }
    } else if (
      this.currentView === 'operator' &&
      this.inVehicle &&
      !this.mannedSitePos
    ) {
      // Smooth third-person Tactical Jeep Chase Camera
      const backX = -Math.sin(this.vehicleYaw) * 17;
      const backZ = -Math.cos(this.vehicleYaw) * 17;
      const desired = new THREE.Vector3(
        this.vehiclePos.x + backX,
        this.vehiclePos.y + 7.2,
        this.vehiclePos.z + backZ
      );
      cam.position.lerp(desired, Math.min(1, dt * 8));
      const lookAhead = new THREE.Vector3(
        this.vehiclePos.x + Math.sin(this.vehicleYaw) * 16,
        this.vehiclePos.y + 2.8,
        this.vehiclePos.z + Math.cos(this.vehicleYaw) * 16
      );
      cam.lookAt(lookAhead);
    } else {
      this.controls.update();
    }

    const groundY = getTerrainHeight(cam.position.x, cam.position.z);
    if (cam.position.y < groundY + 2.8) {
      cam.position.y = groundY + 2.8;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer * 3;
      const amp = this.shakeStrength * Math.min(1, decay);
      this.lastShakeOffset.set(
        (Math.random() - 0.5) * amp,
        (Math.random() - 0.5) * amp,
        (Math.random() - 0.5) * amp
      );
      cam.position.add(this.lastShakeOffset);
      if (this.shakeTimer === 0) {
        this.shakeStrength = 0;
      }
    }
  }

  handleResize() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.cameras.forEach((cam) => {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    });
  }

  dispose() {
    this.controls.dispose();
  }
}
