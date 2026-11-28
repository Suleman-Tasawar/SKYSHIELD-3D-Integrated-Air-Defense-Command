import * as THREE from 'three';
import { LockState, TubeState } from '../sim/types';

export interface SamBatteryVisual {
  root: THREE.Group;
  yawGroup: THREE.Group;
  pitchGroup: THREE.Group;
  radarYawGroup: THREE.Group;
  radarPitchGroup: THREE.Group;
  trackingBeam: THREE.Mesh;
  consoleRing: THREE.Mesh;
  updateTubes: (tubes: TubeState[]) => void;
  updateLockBeam: (
    lockState: LockState,
    targetWorldPos: THREE.Vector3 | null,
    isManned: boolean,
    isNearest: boolean
  ) => void;
}

/**
 * Builds realistic Patriot/S-300-inspired 8x8 TEL SAM Complexes,
 * phased-array Fire-Control Radar trailers, interceptors, and CIWS turrets.
 */
export class MissileMeshFactory {
  private interceptorTemplate: THREE.Group;

  constructor() {
    this.interceptorTemplate = this.buildInterceptorTemplate();
  }

  private buildInterceptorTemplate(): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.45,
      roughness: 0.3,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      metalness: 0.55,
      roughness: 0.25,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.7,
      roughness: 0.35,
    });

    const bodyGeo = new THREE.CylinderGeometry(0.28, 0.3, 6.4, 12);
    bodyGeo.rotateX(Math.PI / 2);
    group.add(new THREE.Mesh(bodyGeo, bodyMat));

    const bandGeo = new THREE.CylinderGeometry(0.295, 0.295, 0.5, 12);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, noseMat);
    band.position.z = 1.9;
    group.add(band);

    const noseGeo = new THREE.ConeGeometry(0.28, 1.9, 12);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.z = 4.15;
    group.add(nose);

    const finGeo = new THREE.BoxGeometry(0.07, 1.55, 1.0);
    for (let i = 0; i < 2; i++) {
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.z = -2.5;
      fin.rotation.z = (i * Math.PI) / 2;
      group.add(fin);
    }

    const strakeGeo = new THREE.BoxGeometry(0.05, 0.85, 0.75);
    for (let i = 0; i < 2; i++) {
      const strake = new THREE.Mesh(strakeGeo, finMat);
      strake.position.z = 1.4;
      strake.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
      group.add(strake);
    }

    const nozzleGeo = new THREE.CylinderGeometry(0.22, 0.32, 0.55, 10);
    nozzleGeo.rotateX(Math.PI / 2);
    const nozzle = new THREE.Mesh(nozzleGeo, finMat);
    nozzle.position.z = -3.45;
    group.add(nozzle);

    const flameGeo = new THREE.ConeGeometry(0.42, 4.4, 10);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff8c1a,
      transparent: true,
      opacity: 0.94,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.z = -5.6;
    flame.userData.isFlame = true;
    group.add(flame);

    return group;
  }

  createInterceptorInstance(): THREE.Group {
    const clone = this.interceptorTemplate.clone();
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
      }
    });
    return clone;
  }

  /**
   * Builds a realistic SAM complex:
   * - Concrete/gravel pad + Hesco sandbag blast walls
   * - 8x8 TEL truck chassis with outriggers, cab, rotating turntable, hydraulic boom, 4 ribbed canisters
   * - Dedicated Fire-Control Radar trailer with slewing phased-array dish + lock tracking beam
   * - Operator Fire-Control Console booth with status ring
   */
  createSamBatteryMesh(): SamBatteryVisual {
    const root = new THREE.Group();

    const padMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.9,
      metalness: 0.08,
    });
    const hescoMat = new THREE.MeshStandardMaterial({
      color: 0xa18863,
      roughness: 0.95,
      metalness: 0.05,
    });
    const oliveArmorMat = new THREE.MeshStandardMaterial({
      color: 0x3f4f26,
      roughness: 0.58,
      metalness: 0.38,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.72,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.88,
      metalness: 0.1,
    });
    const canisterMat = new THREE.MeshStandardMaterial({
      color: 0x4b5d34,
      roughness: 0.5,
      metalness: 0.42,
    });

    // Reinforced octagonal gravel/concrete pad
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 0.8, 12), padMat);
    pad.position.y = 0.4;
    pad.receiveShadow = true;
    root.add(pad);

    // Hesco blast revetment wall segments around perimeter
    const wallGeo = new THREE.BoxGeometry(9.5, 2.4, 1.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      if (Math.abs(a - 0.8) < 0.5) continue; // Entry gap near console
      const wall = new THREE.Mesh(wallGeo, hescoMat);
      wall.position.set(Math.cos(a) * 18.2, 1.6, Math.sin(a) * 18.2);
      wall.rotation.y = -a + Math.PI / 2;
      wall.castShadow = true;
      wall.receiveShadow = true;
      root.add(wall);
    }

    // 8x8 TEL Truck Base
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 12.2), steelMat);
    chassis.position.set(0, 1.85, 0);
    chassis.castShadow = true;
    root.add(chassis);

    // Armored cab at front (+Z)
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 3.0), oliveArmorMat);
    cab.position.set(0, 3.0, 4.4);
    cab.castShadow = true;
    root.add(cab);

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 0.75, 0.15),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.85,
        roughness: 0.15,
      })
    );
    windshield.position.set(0, 3.3, 5.92);
    root.add(windshield);

    // 8 heavy wheels (4 axles)
    const wheelGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.72, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const axleZs = [4.2, 1.6, -1.6, -4.4];
    for (const az of axleZs) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(wheelGeo, tireMat);
        wheel.position.set(side * 1.9, 1.3, az);
        wheel.castShadow = true;
        root.add(wheel);
      }
    }

    // 4 deployed hydraulic outrigger stabilizer legs
    const legGeo = new THREE.BoxGeometry(2.2, 0.35, 0.45);
    const footGeo = new THREE.CylinderGeometry(0.55, 0.65, 0.25, 8);
    for (const sz of [-3.5, 2.6]) {
      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(legGeo, steelMat);
        arm.position.set(sx * 2.5, 1.45, sz);
        arm.rotation.z = -sx * 0.22;
        root.add(arm);

        const foot = new THREE.Mesh(footGeo, steelMat);
        foot.position.set(sx * 3.55, 0.92, sz);
        root.add(foot);
      }
    }

    // Rotating Turntable Pedestal
    const yawGroup = new THREE.Group();
    yawGroup.position.set(0, 2.35, -1.5);
    root.add(yawGroup);

    const turntable = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.6, 0.8, 12),
      oliveArmorMat
    );
    turntable.position.y = 0.4;
    turntable.castShadow = true;
    yawGroup.add(turntable);

    // Elevating 4-Canister Launcher Cradle
    const pitchGroup = new THREE.Group();
    pitchGroup.position.set(0, 1.4, 0);
    yawGroup.add(pitchGroup);

    const boomFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 1.1, 6.2),
      oliveArmorMat
    );
    boomFrame.position.set(0, 0.2, 0.2);
    boomFrame.castShadow = true;
    pitchGroup.add(boomFrame);

    // Hydraulic piston strut
    const piston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 3.2, 8),
      steelMat
    );
    piston.position.set(0, -0.55, 1.6);
    piston.rotation.x = Math.PI / 4;
    pitchGroup.add(piston);

    // 4 Ribbed Missile Launch Canisters + Blast Deflector Shields + Nose Cones
    const canisterGeo = new THREE.BoxGeometry(1.05, 1.05, 7.6);
    const collarGeo = new THREE.BoxGeometry(1.18, 1.18, 0.28);
    const tipGeo = new THREE.ConeGeometry(0.4, 0.95, 10);
    tipGeo.rotateX(Math.PI / 2);

    const tubeTips: THREE.Mesh[] = [];
    const offsets: [number, number][] = [
      [-1.15, 1.45],
      [1.15, 1.45],
      [-1.15, 0.25],
      [1.15, 0.25],
    ];

    for (const [ox, oy] of offsets) {
      const can = new THREE.Mesh(canisterGeo, canisterMat);
      can.position.set(ox, oy, 0.4);
      can.castShadow = true;
      pitchGroup.add(can);

      // Ribbed structural collars
      for (const cz of [-2.4, 0.2, 3.0]) {
        const collar = new THREE.Mesh(collarGeo, steelMat);
        collar.position.set(ox, oy, cz);
        pitchGroup.add(collar);
      }

      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x220000,
        metalness: 0.4,
        roughness: 0.3,
      });
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.set(ox, oy, 4.45);
      pitchGroup.add(tip);
      tubeTips.push(tip);
    }

    // Separate Towed Fire-Control Tracking Radar Trailer
    const radarTrailer = new THREE.Group();
    radarTrailer.position.set(12, 0.8, 6);
    root.add(radarTrailer);

    const trailerBase = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.1, 6.2),
      oliveArmorMat
    );
    trailerBase.position.y = 0.8;
    trailerBase.castShadow = true;
    radarTrailer.add(trailerBase);

    const shelterBox = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.2, 3.2),
      oliveArmorMat
    );
    shelterBox.position.set(0, 2.2, -1.0);
    shelterBox.castShadow = true;
    radarTrailer.add(shelterBox);

    const radarYawGroup = new THREE.Group();
    radarYawGroup.position.set(0, 3.5, 1.2);
    radarTrailer.add(radarYawGroup);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.65, 1.6, 8),
      steelMat
    );
    mast.position.y = 0.8;
    radarYawGroup.add(mast);

    const radarPitchGroup = new THREE.Group();
    radarPitchGroup.position.y = 1.8;
    radarYawGroup.add(radarPitchGroup);

    // Phased-array octagonal tracking radar face (points +Z)
    const arrayHousing = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.5, 0.75),
      oliveArmorMat
    );
    arrayHousing.castShadow = true;
    radarPitchGroup.add(arrayHousing);

    const arrayFace = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.16, 8),
      new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        roughness: 0.35,
        metalness: 0.55,
      })
    );
    arrayFace.rotation.x = Math.PI / 2;
    arrayFace.position.z = 0.4;
    radarPitchGroup.add(arrayFace);

    // Translucent Radar Lock Tracking Beam Cone extending along +Z
    const beamGeo = new THREE.ConeGeometry(16, 1, 16, 1, true);
    // Point tip at origin (0,0,0) and expand along +Z
    beamGeo.translate(0, -0.5, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trackingBeam = new THREE.Mesh(beamGeo, beamMat);
    trackingBeam.position.z = 0.5;
    trackingBeam.visible = false;
    radarPitchGroup.add(trackingBeam);

    // Operator Fire-Control Console Booth
    const consoleBooth = new THREE.Group();
    consoleBooth.position.set(10, 0.8, 11);
    root.add(consoleBooth);

    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 1.4), steelMat);
    desk.position.y = 0.65;
    desk.castShadow = true;
    consoleBooth.add(desk);

    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.85, 0.15),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    monitor.position.set(0, 1.55, -0.35);
    monitor.rotation.x = -0.2;
    consoleBooth.add(monitor);

    const consoleRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.7, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      })
    );
    consoleRing.rotation.x = -Math.PI / 2;
    consoleRing.position.set(0, 0.1, 0.8);
    consoleBooth.add(consoleRing);

    // Tall SAM Site Beacon Mast so player can spot SAM complexes across the city
    const beaconMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 18, 8),
      steelMat
    );
    beaconMast.position.set(-14, 9, -8);
    root.add(beaconMast);

    const siteBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    siteBeacon.position.set(-14, 18.4, -8);
    root.add(siteBeacon);

    const updateTubes = (tubes: TubeState[]) => {
      for (let i = 0; i < tubeTips.length; i++) {
        const state = tubes[i] ?? 'empty';
        const tip = tubeTips[i];
        const mat = tip.material as THREE.MeshStandardMaterial;
        if (state === 'ready') {
          tip.visible = true;
          mat.color.setHex(0xef4444);
          mat.emissive.setHex(0x220000);
        } else if (state === 'reloading') {
          tip.visible = true;
          mat.color.setHex(0xf59e0b);
          mat.emissive.setHex(0x78350f);
        } else {
          tip.visible = false;
        }
      }
    };

    const updateLockBeam = (
      lockState: LockState,
      targetWorldPos: THREE.Vector3 | null,
      isManned: boolean,
      isNearest: boolean
    ) => {
      const ringMat = consoleRing.material as THREE.MeshBasicMaterial;
      if (isManned) {
        ringMat.color.setHex(0x22c55e);
        ringMat.opacity = 0.8;
      } else if (isNearest) {
        ringMat.color.setHex(0xfbbf24);
        ringMat.opacity = 0.85;
      } else {
        ringMat.color.setHex(0x38bdf8);
        ringMat.opacity = 0.35;
      }

      if (lockState === 'none' || !targetWorldPos) {
        trackingBeam.visible = false;
        return;
      }

      const dishWorldPos = new THREE.Vector3();
      radarPitchGroup.getWorldPosition(dishWorldPos);
      const dist = dishWorldPos.distanceTo(targetWorldPos);

      trackingBeam.visible = true;
      trackingBeam.scale.set(1, 1, Math.min(1900, dist));
      const bMat = trackingBeam.material as THREE.MeshBasicMaterial;
      if (lockState === 'acquiring') {
        bMat.color.setHex(0xfbbf24);
        bMat.opacity = 0.14 + Math.sin(performance.now() * 0.02) * 0.06;
      } else {
        bMat.color.setHex(0xef4444);
        bMat.opacity = 0.22;
      }
    };

    return {
      root,
      yawGroup,
      pitchGroup,
      radarYawGroup,
      radarPitchGroup,
      trackingBeam,
      consoleRing,
      updateTubes,
      updateLockBeam,
    };
  }

  /**
   * Phalanx-inspired CIWS rotary turret with white radome, tracking pod,
   * and spinning 6-barrel Gatling gun.
   */
  createCiwsMesh(): {
    root: THREE.Group;
    yawGroup: THREE.Group;
    pitchGroup: THREE.Group;
    barrelsGroup: THREE.Group;
    muzzleFlash: THREE.Mesh;
  } {
    const root = new THREE.Group();

    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.7,
      metalness: 0.3,
    });
    const radomeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.2,
    });
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.85,
    });

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 6.8, 2.0, 10),
      baseMat
    );
    pad.position.y = 1.0;
    pad.receiveShadow = true;
    pad.castShadow = true;
    root.add(pad);

    const yawGroup = new THREE.Group();
    yawGroup.position.y = 2.0;
    root.add(yawGroup);

    const mount = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.5, 2.2, 12),
      radomeMat
    );
    mount.position.y = 1.1;
    mount.castShadow = true;
    yawGroup.add(mount);

    const dome = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.15, 1.8, 6, 12),
      radomeMat
    );
    dome.position.set(0, 3.6, -0.35);
    dome.castShadow = true;
    yawGroup.add(dome);

    const pitchGroup = new THREE.Group();
    pitchGroup.position.set(0, 2.4, 0.8);
    yawGroup.add(pitchGroup);

    const breech = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.8), gunMat);
    pitchGroup.add(breech);

    const barrelsGroup = new THREE.Group();
    barrelsGroup.position.z = 1.0;
    pitchGroup.add(barrelsGroup);

    const barrelGeo = new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6);
    barrelGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const barrel = new THREE.Mesh(barrelGeo, gunMat);
      barrel.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 1.5);
      barrelsGroup.add(barrel);
    }

    const muzzleFlashGeo = new THREE.ConeGeometry(0.55, 1.6, 8);
    muzzleFlashGeo.rotateX(Math.PI / 2);
    const muzzleFlashMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
    });
    const muzzleFlash = new THREE.Mesh(muzzleFlashGeo, muzzleFlashMat);
    muzzleFlash.position.z = 4.0;
    muzzleFlash.visible = false;
    pitchGroup.add(muzzleFlash);

    return { root, yawGroup, pitchGroup, barrelsGroup, muzzleFlash };
  }

  dispose() {
    this.interceptorTemplate.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }
}
