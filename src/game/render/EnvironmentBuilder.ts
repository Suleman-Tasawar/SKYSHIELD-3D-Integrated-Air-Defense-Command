import * as THREE from 'three';
import {
  CITY_LANDMARKS,
  SAM_BATTERY_SITES,
  getRiverCenterX,
  getTerrainHeight,
  isInRiver,
} from '../sim/terrain';
import { TimeOfDayPreset, WeatherPreset } from '../sim/types';

interface AtmosphereConfig {
  zenithColor: number;
  midSkyColor: number;
  horizonColor: number;
  sunColor: number;
  sunDirection: THREE.Vector3;
  sunIntensity: number;
  ambientColor: number;
  ambientIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  windowGlowIntensity: number;
}

const ATMOSPHERE_PRESETS: Record<TimeOfDayPreset, AtmosphereConfig> = {
  morning: {
    zenithColor: 0x2563eb,
    midSkyColor: 0x93c5fd,
    horizonColor: 0xfde68a,
    sunColor: 0xffe4b5,
    sunDirection: new THREE.Vector3(0.72, 0.28, -0.58).normalize(),
    sunIntensity: 1.9,
    ambientColor: 0x94a3b8,
    ambientIntensity: 0.72,
    hemiSkyColor: 0xffe4c4,
    hemiGroundColor: 0x365314,
    fogColor: 0xdbeafe,
    fogNear: 850,
    fogFar: 3600,
    windowGlowIntensity: 0.25,
  },
  daylight: {
    zenithColor: 0x1d6fe8,
    midSkyColor: 0x60a5fa,
    horizonColor: 0xdbeafe,
    sunColor: 0xfffbeb,
    sunDirection: new THREE.Vector3(0.45, 0.82, 0.35).normalize(),
    sunIntensity: 2.15,
    ambientColor: 0x94a3b8,
    ambientIntensity: 0.78,
    hemiSkyColor: 0xbae6fd,
    hemiGroundColor: 0x3f6212,
    fogColor: 0xbfdbfe,
    fogNear: 1050,
    fogFar: 4000,
    windowGlowIntensity: 0.12,
  },
  'golden-hour': {
    zenithColor: 0x162d50,
    midSkyColor: 0x7a4b63,
    horizonColor: 0xf59e42,
    sunColor: 0xffb35c,
    sunDirection: new THREE.Vector3(-0.65, 0.22, -0.72).normalize(),
    sunIntensity: 2.1,
    ambientColor: 0x6b5b73,
    ambientIntensity: 0.75,
    hemiSkyColor: 0xffb878,
    hemiGroundColor: 0x2c3528,
    fogColor: 0xc47e5c,
    fogNear: 850,
    fogFar: 3600,
    windowGlowIntensity: 0.9,
  },
  night: {
    zenithColor: 0x030712,
    midSkyColor: 0x0b1528,
    horizonColor: 0x172554,
    sunColor: 0x93c5fd,
    sunDirection: new THREE.Vector3(0.4, 0.55, -0.7).normalize(),
    sunIntensity: 0.75,
    ambientColor: 0x334155,
    ambientIntensity: 0.65,
    hemiSkyColor: 0x475569,
    hemiGroundColor: 0x0f172a,
    fogColor: 0x0f172a,
    fogNear: 600,
    fogFar: 2900,
    windowGlowIntensity: 1.6,
  },
};

export class EnvironmentBuilder {
  private scene: THREE.Scene;
  private root = new THREE.Group();
  private skyMat: THREE.ShaderMaterial | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private ambientLight: THREE.AmbientLight | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private lightningLight: THREE.DirectionalLight | null = null;

  private radarDish: THREE.Group | null = null;
  private cloudsGroup: THREE.Group | null = null;
  private cloudMat: THREE.MeshStandardMaterial | null = null;
  private beacons: THREE.Mesh[] = [];
  private windowTexture: THREE.CanvasTexture | null = null;
  private towerMat: THREE.MeshStandardMaterial | null = null;
  private midMat: THREE.MeshStandardMaterial | null = null;

  private rainPoints: THREE.Points | null = null;
  private rainPositions: Float32Array | null = null;
  private lightningTimer = 3.0;
  private lightningFlash = 0;

  private timeOfDay: TimeOfDayPreset;
  private weather: WeatherPreset;

