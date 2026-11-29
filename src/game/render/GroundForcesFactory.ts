import * as THREE from 'three';
import { SoldierStance } from '../sim/types';

export type SoldierRole =
  | 'operator'
  | 'npc_operator'
  | 'friendly'
  | 'hostile'
  | 'sniper';

export interface SoldierRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torsoGroup: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  muzzleFlash: THREE.Mesh;
}

export interface SoldierAnimState {
  isMoving: boolean;
  walkPhase: number;
  isAiming: boolean;
  stance?: SoldierStance;
  recoilTimer?: number;
  muzzleFlashTimer?: number;
  deathTimer?: number;
}

/**
 * Builds realistic articulated combat infantry, tactical SAM operators,
 * and rooftop ghillie snipers with knee/elbow joints, ballistic plate carriers,
 * FAST helmets with NVG mounts, detailed rifles, and recoil/crouch/casualty animations.
 */
export class GroundForcesFactory {
  private camoTextures: THREE.CanvasTexture[] = [];

  private createCamoTexture(
    baseHex: string,
    patchA: string,
    patchB: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 64, 64);

    let seed = 101;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = i % 2 === 0 ? patchA : patchB;
      ctx.fillRect(
        Math.floor(rand() * 58),
        Math.floor(rand() * 58),
        6 + Math.floor(rand() * 10),
        4 + Math.floor(rand() * 8)
      );
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.camoTextures.push(tex);
    return tex;
  }

  createSoldier(role: SoldierRole): SoldierRig {
    const root = new THREE.Group();

    const camoTex =
      role === 'operator'
        ? this.createCamoTexture('#1e3a8a', '#1d4ed8', '#0f172a')
        : role === 'npc_operator'
          ? this.createCamoTexture('#115e59', '#0f766e', '#134e4a')
          : role === 'sniper'
            ? this.createCamoTexture('#365314', '#4d7c0f', '#3f3f46')
            : role === 'friendly'
              ? this.createCamoTexture('#3f6212', '#365314', '#713f12')
              : this.createCamoTexture('#572424', '#7f1d1d', '#27272a');

    const vestColor =
      role === 'operator'
        ? 0x0f172a
        : role === 'npc_operator'
          ? 0x1e293b
          : role === 'sniper'
            ? 0x292524
            : role === 'friendly'
              ? 0x3b4228
              : 0x27272a;

    const helmetColor =
      role === 'operator'
        ? 0x1d4ed8
        : role === 'npc_operator'
          ? 0xd97706
          : role === 'sniper'
            ? 0x3f6212
            : role === 'friendly'
              ? 0x4d7c0f
              : 0x7f1d1d;

    const uniformMat = new THREE.MeshStandardMaterial({
      map: camoTex,
      roughness: 0.82,
      metalness: 0.08,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: vestColor,
      roughness: 0.65,
      metalness: 0.22,
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: helmetColor,
      roughness: 0.5,
      metalness: 0.25,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.85,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xd6a582,
      roughness: 0.72,
    });
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.36,
      metalness: 0.84,
    });

    const scale = role === 'operator' ? 1.55 : role === 'sniper' ? 1.52 : 1.48;
    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(scale);
    root.add(bodyGroup);

    // Pelvis / Belt
    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.24, 10),
      vestMat
    );
    pelvis.position.y = 0.96;
    pelvis.castShadow = true;
    bodyGroup.add(pelvis);

    // Articulated Upper + Lower Legs with Kneepads & Boots
    const upperLegGeo = new THREE.CylinderGeometry(0.125, 0.105, 0.46, 8);
    upperLegGeo.translate(0, -0.23, 0);
    const lowerLegGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.44, 8);
    lowerLegGeo.translate(0, -0.22, 0);
    const bootGeo = new THREE.BoxGeometry(0.18, 0.14, 0.3);
    const kneePadGeo = new THREE.BoxGeometry(0.16, 0.14, 0.1);

    const buildLeg = (xOff: number) => {
      const hip = new THREE.Group();
      hip.position.set(xOff, 0.92, 0);
      const thigh = new THREE.Mesh(upperLegGeo, uniformMat);
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.45, 0);
      hip.add(knee);

      const shin = new THREE.Mesh(lowerLegGeo, uniformMat);
      shin.castShadow = true;
      knee.add(shin);

      const pad = new THREE.Mesh(kneePadGeo, vestMat);
      pad.position.set(0, -0.02, 0.09);
      knee.add(pad);

      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(0, -0.41, 0.05);
      boot.castShadow = true;
      knee.add(boot);

      return { hip, knee };
    };

    const leftL = buildLeg(-0.16);
    const rightL = buildLeg(0.16);
    bodyGroup.add(leftL.hip, rightL.hip);

    // Articulated Upper Torso Group (allows aiming twist & recoil kick)
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 1.05;
    bodyGroup.add(torsoGroup);

    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.23, 0.72, 10),
      uniformMat
    );
    chest.position.y = 0.36;
    chest.scale.set(1.15, 1, 0.78);
    chest.castShadow = true;
    torsoGroup.add(chest);

    // Ballistic Plate Carrier + Mag Pouches
    const carrier = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.58, 0.42),
      vestMat
    );
    carrier.position.set(0, 0.38, 0.01);
    carrier.castShadow = true;
    torsoGroup.add(carrier);

    for (const px of [-0.14, 0, 0.14]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.08), vestMat);
      pouch.position.set(px, 0.24, 0.24);
      torsoGroup.add(pouch);
    }

    // Neck + Balaclava + Head + FAST Ballistic Helmet & NVG Visor
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skinMat);
    head.position.y = 0.92;
    torsoGroup.add(head);

    const balaclava = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.18, 0.18, 10),
      vestMat
    );
    balaclava.position.set(0, 0.85, 0.02);
    torsoGroup.add(balaclava);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat
    );
    helmet.position.y = 0.96;
    helmet.castShadow = true;
    torsoGroup.add(helmet);

    const goggles = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.09, 0.12),
      new THREE.MeshStandardMaterial({
        color: role === 'hostile' ? 0xef4444 : 0x38bdf8,
        emissive: role === 'hostile' ? 0x450a0a : 0x082f49,
        metalness: 0.8,
        roughness: 0.2,
      })
    );
    goggles.position.set(0, 0.96, 0.18);
    torsoGroup.add(goggles);

    if (role === 'sniper') {
      // Ghillie hood/cape over shoulders
      const hood = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.55, 8),
        uniformMat
      );
      hood.position.set(0, 0.86, -0.06);
      torsoGroup.add(hood);
    }

    // Articulated Arms + Shoulder Pauldrons
    const armGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.66, 8);
    armGeo.translate(0, -0.3, 0);
    const pauldronGeo = new THREE.SphereGeometry(0.13, 8, 6);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.35, 0.66, 0);
    leftArm.add(new THREE.Mesh(pauldronGeo, vestMat));
    leftArm.add(new THREE.Mesh(armGeo, uniformMat));
    torsoGroup.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.35, 0.66, 0);
    rightArm.add(new THREE.Mesh(pauldronGeo, vestMat));
    rightArm.add(new THREE.Mesh(armGeo, uniformMat));
    torsoGroup.add(rightArm);

    // Detailed Assault Rifle / Sniper Long Rifle attached to right arm
    const rifleGroup = new THREE.Group();
    rifleGroup.position.set(-0.08, -0.44, 0.34);
    rifleGroup.rotation.x = Math.PI / 2 - 0.08;

    const isSniper = role === 'sniper';
    const barrelLen = isSniper ? 1.45 : 0.92;
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.14, 0.55),
      gunMat
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.03, barrelLen, 8),
      gunMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, barrelLen * 0.45);
    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.22, 0.09),
      gunMat
    );
    mag.position.set(0, -0.14, 0.06);
    mag.rotation.x = 0.2;
    const scope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, isSniper ? 0.36 : 0.18, 8),
      gunMat
    );
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.11, 0.05);
    rifleGroup.add(receiver, barrel, mag, scope);
    rightArm.add(rifleGroup);

    // Muzzle Flash
    const muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.95,
      })
    );
    muzzleFlash.scale.set(0.75, 0.75, 1.8);
    muzzleFlash.position.set(0.22, 1.45, isSniper ? 1.45 : 1.08);
    muzzleFlash.visible = false;
    bodyGroup.add(muzzleFlash);

    if (role === 'operator') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.22), vestMat);
      pack.position.set(0, 0.42, -0.3);
      torsoGroup.add(pack);

      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.03, 0.85, 6),
        gunMat
      );
      antenna.position.set(-0.15, 0.98, -0.32);
      torsoGroup.add(antenna);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      beacon.position.set(-0.15, 1.42, -0.32);
      torsoGroup.add(beacon);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.35, 24),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      root.add(ring);
    }

    return {
      root,
      bodyGroup,
      torsoGroup,
      leftLeg: leftL.hip,
      leftKnee: leftL.knee,
      rightLeg: rightL.hip,
      rightKnee: rightL.knee,
      leftArm,
      rightArm,
      muzzleFlash,
    };
  }

  animateSoldier(
    rig: SoldierRig,
    isMoving: boolean,
    walkPhase: number,
    isAiming = false,
    extra?: Partial<SoldierAnimState>
  ) {
    const stance = extra?.stance ?? 'standing';
    const recoil = Math.max(0, extra?.recoilTimer ?? 0);
    const flash = Math.max(0, extra?.muzzleFlashTimer ?? 0);

    rig.muzzleFlash.visible = flash > 0;
    if (flash > 0) {
      rig.muzzleFlash.scale.setScalar(0.8 + Math.random() * 0.65);
    }

    // Casualty collapse animation
    if (stance === 'dead') {
      const deathTimer = extra?.deathTimer ?? 0;
      const fallProgress = Math.min(1, (4.0 - deathTimer) * 2.8);
      rig.bodyGroup.rotation.x = -fallProgress * (Math.PI * 0.46);
      rig.bodyGroup.position.y = -fallProgress * 0.45;
      rig.leftLeg.rotation.x = 0.2;
      rig.rightLeg.rotation.x = -0.15;
      rig.leftArm.rotation.x = -0.4;
      rig.rightArm.rotation.x = -0.6;
      return;
    }

    rig.bodyGroup.rotation.x = 0;

    if (isMoving) {
      const swing = Math.sin(walkPhase) * 0.68;
      const leftKneeBend = Math.max(0, -Math.cos(walkPhase)) * 0.65;
      const rightKneeBend = Math.max(0, Math.cos(walkPhase)) * 0.65;

      rig.bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.08;
      rig.torsoGroup.rotation.x = 0.1;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftKnee.rotation.x = leftKneeBend;
      rig.rightKnee.rotation.x = rightKneeBend;
      rig.leftArm.rotation.x = isAiming ? -1.05 : -swing * 0.5;
      rig.rightArm.rotation.x = isAiming ? -1.2 : swing * 0.4;
    } else if (stance === 'crouching') {
      // Tactical kneeling cover stance
      rig.bodyGroup.position.y = -0.38;
      rig.torsoGroup.rotation.x = 0.14 - recoil * 0.65;
      rig.leftLeg.rotation.x = -0.95;
      rig.leftKnee.rotation.x = 1.25;
      rig.rightLeg.rotation.x = 0.35;
      rig.rightKnee.rotation.x = 1.35;
      rig.leftArm.rotation.x = -1.05 - recoil * 0.45;
      rig.rightArm.rotation.x = -1.28 - recoil * 0.55;
      rig.muzzleFlash.position.y = 1.22;
    } else {
      rig.bodyGroup.position.y = 0;
      rig.torsoGroup.rotation.x = -recoil * 0.6;
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      rig.leftKnee.rotation.x = 0;
      rig.rightKnee.rotation.x = 0;
      rig.leftArm.rotation.x = isAiming ? -1.02 - recoil * 0.4 : -0.15;
      rig.rightArm.rotation.x = isAiming ? -1.26 - recoil * 0.5 : -0.45;
      rig.muzzleFlash.position.y = 1.45;
    }
  }

  dispose() {
    for (const t of this.camoTextures) {
      t.dispose();
    }
    this.camoTextures = [];
  }
}
