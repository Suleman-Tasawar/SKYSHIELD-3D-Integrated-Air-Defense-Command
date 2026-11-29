import * as THREE from 'three';
import { ThreatType } from '../sim/types';

export type AircraftVisualType = ThreatType | 'friendly_fighter';

/**
 * Builds realistic procedural 3D aircraft meshes with lathed aerodynamic fuselages,
 * panel-line/camo hull textures, glazed cockpits with pilot silhouettes, underwing ordnance,
 * and afterburner nozzles. Oriented with nose along +Z, dorsal up +Y, starboard +X.
 */
export class AircraftMeshFactory {
  private templates = new Map<AircraftVisualType, THREE.Group>();
  private textures: THREE.CanvasTexture[] = [];

  constructor() {
    this.templates.set('fighter', this.buildFighter(false));
    this.templates.set('friendly_fighter', this.buildFighter(true));
    this.templates.set('bomber', this.buildBomber());
    this.templates.set('stealth', this.buildStealthWing());
    this.templates.set('drone', this.buildDrone());
    this.templates.set('cruise_missile', this.buildCruiseMissile());
  }

  createInstance(type: AircraftVisualType): THREE.Group {
    const template = this.templates.get(type);
    if (!template) {
      throw new Error(`Unknown aircraft type: ${type}`);
    }
    const clone = template.clone();
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return clone;
  }

  createFriendlyJetInstance(): THREE.Group {
    return this.createInstance('friendly_fighter');
  }

