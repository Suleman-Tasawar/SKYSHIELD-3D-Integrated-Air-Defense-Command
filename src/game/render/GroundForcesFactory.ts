import * as THREE from 'three';

export type SoldierRole = 'operator' | 'npc_operator' | 'friendly' | 'hostile';

export interface SoldierRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  muzzleFlash: THREE.Mesh;
}

export class GroundForcesFactory {
  createSoldier(role: SoldierRole): SoldierRig {
    const root = new THREE.Group();

    const uniformColor =
      role === 'operator'
        ? 0x2563eb
        : role === 'npc_operator'
          ? 0x0d9488
          : role === 'friendly'
            ? 0x3f6212
            : 0x7f1d1d;
    const vestColor =
      role === 'operator'
        ? 0x0f172a
        : role === 'npc_operator'
          ? 0x134e4a
          : role === 'friendly'
            ? 0x365314
            : 0x450a0a;
    const helmetColor =
      role === 'operator'
        ? 0x1d4ed8
        : role === 'npc_operator'
          ? 0xf59e0b
          : role === 'friendly'
            ? 0x4d7c0f
            : 0x991b1b;

    const uniformMat = new THREE.MeshStandardMaterial({
      color: uniformColor,
      roughness: 0.78,
      metalness: 0.1,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: vestColor,
      roughness: 0.65,
      metalness: 0.25,
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: helmetColor,
      roughness: 0.55,
      metalness: 0.3,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xd6a582,
      roughness: 0.7,
    });
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.4,
      metalness: 0.8,
    });

    // Scale slightly larger than 1:1 (~2.6m tall) for crisp readability in 3D view
    const scale = role === 'operator' ? 1.55 : 1.45;
    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(scale);
    root.add(bodyGroup);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.28, 0.9, 0.28);
    legGeo.translate(0, -0.45, 0);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.18, 0.9, 0);
    const lLegMesh = new THREE.Mesh(legGeo, uniformMat);
    lLegMesh.castShadow = true;
    leftLeg.add(lLegMesh);
    bodyGroup.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.18, 0.9, 0);
    const rLegMesh = new THREE.Mesh(legGeo, uniformMat);
    rLegMesh.castShadow = true;
    rightLeg.add(rLegMesh);
    bodyGroup.add(rightLeg);

    // Torso & tactical vest
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.95, 0.4), vestMat);
    torso.position.y = 1.38;
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Head + helmet
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), skinMat);
    head.position.y = 2.08;
    bodyGroup.add(head);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat
    );
    helmet.position.y = 2.12;
    helmet.castShadow = true;
    bodyGroup.add(helmet);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.22, 0.78, 0.22);
    armGeo.translate(0, -0.35, 0);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.46, 1.78, 0);
    leftArm.add(new THREE.Mesh(armGeo, uniformMat));
    bodyGroup.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.46, 1.78, 0);
    rightArm.add(new THREE.Mesh(armGeo, uniformMat));
    bodyGroup.add(rightArm);

    // Rifle / Carbine held forward along +Z
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.95), gunMat);
    rifle.position.set(0.05, -0.42, 0.42);
    rifle.rotation.x = Math.PI / 2 - 0.1;
    rightArm.add(rifle);

    const muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    muzzleFlash.position.set(0.25, 1.4, 1.05);
    muzzleFlash.visible = false;
    bodyGroup.add(muzzleFlash);

    if (role === 'operator') {
      // Tactical comms radio pack & antenna for playable SAM Operator
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.24), vestMat);
      pack.position.set(0, 1.42, -0.32);
      bodyGroup.add(pack);

      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.03, 0.9, 6),
        gunMat
      );
      antenna.position.set(-0.16, 2.05, -0.34);
      bodyGroup.add(antenna);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      beacon.position.set(-0.16, 2.52, -0.34);
      bodyGroup.add(beacon);

      // Subtle ground ring around playable operator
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
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      muzzleFlash,
    };
  }

  animateSoldier(rig: SoldierRig, isMoving: boolean, walkPhase: number, isAiming = false) {
    if (isMoving) {
      const swing = Math.sin(walkPhase) * 0.65;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.55;
      rig.rightArm.rotation.x = isAiming ? -1.15 : swing * 0.45;
    } else {
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      rig.leftArm.rotation.x = isAiming ? -0.9 : 0;
      rig.rightArm.rotation.x = isAiming ? -1.25 : -0.35;
    }
  }
}