  constructor(
    scene: THREE.Scene,
    timeOfDay: TimeOfDayPreset = 'golden-hour',
    weather: WeatherPreset = 'clear'
  ) {
    this.scene = scene;
    this.timeOfDay = timeOfDay;
    this.weather = weather;
  }

  build() {
    this.root.name = 'theater-environment';
    this.scene.add(this.root);

    const cfg = ATMOSPHERE_PRESETS[this.timeOfDay];
    this.buildLighting(cfg);
    this.buildSky(cfg);
    this.buildTerrain();
    this.buildRiver();
    this.buildHighwaysAndBridges();
    this.buildCity(cfg.windowGlowIntensity);
    this.buildHospitals();
    this.buildSchools();
    this.buildCommandHq();
    this.buildForest();
    this.buildClouds(cfg);
    this.buildRainSystem();

    this.applyAtmosphere(this.timeOfDay, this.weather);
  }

  setAtmosphere(timeOfDay: TimeOfDayPreset, weather: WeatherPreset) {
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    this.applyAtmosphere(timeOfDay, weather);
  }

  private applyAtmosphere(timeOfDay: TimeOfDayPreset, weather: WeatherPreset) {
    const cfg = ATMOSPHERE_PRESETS[timeOfDay];
    const isOvercast = weather === 'rain' || weather === 'storm' || weather === 'fog';

    if (this.hemiLight) {
      this.hemiLight.color.setHex(cfg.hemiSkyColor);
      this.hemiLight.groundColor.setHex(cfg.hemiGroundColor);
      this.hemiLight.intensity = isOvercast ? 0.65 : 0.88;
    }
    if (this.ambientLight) {
      this.ambientLight.color.setHex(cfg.ambientColor);
      this.ambientLight.intensity =
        weather === 'storm' ? cfg.ambientIntensity * 0.65 : cfg.ambientIntensity;
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(cfg.sunColor);
      this.sunLight.position.copy(cfg.sunDirection).multiplyScalar(780);
      this.sunLight.intensity =
        weather === 'storm'
          ? cfg.sunIntensity * 0.35
          : weather === 'rain' || weather === 'fog'
            ? cfg.sunIntensity * 0.55
            : cfg.sunIntensity;
    }

    if (this.skyMat) {
      const darkMult = weather === 'storm' ? 0.55 : isOvercast ? 0.75 : 1.0;
      this.skyMat.uniforms.zenithColor.value
        .setHex(cfg.zenithColor)
        .multiplyScalar(darkMult);
      this.skyMat.uniforms.midColor.value
        .setHex(cfg.midSkyColor)
        .multiplyScalar(darkMult);
      this.skyMat.uniforms.horizonColor.value
        .setHex(cfg.horizonColor)
        .multiplyScalar(weather === 'storm' ? 0.6 : 1.0);
      this.skyMat.uniforms.sunColor.value.setHex(cfg.sunColor);
      this.skyMat.uniforms.sunDir.value.copy(cfg.sunDirection);
    }

    if (this.towerMat) {
      this.towerMat.emissiveIntensity = cfg.windowGlowIntensity;
    }
    if (this.midMat) {
      this.midMat.emissiveIntensity = cfg.windowGlowIntensity * 0.65;
    }
    if (this.cloudMat) {
      this.cloudMat.color.setHex(
        weather === 'storm' ? 0x334155 : isOvercast ? 0x94a3b8 : cfg.horizonColor
      );
      this.cloudMat.opacity = isOvercast ? 0.78 : 0.52;
    }

    let fogNear = cfg.fogNear;
    let fogFar = cfg.fogFar;
    const fogCol = new THREE.Color(cfg.fogColor);

    if (weather === 'fog') {
      fogNear = 180;
      fogFar = 1250;
      fogCol.lerp(new THREE.Color(0xcbd5e1), 0.5);
    } else if (weather === 'rain') {
      fogNear = 360;
      fogFar = 2000;
      fogCol.multiplyScalar(0.75);
    } else if (weather === 'storm') {
      fogNear = 240;
      fogFar = 1550;
      fogCol.multiplyScalar(0.5);
    }

    this.scene.fog = new THREE.Fog(fogCol.getHex(), fogNear, fogFar);

    if (this.rainPoints) {
      this.rainPoints.visible = weather === 'rain' || weather === 'storm';
    }
  }

