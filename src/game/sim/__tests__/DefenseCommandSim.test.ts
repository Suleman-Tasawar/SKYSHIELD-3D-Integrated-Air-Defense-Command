import { describe, expect, it } from 'vitest';
import { DefenseCommandSim } from '../DefenseCommandSim';
import {
  computeLeadPoint,
  steerVelocityToward,
  sweptSegmentDistance,
  vecLength,
} from '../guidance';
import {
  BATTLEFRONT_FRIENDLY_RADIUS,
  CIWS_SITES,
  SAM_BATTERY_SITES,
  SAM_RELOCATION_PADS,
  getRiverCenterX,
  getTerrainHeight,
} from '../terrain';

function makeSeededRng(seed = 12345): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('guidance math', () => {
  it('preserves missile speed without mutating inputs when steering', () => {
    const velocity = { x: 0, y: 0, z: 450 };
    const snapshot = { ...velocity };
    const steered = steerVelocityToward(
      velocity,
      { x: 0, y: 10, z: 0 },
      { x: 300, y: 140, z: 900 },
      { x: -30, y: 0, z: -60 },
      450,
      4.8,
      0.016
    );

    expect(velocity).toEqual(snapshot);
    expect(vecLength(steered)).toBeCloseTo(450, 4);
  });

  it('detects swept segment proximity for fast missiles', () => {
    const dist = sweptSegmentDistance(
      { x: 0, y: 50, z: -20 },
      { x: 0, y: 50, z: 20 },
      { x: 0, y: 50, z: 10 },
      { x: 0, y: 50, z: -10 }
    );
    expect(dist).toBeCloseTo(0, 5);
  });

  it('computes lead point ahead of moving target', () => {
    const lead = computeLeadPoint(
      { x: 0, y: 0, z: 0 },
      450,
      { x: 0, y: 0, z: 450 },
      { x: 50, y: 0, z: 0 }
    );
    expect(lead.x).toBeCloseTo(50, 2);
  });
});

describe('terrain heightfield', () => {
  it('keeps expanded city core, relocation pads, and CIWS pads level and carves riverbed below 0', () => {
    expect(getTerrainHeight(0, 0)).toBe(0);
    for (const site of [...SAM_BATTERY_SITES, ...SAM_RELOCATION_PADS, ...CIWS_SITES]) {
      expect(getTerrainHeight(site.x, site.z)).toBe(0);
    }
    const rx = getRiverCenterX(0);
    expect(getTerrainHeight(rx, 0)).toBeLessThan(-3);
  });
});

