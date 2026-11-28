import * as THREE from 'three';
import { ThreatType } from '../sim/types';

/**
 * Builds detailed procedural 3D aircraft meshes oriented strictly with
 * nose pointing along +Z, dorsal up along +Y, and starboard wing along +X.
 */
export class AircraftMeshFactory {
  private templates = new Map<ThreatType, THREE.Group>();

  constructor() {
    this.templates.set('fighter', this.buildFighter());
    this.templates.set('bomber', this.buildBomber());
    this.templates.set('stealth', this.buildStealthWing());
    this.templates.set('drone', this.buildDrone());
    this.templates.set('cruise_missile', this.buildCruiseMissile());
  }

  createInstance(type: ThreatType): THREE.Group {
    const template = this.templates.get(type);
    if (!template) {
      throw new Error(`Unknown threat type: ${type}`);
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

  private buildFighter(): THREE.Group {
    const group = new THREE.Group();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      metalness: 0.65,
      roughness: 0.32,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.75,
      roughness: 0.35,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x3b2100,
      metalness: 0.9,
      roughness: 0.1,
      transparent: true,
      opacity: 0.85,
    });

    // Main fuselage along Z
    const fuselageGeo = new THREE.CylinderGeometry(0.65, 0.9, 10.5, 12);
    fuselageGeo.rotateX(Math.PI / 2);
    const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
    fuselage.scale.set(1.35, 0.85, 1);
    group.add(fuselage);

    // Sharp radome nose pointing +Z
    const noseGeo = new THREE.ConeGeometry(0.65, 4.2, 12);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, darkTrimMat);
    nose.position.set(0, -0.05, 7.35);
    nose.scale.set(1.25, 0.8, 1);
    group.add(nose);

    // Bubble canopy
    const canopyGeo = new THREE.SphereGeometry(0.7, 14, 10);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.scale.set(0.75, 0.62, 2.7);
    canopy.position.set(0, 0.58, 2.8);
    group.add(canopy);

    // Swept delta main wings (extruded along Y, mirrored in XZ plane)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.8, 2.2);
    wingShape.lineTo(6.6, -2.5);
    wingShape.lineTo(6.6, -3.6);
    wingShape.lineTo(0.8, -3.3);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    wingGeo.rotateX(-Math.PI / 2);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    rightWing.position.y = -0.1;
    group.add(rightWing);

    const leftWing = rightWing.clone();
    leftWing.scale.x = -1;
    group.add(leftWing);

    // Forward leading-edge strakes / canards
    const canardShape = new THREE.Shape();
    canardShape.moveTo(0.75, 3.8);
    canardShape.lineTo(2.7, 1.8);
    canardShape.lineTo(2.7, 1.2);
    canardShape.lineTo(0.75, 2.1);
    canardShape.closePath();

    const canardGeo = new THREE.ExtrudeGeometry(canardShape, {
      depth: 0.14,
      bevelEnabled: false,
    });
    canardGeo.rotateX(-Math.PI / 2);

    const rightCanard = new THREE.Mesh(canardGeo, darkTrimMat);
    rightCanard.position.y = 0.02;
    group.add(rightCanard);
    const leftCanard = rightCanard.clone();
    leftCanard.scale.x = -1;
    group.add(leftCanard);

    // Horizontal stabilators
    const stabShape = new THREE.Shape();
    stabShape.moveTo(0.8, -3.8);
    stabShape.lineTo(3.4, -5.8);
    stabShape.lineTo(3.4, -6.5);
    stabShape.lineTo(0.8, -5.7);
    stabShape.closePath();
    const stabGeo = new THREE.ExtrudeGeometry(stabShape, { depth: 0.14, bevelEnabled: false });
    stabGeo.rotateX(-Math.PI / 2);
    const rightStab = new THREE.Mesh(stabGeo, darkTrimMat);
    group.add(rightStab);
    const leftStab = rightStab.clone();
    leftStab.scale.x = -1;
    group.add(leftStab);