  /**
   * Produces a charred, battle-damaged wreckage clone with independent materials
   * so scorching never affects living aircraft.
   */
  createScorchedWreckage(sourceMesh: THREE.Group): THREE.Group {
    const wreck = sourceMesh.clone();
    const charredMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.92,
      metalness: 0.25,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      emissive: 0xc2410c,
      emissiveIntensity: 0.55,
      roughness: 0.85,
    });

    wreck.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.userData.isAfterburner || child.userData.isStrobe) {
          child.visible = false;
          return;
        }
        child.material = Math.random() < 0.22 ? emberMat : charredMat;
        child.castShadow = true;
        child.receiveShadow = true;
        // Slight battle-damage warp on wings/fins
        if (Math.random() < 0.25) {
          child.rotation.z += (Math.random() - 0.5) * 0.35;
        }
      }
    });
    return wreck;
  }

  private createPanelTexture(
    baseHex: string,
    camoHex: string,
    accentHex: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle tactical splinter camo patches
    ctx.fillStyle = camoHex;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.lineTo(130, 10);
    ctx.lineTo(170, 95);
    ctx.lineTo(25, 130);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(110, 145);
    ctx.lineTo(256, 110);
    ctx.lineTo(256, 220);
    ctx.lineTo(145, 240);
    ctx.closePath();
    ctx.fill();

    // Aircraft panel seams & rivets
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    for (let i = 16; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }

    // Accent squadron stripe
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 122, 256, 8);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return tex;
  }

  private buildLathedFuselage(
    profile: [number, number][],
    radialSegs = 20
  ): THREE.BufferGeometry {
    // LatheGeometry revolves around Y; convert (z, radius) -> (radius, z), then rotateX(PI/2)
    const pts = profile.map(([z, r]) => new THREE.Vector2(Math.max(0.01, r), z));
    const geo = new THREE.LatheGeometry(pts, radialSegs);
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  private buildFighter(isFriendly: boolean): THREE.Group {
    const group = new THREE.Group();

    const hullTex = this.createPanelTexture(
      isFriendly ? '#64748b' : '#4b5563',
      isFriendly ? '#334155' : '#292524',
      isFriendly ? '#0ea5e9' : '#b91c1c'
    );

    const hullMat = new THREE.MeshStandardMaterial({
      map: hullTex,
      metalness: 0.68,
      roughness: 0.28,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: isFriendly ? 0x1e293b : 0x18181b,
      metalness: 0.78,
      roughness: 0.3,
    });
    const radomeMat = new THREE.MeshStandardMaterial({
      color: isFriendly ? 0x475569 : 0x27272a,
      metalness: 0.35,
      roughness: 0.45,
    });
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: isFriendly ? 0x38bdf8 : 0xf59e0b,
      emissive: isFriendly ? 0x0c4a6e : 0x451a03,
      emissiveIntensity: 0.35,
      metalness: 0.2,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
    });

    // Smoothly contoured supersonic fighter fuselage along Z (-5.8 to +9.8)
    const fuselageGeo = this.buildLathedFuselage([
      [-5.8, 0.78],
      [-4.2, 0.96],
      [-1.0, 1.04],
      [2.8, 0.96],
      [5.4, 0.72],
      [7.6, 0.45],
      [9.6, 0.06],
    ]);
    const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
    fuselage.scale.set(1.38, 0.82, 1.0);
    group.add(fuselage);

    // Dielectric nose radome + pitot probe
    const noseGeo = new THREE.ConeGeometry(0.45, 2.4, 16);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, radomeMat);
    nose.position.set(0, -0.02, 8.7);
    nose.scale.set(1.2, 0.82, 1);
    group.add(nose);

    const pitot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.04, 1.3, 6),
      darkTrimMat
    );
    pitot.rotation.x = Math.PI / 2;
    pitot.position.set(0, -0.02, 10.35);
    group.add(pitot);

    // Cockpit tub + pilot ejection seat & helmet inside glazed bubble canopy
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.5), darkTrimMat);
    seat.position.set(0, 0.6, 2.7);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({
        color: isFriendly ? 0xf8fafc : 0x111827,
        roughness: 0.25,
        metalness: 0.5,
      })
    );
    helmet.position.set(0, 1.05, 2.78);
    group.add(seat, helmet);

    const canopyGeo = new THREE.SphereGeometry(0.7, 18, 12);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.scale.set(0.76, 0.65, 3.15);
    canopy.position.set(0, 0.68, 3.15);
    group.add(canopy);

    // Blended Leading-Edge Root Extensions (LERX)
    const lerxShape = new THREE.Shape();
    lerxShape.moveTo(0.65, 4.6);
    lerxShape.lineTo(1.75, 2.1);
    lerxShape.lineTo(1.75, 0.5);
    lerxShape.lineTo(0.65, 0.5);
    lerxShape.closePath();
    const lerxGeo = new THREE.ExtrudeGeometry(lerxShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
    });
    lerxGeo.rotateX(-Math.PI / 2);
    const rightLerx = new THREE.Mesh(lerxGeo, hullMat);
    rightLerx.position.y = 0.05;
    group.add(rightLerx);
    const leftLerx = rightLerx.clone();
    leftLerx.scale.x = -1;
    group.add(leftLerx);

    // Swept Airfoil Main Wings + Wingtip Missile Rails + AIM-9 Sidewinders
    const wingShape = new THREE.Shape();
    wingShape.moveTo(1.1, 2.1);
    wingShape.lineTo(6.9, -2.2);
    wingShape.lineTo(6.9, -3.5);
    wingShape.lineTo(1.1, -3.2);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    wingGeo.rotateX(-Math.PI / 2);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    rightWing.position.y = -0.08;
    group.add(rightWing);
    const leftWing = rightWing.clone();
    leftWing.scale.x = -1;
    group.add(leftWing);

    // Underwing Pylons & Air-to-Air Missiles
    const railGeo = new THREE.BoxGeometry(0.14, 0.16, 2.6);
    const mslBodyGeo = new THREE.CylinderGeometry(0.085, 0.085, 2.5, 8);
    mslBodyGeo.rotateX(Math.PI / 2);
    const mslMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.4,
    });

    for (const side of [-1, 1]) {
      const tipRail = new THREE.Mesh(railGeo, darkTrimMat);
      tipRail.position.set(side * 6.92, -0.02, -2.7);
      group.add(tipRail);

      const tipMsl = new THREE.Mesh(mslBodyGeo, mslMat);
      tipMsl.position.set(side * 6.92, -0.14, -2.45);
      group.add(tipMsl);

      const innerPylon = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.38, 1.5),
        darkTrimMat
      );
      innerPylon.position.set(side * 3.5, -0.28, -1.2);
      group.add(innerPylon);

      const innerMsl = new THREE.Mesh(mslBodyGeo, mslMat);
      innerMsl.position.set(side * 3.5, -0.5, -1.0);
      group.add(innerMsl);
    }

    // Horizontal Stabilators
    const stabShape = new THREE.Shape();
    stabShape.moveTo(0.85, -3.9);
    stabShape.lineTo(3.6, -5.9);
    stabShape.lineTo(3.6, -6.7);
    stabShape.lineTo(0.85, -5.8);
    stabShape.closePath();
    const stabGeo = new THREE.ExtrudeGeometry(stabShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.04,
    });
    stabGeo.rotateX(-Math.PI / 2);
    const rightStab = new THREE.Mesh(stabGeo, darkTrimMat);
    group.add(rightStab);
    const leftStab = rightStab.clone();
    leftStab.scale.x = -1;
    group.add(leftStab);

    // Canted Twin Vertical Tails with Rudders
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(1.75, 2.55);
    finShape.lineTo(3.0, 2.55);
    finShape.lineTo(2.55, 0);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
    });
    finGeo.rotateY(Math.PI / 2);

    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(finGeo, hullMat);
      fin.position.set(side * 1.1, 0.24, -3.5);
      fin.rotation.z = -side * 0.28;
      group.add(fin);
    }

    // Angled Supersonic Air Intakes + Twin Variable Exhaust Nozzles + Afterburners
    const intakeGeo = new THREE.BoxGeometry(0.72, 0.62, 4.0);
    const nozzleGeo = new THREE.CylinderGeometry(0.38, 0.5, 1.5, 14);
    nozzleGeo.rotateX(Math.PI / 2);
    const flameGeo = new THREE.ConeGeometry(0.35, 3.6, 12);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: isFriendly ? 0x38bdf8 : 0xfb923c,
      transparent: true,
      opacity: 0.88,
    });

    for (const side of [-1, 1]) {
      const intake = new THREE.Mesh(intakeGeo, darkTrimMat);
      intake.position.set(side * 1.05, -0.22, 1.9);
      intake.rotation.y = side * 0.04;
      group.add(intake);

      const nozzle = new THREE.Mesh(nozzleGeo, darkTrimMat);
      nozzle.position.set(side * 0.54, -0.05, -6.1);
      group.add(nozzle);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(side * 0.54, -0.05, -8.1);
      flame.userData.isAfterburner = true;
      group.add(flame);
    }

    this.addWingtipStrobes(group, 6.95, 0.04, -3.0);
    return group;
  }

  private buildBomber(): THREE.Group {
    const group = new THREE.Group();

    const hullTex = this.createPanelTexture('#334155', '#1e293b', '#991b1b');
    const hullMat = new THREE.MeshStandardMaterial({
      map: hullTex,
      metalness: 0.58,
      roughness: 0.38,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.72,
      roughness: 0.32,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      metalness: 0.35,
      roughness: 0.1,
      clearcoat: 1.0,
    });

    // Smooth lathed strategic supersonic bomber fuselage (-12.5 to +16)
    const fuselageGeo = this.buildLathedFuselage([
      [-12.5, 0.9],
      [-8.0, 1.45],
      [0.0, 1.65],
      [7.5, 1.5],
      [12.0, 1.05],
      [15.8, 0.1],
    ], 22);
    const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
    fuselage.scale.set(1.2, 0.95, 1);
    group.add(fuselage);

    // Dorsal avionics spine
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 15.0), accentMat);
    spine.position.set(0, 1.45, 0.5);
    group.add(spine);

    // Glazed flight deck windows
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 2.0), glassMat);
    cockpit.position.set(0, 1.05, 10.6);
    cockpit.rotation.x = 0.25;
    group.add(cockpit);

    // Swept high-aspect bomber wings with fairings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(1.3, 4.6);
    wingShape.lineTo(17.2, -5.4);
    wingShape.lineTo(17.2, -7.6);
    wingShape.lineTo(1.3, -2.6);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.12,
      bevelSegments: 2,
    });
    wingGeo.rotateX(-Math.PI / 2);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    rightWing.position.y = -0.25;
    group.add(rightWing);
    const leftWing = rightWing.clone();
    leftWing.scale.x = -1;
    group.add(leftWing);

    // 4 underwing turbofan pods with struts & glowing exhausts
    const podGeo = new THREE.CylinderGeometry(0.65, 0.55, 5.6, 14);
    podGeo.rotateX(Math.PI / 2);
    const pylonGeo = new THREE.BoxGeometry(0.28, 1.0, 2.4);
    const flameGeo = new THREE.ConeGeometry(0.45, 3.8, 10);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.85,
    });

    for (const xOffset of [-9.2, -4.8, 4.8, 9.2]) {
      const pz = Math.abs(xOffset) > 6 ? -2.6 : -0.6;
      const pylon = new THREE.Mesh(pylonGeo, accentMat);
      pylon.position.set(xOffset, -0.55, pz);
      group.add(pylon);

      const pod = new THREE.Mesh(podGeo, accentMat);
      pod.position.set(xOffset, -1.12, pz);
      group.add(pod);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(xOffset, -1.12, pz - 4.3);
      flame.userData.isAfterburner = true;
      group.add(flame);
    }

    // Swept tailplane & tall vertical fin
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0.6, -7.8);
    tailShape.lineTo(6.6, -11.4);
    tailShape.lineTo(6.6, -12.6);
    tailShape.lineTo(0.6, -11.0);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.05,
    });
    tailGeo.rotateX(-Math.PI / 2);
    const rightTail = new THREE.Mesh(tailGeo, accentMat);
    rightTail.position.y = 0.7;
    group.add(rightTail);
    const leftTail = rightTail.clone();
    leftTail.scale.x = -1;
    group.add(leftTail);

    const vFinShape = new THREE.Shape();
    vFinShape.moveTo(0, 0);
    vFinShape.lineTo(3.4, 5.8);
    vFinShape.lineTo(5.6, 5.8);
    vFinShape.lineTo(4.8, 0);
    vFinShape.closePath();
    const vFinGeo = new THREE.ExtrudeGeometry(vFinShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
    });
    vFinGeo.rotateY(Math.PI / 2);
    const vFin = new THREE.Mesh(vFinGeo, hullMat);
    vFin.position.set(-0.13, 0.9, -7.0);
    group.add(vFin);

    this.addWingtipStrobes(group, 17.2, -0.1, -6.5);
    return group;
  }

  private buildStealthWing(): THREE.Group {
    const group = new THREE.Group();

    const ramTex = this.createPanelTexture('#0f172a', '#1e293b', '#334155');
    const ramMat = new THREE.MeshStandardMaterial({
      map: ramTex,
      metalness: 0.42,
      roughness: 0.62,
    });
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      emissive: 0x451a03,
      metalness: 0.85,
      roughness: 0.12,
      clearcoat: 1.0,
    });

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 6.6);
    wingShape.lineTo(13.2, -2.5);
    wingShape.lineTo(13.2, -4.3);
    wingShape.lineTo(7.8, -1.9);
    wingShape.lineTo(4.2, -4.8);
    wingShape.lineTo(0, -2.2);
    wingShape.lineTo(-4.2, -4.8);
    wingShape.lineTo(-7.8, -1.9);
    wingShape.lineTo(-13.2, -4.3);
    wingShape.lineTo(-13.2, -2.5);
    wingShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.34,
      bevelSegments: 2,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, ramMat);
    group.add(body);

    const ridge = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 10), ramMat);
    ridge.scale.set(1.15, 0.48, 2.9);
    ridge.position.set(0, 0.48, 1.3);
    group.add(ridge);

    const slit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 0.72), canopyMat);
    slit.position.set(0, 0.96, 3.6);
    slit.rotation.x = 0.22;
    group.add(slit);

    const podGeo = new THREE.BoxGeometry(1.15, 0.42, 3.4);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, ramMat);
      pod.position.set(side * 2.5, 0.74, 0.3);
      group.add(pod);
    }

    return group;
  }

  private buildDrone(): THREE.Group {
    const group = new THREE.Group();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.48,
      roughness: 0.42,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.65,
      roughness: 0.35,
    });

    const bodyGeo = this.buildLathedFuselage([
      [-3.5, 0.22],
      [-1.0, 0.38],
      [1.8, 0.42],
      [3.4, 0.56],
      [4.7, 0.08],
    ], 14);
    const body = new THREE.Mesh(bodyGeo, hullMat);
    body.scale.set(1.0, 0.85, 1.0);
    group.add(body);

    // EO/IR targeting sensor ball with glass lens
    const turret = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), darkMat);
    turret.position.set(0, -0.48, 2.7);
    group.add(turret);

    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    lens.position.set(0, -0.52, 2.95);
    group.add(lens);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.25, 0.7);
    wingShape.lineTo(7.8, -0.45);
    wingShape.lineTo(7.8, -1.05);
    wingShape.lineTo(0.25, -0.62);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.03,
    });
    wingGeo.rotateX(-Math.PI / 2);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    group.add(rightWing);
    const leftWing = rightWing.clone();
    leftWing.scale.x = -1;
    group.add(leftWing);

    // Underwing munitions pylons
    for (const side of [-1, 1]) {
      const msl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8),
        darkMat
      );
      msl.rotation.x = Math.PI / 2;
      msl.position.set(side * 2.2, -0.25, 0.1);
      group.add(msl);
    }

    const tailGeo = new THREE.BoxGeometry(0.1, 2.1, 0.72);
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeo, darkMat);
      tail.position.set(side * 0.72, 0.68, -2.95);
      tail.rotation.z = -side * 0.65;
      group.add(tail);
    }

    const propHub = new THREE.Group();
    propHub.position.set(0, 0, -3.7);
    propHub.userData.isPropeller = true;
    const bladeGeo = new THREE.BoxGeometry(0.14, 2.7, 0.06);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(bladeGeo, darkMat);
      blade.rotation.z = (i * Math.PI) / 3;
      propHub.add(blade);
    }
    group.add(propHub);

    this.addWingtipStrobes(group, 7.8, 0, -0.75);
    return group;
  }

  private buildCruiseMissile(): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      metalness: 0.7,
      roughness: 0.25,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      metalness: 0.5,
      roughness: 0.35,
    });

    const bodyGeo = this.buildLathedFuselage([
      [-2.8, 0.28],
      [-2.2, 0.34],
      [2.2, 0.34],
      [3.9, 0.05],
    ], 14);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.45, 12),
      bandMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.z = 1.8;
    group.add(band);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 0.8), bodyMat);
    wing.position.z = 0.2;
    group.add(wing);

    const finGeo = new THREE.BoxGeometry(0.08, 1.45, 0.75);
    const vFin = new THREE.Mesh(finGeo, bandMat);
    vFin.position.z = -2.2;
    const hFin = vFin.clone();
    hFin.rotation.z = Math.PI / 2;
    group.add(vFin, hFin);

    const flameGeo = new THREE.ConeGeometry(0.34, 2.8, 8);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.92,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.z = -3.9;
    flame.userData.isAfterburner = true;
    group.add(flame);

    return group;
  }

  private addWingtipStrobes(group: THREE.Group, xSpan: number, y: number, z: number) {
    const strobeGeo = new THREE.SphereGeometry(0.24, 6, 6);
    const portMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const stbdMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    const port = new THREE.Mesh(strobeGeo, portMat);
    port.position.set(-xSpan, y, z);
    port.userData.isStrobe = true;
    const stbd = new THREE.Mesh(strobeGeo, stbdMat);
    stbd.position.set(xSpan, y, z);
    stbd.userData.isStrobe = true;
    group.add(port, stbd);
  }

  dispose() {
    this.templates.forEach((group) => {
      group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    });
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.textures = [];
    this.templates.clear();
  }
}