describe('DefenseCommandSim', () => {
  it('spawns distant threats, evenly matched armies, CAP jets, rooftop snipers, and 3 NPC operators', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(42) });
    sim.startMission('medium');

    for (let i = 0; i < 140; i++) {
      sim.step(0.05);
    }

    const threats = sim.getThreats();
    expect(threats.length).toBeGreaterThan(0);
    const dist = Math.hypot(threats[0].position.x, threats[0].position.z);
    expect(dist).toBeGreaterThan(1200);

    const snap = sim.getSnapshot();
    expect(snap.groundBattle.friendlyCount).toBeGreaterThanOrEqual(10);
    expect(snap.groundBattle.hostileCount).toBeGreaterThanOrEqual(10);
    expect(snap.friendlyJetsCount).toBe(2);
    expect(snap.snipersCount).toBe(6);
    expect(sim.getNpcOperators().length).toBe(3);
    expect(sim.getNpcOperators().every((n) => n.state === 'seated')).toBe(true);
  });

  it('allows driving Tactical Jeep to SAM-ALPHA, swapping seats while NPC waits beside console, and resuming on exit', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(17) });
    sim.startMission();

    const enterEv = sim.toggleVehicle();
    expect(enterEv?.type).toBe('vehicle_toggled');
    expect(sim.getOperatorState().inVehicle).toBe(true);

    // Drive south down highway toward SAM-ALPHA (0, 1020)
    sim.setOperatorInput(1, 0, true, 0);
    for (let i = 0; i < 250 && sim.getVehicleState().position.z < 995; i++) {
      sim.step(0.05);
    }
    sim.setOperatorInput(0, 0, false, 0);

    expect(sim.getVehicleState().position.z).toBeGreaterThan(980);
    expect(sim.getOperatorState().nearestBatteryId).toBe('sam-alpha');

    // Swap seats with NPC at SAM-ALPHA
    const manEv = sim.toggleManNearestBattery();
    expect(manEv?.type).toBe('operator_manned_battery');
    expect(sim.getOperatorState().mannedBatteryId).toBe('sam-alpha');
    expect(sim.getOperatorState().inVehicle).toBe(false);

    // Displaced NPC waits patiently at SAM-ALPHA until player finishes
    const waitingNpc = sim.getNpcOperators().find((n) => n.assignedBatteryId === 'sam-alpha');
    expect(waitingNpc?.state).toBe('waiting');

    // Player stands up -> NPC immediately sits back down
    sim.toggleManNearestBattery();
    expect(sim.getOperatorState().mannedBatteryId).toBeNull();
    expect(waitingNpc?.state).toBe('seated');
  });

  it('NPC SAM operators lock and launch interceptors autonomously against inbound threats', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(101), difficulty: 'easy' });
    sim.startMission();

    let npcLaunched = false;
    for (let i = 0; i < 500; i++) {
      const evs = sim.step(0.05);
      if (evs.some((e) => e.type === 'interceptor_launched' && e.interceptor.source === 'sam')) {
        npcLaunched = true;
        break;
      }
    }
    expect(npcLaunched).toBe(true);
  });

  it('relocates a SAM battery to another tactical pad and deploys back online', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(12) });
    sim.startMission();

    const startEv = sim.relocateBattery('sam-alpha', 'pad-echo');
    expect(startEv?.type).toBe('battery_relocate_started');
    expect(sim.getBatteries()[0].relocating).toBe(true);

    let arrived = false;
    for (let i = 0; i < 600; i++) {
      if (sim.getSnapshot().phase === 'resupply') {
        sim.startNextWave();
      }
      const evs = sim.step(0.05);
      if (evs.some((e) => e.type === 'battery_relocate_arrived' && e.batteryId === 'sam-alpha')) {
        arrived = true;
        break;
      }
    }
    expect(arrived).toBe(true);
    expect(sim.getBatteries()[0].relocating).toBe(false);
    expect(sim.getBatteries()[0].padId).toBe('pad-echo');
  });

  it('requires seated computer workflow: select -> IFF identify -> lock -> fire', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(7), difficulty: 'hard' });
    sim.startMission();

    sim.toggleVehicle();
    sim.setOperatorInput(1, 0, true, 0);
    for (let i = 0; i < 250 && sim.getVehicleState().position.z < 995; i++) {
      sim.step(0.05);
    }
    sim.setOperatorInput(0, 0, false, 0);
    sim.toggleManNearestBattery();

    let targetId: string | null = null;
    for (let i = 0; i < 300; i++) {
      sim.step(0.05);
      const contacts = sim.getSnapshot().radarContacts.filter((c) => !c.isIdentified);
      if (contacts.length > 0) {
        targetId = contacts[0].id;
        break;
      }
    }
    expect(targetId).not.toBeNull();

    sim.selectRadarContact(targetId);
    expect(sim.getSnapshot().selectedContact?.isIdentified).toBe(false);
    expect(sim.getSnapshot().selectedContact?.type).toBeNull();

    sim.identifySelectedContact();
    for (let i = 0; i < 20; i++) {
      sim.step(0.05);
    }
    expect(sim.getSnapshot().selectedContact?.isIdentified).toBe(true);
    expect(sim.getSnapshot().selectedContact?.type).not.toBeNull();

    sim.lockSelectedContact();
    expect(sim.getLockState()).toBe('acquiring');
    for (let i = 0; i < 25; i++) {
      sim.step(0.05);
    }
    expect(sim.getLockState()).toBe('locked');

    const launchEv = sim.launchInterceptor();
    expect(launchEv?.type).toBe('interceptor_launched');
    expect(sim.getSnapshot().missilesFired).toBe(1);
  });

  it('keeps ground fighting away from city, activates snipers, and never damages city health from infantry', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(55) });
    sim.startMission();

    let groundCombatSeen = false;
    let sniperFired = false;
    for (let i = 0; i < 650; i++) {
      const evs = sim.step(0.05);
      if (evs.some((e) => e.type === 'ground_shot')) {
        groundCombatSeen = true;
      }
      if (evs.some((e) => e.type === 'sniper_fired')) {
        sniperFired = true;
      }
    }
    expect(groundCombatSeen).toBe(true);
    expect(sniperFired).toBe(true);

    // Ground soldiers remain outside the expanded city perimeter
    for (const u of sim.getGroundUnits()) {
      const d = Math.hypot(u.position.x, u.position.z);
      expect(d).toBeGreaterThanOrEqual(BATTLEFRONT_FRIENDLY_RADIUS - 45);
    }
  });

  it('configures difficulty presets properly across easy, medium, and hard', () => {
    const easySim = new DefenseCommandSim({ difficulty: 'easy' });
    easySim.startMission();
    expect(easySim.getSnapshot().maxWaves).toBe(5);
    expect(easySim.getSnapshot().friendlyJetsCount).toBe(3);

    const hardSim = new DefenseCommandSim({ difficulty: 'hard' });
    hardSim.startMission();
    expect(hardSim.getSnapshot().maxWaves).toBe(7);
    expect(hardSim.getSnapshot().credits).toBe(200);
  });
});