  private buildLighting(cfg: AtmosphereConfig) {
    this.hemiLight = new THREE.HemisphereLight(
      cfg.hemiSkyColor,
      cfg.hemiGroundColor,
      0.85
    );
    this.root.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(
      cfg.ambientColor,
      cfg.ambientIntensity
    );
    this.root.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(cfg.sunColor, cfg.sunIntensity);
    this.sunLight.position.copy(cfg.sunDirection).multiplyScalar(780);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 2100;
    this.sunLight.shadow.camera.left = -520;
    this.sunLight.shadow.camera.right = 520;
    this.sunLight.shadow.camera.top = 520;
    this.sunLight.shadow.camera.bottom = -520;
    this.sunLight.shadow.bias = -0.0005;
    this.root.add(this.sunLight);

    this.lightningLight = new THREE.DirectionalLight(0xe0f2fe, 0);
    this.lightningLight.position.set(150, 450, -180);
    this.root.add(this.lightningLight);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.35);
    rim.position.set(280, 180, 280);
    this.root.add(rim);
  }

  private buildSky(cfg: AtmosphereConfig) {
    const skyGeo = new THREE.SphereGeometry(4800, 48, 32);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        zenithColor: { value: new THREE.Color(cfg.zenithColor) },
        midColor: { value: new THREE.Color(cfg.midSkyColor) },
        horizonColor: { value: new THREE.Color(cfg.horizonColor) },
        sunColor: { value: new THREE.Color(cfg.sunColor) },
        sunDir: { value: cfg.sunDirection.clone() },
        time: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 zenithColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        uniform float time;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -0.1, 1.0);

          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, zenithColor, smoothstep(0.22, 0.85, h));

          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          float halo = pow(sunDot, 10.0) * 0.45;
          float disc = smoothstep(0.9982, 0.9994, sunDot);
          col += sunColor * (halo + disc * 1.25);

          float band = sin(dir.x * 9.0 + time * 0.25) * cos(dir.z * 7.0 - time * 0.15);
          col += sunColor * max(band, 0.0) * smoothstep(0.05, 0.4, h) * 0.04;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });

    this.root.add(new THREE.Mesh(skyGeo, this.skyMat));
  }

  private buildTerrain() {
    const size = 5400;
    const segments = 190;
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const cSand = new THREE.Color(0x9a8966);
    const cGrass = new THREE.Color(0x3f5e36);
    const cForest = new THREE.Color(0x2d4829);
    const cRock = new THREE.Color(0x5b5856);
    const cPeak = new THREE.Color(0xa6a19b);
    const cUrban = new THREE.Color(0x374151);
    const temp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const dist = Math.hypot(x, z);
      if (y < -1.0) {
        temp.copy(cSand);
      } else if (dist < 228 && !isInRiver(x, z)) {
        temp.copy(cUrban);
      } else if (y < 20) {
        temp.copy(cGrass).lerp(cForest, Math.min(1, y / 20));
      } else if (y < 82) {
        temp.copy(cForest).lerp(cRock, (y - 20) / 62);
      } else {
        temp.copy(cRock).lerp(cPeak, Math.min(1, (y - 82) / 90));
      }

      colors[i * 3] = temp.r;
      colors[i * 3 + 1] = temp.g;
      colors[i * 3 + 2] = temp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
    });

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.root.add(terrain);
  }

  private buildRiver() {
    const waterGeo = new THREE.PlaneGeometry(360, 5400, 16, 110);
    waterGeo.rotateX(-Math.PI / 2);

    const pos = waterGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const localX = pos.getX(i);
      const z = pos.getZ(i);
      pos.setX(i, getRiverCenterX(z) + localX * 0.45);
    }
    waterGeo.computeVertexNormals();

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x234c63,
      roughness: 0.14,
      metalness: 0.72,
      transparent: true,
      opacity: 0.9,
    });

    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -1.6;
    water.receiveShadow = true;
    this.root.add(water);
  }

  private buildHighwaysAndBridges() {
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.85,
      metalness: 0.05,
    });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    // Urban avenues
    const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(520, 0.2, 10), roadMat);
    ewRoad.position.set(40, 0.09, 0);
    ewRoad.receiveShadow = true;

    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 460), roadMat);
    nsRoad.position.set(0, 0.09, 0);
    nsRoad.receiveShadow = true;

    const ringGeo = new THREE.RingGeometry(155, 165, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, roadMat);
    ring.position.y = 0.08;
    ring.receiveShadow = true;

    this.root.add(ewRoad, nsRoad, ring);

    // Long paved highways leading out to all 3 distant SAM complexes
    for (const site of SAM_BATTERY_SITES) {
      const len = Math.hypot(site.x, site.z);
      const highway = new THREE.Mesh(
        new THREE.BoxGeometry(11, 0.24, len),
        roadMat
      );
      highway.position.set(site.x / 2, 0.1, site.z / 2);
      highway.rotation.y = Math.atan2(site.x, site.z);
      highway.receiveShadow = true;
      this.root.add(highway);

      // Dashed yellow center line along each highway
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.28, len * 0.94),
        stripeMat
      );
      stripe.position.set(site.x / 2, 0.11, site.z / 2);
      stripe.rotation.y = highway.rotation.y;
      this.root.add(stripe);
    }

    // Highway bridge over the river for SAM-CHARLIE & East avenue
    const riverX = getRiverCenterX(0);
    const bridgeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(72, 1.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
    );
    bridgeDeck.position.set(riverX, 0.9, 0);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    this.root.add(bridgeDeck);

    // Northeast highway bridge over river
    const neZ = -145;
    const neRiverX = getRiverCenterX(neZ);
    const neBridge = new THREE.Mesh(
      new THREE.BoxGeometry(74, 1.8, 12),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
    );
    neBridge.position.set(neRiverX, 1.0, neZ);
    neBridge.rotation.y = Math.atan2(490, -260) - Math.PI / 2;
    neBridge.castShadow = true;
    this.root.add(neBridge);
  }

  private createWindowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#141c2b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cols = 8;
    const rows = 20;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const roll = rand();
        if (roll > 0.36) {
          ctx.fillStyle = roll > 0.82 ? '#fde68a' : roll > 0.58 ? '#fbbf24' : '#7dd3fc';
          ctx.fillRect(c * cellW + 3, r * cellH + 3, cellW - 6, cellH - 6);
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(c * cellW + 3, r * cellH + 3, cellW - 6, cellH - 6);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildCity(windowGlowIntensity: number) {
    this.windowTexture = this.createWindowTexture();

    this.towerMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: this.windowTexture,
      emissive: new THREE.Color(0xffd28a),
      emissiveMap: this.windowTexture,
      emissiveIntensity: windowGlowIntensity,
      roughness: 0.35,
      metalness: 0.65,
    });

    this.midMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      map: this.windowTexture,
      emissive: new THREE.Color(0xfbbf24),
      emissiveMap: this.windowTexture,
      emissiveIntensity: windowGlowIntensity * 0.6,
      roughness: 0.6,
      metalness: 0.3,
    });

    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.7,
      metalness: 0.4,
    });

    const beaconGeo = new THREE.SphereGeometry(0.45, 6, 6);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const nearLandmarkOrRoad = (x: number, z: number) => {
      if (Math.abs(x) < 15 || Math.abs(z) < 15 || isInRiver(x, z)) return true;
      for (const lm of CITY_LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < 38) return true;
      }
      return false;
    };

    // Downtown Skyscrapers
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2 + rand() * 0.2;
      const dist = 20 + rand() * 72;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (nearLandmarkOrRoad(x, z)) continue;

      const width = 8 + rand() * 7;
      const depth = 8 + rand() * 7;
      const height = 30 + rand() * 62;

      const building = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        this.towerMat
      );
      building.position.set(x, height / 2, z);
      building.castShadow = true;
      building.receiveShadow = true;
      this.root.add(building);

      if (height > 54) {
        const crownH = 8 + rand() * 11;
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(width * 0.65, crownH, depth * 0.65),
          this.towerMat
        );
        crown.position.set(x, height + crownH / 2, z);
        crown.castShadow = true;
        this.root.add(crown);

        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.4, 9, 6),
          roofMat
        );
        spire.position.set(x, height + crownH + 4.5, z);
        this.root.add(spire);

        const beacon = new THREE.Mesh(beaconGeo, beaconMat.clone());
        beacon.position.set(x, height + crownH + 9.2, z);
        this.root.add(beacon);
        this.beacons.push(beacon);
      }
    }

    // Expanded Residential & Commercial Blocks
    for (let i = 0; i < 82; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 94 + rand() * 105;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (nearLandmarkOrRoad(x, z)) continue;

      const w = 7 + rand() * 7;
      const d = 7 + rand() * 7;
      const h = 9 + rand() * 16;
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.midMat);
      block.position.set(x, h / 2, z);
      block.castShadow = true;
      block.receiveShadow = true;
      this.root.add(block);
    }
  }

  private buildHospitals() {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.45,
      metalness: 0.15,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.7,
    });
    const redCrossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

    for (const lm of CITY_LANDMARKS.filter((l) => l.kind === 'hospital')) {
      const group = new THREE.Group();
      group.position.set(lm.x, 0, lm.z);

      // Main clinical tower + side wing
      const mainWing = new THREE.Mesh(new THREE.BoxGeometry(28, 20, 14), wallMat);
      mainWing.position.set(0, 10, 0);
      mainWing.castShadow = true;
      mainWing.receiveShadow = true;

      const sideWing = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 24), wallMat);
      sideWing.position.set(-10, 7, 6);
      sideWing.castShadow = true;
      sideWing.receiveShadow = true;

      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(28.3, 12, 10), glassMat);
      glassBand.position.set(0, 11, 0);

      // ER Canopy
      const erCanopy = new THREE.Mesh(
        new THREE.BoxGeometry(10, 1.2, 6),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.4 })
      );
      erCanopy.position.set(4, 4.5, 9.5);

      // Rooftop Helipad + Red Cross Emblem
      const helipad = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.4, 20), padMat);
      helipad.position.set(3, 20.2, 0);

      const crossH = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.2, 1.6), redCrossMat);
      crossH.position.set(3, 20.5, 0);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 5.5), redCrossMat);
      crossV.position.set(3, 20.5, 0);

      // Facade red cross sign
      const frontCrossH = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.4), redCrossMat);
      frontCrossH.position.set(6, 16, 7.2);
      const frontCrossV = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.2, 0.4), redCrossMat);
      frontCrossV.position.set(6, 16, 7.2);

      group.add(
        mainWing,
        sideWing,
        glassBand,
        erCanopy,
        helipad,
        crossH,
        crossV,
        frontCrossH,
        frontCrossV
      );
      this.root.add(group);
    }
  }

  private buildSchools() {
    const brickMat = new THREE.MeshStandardMaterial({
      color: 0x9a3412,
      roughness: 0.8,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xe7e5e4,
      roughness: 0.65,
    });
    const fieldMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.9,
    });

    for (const lm of CITY_LANDMARKS.filter((l) => l.kind === 'school')) {
      const group = new THREE.Group();
      group.position.set(lm.x, 0, lm.z);

      // U-shaped academic building
      const backWing = new THREE.Mesh(new THREE.BoxGeometry(28, 9, 8), brickMat);
      backWing.position.set(0, 4.5, -10);
      backWing.castShadow = true;
      backWing.receiveShadow = true;

      const leftWing = new THREE.Mesh(new THREE.BoxGeometry(8, 9, 18), brickMat);
      leftWing.position.set(-10, 4.5, 0);
      leftWing.castShadow = true;

      const rightWing = new THREE.Mesh(new THREE.BoxGeometry(8, 9, 18), brickMat);
      rightWing.position.set(10, 4.5, 0);
      rightWing.castShadow = true;

      // Rooftop clock/bell cupola
      const cupola = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), trimMat);
      cupola.position.set(0, 11.5, -10);

      // Courtyard sports pitch
      const field = new THREE.Mesh(new THREE.BoxGeometry(22, 0.25, 16), fieldMat);
      field.position.set(0, 0.14, 14);
      field.receiveShadow = true;

      // White pitch line
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(20, 0.28, 0.4),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc })
      );
      line.position.set(0, 0.16, 14);

      // Flagpole
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 12, 6),
        trimMat
      );
      pole.position.set(0, 6, 3);

      group.add(backWing, leftWing, rightWing, cupola, field, line, pole);
      this.root.add(group);
    }
  }

  private buildCommandHq() {
    const bunkerMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.55,
      metalness: 0.45,
    });
    const dishMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.3,
      metalness: 0.75,
    });

    const hqBase = new THREE.Mesh(
      new THREE.CylinderGeometry(12, 15, 7, 8),
      bunkerMat
    );
    hqBase.position.set(0, 3.5, 0);
    hqBase.castShadow = true;
    hqBase.receiveShadow = true;
    this.root.add(hqBase);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 4.5, 10, 8),
      bunkerMat
    );
    tower.position.set(0, 12, 0);
    tower.castShadow = true;
    this.root.add(tower);

    this.radarDish = new THREE.Group();
    this.radarDish.position.set(0, 18.2, 0);
    const arrayBar = new THREE.Mesh(new THREE.BoxGeometry(9.5, 2.2, 0.8), dishMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 2.2, 10), dishMat);
    this.radarDish.add(arrayBar, hub);
    this.root.add(this.radarDish);
  }

  private buildForest() {
    const treeCount = 750;
    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.75, 5.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4b3621,
      roughness: 0.95,
    });

    const crownGeo = new THREE.ConeGeometry(3.4, 11.5, 7);
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0x2d4f2b,
      roughness: 0.88,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    trunks.castShadow = true;
    crowns.castShadow = true;
    crowns.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let placed = 0;
    let seed = 9001;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let attempt = 0; attempt < 4200 && placed < treeCount; attempt++) {
      const angle = rand() * Math.PI * 2;
      const dist = 245 + rand() * 880;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      if (isInRiver(x, z)) continue;
      // Avoid SAM pads
      if (SAM_BATTERY_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < 42)) continue;
      const y = getTerrainHeight(x, z);
      if (y < 0.2 || y > 72) continue;

      const scale = 0.75 + rand() * 0.85;
      dummy.position.set(x, y + 2.6 * scale, z);
      dummy.rotation.y = rand() * Math.PI * 2;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(x, y + 9.2 * scale, z);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);

      color.setHSL(0.28 + (rand() - 0.5) * 0.06, 0.42, 0.22 + rand() * 0.12);
      crowns.setColorAt(placed, color);

      placed += 1;
    }

    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;

    this.root.add(trunks, crowns);
  }

  private buildClouds(cfg: AtmosphereConfig) {
    this.cloudsGroup = new THREE.Group();
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: cfg.horizonColor,
      emissive: new THREE.Color(cfg.midSkyColor),
      emissiveIntensity: 0.2,
      roughness: 0.95,
      transparent: true,
      opacity: 0.52,
    });

    let seed = 777;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 36; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + Math.floor(rand() * 4);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(puffGeo, this.cloudMat);
        const rx = 42 + rand() * 48;
        const ry = 10 + rand() * 12;
        const rz = 28 + rand() * 34;
        puff.scale.set(rx, ry, rz);
        puff.position.set((rand() - 0.5) * 70, (rand() - 0.5) * 10, (rand() - 0.5) * 48);
        cluster.add(puff);
      }
      cluster.position.set(
        (rand() - 0.5) * 3800,
        260 + rand() * 150,
        (rand() - 0.5) * 3800
      );
      this.cloudsGroup.add(cluster);
    }

    this.root.add(this.cloudsGroup);
  }

  private buildRainSystem() {
    const count = 1800;
    this.rainPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 260;
      this.rainPositions[i * 3 + 1] = Math.random() * 140;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 260;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.9,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.root.add(this.rainPoints);
  }

  update(dt: number, elapsed: number, focusPos?: THREE.Vector3) {
    if (this.skyMat) {
      this.skyMat.uniforms.time.value = elapsed;
    }
    if (this.radarDish) {
      this.radarDish.rotation.y += dt * 1.4;
    }
    if (this.cloudsGroup) {
      const windSpeed = this.weather === 'storm' ? 16 : 6;
      for (const cloud of this.cloudsGroup.children) {
        cloud.position.x += dt * windSpeed;
        if (cloud.position.x > 1950) {
          cloud.position.x = -1950;
        }
      }
    }

    const pulseOn = Math.sin(elapsed * 3.5) > 0;
    for (const beacon of this.beacons) {
      beacon.visible = pulseOn;
    }

    // Rain falling around camera focus
    if (
      this.rainPoints &&
      this.rainPositions &&
      (this.weather === 'rain' || this.weather === 'storm')
    ) {
      const cx = focusPos ? focusPos.x : 0;
      const cz = focusPos ? focusPos.z : 0;
      this.rainPoints.position.set(cx, 0, cz);
      const speed = this.weather === 'storm' ? 115 : 78;
      for (let i = 1; i < this.rainPositions.length; i += 3) {
        this.rainPositions[i] -= speed * dt;
        if (this.rainPositions[i] < 0) {
          this.rainPositions[i] = 140;
        }
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Storm lightning flashes
    if (this.lightningLight) {
      if (this.weather === 'storm') {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) {
          this.lightningFlash = 4.5;
          this.lightningTimer = 3.5 + Math.random() * 6.5;
        }
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 16);
        this.lightningLight.intensity = this.lightningFlash;
      } else {
        this.lightningLight.intensity = 0;
      }
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
    if (this.windowTexture) {
      this.windowTexture.dispose();
      this.windowTexture = null;
    }
  }
}
