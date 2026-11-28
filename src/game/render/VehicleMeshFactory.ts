import * as THREE from 'three';

export interface VehicleRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  headlightsGroup: THREE.Group;
}

/**
 * Builds a 4x4 Tactical Military Jeep aligned +Z forward, +Y up.
 */
export class VehicleMeshFactory {
  createTacticalJeep(): VehicleRig {
    const root = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x4b5d34,
      roughness: 0.6,
      metalness: 0.35,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.65,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.88,
      metalness: 0.1,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.85,
      roughness: 0.15,
      transparent: true,
      opacity: 0.72,
    });

    // Lower chassis + hood
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.05, 6.2), bodyMat);
    chassis.position.set(0, 1.25, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    root.add(chassis);

    // Armored cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.35, 3.3), bodyMat);
    cabin.position.set(0, 2.4, -0.45);
    cabin.castShadow = true;
    root.add(cabin);

    // Sloped windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 0.14), glassMat);
    windshield.position.set(0, 2.38, 1.28);
    windshield.rotation.x = -0.35;
    root.add(windshield);

    // Front bullbar bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 0.4), darkMat);
    bumper.position.set(0, 1.05, 3.25);
    root.add(bumper);

    // Rear spare tire
    const spare = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.45, 14),
      tireMat
    );
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.65, -3.25);
    root.add(spare);

    // Roof tactical amber strobe
    const strobe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.25, 8),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    strobe.position.set(0, 3.2, -0.4);
    root.add(strobe);

    // 4 Heavy off-road wheels
    const wheelGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.55, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelCoords: [number, number, number][] = [
      [-1.65, 0.75, 2.0],
      [1.65, 0.75, 2.0],
      [-1.65, 0.75, -2.0],
      [1.65, 0.75, -2.0],
    ];
    const wheels: THREE.Mesh[] = [];
    for (const [wx, wy, wz] of wheelCoords) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, wy, wz);
      w.castShadow = true;
      root.add(w);
      wheels.push(w);
    }

    // Headlight lenses + Volumetric-style light cones
    const headlightsGroup = new THREE.Group();
    const beamGeo = new THREE.ConeGeometry(4.8, 34, 14, 1, true);
    beamGeo.translate(0, -17, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    for (const sx of [-1.05, 1.05]) {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), lensMat);
      lens.position.set(sx, 1.38, 3.12);
      root.add(lens);

      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.position.set(sx, 1.35, 3.2);
      headlightsGroup.add(cone);
    }
    headlightsGroup.visible = false;
    root.add(headlightsGroup);

    return { root, wheels, headlightsGroup };
  }
}