    // Canted twin vertical tails
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(1.6, 2.3);
    finShape.lineTo(2.8, 2.3);
    finShape.lineTo(2.4, 0);
    finShape.closePath();

    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: false });
    finGeo.rotateY(Math.PI / 2);

    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(finGeo, darkTrimMat);
      fin.position.set(side * 1.15, 0.2, -3.5);
      fin.rotation.z = -side * 0.26;
      group.add(fin);
    }

    // Twin air intakes + afterburners
    const intakeGeo = new THREE.BoxGeometry(0.65, 0.55, 3.4);
    const nozzleGeo = new THREE.CylinderGeometry(0.4, 0.48, 1.4, 10);
    nozzleGeo.rotateX(Math.PI / 2);
    const flameGeo = new THREE.ConeGeometry(0.36, 3.2, 10);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.85,
    });

    for (const side of [-1, 1]) {
      const intake = new THREE.Mesh(intakeGeo, darkTrimMat);
      intake.position.set(side * 0.95, -0.25, 1.8);
      group.add(intake);

      const nozzle = new THREE.Mesh(nozzleGeo, darkTrimMat);
      nozzle.position.set(side * 0.52, -0.05, -5.6);
      group.add(nozzle);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(side * 0.52, -0.05, -7.6);
      flame.userData.isAfterburner = true;
      group.add(flame);
    }

    this.addWingtipStrobes(group, 6.6, -0.05, -3.1);
    return group;
  }

  private buildBomber(): THREE.Group {
    const group = new THREE.Group();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x2d333b,
      metalness: 0.55,
      roughness: 0.42,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x161b22,
      metalness: 0.65,
      roughness: 0.35,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      metalness: 0.9,
      roughness: 0.15,
    });

    // Long strategic bomber fuselage along Z
    const fuselageGeo = new THREE.CylinderGeometry(1.3, 1.55, 21, 16);
    fuselageGeo.rotateX(Math.PI / 2);
    const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
    fuselage.scale.set(1.15, 0.95, 1);
    group.add(fuselage);

    // Pointed radome nose
    const noseGeo = new THREE.ConeGeometry(1.3, 5.8, 16);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, accentMat);
    nose.position.set(0, -0.1, 13.4);
    nose.scale.set(1.15, 0.9, 1);
    group.add(nose);

    // Flight deck windows
    const cockpitGeo = new THREE.BoxGeometry(1.7, 0.55, 1.8);
    const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
    cockpit.position.set(0, 0.95, 9.6);
    cockpit.rotation.x = 0.25;
    group.add(cockpit);

    // Swept high-aspect bomber wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(1.2, 4.5);
    wingShape.lineTo(16.5, -5.2);
    wingShape.lineTo(16.5, -7.2);
    wingShape.lineTo(1.2, -2.5);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.1,
      bevelSegments: 2,
    });
    wingGeo.rotateX(-Math.PI / 2);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    rightWing.position.y = -0.25;
    group.add(rightWing);
    const leftWing = rightWing.clone();
    leftWing.scale.x = -1;
    group.add(leftWing);

    // 4 underwing turbofan pods
    const podGeo = new THREE.CylinderGeometry(0.62, 0.54, 5.2, 12);
    podGeo.rotateX(Math.PI / 2);
    const flameGeo = new THREE.ConeGeometry(0.45, 3.6, 10);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.85,
    });

    for (const xOffset of [-8.8, -4.6, 4.6, 8.8]) {
      const pod = new THREE.Mesh(podGeo, accentMat);
      pod.position.set(xOffset, -1.05, Math.abs(xOffset) > 6 ? -2.4 : -0.6);
      group.add(pod);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(xOffset, -1.05, pod.position.z - 4.1);
      flame.userData.isAfterburner = true;
      group.add(flame);
    }

    // Swept tailplane & tall vertical fin
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0.6, -7.2);
    tailShape.lineTo(6.2, -10.8);
    tailShape.lineTo(6.2, -12.0);
    tailShape.lineTo(0.6, -10.4);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.24, bevelEnabled: false });
    tailGeo.rotateX(-Math.PI / 2);
    const rightTail = new THREE.Mesh(tailGeo, accentMat);
    rightTail.position.y = 0.6;
    group.add(rightTail);
    const leftTail = rightTail.clone();
    leftTail.scale.x = -1;
    group.add(leftTail);

    const vFinShape = new THREE.Shape();
    vFinShape.moveTo(0, 0);
    vFinShape.lineTo(3.2, 5.4);
    vFinShape.lineTo(5.4, 5.4);
    vFinShape.lineTo(4.6, 0);
    vFinShape.closePath();
    const vFinGeo = new THREE.ExtrudeGeometry(vFinShape, { depth: 0.24, bevelEnabled: false });
    vFinGeo.rotateY(Math.PI / 2);
    const vFin = new THREE.Mesh(vFinGeo, accentMat);
    vFin.position.set(-0.12, 0.8, -6.4);
    group.add(vFin);

    this.addWingtipStrobes(group, 16.5, -0.1, -6.2);
    return group;
  }

  private buildStealthWing(): THREE.Group {
    const group = new THREE.Group();

    const ramMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.35,
      roughness: 0.68,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      emissive: 0x451a03,
      metalness: 0.9,
      roughness: 0.15,
    });

    // Authentic B-2 sawtooth flying-wing planform
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 6.2); // Center nose peak
    wingShape.lineTo(12.5, -2.5); // Starboard wingtip leading
    wingShape.lineTo(12.5, -4.1); // Wingtip trailing
    wingShape.lineTo(7.4, -1.8); // Outer sawtooth notch
    wingShape.lineTo(4.0, -4.5); // Mid sawtooth peak
    wingShape.lineTo(0, -2.1); // Center tail notch
    wingShape.lineTo(-4.0, -4.5);
    wingShape.lineTo(-7.4, -1.8);
    wingShape.lineTo(-12.5, -4.1);
    wingShape.lineTo(-12.5, -2.5);
    wingShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.6,
      bevelEnabled: true,
      bevelThickness: 0.25,
      bevelSize: 0.3,
      bevelSegments: 2,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, ramMat);
    group.add(body);

    // Center dorsal fuselage fairing & cockpit slit
    const ridgeGeo = new THREE.SphereGeometry(1.8, 12, 8);
    const ridge = new THREE.Mesh(ridgeGeo, ramMat);
    ridge.scale.set(1.1, 0.48, 2.8);
    ridge.position.set(0, 0.45, 1.2);
    group.add(ridge);

    const slitGeo = new THREE.BoxGeometry(2.1, 0.22, 0.65);
    const slit = new THREE.Mesh(slitGeo, canopyMat);
    slit.position.set(0, 0.92, 3.4);
    slit.rotation.x = 0.22;
    group.add(slit);

    // Recessed dorsal engine pods
    const podGeo = new THREE.BoxGeometry(1.1, 0.4, 3.2);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, ramMat);
      pod.position.set(side * 2.4, 0.72, 0.3);
      group.add(pod);
    }

    return group;
  }

  private buildDrone(): THREE.Group {
    const group = new THREE.Group();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      metalness: 0.45,
      roughness: 0.48,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.6,
      roughness: 0.4,
    });

    // Slender UAV fuselage
    const bodyGeo = new THREE.CylinderGeometry(0.36, 0.32, 6.8, 10);
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, hullMat);
    group.add(body);

    // Bulbous SATCOM nose dome
    const noseGeo = new THREE.SphereGeometry(0.55, 12, 10);
    const nose = new THREE.Mesh(noseGeo, hullMat);
    nose.scale.set(0.95, 0.85, 2.0);
    nose.position.set(0, 0.12, 3.6);
    group.add(nose);

    // Ventral EO/IR targeting ball
    const turretGeo = new THREE.SphereGeometry(0.3, 10, 8);
    const turret = new THREE.Mesh(turretGeo, darkMat);
    turret.position.set(0, -0.45, 2.6);
    group.add(turret);

    // Long slender high-aspect wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.25, 0.65);
    wingShape.lineTo(7.4, -0.4);
    wingShape.lineTo(7.4, -1.0);
    wingShape.lineTo(0.25, -0.6);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.12, bevelEnabled: false });
    wingGeo.rotateX(-Math.PI / 2);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    group.add(rightWing);
    const leftWing = rightWing.clone();
    leftWing.scale.x = -1;
    group.add(leftWing);

    // V-tail
    const tailGeo = new THREE.BoxGeometry(0.1, 2.0, 0.7);
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeo, darkMat);
      tail.position.set(side * 0.7, 0.65, -2.9);
      tail.rotation.z = -side * 0.65;
      group.add(tail);
    }

    // Rear pusher propeller
    const propHub = new THREE.Group();
    propHub.position.set(0, 0, -3.65);
    propHub.userData.isPropeller = true;

    const bladeGeo = new THREE.BoxGeometry(0.14, 2.6, 0.06);
    const blade1 = new THREE.Mesh(bladeGeo, darkMat);
    const blade2 = new THREE.Mesh(bladeGeo, darkMat);
    blade2.rotation.z = Math.PI / 2;
    propHub.add(blade1, blade2);
    group.add(propHub);

    this.addWingtipStrobes(group, 7.4, 0, -0.7);
    return group;
  }

  private buildCruiseMissile(): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      metalness: 0.65,
      roughness: 0.3,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      metalness: 0.5,
      roughness: 0.35,
    });

    const bodyGeo = new THREE.CylinderGeometry(0.32, 0.32, 5.2, 10);
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const noseGeo = new THREE.ConeGeometry(0.32, 1.4, 10);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, bandMat);
    nose.position.z = 3.3;
    group.add(nose);

    // Folding mid-wings
    const wingGeo = new THREE.BoxGeometry(4.2, 0.08, 0.75);
    const wing = new THREE.Mesh(wingGeo, bodyMat);
    wing.position.z = 0.2;
    group.add(wing);

    // Cruciform tail fins
    const finGeo = new THREE.BoxGeometry(0.08, 1.4, 0.7);
    const vFin = new THREE.Mesh(finGeo, bandMat);
    vFin.position.z = -2.1;
    const hFin = vFin.clone();
    hFin.rotation.z = Math.PI / 2;
    group.add(vFin, hFin);

    // Bright booster flame
    const flameGeo = new THREE.ConeGeometry(0.32, 2.6, 8);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.9,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.z = -3.8;
    flame.userData.isAfterburner = true;
    group.add(flame);

    return group;
  }

  private addWingtipStrobes(group: THREE.Group, xSpan: number, y: number, z: number) {
    const strobeGeo = new THREE.SphereGeometry(0.22, 6, 6);
    const portMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const stbdMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    const port = new THREE.Mesh(strobeGeo, portMat);
    port.position.set(-xSpan, y, z);
    const stbd = new THREE.Mesh(strobeGeo, stbdMat);
    stbd.position.set(xSpan, y, z);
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
    this.templates.clear();
  }
}
