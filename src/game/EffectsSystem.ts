import * as THREE from 'three';
import { getTerrainHeight } from './sim/terrain';

interface ParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
  gravity: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface FireballFlash {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface TracerBolt {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface FallingWreckage {
  mesh: THREE.Group;
  craterRing: THREE.Mesh | null;
  velocity: THREE.Vector3;
  angularVel: THREE.Vector3;
  landed: boolean;
  smokeAccum: number;
}

export class EffectsSystem {
  private scene: THREE.Scene;
  private bursts: ParticleBurst[] = [];
  private rings: ShockwaveRing[] = [];
  private fireballs: FireballFlash[] = [];
  private tracers: TracerBolt[] = [];
  private wrecks: FallingWreckage[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  createExplosion(position: THREE.Vector3, scale = 1.0) {
    // 1. Bright core fireball
    const fbGeo = new THREE.SphereGeometry(2.5 * scale, 12, 10);
    const fbMat = new THREE.MeshBasicMaterial({
      color: 0xffb74d,
      transparent: true,
      opacity: 0.95,
    });
    const fbMesh = new THREE.Mesh(fbGeo, fbMat);
    fbMesh.position.copy(position);
    this.scene.add(fbMesh);
    this.fireballs.push({
      mesh: fbMesh,
      life: 0.35,
      maxLife: 0.35,
      maxScale: 4.5 * scale,
    });

    // 2. Expanding shockwave ring
    const ringGeo = new THREE.RingGeometry(1.5, 2.6, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffedd5,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.copy(position);
    this.scene.add(ringMesh);
    this.rings.push({
      mesh: ringMesh,
      life: 0.55,
      maxLife: 0.55,
      maxScale: 9.5 * scale,
    });

    // 3. Hot sparks + debris burst
    this.spawnParticleBurst(
      position,
      Math.round(55 * scale),
      0xff6b2b,
      3.4 * scale,
      45 * scale,
      1.1,
      16
    );

    // 4. Lingering dark smoke cloud
    this.spawnParticleBurst(
      position,
      Math.round(28 * scale),
      0x374151,
      6.5 * scale,
      14 * scale,
      1.9,
      -2.5
    );
  }

  createHitSpark(position: THREE.Vector3) {
    this.spawnParticleBurst(position, 18, 0xfbbf24, 2.2, 28, 0.45, 9.8);
  }

  createMissileLaunch(position: THREE.Vector3) {
    this.spawnParticleBurst(position, 26, 0xe2e8f0, 3.6, 14, 0.9, -3);
    this.spawnParticleBurst(position, 18, 0xf97316, 2.6, 18, 0.4, 2);
  }

  createFlareBurst(position: THREE.Vector3) {
    this.spawnParticleBurst(position, 16, 0xfef08a, 3.0, 26, 1.3, 18);
  }

  createExhaustPuff(position: THREE.Vector3, color = 0xd1d5db, size = 2.0) {
    this.spawnParticleBurst(position, 2, color, size, 3.5, 0.55, -1.2);
  }

  createCiwsTracer(from: THREE.Vector3, to: THREE.Vector3) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.09, maxLife: 0.09 });
  }

  createGroundTracer(
    from: THREE.Vector3,
    to: THREE.Vector3,
    faction: 'friendly' | 'hostile'
  ) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({
      color: faction === 'friendly' ? 0x4ade80 : 0xf87171,
      transparent: true,
      opacity: 0.85,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.11, maxLife: 0.11 });
  }

  createSniperTracer(from: THREE.Vector3, to: THREE.Vector3) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.98,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.24, maxLife: 0.24 });
    this.spawnParticleBurst(from, 5, 0xfef08a, 1.4, 8, 0.25, 0);
  }

  createJetCannonTracer(from: THREE.Vector3, to: THREE.Vector3) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.14, maxLife: 0.14 });
  }

  createFireworkBurst(position: THREE.Vector3, color: number) {
    this.spawnParticleBurst(position, 65, color, 4.8, 62, 1.75, 14);
    this.spawnParticleBurst(position, 28, 0xfef08a, 3.2, 34, 1.1, 10);
  }

  addFallingWreckage(mesh: THREE.Group, initialVelocity: THREE.Vector3) {
    this.scene.add(mesh);
    if (this.wrecks.length >= 24) {
      const oldest = this.wrecks.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        if (oldest.craterRing) this.scene.remove(oldest.craterRing);
      }
    }
    this.wrecks.push({
      mesh,
      craterRing: null,
      velocity: initialVelocity.clone().multiplyScalar(0.75).add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          6,
          (Math.random() - 0.5) * 18
        )
      ),
      angularVel: new THREE.Vector3(
        (Math.random() - 0.5) * 3.4,
        (Math.random() - 0.5) * 2.4,
        (Math.random() - 0.5) * 4.5
      ),
      landed: false,
      smokeAccum: 0,
    });
  }

  private spawnParticleBurst(
    origin: THREE.Vector3,
    count: number,
    color: number,
    size: number,
    speed: number,
    maxLife: number,
    gravity: number
  ) {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = origin.x + (Math.random() - 0.5) * 1.5;
      positions[i3 + 1] = origin.y + (Math.random() - 0.5) * 1.5;
      positions[i3 + 2] = origin.z + (Math.random() - 0.5) * 1.5;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const v = speed * (0.35 + Math.random() * 0.75);
      velocities[i3] = Math.sin(phi) * Math.cos(theta) * v;
      velocities[i3 + 1] = Math.cos(phi) * v;
      velocities[i3 + 2] = Math.sin(phi) * Math.sin(theta) * v;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.bursts.push({ points, velocities, life: maxLife, maxLife, gravity });
  }

  update(dt: number) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }

      const pos = b.points.geometry.attributes.position.array as Float32Array;
      for (let j = 0; j < pos.length; j += 3) {
        pos[j] += b.velocities[j] * dt;
        pos[j + 1] += b.velocities[j + 1] * dt;
        pos[j + 2] += b.velocities[j + 2] * dt;
        b.velocities[j + 1] -= b.gravity * dt;
        b.velocities[j] *= 1 - dt * 1.2;
        b.velocities[j + 2] *= 1 - dt * 1.2;
      }
      b.points.geometry.attributes.position.needsUpdate = true;
      (b.points.material as THREE.PointsMaterial).opacity =
        (b.life / b.maxLife) * 0.9;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + progress * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity =
        (1 - progress) * 0.75;
    }

    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
        this.fireballs.splice(i, 1);
        continue;
      }
      const progress = 1 - f.life / f.maxLife;
      f.mesh.scale.setScalar(1 + progress * f.maxScale);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity =
        (1 - progress) * 0.95;
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
        continue;
      }
      (t.line.material as THREE.LineBasicMaterial).opacity = t.life / t.maxLife;
    }

    for (const w of this.wrecks) {
      w.smokeAccum += dt;
      if (!w.landed) {
        w.velocity.y -= 26 * dt;
        w.velocity.x *= 1 - dt * 0.25;
        w.velocity.z *= 1 - dt * 0.25;
        w.mesh.position.addScaledVector(w.velocity, dt);
        w.mesh.rotation.x += w.angularVel.x * dt;
        w.mesh.rotation.y += w.angularVel.y * dt;
        w.mesh.rotation.z += w.angularVel.z * dt;

        if (w.smokeAccum >= 0.045) {
          w.smokeAccum = 0;
          this.spawnParticleBurst(w.mesh.position, 2, 0x292524, 5.2, 5.0, 1.3, -3.5);
          this.spawnParticleBurst(w.mesh.position, 1, 0xf97316, 3.6, 3.0, 0.45, -1.0);
        }

        const groundY = Math.max(0, getTerrainHeight(w.mesh.position.x, w.mesh.position.z));
        if (w.mesh.position.y <= groundY + 1.1) {
          w.landed = true;
          w.mesh.position.y = groundY + 0.85;
          w.mesh.rotation.x = (Math.random() - 0.5) * 0.45;
          w.mesh.rotation.z = (Math.random() - 0.5) * 0.65;
          this.createExplosion(w.mesh.position.clone(), 0.95);

          const craterGeo = new THREE.RingGeometry(1.5, 9.5, 18);
          craterGeo.rotateX(-Math.PI / 2);
          const craterMat = new THREE.MeshBasicMaterial({
            color: 0x1c1917,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
          });
          const crater = new THREE.Mesh(craterGeo, craterMat);
          crater.position.set(w.mesh.position.x, groundY + 0.16, w.mesh.position.z);
          this.scene.add(crater);
          w.craterRing = crater;
        }
      } else if (w.smokeAccum >= 0.42) {
        w.smokeAccum = 0;
        this.spawnParticleBurst(
          new THREE.Vector3(w.mesh.position.x, w.mesh.position.y + 1.2, w.mesh.position.z),
          1,
          0x3f3f46,
          4.8,
          2.2,
          2.2,
          -3.2
        );
      }
    }
  }

  reset() {
    for (const b of this.bursts) {
      this.scene.remove(b.points);
      b.points.geometry.dispose();
      (b.points.material as THREE.Material).dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    }
    for (const f of this.fireballs) {
      this.scene.remove(f.mesh);
      f.mesh.geometry.dispose();
      (f.mesh.material as THREE.Material).dispose();
    }
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      (t.line.material as THREE.Material).dispose();
    }
    for (const w of this.wrecks) {
      this.scene.remove(w.mesh);
      if (w.craterRing) {
        this.scene.remove(w.craterRing);
        w.craterRing.geometry.dispose();
        (w.craterRing.material as THREE.Material).dispose();
      }
    }
    this.bursts = [];
    this.rings = [];
    this.fireballs = [];
    this.tracers = [];
    this.wrecks = [];
  }

  dispose() {
    this.reset();
  }
}
